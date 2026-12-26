<script lang="ts">
	import "./layout.css";
	import { QueryClientProvider } from "@tanstack/svelte-query";
	import { ModeWatcher } from "mode-watcher";
	import { onMount, untrack } from "svelte";
	import { setupIntlayer, useIntlayer } from "svelte-intlayer";
	import FeedbackWidget from "#lib/components/layout/feedback-widget.svelte";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import { timeZone } from "#lib/i18n/time-zone.js";
	import { queryClient } from "#lib/query/client.js";
	import { onNavigate } from "$app/navigation";
	import { navigating } from "$app/state";

	let { data, children } = $props();

	// Synchronously, before any child calls useIntlayer: the first render must
	// already be in the locale resolved by +layout.ts (cookie → browser
	// language → ru).
	// svelte-ignore state_referenced_locally
	setupIntlayer(data.locale);

	const common = useIntlayer("common");

	// Page changes cross-fade (View Transitions API; without it pages just swap). The look: packages/ui tokens.css.
	onNavigate(({ from, to, willUnload, complete }) => {
		if (
			!document.startViewTransition ||
			willUnload ||
			from?.url.pathname === to?.url.pathname
		)
			return;
		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				// Rejects when another click aborts this navigation: nothing to report.
				await complete.catch(() => {});
			});
		});
	});

	// Fade the boot splash out (app.html: #boot.done), then drop it; the timeout matches its 0.4 s transition.
	onMount(() => {
		const boot = document.getElementById("boot");
		boot?.classList.add("done");
		setTimeout(() => boot?.remove(), 400);
	});

	// Navigation bar: creeps toward 90 while a page loads, fills when it is there.
	let progress = $state(0);
	$effect(() => {
		if (!navigating.to) {
			if (untrack(() => progress) > 0) progress = 100;
			const hide = setTimeout(() => (progress = 0), 300);
			return () => clearTimeout(hide);
		}
		progress = 10;
		const creep = setInterval(() => (progress += (90 - progress) / 8), 200);
		return () => clearInterval(creep);
	});

	// Every date in the panel is shown in the signed-in account's zone.
	$effect(() => timeZone.set(data.admin?.timeZone ?? null));

	// app.html ships lang="en"; screen readers and hyphenation need the real one.
	$effect(() => {
		document.documentElement.lang = data.locale;
	});
</script>

<svelte:head>
	<title>{$common.appTitle.value}</title>
</svelte:head>

{#if progress > 0}
	<Progress value={progress} class="fixed inset-x-0 top-0 z-50" />
{/if}
<ModeWatcher />
<Toaster richColors />
<FeedbackWidget user={data.admin} />
<QueryClientProvider client={queryClient}>
	{@render children()}
</QueryClientProvider>

<!-- Dev only, and imported on demand so a production build doesn't contain it. -->
{#if import.meta.env.DEV}
	{#await import("@tanstack/svelte-query-devtools") then { SvelteQueryDevtools }}
		<SvelteQueryDevtools client={queryClient} buttonPosition="top-right" />
	{/await}
{/if}
