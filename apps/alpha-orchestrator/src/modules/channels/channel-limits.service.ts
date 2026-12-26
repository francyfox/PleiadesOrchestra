import { and, eq, gte, sql } from "drizzle-orm";
import { llmCalls } from "../database/database.schema.ts";
import type { Db } from "../database/database.ts";
import { NANO_USD } from "../ledger/ledger.service.ts";

export interface SpendLimit {
	usd: number;
	/** Length of the window that the limit restarts in, aligned to 00:00 UTC; null = one budget for all time. */
	everyHours: number | null;
	/** When the limit was set: a limit for all time counts from here. */
	since: number;
	/** Each visitor gets this budget of their own; absent = one for the whole channel. */
	perVisitor?: boolean;
}

/** USD of the channel's model calls (of one visitor's or one address's, if given) that the limit counts at `now`. */
// shortcut: a sum over llm_calls per request; keep a running total when a long-lived limit makes it slow.
export function spentUsd(
	db: Db,
	channelId: string,
	{ everyHours, since }: SpendLimit,
	now: number,
	who?: { visitorId: string } | { ipHash: string },
): number {
	const from =
		everyHours === null ? since : now - (now % (everyHours * 3_600_000));
	const row = db
		.select({ nano: sql<number>`total(${llmCalls.costNano})` })
		.from(llmCalls)
		.where(
			and(
				eq(llmCalls.channelId, channelId),
				gte(llmCalls.at, from),
				who &&
					("visitorId" in who
						? eq(llmCalls.visitorId, who.visitorId)
						: eq(llmCalls.ipHash, who.ipHash)),
			),
		)
		.get();
	return (row?.nano ?? 0) / NANO_USD;
}

/** The new list; a limit that did not change keeps counting from where it did. */
export function nextSpendLimits(
	next: Omit<SpendLimit, "since">[],
	current: SpendLimit[],
	now: number,
): SpendLimit[] {
	return next.map(({ usd, everyHours, perVisitor }) => ({
		usd,
		everyHours,
		...(perVisitor && { perVisitor }),
		since:
			current.find(
				(l) =>
					l.usd === usd &&
					l.everyHours === everyHours &&
					!l.perVisitor === !perVisitor,
			)?.since ?? now,
	}));
}
