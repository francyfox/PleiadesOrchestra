import {
	createConcurrencyLimiter,
	withDecisionConcurrencyLimit,
} from "@repo/core";
import { agentSettings } from "../agent-settings/agent-settings.instance.ts";
import {
	buildDecisionAgent,
	decisionTarget,
} from "../agent-settings/agent-settings.service.ts";
import { config } from "../config/config.service.ts";

// The gamma slot's model, or delta while it has none. Built from the effective
// settings and rebuilt when an admin saves them (agentSettings.track); the
// limiter outlives a rebuild.
const current = agentSettings.track(() =>
	buildDecisionAgent(decisionTarget((id) => agentSettings.effective(id))),
);

// Bounds how many decide() calls run concurrently instead of letting every
// request (and, per thread, every classified WebMCP tool) hit the server at once.
// shortcut: the same limit when delta decides; lower DECISION_MAX_CONCURRENCY if a one-slot delta times out.
export const decisionAgent = withDecisionConcurrencyLimit(
	{ decide: (state, questions) => current().decide(state, questions) },
	createConcurrencyLimiter(config.DECISION_MAX_CONCURRENCY),
);
