import { describe, expect, test } from "bun:test";
import { createDeltaDecisionAgent } from "#core/delta-decision-agent";
import { createTelemetry } from "#core/telemetry";
import { collectTokens } from "#core/usage-collector";

/** An OpenAI-compatible delta that answers each call with the next object; keeps the request bodies. */
function delta(...answers: unknown[]) {
	// biome-ignore lint/suspicious/noExplicitAny: wire bodies, asserted by the tests
	const bodies: any[] = [];
	const urls: string[] = [];
	const agent = createDeltaDecisionAgent({
		baseURL: "https://delta.internal/v1",
		apiKey: "k",
		model: "small",
		telemetry: createTelemetry([]),
		fetchImpl: (async (url: unknown, init?: RequestInit) => {
			urls.push(String(url));
			bodies.push(JSON.parse(String(init?.body)));
			const answer = answers[bodies.length - 1] ?? answers.at(-1);
			return Response.json({
				id: "c",
				object: "chat.completion",
				created: 0,
				model: "small",
				choices: [
					{
						index: 0,
						finish_reason: "stop",
						message: { role: "assistant", content: JSON.stringify(answer) },
					},
				],
				usage: { prompt_tokens: 30, completion_tokens: 4, total_tokens: 34 },
			});
		}) as typeof fetch,
	});
	return { agent, bodies, urls };
}

const room = {
	room: {
		type: "choice",
		instructions: "Which room?",
		criteria: { single: "one bed", double: null },
	},
} as const;

describe("createDeltaDecisionAgent (delta)", () => {
	test("a choice is one chat call whose schema only allows the options", async () => {
		const { agent, bodies, urls } = delta({ answer: "double" });
		expect(await agent.decide({ message: "two of us" }, room)).toEqual({
			room: { type: "choice", choice: "double" },
		});
		expect(urls).toEqual(["https://delta.internal/v1/chat/completions"]);
		expect(
			bodies[0].response_format.json_schema.schema.properties.answer.enum,
		).toEqual(["single", "double"]);
		const sent = JSON.stringify(bodies[0].messages);
		expect(sent).toContain("Which room?");
		expect(sent).toContain("single: one bed");
		expect(sent).toContain("two of us");
	});

	test("yes/no has no probability of its own: true is 1, false is 0", async () => {
		const ask = {
			urgent: { type: "boolean", instructions: "Is it urgent?" },
		} as const;
		expect(await delta({ answer: true }).agent.decide("x", ask)).toEqual({
			urgent: { type: "boolean", probability: 1 },
		});
		expect(await delta({ answer: false }).agent.decide("x", ask)).toEqual({
			urgent: { type: "boolean", probability: 0 },
		});
	});

	test("a score is a level index", async () => {
		const ask = {
			mood: {
				type: "score",
				instructions: "How happy?",
				criteria: ["sad", "fine", "glad"],
			},
		} as const;
		expect(await delta({ answer: 2 }).agent.decide("x", ask)).toEqual({
			mood: { type: "score", score: 2 },
		});
	});

	test("an answer outside the options is refused", async () => {
		await expect(
			delta({ answer: "suite" }).agent.decide("x", room),
		).rejects.toThrow(/unusable/);
	});

	test("every question's usage reaches the surrounding collectTokens", async () => {
		const { agent } = delta({ answer: "single" }, { answer: "double" });
		const { tokens } = await collectTokens(() =>
			agent.decide("x", { ...room, other: room.room }),
		);
		expect(tokens).toMatchObject({ inputTokens: 60, outputTokens: 8 });
	});

	test("no server configured: it throws, the callers fall back", async () => {
		const agent = createDeltaDecisionAgent({
			baseURL: "",
			apiKey: "",
			model: "m",
		});
		await expect(agent.decide("x", room)).rejects.toThrow(/not configured/);
	});
});
