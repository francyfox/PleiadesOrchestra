import { describe, expect, test } from "bun:test";
import {
	call,
	json,
	setRespond,
	signedIn,
	upstream,
	useHarness,
} from "../../app.harness.testing.ts";
import { MCP_KEY_TTL_MS } from "./mcp-server.service.ts";

useHarness();

const rpc = (key: string | undefined, body: unknown) =>
	call("/api/mcp-server", {
		method: "POST",
		body,
		origin: null,
		headers: {
			accept: "application/json, text/event-stream",
			...(key ? { authorization: `Bearer ${key}` } : {}),
		},
	});

async function newKey() {
	const cookie = await signedIn();
	const response = await call("/api/mcp-server/key", {
		method: "POST",
		cookie,
	});
	expect(response.status).toBe(200);
	return (await response.json()) as { key: string; expiresAt: number };
}

describe("admin MCP server", () => {
	test("a generated key lists the tools and reads through the orchestrator; it lasts 30 days", async () => {
		const { key, expiresAt } = await newKey();
		expect(expiresAt - Date.now()).toBeGreaterThan(MCP_KEY_TTL_MS - 60_000);

		const list = await rpc(key, {
			jsonrpc: "2.0",
			id: 1,
			method: "tools/list",
		});
		expect(list.status).toBe(200);
		const names = (
			(await list.json()) as { result: { tools: { name: string }[] } }
		).result.tools.map((tool) => tool.name);
		expect(names).toContain("admin_channels");

		setRespond(() => json({ items: [], total: 0 }));
		const run = await rpc(key, {
			jsonrpc: "2.0",
			id: 2,
			method: "tools/call",
			params: { name: "admin_channels", arguments: {} },
		});
		expect(run.status).toBe(200);
		expect(upstream.at(-1)?.url).toContain("/v1/admin/channels");
	});

	test("no key, a tampered key and a non-staff caller are refused", async () => {
		const { key } = await newKey();
		const ping = { jsonrpc: "2.0", id: 1, method: "tools/list" };
		expect((await rpc(undefined, ping)).status).toBe(401);
		expect((await rpc(`${key}x`, ping)).status).toBe(401);
		expect((await rpc("plm_a.9999999999999.b", ping)).status).toBe(401);
		expect((await call("/api/mcp-server/key", { method: "POST" })).status).toBe(
			401,
		);
	});
});
