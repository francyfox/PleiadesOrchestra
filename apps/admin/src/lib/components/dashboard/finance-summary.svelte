<script lang="ts">
	import { useIntlayer } from "svelte-intlayer";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Hint } from "#lib/components/ui/hint/index.js";
	import { useFormat } from "#lib/i18n/use-format.js";

	/** Staff-only money of the dashboard period, USD (`null` = prices unknown). */
	let {
		finance,
	}: {
		finance: {
			modelSpendUsd: number | null;
			revenueUsd: number;
			lossesUsd: number;
			netProfitUsd: number | null;
			ordersCount: number;
		};
	} = $props();

	const content = useIntlayer("dashboard");
	const format = useFormat();

	const tiles = $derived([
		{ label: $content.finance.modelSpend.value, value: finance.modelSpendUsd },
		{ label: $content.finance.revenue.value, value: finance.revenueUsd },
		{ label: $content.finance.losses.value, value: finance.lossesUsd },
		{ label: $content.finance.netProfit.value, value: finance.netProfitUsd },
	]);
</script>

<!-- Tiles of the dashboard's grid, no box of their own. -->
{#each tiles as tile (tile.label)}
		<Card.Root size="sm" class="min-w-0">
			<Card.Header class="min-w-0">
				<Card.Description>{tile.label}</Card.Description>
				<Card.Title class={["min-w-0 text-xl", tile.value !== null && tile.value < 0 && "text-destructive"]}>
					{#if tile.value === null}
						{$format.usd(tile.value)}
					{:else}
						<Hint text={$format.usd(tile.value)} hint={$format.usdExact(tile.value)} />
					{/if}
				</Card.Title>
			</Card.Header>
		</Card.Root>
{/each}
<p class="col-span-full text-xs text-muted-foreground">{$content.finance.note({ orders: finance.ordersCount })}</p>
