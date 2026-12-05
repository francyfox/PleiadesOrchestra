import { createDecisionAgent } from "#core/decision-agent";
import { createDeltaDecisionAgent } from "#core/delta-decision-agent";
import { createTelemetry } from "#core/telemetry";

/** The gamma slot as the evals ask it: `DECISION_BASE_URL`'s model, or delta without one. */
export function evalDecisionAgent() {
	const env = process.env;
	const telemetry = createTelemetry([]);
	if (env.DECISION_BASE_URL)
		return createDecisionAgent({
			baseURL: env.DECISION_BASE_URL,
			apiKey: env.DECISION_API_KEY ?? "",
			modelId: env.DECISION_MODEL || undefined,
			telemetry,
		});
	return createDeltaDecisionAgent({
		baseURL: env.FUNCTION_CALL_BASE_URL ?? "http://localhost:8282/v1",
		apiKey: env.FUNCTION_CALL_API_KEY ?? "",
		model: env.FUNCTION_CALL_MODEL || "qwen3-1.7b",
		providerOptions: env.FUNCTION_CALL_REASONING_EFFORT
			? { reasoningEffort: env.FUNCTION_CALL_REASONING_EFFORT }
			: undefined,
		telemetry,
	});
}
