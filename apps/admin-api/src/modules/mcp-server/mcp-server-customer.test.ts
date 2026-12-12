import { describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { fakeOrchestrator, testApp } from "../../app.testing.ts";
import { schema } from "../database/database.ts";

const SECRET = "test-secret-test-secret-test-secret";

/** A customer with a key, on an app whose orchestrator answers 404 for any detail (a foreign one). */
async function customer() {
	const orchestrator = fakeOrchestrator((call) =>
		call.path.startsWith("/v1/admin/requests/") ||
		call.path.startsWith("/v1/admin/visitors/")
			? Response.json({ message: "not found" }, { status: 404 })
			: Response.json({ items: [], total: 0 }),
	);
	const t = testApp({
		orchestrator: orchestrator.client,
		mcpKeySecret: SECRET,
	});
	const cookie = await t.signedUser();
	const me = await (await t.call("/api/user/me", { cookie })).json();
	const issued = await t.call("/api/mcp-server/key", {
		method: "POST",
		cookie,
	});
	expect(issued.status).toBe(200);
	const { key } = (await issued.json()) as { key: string };
	const rpc = (body: unknown, bearer = key) =>
		t.app.handle(
			new Request("http://localhost/api/mcp-server", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					accept: "application/json, text/event-stream",
					authorization: `Bearer ${bearer}`,
				},
				body: JSON.stringify(body),
			}),
		);
	const callTool = (name: string, args: Record<string, unknown> = {}) =>
		rpc({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/call",
			params: { name, arguments: args },
		});
	return { t, me: me as { id: string }, key, rpc, callTool, orchestrator };
}

describe("customer MCP key", () => {
	test("lists only the scoped read tools: nothing staff-only", async () => {
		const { rpc } = await customer();
		const list = await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
		expect(list.status).toBe(200);
		const names = (
			(await list.json()) as { result: { tools: { name: string }[] } }
		).result.tools
			.map((tool) => tool.name)
			.sort();
		expect(names).toEqual([
			"admin_channels",
			"admin_request",
			"admin_requests",
			"admin_stats",
			"admin_visitor",
			"admin_visitors",
		]);
	});

	test("every upstream read carries the account's own ownerId; a client-supplied one is ignored", async () => {
		const { me, callTool, orchestrator } = await customer();
		await callTool("admin_channels", { ownerId: "someone-else" });
		await callTool("admin_requests", { ownerId: "someone-else" });
		await callTool("admin_visitors", { ownerId: "someone-else" });
		await callTool("admin_stats", { ownerId: "someone-else" });
		await callTool("admin_request", { id: "foreign", ownerId: "someone-else" });
		await callTool("admin_visitor", { id: "foreign", ownerId: "someone-else" });
		const reads = orchestrator.calls.filter((call) =>
			call.path.startsWith("/v1/admin/"),
		);
		expect(reads).toHaveLength(6);
		for (const read of reads) {
			expect(read.method).toBe("GET");
			expect(read.path).toContain(`ownerId=${me.id}`);
			expect(read.path).not.toContain("someone-else");
		}
	});

	test("a foreign request or visitor is the orchestrator's 404, shown as a tool error, never data", async () => {
		const { callTool } = await customer();
		for (const tool of ["admin_request", "admin_visitor"]) {
			const response = await callTool(tool, { id: "foreign" });
			const body = (await response.json()) as {
				result: { isError: boolean; content: { text: string }[] };
			};
			expect(body.result.isError).toBe(true);
		}
	});

	test("a banned or deleted account's key stops working", async () => {
		const { t, me, rpc } = await customer();
		const ping = { jsonrpc: "2.0", id: 1, method: "tools/list" };
		expect((await rpc(ping)).status).toBe(200);
		await t.db
			.update(schema.user)
			.set({ banned: true })
			.where(eq(schema.user.id, me.id));
		expect((await rpc(ping)).status).toBe(401);
		await t.db.delete(schema.user).where(eq(schema.user.id, me.id));
		expect((await rpc(ping)).status).toBe(401);
	});

	test("a password reset (a new credential hash) revokes the key", async () => {
		const { t, me, rpc } = await customer();
		await t.db
			.update(schema.account)
			.set({ password: "another-hash" })
			.where(eq(schema.account.userId, me.id));
		const response = await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
		expect(response.status).toBe(401);
	});
});
