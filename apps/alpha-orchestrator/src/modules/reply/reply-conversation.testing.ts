// Run as its own process by reply-conversation.test.ts: Sentry.init is global and can't be undone.
import { createAgent } from "@repo/core";
import { createMonitoring, inConversation } from "@repo/elysia-kit";

let sent = "";
const server = Bun.serve({
	port: 0,
	async fetch(req) {
		if (new URL(req.url).pathname.endsWith("/envelope/")) {
			const body = new Uint8Array(await req.arrayBuffer());
			sent += "\n";
			sent += new TextDecoder().decode(
				req.headers.get("content-encoding") === "gzip"
					? Bun.gunzipSync(body)
					: body,
			);
			return new Response("{}");
		}
		const chunk = {
			id: "x",
			object: "chat.completion.chunk",
			created: 1,
			model: "m",
			choices: [
				{ index: 0, delta: { content: "SECRET_REPLY" }, finish_reason: "stop" },
			],
		};
		return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
			headers: { "content-type": "text/event-stream" },
		});
	},
});

const monitoring = createMonitoring({
	service: "test",
	dsn: `http://k@localhost:${server.port}/1`,
	tracesSampleRate: 1,
	aiContent: process.env.AI_CONTENT === "true",
});
const agent = createAgent({
	baseURL: `http://localhost:${server.port}/v1`,
	apiKey: "k",
	model: "m",
	telemetry: { logLlmState() {}, logMessageEvent() {} },
});
// Like a reply: the model is called from a stream's `start`, after the caller has returned.
const reply = (threadId: string) =>
	inConversation(
		threadId,
		() =>
			new ReadableStream({
				async start(controller) {
					await Bun.sleep(5);
					for await (const _ of agent.handleMessageStream({
						threadId,
						userId: "u",
						chunks: ["SECRET_PROMPT"],
					}));
					controller.close();
				},
			}),
	);
await Promise.all(
	["thread-a", "thread-b"].map((id) => new Response(reply(id)).text()),
);
await monitoring.flush(3000);
server.stop(true);
process.stdout.write(sent);
