<script lang="ts">
	import PlusIcon from "@lucide/svelte/icons/plus";
	import TrashIcon from "@lucide/svelte/icons/trash-2";
	import { useIntlayer } from "svelte-intlayer";
	import type { Channel } from "#lib/api-types.js";
	import FormField from "#lib/components/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { FieldError } from "#lib/components/ui/field-error/index.js";
	import { HelpTip } from "#lib/components/ui/help-tip/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { useFormat } from "#lib/i18n/use-format.js";

	/** Staff-only end date and spend limits of a channel; `id` prefixes the input ids. */
	let {
		id,
		expiresAt = null,
		limits = [],
		expiresError,
		limitsError,
	}: {
		id: string;
		expiresAt?: number | null;
		limits?: Channel["spendLimits"];
		expiresError?: string;
		limitsError?: string;
	} = $props();

	const content = useIntlayer("channels");
	const format = useFormat();

	interface Row {
		key: number;
		usd: number | string;
		unit: "forever" | "hours" | "days";
		every: number;
		per: "channel" | "visitor";
		spentUsd?: number;
	}

	// Read once: the dialog remounts the form per channel.
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(
		limits.map(({ usd, everyHours, perVisitor, spentUsd }, key) => {
			const days = everyHours !== null && everyHours % 24 === 0;
			return {
				key,
				usd,
				spentUsd,
				per: perVisitor ? "visitor" : "channel",
				unit: everyHours === null ? "forever" : days ? "days" : "hours",
				every: everyHours === null ? 1 : days ? everyHours / 24 : everyHours,
			};
		}),
	);
	let nextKey = $derived(Math.max(-1, ...rows.map((row) => row.key)) + 1);

	/** `yyyy-mm-dd` of a timestamp in local time, as a date input wants it. */
	const day = (at: number | null) =>
		at === null ? "" : new Date(at).toLocaleDateString("sv-SE");
</script>

<input type="hidden" name="limitsShown" value="1" />
<FormField id="{id}-expires" name="expiresOn" type="date" label={$content.limits.expires.value} help={$content.limits.expiresHint.value} value={day(expiresAt)} error={expiresError} />

<div class="grid gap-2">
	<div class="flex items-center gap-1.5">
		<span class="text-sm font-medium">{$content.limits.spend.value}</span>
		<HelpTip text={$content.limits.hint.value} />
	</div>
	{#each rows as row, i (row.key)}
		<div class="grid gap-1">
			<div class="flex flex-wrap items-center gap-2">
				<span aria-hidden="true">$</span>
				<Input type="number" name="limitUsd" min={0} step="any" required bind:value={row.usd} aria-label={$content.limits.amount.value} class="min-w-0 flex-1" />
				<select name="limitUnit" bind:value={row.unit} aria-label={$content.limits.period.value} class="h-9 rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring">
					<option value="forever">{$content.limits.forever.value}</option>
					<option value="hours">{$content.limits.everyHours.value}</option>
					<option value="days">{$content.limits.everyDays.value}</option>
				</select>
				<!-- Kept in the form for "all time" too: the three lists must stay the same length. -->
				<Input type={row.unit === "forever" ? "hidden" : "number"} name="limitEvery" min={1} step={1} bind:value={row.every} aria-label={$content.limits.every.value} class="w-20" />
				<select name="limitPer" bind:value={row.per} aria-label={$content.limits.who.value} class="h-9 rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring">
					<option value="channel">{$content.limits.wholeChannel.value}</option>
					<option value="visitor">{$content.limits.perVisitor.value}</option>
				</select>
				<Button type="button" variant="ghost" size="icon" aria-label={$content.limits.remove.value} onclick={() => rows.splice(i, 1)}>
					<TrashIcon class="size-4" />
				</Button>
			</div>
			{#if row.spentUsd !== undefined}
				<p class="text-xs text-muted-foreground">{$content.limits.spent({ spent: $format.usd(row.spentUsd) })}</p>
			{/if}
		</div>
	{/each}
	{#if limitsError}<FieldError>{$content.limits.invalid.value}</FieldError>{/if}
	<Button type="button" variant="outline" size="sm" class="justify-self-start" disabled={rows.length >= 10} onclick={() => rows.push({ key: nextKey, usd: "", unit: "forever", every: 1, per: "channel" })}>
		<PlusIcon class="size-4" />
		{$content.limits.add.value}
	</Button>
</div>
