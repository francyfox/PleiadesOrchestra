import slugify from "@sindresorhus/slugify";
import { asc, count, eq, inArray, type SQL } from "drizzle-orm";
import { channels, llmCalls } from "../database/database.schema.ts";
import type { Db } from "../database/database.ts";
import { limitOffset, type PageParams } from "../http/http.service.ts";
import { randomToken, sha256Hex } from "../security/security.service.ts";
import {
	nextSpendLimits,
	type SpendLimit,
	spentUsd,
} from "./channel-limits.service.ts";
import type { AccessMode, ChannelRow } from "./channels.types.ts";

export class SlugTakenError extends Error {}

/** Public shape of a channel — never includes `secretKeyHash`. */
export function toChannel(db: Db, row: ChannelRow, now: number) {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		kind: row.kind,
		accessMode: row.accessMode,
		allowedOrigins: row.allowedOrigins,
		catalogLanguage: row.catalogLanguage,
		publishableKey: row.publishableKey,
		disabledAt: row.disabledAt,
		createdAt: row.createdAt,
		ownerId: row.ownerId,
		intentSets: row.intentSets,
		severalTasks: row.severalTasks,
		expiresAt: row.expiresAt,
		spendLimits: row.spendLimits.map((limit) => ({
			usd: limit.usd,
			everyHours: limit.everyHours,
			...(limit.perVisitor
				? { perVisitor: true }
				: { spentUsd: spentUsd(db, row.id, limit, now) }),
		})),
	};
}

function findChannel(db: Db, id: string): ChannelRow | undefined {
	return db.select().from(channels).where(eq(channels.id, id)).get();
}

/** A fresh publishable key (`pk_…`) and secret key (`sk_…`, shown once, stored hashed). */
function newKeyPair() {
	const secretKey = randomToken("sk_", 32);
	return {
		secretKey,
		publishableKey: randomToken("pk_", 24),
		secretKeyHash: sha256Hex(secretKey),
	};
}

export function listChannels(
	db: Db,
	paging: PageParams & { ownerId?: string } = {},
	now = Date.now(),
) {
	const { limit, offset } = limitOffset(paging);
	const where: SQL | undefined = paging.ownerId
		? eq(channels.ownerId, paging.ownerId)
		: undefined;
	const query = db
		.select()
		.from(channels)
		.where(where)
		.orderBy(asc(channels.createdAt), asc(channels.id));
	const rows =
		limit === undefined
			? query.all()
			: query
					.limit(limit)
					.offset(offset ?? 0)
					.all();
	const total =
		db.select({ value: count() }).from(channels).where(where).get()?.value ?? 0;
	return { items: rows.map((row) => toChannel(db, row, now)), total };
}

type LimitInput = Omit<SpendLimit, "since">[];

/** The first free `name`, `name-2`, … ("channel" for a name with nothing to transliterate). */
function freeSlug(db: Db, name: string): string {
	const base = slugify(name) || "channel";
	const taken = new Set(
		db
			.select({ slug: channels.slug })
			.from(channels)
			.all()
			.map((row) => row.slug),
	);
	let slug = base;
	for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
	return slug;
}

export interface NewWebChannel {
	/** Left out = made from the name. */
	slug?: string;
	name: string;
	accessMode: AccessMode;
	allowedOrigins: string[];
	/** Defaults to `en`. */
	catalogLanguage?: string;
	/** Defaults to none: a new channel works from the site's own tools. */
	intentSets?: string[];
	severalTasks?: boolean;
	/** admin-api account id; left out = staff-owned. */
	ownerId?: string;
	expiresAt?: number | null;
	spendLimits?: LimitInput;
}

/** Only web channels are created at runtime; telegram/cli come from the seed migration. */
export function createWebChannel(db: Db, input: NewWebChannel, now: number) {
	const slug = input.slug ?? freeSlug(db, input.name);
	const slugTaken = db
		.select({ id: channels.id })
		.from(channels)
		.where(eq(channels.slug, slug))
		.get();
	if (slugTaken) throw new SlugTakenError(slug);

	const { secretKey, publishableKey, secretKeyHash } = newKeyPair();
	const row = db
		.insert(channels)
		.values({
			id: crypto.randomUUID(),
			slug,
			name: input.name,
			kind: "web",
			accessMode: input.accessMode,
			allowedOrigins: input.allowedOrigins,
			catalogLanguage: input.catalogLanguage ?? "en",
			intentSets: input.intentSets ?? [],
			severalTasks: input.severalTasks ?? false,
			publishableKey,
			secretKeyHash,
			createdAt: now,
			ownerId: input.ownerId ?? null,
			expiresAt: input.expiresAt,
			spendLimits: nextSpendLimits(input.spendLimits ?? [], [], now),
		})
		.returning()
		.get();
	return { channel: toChannel(db, row, now), secretKey };
}

export interface ChannelPatch {
	name?: string;
	accessMode?: AccessMode;
	allowedOrigins?: string[];
	catalogLanguage?: string;
	intentSets?: string[];
	severalTasks?: boolean;
	disabled?: boolean;
	/** Unix ms; `null` removes the limit. */
	expiresAt?: number | null;
	/** The whole list; a changed limit restarts its count, `[]` removes all. */
	spendLimits?: LimitInput;
}

/** Disabling keeps the original time if already disabled; enabling clears it. */
function nextDisabledAt(
	current: number | null,
	disabled: boolean | undefined,
	now: number,
): number | null {
	if (disabled === undefined) return current;
	return disabled ? (current ?? now) : null;
}

export function updateChannel(
	db: Db,
	id: string,
	patch: ChannelPatch,
	now: number,
) {
	const existing = findChannel(db, id);
	if (!existing) return null;
	const row = db
		.update(channels)
		.set({
			name: patch.name ?? existing.name,
			accessMode: patch.accessMode ?? existing.accessMode,
			allowedOrigins: patch.allowedOrigins ?? existing.allowedOrigins,
			catalogLanguage: patch.catalogLanguage ?? existing.catalogLanguage,
			intentSets: patch.intentSets ?? existing.intentSets,
			severalTasks: patch.severalTasks ?? existing.severalTasks,
			disabledAt: nextDisabledAt(existing.disabledAt, patch.disabled, now),
			expiresAt:
				patch.expiresAt === undefined ? existing.expiresAt : patch.expiresAt,
			spendLimits: patch.spendLimits
				? nextSpendLimits(patch.spendLimits, existing.spendLimits, now)
				: existing.spendLimits,
		})
		.where(eq(channels.id, id))
		.returning()
		.get();
	return toChannel(db, row, now);
}

/** New publishable + secret key pair; the old ones stop working immediately. */
export function rotateChannelKeys(db: Db, id: string, now = Date.now()) {
	if (!findChannel(db, id)) return null;
	const { secretKey, publishableKey, secretKeyHash } = newKeyPair();
	const row = db
		.update(channels)
		.set({ publishableKey, secretKeyHash })
		.where(eq(channels.id, id))
		.returning()
		.get();
	return { channel: toChannel(db, row, now), secretKey };
}

/**
 * Deletes every channel of an owner; visitors, messages, threads, runs… go with
 * them (FK cascade). `llm_calls` and subscriptions keep their rows with the
 * channel reference set to NULL (FK `set null`), so spend totals survive; what
 * holds visitor text (prompt, response, choices) is cleared.
 */
export function deleteOwnerChannels(db: Db, ownerId: string) {
	const owned = eq(channels.ownerId, ownerId);
	return db.transaction((tx) => {
		tx.update(llmCalls)
			.set({ prompt: null, response: null, choices: null })
			.where(
				inArray(
					llmCalls.channelId,
					tx.select({ id: channels.id }).from(channels).where(owned),
				),
			)
			.run();
		return tx.delete(channels).where(owned).returning({ id: channels.id }).all()
			.length;
	});
}
