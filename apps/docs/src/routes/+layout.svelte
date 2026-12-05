<script lang="ts">
	// The design system (packages/ui), then the SveltePress theme mapped onto it.
	import "@repo/ui/fonts.css";
	import "@repo/ui/tokens.css";
	import "#lib/docs-theme.css";
	import "#lib/site-header.css";
	import type { Snippet } from "svelte";
	import Seo from "#lib/components/Seo.svelte";
	import SiteFooter from "#lib/components/SiteFooter.svelte";
	import { localeFromPath, rememberLocale } from "#lib/i18n.js";
	import { SITE } from "#lib/site.js";
	import { afterNavigate } from "$app/navigation";
	import { page } from "$app/state";

	let { children }: { children: Snippet } = $props();
	// Docs pages carry their own card (title, description) from vite/content-routes.ts.
	const isDocs = $derived(/^\/(\w+\/)?docs\//.test(page.url.pathname));

	// The theme's language select has no hook: a navigation that changes the language is the choice.
	afterNavigate(({ from, to }) => {
		if (!from || !to) return;
		const locale = localeFromPath(to.url.pathname);
		if (locale !== localeFromPath(from.url.pathname)) rememberLocale(locale);
	});
</script>

{#if !isDocs}
	<Seo
		title={SITE.title}
		description={SITE.description}
		locale={localeFromPath(page.url.pathname)}
	/>
{/if}

{@render children()}

<SiteFooter docs={isDocs} />
