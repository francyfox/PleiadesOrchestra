import { expect, test } from "bun:test";
import { createAgent, InMemoryHistoryStore } from "@repo/core";
import {
	collectItems,
	fillLabels,
	ITEMS_FACT,
	itemsFact,
	itemsNote,
} from "./reply-items.service.ts";

const answer = (data: unknown) =>
	JSON.stringify({ content: [{ type: "text", text: JSON.stringify(data) }] });

const search = answer({
	results: [
		{ id: 1, title: "Oak Desk", price: 120, tags: ["a"] },
		{ id: 2, name: "Desk Lamp", price: 30, in_stock: false },
	],
});

test("objects with a name get stable refs, later answers update them", () => {
	const first = itemsFact({ "webmcp:search:text": search });
	const state = {
		[ITEMS_FACT]: first,
		"webmcp:get:text": JSON.stringify({ name: "desk lamp", price: 25 }),
		"webmcp:add:text": "Added.",
	};
	expect(collectItems(state)).toEqual([
		{ ref: "p1", name: "Oak Desk", fields: { id: 1, price: 120 } },
		{
			ref: "p2",
			name: "desk lamp",
			fields: { id: 2, price: 25, in_stock: false },
		},
	]);
});

test("only the newest items are kept, refs are not reused", () => {
	const many = Array.from({ length: 30 }, (_, i) => ({ name: `Item ${i}` }));
	const items = collectItems({ "webmcp:search:text": answer(many) });
	expect(items).toHaveLength(12);
	expect(items.at(-1)?.ref).toBe("p30");
});

test("labels become the site's own values; unknown ones never reach the visitor", () => {
	const fill = fillLabels(collectItems({ "webmcp:search:text": search }));
	expect(fill("{p1.name}: ${p1.price}, {p2.name}: ${p2.price}")).toBe(
		"Oak Desk: $120, Desk Lamp: $30",
	);
	expect(fill("{p9.price} and {p1.weight}")).toBe("— and —");
	expect(fill("a set {1, 2}")).toBe("a set {1, 2}");
});

test("the code does the arithmetic of an expression", () => {
	const fill = fillLabels(collectItems({ "webmcp:search:text": search }));
	expect(fill("{= p1.price * 2 + p2.price}")).toBe("270");
	expect(fill("{=(p1.price - p2.price) / 4}")).toBe("22.5");
	expect(fill("{= 0.1 + 0.2} and {= -p2.price}")).toBe("0.3 and -30");
});

test("an expression is arithmetic only: no names, no calls, no code", () => {
	const fill = fillLabels(collectItems({ "webmcp:search:text": search }));
	for (const bad of [
		"{= process.exit(1)}",
		"{= p1.name + 1}",
		"{= p9.price * 2}",
		"{= 1 / 0}",
		"{= 2 +}",
		"{= (1}",
		"{= 1 2}",
		"{= }",
		`{= ${"(".repeat(100)}1${")".repeat(100)}}`,
	]) {
		expect(fill(bad)).toBe("—");
	}
});

test("the note lists the items; nothing read means no note", () => {
	expect(itemsNote([])).toBe("");
	const note = itemsNote(collectItems({ "webmcp:search:text": search }));
	expect(note).toContain('{p1.name} = "Oak Desk"; {p1.price} = 120');
	// An id is for the site, not for the visitor.
	expect(note).not.toContain("p1.id");
});

test("the reply agent fills labels split across deltas, and stores them filled", async () => {
	const server = Bun.serve({
		port: 0,
		fetch: () =>
			new Response(
				`${["It is ", "{p1", ".price}", " {x"]
					.map(
						(content) =>
							`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`,
					)
					.join("")}data: [DONE]\n\n`,
				{ headers: { "content-type": "text/event-stream" } },
			),
	});
	const history = new InMemoryHistoryStore(10);
	const agent = createAgent({
		baseURL: `http://localhost:${server.port}`,
		apiKey: "x",
		model: "m",
		historyStore: history,
	});
	const deltas: string[] = [];
	for await (const event of agent.handleMessageStream({
		threadId: "t",
		userId: "u",
		chunks: ["price?"],
		fill: fillLabels([{ ref: "p1", name: "Desk", fields: { price: 120 } }]),
	})) {
		if (event.type === "delta") deltas.push(event.text);
	}
	server.stop(true);
	expect(deltas.join("")).toBe("It is 120 {x");
	expect(deltas.some((text) => text.includes("{p1"))).toBe(false);
	expect((await history.get("t", 10)).at(-1)?.content).toBe("It is 120 {x");
});
