<script lang="ts">
	import { tz } from "@date-fns/tz";
	import { Popover } from "bits-ui";
	import { format as formatDate } from "date-fns";
	import { enUS, kk, ru } from "date-fns/locale";
	import { useIntlayer, useLocale } from "svelte-intlayer";
	import { type ActivityDay, buildCalendar } from "#lib/activity-calendar.js";

	/** A year of days as squares, the darker the busier (GitHub's contribution graph). */
	let {
		days,
		describe,
		now = new Date(),
	}: {
		days: ActivityDay[];
		/** The lines of a day's popover, under its date. */
		describe: (day: string, value: number) => string[];
		now?: Date;
	} = $props();

	const content = useIntlayer("charts");
	const { locale } = useLocale();

	const weeks = $derived(buildCalendar(days, now));
	const dateLocale = $derived({ ru, kk }[$locale as "ru" | "kk"] ?? enUS);
	const label = (day: string, pattern: string) =>
		formatDate(new Date(day), pattern, { in: tz("UTC"), locale: dateLocale });
	/** The month's name over the first week that starts in it. */
	const monthOf = (index: number) => {
		const month = (at: number) => {
			const day = weeks[at]?.find(Boolean)?.day;
			return day ? label(day, "LLL") : "";
		};
		// The window's first month may hold one week: its name would run into the next.
		if (index === 0 && month(0) !== month(1)) return "";
		return month(index) === month(index - 1) ? "" : month(index);
	};
	const fill = (level: number) =>
		level === 0
			? "var(--muted)"
			: `color-mix(in oklch, var(--chart-1) ${level * 25}%, var(--muted))`;
</script>

<div class="grid gap-2">
	<!-- A column per week under its month, a row per weekday; narrow screens scroll. -->
	<div class="overflow-x-auto p-1">
		<div
			class="grid min-w-3xl grid-flow-col grid-cols-[auto] grid-rows-[repeat(8,auto)] items-center gap-0.5 text-xs leading-none text-muted-foreground [grid-auto-columns:minmax(0,1fr)]"
		>
			<span></span>
			<!-- Any week in the middle is full: it names the rows. -->
			{#each weeks[1] ?? [] as cell, weekday (weekday)}
				<span class="mr-1">{cell && weekday % 2 === 0 ? label(cell.day, "EEEEEE") : ""}</span>
			{/each}
			{#each weeks as week, index (index)}
				<span class="w-0 pb-1 whitespace-nowrap">{monthOf(index)}</span>
				{#each week as cell, weekday (weekday)}
				{#if cell}
					{@const date = label(cell.day, "d MMMM yyyy")}
					{@const lines = describe(cell.day, cell.value)}
					<Popover.Root>
						<Popover.Trigger
							openOnHover
							tabindex={cell.value ? 0 : -1}
							openDelay={100}
							closeDelay={50}
							aria-label={[date, ...lines].join(", ")}
							class="aspect-square w-full cursor-pointer rounded-sm border border-foreground/10 transition-transform hover:scale-125 hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:border-foreground motion-reduce:transition-none"
							style="background-color: {fill(cell.level)}"
						/>
						<Popover.Portal>
							<Popover.Content
								side="top"
								sideOffset={6}
								class="z-50 rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"
								onOpenAutoFocus={(event) => event.preventDefault()}
							>
								<p class="font-medium">{date}</p>
								{#each lines as line (line)}
									<p class="text-muted-foreground">{line}</p>
								{/each}
							</Popover.Content>
						</Popover.Portal>
					</Popover.Root>
				{:else}
					<span></span>
				{/if}
			{/each}
		{/each}
		</div>
	</div>
	<div class="flex items-center gap-1 text-xs text-muted-foreground">
		<span class="mr-1">{$content.less.value}</span>
		{#each [0, 1, 2, 3, 4] as level (level)}
			<span class="size-4 rounded-sm border border-foreground/10" style:background-color={fill(level)}></span>
		{/each}
		<span class="ml-1">{$content.more.value}</span>
	</div>
</div>
