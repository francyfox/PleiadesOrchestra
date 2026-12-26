import type { WorldState } from "@repo/core";

/** Session fact: JSON of the items the conversation is about, as the site answered them. */
export const ITEMS_FACT = "replyItems";

/** shortcut: the newest few; raise when visitors refer back further than this. */
const MAX_ITEMS = 12;
const MAX_FIELDS = 8;
const MAX_VALUE_CHARS = 80;

type Value = string | number | boolean;

export interface ReplyItem {
	ref: string;
	name: string;
	fields: Record<string, Value>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** The named objects of one tool answer (bare or in an MCP `content` envelope); plain text has none. */
function namedObjects(text: string): Record<string, unknown>[] {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return [];
	}
	if (isRecord(data) && Array.isArray(data.content)) {
		return data.content.flatMap((part) =>
			isRecord(part) && typeof part.text === "string"
				? namedObjects(part.text)
				: [],
		);
	}
	const list = Array.isArray(data)
		? data
		: isRecord(data)
			? (Object.values(data).find(Array.isArray) ?? [data])
			: [];
	return list.filter(isRecord);
}

function stored(state: WorldState): ReplyItem[] {
	try {
		return JSON.parse(String(state[ITEMS_FACT] ?? "[]")) as ReplyItem[];
	} catch {
		return [];
	}
}

/** The items kept from earlier messages plus those of this run's tool answers. */
export function collectItems(state: WorldState): ReplyItem[] {
	const items = stored(state);
	let last = Math.max(0, ...items.map((item) => Number(item.ref.slice(1))));
	for (const [key, text] of Object.entries(state)) {
		if (!key.startsWith("webmcp:") || !key.endsWith(":text")) continue;
		if (typeof text !== "string") continue;
		for (const object of namedObjects(text)) {
			const name = object.name ?? object.title;
			if (typeof name !== "string" || !name.trim()) continue;
			const fields = Object.fromEntries(
				Object.entries(object)
					.filter(
						(entry): entry is [string, Value] =>
							entry[0] !== "name" &&
							entry[0] !== "title" &&
							(typeof entry[1] === "number" ||
								typeof entry[1] === "boolean" ||
								(typeof entry[1] === "string" &&
									entry[1].length <= MAX_VALUE_CHARS)),
					)
					.slice(0, MAX_FIELDS),
			);
			const known = items.find(
				(item) => item.name.toLowerCase() === name.trim().toLowerCase(),
			);
			if (known) {
				known.name = name.trim();
				Object.assign(known.fields, fields);
			} else {
				last += 1;
				items.push({ ref: `p${last}`, name: name.trim(), fields });
			}
		}
	}
	return items.slice(-MAX_ITEMS);
}

export function itemsFact(state: WorldState): string | undefined {
	const items = collectItems(state);
	return items.length > 0 ? JSON.stringify(items) : undefined;
}

/** Fields the site needs back and a visitor has no use for. */
const HIDDEN_FIELDS = new Set(["id", "key", "sku"]);

/** What the reply model is told about the items: each value under its label, which it writes and the code fills. */
export function itemsNote(items: ReplyItem[]): string {
	if (items.length === 0) return "";
	const lines = items.map(({ ref, name, fields }) =>
		Object.entries({ name, ...fields })
			.filter(([key]) => !HIDDEN_FIELDS.has(key))
			.map(([key, value]) => `{${ref}.${key}} = ${JSON.stringify(value)}`)
			.join("; "),
	);
	return `Labels of the items read from the site:\n${lines.join("\n")}\nIn your reply write the label in braces in place of every name and value of these items (also the ones you saw above); code puts the value there. Example of a reply line: "{p1.name} — {p1.price}". Never type such a value yourself and never calculate: write "{= p1.price + p2.price}" for a sum. A total the site gave stays as it is. About anything you were not given, say you do not know.`;
}

/** Longer is not a price sum; it also bounds the parser's recursion. */
const MAX_EXPRESSION_CHARS = 80;

/** `+ - * /` and brackets over numbers and labels — no names or calls exist in the grammar. `NaN` = not arithmetic. */
function calculate(source: string, value: (token: string) => number): number {
	if (source.length > MAX_EXPRESSION_CHARS) return Number.NaN;
	const tokens = source.match(/p\d+\.\w+|\d+(?:\.\d+)?|\S/g) ?? [];
	let at = 0;
	const factor = (): number => {
		const token = tokens[at++] ?? "";
		if (token === "-") return -factor();
		if (token === "(") {
			const inner = sum();
			return tokens[at++] === ")" ? inner : Number.NaN;
		}
		if (/^\d/.test(token)) return Number(token);
		return token.startsWith("p") && token.length > 1
			? value(token)
			: Number.NaN;
	};
	const product = (): number => {
		let result = factor();
		while (tokens[at] === "*" || tokens[at] === "/") {
			result = tokens[at++] === "*" ? result * factor() : result / factor();
		}
		return result;
	};
	const sum = (): number => {
		let result = product();
		while (tokens[at] === "+" || tokens[at] === "-") {
			result = tokens[at++] === "+" ? result + product() : result - product();
		}
		return result;
	};
	const result = sum();
	return at === tokens.length ? result : Number.NaN;
}

/**
 * Puts the site's values where the model wrote `{p1.price}` and counts
 * `{= p1.price * 2}`; what cannot be resolved never reaches the visitor.
 */
export function fillLabels(items: ReplyItem[]): (text: string) => string {
	const byRef = new Map(
		items.map((item) => [item.ref, { ...item.fields, name: item.name }]),
	);
	const read = (label: string): Value | undefined => {
		const [ref = "", field = ""] = label.split(".");
		return (byRef.get(ref) as Record<string, Value> | undefined)?.[field];
	};
	const number = (label: string) => {
		const value = read(label);
		return typeof value === "boolean" || value === undefined
			? Number.NaN
			: Number(value);
	};
	return (text) =>
		text.replace(
			/\{=([^{}]*)\}|\{(p\d+\.\w+)\}/g,
			(_, expression?: string, label?: string) => {
				if (label) return String(read(label) ?? "—");
				const result = calculate(expression ?? "", number);
				return Number.isFinite(result)
					? String(Math.round(result * 100) / 100)
					: "—";
			},
		);
}
