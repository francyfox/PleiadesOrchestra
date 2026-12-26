<script lang="ts">
	import { BarChart } from "layerchart";
	import { useIntlayer } from "svelte-intlayer";
	import * as Chart from "#lib/components/ui/chart/index.js";
	import type { SpendUnit } from "#lib/i18n/format.js";
	import { useFormat } from "#lib/i18n/use-format.js";

	/** Stacked input/output tokens per day, or (`metric="cost"`) the day's spend. Days without calls are simply absent. */
	let {
		rows,
		metric = "tokens",
		unit = "usd",
	}: {
		rows: {
			day: string;
			inputTokens: number;
			outputTokens: number;
			costUsd?: number | null;
		}[];
		metric?: "tokens" | "cost";
		/** What the cost metric is shown in: staff see dollars, customers trenni. */
		unit?: SpendUnit;
	} = $props();

	// "26.12" as a plain category: the chart turns an ISO date into a Date.
	const data = $derived(
		rows.map((row) => ({
			...row,
			label: `${row.day.slice(8)}.${row.day.slice(5, 7)}`,
		})),
	);
	// Every n-th day, counted back from the newest: thirty dates don't fit side by side.
	const ticks = $derived.by(() => {
		const step = Math.ceil(data.length / 8);
		return data
			.filter((_, i) => (data.length - 1 - i) % step === 0)
			.map((row) => row.label);
	});

	const content = useIntlayer("charts");
	const format = useFormat();

	const config = $derived({
		inputTokens: { label: $content.inputTokens.value, color: "var(--chart-1)" },
		outputTokens: {
			label: $content.outputTokens.value,
			color: "var(--chart-2)",
		},
		costUsd: {
			label: unit === "tr" ? $content.spendTr.value : $content.spend.value,
			color: "var(--chart-3)",
		},
	} satisfies Chart.ChartConfig);
</script>

{#if rows.length === 0}
	<p class="text-sm text-muted-foreground">{$content.noModelCalls.value}</p>
{:else}
	<Chart.Container {config} class="h-64 w-full">
		<BarChart
			padding={{ top: 8, right: 12, bottom: 28, left: 56 }}
			props={{ xAxis: { ticks }, yAxis: { format: (value: number) => metric === "cost" ? $format.spend(unit).short(value) : $format.compact(value) } }}
			{data}
			x="label"
			seriesLayout="stack"
			series={metric === "cost"
				? [{ key: "costUsd", label: config.costUsd.label, color: config.costUsd.color }]
				: [
					{ key: "inputTokens", label: config.inputTokens.label, color: config.inputTokens.color },
					{ key: "outputTokens", label: config.outputTokens.label, color: config.outputTokens.color },
				]}
		>
			{#snippet tooltip()}
				<Chart.Tooltip valueFormatter={metric === "cost" ? $format.spend(unit).exact : undefined} />
			{/snippet}
		</BarChart>
	</Chart.Container>
{/if}
