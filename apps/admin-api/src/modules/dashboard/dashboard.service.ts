import { addUtcDays } from "../common/common.service.ts";
import type { FetchContext } from "../common/common.types.ts";
import type { DashboardData } from "../live/live.types.ts";

type UsageRows = Awaited<
	ReturnType<FetchContext["orchestrator"]["usage"]>
>["rows"];

const byTokens = (
	a: { inputTokens: number; outputTokens: number },
	b: typeof a,
) => b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens);

const dayUsage = (row: {
	label: string;
	inputTokens: number;
	outputTokens: number;
	costUsd: number | null;
}) => ({
	day: row.label,
	inputTokens: row.inputTokens,
	outputTokens: row.outputTokens,
	costUsd: row.costUsd,
});

const DAY_MS = 86_400_000;
const YEAR_TTL_MS = 3_600_000;
const dayKey = (at: number) => new Date(at).toISOString().slice(0, 10);
const years = new WeakMap<
	FetchContext["orchestrator"],
	Map<string | undefined, { at: number; day: string; rows: Promise<UsageRows> }>
>();

/**
 * A year of days per owner, re-read hourly (prices may change) and at midnight
 * UTC: the live topic asks every 5 s, but past days don't change.
 */
function yearOfDays(
	orchestrator: FetchContext["orchestrator"],
	now: number,
	ownerId: string | undefined,
): Promise<UsageRows> {
	const owners = years.get(orchestrator) ?? new Map();
	years.set(orchestrator, owners);
	const cached = owners.get(ownerId);
	const day = dayKey(now);
	if (cached?.day === day && now - cached.at < YEAR_TTL_MS) return cached.rows;
	const rows = orchestrator
		.usage({ groupBy: "day", from: addUtcDays(now, -365), ownerId })
		.then((report) => report.rows);
	owners.set(ownerId, { at: now, day, rows });
	// A failed read is not remembered.
	rows.catch(() => owners.delete(ownerId));
	return rows;
}

/**
 * `GET /api/dashboard`: stats plus a year (`activity`) and 30 days of usage by day, top-10 visitors and
 * channels (of one owner when `ownerId` is given). The REST endpoint and the live topic both call this, so a pushed
 * snapshot is always identical to what `GET` would return.
 */
export async function fetchDashboard(
	{ orchestrator, now }: Pick<FetchContext, "orchestrator" | "now">,
	ownerId?: string,
): Promise<DashboardData> {
	const from = addUtcDays(now(), -30);
	const today = now() - (now() % DAY_MS);
	// Only the unscoped view (staff): a user's id, or a staff narrowing, always sets ownerId.
	const [stats, current, year, byVisitor, byChannel, byModel, finance] =
		await Promise.all([
			orchestrator.stats(ownerId),
			orchestrator.usage({ groupBy: "day", from: today, ownerId }),
			yearOfDays(orchestrator, now(), ownerId),
			orchestrator.usage({ groupBy: "visitor", from, ownerId }),
			orchestrator.usage({ groupBy: "channel", from, ownerId }),
			orchestrator.usage({ groupBy: "model", from, ownerId }),
			ownerId === undefined ? orchestrator.finance({ from }) : undefined,
		]);
	// Only today still changes: the days before it come from the cached year.
	const activity = [
		...year.filter((row) => row.label < dayKey(today)),
		...current.rows,
	].map(dayUsage);
	return {
		stats,
		...(finance && { finance }),
		byDay: activity.filter((row) => row.day > dayKey(from)),
		activity,
		topVisitors: [...byVisitor.rows].sort(byTokens).slice(0, 10),
		byChannel: [...byChannel.rows].sort(byTokens),
		byModel: [...byModel.rows].sort(byTokens),
	};
}
