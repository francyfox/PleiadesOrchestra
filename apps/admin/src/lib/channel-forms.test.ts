import { expect, test } from "bun:test";
import {
	CreateChannelForm,
	PersonaForm,
	UpdateChannelForm,
} from "admin-api/forms";
import { channelOverrides, personaOverrides } from "./actions.ts";
import { parseForm } from "./forms/field-errors.ts";

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) data.append(name, value);
	return data;
};

test("create: origins typed as text become a list, the name is required", () => {
	const ok = parseForm(
		CreateChannelForm,
		form({
			name: "Shop",
			accessMode: "open",
			allowedOrigins: "https://a.com, https://b.com\nhttps://c.com",
			catalogLanguage: "en",
		}),
		channelOverrides,
	);
	expect(ok).toEqual({
		ok: true,
		body: {
			name: "Shop",
			accessMode: "open",
			allowedOrigins: ["https://a.com", "https://b.com", "https://c.com"],
			catalogLanguage: "en",
		},
	});
	const bad = parseForm(
		CreateChannelForm,
		form({ name: " ", allowedOrigins: "" }),
		channelOverrides,
	);
	expect(bad.ok).toBe(false);
	if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["name"]);
});

test("origins must be site URLs (scheme, host, optional port), not paths or bare domains", () => {
	const origins = (allowedOrigins: string) =>
		parseForm(
			UpdateChannelForm,
			form({ id: "c1", allowedOrigins }),
			channelOverrides,
		);
	expect(origins("http://localhost:5173\nhttps://shop.example.com").ok).toBe(
		true,
	);
	for (const bad of [
		"shop.example.com",
		"https://shop.example.com/",
		"https://shop.example.com/cart",
		"ftp://shop.example.com",
	]) {
		const result = origins(bad);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.errors.allowedOrigins?.code).toBe("pattern");
	}
});

test("update: a form without the origins field leaves them out", () => {
	const result = parseForm(
		UpdateChannelForm,
		form({ id: "c1", name: "", accessMode: "whitelist" }),
		channelOverrides,
	);
	expect(result).toEqual({
		ok: true,
		body: { id: "c1", accessMode: "whitelist" },
	});
});

test("persona: empty fields are values, topics become a list, long instructions fail", () => {
	const fields = {
		id: "c1",
		botName: " ",
		tone: "",
		instructions: "",
		defaultLang: "",
		greeting: "",
		forbiddenTopics: "a\n\n b ",
		handoffContact: "",
	};
	expect(parseForm(PersonaForm, form(fields), personaOverrides)).toEqual({
		ok: true,
		body: { ...fields, botName: "", forbiddenTopics: ["a", "b"] },
	});
	const long = parseForm(
		PersonaForm,
		form({ ...fields, instructions: "x".repeat(2001) }),
		personaOverrides,
	);
	expect(long.ok).toBe(false);
});

test("intent sets: ticked boxes become the list, and a form that shows the field but ticks none sends an empty list", () => {
	const ticked = new FormData();
	ticked.set("id", "c");
	ticked.set("intentSetsShown", "1");
	ticked.append("intentSets", "shop");
	ticked.append("intentSets", "shop:dress");
	const none = new FormData();
	none.set("id", "c");
	none.set("intentSetsShown", "1");
	const absent = new FormData();
	absent.set("id", "c");
	const bodyOf = (data: FormData) => {
		const parsed = parseForm(UpdateChannelForm, data, channelOverrides);
		return parsed.ok ? parsed.body : parsed.errors;
	};
	expect(bodyOf(ticked)).toMatchObject({ intentSets: ["shop", "shop:dress"] });
	expect(bodyOf(none)).toMatchObject({ intentSets: [] });
	// A form without the field leaves the channel's sets alone.
	expect(bodyOf(absent)).not.toHaveProperty("intentSets");
});

test("several tasks: the switch on the form sends true or false, a form without it sends nothing", () => {
	const bodyOf = (fields: Record<string, string>) => {
		const data = new FormData();
		data.set("id", "c");
		for (const [name, value] of Object.entries(fields)) data.set(name, value);
		const parsed = parseForm(UpdateChannelForm, data, channelOverrides);
		return parsed.ok ? parsed.body : parsed.errors;
	};
	expect(bodyOf({ severalTasksShown: "1", severalTasks: "on" })).toMatchObject({
		severalTasks: true,
	});
	expect(bodyOf({ severalTasksShown: "1" })).toMatchObject({
		severalTasks: false,
	});
	expect(bodyOf({})).not.toHaveProperty("severalTasks");
});

test("edit: limit rows become a list, days are hours, a form without the fields sends none", () => {
	const limits = (fields: [string, string][]) => {
		const data = form({ id: "c1" });
		for (const [name, value] of fields) data.append(name, value);
		const parsed = parseForm(UpdateChannelForm, data, channelOverrides);
		return parsed.ok ? parsed.body : null;
	};
	const row = (
		usd: string,
		unit: string,
		every: string,
	): [string, string][] => [
		["limitUsd", usd],
		["limitUnit", unit],
		["limitEvery", every],
	];
	expect(
		limits([
			["limitsShown", "1"],
			["expiresOn", "2027-01-31"],
			...row("5", "forever", "1"),
			...row("0.5", "hours", "2"),
			...row("10", "days", "7"),
		]),
	).toEqual({
		id: "c1",
		expiresAt: new Date(2027, 0, 31, 23, 59, 59).getTime(),
		spendLimits: [
			{ usd: 5, everyHours: null },
			{ usd: 0.5, everyHours: 2 },
			{ usd: 10, everyHours: 168 },
		],
	});
	expect(
		limits([
			["limitsShown", "1"],
			...row("1", "forever", "1"),
			["limitPer", "visitor"],
		]),
	).toMatchObject({
		spendLimits: [{ usd: 1, everyHours: null, perVisitor: true }],
	});
	expect(limits([["limitsShown", "1"]])).toEqual({
		id: "c1",
		expiresAt: null,
		spendLimits: [],
	});
	expect(limits([["limitsShown", "1"], ...row("", "forever", "1")])).toBeNull();
	expect(limits([])).toEqual({ id: "c1" });
});
