import { describe, expect, test } from "bun:test";
import { buildCalendar } from "./activity-calendar.ts";

// 2026-12-26 is a Saturday; 365 days back starts on Saturday 2025-12-27.
const today = new Date("2026-12-26T12:00:00Z");

describe("buildCalendar", () => {
	test("the last 365 days in Monday-first weeks, the rest of the edge weeks empty", () => {
		const weeks = buildCalendar([], today);
		expect(weeks).toHaveLength(53);
		expect(weeks[0]?.slice(0, 5)).toEqual([null, null, null, null, null]);
		expect(weeks[0]?.[5]?.day).toBe("2025-12-27");
		expect(weeks[52]?.[5]?.day).toBe("2026-12-26");
		expect(weeks[52]?.[6]).toBeNull();
		expect(weeks.flat().filter(Boolean)).toHaveLength(365);
	});

	test("a day's level is its quarter of the busiest day; silent days are 0", () => {
		const weeks = buildCalendar(
			[
				{ day: "2026-12-21", value: 1 },
				{ day: "2026-12-22", value: 50 },
				{ day: "2026-12-23", value: 100 },
				// Older than the window: must not dim the rest.
				{ day: "2025-12-26", value: 9000 },
			],
			today,
		);
		expect(weeks[52]?.slice(0, 4).map((cell) => cell?.level)).toEqual([
			1, 2, 4, 0,
		]);
	});
});
