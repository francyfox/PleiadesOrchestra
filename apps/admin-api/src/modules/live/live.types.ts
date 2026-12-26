import type { AdminsPage } from "../admins/admins.schema.ts";
import type { Agent } from "../agents/agents.schema.ts";
import type { AccountBilling } from "../billing/billing.schema.ts";
import type { BlockedIp } from "../blocked-ips/blocked-ips.schema.ts";
import type { Channel } from "../channels/channels.schema.ts";
import type { Finance } from "../finance/finance.schema.ts";
import type { IntentsPage, IntentsQuery } from "../intents/intents.schema.ts";
import type { McpSites } from "../mcp/mcp.schema.ts";
import type { PerformanceReport } from "../performance/performance.schema.ts";
import type {
	RequestsPage,
	RequestsQuery,
	RequestView,
} from "../requests/requests.schema.ts";
import type { Stats } from "../stats/stats.schema.ts";
import type { UsageRow } from "../usage/usage.schema.ts";
import type {
	VisitorDetails,
	VisitorsPage,
	VisitorsQuery,
} from "../visitors/visitors.schema.ts";

/** `page`/`pageSize` as the paged REST lists take them (no `pageSize` = everything). */
export interface PageParams {
	page?: number;
	pageSize?: number;
}

export interface DayUsage {
	day: string;
	inputTokens: number;
	outputTokens: number;
	costUsd: number | null;
}

/** `GET /api/dashboard`. */
export interface DashboardData {
	stats: Stats;
	finance?: Finance;
	byDay: DayUsage[];
	/** A year of days, for the activity calendar. */
	activity: DayUsage[];
	topVisitors: UsageRow[];
	byChannel: UsageRow[];
	byModel: UsageRow[];
}

/**
 * What an admin page can subscribe to over `/api/live`: each topic's `data`
 * is exactly the body of the REST endpoint the page's `load` already calls,
 * so a pushed snapshot can replace the loaded data one to one.
 */
export interface LiveTopics {
	dashboard: { params: { ownerId?: string }; data: DashboardData };
	visitors: { params: VisitorsQuery; data: VisitorsPage };
	visitor: { params: { id: string }; data: VisitorDetails };
	channels: {
		params: PageParams & { ownerId?: string };
		data: { items: Channel[]; total: number };
	};
	/** A user's own billing (balance, plan, orders, spend); `ownerId` is the session's account. */
	billing: { params: { ownerId?: string }; data: AccountBilling };
	intents: { params: IntentsQuery; data: IntentsPage };
	"blocked-ips": {
		params: PageParams;
		data: { items: BlockedIp[]; total: number };
	};
	admins: { params: PageParams; data: AdminsPage };
	agents: { params: Record<string, never>; data: { items: Agent[] } };
	performance: { params: { from?: number }; data: PerformanceReport };
	requests: { params: RequestsQuery; data: RequestsPage };
	request: { params: { id: string }; data: RequestView };
	mcp: { params: Record<string, never>; data: McpSites };
}

export type LiveTopic = keyof LiveTopics;

/** Messages a browser sends on `/api/live`. `id` is chosen by the browser and names one subscription. */
export type LiveClientMessage =
	| {
			type: "subscribe";
			id: string;
			topic: LiveTopic;
			params: LiveTopics[LiveTopic]["params"];
	  }
	| { type: "unsubscribe"; id: string };

/** Why a subscription can't deliver data; the browser keeps its last data and may retry. */
export type LiveErrorCode =
	| "unknown_topic"
	| "invalid_params"
	| "forbidden"
	| "upstream";

/** Messages the server sends. `data` arrives once on subscribe, then only when it changed. */
export type LiveServerMessage =
	| { type: "data"; id: string; data: unknown }
	| { type: "error"; id: string; code: LiveErrorCode };
