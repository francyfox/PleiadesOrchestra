import { describe, expect, test } from "bun:test";
import type {
	DecisionAgent,
	DecisionAnswer,
	DecisionQuestion,
} from "#core/decision-types";
import { createDecisionAction } from "#core/goap/decision-action";
import type { WorldState } from "#core/goap/types";
import type { LlmCallRecord } from "#core/types";
import { reportTokens } from "#core/usage-collector";

function fakeDecisionAgent(
	answer: DecisionAnswer,
): DecisionAgent & { capturedState?: unknown; capturedQuestions?: unknown } {
	const agent: DecisionAgent & {
		capturedState?: unknown;
		capturedQuestions?: unknown;
	} = {
		async decide(state, questions) {
			agent.capturedState = state;
			agent.capturedQuestions = questions;
			const [key] = Object.keys(questions);
			return key ? { [key]: answer } : {};
		},
	};
	return agent;
}

describe("createDecisionAction", () => {
	test("calls decide() with the action's own name as the question key", async () => {
		const decisionAgent = fakeDecisionAgent({
			type: "boolean",
			probability: 0.9,
		});
		const question: DecisionQuestion = {
			type: "boolean",
			instructions: "Is this urgent?",
		};

		const action = createDecisionAction({
			name: "checkUrgent",
			cost: 1,
			preconditions: {},
			effects: { urgent: true },
			decisionAgent,
			question,
			toDecisionState: (state) => ({ text: state.userMessage }),
			toEffects: (answer) =>
				answer.type === "boolean" ? { urgent: answer.probability >= 0.5 } : {},
		});

		await action.execute({ state: { userMessage: "help now" } });

		expect(decisionAgent.capturedQuestions).toEqual({
			checkUrgent: question,
		});
		expect(decisionAgent.capturedState).toEqual({ text: "help now" });
	});

	test("maps a noul answer through toEffects, thresholding into a boolean fact", async () => {
		const decisionAgent = fakeDecisionAgent({
			type: "boolean",
			probability: 0.87,
		});

		const action = createDecisionAction({
			name: "checkAmbiguous",
			cost: 1,
			preconditions: {},
			effects: { needsClarification: true },
			decisionAgent,
			question: { type: "boolean", instructions: "Is this ambiguous?" },
			toDecisionState: (state) => state,
			toEffects: (answer) =>
				answer.type === "boolean"
					? { needsClarification: answer.probability >= 0.5 }
					: {},
		});

		const effects = await action.execute({ state: {} });

		expect(effects).toEqual({ needsClarification: true });
	});

	test("maps a choice answer through toEffects", async () => {
		const decisionAgent = fakeDecisionAgent({
			type: "choice",
			choice: "buy",
			probabilities: { buy: 0.8, browse: 0.2 },
		});

		const action = createDecisionAction({
			name: "classifyIntent",
			cost: 1,
			preconditions: {},
			effects: { intent: "buy" },
			decisionAgent,
			question: {
				type: "choice",
				instructions: "What does the user want?",
				criteria: { buy: null, browse: null },
			},
			toDecisionState: (state) => state,
			toEffects: (answer) =>
				answer.type === "choice" ? { intent: answer.choice } : {},
		});

		const effects = await action.execute({ state: {} });

		expect(effects).toEqual({ intent: "buy" });
	});

	test("returns no effects when decide() doesn't answer this action's question", async () => {
		const decisionAgent: DecisionAgent = {
			async decide() {
				return {};
			},
		};

		const action = createDecisionAction({
			name: "checkAmbiguous",
			cost: 1,
			preconditions: {},
			effects: { needsClarification: true },
			decisionAgent,
			question: { type: "boolean", instructions: "Is this ambiguous?" },
			toDecisionState: (state) => state,
			toEffects: (answer) =>
				answer.type === "boolean"
					? { needsClarification: answer.probability >= 0.5 }
					: {},
		});

		const effects = await action.execute({ state: {} });

		expect(effects).toEqual({});
	});

	test("carries the static name/cost/preconditions/effects through unchanged", () => {
		const decisionAgent = fakeDecisionAgent({
			type: "boolean",
			probability: 0.1,
		});
		const preconditions: Partial<WorldState> = { authenticated: true };
		const effects: Partial<WorldState> = { needsClarification: true };

		const action = createDecisionAction({
			name: "checkAmbiguous",
			cost: 2,
			preconditions,
			effects,
			decisionAgent,
			question: { type: "boolean", instructions: "Is this ambiguous?" },
			toDecisionState: (state) => state,
			toEffects: () => ({}),
		});

		expect(action.name).toBe("checkAmbiguous");
		expect(action.cost).toBe(2);
		expect(action.preconditions).toBe(preconditions);
		expect(action.effects).toBe(effects);
	});
	describe("usage recording", () => {
		const question: DecisionQuestion = {
			type: "boolean",
			instructions: "Is this urgent?",
		};

		function recordingAction(decisionAgent: DecisionAgent) {
			const calls: LlmCallRecord[] = [];
			const action = createDecisionAction({
				name: "checkUrgent",
				cost: 1,
				preconditions: {},
				effects: { urgent: true },
				decisionAgent,
				question,
				toDecisionState: () => ({}),
				toEffects: () => ({ urgent: true }),
				usageRecorder: { record: (call) => calls.push(call) },
				threadId: (state) => String(state.threadId),
				userId: (state) => String(state.userId),
			});
			return { action, calls };
		}

		test("records a successful decide() as a decision call (no tokens when the model reported none)", async () => {
			const { action, calls } = recordingAction(
				fakeDecisionAgent({
					type: "boolean",
					probability: 0.9,
				}),
			);

			await action.execute({
				state: { threadId: "t1", userId: "u1", planRunId: "run-1" },
			});

			expect(calls).toHaveLength(1);
			expect(calls[0]).toMatchObject({
				kind: "decision",
				threadId: "t1",
				userId: "u1",
				planRunId: "run-1",
				actionName: "checkUrgent",
				provider: "gamma",
				ok: true,
			});
			expect(calls[0]?.inputTokens).toBeUndefined();
			expect(calls[0]?.latencyMs).toBeNumber();
		});

		test("records the tokens the decision model reported", async () => {
			const { action, calls } = recordingAction({
				async decide() {
					reportTokens({ inputTokens: 42, outputTokens: 0 });
					return { checkUrgent: { type: "boolean", probability: 0.9 } };
				},
			});

			await action.execute({ state: { threadId: "t1", userId: "u1" } });

			expect(calls[0]).toMatchObject({ inputTokens: 42, outputTokens: 0 });
		});

		test("records a failed decide() with ok:false and rethrows", async () => {
			const { action, calls } = recordingAction({
				async decide() {
					throw new Error("decider down");
				},
			});

			await expect(
				action.execute({ state: { threadId: "t1", userId: "u1" } }),
			).rejects.toThrow("decider down");

			expect(calls).toHaveLength(1);
			expect(calls[0]).toMatchObject({
				kind: "decision",
				ok: false,
				error: "decider down",
			});
		});
	});
});
