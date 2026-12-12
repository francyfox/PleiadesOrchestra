import { describe, expect, test } from "bun:test";
import { APICallError } from "ai";
import { createBreaker, withFallback, withFallbackCall } from "#core/fallback";
import type { Agent, AgentStreamEvent } from "#core/types";

const http = (statusCode: number, retryAfter?: string) =>
	new APICallError({
		message: `status ${statusCode}`,
		url: "http://x",
		requestBodyValues: {},
		statusCode,
		responseHeaders: retryAfter ? { "retry-after": retryAfter } : undefined,
	});

/** An agent that answers `text`, or throws `error` (before or after its first event). */
function fake(text: string, error?: unknown, afterFirst = false) {
	const calls = { n: 0 };
	const agent: Agent = {
		handleMessageStream() {
			calls.n++;
			return (async function* () {
				if (error && !afterFirst) throw error;
				yield { type: "delta", text } as AgentStreamEvent;
				if (error) throw error;
			})();
		},
		resetThread: async () => {},
	};
	return { agent, calls };
}

const message = { threadId: "t", userId: "u", chunks: ["hi"] };

async function texts(agent: Agent) {
	const out: string[] = [];
	for await (const e of agent.handleMessageStream(message))
		if (e.type === "delta") out.push(e.text);
	return out.join("");
}

function setup(freeError?: unknown, afterFirst = false) {
	let now = 0;
	const free = fake("free", freeError, afterFirst);
	const paid = fake("paid");
	const breaker = createBreaker({ cooldownMs: 60_000, now: () => now });
	const agent = withFallback(
		[
			{ key: "free", agent: free.agent },
			{ key: "paid", agent: paid.agent },
		],
		breaker,
	);
	return { agent, free, paid, advance: (ms: number) => (now += ms) };
}

describe("withFallback", () => {
	test("the first model answers while it works; the paid one is not touched", async () => {
		const { agent, paid } = setup();
		expect(await texts(agent)).toBe("free");
		expect(paid.calls.n).toBe(0);
	});

	test("a 429 before the first token falls through to the paid model", async () => {
		const { agent } = setup(http(429));
		expect(await texts(agent)).toBe("paid");
	});

	test("while the free model cools down it is skipped, then the next call probes it again", async () => {
		const { agent, free, advance } = setup(http(503));
		await texts(agent);
		await texts(agent);
		expect(free.calls.n).toBe(1); // the second call skipped it
		advance(60_000);
		await texts(agent);
		expect(free.calls.n).toBe(2); // one probe after the cooldown
	});

	test("the free model is first again once its probe succeeds", async () => {
		let now = 0;
		let broken = true;
		const free: Agent = {
			handleMessageStream: () =>
				(async function* () {
					if (broken) throw http(429);
					yield { type: "delta", text: "free" } as AgentStreamEvent;
				})(),
			resetThread: async () => {},
		};
		const agent = withFallback(
			[
				{ key: "free", agent: free },
				{ key: "paid", agent: fake("paid").agent },
			],
			createBreaker({ cooldownMs: 1000, now: () => now }),
		);
		expect(await texts(agent)).toBe("paid");
		broken = false;
		now += 1000;
		expect(await texts(agent)).toBe("free");
		expect(await texts(agent)).toBe("free");
	});

	test("Retry-After sets the cooldown when the provider names one", async () => {
		const { agent, free, advance } = setup(http(429, "120"));
		await texts(agent);
		advance(61_000);
		await texts(agent);
		expect(free.calls.n).toBe(1); // 120 s, not the default 60
	});

	test("a 400 is the request's fault: no fallback, no cooldown", async () => {
		const { agent, paid, free } = setup(http(400));
		await expect(texts(agent)).rejects.toThrow("status 400");
		expect(paid.calls.n).toBe(0);
		await expect(texts(agent)).rejects.toThrow("status 400");
		expect(free.calls.n).toBe(2);
	});

	test("an error after the first token is not retried: the visitor would get the text twice", async () => {
		const { agent, paid } = setup(http(500), true);
		await expect(texts(agent)).rejects.toThrow("status 500");
		expect(paid.calls.n).toBe(0);
	});

	test("the last model is always tried, even when everything is cooling down", async () => {
		const { agent, paid } = setup(http(429));
		await texts(agent);
		const broken = fake("x", http(500));
		const all = withFallback(
			[{ key: "only", agent: broken.agent }],
			createBreaker({ cooldownMs: 60_000 }),
		);
		await expect(texts(all)).rejects.toThrow();
		await expect(texts(all)).rejects.toThrow();
		expect(broken.calls.n).toBe(2);
		expect(paid.calls.n).toBe(1);
	});
});

describe("withFallbackCall", () => {
	test("works for promise calls (function-call agent) the same way", async () => {
		const breaker = createBreaker({ cooldownMs: 1000, now: () => 0 });
		const run = withFallbackCall(
			[
				{
					key: "free",
					agent: async () => {
						throw http(429);
					},
				},
				{ key: "paid", agent: async () => "paid" },
			],
			breaker,
		);
		expect(await run()).toBe("paid");
	});
});
