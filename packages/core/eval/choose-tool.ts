/**
 * Live accuracy of `chooseTool` (channels without an intent set) on several
 * demo sites, three ways:
 *   names only    every round reads tool names (how it was before);
 *   descriptions  the last round reads names + descriptions;
 *   as shipped    + the intent the words give narrows the tools.
 * In every mode a tool with options is then asked whether the message only
 * asks which choices there are (`askedOptions`, as production): expected
 * `options:<tool>`. Each tool's effects come from `classifyToolIntent`, as on
 * registration.
 *   bun run eval:choose-tool
 * Every case is asked EVAL_RUNS times (default 3): a model is not deterministic, so one
 * run cannot tell a fix from luck. The report gives each mode's success rate, and every
 * case that is not 100% with its rate («2/3») and what it chose instead; a case that
 * is neither always right nor always wrong is marked flaky.
 * Env: EVAL_RUNS, DECISION_BASE_URL (unset: delta, FUNCTION_CALL_*; a URL ending in
 * `/decisions` is OpenRouter), DECISION_API_KEY, DECISION_MODEL; or
 * `albedo eval --name choose-tool` takes the running orchestrator's.
 */
import { intentFromMessageCues, SHOP_TAXONOMY } from "@repo/intent-presets";
import { effectsOf } from "#core/goap/intent-taxonomy";
import {
	askedOptions,
	chooseTool,
	type ToolOption,
} from "#core/goap/tool-choice";
import { classifyToolIntent } from "#core/goap/webmcp-actions";
import { TOOL_CHOICE_SITES } from "./choose-tool-cases.ts";
import { evalDecisionAgent } from "./decision-from-env.ts";

const agent = evalDecisionAgent();

type Mode = "names only" | "descriptions" | "as shipped";
const MODES: Mode[] = ["names only", "descriptions", "as shipped"];
const RUNS = Math.max(1, Number(process.env.EVAL_RUNS ?? 3));
const score = Object.fromEntries(MODES.map((m) => [m, { ok: 0, total: 0 }]));
/** Per case and mode: how often it was right and what it chose when it was not. */
const cases = new Map<
	string,
	{ label: string; want: string; ok: number; runs: number; got: string[] }
>();

for (const site of TOOL_CHOICE_SITES) {
	const tools: ToolOption[] = await Promise.all(
		site.tools.map(async (tool) => {
			const intent = await classifyToolIntent(agent, {
				...tool,
				inputSchema: { type: "object", properties: {} },
			});
			return {
				...tool,
				effects: { ...effectsOf(intent), [`toolResult:${tool.name}`]: true },
			};
		}),
	);
	// The label of a multi-word name never reads the description, so dropping it is "names only".
	const namesOnly = tools.map((tool) =>
		/[_A-Z]/.test(tool.name.slice(1)) ? { name: tool.name } : tool,
	);
	for (const { message, expected } of site.cases) {
		for (const mode of MODES) {
			for (let run = 0; run < RUNS; run++) {
				const choice = await chooseTool(
					{
						decisionAgent: agent,
						tools: mode === "names only" ? namesOnly : tools,
						...(mode === "as shipped"
							? { intent: intentFromMessageCues(SHOP_TAXONOMY, message) }
							: {}),
					},
					message,
				);
				const chosen =
					choice.kind === "tool"
						? tools.find((tool) => tool.name === choice.tool)
						: undefined;
				const asked =
					chosen &&
					(await askedOptions({ decisionAgent: agent }, chosen, message));
				const got =
					choice.kind !== "tool"
						? choice.kind
						: asked
							? `options:${choice.tool}`
							: choice.tool;
				const s = score[mode] as { ok: number; total: number };
				s.total++;
				if (got === expected) s.ok++;
				const key = `${mode}|${site.site}|${message}`;
				const entry = cases.get(key) ?? {
					label: `[${mode}] ${site.site}: «${message}»`,
					want: expected,
					ok: 0,
					runs: 0,
					got: [],
				};
				entry.runs++;
				if (got === expected) entry.ok++;
				else entry.got.push(got);
				cases.set(key, entry);
			}
		}
	}
}

for (const mode of MODES) {
	const { ok, total } = score[mode] as { ok: number; total: number };
	const rate = ((100 * ok) / total).toFixed(1);
	console.log(
		`${mode.padEnd(13)} ${rate}% (${ok}/${total} answers, ${RUNS} runs of each case)`,
	);
}
for (const entry of cases.values()) {
	if (entry.ok === entry.runs) continue;
	const flaky = entry.ok > 0 ? " FLAKY" : "";
	const got = [...new Set(entry.got)].join(", ");
	console.log(
		`  ${entry.label} ${entry.ok}/${entry.runs}${flaky}: want ${entry.want}, got ${got}`,
	);
}
