import { APICallError } from "ai";
import type { Agent, AgentStreamEvent, IncomingMessage } from "#core/types";

/**
 * Ordered models of one agent: every call starts at the first, so a free model
 * that came back is used again as soon as its cooldown ends (no sticky switch).
 * A member that failed sits out `cooldownMs` (or the provider's Retry-After);
 * then ONE call probes it, and its success clears the mark.
 */
export interface Breaker {
	/** True when the member may be called now; after a cooldown it claims the single probe. */
	ready(key: string): boolean;
	fail(key: string, error: unknown): void;
	ok(key: string): void;
}

export function createBreaker(options: {
	cooldownMs: number;
	now?: () => number;
}): Breaker {
	const now = options.now ?? Date.now;
	const until = new Map<string, number>();
	return {
		ready(key) {
			const t = until.get(key);
			if (t === undefined) return true;
			if (now() < t) return false;
			until.set(key, now() + options.cooldownMs); // the probe; others wait
			return true;
		},
		fail(key, error) {
			const header = APICallError.isInstance(error)
				? error.responseHeaders?.["retry-after"]
				: undefined;
			const seconds = Number(header);
			const wait =
				Number.isFinite(seconds) && seconds > 0
					? seconds * 1000
					: options.cooldownMs;
			until.set(key, now() + wait);
		},
		ok: (key) => void until.delete(key),
	};
}

/** A 400/422 is the request's own fault: the next model would refuse it too, and a paid one would charge for it. */
const fallsBack = (error: unknown) =>
	!(
		APICallError.isInstance(error) &&
		(error.statusCode === 400 || error.statusCode === 422)
	);

export interface Member<A> {
	key: string;
	agent: A;
}

/** Members to try, in order: those not cooling down, and always the last one. */
function candidates<A>(members: Member<A>[], breaker: Breaker) {
	return members.filter(
		(m, i) => i === members.length - 1 || breaker.ready(m.key),
	);
}

/** For a call that answers with one promise (function-call agent). */
export function withFallbackCall<Args extends unknown[], T>(
	members: Member<(...args: Args) => Promise<T>>[],
	breaker: Breaker,
): (...args: Args) => Promise<T> {
	return async (...args) => {
		const tried = candidates(members, breaker);
		for (const [i, { key, agent }] of tried.entries()) {
			try {
				const result = await agent(...args);
				breaker.ok(key);
				return result;
			} catch (error) {
				if (!fallsBack(error)) throw error;
				breaker.fail(key, error);
				if (i === tried.length - 1) throw error;
			}
		}
		throw new Error("no model");
	};
}

/**
 * For a streamed reply. Only a failure before the first event moves on:
 * after it the visitor has seen text, and a second model would write it again.
 */
export function withFallback(
	members: Member<Agent>[],
	breaker: Breaker,
): Agent {
	return {
		handleMessageStream(message: IncomingMessage) {
			return (async function* (): AsyncGenerator<AgentStreamEvent> {
				const tried = candidates(members, breaker);
				for (const [i, { key, agent }] of tried.entries()) {
					let started = false;
					try {
						for await (const event of agent.handleMessageStream(message)) {
							started = true;
							yield event;
						}
						breaker.ok(key);
						return;
					} catch (error) {
						if (!fallsBack(error)) throw error;
						breaker.fail(key, error);
						if (started || i === tried.length - 1) throw error;
					}
				}
			})();
		},
		resetThread: async (threadId) => {
			await Promise.all(members.map((m) => m.agent.resetThread(threadId)));
		},
	};
}
