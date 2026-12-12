import { describe, expect, test } from "bun:test";
import { runPlan, SENSOR_FACTS } from "#core/goap/executor";
import type {
	ActionResult,
	GoapAction,
	PlanTraceEvent,
} from "#core/goap/types";

function action(
	name: string,
	cost: number,
	preconditions: GoapAction["preconditions"],
	effects: GoapAction["effects"],
	execute: (
		ctx: Parameters<GoapAction["execute"]>[0],
	) => Promise<ActionResult> = async () => effects,
): GoapAction {
	return { name, cost, preconditions, effects, execute };
}

describe("runPlan", () => {
	test("executes a single action and reports success when the goal is met", async () => {
		const reply = action("reply", 1, {}, { replied: true });

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [reply],
			ctx: {},
		});

		expect(result.succeeded).toBe(true);
		expect(result.executedActions).toEqual(["reply"]);
		expect(result.finalState.replied).toBe(true);
	});

	test("executes a multi-step plan in order when nothing diverges", async () => {
		const classifyIntent = action("classifyIntent", 1, {}, { intent: "buy" });
		const generateReply = action(
			"generateReply",
			5,
			{ intent: "buy" },
			{ replied: true },
		);

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [generateReply, classifyIntent],
			ctx: {},
		});

		expect(result.succeeded).toBe(true);
		expect(result.executedActions).toEqual(["classifyIntent", "generateReply"]);
	});

	test("fails immediately when no plan exists at all", async () => {
		const unrelated = action("unrelated", 1, {}, { somethingElse: true });

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [unrelated],
			ctx: {},
		});

		expect(result.succeeded).toBe(false);
		expect(result.executedActions).toEqual([]);
	});

	test("replans when an action's real effects diverge from its declared effects, and recovers via a fallback", async () => {
		// cheapAttempt looks free on paper (cost 1, no preconditions) and claims
		// it'll set `done`, but what it actually does is mark itself as tried —
		// its own precondition (`attemptedCheap` must be absent) then makes it
		// ineligible for re-selection once that's happened, forcing the planner
		// onto the pricier `fallback` on the next planning pass.
		const cheapAttempt = action(
			"cheapAttempt",
			1,
			{ attemptedCheap: undefined },
			{ done: true },
			async () => ({ attemptedCheap: true }),
		);
		const fallback = action(
			"fallback",
			5,
			{ attemptedCheap: true },
			{ done: true },
		);

		const result = await runPlan({
			state: {},
			goal: { done: true },
			actions: [cheapAttempt, fallback],
			ctx: {},
		});

		expect(result.succeeded).toBe(true);
		expect(result.executedActions).toEqual(["cheapAttempt", "fallback"]);
		expect(result.finalState.done).toBe(true);
	});

	test("gives up once a replan finds no further viable plan", async () => {
		const cheapAttempt = action(
			"cheapAttempt",
			1,
			{ attemptedCheap: undefined },
			{ done: true },
			async () => ({ attemptedCheap: true }),
		);

		const result = await runPlan({
			state: {},
			goal: { done: true },
			actions: [cheapAttempt],
			ctx: {},
		});

		expect(result.succeeded).toBe(false);
		expect(result.executedActions).toEqual(["cheapAttempt"]);
	});

	test("stops after maxReplans when an action never actually achieves its declared effect", async () => {
		const flaky = action("flaky", 1, {}, { done: true }, async () => ({}));

		const result = await runPlan({
			state: {},
			goal: { done: true },
			actions: [flaky],
			ctx: {},
			maxReplans: 2,
		});

		expect(result.succeeded).toBe(false);
		// initial attempt + 2 replans = 3 executions of the same flaky action
		expect(result.executedActions).toEqual(["flaky", "flaky", "flaky"]);
	});
});

function traced() {
	const events: PlanTraceEvent[] = [];
	return { events, tracer: (event: PlanTraceEvent) => events.push(event) };
}

describe("runPlan tracer", () => {
	test("emits planned → started → finished → finished(run) for a straight run", async () => {
		const reply = action("reply", 3, {}, { replied: true });
		const { events, tracer } = traced();

		await runPlan({
			state: { userMessage: "hi" },
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			tracer,
		});

		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"action_finished",
			"finished",
		]);
		expect(events[0]).toMatchObject({
			type: "planned",
			attempt: 0,
			plan: [{ name: "reply", cost: 3 }],
			totalCost: 3,
			state: { userMessage: "hi" },
		});
		expect(events[2]).toMatchObject({
			type: "action_finished",
			attempt: 0,
			action: "reply",
			expectedEffects: { replied: true },
			observedEffects: { replied: true },
		});
		expect(events[3]).toMatchObject({
			type: "finished",
			succeeded: true,
			attempts: 1,
		});
		for (const event of events) expect(event.at).toBeNumber();
	});

	test("planned lists the unused actions that could produce the same facts, with a short reason", async () => {
		const cheap = action("cheap", 1, {}, { done: true });
		const guarded = action("guarded", 1, { allowed: true }, { done: true });
		const dear = action("dear", 9, {}, { done: true });
		const other = action("other", 1, {}, { unrelated: true });
		const { events, tracer } = traced();

		await runPlan({
			state: {},
			goal: { done: true },
			actions: [cheap, guarded, dear, other],
			ctx: {},
			tracer,
		});

		expect(events[0]).toMatchObject({
			type: "planned",
			alternatives: [
				{ name: "guarded", cost: 1, why: "needs allowed" },
				{ name: "dear", cost: 9, why: "costs more" },
			],
		});
	});

	test("emits replan with the state execution actually reached, and numbers attempts from 0", async () => {
		const cheapAttempt = action(
			"cheapAttempt",
			1,
			{ attemptedCheap: undefined },
			{ done: true },
			async () => ({ attemptedCheap: true }),
		);
		const fallback = action(
			"fallback",
			5,
			{ attemptedCheap: true },
			{ done: true },
		);
		const { events, tracer } = traced();

		await runPlan({
			state: {},
			goal: { done: true },
			actions: [cheapAttempt, fallback],
			ctx: {},
			tracer,
		});

		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"action_finished",
			"replan",
			"planned",
			"action_started",
			"action_finished",
			"finished",
		]);
		expect(events[2]).toMatchObject({
			expectedEffects: { done: true },
			observedEffects: { attemptedCheap: true },
		});
		expect(events[3]).toMatchObject({
			type: "replan",
			attempt: 0,
			state: { attemptedCheap: true },
		});
		expect(events[4]).toMatchObject({ type: "planned", attempt: 1 });
		expect(events.at(-1)).toMatchObject({ succeeded: true, attempts: 2 });
	});

	test("emits action_skipped with the unmet preconditions when an earlier action under-delivers", async () => {
		const prepare = action(
			"prepare",
			1,
			{},
			{ prepared: true },
			async () => ({}),
		);
		const reply = action("reply", 1, { prepared: true }, { replied: true });
		const { events, tracer } = traced();

		await runPlan({
			state: {},
			goal: { replied: true },
			actions: [prepare, reply],
			ctx: {},
			tracer,
			maxReplans: 0,
		});

		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"action_finished",
			"action_skipped",
			"finished",
		]);
		expect(events[3]).toMatchObject({
			type: "action_skipped",
			action: "reply",
			unmetPreconditions: { prepared: true },
		});
		expect(events.at(-1)).toMatchObject({ succeeded: false, attempts: 1 });
	});

	test("emits no_plan when nothing reaches the goal", async () => {
		const { events, tracer } = traced();

		await runPlan({
			state: {},
			goal: { replied: true },
			actions: [],
			ctx: {},
			tracer,
		});

		expect(events.map((event) => event.type)).toEqual(["no_plan", "finished"]);
		expect(events.at(-1)).toMatchObject({ succeeded: false, attempts: 1 });
	});

	test("emits action_failed and finished, then rethrows the action's error", async () => {
		const broken = action("broken", 1, {}, { replied: true }, async () => {
			throw new Error("tool exploded");
		});
		const { events, tracer } = traced();

		await expect(
			runPlan({
				state: {},
				goal: { replied: true },
				actions: [broken],
				ctx: {},
				tracer,
			}),
		).rejects.toThrow("tool exploded");

		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"action_failed",
			"finished",
		]);
		expect(events[2]).toMatchObject({
			type: "action_failed",
			action: "broken",
			error: "tool exploded",
		});
		expect(events[3]).toMatchObject({ succeeded: false });
	});

	test("a throwing tracer doesn't break the run", async () => {
		const reply = action("reply", 1, {}, { replied: true });

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			tracer: () => {
				throw new Error("tracer bug");
			},
		});

		expect(result.succeeded).toBe(true);
	});
});

describe("runPlan cancellation", () => {
	test("returns killed:true without planning when the signal is already aborted", async () => {
		const controller = new AbortController();
		controller.abort();
		const reply = action("reply", 1, {}, { replied: true });
		const { events, tracer } = traced();

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			signal: controller.signal,
			tracer,
		});

		expect(result).toMatchObject({
			succeeded: false,
			killed: true,
			executedActions: [],
		});
		expect(events.map((event) => event.type)).toEqual(["killed", "finished"]);
	});

	test("stops between actions once the signal aborts mid-run, without running the rest of the plan", async () => {
		const controller = new AbortController();
		const first = action("first", 1, {}, { step1: true }, async () => {
			controller.abort();
			return { step1: true };
		});
		const second = action("second", 1, { step1: true }, { replied: true });
		const { events, tracer } = traced();

		const result = await runPlan({
			state: {},
			goal: { replied: true },
			actions: [second, first],
			ctx: {},
			signal: controller.signal,
			tracer,
		});

		expect(result.succeeded).toBe(false);
		expect(result.killed).toBe(true);
		expect(result.executedActions).toEqual(["first"]);
		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"action_finished",
			"killed",
			"finished",
		]);
	});

	test("passes the signal through to execute()'s context", async () => {
		const controller = new AbortController();
		let seen: AbortSignal | undefined;
		const reply = action("reply", 1, {}, { replied: true }, async (ctx) => {
			seen = ctx.signal;
			return { replied: true };
		});

		await runPlan({
			state: {},
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			signal: controller.signal,
		});

		expect(seen).toBe(controller.signal);
	});
});

describe("runPlan waiting", () => {
	test("facts carried by a `waiting` result are in the state the run stops with", async () => {
		const askBrowser = action(
			"askBrowser",
			1,
			{},
			{ inCart: true },
			async () => ({
				waiting: { kind: "webmcp_tool_call", payload: {} },
				facts: { cursor: 1, stale: undefined },
			}),
		);
		const result = await runPlan({
			state: { stale: "x" },
			goal: { inCart: true },
			actions: [askBrowser],
			ctx: {},
		});
		expect(result.finalState.cursor).toBe(1);
		expect(result.finalState.stale).toBeUndefined();
	});

	test("an action returning `waiting` stops the run immediately, without throwing or counting as failure the same way no_plan does", async () => {
		const askBrowser = action(
			"askBrowser",
			1,
			{},
			{ inCart: true },
			async () => ({
				waiting: { kind: "webmcp_tool_call", payload: { tool: "add_to_cart" } },
			}),
		);
		const { events, tracer } = traced();

		const result = await runPlan({
			state: {},
			goal: { inCart: true },
			actions: [askBrowser],
			ctx: {},
			tracer,
		});

		expect(result.succeeded).toBe(false);
		expect(result.killed).toBe(false);
		expect(result.waiting).toEqual({
			kind: "webmcp_tool_call",
			payload: { tool: "add_to_cart" },
		});
		expect(result.executedActions).toEqual([]);
		expect(events.map((event) => event.type)).toEqual([
			"planned",
			"action_started",
			"waiting",
			"finished",
		]);
		expect(events[2]).toMatchObject({
			type: "waiting",
			action: "askBrowser",
			waiting: { kind: "webmcp_tool_call", payload: { tool: "add_to_cart" } },
		});
		expect(events.at(-1)).toMatchObject({ succeeded: false, attempts: 1 });
	});

	test("doesn't run any action after the one that waits, even earlier in the same plan", async () => {
		const askBrowser = action(
			"askBrowser",
			1,
			{},
			{ inCart: true },
			async () => ({
				waiting: { kind: "webmcp_tool_call", payload: { tool: "add_to_cart" } },
			}),
		);
		let replyRan = false;
		const reply = action(
			"reply",
			5,
			{ inCart: true },
			{ replied: true },
			async () => {
				replyRan = true;
				return { replied: true };
			},
		);

		const result = await runPlan({
			state: {},
			goal: { inCart: true, replied: true },
			actions: [askBrowser, reply],
			ctx: {},
		});

		expect(result.waiting).toBeDefined();
		expect(replyRan).toBe(false);
	});

	test("resuming is just calling runPlan again with the result merged into state — the same action now returns real effects", async () => {
		const addToCart = action(
			"addToCart",
			1,
			{},
			{ inCart: true },
			async (ctx) =>
				ctx.state["webmcp:add_to_cart:result"] === "ok"
					? { inCart: true }
					: {
							waiting: {
								kind: "webmcp_tool_call",
								payload: { tool: "add_to_cart" },
							},
						},
		);

		const first = await runPlan({
			state: {},
			goal: { inCart: true },
			actions: [addToCart],
			ctx: {},
		});
		expect(first.succeeded).toBe(false);
		expect(first.waiting).toBeDefined();

		const resumed = await runPlan({
			state: { ...first.finalState, "webmcp:add_to_cart:result": "ok" },
			goal: { inCart: true },
			actions: [addToCart],
			ctx: {},
		});
		expect(resumed.succeeded).toBe(true);
		expect(resumed.finalState.inCart).toBe(true);
	});
});

describe("runPlan maxActionFailures", () => {
	test("gives up when the same action keeps finishing without its promised effects", async () => {
		const never: GoapAction = {
			name: "never",
			cost: 1,
			preconditions: {},
			effects: { done: true },
			execute: async () => ({}),
		};
		const result = await runPlan({
			state: {},
			goal: { done: true },
			actions: [never],
			ctx: {},
			maxReplans: 10,
			maxActionFailures: 2,
		});
		expect(result.succeeded).toBe(false);
		expect(result.executedActions).toEqual(["never", "never"]);
	});

	test("is off unless asked for", async () => {
		const never: GoapAction = {
			name: "never",
			cost: 1,
			preconditions: {},
			effects: { done: true },
			execute: async () => ({}),
		};
		const result = await runPlan({
			state: {},
			goal: { done: true },
			actions: [never],
			ctx: {},
			maxReplans: 3,
		});
		expect(result.executedActions).toHaveLength(4);
	});
});

describe("runPlan onStep", () => {
	const described = (
		name: string,
		effects: GoapAction["effects"],
		produce: GoapAction["effects"],
	): GoapAction => ({
		name,
		cost: 1,
		preconditions: {},
		effects,
		execute: async () => produce,
		describe: (state, phase) => `${name}:${phase}:${String(state.n ?? "-")}`,
	});

	test("reports each described action as running, then done, with the state after it", async () => {
		const steps: unknown[] = [];
		await runPlan({
			state: {},
			goal: { a: true },
			actions: [described("A", { a: true }, { a: true, n: 7 })],
			ctx: {},
			onStep: (step) => steps.push(step),
		});
		expect(steps).toEqual([
			{ action: "A", phase: "running", text: "A:running:-" },
			{ action: "A", phase: "done", text: "A:done:7" },
		]);
	});

	test("an action that did not deliver its effects is reported failed", async () => {
		const steps: { phase: string }[] = [];
		await runPlan({
			state: {},
			goal: { a: true },
			actions: [described("A", { a: true }, {})],
			ctx: {},
			maxReplans: 0,
			onStep: (step) => steps.push(step),
		});
		expect(steps.map((step) => step.phase)).toEqual(["running", "failed"]);
	});

	test("an action that throws is reported failed before the error goes on", async () => {
		const steps: { phase: string }[] = [];
		const boom: GoapAction = {
			...described("A", { a: true }, {}),
			execute: async () => {
				throw new Error("boom");
			},
		};
		await expect(
			runPlan({
				state: {},
				goal: { a: true },
				actions: [boom],
				ctx: {},
				onStep: (step) => steps.push(step),
			}),
		).rejects.toThrow("boom");
		expect(steps.map((step) => step.phase)).toEqual(["running", "failed"]);
	});

	test("an action that waits has only announced itself so far", async () => {
		const steps: { phase: string }[] = [];
		const waits: GoapAction = {
			...described("A", { a: true }, {}),
			execute: async () => ({ waiting: { kind: "k", payload: {} } }),
		};
		await runPlan({
			state: {},
			goal: { a: true },
			actions: [waits],
			ctx: {},
			onStep: (step) => steps.push(step),
		});
		expect(steps.map((step) => step.phase)).toEqual(["running"]);
	});

	test("actions without a description are silent, and a throwing listener changes nothing", async () => {
		const silent: GoapAction = {
			name: "S",
			cost: 1,
			preconditions: {},
			effects: { s: true },
			execute: async () => ({ s: true }),
		};
		const result = await runPlan({
			state: {},
			goal: { s: true, a: true },
			actions: [silent, described("A", { a: true }, { a: true })],
			ctx: {},
			onStep: () => {
				throw new Error("listener bug");
			},
		});
		expect(result.succeeded).toBe(true);
	});
});

describe("runPlan waves", () => {
	function deferred() {
		let resolve!: () => void;
		const promise = new Promise<void>((r) => {
			resolve = r;
		});
		return { promise, resolve };
	}
	const tick = () => new Promise((r) => setTimeout(r, 0));
	const waitingOn = { kind: "webmcp_tool_call", payload: {} } as never;

	test("two independent actions both start before either finishes", async () => {
		const started: string[] = [];
		const gate = deferred();
		const make = (name: string) =>
			action(name, 1, {}, { [name]: true }, async () => {
				started.push(name);
				await gate.promise;
				return { [name]: true };
			});
		const events: PlanTraceEvent[] = [];
		const run = runPlan({
			state: {},
			goal: { a: true, b: true },
			actions: [make("a"), make("b")],
			ctx: {},
			tracer: (e) => events.push(e),
		});
		await tick();
		expect(started.sort()).toEqual(["a", "b"]);
		gate.resolve();
		const result = await run;
		expect(result.succeeded).toBe(true);
		expect(events.filter((e) => e.type.startsWith("action_group")).length).toBe(
			2,
		);
	});

	test("actions sharing an effect key run in separate waves, in plan order", async () => {
		const order: string[] = [];
		const make = (name: string) =>
			action(name, 1, {}, { shared: name, [name]: true }, async () => {
				order.push(`${name}:start`);
				await tick();
				order.push(`${name}:end`);
				return { shared: name, [name]: true };
			});
		const events: PlanTraceEvent[] = [];
		await runPlan({
			state: {},
			goal: { x: true, y: true },
			actions: [make("x"), make("y")],
			ctx: {},
			tracer: (e) => events.push(e),
		});
		const planned = events.find((e) => e.type === "planned");
		const names =
			planned?.type === "planned" ? planned.plan.map((p) => p.name) : [];
		expect(names.length).toBe(2);
		expect(order).toEqual([
			`${names[0]}:start`,
			`${names[0]}:end`,
			`${names[1]}:start`,
			`${names[1]}:end`,
		]);
		expect(events.some((e) => e.type === "action_group_started")).toBe(false);
	});

	test("an action writing another's precondition key is not co-scheduled", async () => {
		const order: string[] = [];
		const writer = action("writer", 1, {}, { flag: true }, async () => {
			order.push("writer:start");
			await tick();
			order.push("writer:end");
			return { flag: true };
		});
		const reader = action(
			"reader",
			1,
			{ flag: true },
			{ done: true },
			async () => {
				order.push("reader:start");
				return { done: true };
			},
		);
		const other = action("other", 1, {}, { o: true }, async () => {
			order.push("other:start");
			return { o: true };
		});
		await runPlan({
			state: { flag: true },
			goal: { done: true, o: true },
			actions: [writer, reader, other],
			ctx: {},
		});
		// reader is ready (flag already true) but writer touches its precondition.
		expect(order.indexOf("reader:start")).toBeGreaterThan(
			order.indexOf("writer:end"),
		);
	});

	test("waiting in a wave keeps the facts of finished neighbours", async () => {
		const tool = action(
			"tool",
			1,
			{},
			{ "toolResult:tool": true },
			async () => ({
				waiting: waitingOn,
				facts: { cursor: 1 },
			}),
		);
		const side = action("side", 1, {}, { side: true });
		const result = await runPlan({
			state: {},
			goal: { "toolResult:tool": true, side: true },
			actions: [tool, side],
			ctx: {},
		});
		expect(result.waiting).toBeDefined();
		expect(result.finalState.side).toBe(true);
		expect(result.finalState.cursor).toBe(1);
		expect(result.executedActions).toEqual(["side"]);
	});

	test("a throw lets the rest of the wave finish, then rethrows", async () => {
		let finished = false;
		const boom = action("boom", 1, {}, { a: true }, async () => {
			throw new Error("boom");
		});
		const slow = action("slow", 1, {}, { b: true }, async () => {
			await tick();
			finished = true;
			return { b: true };
		});
		const events: PlanTraceEvent[] = [];
		await expect(
			runPlan({
				state: {},
				goal: { a: true, b: true },
				actions: [boom, slow],
				ctx: {},
				tracer: (e) => events.push(e),
			}),
		).rejects.toThrow("boom");
		expect(finished).toBe(true);
		expect(events.some((e) => e.type === "action_failed")).toBe(true);
	});

	test("effects merge in plan order even when the later action finishes first", async () => {
		const gate = deferred();
		const events: PlanTraceEvent[] = [];
		const make = (name: string) =>
			action(name, 1, {}, { [name]: true }, async () => {
				if (name === lastName) gate.resolve();
				else await gate.promise;
				return { [name]: true };
			});
		let lastName = "";
		const actions = [make("p"), make("q")];
		await runPlan({
			state: {},
			goal: { p: true, q: true },
			actions,
			ctx: {},
			tracer: (e) => {
				events.push(e);
				if (e.type === "planned") lastName = e.plan[1]?.name ?? "";
			},
		});
		const finished = events.flatMap((e) =>
			e.type === "action_finished" ? [e.action] : [],
		);
		const planned = events.find((e) => e.type === "planned");
		expect(finished).toEqual(
			planned?.type === "planned" ? planned.plan.map((p) => p.name) : [],
		);
	});

	test("at most one waiting-capable action per wave", async () => {
		const started: string[] = [];
		const make = (name: string) =>
			action(name, 1, {}, { [`toolResult:${name}`]: true }, async () => {
				started.push(name);
				await tick();
				return { [`toolResult:${name}`]: true };
			});
		const events: PlanTraceEvent[] = [];
		await runPlan({
			state: {},
			goal: { "toolResult:t1": true, "toolResult:t2": true },
			actions: [make("t1"), make("t2")],
			ctx: {},
			tracer: (e) => events.push(e),
		});
		expect(events.some((e) => e.type === "action_group_started")).toBe(false);
		expect(started.sort()).toEqual(["t1", "t2"]);
	});

	test("a reply with no preconditions runs alone, after the tools", async () => {
		const order: string[] = [];
		const tool = action("search", 1, {}, { found: true }, async () => {
			order.push("search:start");
			await tick();
			order.push("search:end");
			return { found: true };
		});
		const reply = action(
			"generateReply",
			5,
			{},
			{ replied: true },
			async () => {
				order.push("reply");
				return { replied: true };
			},
		);
		await runPlan({
			state: {},
			goal: { found: true, replied: true },
			actions: [tool, reply],
			ctx: {},
		});
		expect(order).toEqual(["search:start", "search:end", "reply"]);
	});

	test("a search and its parameter choice share a wave", async () => {
		const started: string[] = [];
		const gate = deferred();
		const search = action(
			"search_products",
			1,
			{},
			{ "toolResult:search_products": true },
			async () => {
				started.push("search_products");
				await gate.promise;
				return { "toolResult:search_products": true };
			},
		);
		const choose = action(
			"choose:search_products.department",
			1,
			{},
			{ "param:search_products.department": true },
			async () => {
				started.push("choose");
				await gate.promise;
				return { "param:search_products.department": true };
			},
		);
		const run = runPlan({
			state: {},
			goal: {
				"toolResult:search_products": true,
				"param:search_products.department": true,
			},
			actions: [search, choose],
			ctx: {},
		});
		await tick();
		expect(started.sort()).toEqual(["choose", "search_products"]);
		gate.resolve();
		expect((await run).succeeded).toBe(true);
	});
});

describe("sensor facts", () => {
	test("an action's real answer cannot overwrite what the run was given: the write is dropped, the rest kept", async () => {
		const reply = action("reply", 1, {}, { replied: true }, async () => ({
			replied: true,
			userMessage: "rewritten",
			"page:lang": "xx",
		}));
		const events: PlanTraceEvent[] = [];
		const result = await runPlan({
			state: { userMessage: "buy milk", "page:lang": "ru" },
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			tracer: (e) => events.push(e),
		});
		expect(result.succeeded).toBe(true);
		expect(
			events.filter((e) => e.type === "sensor_write_dropped"),
		).toMatchObject([
			{ attempt: 0, action: "reply", keys: ["userMessage", "page:lang"] },
		]);
		expect(result.finalState).toMatchObject({
			replied: true,
			userMessage: "buy milk",
			"page:lang": "ru",
		});
	});

	test("a waiting action's facts are filtered the same way", async () => {
		const wait = action("wait", 1, {}, { done: true }, async () => ({
			waiting: { kind: "browser" } as never,
			facts: { cursor: 1, today: "1999-01-01" },
		}));
		const events: PlanTraceEvent[] = [];
		const result = await runPlan({
			state: { today: "2026-12-07" },
			goal: { done: true },
			actions: [wait],
			ctx: {},
			tracer: (e) => events.push(e),
		});
		expect(result.finalState).toMatchObject({ cursor: 1, today: "2026-12-07" });
		expect(events.some((e) => e.type === "sensor_write_dropped")).toBe(true);
	});

	test("statedAttributes is a sensor: the visitor's stated sizes and diets are input, not output", async () => {
		const pick = action("pick", 1, {}, { picked: true }, async () => ({
			picked: true,
			statedAttributes: "[]",
		}));
		const result = await runPlan({
			state: { statedAttributes: '[{"name":"size","value":"M"}]' },
			goal: { picked: true },
			actions: [pick],
			ctx: {},
		});
		expect(result.finalState.statedAttributes).toBe(
			'[{"name":"size","value":"M"}]',
		);
	});

	test("an action that DECLARES a sensor fact as its effect is a programming error, refused before anything runs", async () => {
		let ran = false;
		const bad = action("bad", 1, {}, { userMessageEn: "x" }, async () => {
			ran = true;
			return {};
		});
		await expect(
			runPlan({
				state: {},
				goal: { userMessageEn: "x" },
				actions: [bad],
				ctx: {},
			}),
		).rejects.toThrow(/bad.*userMessageEn/);
		expect(ran).toBe(false);
	});

	test("the app adds its own sensors through sensorFacts", async () => {
		const reply = action("reply", 1, {}, { replied: true }, async () => ({
			replied: true,
			"persona:lang": "en",
		}));
		const result = await runPlan({
			state: { "persona:lang": "ru" },
			goal: { replied: true },
			actions: [reply],
			ctx: {},
			sensorFacts: [...SENSOR_FACTS, "persona:lang"],
		});
		expect(result.finalState["persona:lang"]).toBe("ru");
	});
});
