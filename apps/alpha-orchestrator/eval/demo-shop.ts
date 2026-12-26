/**
 * Live multi-turn eval on the diving demo shop: boots this orchestrator with a
 * temporary database and OpenRouter models (as production), plays the widget
 * (registers the shop's tools, sends messages, runs the tool calls) and checks
 * every turn. Costs money and takes minutes; not part of `test`.
 *   bun run eval:demo-shop
 * Env: OPENROUTER_API_KEY (root `.env`), EVAL_RUNS (default 3), EVAL_CONCURRENCY
 * (conversations at once, default 4), EVAL_CASES (substring of case names),
 * EVAL_PORT (3988), EVAL_TEXT_MODEL, EVAL_DECISION_MODEL.
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ShopState } from "./demo-shop/shop.ts";
import { toolList } from "./demo-shop/tools.ts";
import { CASES } from "./demo-shop-cases.ts";
import {
	type Call,
	type Case,
	checkTurn,
	type State,
	type Turn,
} from "./demo-shop-check.ts";

const env = process.env;
const key = env.OPENROUTER_API_KEY;
if (!key) throw new Error("OPENROUTER_API_KEY is not set");
const port = Number(env.EVAL_PORT ?? 3988);
const textModel = env.EVAL_TEXT_MODEL ?? "deepseek/deepseek-v4-flash";
const decisionModel = env.EVAL_DECISION_MODEL ?? "perplexity/pplx-decider-v1.2";
const RUNS = Math.max(1, Number(env.EVAL_RUNS ?? 3));
const BASE = `http://localhost:${port}`;
const ORIGIN = "http://demo.local";
const CHAT = "https://openrouter.ai/api/v1";
const DECISIONS = "https://openrouter.ai/api/alpha/decisions";

const dir = await mkdtemp(join(tmpdir(), "eval-demo-shop-"));
await Bun.write(
	join(dir, "providers.toml"),
	`[providers.local-text]
name = "local-text"
base_url = "${CHAT}"
api_key = "$LLM_API_KEY"

[[providers.local-text.models]]
id = "${textModel}"
temperature = 0.3
reasoning_effort = "none"

[providers.local-decision]
name = "local-decision"
base_url = "${DECISIONS}"
api_key = "$DECISION_API_KEY"

[[providers.local-decision.models]]
id = "${decisionModel}"
types = ["decision"]
`,
);

const log = join(dir, "server.log");
// A clean environment and no `.env` file: the developer's own settings must not leak in.
const server = Bun.spawn(
	[process.execPath, "--env-file=/dev/null", "src/index.ts"],
	{
		cwd: join(import.meta.dir, ".."),
		stdout: Bun.file(log),
		stderr: Bun.file(join(dir, "server.err")),
		env: {
			PATH: env.PATH,
			HOME: env.HOME,
			PORT: String(port),
			DATABASE_PATH: join(dir, "db.sqlite"),
			PROVIDERS_CONFIG_PATH: join(dir, "providers.toml"),
			ADMIN_API_KEY: "eval-admin",
			HARNESS_API_KEY: "eval-harness",
			IP_HASH_SALT: "eval",
			LLM_BASE_URL: CHAT,
			LLM_API_KEY: key,
			LLM_MODEL: textModel,
			FUNCTION_CALL_BASE_URL: CHAT,
			FUNCTION_CALL_API_KEY: key,
			FUNCTION_CALL_MODEL: textModel,
			FUNCTION_CALL_REASONING_EFFORT: "none",
			DECISION_BASE_URL: DECISIONS,
			DECISION_API_KEY: key,
			DECISION_MODEL: decisionModel,
			WIDGET_MESSAGES_PER_MINUTE: "100000",
			WIDGET_IP_MESSAGES_PER_MINUTE: "100000",
			WIDGET_TOOL_RESULTS_PER_MINUTE: "100000",
			WIDGET_VISITORS_PER_HOUR_PER_IP: "100000",
		},
	},
);
process.on("exit", () => server.kill());
for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.on(signal, () => process.exit(1));

async function send(
	path: string,
	body: unknown,
	headers: Record<string, string>,
) {
	const response = await fetch(`${BASE}${path}`, {
		method: "POST",
		headers: { "content-type": "application/json", ...headers },
		body: body ? JSON.stringify(body) : undefined,
		signal: AbortSignal.timeout(120_000),
	});
	if (!response.ok)
		throw new Error(`${path} ${response.status} ${await response.text()}`);
	return response;
}

async function waitForServer() {
	for (let i = 0; i < 150; i++) {
		// Someone else's server on the port would answer: ours must be the one alive.
		if (server.exitCode !== null) break;
		const up = await fetch(`${BASE}/v1/public/pricing`).catch(() => undefined);
		if (up?.ok) return;
		await Bun.sleep(200);
	}
	throw new Error(`orchestrator did not start, see ${dir}/server.err`);
}

await waitForServer();
const channel = (
	(await (
		await send(
			"/v1/admin/channels/",
			{
				slug: "demo-shop",
				name: "demo-shop",
				kind: "web",
				accessMode: "open",
				allowedOrigins: [ORIGIN],
				intentSets: ["shop"],
			},
			{ authorization: "Bearer eval-admin", "x-admin-id": "eval" },
		)
	).json()) as { channel: { publishableKey: string } }
).channel;

async function converse(
	{ turns, lang = undefined }: Case,
	report: (turn: Turn, problems: string[], detail: string) => void,
) {
	const shop = new ShopState();
	const tools = toolList(shop);
	const origin = { origin: ORIGIN };
	const widget = (path: string, body: unknown, headers = {}) =>
		send(`/v1/widget${path}`, body, { ...origin, ...headers });
	const { visitorToken } = (await (
		await widget("/visitors", undefined, {
			"x-publishable-key": channel.publishableKey,
		})
	).json()) as { visitorToken: string };
	const auth = { "x-visitor-token": visitorToken };
	const { threadId } = (await (
		await widget("/threads", undefined, auth)
	).json()) as { threadId: string };
	await widget(
		"/tools",
		{
			threadId,
			webmcpTools: tools.map(({ name, description, inputSchema }) => ({
				name,
				description,
				inputSchema,
			})),
		},
		auth,
	);
	const common = { threadId, page: "/", lang: lang ?? "ru" };
	const expected: State = { cart: {}, favorites: [], coupon: "" };
	let lastReply = "";

	for (const turn of turns) {
		const calls: Call[] = [];
		const errors: string[] = [];
		let reply = "";
		try {
			let response = await widget(
				"/messages",
				{
					...common,
					text: turn.say,
					...(turn.pick && lastReply
						? { replyTo: lastReply.slice(0, 2000) }
						: {}),
				},
				auth,
			);
			for (let step = 0; ; step++) {
				const events = (await response.text())
					.split("\n")
					.filter(Boolean)
					.map((line) => JSON.parse(line));
				for (const event of events) {
					if (event.type === "delta") reply += event.text;
					if (event.type === "error") errors.push(`error ${event.code}`);
				}
				const call = events.find((event) => event.type === "tool_call");
				if (!call) break;
				if (step === 15) {
					errors.push("more than 15 tool calls");
					break;
				}
				const tool = tools.find((candidate) => candidate.name === call.tool);
				if (!tool) throw new Error(`unknown tool ${call.tool}`);
				const result = await tool.execute(call.arguments);
				const isError = "isError" in result;
				calls.push({
					tool: call.tool,
					args: call.arguments,
					...(isError ? { error: result.content[0]?.text } : {}),
				});
				response = await widget(
					"/tool-results",
					{
						...common,
						callId: call.callId,
						tool: call.tool,
						result,
						...(isError ? { isError: true } : {}),
					},
					auth,
				);
			}
		} catch (error) {
			errors.push(String(error).slice(0, 300));
		}
		lastReply = reply;
		expected.cart = turn.cart ?? expected.cart;
		expected.favorites = turn.favorites ?? expected.favorites;
		expected.coupon = turn.coupon ?? expected.coupon;
		// Clearing the cart drops the coupon in this shop.
		if (turn.cart && !Object.keys(turn.cart).length && !shop.coupon)
			expected.coupon = "";
		const state: State = {
			cart: Object.fromEntries(shop.cart.map((l) => [l.key, l.quantity])),
			favorites: shop.favorites,
			coupon: shop.coupon,
		};
		const problems = checkTurn(turn, { calls, reply, state, errors }, expected);
		const made = calls
			.map(
				(c) =>
					`${c.tool} ${JSON.stringify(c.args)}${c.error ? ` !! ${c.error}` : ""}`,
			)
			.join("; ");
		report(
			turn,
			problems,
			`calls: ${made || "-"}\n        reply: ${reply.replace(/\s+/g, " ").slice(0, 300)}`,
		);
	}
}

const chosen = CASES.filter((c) => c.name.includes(env.EVAL_CASES ?? ""));
const jobs = chosen.flatMap((c) =>
	Array.from({ length: RUNS }, () => ({ case: c, failures: [] as string[] })),
);
let turnsOk = 0;
let turnsRun = 0;
let next = 0;
await Promise.all(
	Array.from(
		{ length: Math.max(1, Number(env.EVAL_CONCURRENCY ?? 4)) },
		async () => {
			for (let job = jobs[next++]; job; job = jobs[next++]) {
				const { failures } = job;
				try {
					await converse(job.case, (turn, problems, detail) => {
						turnsRun++;
						if (!problems.length) turnsOk++;
						else
							failures.push(
								`    «${turn.say}»: ${problems.join("; ")}\n        ${detail}`,
							);
					});
				} catch (error) {
					failures.push(`    ${String(error).slice(0, 300)}`);
				}
			}
		},
	),
);

let passed = 0;
for (const c of chosen) {
	const runs = jobs.filter((job) => job.case === c);
	const ok = runs.filter((job) => !job.failures.length).length;
	if (ok === RUNS) passed++;
	const mark = ok === RUNS ? "PASS" : ok ? "FLAKY" : "FAIL";
	console.log(`${mark.padEnd(5)} ${ok}/${RUNS}  ${c.name}`);
	for (const job of runs)
		for (const failure of job.failures) console.log(failure);
}
console.log(
	`cases ${passed}/${chosen.length} passed in every run, turns ${turnsOk}/${turnsRun} (${RUNS} runs)`,
);
console.log(`database and server log: ${dir}`);
server.kill();
process.exit(passed === chosen.length ? 0 : 1);
