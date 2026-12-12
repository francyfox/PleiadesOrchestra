import { createHmac, timingSafeEqual } from "node:crypto";
import { findAdmin } from "../admins/admins.service.ts";
import type { AdminDb } from "../database/database.ts";

export const MCP_KEY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const PREFIX = "plm_";

// The key carries the admin's token hash in its signature: rotating the staff token
// (or deleting/banning the account) kills every key. shortcut: no per-key revoke list, add a table when one key must die alone.
const sign = (secret: string, id: string, exp: number, tokenHash: string) =>
	createHmac("sha256", secret)
		.update(`${id}.${exp}.${tokenHash}`)
		.digest("base64url");

/** A stateless key `plm_<adminId>.<expiresAt>.<signature>`, valid 30 days; shown once by the caller. */
export async function issueMcpKey(
	ctx: { db: AdminDb; secret: string; now: () => number },
	adminId: string,
): Promise<{ key: string; expiresAt: number } | null> {
	const admin = await findAdmin(ctx.db, adminId);
	if (!admin?.tokenHash) return null;
	const expiresAt = ctx.now() + MCP_KEY_TTL_MS;
	const signature = sign(ctx.secret, admin.id, expiresAt, admin.tokenHash);
	return { key: `${PREFIX}${admin.id}.${expiresAt}.${signature}`, expiresAt };
}

/** The staff account behind a valid, unexpired key; null for anything else (banned accounts included). */
export async function verifyMcpKey(
	ctx: { db: AdminDb; secret: string; now: () => number },
	key: string,
) {
	if (!key.startsWith(PREFIX)) return null;
	const [id, exp, signature, ...rest] = key.slice(PREFIX.length).split(".");
	const expiresAt = Number(exp);
	if (!id || !signature || rest.length || !(expiresAt > ctx.now())) return null;
	const admin = await findAdmin(ctx.db, id);
	if (!admin?.tokenHash || admin.banned === true) return null;
	const expected = Buffer.from(
		sign(ctx.secret, id, expiresAt, admin.tokenHash),
	);
	const given = Buffer.from(signature);
	return given.length === expected.length && timingSafeEqual(given, expected)
		? admin
		: null;
}
