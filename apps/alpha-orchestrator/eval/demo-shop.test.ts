import { expect, test } from "bun:test";
import { findProduct, ShopState, search } from "./demo-shop/shop.ts";
import { toolList } from "./demo-shop/tools.ts";
import { CASES } from "./demo-shop-cases.ts";
import { checkTurn, type State } from "./demo-shop-check.ts";

const empty: State = { cart: {}, favorites: [], coupon: "" };

test("checkTurn reports missing and forbidden calls, state and false «not found»", () => {
	const turn = {
		say: "x",
		calls: [["search_products", { max_price: 150 }] as [string, object]],
		forbid: ["clear_cart"],
	};
	const bad = checkTurn(
		turn as never,
		{
			calls: [{ tool: "clear_cart", args: {} }],
			reply: "Ничего не нашлось",
			state: { ...empty, favorites: [113] },
			errors: [],
		},
		empty,
	);
	expect(bad).toHaveLength(4);
	const good = checkTurn(
		turn as never,
		{
			calls: [{ tool: "search_products", args: { max_price: 150 } }],
			reply: "Вот они",
			state: empty,
			errors: [],
		},
		empty,
	);
	expect(good).toEqual([]);
});

test("the fixture shop behaves like the demo", () => {
	const shop = new ShopState();
	expect(() => shop.add(108, 1, { Size: "42-43" })).toThrow(
		"VARIATION_REQUIRED",
	);
	expect(() => shop.add(110)).toThrow("OUT_OF_STOCK");
	shop.add(108, 2, { size: "42-43", color: "black" });
	expect(shop.cart[0]?.key).toBe("108:42-43:Black");
	shop.applyCoupon("save10");
	expect(shop.total).toBe(142.2);
	expect(search({ query: "masks", categories: [], onSale: false })[0]?.id).toBe(
		findProduct(106).id,
	);
});

test("every expected id is a product", () => {
	for (const turn of CASES.flatMap((c) => c.turns)) {
		for (const id of turn.favorites ?? []) findProduct(id);
		for (const key of Object.keys(turn.cart ?? {}))
			findProduct(Number(key.split(":")[0]));
	}
});

test("the demo search orders by price before cutting to ten", async () => {
	const tools = toolList(new ShopState());
	const search = tools.find((tool) => tool.name === "search_products");
	const first = async (sort: string) => {
		const answer = await search?.execute({ sort });
		return JSON.parse(answer?.content[0]?.text ?? "[]")[0].name;
	};
	expect(await first("price_asc")).toBe("Silicone Swim Cap");
	expect(await first("price_desc")).toBe("Abyss Dive Computer");
});
