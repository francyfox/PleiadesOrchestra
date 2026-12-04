<script lang="ts">
	import { MetaTags } from "svelte-meta-tags";
	import type { Locale } from "#lib/i18n.js";
	import { HOME_ORIGIN, OG_IMAGE, SITE, SITE_URL } from "#lib/site.js";
	import { page } from "$app/state";

	// OpenGraph + Twitter card of a page. Only those: the SveltePress theme already
	// writes <title> and <meta name="description">, passing them here would double them.
	let {
		title,
		description,
		locale,
	}: { title: string; description: string; locale: Locale } = $props();

	const OG_LOCALES: Record<Locale, string> = {
		en: "en_US",
		ru: "ru_RU",
		kk: "kk_KZ",
	};
	const image = { ...OG_IMAGE, alt: SITE.title };

	// Static build serves every page under a trailing slash: that is the canonical URL.
	const path = $derived(
		page.url.pathname.endsWith("/")
			? page.url.pathname
			: `${page.url.pathname}/`,
	);
	const canonical = $derived(`${SITE_URL}${path}`);
	// schema.org: every page here is an article of the site whose product page is on shalotts.site.
	const jsonLd = $derived({
		"@context": "https://schema.org",
		"@type": "TechArticle",
		headline: title,
		description,
		url: canonical,
		inLanguage: locale,
		image: image.url,
		isPartOf: { "@type": "WebSite", name: SITE.title, url: `${HOME_ORIGIN}/` },
	});
	// `<` is escaped so a value can never close the script element early.
	const jsonLdHtml = $derived(
		`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</${"script"}>`,
	);
</script>

<svelte:head>{@html jsonLdHtml}</svelte:head>

<MetaTags
	{canonical}
	openGraph={{
		type: "website",
		siteName: SITE.title,
		title,
		description,
		url: canonical,
		locale: OG_LOCALES[locale],
		images: [image],
	}}
	twitter={{
		cardType: "summary_large_image",
		title,
		description,
		image: image.url,
		imageAlt: image.alt,
	}}
/>
