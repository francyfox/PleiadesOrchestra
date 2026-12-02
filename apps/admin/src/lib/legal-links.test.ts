import { expect, test } from "bun:test";
import { legalLinks } from "./legal-links.ts";

test("the legal pages follow the panel's language; English has no prefix", () => {
	expect(legalLinks("en")).toEqual({
		terms: "https://pleiades.shalotts.site/terms/",
		privacy: "https://pleiades.shalotts.site/privacy/",
	});
	expect(legalLinks("ru").privacy).toBe(
		"https://pleiades.shalotts.site/ru/privacy/",
	);
	expect(legalLinks("kk").terms).toBe(
		"https://pleiades.shalotts.site/kk/terms/",
	);
});
