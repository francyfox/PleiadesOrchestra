import { describe, expect, test } from "bun:test";
import {
	call,
	json,
	setRespond,
	signedIn,
	USAGE,
	useHarness,
} from "../../app.harness.testing.ts";

useHarness();

const FINANCE = {
	modelSpendUsd: 1,
	revenueUsd: 10,
	lossesUsd: 2.04,
	netProfitUsd: 6.96,
	ordersCount: 1,
	skippedOrders: 0,
};

describe("dashboard", () => {
	test("dashboard combines stats with usage by day, top visitors and channels", async () => {
		const cookie = await signedIn();
		const stats = {
			visitors: { total: 1, pending: 0, blocked: 0, anonymous: 0 },
			usage: { today: USAGE, last7d: USAGE, last30d: USAGE },
		};
		const froms: number[] = [];
		const ago = (days: number) =>
			new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
		setRespond(({ url }) => {
			if (url.endsWith("/stats")) return json(stats);
			if (url.includes("/finance")) return json(FINANCE);
			if (url.includes("groupBy=day")) {
				const from = Number(new URL(url).searchParams.get("from"));
				froms.push(from);
				const day = (label: string, inputTokens: number) => ({
					...USAGE,
					inputTokens,
					key: label,
					label,
					avgLatencyMs: 1,
					costUsd: 0.1,
				});
				// Today's read starts at midnight; the year's answer is older.
				return json({
					rows:
						from % 86_400_000 === 0
							? [day(ago(0), 9)]
							: [day(ago(40), 1), day(ago(1), 2), day(ago(0), 3)],
				});
			}
			const rows = (label: string, tokens: number) => ({
				...USAGE,
				inputTokens: tokens,
				key: label,
				label,
				avgLatencyMs: 1,
				costUsd: tokens / 10,
			});
			return json({ rows: [rows("small", 1), rows("big", 100)] });
		});

		const body = await (await call("/api/dashboard", { cookie })).json();

		expect(body.stats.visitors.total).toBe(1);
		expect(body.finance).toEqual(FINANCE);
		const tokens = (days: { day: string; inputTokens: number }[]) =>
			days.map((d) => [d.day, d.inputTokens]);
		// The past comes from the year's read, today from its own.
		expect(tokens(body.activity)).toEqual([
			[ago(40), 1],
			[ago(1), 2],
			[ago(0), 9],
		]);
		expect(tokens(body.byDay)).toEqual([
			[ago(1), 2],
			[ago(0), 9],
		]);
		// The next live tick reads today only.
		await call("/api/dashboard", { cookie });
		expect(froms.filter((from) => from % 86_400_000 === 0)).toHaveLength(2);
		expect(froms).toHaveLength(3);
		expect(body.topVisitors.map((r: { label: string }) => r.label)).toEqual([
			"big",
			"small",
		]);
		expect(body.byChannel.map((r: { label: string }) => r.label)).toEqual([
			"big",
			"small",
		]);
	});
});
