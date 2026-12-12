import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { isStaff } from "../accounts/accounts.schema.ts";
import { type AdminDb, schema } from "../database/database.ts";

export const MCP_KEY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const PREFIX = "plm_";

type Ctx = { db: AdminDb; secret: string; now: () => number };

// The signature is tied to a secret of the account: a staff token's hash, a customer's password hash.
// Rotating the token / resetting the password, banning or deleting the account kills every key.
// shortcut: no per-key revoke list, add a table when one key must die alone.
const sign = (secret: string, id: string, exp: number, binding: string) =>
	createHmac("sha256", secret)
		.update(`${id}.${exp}.${binding}`)
		.digest("base64url");

async function findAccount(db: AdminDb, id: string) {
	const [user] = await db
		.select()
		.from(schema.user)
		.where(eq(schema.user.id, id));
	if (!user) return null;
	if (isStaff(user.level)) return { user, binding: user.tokenHash };
	const [credential] = await db
		.select({ password: schema.account.password })
		.from(schema.account)
		.where(
			and(
				eq(schema.account.userId, id),
				eq(schema.account.providerId, "credential"),
			),
		);
	return { user, binding: credential?.password ?? null };
}

/** A stateless key `plm_<accountId>.<expiresAt>.<signature>`, valid 30 days; shown once by the caller. */
export async function issueMcpKey(
	ctx: Ctx,
	accountId: string,
): Promise<{ key: string; expiresAt: number } | null> {
	const found = await findAccount(ctx.db, accountId);
	if (!found?.binding || found.user.banned === true) return null;
	const expiresAt = ctx.now() + MCP_KEY_TTL_MS;
	const signature = sign(ctx.secret, found.user.id, expiresAt, found.binding);
	return {
		key: `${PREFIX}${found.user.id}.${expiresAt}.${signature}`,
		expiresAt,
	};
}

/** The account (staff or customer) behind a valid, unexpired key; null for anything else (banned accounts included). */
export async function verifyMcpKey(ctx: Ctx, key: string) {
	if (!key.startsWith(PREFIX)) return null;
	const [id, exp, signature, ...rest] = key.slice(PREFIX.length).split(".");
	const expiresAt = Number(exp);
	if (!id || !signature || rest.length || !(expiresAt > ctx.now())) return null;
	const found = await findAccount(ctx.db, id);
	if (!found?.binding || found.user.banned === true) return null;
	const expected = Buffer.from(sign(ctx.secret, id, expiresAt, found.binding));
	const given = Buffer.from(signature);
	return given.length === expected.length && timingSafeEqual(given, expected)
		? found.user
		: null;
}
