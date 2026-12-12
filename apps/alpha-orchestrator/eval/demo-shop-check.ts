/** What one turn of a demo-shop conversation must do, and the check of what it did. */

/** A RegExp is tested, an object matches the keys it names, strings ignore case. */
type Matcher = RegExp | string | number | boolean | { [key: string]: Matcher };

export interface Turn {
	say: string;
	/** Sent as a picked option button: the last reply goes along as `replyTo`. */
	pick?: boolean;
	/** Calls that must be among the turn's calls; `a|b` accepts either tool. */
	calls?: [tool: string, args?: Matcher][];
	forbid?: string[];
	/** No tool call at all (small talk, out of scope). */
	quiet?: boolean;
	/** State after the turn; left out = unchanged. Cart lines by key (`id[:value…]`). */
	cart?: Record<string, number>;
	favorites?: number[];
	coupon?: string;
	reply?: RegExp;
	notReply?: RegExp;
	/** The turn asks for something the shop may not have, so «not found» is a fair answer. */
	mayNotFind?: boolean;
}

export interface Case {
	name: string;
	/** UI language the widget sends. */
	lang?: "en";
	turns: Turn[];
}

export interface State {
	cart: Record<string, number>;
	favorites: number[];
	coupon: string;
}

export interface Call {
	tool: string;
	args: Record<string, unknown>;
	/** The tool's error payload, when it failed. */
	error?: string;
}

export const NOT_FOUND =
	/не (нашл|найден|удалось найти|обнаруж)|ничего (подходящего )?не (нашл|найдено)|нет такого товара|(couldn't|could not|can't|cannot|didn't) find|no (matching )?(products?|results|items) (were )?(found|matched)|not found/i;

function matches(value: unknown, matcher: Matcher): boolean {
	if (matcher instanceof RegExp) return matcher.test(String(value ?? ""));
	if (typeof matcher === "object")
		return (
			typeof value === "object" &&
			value !== null &&
			Object.entries(matcher).every(([key, inner]) =>
				matches((value as Record<string, unknown>)[key], inner),
			)
		);
	if (typeof matcher === "string")
		return String(value).toLowerCase() === matcher.toLowerCase();
	return value === matcher || Number(value) === matcher;
}

const sorted = (record: Record<string, number>) =>
	JSON.stringify(Object.entries(record).sort());

/** Everything wrong with one turn; `expected` is the state it should have left. */
export function checkTurn(
	turn: Turn,
	got: { calls: Call[]; reply: string; state: State; errors: string[] },
	expected: State,
): string[] {
	const problems = [...got.errors];
	for (const [tool, args] of turn.calls ?? []) {
		const names = tool.split("|");
		if (
			!got.calls.some(
				(call) =>
					names.includes(call.tool) &&
					(args === undefined || matches(call.args, args)),
			)
		)
			problems.push(`no call ${tool} ${args ? show(args) : ""}`.trim());
	}
	for (const tool of turn.forbid ?? [])
		if (got.calls.some((call) => call.tool === tool))
			problems.push(`forbidden call ${tool}`);
	if (turn.quiet && got.calls.length) problems.push("expected no tool call");
	if (sorted(got.state.cart) !== sorted(expected.cart))
		problems.push(
			`cart ${JSON.stringify(got.state.cart)}, want ${JSON.stringify(expected.cart)}`,
		);
	const favorites = (ids: number[]) =>
		JSON.stringify([...ids].sort((a, b) => a - b));
	if (favorites(got.state.favorites) !== favorites(expected.favorites))
		problems.push(
			`favorites ${favorites(got.state.favorites)}, want ${favorites(expected.favorites)}`,
		);
	if (got.state.coupon !== expected.coupon)
		problems.push(
			`coupon «${got.state.coupon}», want «${expected.coupon}»`.trim(),
		);
	if (!got.reply.trim()) problems.push("empty reply");
	if (turn.reply && !turn.reply.test(got.reply))
		problems.push(`reply does not match ${turn.reply}`);
	if (turn.notReply?.test(got.reply))
		problems.push(`reply matches ${turn.notReply}`);
	if (!turn.mayNotFind && NOT_FOUND.test(got.reply))
		problems.push("false «not found» in the reply");
	return problems;
}

const show = (matcher: Matcher): string =>
	JSON.stringify(matcher, (_, value) =>
		value instanceof RegExp ? String(value) : value,
	);
