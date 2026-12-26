const DAY_MS = 86_400_000;
const DAYS = 365;

export interface ActivityDay {
	/** `YYYY-MM-DD`, UTC, as the usage report groups days. */
	day: string;
	value: number;
}

export interface ActivityCell extends ActivityDay {
	/** 0 = nothing that day, 1–4 = quarter of the busiest day. */
	level: number;
}

/** The last 365 days as Monday-first weeks; the edge weeks' other days are `null`. */
export function buildCalendar(
	days: ActivityDay[],
	today: Date,
): (ActivityCell | null)[][] {
	const end = Math.floor(today.getTime() / DAY_MS);
	const first = end - DAYS + 1;
	// Day 0 of the epoch was a Thursday.
	const monday = first - ((first + 3) % 7);
	const dayOf = (at: number) =>
		new Date(at * DAY_MS).toISOString().slice(0, 10);
	const shown = days.filter(({ day }) => day >= dayOf(first));
	const values = new Map(shown.map(({ day, value }) => [day, value]));
	const max = Math.max(0, ...values.values());
	return Array.from({ length: Math.floor((end - monday) / 7) + 1 }, (_, week) =>
		Array.from({ length: 7 }, (_, weekday) => {
			const at = monday + week * 7 + weekday;
			if (at < first || at > end) return null;
			const day = dayOf(at);
			const value = values.get(day) ?? 0;
			return { day, value, level: value && Math.ceil((value / max) * 4) };
		}),
	);
}
