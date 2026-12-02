import { describe, expect, test } from "bun:test";
import { createFooterModel } from "./footer.model.ts";
import { footerTemplate } from "./footer.template.ts";

/** What a reader sees: tags gone, runs of whitespace collapsed. */
const text = (html: string) =>
	html
		.replace(/<[^>]*>/g, "")
		.replace(/\s+/g, " ")
		.trim();

const links = (html: string) => html.match(/<a\s[^>]*>/g) ?? [];

describe("footer", () => {
	test("it names the project and the year it was made in", () => {
		const html = footerTemplate("f", 2031);
		expect(text(html)).toContain("© 2031 Shalotts");
		expect(html).toStartWith('<footer x-data="f">');
	});

	test("both links open in a new tab without handing over the opener", () => {
		const found = links(footerTemplate("f"));
		expect(found).toHaveLength(2);
		for (const link of found) {
			expect(link).toContain('target="_blank"');
			expect(link).toContain('rel="noopener noreferrer"');
		}
		expect(found[0]).toMatch(/href="https:\/\/[^"]+"/);
	});

	test("the privacy link is bound, never spliced in, and hidden without an address", () => {
		const link = links(footerTemplate("f"))[1] ?? "";
		expect(link).toContain('x-show="href"');
		expect(link).toContain('x-bind:href="href"');
		expect(link).toContain('x-text="label"');
		expect(createFooterModel("Privacy").href).toBe("");
		expect(createFooterModel("Privacy", "https://a.example/p")).toEqual({
			label: "Privacy",
			href: "https://a.example/p",
		});
	});
});
