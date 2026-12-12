import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Elysia, t } from "elysia";
import { z } from "zod";
import type { RouteDeps } from "../../app.types.ts";
import { requireAdmin } from "../auth/auth.service.ts";
import { ownerScope } from "../channels/channels.service.ts";
import { fetchMcpSites } from "../mcp/mcp.service.ts";
import type { OrchestratorClient } from "../orchestrator/orchestrator.ts";
import { issueMcpKey, verifyMcpKey } from "./mcp-server.service.ts";

const page = {
	page: z.number().int().positive().optional(),
	pageSize: z.number().int().positive().max(100).optional(),
};

const text = (value: unknown, isError = false) => ({
	content: [{ type: "text" as const, text: JSON.stringify(value) }],
	isError,
});

/** Run a read; an upstream failure is a tool error the model can read, not a protocol crash. */
const read = async (run: () => Promise<unknown>) => {
	try {
		return text(await run());
	} catch (error) {
		return text({ error: String(error) }, true);
	}
};

/**
 * The panel as read-only tools, over the same orchestrator client the panel's own routes use.
 * `ownerId` set = a customer: only the tools that take a scope, and every read carries it (a client value is never used).
 */
export function createAdminMcpServer(
	orchestrator: OrchestratorClient,
	ownerId?: string,
) {
	const server = new McpServer({ name: "pleiades-admin", version: "0.1.0" });
	const readOnly = { readOnlyHint: true };
	const tool = (
		name: string,
		description: string,
		inputSchema: Record<string, z.ZodType>,
		run: (args: never) => Promise<unknown>,
	) =>
		server.registerTool(
			name,
			{ description, inputSchema, annotations: readOnly },
			((args: never) => read(() => run(args))) as never,
		);

	tool("admin_stats", "Overall counters.", {}, () =>
		orchestrator.stats(ownerId),
	);
	tool("admin_channels", "Channels (sites), paged.", page, (args: object) =>
		orchestrator.listChannels({ ...args, ownerId }),
	);
	tool(
		"admin_requests",
		"User requests (Flow), paged; filter by status or intent.",
		{ ...page, status: z.string().optional(), intent: z.string().optional() },
		(args: object) => orchestrator.listRequests({ ...args, ownerId }),
	);
	tool(
		"admin_request",
		"One request with its steps, tool calls and model calls.",
		{ id: z.string().min(1) },
		({ id }: { id: string }) => orchestrator.getRequest(id, ownerId),
	);
	tool(
		"admin_visitors",
		"Visitors, newest first; `q` searches, `limit` up to 200.",
		{
			q: z.string().optional(),
			limit: z.number().int().positive().max(200).optional(),
		},
		(args: object) => orchestrator.listVisitors({ ...args, ownerId }),
	);
	tool(
		"admin_visitor",
		"One visitor with their messages.",
		{ id: z.string().min(1) },
		({ id }: { id: string }) => orchestrator.getVisitor(id, ownerId),
	);
	if (ownerId) return server;
	tool("admin_agents", "Model agents with a live health probe.", {}, () =>
		orchestrator.listAgents(),
	);
	tool(
		"admin_performance",
		"Latency and throughput of every model agent.",
		{},
		() => orchestrator.performance(),
	);
	tool(
		"admin_site_tools",
		"WebMCP tool catalogs the connected sites announced.",
		{},
		() => fetchMcpSites({ orchestrator }),
	);
	return server;
}

/**
 * `POST /api/mcp-server` — streamable-HTTP MCP, stateless (a fresh server per call), `Authorization: Bearer plm_…`.
 * `POST /api/mcp-server/key` — a signed-in account (staff or customer) gets a key (30 days).
 * Without `mcpKeySecret` both are off (404).
 */
export function mcpServerRoutes({
	auth,
	db,
	orchestrator,
	mcpKeySecret,
	now,
}: RouteDeps) {
	return new Elysia({ name: "admin-api.mcp-server", tags: ["mcp"] })
		.use(requireAdmin(auth))
		.guard({ account: true }, (app) =>
			app.post(
				"/mcp-server/key",
				async ({ account, status }) => {
					if (!mcpKeySecret) return status(404, { error: "not_found" });
					const issued = await issueMcpKey(
						{ db, secret: mcpKeySecret, now },
						account.id,
					);
					return issued ?? status(404, { error: "not_found" });
				},
				{
					response: {
						200: t.Object({ key: t.String(), expiresAt: t.Number() }),
						404: t.Object({ error: t.String() }),
					},
					detail: {
						summary: "Generate an MCP key (30 days)",
						description:
							"Shown once. Rotating the account's staff token revokes every key.",
					},
				},
			),
		)
		.post(
			"/mcp-server",
			async ({ request }) => {
				const key = /^Bearer (\S+)$/.exec(
					request.headers.get("authorization") ?? "",
				)?.[1];
				const account =
					mcpKeySecret && key
						? await verifyMcpKey({ db, secret: mcpKeySecret, now }, key)
						: null;
				if (!account) return new Response("unauthorized", { status: 401 });
				const server = createAdminMcpServer(orchestrator, ownerScope(account));
				const transport = new WebStandardStreamableHTTPServerTransport({
					sessionIdGenerator: undefined,
					enableJsonResponse: true,
				});
				await server.connect(transport);
				return transport.handleRequest(request);
			},
			{ parse: "none", detail: { hide: true } },
		);
}
