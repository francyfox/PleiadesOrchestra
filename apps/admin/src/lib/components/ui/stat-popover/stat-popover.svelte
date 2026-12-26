<script lang="ts">
	import { Popover } from "bits-ui";
	import type { Component, Snippet } from "svelte";

	/** An icon with a number; a click (or Enter) opens what the number means. */
	let {
		icon: Icon,
		value,
		label,
		children,
	}: {
		icon: Component<{ class?: string }>;
		value: number;
		/** The button's accessible name. */
		label: string;
		children: Snippet;
	} = $props();
</script>

<Popover.Root>
	<Popover.Trigger
		aria-label={label}
		class="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
	>
		<Icon class="size-5 text-muted-foreground" />
		<span class="font-medium">{value}</span>
	</Popover.Trigger>
	<Popover.Portal>
		<Popover.Content
			sideOffset={6}
			class="z-50 max-w-72 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-md"
		>
			{@render children()}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
