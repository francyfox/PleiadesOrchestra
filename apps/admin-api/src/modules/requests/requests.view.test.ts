import { describe, expect, test } from "bun:test";
import type { TraceEvent } from "../plan-runs/plan-runs.schema.ts";
import type { UpstreamRequestDetails } from "./requests.schema.ts";
import { buildRequestView } from "./requests.view.ts";

const T0 = 1_000_000;

let seq = 0;
const ev = (
	type: TraceEvent["type"],
	at: number,
	action: string | null,
	payload: Record<string, unknown> = {},
	attempt = 0,
): TraceEvent => ({ seq: seq++, type, attempt, action, payload, at });

const planned = (
	at: number,
	names: string[],
	state: Record<string, unknown> = {},
) =>
	ev("planned", at, null, {
		plan: names.map((name) => ({ name, cost: 3 })),
		totalCost: 3 * names.length,
		state,
	});
const started = (at: number, action: string) =>
	ev("action_started", at, action);
const finished = (
	at: number,
	action: string,
	expected: Record<string, unknown> = {},
	observed: Record<string, unknown> = expected,
) =>
	ev("action_finished", at, action, {
		durationMs: 1,
		expectedEffects: expected,
		observedEffects: observed,
	});
const waiting = (at: number, action: string, tool: string, args: object) =>
	ev("waiting", at, action, {
		waiting: { kind: "webmcp_tool_call", payload: { tool, arguments: args } },
		state: {},
	});

type Run = UpstreamRequestDetails["runs"][number];
const run = (
	id: string,
	createdAt: number,
	events: TraceEvent[],
	extra: Partial<Run> = {},
): Run => ({
	id,
	createdAt,
	durationMs: 100,
	succeeded: true,
	running: false,
	events,
	...extra,
});

function details(
	runs: Run[],
	options: {
		status?: UpstreamRequestDetails["request"]["status"];
		reply?: string | null;
		durationMs?: number;
		now?: number;
		calls?: UpstreamRequestDetails["llmCalls"];
	} = {},
): UpstreamRequestDetails {
	return {
		request: {
			id: runs[0]?.id ?? "r",
			visitorId: "u",
			threadId: "t",
			prompt: "купи 1 сыр",
			intent: "addToCart",
			status: options.status ?? "succeeded",
			goal: { replied: true },
			reply: options.reply ?? null,
			startedAt: T0,
			durationMs: options.durationMs ?? 5_000,
		},
		runs,
		llmCalls: options.calls ?? [],
		now: options.now ?? T0 + 60_000,
	};
}

const byLabel = (view: ReturnType<typeof buildRequestView>, label: string) =>
	view.nodes.find((node) => node.label === label);

describe("buildRequestView", () => {
	test("a step lists the facts it changed (before → after); the plan and what lost sit on the understand node, a replan's on its first step", () => {
		const alternatives = [{ name: "add_to_cart", cost: 3, why: "needs a" }];
		const view = buildRequestView(
			details([
				run("r1", T0, [
					ev("planned", T0 + 100, null, {
						plan: [{ name: "a", cost: 2 }],
						totalCost: 2,
						alternatives,
						state: { x: 1, same: true },
					}),
					started(T0 + 110, "a"),
					finished(T0 + 120, "a", { y: true }, { y: true, x: 2, same: true }),
					ev("replan", T0 + 130, null, { state: { x: 2 } }),
					ev("planned", T0 + 140, null, {
						plan: [{ name: "b", cost: 1 }],
						totalCost: 1,
						alternatives: [],
						state: { x: 2, y: true },
					}),
					started(T0 + 150, "b"),
					finished(T0 + 160, "b", { z: 1 }),
				]),
			]),
		);

		expect(byLabel(view, "a")?.detail.changes).toEqual([
			{ key: "y", before: null, after: true },
			{ key: "x", before: 1, after: 2 },
		]);
		const understand = view.nodes.find((n) => n.kind === "understand");
		expect(understand?.detail.plan).toEqual({
			steps: [{ name: "a", cost: 2 }],
			totalCost: 2,
			alternatives,
		});
		expect(byLabel(view, "b")?.detail.plan).toMatchObject({ totalCost: 1 });
		expect(byLabel(view, "a")?.detail.plan).toBeNull();
	});

	test("prompt → understanding → steps → result, each with its time", () => {
		const view = buildRequestView(
			details(
				[
					run("r1", T0, [
						planned(T0 + 400, ["generateReply"]),
						started(T0 + 410, "generateReply"),
						finished(T0 + 1_410, "generateReply", { replied: true }),
					]),
				],
				{ reply: "Привет!", durationMs: 1_500 },
			),
		);

		expect(view.nodes.map((n) => [n.kind, n.label, n.status])).toEqual([
			["prompt", "купи 1 сыр", "done"],
			["understand", "addToCart", "done"],
			["action", "generateReply", "done"],
			["result", "Привет!", "reached"],
		]);
		expect(view.nodes[1]).toMatchObject({ durationMs: 400 });
		expect(byLabel(view, "generateReply")).toMatchObject({
			startedAt: T0 + 410,
			durationMs: 1_000,
		});
		expect(view.nodes[3]?.durationMs).toBe(1_500);
		expect(view.edges.map((e) => [e.from, e.to, e.kind])).toEqual([
			["prompt", "understand", "next"],
			["understand", "1:generateReply", "next"],
			["1:generateReply", "result", "next"],
		]);
	});

	test("a translated message gets its own node between the prompt and the understanding, and the understanding no longer counts that time", () => {
		const view = buildRequestView(
			details(
				[
					run("r1", T0, [
						planned(T0 + 400, ["generateReply"], {
							userMessage: "купи 1 сыр",
							userMessageEn: "buy one cheese",
						}),
						started(T0 + 410, "generateReply"),
						finished(T0 + 1_410, "generateReply", { replied: true }),
					]),
				],
				{
					calls: [
						{
							planRunId: "r1",
							actionName: "translate",
							kind: "translate",
							provider: "ctranslate2",
							model: "opus-mt-ru-en",
							inputTokens: null,
							outputTokens: null,
							latencyMs: 50,
							ok: true,
							error: null,
							at: T0 + 60,
						},
					],
				},
			),
		);

		expect(view.nodes.map((n) => [n.kind, n.status])).toEqual([
			["prompt", "done"],
			["translate", "done"],
			["understand", "done"],
			["action", "done"],
			["result", "reached"],
		]);
		const translate = view.nodes[1];
		expect(translate).toMatchObject({
			label: "buy one cheese",
			durationMs: 50,
			startedAt: T0 + 10,
		});
		expect(translate?.detail.text).toBe("buy one cheese");
		expect(translate?.detail.calls).toEqual([
			{
				provider: "ctranslate2",
				model: "opus-mt-ru-en",
				latencyMs: 50,
				inputTokens: null,
				outputTokens: null,
				ok: true,
				error: null,
				choices: null,
				prompt: null,
				response: null,
				attempts: null,
				failedStatuses: null,
			},
		]);
		expect(view.nodes[2]?.durationMs).toBe(350);
		expect(view.edges.slice(0, 2).map((e) => [e.from, e.to])).toEqual([
			["prompt", "translate"],
			["translate", "understand"],
		]);
	});

	test("the intent decision is a node of its own, with who decided it, and the understanding no longer counts that time", () => {
		const view = buildRequestView(
			details([run("r1", T0, [planned(T0 + 400, ["generateReply"])])], {
				calls: [
					{
						planRunId: "r1",
						actionName: "classify",
						kind: "classify",
						provider: "gamma",
						model: "gamma-decision",
						inputTokens: null,
						outputTokens: null,
						latencyMs: 120,
						ok: true,
						error: null,
						choices: [
							{
								question: "intent",
								chosen: "addToCart",
								options: { addToCart: 0.8, chat: 0.2 },
							},
						],
						at: T0 + 300,
					},
				],
			}),
		);

		expect(view.nodes.map((n) => n.kind)).toEqual([
			"prompt",
			"classify",
			"understand",
			"action",
			"result",
		]);
		const classify = view.nodes[1];
		expect(classify).toMatchObject({
			label: "addToCart",
			status: "done",
			durationMs: 120,
		});
		expect(classify?.detail.intent).toBe("addToCart");
		expect(classify?.detail.calls[0]).toMatchObject({
			provider: "gamma",
			choices: [
				{
					question: "intent",
					chosen: "addToCart",
					options: { addToCart: 0.8, chat: 0.2 },
				},
			],
		});
		expect(view.nodes[2]?.durationMs).toBe(280);
		expect(view.nodes[2]?.label).toBe("replied=true");
		expect(view.edges.slice(0, 2).map((e) => [e.from, e.to])).toEqual([
			["prompt", "classify"],
			["classify", "understand"],
		]);
	});

	test("with a translation too: prompt → translate → classify → understand", () => {
		const call = (kind: string, latencyMs: number, at: number) => ({
			planRunId: "r1",
			actionName: kind,
			kind,
			provider: "p",
			model: "m",
			inputTokens: null,
			outputTokens: null,
			latencyMs,
			ok: true,
			error: null,
			at,
		});
		const view = buildRequestView(
			details([run("r1", T0, [planned(T0 + 400, ["generateReply"])])], {
				calls: [
					call("translate", 50, T0 + 60),
					call("classify", 100, T0 + 200),
				],
			}),
		);
		expect(view.nodes.map((n) => n.kind).slice(0, 4)).toEqual([
			"prompt",
			"translate",
			"classify",
			"understand",
		]);
		expect(view.edges.slice(0, 3).map((e) => [e.from, e.to])).toEqual([
			["prompt", "translate"],
			["translate", "classify"],
			["classify", "understand"],
		]);
		expect(view.nodes[3]?.durationMs).toBe(250);
	});

	test("a translation that failed shows as a failed node with its error", () => {
		const view = buildRequestView(
			details([run("r1", T0, [planned(T0 + 400, ["generateReply"])])], {
				calls: [
					{
						planRunId: "r1",
						actionName: "translate",
						kind: "translate",
						provider: "ctranslate2",
						model: "opus-mt-ru-en",
						inputTokens: null,
						outputTokens: null,
						latencyMs: 5,
						ok: false,
						error: "model not loaded",
						at: T0 + 20,
					},
				],
			}),
		);
		const translate = view.nodes.find((n) => n.kind === "translate");
		expect(translate).toMatchObject({ status: "failed" });
		expect(translate?.detail.error).toBe("model not loaded");
	});

	test("a browser tool is one step across two runs: arguments, the browser's own time, its answer", () => {
		const view = buildRequestView(
			details(
				[
					run("r1", T0, [
						planned(T0 + 100, ["search_products", "generateReply"], {}),
						started(T0 + 110, "search_products"),
						waiting(T0 + 1_100, "search_products", "search_products", {
							query: "cheese",
						}),
					]),
					run("r2", T0 + 1_600, [
						planned(T0 + 1_650, ["search_products", "generateReply"], {
							"webmcp:search_products:text": "- Brie — in stock",
						}),
						started(T0 + 1_660, "search_products"),
						finished(T0 + 1_670, "search_products", { catalogSearched: true }),
						started(T0 + 1_700, "generateReply"),
						finished(T0 + 2_700, "generateReply", { replied: true }),
					]),
				],
				{
					reply: "Нашёл Brie",
					calls: [
						{
							planRunId: "r1",
							actionName: "search_products",
							kind: "decision",
							provider: "delta",
							model: "qwen3-1.7b",
							inputTokens: 400,
							outputTokens: 7,
							latencyMs: 900,
							ok: true,
							error: null,
							at: T0 + 1_000,
						},
					],
				},
			),
		);

		const search = byLabel(view, "search_products");
		expect(search).toMatchObject({
			status: "done",
			startedAt: T0 + 110,
			// from the first run starting it to the second run finishing it
			durationMs: 1_560,
		});
		expect(search?.detail).toMatchObject({
			tool: "search_products",
			toolArgs: { query: "cheese" },
			// the server paused at +1100, the second run began at +1600
			browserMs: 500,
			text: "- Brie — in stock",
		});
		expect(search?.detail.calls).toEqual([
			{
				provider: "delta",
				model: "qwen3-1.7b",
				latencyMs: 900,
				inputTokens: 400,
				outputTokens: 7,
				ok: true,
				error: null,
				choices: null,
				prompt: null,
				response: null,
				attempts: null,
				failedStatuses: null,
			},
		]);
		expect(
			view.nodes.filter((n) => n.label === "search_products"),
		).toHaveLength(1);
	});

	test("while the browser works the step is highlighted and counts up; the plan's later steps are pending", () => {
		const view = buildRequestView(
			details(
				[
					run("r1", T0, [
						planned(T0 + 100, [
							"choose_store",
							"search_products",
							"generateReply",
						]),
						started(T0 + 110, "choose_store"),
						finished(T0 + 210, "choose_store", { storeOpen: true }),
						started(T0 + 220, "search_products"),
						waiting(T0 + 300, "search_products", "search_products", {
							query: "cheese",
						}),
					]),
				],
				{ status: "waiting", now: T0 + 2_220 },
			),
		);

		expect(byLabel(view, "choose_store")?.status).toBe("done");
		expect(byLabel(view, "search_products")).toMatchObject({
			status: "browser",
			durationMs: 2_000,
		});
		expect(byLabel(view, "search_products")?.detail.browserMs).toBeNull();
		expect(byLabel(view, "generateReply")).toMatchObject({
			status: "pending",
			startedAt: null,
			durationMs: null,
		});
		expect(view.nodes.at(-1)).toMatchObject({
			kind: "result",
			status: "pending",
		});
	});

	test("a request the browser never answered is over: its step is failed with the wait that ended it, and the clock no longer moves it", () => {
		const events = [
			planned(T0 + 100, ["search_products", "generateReply"]),
			started(T0 + 220, "search_products"),
			waiting(T0 + 300, "search_products", "search_products", {
				query: "tortillas",
			}),
		];
		const at = (now: number) =>
			buildRequestView(
				details([run("r1", T0, events, { durationMs: 1_000 })], {
					status: "abandoned",
					durationMs: 1_100,
					now,
				}),
			);
		const early = at(T0 + 125_900);
		expect(byLabel(early, "search_products")).toMatchObject({
			status: "failed",
			durationMs: 60_000,
			detail: { error: "the browser did not answer" },
		});
		// Read again later it is the same: a finished request must not be pushed over and over.
		expect(at(T0 + 900_000)).toEqual(early);
	});

	test("a step the server is executing is running, and the unreached plan is not_reached once the request ended", () => {
		const live = buildRequestView(
			details(
				[
					run(
						"r1",
						T0,
						[
							planned(T0 + 100, ["generateReply"]),
							started(T0 + 110, "generateReply"),
						],
						{ running: true },
					),
				],
				{ status: "running", now: T0 + 4_110 },
			),
		);
		expect(byLabel(live, "generateReply")).toMatchObject({
			status: "running",
			durationMs: 4_000,
		});

		const over = buildRequestView(
			details(
				[
					run(
						"r1",
						T0,
						[
							planned(T0 + 100, ["start_checkout", "generateReply"]),
							started(T0 + 110, "start_checkout"),
							finished(
								T0 + 120,
								"start_checkout",
								{ checkoutComplete: true },
								{ "toolResult:start_checkout": false },
							),
						],
						{ succeeded: false },
					),
				],
				{ status: "failed" },
			),
		);
		expect(byLabel(over, "start_checkout")?.status).toBe("failed");
		expect(byLabel(over, "generateReply")?.status).toBe("not_reached");
		expect(over.nodes.at(-1)).toMatchObject({
			kind: "result",
			status: "missed",
		});
	});

	test("before the first plan the request is still being understood", () => {
		const view = buildRequestView(
			details([run("r1", T0, [], { running: true })], {
				status: "running",
				now: T0 + 700,
			}),
		);
		expect(view.nodes.map((n) => [n.kind, n.status])).toEqual([
			["prompt", "done"],
			["understand", "running"],
			["result", "pending"],
		]);
		expect(view.nodes[1]?.durationMs).toBe(700);
	});

	test("a replan starts a new round, joined to the old one by a replan edge", () => {
		const view = buildRequestView(
			details(
				[
					run("r1", T0, [
						planned(T0 + 100, ["a", "generateReply"]),
						started(T0 + 110, "a"),
						finished(T0 + 120, "a", { x: true }, { x: false }),
						ev("replan", T0 + 125, null, { state: {} }),
						planned(T0 + 130, ["b", "generateReply"]),
						started(T0 + 140, "b"),
						finished(T0 + 150, "b", { y: true }),
					]),
				],
				{ status: "failed" },
			),
		);
		expect(byLabel(view, "a")).toMatchObject({ status: "diverged", round: 1 });
		expect(byLabel(view, "b")).toMatchObject({ status: "done", round: 2 });
		expect(view.edges.find((e) => e.kind === "replan")).toMatchObject({
			from: "1:a",
			to: "2:b",
		});
	});

	test("a failed or skipped action is shown with why", () => {
		const view = buildRequestView(
			details(
				[
					run(
						"r1",
						T0,
						[
							planned(T0 + 100, ["boom", "later"]),
							started(T0 + 110, "boom"),
							ev("action_failed", T0 + 130, "boom", {
								durationMs: 20,
								error: "model down",
							}),
							ev("action_skipped", T0 + 140, "later", {
								unmetPreconditions: { checkoutComplete: true },
							}),
						],
						{ succeeded: false },
					),
				],
				{ status: "failed" },
			),
		);
		expect(byLabel(view, "boom")).toMatchObject({
			status: "failed",
			durationMs: 20,
		});
		expect(byLabel(view, "boom")?.detail.error).toBe("model down");
		expect(byLabel(view, "later")).toMatchObject({ status: "skipped" });
		expect(byLabel(view, "later")?.detail.error).toContain("checkoutComplete");
	});

	test("facts an action tried to write over the run's input are listed on its step", () => {
		const view = buildRequestView(
			details([
				run("r1", T0, [
					planned(T0 + 100, ["reply"]),
					started(T0 + 110, "reply"),
					ev("sensor_write_dropped", T0 + 120, "reply", {
						keys: ["userMessage", "page:lang"],
					}),
					ev("action_finished", T0 + 120, "reply", {
						durationMs: 10,
						expectedEffects: { replied: true },
						observedEffects: { replied: true },
					}),
				]),
			]),
		);
		expect(byLabel(view, "reply")?.detail.droppedSensors).toEqual([
			"userMessage",
			"page:lang",
		]);
		expect(byLabel(view, "reply")?.status).toBe("done");
	});

	test("what alpha-understand read is on the understand node, parsed from the raw answer, with the call's prompt and retries", () => {
		const raw = JSON.stringify({
			en: "buy 2 red shirts",
			tasks: [
				{
					intent: "addToCart",
					text: "buy 2 red shirts",
					items: [{ name: "shirt", quantity: 2 }, { name: 5 }],
					attributes: [{ name: "colour", value: "red" }],
				},
			],
		});
		const call = (response: string | null, ok: boolean, at: number) => ({
			planRunId: "r1",
			actionName: "alpha-understand",
			kind: "decision",
			provider: "alpha",
			model: "m",
			inputTokens: null,
			outputTokens: null,
			latencyMs: 90,
			ok,
			error: null,
			prompt: "[]",
			response,
			attempts: 3,
			failedStatuses: [429, 429],
			at,
		});
		const view = buildRequestView(
			details([run("r1", T0, [planned(T0 + 400, ["generateReply"])])], {
				calls: [call("not json", false, T0 + 100), call(raw, true, T0 + 200)],
			}),
		);
		const understand = view.nodes.find((n) => n.kind === "understand");
		expect(understand?.detail.understood).toEqual({
			en: "buy 2 red shirts",
			tasks: [
				{
					intent: "addToCart",
					text: "buy 2 red shirts",
					items: [{ name: "shirt", quantity: 2 }],
					attributes: [{ name: "colour", value: "red" }],
				},
			],
		});
		expect(understand?.detail.calls).toHaveLength(2);
		expect(understand?.detail.calls[1]).toMatchObject({
			prompt: "[]",
			response: raw,
			attempts: 3,
			failedStatuses: [429, 429],
		});
		// Other nodes read nothing from it.
		expect(view.nodes[0]?.detail.understood).toBeNull();
	});
});
