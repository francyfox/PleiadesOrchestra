import { describe, expect, test } from "bun:test";
import type {
	Agent,
	AgentStreamEvent,
	DecisionAgent,
	DecisionAnswer,
	GoapAction,
	IncomingMessage,
	WebMcpToolDescriptor,
} from "@repo/core";
import { InMemoryWorldStateStore } from "@repo/core";
import { eq } from "drizzle-orm";
import { type AppDeps, createApp } from "../../app.ts";
import { ActiveRuns } from "../active-runs/active-runs.ts";
import { createBlockedIp } from "../blocked-ips/blocked-ips.service.ts";
import { ChannelDirectory } from "../channel-directory/channel-directory.ts";
import { createWebChannel } from "../channels/channels.service.ts";
import {
	channels,
	mcpCatalogs,
	planRuns,
	visitors,
	visitorTokens,
} from "../database/database.schema.ts";
import { testDb } from "../database/database.testing.ts";
import { SqliteHistoryStore } from "../history/history.ts";
import {
	markInterruptedRuns,
	startPlanRun,
} from "../plan-runs/plan-runs.service.ts";
import { listRequests } from "../requests/requests.service.ts";
import { RunBinding } from "../run-binding/run-binding.ts";
import { BROWSER_WAIT_TIMEOUT_MS } from "../run-stream/run-stream.service.ts";
import { expireStaleWaits } from "../waiting-runs/waiting-runs.service.ts";
import { SqliteWorldStateStore } from "../world-state/world-state.ts";
import type { WidgetOptions } from "./widget.types.ts";

const ORIGIN = "https://shop.example";
const IP = "203.0.113.7";
const SALT = "salt";
const HOUR_MS = 60 * 60 * 1000;

const decisionAgent: DecisionAgent = { decide: async () => ({}) };

function setup(
	widget: Partial<WidgetOptions> = {},
	overrides: Partial<AppDeps> = {},
) {
	const db = testDb();
	const runs = new RunBinding();
	const store = new SqliteHistoryStore(db, 10, runs);
	const calls: IncomingMessage[] = [];
	const agent: Agent = {
		async *handleMessageStream(message): AsyncGenerator<AgentStreamEvent> {
			calls.push(message);
			yield { type: "delta", text: "reply" };
			await store.append(
				{ threadId: message.threadId, userId: message.userId },
				[
					// `historyText: ""` = the turn was stored when the run began.
					...(message.historyText === ""
						? []
						: [
								{
									role: "user" as const,
									content: message.historyText ?? message.chunks.join(" "),
								},
							]),
					{ role: "assistant", content: "reply" },
				],
			);
			yield { type: "done", elapsedMs: 1 };
		},
		resetThread: (threadId) => store.reset(threadId),
	};
	const clock = { now: 1_000_000 };
	const directory = new ChannelDirectory(db);
	const app = createApp({
		agent,
		decisionAgent,
		apiKey: "transport-key",
		adminApiKey: "admin-key",
		maxChunkChars: 100,
		db,
		channels: directory,
		runs,
		historyStore: store,
		ipHashSalt: SALT,
		now: () => clock.now,
		widget: { clientIpSource: "xff-rightmost", ...widget },
		...overrides,
	});
	const shop = createWebChannel(
		db,
		{
			slug: "shop",
			name: "Shop",
			accessMode: "open",
			allowedOrigins: [ORIGIN],
			intentSets: ["shop"],
		},
		clock.now,
	);
	directory.invalidate();
	return {
		db,
		app,
		calls,
		clock,
		directory,
		shop,
		publishableKey: shop.channel.publishableKey as string,
	};
}

type Ctx = ReturnType<typeof setup>;

function widgetRequest(
	path: string,
	init: {
		method?: string;
		token?: string;
		publishableKey?: string;
		origin?: string | null;
		ip?: string;
		body?: unknown;
		acceptEncoding?: string;
	} = {},
): Request {
	const headers: Record<string, string> = {
		"x-forwarded-for": init.ip ?? IP,
	};
	if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
	if (init.token) headers["x-visitor-token"] = init.token;
	if (init.publishableKey) headers["x-publishable-key"] = init.publishableKey;
	if (init.body !== undefined) headers["content-type"] = "application/json";
	if (init.acceptEncoding) headers["accept-encoding"] = init.acceptEncoding;
	return new Request(`http://harness.local${path}`, {
		method: init.method ?? "POST",
		headers,
		body: init.body === undefined ? undefined : JSON.stringify(init.body),
	});
}

async function newVisitor(ctx: Ctx, ip = IP): Promise<string> {
	const response = await ctx.app.handle(
		widgetRequest("/v1/widget/visitors", {
			publishableKey: ctx.publishableKey,
			ip,
		}),
	);
	expect(response.status).toBe(201);
	return ((await response.json()) as { visitorToken: string }).visitorToken;
}

async function newThread(ctx: Ctx, token: string): Promise<string> {
	const response = await ctx.app.handle(
		widgetRequest("/v1/widget/threads", { token }),
	);
	expect(response.status).toBe(201);
	return ((await response.json()) as { threadId: string }).threadId;
}

function choiceAnswer(choice: string): DecisionAnswer {
	return {
		type: "choice",
		choice,
		probabilities: { [choice]: 1 },
	};
}

/** Classifies both the per-tool question (`createWebMcpActions`) and the per-message question (`classifyMessageIntent`) as the same intent — this test only needs one tool/one intent throughout. */
function classifyingDecisionAgent(intent: string): DecisionAgent {
	return {
		async decide(_state, questions) {
			const result: Record<string, DecisionAnswer> = {};
			if (questions.intent) result.intent = choiceAnswer(intent);
			return result;
		},
	};
}

/** Sends a message that makes the planner wait on a browser tool; returns that `tool_call` line. */
async function askedToolCall(
	ctx: Ctx,
	token: string,
	threadId: string,
	text = "the cheapest laptop please",
): Promise<{ type: string; tool: string; callId: string }> {
	const response = await ctx.app.handle(
		widgetRequest("/v1/widget/messages", { token, body: { threadId, text } }),
	);
	const lines = (await response.text())
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line));
	const last = lines.at(-1);
	expect(last?.type).toBe("tool_call");
	return last;
}

/** `POST /v1/widget/tool-results` and the NDJSON lines it streams. */
async function sendToolResult(
	ctx: Ctx,
	token: string,
	body: { threadId: string; callId: string; tool: string },
) {
	const response = await ctx.app.handle(
		widgetRequest("/v1/widget/tool-results", {
			token,
			body: { ...body, result: { ok: true }, isError: false },
		}),
	);
	return (await response.text())
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line));
}

/** `POST /v1/widget/tools` — what the widget calls once when its panel opens, not on every message (see docs/trust/drafts/decider-autonomous-webmcp.md). */
async function registerTools(
	ctx: Ctx,
	token: string,
	threadId: string,
	webmcpTools: WebMcpToolDescriptor[],
): Promise<Response> {
	const response = await ctx.app.handle(
		widgetRequest("/v1/widget/tools", {
			token,
			body: { threadId, webmcpTools },
		}),
	);
	expect(response.status).toBe(204);
	// The route answers before the catalog is classified.
	await Bun.sleep(20);
	return response;
}

function sendMessage(
	ctx: Ctx,
	token: string,
	threadId: string,
	text = "hello",
	ip = IP,
	customerContext?: Record<string, string | number | boolean>,
) {
	return ctx.app.handle(
		widgetRequest("/v1/widget/messages", {
			token,
			ip,
			body: {
				threadId,
				text,
				...(customerContext ? { customerContext } : {}),
			},
		}),
	);
}

function visitorRow(ctx: Ctx) {
	const row = ctx.db.select().from(visitorTokens).get();
	if (!row) throw new Error("no visitor");
	return ctx.db
		.select()
		.from(visitors)
		.where(eq(visitors.id, row.visitorId))
		.get();
}

describe("CORS preflight", () => {
	test("an origin allowed by some web channel gets the CORS headers", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", { method: "OPTIONS" }),
		);
		expect(response.status).toBe(204);
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
		expect(response.headers.get("access-control-allow-headers")).toContain(
			"x-visitor-token",
		);
	});

	test("an unknown origin gets 403 and no CORS headers", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				method: "OPTIONS",
				origin: "https://evil.example",
			}),
		);
		expect(response.status).toBe(403);
		expect(response.headers.get("access-control-allow-origin")).toBeNull();
	});
});

describe("POST /v1/widget/visitors", () => {
	test("creates an anonymous visitor and returns a token; only its hash is stored", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(response.status).toBe(201);
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
		const body = (await response.json()) as {
			visitorToken: string;
			expiresAt: number;
		};
		expect(body.visitorToken.length).toBeGreaterThanOrEqual(43);
		expect(body.expiresAt).toBe(ctx.clock.now + 24 * HOUR_MS);

		const stored = ctx.db.select().from(visitorTokens).all();
		expect(stored).toHaveLength(1);
		expect(stored[0]?.tokenHash).not.toBe(body.visitorToken);
		expect(visitorRow(ctx)).toMatchObject({
			kind: "anonymous",
			externalUserId: null,
			channelId: ctx.shop.channel.id,
		});
	});

	test("unknown publishable key → 401", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", { publishableKey: "pk_nope" }),
		);
		expect(response.status).toBe(401);
	});

	test("origin not in the channel's allowedOrigins → 403, nobody created", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
				origin: "https://evil.example",
			}),
		);
		expect(response.status).toBe(403);
		expect(ctx.db.select().from(visitors).all()).toHaveLength(0);
	});

	test("missing Origin → 403", async () => {
		const ctx = setup();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
				origin: null,
			}),
		);
		expect(response.status).toBe(403);
	});

	test("disabled channel → 403", async () => {
		const ctx = setup();
		ctx.db
			.update(channels)
			.set({ disabledAt: 1 })
			.where(eq(channels.id, ctx.shop.channel.id))
			.run();
		ctx.directory.invalidate();
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(response.status).toBe(403);
	});

	test("blocked IP (global or for this channel, not expired) → 403", async () => {
		const ctx = setup();
		createBlockedIp(
			ctx.db,
			{ ip: IP, reason: "spam", expiresInHours: 1 },
			SALT,
			ctx.clock.now,
		);
		const blocked = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(blocked.status).toBe(403);

		ctx.clock.now += 2 * HOUR_MS;
		const expired = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(expired.status).toBe(201);
	});

	test("too many visitors from one IP → 429", async () => {
		const ctx = setup({ visitorsPerHourPerIp: 2 });
		await newVisitor(ctx);
		await newVisitor(ctx);
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(response.status).toBe(429);
		// A different IP is unaffected.
		await newVisitor(ctx, "198.51.100.1");
	});

	test("a client-written X-Forwarded-For head can't dodge an IP block", async () => {
		const ctx = setup({ clientIpSource: "xff-rightmost", trustedProxyHops: 1 });
		createBlockedIp(
			ctx.db,
			{ ip: IP, reason: "spam", expiresInHours: 1 },
			SALT,
			ctx.clock.now,
		);
		// The proxy appends the real address; the spoofed head must be ignored.
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
				ip: `198.51.100.${Math.floor(Math.random() * 250)}, ${IP}`,
			}),
		);
		expect(response.status).toBe(403);
	});

	test("with CLIENT_IP_SOURCE=socket, X-Forwarded-For is ignored for IP blocking", async () => {
		const ctx = setup({ clientIpSource: "socket" });
		createBlockedIp(
			ctx.db,
			{ ip: IP, reason: "spam", expiresInHours: 1 },
			SALT,
			ctx.clock.now,
		);
		await newVisitor(ctx);
	});
});

describe("widget threads and messages", () => {
	test("full flow: thread → message streams NDJSON → history readable", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		const response = await sendMessage(ctx, token, threadId, "hello");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain(
			"application/x-ndjson",
		);
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
		const lines = (await response.text())
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));
		expect(lines.map((line) => line.type)).toEqual(["delta", "done"]);
		expect(response.headers.get("content-encoding")).toBeNull();

		expect(ctx.calls).toHaveLength(1);
		expect(ctx.calls[0]?.threadId).toBe(threadId);
		expect(ctx.calls[0]?.userId).toBe(visitorRow(ctx)?.id as string);

		const history = await ctx.app.handle(
			widgetRequest(`/v1/widget/threads/${threadId}/messages`, {
				method: "GET",
				token,
			}),
		);
		expect(history.status).toBe(200);
		const body = (await history.json()) as {
			items: { role: string; content: string }[];
		};
		expect(body.items.map((item) => [item.role, item.content])).toEqual([
			["user", "hello"],
			["assistant", "reply"],
		]);
	});

	test("the history gives back what the user typed, line breaks and indentation included — the model's prompt is normalized, the stored turn is not", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const typed = "Список:\n- сыр\n- молоко\n\n\tс отступом";

		await (await sendMessage(ctx, token, threadId, typed)).text();

		// What the model is told is still one line.
		expect(ctx.calls[0]?.chunks.join(" ")).toBe(
			"Список: - сыр - молоко с отступом",
		);
		const history = await ctx.app.handle(
			widgetRequest(`/v1/widget/threads/${threadId}/messages`, {
				method: "GET",
				token,
			}),
		);
		const body = (await history.json()) as {
			items: { role: string; content: string }[];
		};
		expect(body.items[0]).toMatchObject({ role: "user", content: typed });
	});

	test("the visitor's message is in the history from the start of the run, even if the reply never comes", async () => {
		const ctx = setup(
			{},
			{
				agent: {
					// biome-ignore lint/correctness/useYield: the model dies before saying anything
					async *handleMessageStream() {
						throw new Error("model down");
					},
					async resetThread() {},
				},
			},
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		await (await sendMessage(ctx, token, threadId, "buy 1 bread")).text();

		const history = await ctx.app.handle(
			widgetRequest(`/v1/widget/threads/${threadId}/messages`, {
				method: "GET",
				token,
			}),
		);
		const body = (await history.json()) as {
			items: { role: string; content: string }[];
		};
		expect(body.items.map((item) => [item.role, item.content])).toEqual([
			["user", "buy 1 bread"],
		]);
	});

	test("gzips the NDJSON stream when the client sends accept-encoding: gzip", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				token,
				body: { threadId, text: "hello" },
				acceptEncoding: "gzip, deflate, br",
			}),
		);

		expect(response.status).toBe(200);
		expect(response.headers.get("content-encoding")).toBe("gzip");
		const gunzip = new DecompressionStream(
			"gzip",
		) as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
		const lines = (
			await new Response(
				(response.body as ReadableStream<Uint8Array>).pipeThrough(gunzip),
			).text()
		)
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));
		expect(lines.map((line) => line.type)).toEqual(["delta", "done"]);
	});

	test("another visitor's thread → 404 on write and read, model not called", async () => {
		const ctx = setup();
		const owner = await newVisitor(ctx);
		const threadId = await newThread(ctx, owner);
		const intruder = await newVisitor(ctx);

		const write = await sendMessage(ctx, intruder, threadId);
		expect(write.status).toBe(404);
		const read = await ctx.app.handle(
			widgetRequest(`/v1/widget/threads/${threadId}/messages`, {
				method: "GET",
				token: intruder,
			}),
		);
		expect(read.status).toBe(404);
		expect(ctx.calls).toHaveLength(0);
	});

	test("unknown or expired token → 401", async () => {
		const ctx = setup();
		const unknown = await ctx.app.handle(
			widgetRequest("/v1/widget/threads", { token: "nope" }),
		);
		expect(unknown.status).toBe(401);

		const token = await newVisitor(ctx);
		ctx.clock.now += 25 * HOUR_MS;
		const expired = await ctx.app.handle(
			widgetRequest("/v1/widget/threads", { token }),
		);
		expect(expired.status).toBe(401);
	});

	test("the client IP is stored on the visitor (plaintext, for admins) and follows the visitor", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx, "203.0.113.7");
		expect(visitorRow(ctx)?.lastIp).toBe("203.0.113.7");

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/threads", { token, ip: "198.51.100.9" }),
		);
		expect(response.status).toBe(201);
		expect(visitorRow(ctx)?.lastIp).toBe("198.51.100.9");
	});

	test("using the token slides its expiry and bumps lastSeenAt", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		ctx.clock.now += 20 * HOUR_MS;
		await newThread(ctx, token);
		const row = ctx.db.select().from(visitorTokens).get();
		expect(row?.expiresAt).toBe(ctx.clock.now + 24 * HOUR_MS);
		expect(visitorRow(ctx)?.lastSeenAt).toBe(ctx.clock.now);

		// 20h later is past the original expiry, but within the slid one.
		ctx.clock.now += 20 * HOUR_MS;
		await newThread(ctx, token);
	});

	test("token from another origin than its channel allows → 403", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/threads", {
				token,
				origin: "https://evil.example",
			}),
		);
		expect(response.status).toBe(403);
	});

	test("blocked visitor → empty 403, model not called", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		ctx.db
			.update(visitors)
			.set({ blockedAt: 1 })
			.where(eq(visitors.id, visitorRow(ctx)?.id as string))
			.run();

		const response = await sendMessage(ctx, token, threadId);
		expect(response.status).toBe(403);
		expect(await response.text()).toBe("");
		expect(ctx.calls).toHaveLength(0);
	});

	test("whitelist-mode channel: a visitor who isn't whitelisted → 403", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		ctx.db
			.update(channels)
			.set({ accessMode: "whitelist" })
			.where(eq(channels.id, ctx.shop.channel.id))
			.run();
		ctx.directory.invalidate();

		const response = await sendMessage(ctx, token, threadId);
		expect(response.status).toBe(403);
		expect(ctx.calls).toHaveLength(0);
	});

	test("blocked IP → 403 on messages too", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		createBlockedIp(
			ctx.db,
			{
				ip: IP,
				channelId: ctx.shop.channel.id,
				reason: "spam",
				expiresInHours: 1,
			},
			SALT,
			ctx.clock.now,
		);
		const response = await sendMessage(ctx, token, threadId);
		expect(response.status).toBe(403);
		expect(ctx.calls).toHaveLength(0);
	});

	test("text over the limit → 413, model not called", async () => {
		const ctx = setup({ maxTextChars: 5 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const response = await sendMessage(ctx, token, threadId, "too long text");
		expect(response.status).toBe(413);
		expect(ctx.calls).toHaveLength(0);
	});

	test("customerContext is forwarded into WorldState under a customer: prefix", async () => {
		let seen: Record<string, unknown> | undefined;
		const probe: GoapAction = {
			name: "probe",
			// Cheaper than the static `generateReply` (cost 5) — the planner
			// picks this one, so its `execute()` observes the merged state.
			cost: 0,
			preconditions: {},
			effects: { replied: true },
			async execute(ctx) {
				seen = {
					city: ctx.state["customer:city"],
					country: ctx.state["customer:country"],
				};
				return { replied: true };
			},
		};
		const ctx = setup({}, { threadActionsFor: () => [probe] });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		const response = await sendMessage(ctx, token, threadId, "hello", IP, {
			city: "Qyzylorda",
			country: "Kazakhstan",
		});
		// The plan only actually runs while the NDJSON stream is drained.
		await response.text();

		expect(response.status).toBe(200);
		expect(ctx.calls).toHaveLength(0);
		expect(seen).toEqual({ city: "Qyzylorda", country: "Kazakhstan" });
	});

	test("replyTo reaches the run as a turn fact; too long is 422; absent still works", async () => {
		let seen: unknown = "unset";
		const probe: GoapAction = {
			name: "probe",
			cost: 0,
			preconditions: {},
			effects: { replied: true },
			async execute(c) {
				seen = c.state.replyTo;
				return { replied: true };
			},
		};
		const ctx = setup({}, { threadActionsFor: () => [probe] });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const send = (body: Record<string, unknown>) =>
			ctx.app.handle(
				widgetRequest("/v1/widget/messages", {
					token,
					ip: IP,
					body: { threadId, text: "2", ...body },
				}),
			);

		const ok = await send({ replyTo: "1. Add A\n2. Add B" });
		await ok.text();
		expect(ok.status).toBe(200);
		expect(seen).toBe("1. Add A\n2. Add B");

		expect((await send({ replyTo: "x".repeat(2001) })).status).toBe(422);

		seen = "unset";
		await (await send({})).text();
		expect(seen).toBeUndefined();
	});

	test("clientDate and timeZone become turn facts, today falls back to the server's date, bad values are 422", async () => {
		let seen: Record<string, unknown> = {};
		const probe: GoapAction = {
			name: "probe",
			cost: 0,
			preconditions: {},
			effects: { replied: true },
			async execute(c) {
				seen = c.state;
				return { replied: true };
			},
		};
		const ctx = setup({}, { threadActionsFor: () => [probe] });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const send = (body: Record<string, unknown>) =>
			ctx.app.handle(
				widgetRequest("/v1/widget/messages", {
					token,
					ip: IP,
					body: { threadId, text: "hi", ...body },
				}),
			);

		await (
			await send({ clientDate: "2026-10-27", timeZone: "Asia/Almaty" })
		).text();
		expect(seen).toMatchObject({
			today: "2026-10-27",
			timeZone: "Asia/Almaty",
		});

		await (await send({})).text();
		expect(String(seen.today)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(seen.timeZone).toBeUndefined();

		for (const bad of [
			{ clientDate: "27.10.2026" },
			{ clientDate: "2026-02-30" },
			{ timeZone: "Mars/Olympus" },
			{ timeZone: "x".repeat(65) },
		])
			expect((await send(bad)).status).toBe(422);
	});

	test("customerContext larger than the text limit → 413, model not called", async () => {
		const ctx = setup({ maxTextChars: 20 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		const response = await sendMessage(ctx, token, threadId, "hi", IP, {
			note: "x".repeat(40),
		});

		expect(response.status).toBe(413);
		expect(ctx.calls).toHaveLength(0);
	});

	test("rate limit per visitor → 429", async () => {
		const ctx = setup({ messagesPerMinute: 1 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		expect((await sendMessage(ctx, token, threadId)).status).toBe(200);
		expect((await sendMessage(ctx, token, threadId)).status).toBe(429);
		ctx.clock.now += 60_000;
		expect((await sendMessage(ctx, token, threadId)).status).toBe(200);
	});

	test("tool results of a run are not counted as messages: a 12-item fan-out fits a 1-per-minute message limit", async () => {
		const ctx = setup({ messagesPerMinute: 1, ipMessagesPerMinute: 1 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const toolResult = () =>
			ctx.app.handle(
				widgetRequest("/v1/widget/tool-results", {
					token,
					body: {
						threadId,
						callId: "c",
						tool: "t",
						result: { ok: true },
						isError: false,
					},
				}),
			);
		for (let i = 0; i < 12; i++)
			expect((await toolResult()).status).not.toBe(429);
	});

	test("tool results have their own per-visitor limit → 429", async () => {
		const ctx = setup({ toolResultsPerMinute: 2 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const toolResult = () =>
			ctx.app.handle(
				widgetRequest("/v1/widget/tool-results", {
					token,
					body: {
						threadId,
						callId: "c",
						tool: "t",
						result: { ok: true },
						isError: false,
					},
				}),
			);
		expect((await toolResult()).status).not.toBe(429);
		expect((await toolResult()).status).not.toBe(429);
		expect((await toolResult()).status).toBe(429);
	});

	test("rate limit per IP applies across visitors → 429", async () => {
		const ctx = setup({ ipMessagesPerMinute: 1 });
		const first = await newVisitor(ctx);
		const second = await newVisitor(ctx);
		const firstThread = await newThread(ctx, first);
		const secondThread = await newThread(ctx, second);
		expect((await sendMessage(ctx, first, firstThread)).status).toBe(200);
		expect((await sendMessage(ctx, second, secondThread)).status).toBe(429);
	});

	test("widget routes don't accept the transport key as a substitute, and transport routes stay protected", async () => {
		const ctx = setup();
		const unauthenticated = await ctx.app.handle(
			new Request("http://harness.local/v1/messages", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ threadId: "t", userId: "u", text: "x" }),
			}),
		);
		expect(unauthenticated.status).toBe(401);
		const noToken = await ctx.app.handle(
			new Request("http://harness.local/v1/widget/threads", {
				method: "POST",
				headers: { authorization: "Bearer transport-key", origin: ORIGIN },
			}),
		);
		expect(noToken.status).toBe(401);
	});
});

describe("widget WebMCP round trip", () => {
	// "search" (not "addToCart") on purpose: PRECONDITIONS_BY_INTENT.addToCart
	// requires `itemSelected`, which nothing in this single-tool catalog can
	// produce — a real "no plan reached the goal" outcome (working as
	// designed, see docs/trust/drafts/decider-autonomous-webmcp.md's "Limitations"), just not
	// what this test is exercising. `search`'s preconditions are empty.
	const searchTool: WebMcpToolDescriptor = {
		name: "search_products",
		description: "Search the catalog",
		inputSchema: { type: "object", properties: { query: {} } },
	};

	test("a message that needs a WebMCP tool produces a tool_call line and persists a resumable checkpoint", async () => {
		const store = new InMemoryWorldStateStore();
		const ctx = setup(
			{},
			{
				decisionAgent: classifyingDecisionAgent("search"),
				worldStateStore: store,
			},
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				token,
				body: {
					threadId,
					text: "the cheapest laptop please",
				},
			}),
		);
		const text = await response.text();
		const lines = text
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));

		// `replied` and `catalogSearched` are independent facts (`generateReply`
		// and `search_products` share no precondition), so `plan()` is free to
		// order either action first — only the guarantee actually proven at
		// the executor level (`executor.test.ts`, "doesn't run any action
		// after the one that waits") applies: the stream must end on
		// `tool_call`, not `done`, whichever action ran (or didn't) before it.
		const last = lines.at(-1);
		expect(last).toMatchObject({
			type: "tool_call",
			tool: "search_products",
			arguments: {},
		});
		expect(typeof last?.callId).toBe("string");
		expect(lines.some((line) => line.type === "done")).toBe(false);

		const checkpoint = await store.load(threadId);
		expect(checkpoint).toMatchObject({
			goal: { replied: true, catalogSearched: true },
		});
	});

	test("POST /v1/widget/tool-results resumes with the browser's outcome and reaches done", async () => {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);
		const asked = await askedToolCall(ctx, token, threadId);

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/tool-results", {
				token,
				body: {
					threadId,
					callId: asked.callId,
					tool: "search_products",
					result: { ok: true },
					isError: false,
				},
			}),
		);
		const events = (await response.text())
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));

		expect(events.at(-1)).toMatchObject({ type: "done" });
		expect(ctx.calls).toHaveLength(1);
	});

	test("the run that resumes after a tool result belongs to the same request as the one that waited", async () => {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);
		const asked = await askedToolCall(ctx, token, threadId);
		await ctx.app
			.handle(
				widgetRequest("/v1/widget/tool-results", {
					token,
					body: {
						threadId,
						callId: asked.callId,
						tool: "search_products",
						result: { ok: true },
						isError: false,
					},
				}),
			)
			.then((response) => response.text());

		const runs = ctx.db
			.select()
			.from(planRuns)
			.orderBy(planRuns.createdAt, planRuns.id)
			.all();
		expect(runs).toHaveLength(2);
		const root = runs.find((run) => run.prompt !== null);
		expect(root?.prompt).toBe("the cheapest laptop please");
		expect(runs.map((run) => run.rootRunId)).toEqual([
			root?.id ?? null,
			root?.id ?? null,
		]);
	});

	test("the same tool catalog opened again is not classified again, and is remembered for the admin MCP page; a changed one is", async () => {
		let classifications = 0;
		const counting: DecisionAgent = {
			async decide(_state, questions) {
				const result: Record<string, DecisionAnswer> = {};
				if (questions.intent) {
					// A classification is asked in rounds: count it once, by its first round.
					const options =
						questions.intent.type === "choice"
							? Object.keys(questions.intent.criteria)
							: [];
					if (options.includes("chooseStore")) classifications += 1;
					result.intent = choiceAnswer("search");
				}
				return result;
			},
		};
		const ctx = setup({}, { decisionAgent: counting });
		const token = await newVisitor(ctx);
		// A name that says nothing, so the decision model is asked (names like `search_products` are read without it).
		const tool: WebMcpToolDescriptor = {
			name: "helper_tool",
			description: "Search the catalog",
		};
		const first = await newThread(ctx, token);
		const second = await newThread(ctx, token);

		await registerTools(ctx, token, first, [tool]);
		expect(classifications).toBe(1);

		// Same tools, another thread (or the panel opened again): no new decision call.
		await registerTools(ctx, token, second, [tool]);
		await registerTools(ctx, token, first, [tool]);
		expect(classifications).toBe(1);

		await registerTools(ctx, token, first, [
			{ ...tool, description: "Search the catalog by words" },
		]);
		expect(classifications).toBe(2);

		const rows = ctx.db.select().from(mcpCatalogs).all();
		expect(rows.map((row) => row.registrations).sort()).toEqual([1, 3]);
	});

	test("a tool catalog too large for a single message no longer 413s /v1/widget/messages — it's registered separately, once", async () => {
		const ctx = setup(
			{ maxTextChars: 50 },
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		// Larger than maxTextChars (50) on its own — would have 413'd the old
		// per-message `webmcpTools` field.
		const bigTool: WebMcpToolDescriptor = {
			name: "search_products",
			description: "x".repeat(200),
		};
		await registerTools(ctx, token, threadId, [bigTool]);

		const response = await sendMessage(ctx, token, threadId, "hi");

		expect(response.status).toBe(200);
	});

	test("registering the catalog once is reused across several messages, not resent", async () => {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);

		const first = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				token,
				body: { threadId, text: "find a laptop" },
			}),
		);
		const firstLine = (await first.text()).trim().split("\n").at(-1);
		expect(JSON.parse(firstLine ?? "{}")).toMatchObject({
			type: "tool_call",
			tool: "search_products",
		});

		// A second, independent message on a *fresh* thread — no per-message
		// webmcpTools, no re-registration — still sees the tool because
		// registration is per visitor's active tab, keyed by thread, and this
		// reuses the same one.
		const second = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				token,
				body: { threadId, text: "find a laptop again" },
			}),
		);
		expect(second.status).toBe(200);
	});

	test("registering an empty catalog clears it — later messages fall back to a plain reply", async () => {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);
		await registerTools(ctx, token, threadId, []);

		const response = await sendMessage(ctx, token, threadId, "find a laptop");
		const lines = (await response.text())
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));

		expect(lines.some((line) => line.type === "tool_call")).toBe(false);
		expect(lines.at(-1)).toMatchObject({ type: "done" });
	});

	test("POST /v1/widget/tools rejects a catalog larger than maxWebmcpToolsChars → 413", async () => {
		const ctx = setup(
			{ maxWebmcpToolsChars: 100 },
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/tools", {
				token,
				body: {
					threadId,
					webmcpTools: [
						{ name: "search_products", description: "x".repeat(200) },
					],
				},
			}),
		);

		expect(response.status).toBe(413);
	});

	test("POST /v1/widget/tool-results for another visitor's thread → 404, nothing resumed", async () => {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const owner = await newVisitor(ctx);
		const threadId = await newThread(ctx, owner);
		const intruder = await newVisitor(ctx);

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/tool-results", {
				token: intruder,
				body: {
					threadId,
					callId: "call-1",
					tool: "search_products",
					result: {},
				},
			}),
		);

		expect(response.status).toBe(404);
	});
});

describe("widget shopping flow: «купи 1 сыр»", () => {
	const choice = (value: string): DecisionAnswer => ({
		type: "choice",
		choice: value,
		probabilities: { [value]: 1 },
	});

	const INTENT_OF_TOOL: Record<string, string> = {
		choose_store: "chooseStore",
		search_products: "search",
		add_to_cart: "addToCart",
	};

	/** The decision model stand-in: tools by name, the message as a purchase, the store as Penny Pantry. */
	const decider: DecisionAgent = {
		async decide(state, questions) {
			const name = (state as { name?: string }).name;
			const answers: Record<string, DecisionAnswer> = {};
			for (const key of Object.keys(questions)) {
				answers[key] =
					key === "intent"
						? choice(name ? (INTENT_OF_TOOL[name] ?? "other") : "addToCart")
						: choice("Penny Pantry");
			}
			return answers;
		},
	};

	const productRequestAgent: Agent = {
		async *handleMessageStream() {
			yield { type: "delta", text: '{"query":"cheese","quantity":1}' };
			yield { type: "done", elapsedMs: 1 };
		},
		async resetThread() {},
	};

	const tools: WebMcpToolDescriptor[] = [
		{
			name: "choose_store",
			description: "Open one of the stores",
			inputSchema: {
				type: "object",
				properties: {
					store: {
						type: "string",
						enum: ["Greenleaf Market", "Penny Pantry"],
					},
				},
				required: ["store"],
			} as WebMcpToolDescriptor["inputSchema"],
		},
		{
			name: "search_products",
			description: "Search the open store",
			inputSchema: { type: "object", properties: { query: {} } },
		},
		{
			name: "add_to_cart",
			description: "Add products to the cart",
			inputSchema: {
				type: "object",
				properties: {
					items: {
						type: "array",
						items: {
							type: "object",
							properties: { product: {}, quantity: {} },
							required: ["product"],
						},
					},
				},
				required: ["items"],
			} as WebMcpToolDescriptor["inputSchema"],
		},
	];

	const parseLines = (text: string) =>
		text
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));

	test("the browser is asked for the three tools in order, then the reply says what was done", async () => {
		const ctx = setup({}, { decisionAgent: decider, productRequestAgent });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, tools);

		const answers: Record<string, string> = {
			choose_store: "Penny Pantry is open.",
			search_products:
				"Showing 2:\n- Aged Cheddar — $5 — OUT OF STOCK\n- Mozzarella Cheese — $3.99 (8 oz) — in stock",
			add_to_cart: "Added 1 × Mozzarella Cheese.",
		};

		const asked: { tool: string; arguments: unknown }[] = [];
		// What the user is shown while it happens: `step` lines of every stream.
		const flow: string[] = [];
		const noteSteps = (
			lines: { type: string; id?: string; phase?: string; text?: string }[],
		) => {
			for (const line of lines) {
				if (line.type !== "step") continue;
				const text = `${line.phase}: ${line.text}`;
				if (flow.at(-1) !== text) flow.push(text);
			}
		};
		let lines = parseLines(
			await (await sendMessage(ctx, token, threadId, "купи 1 сыр")).text(),
		);
		noteSteps(lines);
		for (let step = 0; step < 6 && lines.at(-1)?.type === "tool_call"; step++) {
			const call = lines.at(-1);
			asked.push({ tool: call.tool, arguments: call.arguments });
			const response = await ctx.app.handle(
				widgetRequest("/v1/widget/tool-results", {
					token,
					body: {
						threadId,
						callId: call.callId,
						tool: call.tool,
						result: { content: [{ type: "text", text: answers[call.tool] }] },
						isError: false,
					},
				}),
			);
			lines = parseLines(await response.text());
			noteSteps(lines);
		}

		expect(asked).toEqual([
			{ tool: "choose_store", arguments: { store: "Penny Pantry" } },
			{ tool: "search_products", arguments: { query: "cheese" } },
			{
				tool: "add_to_cart",
				arguments: { items: [{ product: "Mozzarella Cheese", quantity: 1 }] },
			},
		]);
		expect(flow).toEqual([
			// parse and choose-store are independent: one wave, so both start first
			"running: Разбираю запрос…",
			"running: Выбираю магазин…",
			"done: Понял: 1 × «cheese»",
			"done: Выбран магазин: Penny Pantry",
			"running: Открываю магазин Penny Pantry…",
			"done: Магазин открыт: Penny Pantry",
			"running: Ищу «cheese»…",
			"done: Нашёл: Mozzarella Cheese",
			"running: Добавляю в корзину: 1 × Mozzarella Cheese…",
			"done: Добавлено в корзину: 1 × Mozzarella Cheese",
		]);
		expect(lines.at(-1)).toMatchObject({ type: "done" });
		// A reload shows the same flow lines above the reply, from every run of the
		// request (the browser tools split it into three), each in its last phase.
		const reloaded = await ctx.app.handle(
			widgetRequest(`/v1/widget/threads/${threadId}/messages`, {
				method: "GET",
				token,
			}),
		);
		const { items } = (await reloaded.json()) as {
			items: {
				role: string;
				steps?: { id: string; phase: string; text: string }[];
			}[];
		};
		const assistant = items.filter((item) => item.role === "assistant").at(-1);
		expect(
			assistant?.steps?.map((step) => `${step.phase}: ${step.text}`),
		).toEqual(flow.filter((line) => line.startsWith("done")));
		// The user's turn carries none.
		expect(items.find((item) => item.role === "user")?.steps).toBeUndefined();

		// The reply to a finished purchase is the template, streamed as a delta —
		// the text model is not asked to say it.
		const reply = lines
			.filter((line) => line.type === "delta")
			.map((line) => line.text)
			.join("");
		expect(reply).toBe(
			"Добавил в корзину: 1 × Mozzarella Cheese (Penny Pantry).",
		);
		expect(
			ctx.calls.some((call) =>
				call.chunks.some((chunk: string) => chunk.includes("Mozzarella")),
			),
		).toBe(false);
	});

	test("the next request in the same conversation reuses the store that is already open", async () => {
		const ctx = setup({}, { decisionAgent: decider, productRequestAgent });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, tools);

		const run = async () => {
			const asked: string[] = [];
			let lines = parseLines(
				await (await sendMessage(ctx, token, threadId, "купи 1 сыр")).text(),
			);
			for (
				let step = 0;
				step < 6 && lines.at(-1)?.type === "tool_call";
				step++
			) {
				const call = lines.at(-1);
				asked.push(call.tool);
				lines = parseLines(
					await (
						await ctx.app.handle(
							widgetRequest("/v1/widget/tool-results", {
								token,
								body: {
									threadId,
									callId: call.callId,
									tool: call.tool,
									result:
										call.tool === "search_products"
											? "- Swiss Cheese — $4 — in stock"
											: "ok",
									isError: false,
								},
							}),
						)
					).text(),
				);
			}
			return asked;
		};

		expect(await run()).toEqual([
			"choose_store",
			"search_products",
			"add_to_cart",
		]);
		// Searched/added facts belong to the first request; the store stays.
		expect(await run()).toEqual(["search_products", "add_to_cart"]);
	});

	test("a search that finds nothing is explained by the text model, with the site's own answer — not a bare error line, and not a loop", async () => {
		const ctx = setup({}, { decisionAgent: decider, productRequestAgent });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, tools);

		let lines = parseLines(
			await (await sendMessage(ctx, token, threadId, "купи 1 сыр")).text(),
		);
		let toolCalls = 0;
		for (let step = 0; step < 8 && lines.at(-1)?.type === "tool_call"; step++) {
			const call = lines.at(-1);
			toolCalls++;
			lines = parseLines(
				await (
					await ctx.app.handle(
						widgetRequest("/v1/widget/tool-results", {
							token,
							body: {
								threadId,
								callId: call.callId,
								tool: call.tool,
								result:
									call.tool === "search_products"
										? 'No products found at Penny Pantry for "cheese".'
										: "ok",
								isError: false,
							},
						}),
					)
				).text(),
			);
		}
		expect(toolCalls).toBe(2); // choose_store, search_products — and no add_to_cart
		// The turn ends with an answer, written by the model from what the site said.
		expect(lines.at(-1)).toMatchObject({ type: "done" });
		expect(lines.some((line) => line.type === "delta")).toBe(true);
		const prompt = ctx.calls.at(-1)?.chunks.join(" ") ?? "";
		expect(prompt).toContain("failed");
		expect(prompt).toContain('No products found at Penny Pantry for "cheese".');
		// The user's turn was stored when the run began; the reply stores only itself.
		expect(ctx.calls.at(-1)?.historyText).toBe("");
	});
	test("if the text model is down too, the visitor still gets the site's own advice in the error line", async () => {
		const ctx = setup(
			{},
			{
				decisionAgent: decider,
				productRequestAgent,
				agent: {
					// biome-ignore lint/correctness/useYield: it fails before saying anything
					async *handleMessageStream() {
						throw new Error("beta-text is down");
					},
					async resetThread() {},
				},
			},
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, tools);

		let lines = parseLines(
			await (await sendMessage(ctx, token, threadId, "купи 1 сыр")).text(),
		);
		for (let step = 0; step < 8 && lines.at(-1)?.type === "tool_call"; step++) {
			const call = lines.at(-1);
			lines = parseLines(
				await (
					await ctx.app.handle(
						widgetRequest("/v1/widget/tool-results", {
							token,
							body: {
								threadId,
								callId: call.callId,
								tool: call.tool,
								result:
									call.tool === "search_products"
										? 'No products found at Penny Pantry for "cheese".'
										: "ok",
								isError: false,
							},
						}),
					)
				).text(),
			);
		}

		expect(lines.at(-1)).toMatchObject({
			type: "error",
			code: "task_failed",
			hint: 'No products found at Penny Pantry for "cheese".',
		});
	});
});

describe("the page the visitor is on", () => {
	const intentSeen: unknown[] = [];
	const decider: DecisionAgent = {
		async decide(state, questions) {
			if (questions.intent) intentSeen.push(state);
			return {};
		},
	};

	/** An action that records the state it runs with — cheaper than `generateReply`, so it wins the plan. */
	function stateRecorder() {
		const seen: Record<string, unknown>[] = [];
		const action: GoapAction = {
			name: "recorder",
			cost: 0,
			preconditions: {},
			effects: { replied: true },
			async execute(ctx) {
				seen.push({ ...ctx.state });
				return { replied: true };
			},
		};
		return { seen, action };
	}

	test("a message carries the page into the world state, with its language", async () => {
		const { seen, action } = stateRecorder();
		const ctx = setup(
			{},
			{ decisionAgent: decider, threadActionsFor: () => [action] },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);

		await (
			await ctx.app.handle(
				widgetRequest("/v1/widget/messages", {
					token,
					body: {
						threadId,
						text: "hi",
						page: "/ru/store/greenleaf?q=milk&utm_source=x",
					},
				}),
			)
		).text();

		expect(seen[0]).toMatchObject({
			"page:path": "/ru/store/greenleaf?q=milk&utm_source=x",
			"page:lang": "ru",
		});
	});

	test("the decision model gets only the message when it sorts it, never the page: the page used to outweigh the words", async () => {
		intentSeen.length = 0;
		const { action } = stateRecorder();
		const ctx = setup(
			{},
			{ decisionAgent: decider, threadActionsFor: () => [action] },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await (
			await ctx.app.handle(
				widgetRequest("/v1/widget/messages", {
					token,
					// No word in it decides, so the decision model is asked.
					body: { threadId, text: "ноутбук, пожалуйста", page: "/en/cart" },
				}),
			)
		).text();
		expect(intentSeen[0]).toEqual({ message: "ноутбук, пожалуйста" });
	});

	test("no page is fine: no page facts", async () => {
		const { seen, action } = stateRecorder();
		const ctx = setup(
			{},
			{ decisionAgent: decider, threadActionsFor: () => [action] },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await (await sendMessage(ctx, token, threadId, "hi")).text();
		expect(seen[0]?.["page:path"]).toBeUndefined();
		expect(seen[0]?.["page:lang"]).toBeUndefined();
	});

	test("a page longer than 512 characters is refused", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/messages", {
				token,
				body: { threadId, text: "hi", page: `/${"a".repeat(600)}` },
			}),
		);
		expect(response.status).toBe(422);
	});

	test("after a tool ran, the page the tool left the visitor on replaces the old one", async () => {
		const ctx = setup({}, { decisionAgent: decider });
		const store = new InMemoryWorldStateStore();
		const threadId = "thread-x";
		await store.save(threadId, {
			state: {
				"page:path": "/old",
				"page:lang": "ru",
				planRunId: "run-0",
				awaitedTool: "search_products",
			},
			goal: { replied: true },
		});
		const { prepareResume } = await import("../reply/reply.service.ts");
		const prepared = await prepareResume(
			{
				db: ctx.db,
				worldStateStore: store,
				webmcpCatalog: new Map(),
				actions: [],
			} as never,
			threadId,
			"run",
			{
				callId: "run-0",
				tool: "search_products",
				isError: false,
				page: "/store/greenleaf?q=cheese",
			},
		);
		expect(prepared.state["page:path"]).toBe("/store/greenleaf?q=cheese");
		expect(prepared.state["page:lang"]).toBeUndefined();
		void ctx;
	});
});

describe("widget abuse limits", () => {
	const searchTool: WebMcpToolDescriptor = {
		name: "search_products",
		description: "Search the catalog",
		inputSchema: { type: "object", properties: { query: {} } },
	};

	test("POST /v1/widget/threads is limited per visitor → 429", async () => {
		const ctx = setup({ threadsPerHour: 2 });
		const token = await newVisitor(ctx);
		await newThread(ctx, token);
		await newThread(ctx, token);

		const third = await ctx.app.handle(
			widgetRequest("/v1/widget/threads", { token }),
		);
		expect(third.status).toBe(429);

		ctx.clock.now += HOUR_MS;
		expect((await newThread(ctx, token)).length).toBeGreaterThan(0);
	});

	test("the thread limit is per visitor, not shared", async () => {
		const ctx = setup({ threadsPerHour: 1 });
		const first = await newVisitor(ctx);
		const second = await newVisitor(ctx);
		await newThread(ctx, first);
		await newThread(ctx, second);
	});

	test("a body announced bigger than maxBodyBytes → 413 before anything is read", async () => {
		const ctx = setup({ maxBodyBytes: 200 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const request = widgetRequest("/v1/widget/tool-results", {
			token,
			body: {
				threadId,
				callId: "x",
				tool: "search_products",
				result: "y".repeat(500),
			},
		});
		request.headers.set("content-length", "5000");

		const response = await ctx.app.handle(request);

		expect(response.status).toBe(413);
		expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
	});

	test("a body within maxBodyBytes goes through", async () => {
		const ctx = setup({ maxBodyBytes: 5000 });
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		const request = widgetRequest("/v1/widget/messages", {
			token,
			body: { threadId, text: "hello" },
		});
		request.headers.set("content-length", "40");
		expect((await ctx.app.handle(request)).status).toBe(200);
	});

	test("the per-thread WebMCP catalog cache is bounded: the least recently used thread is forgotten", async () => {
		const ctx = setup(
			{ maxCatalogThreads: 1 },
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const older = await newThread(ctx, token);
		const newer = await newThread(ctx, token);
		await registerTools(ctx, token, older, [searchTool]);
		await registerTools(ctx, token, newer, [searchTool]);

		const forgotten = await sendMessage(ctx, token, older, "cheapest laptop");
		expect(await forgotten.text()).not.toContain('"tool_call"');
		const kept = await askedToolCall(ctx, token, newer);
		expect(kept.tool).toBe("search_products");
	});
});

describe("widget tool-results: callId and tool must be the ones issued", () => {
	const searchTool: WebMcpToolDescriptor = {
		name: "search_products",
		description: "Search the catalog",
		inputSchema: { type: "object", properties: { query: {} } },
	};

	async function waitingThread() {
		const ctx = setup(
			{},
			{ decisionAgent: classifyingDecisionAgent("search") },
		);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);
		const asked = await askedToolCall(ctx, token, threadId);
		return { ctx, token, threadId, asked };
	}

	test("a callId the server never issued → error line, the run is not resumed", async () => {
		const { ctx, token, threadId, asked } = await waitingThread();

		const lines = await sendToolResult(ctx, token, {
			threadId,
			callId: "forged",
			tool: asked.tool,
		});

		expect(lines.at(-1)).toMatchObject({ type: "error" });
		expect(lines.some((line) => line.type === "done")).toBe(false);
	});

	test("a different tool than the one asked for → error line", async () => {
		const { ctx, token, threadId, asked } = await waitingThread();

		const lines = await sendToolResult(ctx, token, {
			threadId,
			callId: asked.callId,
			tool: "add_to_cart",
		});

		expect(lines.at(-1)).toMatchObject({ type: "error" });
	});

	test("the issued callId and tool resume; replaying the same result does not", async () => {
		const { ctx, token, threadId, asked } = await waitingThread();
		const body = { threadId, callId: asked.callId, tool: asked.tool };

		const first = await sendToolResult(ctx, token, body);
		expect(first.at(-1)).toMatchObject({ type: "done" });

		const replay = await sendToolResult(ctx, token, body);
		expect(replay.at(-1)).toMatchObject({ type: "error" });
	});
});

describe("a suspended channel (owner without plan or balance)", () => {
	const body = { code: "channel_suspended" };
	const own = (ctx: Ctx) => {
		ctx.db.update(channels).set({ ownerId: "acc_1" }).run();
		ctx.directory.invalidate();
	};

	test("answers 402 before any visitor is created or model is called", async () => {
		const ctx = setup();
		own(ctx);
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/visitors", {
				publishableKey: ctx.publishableKey,
			}),
		);
		expect(response.status).toBe(402);
		expect(await response.json()).toEqual(body);
		expect(ctx.db.select().from(visitorTokens).all()).toEqual([]);
	});

	test("a conversation in progress gets 402 on its next message", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		own(ctx);
		const response = await sendMessage(ctx, token, threadId);
		expect(response.status).toBe(402);
		expect(await response.json()).toEqual(body);
		expect(ctx.calls).toEqual([]);
	});

	test("staff channels (no owner) are never suspended", async () => {
		const ctx = setup();
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		expect((await sendMessage(ctx, token, threadId)).status).toBe(200);
	});
});

describe("GET /v1/widget/threads/:id/pending", () => {
	const searchTool: WebMcpToolDescriptor = {
		name: "search_products",
		description: "Search the catalog",
		inputSchema: { type: "object", properties: { query: {} } },
	};

	/** The app over the real SQLite store, which `pending` reads. */
	async function pendingSetup() {
		const holder: { store?: SqliteWorldStateStore } = {};
		const ctx = setup(
			{},
			{
				decisionAgent: classifyingDecisionAgent("search"),
				worldStateStore: {
					load: (id) => holder.store?.load(id) as never,
					save: (id, checkpoint) => holder.store?.save(id, checkpoint) as never,
					clear: (id) => holder.store?.clear(id) as never,
				},
			},
		);
		holder.store = new SqliteWorldStateStore(ctx.db, () => ctx.clock.now);
		const token = await newVisitor(ctx);
		const threadId = await newThread(ctx, token);
		await registerTools(ctx, token, threadId, [searchTool]);
		const pending = async (id = threadId, as = token) =>
			(await ctx.app.handle(
				widgetRequest(`/v1/widget/threads/${id}/pending`, {
					method: "GET",
					token: as,
				}),
			)) as Response;
		return { ctx, token, threadId, pending };
	}

	test("a thread that waits for nothing: none", async () => {
		const { pending } = await pendingSetup();
		expect(await (await pending()).json()).toEqual({ state: "none" });
	});

	test("a run stopped on a browser tool: waiting, with the call to run; none once answered", async () => {
		const { ctx, token, threadId, pending } = await pendingSetup();
		const asked = await askedToolCall(ctx, token, threadId);

		expect(await (await pending()).json()).toEqual({
			state: "waiting",
			callId: asked.callId,
			tool: "search_products",
			arguments: {},
			tasksLeft: 0,
		});

		await sendToolResult(ctx, token, { threadId, ...asked });
		expect(await (await pending()).json()).toEqual({ state: "none" });
	});

	test("a run the server lost: interrupted, with the original prompt", async () => {
		const { ctx, token, threadId, pending } = await pendingSetup();
		const asked = await askedToolCall(ctx, token, threadId, "find a laptop");
		await sendToolResult(ctx, token, { threadId, ...asked });
		const row = ctx.db.select().from(planRuns).get();
		startPlanRun(ctx.db, {
			id: "lost",
			visitorId: row?.visitorId as string,
			threadId,
			goal: {},
			createdAt: ctx.clock.now + 1,
			prompt: "buy a phone",
		});

		expect(markInterruptedRuns(ctx.db)).toBe(1);

		expect(await (await pending()).json()).toEqual({
			state: "interrupted",
			runId: "lost",
			prompt: "buy a phone",
			tasksLeft: 0,
		});
		// Told once, like `expired`.
		expect(await (await pending()).json()).toEqual({ state: "none" });
	});

	test("Cancel ends the run as cancelled: no model call, no error, the checkpoint is gone, /flow says cancelled", async () => {
		const { ctx, token, threadId, pending } = await pendingSetup();
		const asked = await askedToolCall(ctx, token, threadId, "buy 1 bread");
		const calls = ctx.calls.length;

		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/tool-results", {
				token,
				body: { threadId, ...asked, result: "", cancelled: true },
			}),
		);
		const lines = (await response.text())
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line));

		expect(lines).toEqual([{ type: "cancelled" }]);
		expect(ctx.calls.length).toBe(calls);
		expect(await (await pending()).json()).toEqual({ state: "none" });
		const status = listRequests(
			ctx.db,
			new ActiveRuns(),
			{},
			ctx.clock.now + 10,
		).items[0]?.status;
		expect(status).toBe("cancelled");
		// Answering the same call again finds nothing to resume.
		const again = await ctx.app.handle(
			widgetRequest("/v1/widget/tool-results", {
				token,
				body: { threadId, ...asked, result: "", cancelled: true },
			}),
		);
		expect((await again.text()).trim()).toContain('"type":"error"');
	});

	test("Cancel of a call that is not the awaited one is refused in-band", async () => {
		const { ctx, token, threadId } = await pendingSetup();
		const asked = await askedToolCall(ctx, token, threadId, "buy 1 bread");
		const response = await ctx.app.handle(
			widgetRequest("/v1/widget/tool-results", {
				token,
				body: {
					threadId,
					...asked,
					callId: "other",
					result: "",
					cancelled: true,
				},
			}),
		);
		expect((await response.text()).trim()).toContain('"type":"error"');
	});

	test("a wait that timed out: expired, told once", async () => {
		const { ctx, token, threadId, pending } = await pendingSetup();
		await askedToolCall(ctx, token, threadId, "find a laptop");
		expireStaleWaits(ctx.db, ctx.clock.now + BROWSER_WAIT_TIMEOUT_MS + 1);

		expect(await (await pending()).json()).toEqual({
			state: "expired",
			prompt: "find a laptop",
			tasksLeft: 0,
		});
		expect(await (await pending()).json()).toEqual({ state: "none" });
	});

	test("another visitor's thread: 404", async () => {
		const { ctx, threadId, pending } = await pendingSetup();
		const other = await newVisitor(ctx, "198.51.100.9");
		expect((await pending(threadId, other)).status).toBe(404);
	});
});
