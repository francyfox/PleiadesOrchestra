import { Elysia } from "elysia";
import { type DocsOptions, docs } from "./docs.ts";
import type { ObservabilityEnv } from "./env.ts";
import { createLogger, type Logger } from "./logger.ts";
import { decodeSlashParams } from "./path-params.ts";
import { requestLog } from "./request-log.ts";
import { createMonitoring, type Monitoring } from "./sentry.ts";

export interface Observability {
	service: string;
	logger: Logger;
	monitoring: Monitoring;
}

/** The logger + error monitoring of one service, configured from its env. */
export function createObservability(
	service: string,
	env: ObservabilityEnv,
): Observability {
	return {
		service,
		logger: createLogger({ service, level: env.LOG_LEVEL }),
		monitoring: createMonitoring({
			service,
			dsn: env.SENTRY_DSN,
			environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
			release: env.SENTRY_RELEASE,
			tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
			aiContent: env.SENTRY_AI_CONTENT,
		}),
	};
}

export interface KitAppOptions {
	observability: Observability;
	/** Serve the Scalar API reference at `docs.path` (default `/swagger`). */
	docs?: DocsOptions;
}

/**
 * The Elysia app every service starts from: request logging, `%2F` in path
 * parameters decoded, error monitoring, `GET /health` and (optionally) API docs. Add auth hooks and
 * routes on top; anything registered after this sees the shared plugins.
 */
export function createKitApp({
	observability,
	docs: docsOptions,
}: KitAppOptions) {
	const app = observability.monitoring
		.instrument(new Elysia())
		.use(requestLog({ logger: observability.logger }))
		.use(decodeSlashParams())
		.use(observability.monitoring.plugin);
	if (docsOptions) app.use(docs(docsOptions));
	return app.get("/health", () => "ok", { detail: { hide: true } });
}
