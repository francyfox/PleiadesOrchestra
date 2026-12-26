import type { ModelMessage } from "ai";

export interface IncomingMessage {
	/** Opaque per-conversation id, scoped by the adapter (e.g. Telegram chat id). */
	threadId: string;
	userId: string;
	/** GOAP run this call belongs to, if any — threaded into `HistoryStore`/`UsageRecorder` records. */
	planRunId?: string;
	/** GOAP action name that issued this call, if any. */
	actionName?: string;
	/**
	 * Already-normalized text, pre-split by the transport layer into chunks
	 * that fit the model's context budget. A short message is a single-element
	 * array — chunking is what lets a message larger than the context window
	 * get processed instead of overflowing or erroring out.
	 */
	chunks: string[];
	/**
	 * What to keep in the conversation history as the user's turn, when it
	 * isn't the chunks — the user's own words with their line breaks, while the
	 * model was given a normalized or rewritten prompt. Defaults to the chunks.
	 * `""` = the user's turn was stored already (when the run began): only the reply is stored.
	 */
	historyText?: string;
	/** Replaces the agent's own system prompt for this message (a channel's persona, built by the caller). */
	systemPrompt?: string;
	/** Replaces the labels in the reply with real values, before it is streamed or stored. */
	fill?: (text: string) => string;
}

/**
 * Emitted while a chunked message is being processed. `progress` fires once
 * per chunk (including lightweight "ingest" passes for all but the last
 * chunk) so a transport can show real progress instead of a bare spinner.
 * `delta` only fires for the final chunk, once actual answer generation
 * starts streaming.
 */
export type AgentStreamEvent =
	| {
			type: "progress";
			chunkIndex: number;
			totalChunks: number;
			elapsedMs: number;
			contextChars: number;
	  }
	| { type: "delta"; text: string }
	| {
			type: "done";
			/** Time spent on the final generation call only — excludes any earlier ingest-chunk passes. */
			elapsedMs: number;
			inputTokens?: number;
			cacheReadTokens?: number;
			outputTokens?: number;
			/** Sum over every model call made for this message (ingest passes + final generation). `undefined` if any call didn't report usage. */
			totalInputTokens?: number;
			totalOutputTokens?: number;
	  };

/** Port implemented by the core, called by every transport adapter. */
export interface Agent {
	handleMessageStream(
		message: IncomingMessage,
	): AsyncIterable<AgentStreamEvent>;
	resetThread(threadId: string): Promise<void>;
}

/** Who a model call / history write belongs to. Threaded from `IncomingMessage`. */
export interface CallContext {
	threadId: string;
	userId: string;
	planRunId?: string;
	actionName?: string;
}

/**
 * Port for conversation history. `packages/core` ships an in-memory
 * implementation; persistent ones (SQLite) live in the app that owns the DB.
 */
export interface HistoryStore {
	/** Most recent messages of the thread, oldest first, at most `limit`. */
	get(threadId: string, limit: number): Promise<ModelMessage[]>;
	append(ctx: CallContext, messages: ModelMessage[]): Promise<void>;
	reset(threadId: string): Promise<void>;
}

/**
 * What a recorded call was for. `translate` is only in old rows (the retired
 * Opus-MT translator): kept readable, never written. `classify` is
 * the message's intent being decided: by the decision model, the site's memory or the words
 * (`provider` says which).
 */
export type LlmCallKind =
	| "ingest"
	| "generate"
	| "decision"
	| "translate"
	| "classify";

/** One answered choice question of a decision call: every option with its probability. */
export interface DecisionChoice {
	question: string;
	chosen: string | null;
	options: Record<string, number>;
	/** What was asked: the state the model read, the question's instructions and each option's text. */
	state?: unknown;
	instructions?: string;
	criteria?: Record<string, string>;
	/** Which round of a question asked in several ("group 1 of 2", "final"); absent for a single ask. */
	round?: string;
}

/** One model call. Token fields are `undefined` when the provider didn't report usage — never coerce to 0. */
export interface LlmCallRecord extends CallContext {
	kind: LlmCallKind;
	provider: string;
	model: string;
	inputTokens?: number;
	/** Part of `inputTokens` the provider served from its prompt cache (billed at the cache price). */
	cacheReadTokens?: number;
	outputTokens?: number;
	latencyMs: number;
	ok: boolean;
	error?: string;
	/** A decision's probability for its answer (classify: the intent's calibrated confidence). */
	confidence?: number;
	/** Every choice question the call answered, with all its probabilities; absent for non-decision calls. */
	choices?: DecisionChoice[];
	/** The messages sent, as JSON `[{role, content}]`; absent for decision-model calls. Visitor text: kept with the row, never in telemetry. */
	prompt?: string;
	/** The raw text the model returned (before any repair); absent when it failed or for decision-model calls. */
	response?: string;
	/** HTTP attempts the call took (the SDK retries 429/5xx) and the status of each failed one (0 = no response). */
	attempts?: number;
	failedStatuses?: number[];
	/** Epoch ms when the call finished. */
	at: number;
}

/** Port called once per model call (including ingest passes). Sync on purpose: adapters buffer and flush themselves. */
export interface UsageRecorder {
	record(call: LlmCallRecord): void;
}
