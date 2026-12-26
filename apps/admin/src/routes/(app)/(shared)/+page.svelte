<script lang="ts">
	import { useIntlayer } from "svelte-intlayer";
	import ActivityCalendar from "#lib/components/charts/activity-calendar.svelte";
	import UsageChart from "#lib/components/charts/usage-chart.svelte";
	import FinanceSummary from "#lib/components/dashboard/finance-summary.svelte";
	import UsageTable from "#lib/components/dashboard/usage-table.svelte";
	import VisitorsSummary from "#lib/components/dashboard/visitors-summary.svelte";
	import * as Card from "#lib/components/ui/card/index.js";
	import { useFormat } from "#lib/i18n/use-format.js";
	import { useLiveQuery } from "#lib/live/use-live-query.svelte.js";

	let { data } = $props();

	/** Staff see money in dollars, a customer in trenni (1 TR = 1 USD): the numbers are the same. */
	const unit = $derived(data.staff ? "usd" : "tr");
	const live = useLiveQuery("dashboard", () => ({}));
	const dashboard = $derived(live.current);

	const content = useIntlayer("dashboard");
	const format = useFormat();

	const activity = $derived(
		new Map(
			dashboard.activity.map((day) => [
				day.day,
				{ tokens: day.inputTokens + day.outputTokens, cost: day.costUsd },
			]),
		),
	);
	const sum = (values: (number | null)[]) =>
		values.some((value) => value === null)
			? null
			: values.reduce<number>((a, b) => a + (b ?? 0), 0);
</script>

<h1 class="text-2xl font-semibold">{$content.title.value}</h1>

<div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
	{#if dashboard.finance}
		<FinanceSummary finance={dashboard.finance} />
	{/if}
	<VisitorsSummary visitors={dashboard.stats.visitors} />
</div>

<Card.Root size="sm">
	<Card.Header>
		{@const total = $format.number(sum([...activity.values()].map((day) => day.tokens)))}
		{@const spent = sum([...activity.values()].map((day) => day.cost))}
		<Card.Title>{$content.activity({ total })}</Card.Title>
		<Card.Description>{$content.spent({ total: $format.spend(unit).short(spent) })}</Card.Description>
	</Card.Header>
	<Card.Content>
		<ActivityCalendar
			days={[...activity].map(([day, { tokens }]) => ({ day, value: tokens }))}
			describe={(day, value) => [
				String($content.activityTokens({ tokens: $format.number(value) })),
				String($content.spent({ total: $format.spend(unit).short(activity.get(day)?.cost ?? (activity.has(day) ? null : 0)) })),
			]}
		/>
	</Card.Content>
</Card.Root>

<Card.Root>
	<Card.Header><Card.Title>{$content.usageByDay.value}</Card.Title></Card.Header>
	<Card.Content><UsageChart rows={dashboard.byDay} /></Card.Content>
</Card.Root>

{#if dashboard.byDay.some((day) => day.costUsd !== null)}
	<Card.Root>
		<Card.Header>
			{@const total = $format.spend(unit).short(dashboard.byDay.reduce((sum, day) => sum + (day.costUsd ?? 0), 0))}
			{@const title = (unit === "tr" ? $content.spendByDayTr : $content.spendByDay)({ total }).value}
			<Card.Title class="truncate" {title}>{title}</Card.Title>
		</Card.Header>
		<Card.Content><UsageChart rows={dashboard.byDay} metric="cost" {unit} /></Card.Content>
	</Card.Root>
{/if}

<div class="grid gap-4 lg:grid-cols-2">
	<section class="grid min-w-0 gap-2">
		<h2 class="font-medium">{$content.topVisitors.value}</h2>
		<UsageTable rows={dashboard.topVisitors} groupBy="visitor" {unit} />
	</section>
	<section class="grid min-w-0 gap-2">
		<h2 class="font-medium">{$content.byChannel.value}</h2>
		<UsageTable rows={dashboard.byChannel} groupBy="channel" {unit} />
	</section>
</div>

<section class="grid min-w-0 gap-2">
	<h2 class="font-medium">{$content.byModel.value}</h2>
	<UsageTable rows={dashboard.byModel} groupBy="model" {unit} />
	<p class="text-xs text-muted-foreground">{$content.pricesNote.value}</p>
</section>

