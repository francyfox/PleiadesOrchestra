import { expect, test } from "bun:test";

async function sentToSentry(aiContent: boolean) {
	const child = Bun.spawn(
		["bun", `${import.meta.dir}/reply-conversation.testing.ts`],
		{ env: { ...process.env, AI_CONTENT: String(aiContent) } },
	);
	const out = await new Response(child.stdout).text();
	expect(await child.exited).toBe(0);
	const spans = out.split("\n").flatMap((line) => {
		try {
			return (JSON.parse(line).items ?? []) as {
				attributes: Record<string, { value: unknown }>;
			}[];
		} catch {
			return [];
		}
	});
	const conversations = spans
		.filter((s) => s.attributes["sentry.op"]?.value === "gen_ai.invoke_agent")
		.map((s) => s.attributes["gen_ai.conversation.id"]?.value)
		.sort();
	return { out, conversations };
}

test("model spans carry their own thread as the conversation, without the text", async () => {
	const { out, conversations } = await sentToSentry(false);
	expect(conversations).toEqual(["thread-a", "thread-b"]);
	expect(out).not.toContain("SECRET_");
});

test("SENTRY_AI_CONTENT sends the prompt and the reply", async () => {
	const { out } = await sentToSentry(true);
	expect(out).toContain("SECRET_PROMPT");
	expect(out).toContain("SECRET_REPLY");
});
