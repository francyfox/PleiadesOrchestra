import {
	collectTokens,
	createDecisionAgent,
	createDeltaDecisionAgent,
	type DecisionAgent,
} from "@repo/core";
import { and, eq } from "drizzle-orm";
import { publicEndpoint } from "../agents/agents.service.ts";
import { agentSettings } from "../database/database.schema.ts";
import type { Db } from "../database/database.ts";
import type { ModelType } from "../providers/providers.service.ts";
import {
	maskKey,
	type Provider,
	type ProviderModel,
	type ProvidersConfig,
	ProvidersConfigError,
	removeModel,
	removeProvider,
	upsertModel,
	upsertProvider,
} from "../providers/providers.service.ts";
import {
	AGENT_IDS,
	type AgentId,
	type EffectiveSettings,
	type EnvServer,
	modelTypeOf,
} from "./agent-settings.types.ts";

type Row = typeof agentSettings.$inferSelect;

/** Bad input for a settings write (unknown model, wrong provider type): the route answers 400. */
export class AgentSettingsError extends Error {}

/**
 * The picked model of `providers.toml` with its parameters. With no pick (or
 * one gone from the file) the file's entry for the env server (same base URL
 * and model, as seeded on first start), else the bare env server. The env key
 * never leaves for another host: a provider brings its own key or none.
 */
/** What the chat test sends. */
const PROMPT = "Reply with one word: OK";

export function buildEffective(
	modelType: ModelType,
	env: EnvServer,
	row: Row | undefined,
	providers: Provider[],
	resolveKey: (raw: string) => string,
): EffectiveSettings {
	const find = (providerOk: (p: Provider) => boolean, modelId: string) => {
		const provider = providers.find(
			(p) => providerOk(p) && p.models.some((m) => m.id === modelId),
		);
		return (
			provider && {
				provider,
				model: provider.models.find((m) => m.id === modelId),
			}
		);
	};
	const hit =
		find((p) => p.id === row?.provider, row?.model ?? "") ??
		find((p) => p.baseUrl === env.baseUrl, env.model);
	if (!hit?.model) return { ...env, extraBody: {} };
	const { provider, model } = hit;
	return {
		provider: provider.id,
		// A decision model is asked at the provider's decisions endpoint.
		baseUrl:
			modelType === "decision"
				? (provider.decisionsUrl ?? provider.baseUrl)
				: provider.baseUrl,
		apiKey: resolveKey(provider.apiKey),
		model: model.id,
		temperature: model.temperature,
		reasoningEffort: model.reasoningEffort,
		extraBody: model.extraBody,
	};
}

/** A model's identity for the fallback cooldown: the same model on another server is another member. */
export const memberKey = (s: EffectiveSettings) => `${s.baseUrl}|${s.model}`;

/** How long a failed model sits out before one call probes it again. */
export const FALLBACK_COOLDOWN_MS = 60_000;

/** Request-body fields beyond model/messages, in the AI SDK's `providerOptions` form (camelCase becomes snake_case on the wire). */
export function providerOptionsOf(settings: EffectiveSettings) {
	const options = {
		...(settings.reasoningEffort
			? { reasoningEffort: settings.reasoningEffort }
			: {}),
		...settings.extraBody,
	};
	// biome-ignore lint/suspicious/noExplicitAny: JSONValue is what the SDK takes; extraBody is validated as JSON by the route
	return Object.keys(options).length ? (options as any) : undefined;
}

/** Who answers the typed decisions: the gamma slot's model, or delta while gamma has none. */
export function decisionTarget(effective: (id: AgentId) => EffectiveSettings) {
	const gamma = effective("gamma-decision");
	return gamma.baseUrl
		? { delta: false, settings: gamma }
		: { delta: true, settings: effective("delta-function-call") };
}

export function buildDecisionAgent(
	{ delta, settings: s }: ReturnType<typeof decisionTarget>,
	fetchImpl?: typeof fetch,
): DecisionAgent {
	const server = {
		baseURL: s.baseUrl,
		apiKey: s.apiKey,
		provider: s.provider,
		fetchImpl,
	};
	return delta
		? createDeltaDecisionAgent({
				...server,
				model: s.model,
				temperature: s.temperature,
				providerOptions: providerOptionsOf(s),
			})
		: createDecisionAgent({ ...server, modelId: s.model });
}

export interface AgentSettingsDeps {
	db: Db;
	/** What each agent calls before a model is picked (LLM_*, FUNCTION_CALL_*, DECISION_*). */
	env: Record<AgentId, EnvServer>;
	/** `configs/providers.toml`: the providers and models to pick from. */
	providers: ProvidersConfig;
	now?: () => number;
	fetch?: typeof fetch;
}

/**
 * Which model each agent uses (DB) over the providers file. There is one
 * process: `effective()` answers from a cache that `refresh()` rebuilds, and a
 * save calls the listeners so the agents are rebuilt without a restart.
 */
export function createAgentSettings(deps: AgentSettingsDeps) {
	const { db, env, providers } = deps;
	const now = deps.now ?? Date.now;
	const cache = new Map<AgentId, EffectiveSettings>();
	const listeners: Array<() => void> = [];

	const row = (id: AgentId) =>
		db.select().from(agentSettings).where(eq(agentSettings.agentId, id)).get();

	// alpha-understand runs on beta's model until it is given its own.
	const rowOf = (id: AgentId) =>
		row(id) ?? (id === "alpha-understand" ? row("beta-text") : undefined);

	function refresh() {
		for (const id of AGENT_IDS)
			cache.set(
				id,
				buildEffective(
					modelTypeOf(id),
					env[id],
					rowOf(id),
					providers.providers(),
					providers.resolveKey,
				),
			);
	}

	/** A model of the file the agent may use; the route answers 400 otherwise. */
	function modelOf(id: AgentId, ref: { provider: string; model: string }) {
		const model = providers
			.providers()
			.find((p) => p.id === ref.provider)
			?.models.find((m) => m.id === ref.model);
		if (!model)
			throw new AgentSettingsError(
				`no model "${ref.model}" at provider "${ref.provider}"`,
			);
		const type = modelTypeOf(id);
		if (!model.types.includes(type))
			throw new AgentSettingsError(`${id} takes ${type} models only`);
	}

	function changed() {
		refresh();
		for (const listener of listeners) listener();
	}

	async function editProviders(edit: (current: Provider[]) => Provider[]) {
		await providers.update(edit);
		changed();
	}

	refresh();

	return {
		/** Settings the agent is built from. */
		effective(id: AgentId): EffectiveSettings {
			const settings = cache.get(id);
			if (!settings) throw new Error("agent settings not loaded");
			return settings;
		},
		/** Builds a thing from the settings now and again after every save; a run in progress keeps the one it got. */
		track<T>(build: () => T): () => T {
			let current = build();
			listeners.push(() => {
				current = build();
			});
			return () => current;
		},
		/** The pick and what is in effect. No keys. */
		view(id: AgentId) {
			const saved = row(id);
			const s = this.effective(id);
			return {
				id,
				provider: s.provider ?? null,
				model: s.model,
				baseUrl: s.baseUrl ? publicEndpoint(s.baseUrl) : null,
				fallbacks: saved?.fallbacks ?? [],
				updatedBy: saved?.updatedBy ?? null,
				updatedAt: saved?.updatedAt ?? null,
			};
		},
		/**
		 * The pick, then its fallbacks that are still in the file: the order an
		 * agent asks them in, always from the first (see `withFallback`).
		 */
		chain(id: AgentId): EffectiveSettings[] {
			const saved = rowOf(id);
			const rest = (saved?.fallbacks ?? []).filter((f) =>
				providers
					.providers()
					.some(
						(p) =>
							p.id === f.provider && p.models.some((m) => m.id === f.model),
					),
			);
			return [
				this.effective(id),
				...rest.map((f) =>
					buildEffective(
						modelTypeOf(id),
						env[id],
						{ ...saved, ...f } as Row,
						providers.providers(),
						providers.resolveKey,
					),
				),
			];
		},
		/** Picks a model of the providers file for the agent, with fallbacks when given. */
		pick(
			id: AgentId,
			pick: {
				provider: string;
				model: string;
				fallbacks?: { provider: string; model: string }[];
			},
			adminId: string,
		) {
			modelOf(id, pick);
			const seen = new Set([`${pick.provider}\t${pick.model}`]);
			for (const f of pick.fallbacks ?? []) {
				modelOf(id, f);
				if (seen.has(`${f.provider}\t${f.model}`))
					throw new AgentSettingsError(
						`"${f.model}" is listed twice (the pick counts too)`,
					);
				seen.add(`${f.provider}\t${f.model}`);
			}
			const values = {
				provider: pick.provider,
				model: pick.model,
				...(pick.fallbacks ? { fallbacks: pick.fallbacks } : {}),
				updatedBy: adminId,
				updatedAt: now(),
			};
			db.insert(agentSettings)
				.values({ agentId: id, ...values })
				.onConflictDoUpdate({ target: agentSettings.agentId, set: values })
				.run();
			changed();
		},
		/** The providers for the Models tab: keys masked. */
		providersView() {
			return providers.providers().map((p) => ({
				...p,
				apiKey: maskKey(p.apiKey),
			}));
		},
		providersText: () => providers.text(),
		checkProvidersText: (toml: string) => providers.check(toml),
		/** Replaces the file from edited text (validated; masked keys stay as saved). */
		async saveProvidersText(toml: string) {
			await providers.save(toml);
			changed();
		},
		upsertProvider: (input: Parameters<typeof upsertProvider>[1]) =>
			editProviders((current) => upsertProvider(current, input)),
		deleteProvider: (id: string) =>
			editProviders((current) => {
				if (!current.some((p) => p.id === id))
					throw new ProvidersConfigError(`no provider "${id}"`);
				return removeProvider(current, id);
			}),
		/**
		 * Adds or changes a model. With `from` (the model it was) under another id
		 * or provider, that one is removed and the agents that picked it pick
		 * this one: otherwise they would fall back to their env server.
		 */
		async upsertModel(
			providerId: string,
			model: ProviderModel,
			from?: { provider: string; id: string },
		) {
			const moved =
				from && (from.provider !== providerId || from.id !== model.id)
					? from
					: undefined;
			await providers.update((current) => {
				const next = upsertModel(current, providerId, model);
				return moved ? removeModel(next, moved.provider, moved.id) : next;
			});
			if (moved)
				db.update(agentSettings)
					.set({ provider: providerId, model: model.id })
					.where(
						and(
							eq(agentSettings.provider, moved.provider),
							eq(agentSettings.model, moved.id),
						),
					)
					.run();
			changed();
		},
		deleteModel: (providerId: string, modelId: string) =>
			editProviders((current) => removeModel(current, providerId, modelId)),
		/** One plain chat call with the settings in effect (not schema-constrained, even for delta), or one tiny decision for gamma: the answer and the latency. */
		async test(id: AgentId) {
			const s = this.effective(id);
			const fetchFn = deps.fetch ?? fetch;
			const startedAt = Date.now();
			try {
				if (id === "gamma-decision") {
					const fact = "Water is wet.";
					const question = "Is the fact true?";
					const target = decisionTarget((agent) => this.effective(agent));
					const { value, tokens } = await collectTokens(() =>
						buildDecisionAgent(target, ((url, init) =>
							fetchFn(url, {
								...init,
								signal: AbortSignal.timeout(30_000),
							})) as typeof fetch).decide(
							{ fact },
							{ ok: { type: "boolean", instructions: question } },
						),
					);
					const { probability } = value.ok as { probability: number };
					return {
						ok: true,
						input: `Fact: "${fact}" · Question: "${question}"`,
						answer: probability >= 0.5 ? "true" : "false",
						probability,
						...tokens,
						latencyMs: Date.now() - startedAt,
					};
				}
				const response = await fetchFn(
					`${s.baseUrl.replace(/\/+$/, "")}/chat/completions`,
					{
						method: "POST",
						headers: {
							"content-type": "application/json",
							...(s.apiKey ? { authorization: `Bearer ${s.apiKey}` } : {}),
						},
						body: JSON.stringify({
							model: s.model,
							messages: [{ role: "user", content: PROMPT }],
							max_tokens: 16,
							...(s.temperature === undefined
								? {}
								: { temperature: s.temperature }),
							...(s.reasoningEffort
								? { reasoning_effort: s.reasoningEffort }
								: {}),
							...s.extraBody,
						}),
						signal: AbortSignal.timeout(30_000),
					},
				);
				const latencyMs = Date.now() - startedAt;
				if (!response.ok)
					return { ok: false, error: `HTTP ${response.status}`, latencyMs };
				const body = (await response.json()) as {
					choices?: { message?: { content?: string } }[];
					usage?: { prompt_tokens?: number; completion_tokens?: number };
				};
				return {
					ok: true,
					input: PROMPT,
					answer: body.choices?.[0]?.message?.content ?? "",
					...(body.usage?.prompt_tokens === undefined
						? {}
						: { inputTokens: body.usage.prompt_tokens }),
					...(body.usage?.completion_tokens === undefined
						? {}
						: { outputTokens: body.usage.completion_tokens }),
					latencyMs,
				};
			} catch (error) {
				return {
					ok: false,
					error: error instanceof Error ? error.message : String(error),
					latencyMs: Date.now() - startedAt,
				};
			}
		},
	};
}

export type AgentSettings = ReturnType<typeof createAgentSettings>;
