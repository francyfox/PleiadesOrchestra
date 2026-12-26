import { describe, expect, test } from "bun:test";
import { ChannelDirectory } from "../channel-directory/channel-directory.ts";
import { testDb } from "../database/database.testing.ts";
import { admin, json, setupAdminApp } from "../http/http.testing.ts";
import { RunBinding } from "../run-binding/run-binding.ts";
import { SqliteUsageRecorder } from "../usage-recorder/usage-recorder.ts";
import { upsertIdentifiedVisitor } from "../visitors/visitors.service.ts";
import {
	createWebChannel,
	listChannels,
	updateChannel,
} from "./channels.service.ts";

const HOUR = 3_600_000;
const NOW = 100 * 24 * HOUR;

function setup() {
	const db = testDb();
	// a staff channel: no owner, so no balance is involved
	const { channel } = createWebChannel(
		db,
		{ name: "Shop", accessMode: "open", allowedOrigins: [] },
		1,
	);
	const visitor = upsertIdentifiedVisitor(db, channel.id, "1", undefined, 1);
	const clock = { now: NOW };
	const ips = new Map<string, string>();
	const directory = new ChannelDirectory(db, () => clock.now);
	// $1 per input token, so tokens read as dollars
	const recorder = new SqliteUsageRecorder(db, new RunBinding(), {
		prices: () => new Map([["m", { input: 1, output: 1 }]]),
		ipHashOf: (id) => ips.get(id) ?? null,
	});
	const spend = (usd: number, ok = true) => {
		recorder.record({
			threadId: "t",
			userId: visitor.id,
			kind: "generate",
			provider: "albedo",
			model: "m",
			inputTokens: usd,
			outputTokens: 0,
			latencyMs: 1,
			ok,
			at: clock.now,
		});
		recorder.flush();
	};
	const patch = (values: Parameters<typeof updateChannel>[2]) => {
		const updated = updateChannel(db, channel.id, values, clock.now);
		directory.invalidate();
		return updated;
	};
	const row = () =>
		directory.byId(channel.id) as NonNullable<
			ReturnType<ChannelDirectory["byId"]>
		>;
	const serves = () => {
		const blocked = directory.suspension(row()) !== null;
		expect(directory.reserve(row()) === null).toBe(blocked);
		return !blocked;
	};
	const spent = () =>
		listChannels(db, {}, clock.now)
			.items.find((item) => item.id === channel.id)
			?.spendLimits.map((limit) =>
				"spentUsd" in limit ? limit.spentUsd : undefined,
			);
	const visitorId = visitor.id;
	return { directory, clock, spend, patch, row, serves, spent, visitorId, ips };
}

describe("channel spend limits", () => {
	test("a limit for all time counts from when it was set; failed calls are free", () => {
		const { patch, spend, serves, spent, clock } = setup();
		spend(50);
		clock.now += 1;
		patch({ spendLimits: [{ usd: 10, everyHours: null }] });
		spend(100, false);
		spend(9);
		expect(serves()).toBe(true);
		expect(spent()).toEqual([9]);
		spend(1);
		expect(serves()).toBe(false);
		clock.now += 1000 * HOUR;
		expect(serves()).toBe(false);
	});

	test("a periodic limit opens again in the next window, counted from 00:00 UTC", () => {
		const { patch, spend, serves, clock, directory, row } = setup();
		spend(5); // already spent in this window, before the limit was set
		patch({ spendLimits: [{ usd: 10, everyHours: 2 }] });
		spend(5);
		expect(directory.suspension(row())?.reason).toBe("spend_limit");
		clock.now = NOW + 2 * HOUR - 1;
		expect(serves()).toBe(false);
		clock.now = NOW + 2 * HOUR;
		expect(serves()).toBe(true);
	});

	test("any one of several limits stops the channel", () => {
		const { patch, spend, serves, clock } = setup();
		patch({
			spendLimits: [
				{ usd: 5, everyHours: 2 },
				{ usd: 8, everyHours: null },
			],
		});
		spend(5);
		expect(serves()).toBe(false);
		clock.now += 2 * HOUR;
		expect(serves()).toBe(true);
		spend(3);
		expect(serves()).toBe(false);
	});

	test("saving an unchanged limit keeps what is spent, a changed one restarts, [] removes", () => {
		const { patch, spend, serves, spent, clock } = setup();
		patch({ spendLimits: [{ usd: 10, everyHours: null }] });
		spend(10);
		clock.now += 1;
		patch({ name: "Renamed", spendLimits: [{ usd: 10, everyHours: null }] });
		patch({ name: "Again" });
		expect(spent()).toEqual([10]);
		patch({ spendLimits: [{ usd: 20, everyHours: null }] });
		expect(spent()).toEqual([0]);
		spend(20);
		expect(serves()).toBe(false);
		patch({ spendLimits: [] });
		expect(serves()).toBe(true);
	});

	test("a per-visitor limit stops the one who used it up, not the channel", () => {
		const { patch, spend, serves, spent, directory, row, clock, visitorId } =
			setup();
		patch({
			spendLimits: [{ usd: 10, everyHours: 2, perVisitor: true }],
		});
		spend(10);
		expect(directory.reserve(row(), visitorId)).toBeNull();
		expect(directory.reserve(row(), "someone-else")).not.toBeNull();
		expect(serves()).toBe(true);
		expect(spent()).toEqual([undefined]);
		clock.now += 2 * HOUR;
		expect(directory.reserve(row(), visitorId)).not.toBeNull();
	});

	test("a per-visitor limit also counts the visitor's IP, after their data is gone", () => {
		const { patch, spend, directory, row, clock, visitorId, ips } = setup();
		ips.set(visitorId, "ip-a");
		patch({ spendLimits: [{ usd: 10, everyHours: null, perVisitor: true }] });
		spend(10);
		clock.now += 1;
		// cleared storage or a purged anonymous visitor: a new id on the same address
		expect(directory.reserve(row(), "fresh", "ip-a")).toBeNull();
		expect(directory.reserve(row(), "fresh", "ip-b")).not.toBeNull();
		// and the old visitor stays limited from a new address
		expect(directory.reserve(row(), visitorId, "ip-b")).toBeNull();
	});

	test("the end date stops the channel; null removes it", () => {
		const { patch, serves, clock } = setup();
		patch({ expiresAt: NOW + 1000 });
		expect(serves()).toBe(true);
		clock.now = NOW + 1000;
		expect(serves()).toBe(false);
		patch({ expiresAt: null });
		expect(serves()).toBe(true);
	});

	test("the admin API creates, patches and clears limits", async () => {
		const { app } = setupAdminApp();
		const send = async (path: string, method: string, body: object) =>
			(await json(await app.handle(admin(path, { method, body })))).channel;
		const spendLimits = [{ usd: 2.5, everyHours: 24 }];
		const created = await send("/channels", "POST", {
			name: "Limited",
			kind: "web",
			accessMode: "open",
			allowedOrigins: [],
			expiresAt: 5,
			spendLimits,
		});
		expect(created).toMatchObject({
			expiresAt: 5,
			spendLimits: [{ usd: 2.5, everyHours: 24, spentUsd: 0 }],
		});
		expect(
			await send(`/channels/${created.id}`, "PATCH", {
				expiresAt: null,
				spendLimits: [],
			}),
		).toMatchObject({ expiresAt: null, spendLimits: [] });
	});
});
