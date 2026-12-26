import { expect, test } from "bun:test";
import { testDb } from "../database/database.testing.ts";
import { createWebChannel, SlugTakenError } from "./channels.service.ts";

test("a slug is made from the name, numbered when taken; an explicit one still conflicts", () => {
	const db = testDb();
	const make = (name: string, slug?: string) =>
		createWebChannel(
			db,
			{ name, slug, accessMode: "open", allowedOrigins: [] },
			1,
		).channel.slug;
	expect(make("Мой Сайт")).toBe("moy-sayt");
	expect(make("Мой сайт!")).toBe("moy-sayt-2");
	expect(make("мой  сайт")).toBe("moy-sayt-3");
	expect(make("商店")).toBe("channel");
	expect(make("商店")).toBe("channel-2");
	expect(() => make("Other", "channel")).toThrow(SlugTakenError);
});
