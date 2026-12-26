import type { Static, TObject } from "@sinclair/typebox";
import {
	AgentPick,
	BalanceAdjustInput,
	ChangeEmailInput,
	CreateAdminInput,
	CreateBlockedIpInput,
	CreateChannelForm,
	CreateWebhookInput,
	DeleteMeInput,
	EditAdminForm,
	EditWebhookForm,
	FinanceRates,
	ForgotForm,
	IntentVerdictInput,
	LocalPriceInput,
	ManualPlanInput,
	PersonaForm,
	ProviderForm,
	ProviderModel,
	ResetForm,
	TokenLoginForm,
	UpdateChannelForm,
	UpdateMeInput,
	UserLoginForm,
	UserRegisterForm,
} from "admin-api/forms";
import type { BulkAction } from "#lib/api-types.js";
import { api } from "./api/client";
import { type ActionResult, submitted } from "./api/result";
import { parseForm } from "./forms/field-errors";
import type { FieldOverrides } from "./forms/schema-to-zod";
import { queryClient } from "./query/client";
import { queries } from "./query/queries";

/**
 * What the panel's forms do: read the fields, call admin-api, hand back an
 * `ActionResult` for `useActionEnhance` to toast. (These were SvelteKit form
 * actions in `+page.server.ts` before the backend moved to admin-api.)
 * Validation and its error codes live server-side; nothing here is authoritative.
 */

const text = (form: FormData, name: string) =>
	String(form.get(name) ?? "").trim();

const BULK_ACTIONS: readonly BulkAction[] = [
	"whitelist",
	"unwhitelist",
	"block",
	"unblock",
];

/** One origin per line (or comma-separated), blanks dropped. */
export function parseOrigins(value: FormDataEntryValue | null): string[] {
	return String(value ?? "")
		.split(/[\s,]+/)
		.map((origin) => origin.trim())
		.filter(Boolean);
}

/** One entry per line, blanks dropped. */
export function lines(value: FormDataEntryValue | null): string[] {
	return String(value ?? "")
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
}

/** Keys handed out once by create / rotate, for the "copy them now" card. */
function withSecret(result: ActionResult): ActionResult {
	if (!result.ok) return result;
	const { channel, secretKey } = result.data as {
		channel: { name: string; publishableKey: string | null };
		secretKey: string;
	};
	return {
		ok: true,
		data: {
			secret: {
				channel: channel.name,
				secretKey,
				publishableKey: channel.publishableKey,
			},
		},
	};
}

/**
 * Signing in starts a new session: whatever the query cache holds belongs to
 * the previous one (another admin, or the same one before a lapse), so it is
 * emptied on success — from the login page, where nothing reads it.
 */
async function startsSession(result: Promise<ActionResult>) {
	const settled = await result;
	if (settled.ok) queryClient.clear();
	return settled;
}

/** A password is sent as typed: `parseForm` would trim it. */
export const passwordAsTyped: FieldOverrides = {
	password: (form) => String(form.get("password") ?? "") || undefined,
};

/** The box must be ticked: unticked is "required", not an invalid `false`. */
export const registerOverrides: FieldOverrides = {
	...passwordAsTyped,
	acceptPolicy: (form) => form.has("acceptPolicy") || undefined,
};

/** Auth forms are validated by `useAuthForm` first (same cached parse); `invalidForm` only guards a skipped check. */
export const authActions = {
	/** Staff: the access token from the super admin. */
	tokenLogin: (form: FormData) => {
		const parsed = parseForm(TokenLoginForm, form);
		if (!parsed.ok) return invalidForm();
		return startsSession(submitted(api().auth.token.post(parsed.body)));
	},
	userLogin: (form: FormData) => {
		const parsed = parseForm(UserLoginForm, form, passwordAsTyped);
		if (!parsed.ok) return invalidForm();
		return startsSession(submitted(api().user.login.post(parsed.body)));
	},
	userRegister: (form: FormData) => {
		const parsed = parseForm(UserRegisterForm, form, registerOverrides);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.register.post(parsed.body));
	},
	resend: (email: string) => submitted(api().user.resend.post({ email })),
	forgot: (form: FormData) => {
		const parsed = parseForm(ForgotForm, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.forgot.post(parsed.body));
	},
	reset: (form: FormData) => {
		const parsed = parseForm(ResetForm, form, passwordAsTyped);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.reset.post(parsed.body));
	},
	logout: () => submitted(api().auth.logout.post()),
};

/** A blank name is allowed (the server falls back to the email), so it is sent as "" instead of being "required". */
export const adminOverrides = { name: (form: FormData) => text(form, "name") };

export const adminActions = {
	create: (form: FormData) => {
		const parsed = parseForm(CreateAdminInput, form, adminOverrides);
		if (!parsed.ok) return invalidForm();
		return submitted(api().admins.post(parsed.body));
	},
	edit: (form: FormData) => {
		const parsed = parseForm(EditAdminForm, form, adminOverrides);
		if (!parsed.ok) return invalidForm();
		const { id, ...body } = parsed.body;
		return submitted(api().admins({ id }).patch(body));
	},
	rotateToken: (form: FormData) =>
		submitted(
			api()
				.admins({ id: text(form, "id") })
				.token.post(),
		),
	ban: (form: FormData) =>
		submitted(
			api()
				.admins({ id: text(form, "id") })
				.ban.post({ reason: text(form, "reason") || undefined }),
		),
	unban: (form: FormData) =>
		submitted(
			api()
				.admins({ id: text(form, "id") })
				.unban.post(),
		),
	remove: (form: FormData) =>
		submitted(
			api()
				.admins({ id: text(form, "id") })
				.delete(),
		),
};

/** The signed-in customer's own account (`/api/user/me*`). */
export const meActions = {
	rename: (form: FormData) => {
		const parsed = parseForm(UpdateMeInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.me.patch(parsed.body));
	},
	changeEmail: (form: FormData) => {
		const parsed = parseForm(ChangeEmailInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.me.email.post(parsed.body));
	},
	/** The server re-checks `confirmEmail`; the sessions die with the account, so there is no sign-out call. */
	remove: (form: FormData) => {
		const parsed = parseForm(DeleteMeInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().user.me.delete(parsed.body));
	},
};

/** Staff: the rates behind the finance numbers. */
export const financeActions = {
	save: (form: FormData) => {
		const parsed = parseForm(FinanceRates, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().finance.rates.put(parsed.body));
	},
	/** Staff: pull every subscription and order from Polar into the orchestrator. */
	syncPolar: () => submitted(api().subscriptions.sync.post()),
};

/** Staff: a 30-day key for the panel's MCP server (`{ key, expiresAt }`, shown once). */
export const mcpActions = {
	issueKey: () => submitted(api()["mcp-server"].key.post()),
};

/** Staff: the prompt-injection filter's switch and rules. */
export const guardrailActions = {
	save: (form: FormData) =>
		submitted(
			api().guardrails.put({
				enabled: form.get("enabled") === "true",
				rules: String(form.get("rules") ?? ""),
			}),
		),
};

/** Polar checkout and customer portal; both answer `{ url }` to go to. */
export const billingActions = {
	subscribe: () => submitted(api().billing.checkout.post({ kind: "plan" })),
	portal: () => submitted(api().billing.portal.post()),
	cancel: () => submitted(api().billing.cancel.post()),
};

/** Staff managing customer accounts (`/api/accounts`). */
export const accountActions = {
	ban: (form: FormData) =>
		submitted(
			api()
				.accounts({ id: text(form, "id") })
				.ban.post(),
		),
	unban: (form: FormData) =>
		submitted(
			api()
				.accounts({ id: text(form, "id") })
				.unban.post(),
		),
	remove: (form: FormData) =>
		submitted(
			api()
				.accounts({ id: text(form, "id") })
				.delete(),
		),
	adjustBalance: (form: FormData) => {
		const parsed = parseForm(BalanceAdjustInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(
			api()
				.accounts({ id: text(form, "id") })
				.balance.post(parsed.body),
		);
	},
	setPlan: (form: FormData) => {
		const parsed = parseForm(ManualPlanInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(
			api()
				.accounts({ id: text(form, "id") })
				.plan.put(parsed.body),
		);
	},
};

export const visitorActions = {
	/** The bulk bar and the per-row buttons post the same fields: `ids[]`, `action`, `reason`. */
	bulk: (form: FormData) => {
		const action = BULK_ACTIONS.find(
			(candidate) => candidate === form.get("action"),
		);
		const ids = form.getAll("ids").map(String).filter(Boolean);
		if (!action) return Promise.resolve<ActionResult>({ ok: false, data: {} });
		return submitted(
			api().visitors.bulk.post({
				ids,
				action,
				reason: text(form, "reason") || undefined,
			}),
		);
	},
	whitelist: (id: string) => submitted(api().visitors({ id }).whitelist.post()),
	unwhitelist: (id: string) =>
		submitted(api().visitors({ id }).unwhitelist.post()),
	block: (id: string, form: FormData) =>
		submitted(
			api()
				.visitors({ id })
				.block.post({ reason: text(form, "reason") || undefined }),
		),
	unblock: (id: string) => submitted(api().visitors({ id }).unblock.post()),
	deleteMessages: (id: string) =>
		submitted(api().visitors({ id }).messages.delete()),
};

/** A person's verdict on a learned example: approve, reject, or a corrected intent (which approves it). */
export const intentActions = {
	judge: (form: FormData) => {
		const parsed = parseForm(IntentVerdictInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(
			api()
				.intents({ id: text(form, "id") })
				.patch(parsed.body),
		);
	},
};

/** UI vs wire: origins are typed as text (one per line or comma-separated), and only a form that has the field sends it. */
export const channelOverrides: FieldOverrides = {
	allowedOrigins: (form) =>
		form.has("allowedOrigins")
			? parseOrigins(form.get("allowedOrigins"))
			: undefined,
	// Unticked boxes send nothing, so a form that shows the field says so: no ticks then means an empty list.
	intentSets: (form) =>
		form.has("intentSetsShown")
			? form.getAll("intentSets").map(String)
			: undefined,
	severalTasks: (form) =>
		form.has("severalTasksShown") ? form.has("severalTasks") : undefined,
	// Staff-only fields, behind their own marker; emptied means "no limit".
	expiresAt: (form) => {
		if (!form.has("limitsShown")) return undefined;
		const day = text(form, "expiresOn");
		// The whole chosen day, in the staff member's time zone.
		return day ? new Date(`${day}T23:59:59`).getTime() : null;
	},
	// One row of the limits editor = one value in each of the four lists.
	spendLimits: (form) => {
		if (!form.has("limitsShown")) return undefined;
		const units = form.getAll("limitUnit");
		const every = form.getAll("limitEvery");
		const per = form.getAll("limitPer");
		return form.getAll("limitUsd").map((usd, i) => ({
			usd: Number(usd),
			everyHours:
				units[i] === "forever"
					? null
					: Number(every[i]) * (units[i] === "days" ? 24 : 1),
			...(per[i] === "visitor" && { perVisitor: true }),
		}));
	},
};

/** UI vs wire: an empty persona field is a real value ("not set"), not a missing one; topics are a text, one per line. */
export const personaOverrides: FieldOverrides = {
	...Object.fromEntries(
		["botName", "tone", "defaultLang", "greeting", "handoffContact"].map(
			(name) => [name, (form: FormData) => text(form, name)],
		),
	),
	instructions: (form) => String(form.get("instructions") ?? ""),
	forbiddenTopics: (form) => lines(form.get("forbiddenTopics")),
};

const run = <T extends TObject>(
	schema: T,
	form: FormData,
	send: (body: Static<T>) => Parameters<typeof submitted>[0],
	overrides = channelOverrides,
) => {
	const parsed = parseForm(schema, form, overrides);
	return parsed.ok ? submitted(send(parsed.body)) : invalidForm();
};

export const channelActions = {
	create: async (form: FormData) =>
		withSecret(
			await run(CreateChannelForm, form, (body) => api().channels.post(body)),
		),
	update: (form: FormData) =>
		run(UpdateChannelForm, form, ({ id, ...body }) =>
			api().channels({ id }).patch(body),
		),
	savePersona: (form: FormData) =>
		run(
			PersonaForm,
			form,
			({ id, ...body }) => api().channels({ id }).persona.put(body),
			personaOverrides,
		),
	toggle: (form: FormData) =>
		submitted(
			api()
				.channels({ id: text(form, "id") })
				.patch({ disabled: form.get("disabled") === "true" }),
		),
	rotate: async (form: FormData) =>
		withSecret(
			await submitted(
				api()
					.channels({ id: text(form, "id") })
					["rotate-keys"].post(),
			),
		),
};

export const blockedIpActions = {
	create: (form: FormData) => {
		const parsed = parseForm(CreateBlockedIpInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api()["blocked-ips"].post(parsed.body));
	},
	remove: (form: FormData) =>
		submitted(
			api()
				["blocked-ips"]({ id: text(form, "id") })
				.delete(),
		),
};

export const webhookActions = {
	create: (form: FormData) => {
		const parsed = parseForm(CreateWebhookInput, form);
		if (!parsed.ok) return invalidForm();
		return submitted(api().webhooks.post(parsed.body));
	},
	edit: (form: FormData) => {
		const parsed = parseForm(EditWebhookForm, form);
		if (!parsed.ok) return invalidForm();
		const { id, ...body } = parsed.body;
		return submitted(api().webhooks({ id }).patch(body));
	},
	setEnabled: (form: FormData) =>
		submitted(
			api()
				.webhooks({ id: text(form, "id") })
				.patch({ enabled: text(form, "enabled") === "true" }),
		),
	rotate: (form: FormData) =>
		submitted(
			api()
				.webhooks({ id: text(form, "id") })
				.secret.post(),
		),
	/** A failed delivery is an error toast with the receiver's answer, not a success. */
	test: async (form: FormData): Promise<ActionResult> => {
		const result = await submitted(
			api()
				.webhooks({ id: text(form, "id") })
				.test.post(),
		);
		const error = result.data.error;
		return result.ok && typeof error === "string"
			? { ok: false, data: { message: error } }
			: result;
	},
	remove: (form: FormData) =>
		submitted(
			api()
				.webhooks({ id: text(form, "id") })
				.delete(),
		),
};

/** Only for a handler run without `useActionEnhance({ schema })` validating first. */
const invalidForm = () =>
	Promise.resolve<ActionResult>({ ok: false, data: { error: "invalid_form" } });

/** The select's value is "<provider>\t<model id>" (a model id may hold "/" or ":"); the wire body is { provider, model }. */
const pickPart = (index: 0 | 1) => (form: FormData) =>
	text(form, "model").split("\t")[index] ?? "";
/** The fallback selects (same "<provider>\t<model id>" values), in the order shown; an empty one is skipped. The list is always sent: no select = none. */
const fallbacksOf = (form: FormData) =>
	form
		.getAll("fallback")
		.map(String)
		.filter(Boolean)
		.map((v) => ({
			provider: v.split("\t")[0] ?? "",
			model: v.split("\t")[1] ?? "",
		}));
export const agentPickOverrides: FieldOverrides = {
	provider: pickPart(0),
	model: pickPart(1),
	fallbacks: fallbacksOf,
};

export const agentActions = {
	save: (form: FormData) => {
		const parsed = parseForm(AgentPick, form, agentPickOverrides);
		if (!parsed.ok) return invalidForm();
		return submitted(
			api()
				.agents({ id: text(form, "id") })
				.model.put(parsed.body),
		);
	},
	/** The call itself can fail with a 200 (`ok: false`); that is a failure for the panel too. */
	test: async (form: FormData) => {
		const result = await submitted(
			api()
				.agents({ id: text(form, "id") })
				.test.post(),
		);
		return result.ok && result.data.ok === false
			? {
					ok: false as const,
					data: { message: String(result.data.error ?? "") },
				}
			: result;
	},
};

const PRICE_FIELDS = [
	"inputPerMillionUsd",
	"outputPerMillionUsd",
	"cacheReadPerMillionUsd",
];
/** "Nothing to delete" (404) is fine: the result is not read. */
const dropPrice = (model: string) =>
	api().finance["local-prices"]({ model }).delete();
/** A price is by model id, shared by every provider's model with that id. */
const dropPriceIfUnused = async (provider: string, model: string) => {
	const { items } = await queryClient.fetchQuery(queries.providers());
	const shared = items.some(
		(p) => p.id !== provider && p.models.some((m) => m.id === model),
	);
	if (!shared) await dropPrice(model);
};

/** providers.toml through its forms and its editor. */
export const providerActions = {
	/** An empty key field keeps the saved key. */
	/** Left-out key / decisions URL keep the saved ones (empty inputs are omitted by `parseForm`). */
	save: (form: FormData) => {
		const parsed = parseForm(ProviderForm, form);
		if (!parsed.ok) return invalidForm();
		const { id, ...body } = parsed.body;
		return submitted(api().providers({ id }).put(body));
	},
	remove: (form: FormData) =>
		submitted(
			api()
				.providers({ id: text(form, "id") })
				.delete(),
		),
	/** Also writes the model's price (by id): filled fields set it, empty ones clear it. Validated before the model is saved. */
	saveModel: async (form: FormData) => {
		const parsed = parseForm(ProviderModel, form);
		if (!parsed.ok) return invalidForm();
		const filled = PRICE_FIELDS.some((name) => text(form, name));
		const price = filled ? parseForm(LocalPriceInput, form) : null;
		if (price && !price.ok)
			return Promise.resolve<ActionResult>({
				ok: false,
				data: { error: "price_invalid" },
			});
		// An edit names the model it was: renamed or moved, the server drops the old one and moves its agents.
		const fromProvider = text(form, "fromProvider");
		const fromId = text(form, "fromId");
		const saved = await submitted(
			api()
				.providers({ id: text(form, "provider") })
				.models.put(parsed.body, {
					query: fromProvider && fromId ? { fromProvider, fromId } : {},
				}),
		);
		if (!saved.ok) return saved;
		if (fromId && fromId !== parsed.body.id)
			await dropPriceIfUnused(fromProvider, fromId);
		if (price?.ok)
			return submitted(
				api()
					.finance["local-prices"]({ model: parsed.body.id })
					.put(price.body),
			);
		await dropPrice(parsed.body.id);
		return saved;
	},
	/** Also drops the model's price unless a model of another provider has the same id. */
	removeModel: async (form: FormData) => {
		const provider = text(form, "provider");
		const model = text(form, "model");
		const removed = await submitted(
			api().providers({ id: provider }).models.delete({}, { query: { model } }),
		);
		if (removed.ok) await dropPriceIfUnused(provider, model);
		return removed;
	},
	saveToml: (form: FormData) =>
		submitted(
			api()["providers-toml"].put({ toml: String(form.get("toml") ?? "") }),
		),
};
