import { expect, test } from "bun:test";
import { fakeOrchestrator, testApp } from "../../app.testing.ts";

test("only staff set a channel's end date and spend limits", async () => {
	const owners: Record<string, string> = {};
	const fake = fakeOrchestrator((call) => {
		const channel = {
			id: "mine",
			slug: "mine",
			name: "Mine",
			kind: "web",
			accessMode: "open",
			allowedOrigins: [],
			catalogLanguage: "en",
			intentSets: [],
			severalTasks: false,
			publishableKey: "pk",
			disabledAt: null,
			createdAt: 1,
			ownerId: owners.ann ?? null,
			expiresAt: null,
			spendLimits: [],
		};
		return call.method === "GET"
			? Response.json({ items: [channel], total: 1 })
			: Response.json({ channel, secretKey: "sk" });
	});
	const t = testApp({ orchestrator: fake.client });
	const ann = await t.signedUser("ann@example.com");
	const staff = await t.registerFirst();
	owners.ann = (await t.db.query.user.findMany()).find(
		(row) => row.email === "ann@example.com",
	)?.id as string;
	const patch = (cookie: string, body: object) =>
		t.call("/api/channels/mine", { method: "PATCH", cookie, body });

	for (const body of [{ spendLimits: [] }, { expiresAt: 5 }]) {
		expect((await patch(ann, body)).status).toBe(403);
	}
	expect(fake.calls.filter((call) => call.method === "PATCH")).toEqual([]);
	expect((await patch(ann, { name: "Renamed" })).status).toBe(200);

	const limits = { expiresAt: 5, spendLimits: [{ usd: 2, everyHours: 2 }] };
	expect((await patch(staff, limits)).status).toBe(200);
	expect(fake.calls.at(-1)?.body).toEqual(limits);
	const none = { expiresAt: null, spendLimits: [] };
	expect((await patch(staff, none)).status).toBe(200);
	expect(fake.calls.at(-1)?.body).toEqual(none);

	const create = (cookie: string) =>
		t.call("/api/channels", {
			method: "POST",
			cookie,
			body: { name: "New", ...limits },
		});
	expect((await create(ann)).status).toBe(403);
	expect(fake.calls.filter((call) => call.method === "POST")).toEqual([]);
	expect((await create(staff)).status).toBe(200);
	expect(fake.calls.at(-1)?.body).toMatchObject(limits);
});
