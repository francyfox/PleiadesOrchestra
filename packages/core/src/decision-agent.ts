import { createTypeSafeAi } from "@ai-sdk/typesafe-ai";
import { type Experimental_DecisionModel, experimental_decide } from "ai";
import type {
	DecisionAgent,
	DecisionAnswer,
	DecisionQuestion,
	DecisionState,
} from "#core/decision-types";
import { reportingTrouble } from "#core/server-trouble";
import {
	type createTelemetry,
	telemetry as defaultTelemetry,
} from "#core/telemetry";
import { reportTokens } from "#core/usage-collector";

export interface DecisionAgentConfig {
	/** The decision server's root, without `/v1` (the TypeSafe client appends it); a URL ending in `/decisions` (OpenRouter) is posted to as it is. */
	baseURL: string;
	apiKey: string;
	/** Model name sent in the request body (`systemone` by default). */
	modelId?: string;
	/** Name the telemetry reports for the provider ("gamma" by default; the picked provider's id otherwise). */
	provider?: string;
	/** Any AI SDK decision model; defaults to the `/v1/systemone` server at `baseURL`. */
	model?: Experimental_DecisionModel;
	fetchImpl?: typeof fetch;
	telemetry?: ReturnType<typeof createTelemetry>;
}

/**
 * `DecisionAgent` over the AI SDK's `experimental_decide`: by default
 * `@ai-sdk/typesafe-ai` pointed at a `POST /v1/systemone` server (the gamma
 * slot's model). Callers may inject any other decision model (a mock).
 *
 * Same telemetry contract as `createAgent` (`logLlmState` per call, success
 * and failure): `Agent` and `DecisionAgent` are both "agent" ports and
 * should be equally observable, not just structurally similar factories.
 */
export function createDecisionAgent(
	config: DecisionAgentConfig,
): DecisionAgent {
	// OpenRouter serves the same wire shape at `/api/alpha/decisions`; the SDK always appends `/v1/systemone`.
	const wholeEndpoint = config.baseURL.endsWith("/decisions");
	const send = reportingTrouble(config.fetchImpl);
	const model =
		config.model ??
		createTypeSafeAi({
			baseURL: `${config.baseURL}/v1`,
			apiKey: config.apiKey,
			fetch: wholeEndpoint
				? (((_url, init) => send(config.baseURL, init)) as typeof fetch)
				: send,
		}).decisionModel(config.modelId ?? "systemone");
	const telemetry = config.telemetry ?? defaultTelemetry;
	const provider = config.provider ?? "gamma";
	const modelName = config.modelId ?? "systemone";

	return {
		async decide(
			state: DecisionState,
			questions: Record<string, DecisionQuestion>,
		): Promise<Record<string, DecisionAnswer>> {
			const startedAt = Date.now();

			try {
				const result = await experimental_decide({
					model,
					state,
					questions,
					// A hosted model (OpenRouter) answers 429 under load; the SDK backs off and retries.
					maxRetries: 3,
				});

				const tokens = {
					inputTokens: result.usage.inputTokens,
					outputTokens: result.usage.outputTokens,
				};
				reportTokens(tokens);
				telemetry.logLlmState({
					provider,
					model: modelName,
					latencyMs: Date.now() - startedAt,
					ok: true,
					...tokens,
				});

				return result.answers as Record<string, DecisionAnswer>;
			} catch (error) {
				telemetry.logLlmState({
					provider,
					model: modelName,
					latencyMs: Date.now() - startedAt,
					ok: false,
					error: error instanceof Error ? error.message : String(error),
				});
				throw error;
			}
		},
	};
}
