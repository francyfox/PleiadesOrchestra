import { describe, expect, test } from "bun:test";
import type { DecisionAgent } from "#core/decision-types";
import { pruneUnproducibleFacts } from "#core/goap/catalog";
import { createWebMcpActions } from "#core/goap/webmcp-actions";

const decider: DecisionAgent = {
	async decide() {
		return {};
	},
};

const tool = (name: string, description?: string) => ({
	name,
	description: "",
	inputSchema: {
		type: "object" as const,
		properties: description
			? { id: { type: "number", description } }
			: { query: { type: "string" } },
		required: description ? ["id"] : [],
	},
});

describe("a tool that needs a product id", () => {
	test("waits for a search; an id of something else does not", async () => {
		const actions = pruneUnproducibleFacts([
			...(await createWebMcpActions({
				tools: [
					tool("search_products"),
					tool("add_to_favorites", "Product id"),
					tool("get_page", "Page or post id"),
				],
				decisionAgent: decider,
			})),
			{
				name: "parseProductRequest",
				cost: 1,
				preconditions: {},
				effects: { requestParsed: true },
				async execute() {
					return {};
				},
			},
		]);
		const needs = (name: string) =>
			actions.find((a) => a.name === name)?.preconditions;
		expect(needs("add_to_favorites")).toEqual({
			catalogSearched: true,
			requestParsed: true,
		});
		expect(needs("get_page")).toEqual({});
	});
});
