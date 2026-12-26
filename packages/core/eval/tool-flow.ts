/**
 * Live run of a whole tool task on the shalotts diving demo shop: `chooseTool`,
 * the planner and the argument model against a fake site; the calls the browser
 * would get must be the expected ones. `eval:choose-tool` stops at the choice.
 *   bun run eval:tool-flow
 * Env: EVAL_RUNS (default 3), DECISION_* as in the other evals, FUNCTION_CALL_*.
 */

import { intentFromMessageCues, SHOP_TAXONOMY } from "@repo/intent-presets";
import { createFunctionCallAgent } from "#core/function-call-agent";
import { pruneUnproducibleFacts } from "#core/goap/catalog";
import { runPlan } from "#core/goap/executor";
import { createProductRequestAction } from "#core/goap/product-request";
import { chooseTool } from "#core/goap/tool-choice";
import type { WorldState } from "#core/goap/types";
import {
	createWebMcpActions,
	type WebMcpToolCallPayload,
	type WebMcpToolDescriptor,
} from "#core/goap/webmcp-actions";
import { createTelemetry } from "#core/telemetry";
import type { Agent } from "#core/types";
import { evalDecisionAgent } from "./decision-from-env.ts";

const env = process.env;
const decisionAgent = evalDecisionAgent();
const functionCallAgent = createFunctionCallAgent({
	baseURL: env.FUNCTION_CALL_BASE_URL ?? "http://localhost:8282/v1",
	apiKey: env.FUNCTION_CALL_API_KEY ?? "",
	model: env.FUNCTION_CALL_MODEL || "qwen3-1.7b",
	providerOptions: env.FUNCTION_CALL_REASONING_EFFORT
		? { reasoningEffort: env.FUNCTION_CALL_REASONING_EFFORT }
		: undefined,
	telemetry: createTelemetry([]),
});

const tool = (
	name: string,
	description: string,
	properties: Record<string, unknown> = {},
	required: string[] = [],
): WebMcpToolDescriptor => ({
	name,
	description,
	inputSchema: { type: "object", properties, required },
});
const ID = { type: "number", description: "Product id" };

// As the demo shop announces them (admin `site_tools`, channel `main`).
const TOOLS = [
	tool(
		"search_products",
		"Search the shop's catalog by keywords, with optional category, price range and sale filter. Shows the results to the visitor.",
		{ query: { type: "string", description: "Keywords" } },
	),
	tool(
		"get_cart",
		"The visitor's current cart: items with their keys, quantities, total.",
	),
	tool(
		"add_to_cart",
		"Add a product to the visitor's cart.",
		{ id: ID, quantity: { type: "number" } },
		["id"],
	),
	tool("list_favorites", "The products in the visitor's favorites (wishlist)."),
	tool(
		"add_to_favorites",
		"Save a product to the visitor's favorites (wishlist).",
		{ id: ID },
		["id"],
	),
];

const CATALOG = [
	{ id: 109, name: "Abyss Dive Computer", price: 249, in_stock: true },
	{ id: 113, name: "Float Kickboard", price: 22, in_stock: true },
	{ id: 111, name: "Glide Long Fins", price: 68, in_stock: true },
];
const answer = ({ tool, arguments: args }: WebMcpToolCallPayload) => {
	if (tool !== "search_products") return "Done.";
	const words = String(args.query ?? "")
		.toLowerCase()
		.split(/\s+/);
	const found = CATALOG.filter((p) =>
		words.every((w) => p.name.toLowerCase().includes(w)),
	);
	return found.length ? JSON.stringify(found) : "No products matched.";
};

const CASES = [
	["add float kickboard to favorites", "add_to_favorites", 113],
	["add the Abyss Dive Computer to favorites", "add_to_favorites", 109],
	["save glide long fins to my wishlist", "add_to_favorites", 111],
	["add float kickboard to cart", "add_to_cart", 113],
] as const;

// Never called: a short English request is parsed without a model.
const noText = {} as Agent;

const actions = pruneUnproducibleFacts([
	...(await createWebMcpActions({
		tools: TOOLS,
		decisionAgent,
		functionCallAgent,
	})),
	createProductRequestAction({ agent: noText }),
]);
const offered = actions.filter((a) => a.effects[`toolResult:${a.name}`]);

async function run(message: string): Promise<string[]> {
	const choice = await chooseTool(
		{
			decisionAgent,
			tools: offered,
			intent: intentFromMessageCues(SHOP_TAXONOMY, message),
		},
		message,
	);
	if (choice.kind !== "tool") return [choice.kind];
	let state: WorldState = {
		userMessage: message,
		userMessageEn: message,
		messageIntent: "other",
		threadId: "eval",
		userId: "eval",
	};
	const calls: string[] = [];
	for (let i = 0; i < 6; i++) {
		const result = await runPlan({
			state,
			goal: { [`toolResult:${choice.tool}`]: true },
			actions,
			ctx: {},
			maxActionFailures: 2,
		});
		if (!result.waiting) {
			if (!result.succeeded) calls.push("failed");
			return calls;
		}
		const call = result.waiting.payload as WebMcpToolCallPayload;
		calls.push(`${call.tool} ${JSON.stringify(call.arguments)}`);
		state = {
			...result.finalState,
			[`webmcp:${call.tool}:result`]: "ok",
			[`webmcp:${call.tool}:text`]: answer(call),
		};
	}
	return [...calls, "did not settle"];
}

const RUNS = Math.max(1, Number(env.EVAL_RUNS ?? 3));
let ok = 0;
for (const [message, expected, id] of CASES) {
	const misses: string[] = [];
	for (let i = 0; i < RUNS; i++) {
		const calls = await run(message);
		const last = calls.at(-1) ?? "";
		if (last.startsWith(`${expected} `) && last.includes(`"id":${id}`)) ok++;
		else misses.push(calls.join(" → ") || "no calls");
	}
	console.log(`${RUNS - misses.length}/${RUNS}  ${message}`);
	for (const miss of new Set(misses)) console.log(`      ${miss}`);
}
console.log(`total ${ok}/${CASES.length * RUNS}`);
