import { standingOf } from "../account-billing/account-billing.service.ts";
import { spentUsd } from "../channels/channel-limits.service.ts";
import type { ChannelRow } from "../channels/channels.types.ts";
import { channels } from "../database/database.schema.ts";
import type { Db } from "../database/database.ts";
import { balanceNano, REQUEST_HOLD_NANO } from "../ledger/ledger.service.ts";
import {
	allReplyPrompts,
	DEFAULT_REPLY_PROMPT,
} from "../persona/persona.service.ts";
import type { Standing } from "../standing/standing.service.ts";

type Served = Pick<ChannelRow, "ownerId"> &
	Partial<Pick<ChannelRow, "id" | "expiresAt" | "spendLimits">>;

/** Everything a request needs to find a channel quickly, built from one read of the table. */
interface ChannelIndex {
	bySlug: Map<string, ChannelRow>;
	byId: Map<string, ChannelRow>;
	byPublishableKey: Map<string, ChannelRow>;
	/** Origins of enabled web channels, for CORS preflights. */
	webOrigins: Set<string>;
	/** Reply system prompt built from each channel's persona (only channels with stored overrides). */
	replyPrompts: Map<string, string>;
}

function buildIndex(
	rows: ChannelRow[],
	replyPrompts: Map<string, string>,
): ChannelIndex {
	const index: ChannelIndex = {
		bySlug: new Map(),
		byId: new Map(),
		byPublishableKey: new Map(),
		webOrigins: new Set(),
		replyPrompts,
	};
	for (const row of rows) {
		index.bySlug.set(row.slug, row);
		index.byId.set(row.id, row);
		if (row.kind !== "web") continue;
		if (row.publishableKey) index.byPublishableKey.set(row.publishableKey, row);
		if (row.disabledAt !== null) continue;
		for (const origin of row.allowedOrigins) index.webOrigins.add(origin);
	}
	return index;
}

/**
 * Channels are looked up on every request, so they are kept in memory as
 * hash maps (O(1) lookups). There is one orchestrator process: admin
 * mutations call `invalidate()` and the next lookup re-reads the table.
 */
/** How long a hold outlives a stream that never reported its end (crash, lost cancel). */
const HOLD_TTL_MS = 10 * 60_000;

export class ChannelDirectory {
	private index: ChannelIndex | null = null;
	/** Owner standing per account, read once and kept until `refreshStanding`. */
	private standings = new Map<string, Standing>();
	/** Holds of requests in flight per account: hold id -> expiry. */
	private holds = new Map<string, Map<number, number>>();
	private nextHold = 0;

	constructor(
		private readonly db: Db,
		private readonly now: () => number = Date.now,
	) {}

	private current(): ChannelIndex {
		this.index ??= buildIndex(
			this.db.select().from(channels).all(),
			allReplyPrompts(this.db),
		);
		return this.index;
	}

	bySlug(slug: string): ChannelRow | undefined {
		return this.current().bySlug.get(slug);
	}

	byId(id: string): ChannelRow | undefined {
		return this.current().byId.get(id);
	}

	/** The web channel that owns this publishable key (what the widget sends). */
	byPublishableKey(key: string): ChannelRow | undefined {
		return this.current().byPublishableKey.get(key);
	}

	/**
	 * Whether any enabled web channel lists this origin. Used for CORS
	 * preflights, which carry no widget credentials to pin a channel.
	 */
	isWebOrigin(origin: string): boolean {
		return this.current().webOrigins.has(origin);
	}

	/** The channel's reply system prompt (persona + fixed rules); the standard one for a channel without overrides. */
	replyPrompt(channelId: string): string {
		return this.current().replyPrompts.get(channelId) ?? DEFAULT_REPLY_PROMPT;
	}

	/** Which staff limit of the channel is used up, if any. Spend is read fresh: every flush moves it. */
	private limitReached({
		id,
		expiresAt,
		spendLimits = [],
	}: Served): "channel_expired" | "spend_limit" | null {
		const now = this.now();
		if (expiresAt != null && expiresAt <= now) return "channel_expired";
		const spent =
			id &&
			spendLimits.some(
				(limit) =>
					!limit.perVisitor && spentUsd(this.db, id, limit, now) >= limit.usd,
			);
		return spent ? "spend_limit" : null;
	}

	/**
	 * Why this channel's owner may not be served, or `null` when it may. Staff
	 * channels (no owner) never are. Only the balance stops channels, so the
	 * cached standing holds until a webhook or a debit refreshes it.
	 */
	suspension(channel: Served): {
		reason:
			| "no_plan"
			| "plan_expired"
			| "no_balance"
			| "channel_expired"
			| "spend_limit";
		since: number | null;
	} | null {
		const limit = this.limitReached(channel);
		if (limit) return { reason: limit, since: null };
		const owner = channel.ownerId;
		if (!owner) return null;
		let standing = this.standings.get(owner);
		if (!standing) {
			standing = standingOf(this.db, owner, this.now());
			this.standings.set(owner, standing);
		}
		return standing.ok
			? null
			: { reason: standing.reason, since: standing.since };
	}

	private visitorLimitReached(
		{ id, spendLimits = [] }: Served,
		visitorId: string,
		ipHash: string | null,
	): boolean {
		return spendLimits.some(
			(limit) =>
				limit.perVisitor &&
				id !== undefined &&
				// The address too: a cleared browser is a new visitor, not a new budget.
				[{ visitorId }, ...(ipHash ? [{ ipHash }] : [])].some(
					(who) => spentUsd(this.db, id, limit, this.now(), who) >= limit.usd,
				),
		);
	}

	/**
	 * Reserve one request hold on the channel owner's balance, or `null` when the
	 * balance minus the holds in flight cannot cover it (answer 402). Read and
	 * claim happen in one synchronous step, so parallel requests cannot both pass.
	 * Call the returned function when the request's stream ends (after its usage
	 * is debited); a hold left behind lapses after `HOLD_TTL_MS`. Staff channels
	 * hold nothing. A `visitorId` whose own limit is used up gets `null` too.
	 */
	reserve(
		channel: Served,
		visitorId?: string,
		ipHash: string | null = null,
	): (() => void) | null {
		// shortcut: nothing is held, so requests already in flight can overshoot the channel's limit.
		if (this.limitReached(channel)) return null;
		if (visitorId && this.visitorLimitReached(channel, visitorId, ipHash))
			return null;
		const owner = channel.ownerId;
		if (!owner) return () => {};
		const now = this.now();
		const held = this.holds.get(owner) ?? new Map<number, number>();
		for (const [id, until] of held) if (until <= now) held.delete(id);
		const free = balanceNano(this.db, owner) - held.size * REQUEST_HOLD_NANO;
		if (free < REQUEST_HOLD_NANO) return null;
		const id = this.nextHold++;
		held.set(id, now + HOLD_TTL_MS);
		this.holds.set(owner, held);
		return () => {
			held.delete(id);
		};
	}

	/** Forget one account's standing: a webhook or a debit changed what it is built from. */
	refreshStanding(accountId: string): void {
		this.standings.delete(accountId);
	}

	invalidate(): void {
		this.index = null;
	}
}
