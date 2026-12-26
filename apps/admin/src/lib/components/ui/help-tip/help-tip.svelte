<script lang="ts">
	import CircleHelpIcon from "@lucide/svelte/icons/circle-help";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";

	/** A "?" button whose tooltip (hover or keyboard focus) is the explanation of the field beside it. */
	let { text }: { text: string } = $props();
</script>

<Tooltip.Root disableCloseOnTriggerClick>
	<Tooltip.Trigger type="button" aria-label={text} class="inline-flex cursor-help rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
		<CircleHelpIcon class="size-4" />
	</Tooltip.Trigger>
	<Tooltip.Content class="max-w-72">{text}</Tooltip.Content>
</Tooltip.Root>
