import { describe, expect, test } from "bun:test";
import { intentFromToolCues } from "@repo/intent-presets";
import type { FunctionCallAgent } from "#core/function-call-agent";
import {
	bindListScope,
	parseListedItems,
	pickListed,
} from "#core/goap/list-removal";
import {
	extractProductRequest,
	namesNoProduct,
	withoutFilterWords,
} from "#core/goap/product-request";
import { matchSpecialist } from "#core/goap/specialist";
import { toolsNamedBesideCart } from "#core/goap/tool-choice";
import type { GoapAction } from "#core/goap/types";
import { understandMessage } from "#core/goap/understanding";
import { createWebMcpActions, unseenId } from "#core/goap/webmcp-actions";

const tool = (name: string, effects: Record<string, boolean> = {}) => ({
	name,
	effects,
});

describe("removing one thing", () => {
	const action = (name: string, extra: Partial<GoapAction> = {}) => ({
		name,
		cost: 1,
		preconditions: {},
		effects: { inCart: false },
		async execute() {
			return {};
		},
		...extra,
	});
	const actions = [
		action("remove_cart_item", { scopedPreconditions: { listRead: true } }),
		action("clear_cart"),
	];
	const names = (scopeAll: boolean) =>
		bindListScope(actions, {
			messageIntent: "removeFromCart",
			...(scopeAll ? { scopeAll: true } : {}),
		}).map((a) => a.name);

	test("never empties the whole cart", () => {
		expect(names(false)).toEqual(["remove_cart_item"]);
		expect(names(true)).toContain("clear_cart");
	});
});

describe("a tool named beside the cart", () => {
	const tools = [
		tool("add_to_cart", { inCart: true }),
		tool("remove_cart_item", { inCart: false }),
		tool("get_product"),
		tool("remove_from_favorites"),
	];
	const named = (message: string) =>
		toolsNamedBesideCart(message, tools).map((t) => t.name);

	test("favorites, under either name", () => {
		expect(named("remove the fins from favorites")).toEqual([
			"remove_from_favorites",
		]);
		expect(named("save the mask to my wishlist")).toEqual([
			"remove_from_favorites",
		]);
	});

	test("a promo code is the coupon tool", () => {
		expect(
			toolsNamedBesideCart("I have a promo code SAVE10", [
				...tools,
				tool("apply_coupon"),
			]).map((t) => t.name),
		).toEqual(["apply_coupon"]);
	});

	test("a cart message names nothing else", () => {
		expect(named("remove the product from the cart")).toEqual([]);
		expect(named("remove this item")).toEqual([]);
	});

	test("removing from favorites is not a cart removal", async () => {
		const [action] = (
			await createWebMcpActions({
				tools: [{ name: "remove_from_favorites" }],
				decisionAgent: { decide: async () => ({}) },
			})
		).slice(-1);
		expect(action?.effects.inCart).toBeUndefined();
	});
});

test("an enum value in a search message does not count as the search done", async () => {
	const actions = await createWebMcpActions({
		tools: [
			{
				name: "search_products",
				inputSchema: {
					type: "object",
					properties: { category: { type: "string", enum: ["Diving"] } },
				},
			},
		],
		decisionAgent: { decide: async () => ({}) },
	});
	expect(
		matchSpecialist(actions, {
			messageIntent: "search",
			userMessageEn: "find diving watches",
		}),
	).toBeUndefined();
});

test("a translation that lost the message's own words is asked again without the quote", async () => {
	const seen: string[] = [];
	const agent = {
		async fillArguments(call: { request: string }) {
			seen.push(call.request);
			return {
				en: seen.length === 1 ? "add the dry bag" : "my promo code is SAVE10",
				tasks: [],
			};
		},
	} as unknown as FunctionCallAgent;
	const understood = await understandMessage(
		agent,
		{ other: "anything else" },
		"у меня промокод SAVE10",
		"en",
		{ threadId: "t", userId: "u" },
		{ replyTo: "Which color?" },
	);
	expect(understood?.en).toBe("my promo code is SAVE10");
	expect(seen[1]).not.toContain("Which color?");
});

describe("tools whose name only looks like a cart or catalog action", () => {
	test("a search of the site's pages is a reader, not the product search", () => {
		for (const name of ["search_site", "searchArticles", "search_help_docs"]) {
			expect(intentFromToolCues({ name })).toBe("readState");
		}
		expect(intentFromToolCues({ name: "search_products" })).toBe("search");
		expect(intentFromToolCues({ name: "site_search_products" })).toBe("search");
	});

	test("taking a promo code off leaves the items alone", () => {
		expect(intentFromToolCues({ name: "remove_coupon" })).toBe("other");
		expect(intentFromToolCues({ name: "delete_discount_code" })).toBe("other");
		expect(intentFromToolCues({ name: "remove_cart_item" })).toBe(
			"removeFromCart",
		);
	});
});

describe("«checkout» and «the cheapest»", () => {
	test("words of placing an order name no product", () => {
		for (const userMessageEn of [
			"place the order",
			"check out",
			"checkout my cart",
			"add them to the cart",
		]) {
			expect(namesNoProduct({ userMessageEn })).toBe(true);
		}
		expect(namesNoProduct({ userMessageEn: "order two towels" })).toBe(false);
	});

	test("an order of results is chosen even if understanding listed no attribute", async () => {
		const asked: string[] = [];
		const actions = await createWebMcpActions({
			tools: [
				{
					name: "search_products",
					description: "Search",
					inputSchema: {
						type: "object",
						properties: {
							sort: { type: "string", enum: ["price_asc", "price_desc"] },
						},
					},
				},
			],
			decisionAgent: {
				async decide(_state, questions) {
					asked.push(...Object.keys(questions));
					return {};
				},
			},
		});
		const choose = actions.find(
			(a) => a.name === "choose:search_products.sort",
		);
		const run = (userMessageEn: string) =>
			choose?.execute({ state: { userMessageEn, statedAttributes: "[]" } });
		await run("show the masks");
		expect(asked).toEqual([]);
		await run("what is your cheapest item?");
		expect(asked).toHaveLength(1);
	});
});

describe("two variations of one name", () => {
	const cart = parseListedItems(
		JSON.stringify({
			items: [
				{ name: "Silicone Swim Cap", key: "1", variation: { Color: "Black" } },
				{ name: "Silicone Swim Cap", key: "2", variation: { Color: "Lime" } },
			],
		}),
	);
	const refs = (said: string, stated: string[] = []) =>
		pickListed(cart, "swim cap", { text: said, stated }).map((i) => i.ref);

	test("the variation the visitor names is removed", () => {
		expect(refs("remove the lime swim cap")).toEqual(["2"]);
		expect(refs("remove the black one", ["Black"])).toEqual(["1"]);
	});

	test("another variation, or none named, removes nothing", () => {
		expect(refs("remove the red swim cap", ["red"])).toEqual([]);
		expect(refs("remove the swim cap")).toEqual([]);
	});
});

describe("what goes into the search query", () => {
	test("a tool with price and sort parameters gets no filter words", () => {
		const parameters = ["query", "max_price", "sort"];
		const query = (text: string) => withoutFilterWords(text, parameters);
		expect(query("wetsuits cheaper than 150")).toBe("wetsuits");
		expect(query("wetsuits under $150")).toBe("wetsuits");
		expect(query("ласты дешевле 100 долларов")).toBe("ласты");
		expect(query("cheapest mask")).toBe("mask");
		expect(query("most expensive product")).toBe("");
		// A tool without them keeps the words: they are all it has.
		expect(withoutFilterWords("cheapest mask", ["query"])).toBe(
			"cheapest mask",
		);
	});

	test("a size and a colour do not become things of their own", () => {
		const read = extractProductRequest(
			"add a one-piece swimsuit, size xl, black",
			"x",
		);
		expect(read.items).toBeUndefined();
		expect(
			extractProductRequest("add a towel, a mask", "x").items,
		).toHaveLength(2);
	});
});

test("a product id no answer showed is invented", () => {
	const state = {
		userMessage: "add the black beanie",
		"webmcp:search_products:text": '[{"id":112,"name":"Swim Cap"}]',
		"webmcp:search_site:text": "[]",
	};
	expect(unseenId(state, 112)).toBe(false);
	expect(unseenId(state, "112")).toBe(false);
	expect(unseenId(state, 2)).toBe(true);
	// Kept from an earlier message, or said by the visitor.
	expect(unseenId({ ...state, replyItems: '[{"id":7}]' }, 7)).toBe(false);
	expect(unseenId({ ...state, userMessage: "add item 5" }, 5)).toBe(false);
	// Nothing was read in this run: nothing to check it against.
	expect(unseenId({ userMessage: "x" }, 2)).toBe(false);
});
