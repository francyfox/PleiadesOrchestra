export const MCP_CLIENTS = [
	"claude",
	"cursor",
	"codex",
	"kimi",
	"openai",
] as const;
export type McpClient = (typeof MCP_CLIENTS)[number];

const NAME = "pleiades-admin";

/** What to paste into each client to connect it to the panel's MCP server (`url` is `…/api/mcp-server`). */
export function mcpCommands(
	url: string,
	key: string,
): Record<McpClient, string> {
	const header = `Authorization: Bearer ${key}`;
	return {
		claude: `claude mcp add --transport http ${NAME} ${url} --header "${header}"`,
		kimi: `kimi mcp add --transport http ${NAME} ${url} --header "${header}"`,
		cursor: JSON.stringify(
			{
				mcpServers: {
					[NAME]: { url, headers: { Authorization: `Bearer ${key}` } },
				},
			},
			null,
			2,
		),
		codex: `[mcp_servers.${NAME}]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${key}" }`,
		openai: JSON.stringify(
			{
				type: "mcp",
				server_label: NAME,
				server_url: url,
				headers: { Authorization: `Bearer ${key}` },
				require_approval: "never",
			},
			null,
			2,
		),
	};
}

/** Where each snippet goes; the shell ones are run as they are. */
export const MCP_TARGET: Record<McpClient, string> = {
	claude: "shell",
	kimi: "shell",
	cursor: "~/.cursor/mcp.json",
	codex: "~/.codex/config.toml",
	openai: "Responses API: tools[]",
};
