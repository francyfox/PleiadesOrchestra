import { expect, test } from "bun:test";
import { MCP_CLIENTS, mcpCommands } from "./mcp-connect.ts";

test("every client's snippet carries the url and the key; JSON ones parse", () => {
	const commands = mcpCommands("https://x.test/api/mcp-server", "plm_k");
	for (const client of MCP_CLIENTS) {
		expect(commands[client]).toContain("https://x.test/api/mcp-server");
		expect(commands[client]).toContain("Bearer plm_k");
	}
	expect(() => JSON.parse(commands.cursor)).not.toThrow();
	expect(() => JSON.parse(commands.openai)).not.toThrow();
});
