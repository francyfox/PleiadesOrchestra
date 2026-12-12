import { createKitApp, onRequestGuard } from "@repo/elysia-kit";
import { Elysia } from "elysia";
import type { AdminApiDeps, RouteDeps } from "./app.types.ts";
import { accountsRoutes } from "./modules/accounts/accounts.ts";
import { createAdminDirectory } from "./modules/admins/admins.service.ts";
import { adminsRoutes } from "./modules/admins/admins.ts";
import { agentsRoutes } from "./modules/agents/agents.ts";
import { billingRoutes } from "./modules/billing/billing.ts";
import { blockedIpsRoutes } from "./modules/blocked-ips/blocked-ips.ts";
import { channelsRoutes } from "./modules/channels/channels.ts";
import { customersRoutes } from "./modules/customers/customers.ts";
import { dashboardRoutes } from "./modules/dashboard/dashboard.ts";
import { financeRoutes } from "./modules/finance/finance.ts";
import { guardrailsRoutes } from "./modules/guardrails/guardrails.ts";
import { intentsRoutes } from "./modules/intents/intents.ts";
import { liveRoutes } from "./modules/live/live.ts";
import { createLiveHub } from "./modules/live-hub/live-hub.ts";
import { createLiveTopics } from "./modules/live-topics/live-topics.ts";
import { createLoginThrottle } from "./modules/login-throttle/login-throttle.service.ts";
import { mcpRoutes } from "./modules/mcp/mcp.ts";
import { mcpServerRoutes } from "./modules/mcp-server/mcp-server.ts";
import { foreignOriginRejection } from "./modules/origin-guard/origin-guard.service.ts";
import { performanceRoutes } from "./modules/performance/performance.ts";
import { requestsRoutes } from "./modules/requests/requests.ts";
import { sentryTunnelRoutes } from "./modules/sentry-tunnel/sentry-tunnel.ts";
import { sessionRoutes } from "./modules/session/session.ts";
import { subscriptionsRoutes } from "./modules/subscriptions/subscriptions.ts";
import { systemRoutes } from "./modules/system/system.ts";
import { createSystemFeed } from "./modules/system-feed/system-feed.ts";
import { visitorsRoutes } from "./modules/visitors/visitors.ts";
import { webhooksRoutes } from "./modules/webhooks/webhooks.ts";

export type { AdminApiDeps, RouteDeps } from "./app.types.ts";

/** `AdminApiDeps` with the defaults filled in and the shared helpers created. */
function resolveDeps(input: AdminApiDeps): RouteDeps {
	const now = input.now ?? Date.now;
	const admins = createAdminDirectory(input.db);
	return {
		now,
		panelUrl: input.trustedOrigins[0] ?? "",
		admins,
		clientIp: { source: "socket", hops: 1 },
		loginThrottle: createLoginThrottle(input.loginLimits, now),
		systemFeed: createSystemFeed({
			snapshot: input.systemSnapshot,
			intervalMs: input.systemStreamIntervalMs ?? 15000,
		}),
		liveHub: createLiveHub({
			topics: createLiveTopics(
				{ orchestrator: input.orchestrator, db: input.db, now, admins },
				input.liveIntervalsMs,
			),
		}),
		...input,
	};
}

/**
 * Builds the Elysia app from its controllers. Kept apart from index.ts so
 * tests can call `app.handle(request)` against an in-memory database and a
 * fake orchestrator. Everything is under `/api`; the Scalar API reference is at `/api/docs`.
 */
export function createApp(input: AdminApiDeps) {
	const deps = resolveDeps(input);

	return createKitApp({
		observability: deps.observability,
		docs: {
			title: "admin-api",
			description:
				"Backend of the admin panel: admin accounts, and the orchestrator's admin API behind a session.",
			path: "/api/docs",
			security: "cookie",
		},
	})
		.onRequest(
			onRequestGuard(
				deps.observability.logger,
				foreignOriginRejection(deps.trustedOrigins),
			),
		)
		.use(
			new Elysia({ prefix: "/api" })
				.use(sessionRoutes(deps))
				.use(accountsRoutes(deps))
				.use(adminsRoutes(deps))
				.use(customersRoutes(deps))
				.use(dashboardRoutes(deps))
				.use(performanceRoutes(deps))
				.use(requestsRoutes(deps))
				.use(mcpRoutes(deps))
				.use(mcpServerRoutes(deps))
				.use(visitorsRoutes(deps))
				.use(agentsRoutes(deps))
				.use(financeRoutes(deps))
				.use(guardrailsRoutes(deps))
				.use(channelsRoutes(deps))
				.use(blockedIpsRoutes(deps))
				.use(webhooksRoutes(deps))
				.use(intentsRoutes(deps))
				.use(subscriptionsRoutes(deps))
				.use(billingRoutes(deps))
				.use(systemRoutes(deps))
				.use(liveRoutes(deps))
				.use(sentryTunnelRoutes(deps)),
		);
}

export type App = ReturnType<typeof createApp>;
