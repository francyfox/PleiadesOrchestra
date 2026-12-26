<script lang="ts">
	import BanIcon from "@lucide/svelte/icons/ban";
	import ClockIcon from "@lucide/svelte/icons/clock";
	import GhostIcon from "@lucide/svelte/icons/hat-glasses";
	import { useIntlayer } from "svelte-intlayer";
	import type { Stats } from "#lib/api-types.js";
	import CompactNumber from "#lib/components/compact-number.svelte";
	import * as Card from "#lib/components/ui/card/index.js";
	import StatPopover from "#lib/components/ui/stat-popover/stat-popover.svelte";
	import { resolve } from "$app/paths";

	let { visitors }: { visitors: Stats["visitors"] } = $props();

	const content = useIntlayer("dashboard");

	const pending = $derived(
		String($content.pendingLink({ count: visitors.pending })),
	);
	const blocked = $derived(
		String($content.blocked({ count: visitors.blocked })),
	);
	const anonymous = $derived(
		String($content.anonymous({ count: visitors.anonymous })),
	);
</script>

<Card.Root size="sm" class="col-span-full">
	<Card.Content class="flex-row flex-wrap items-center gap-x-4 gap-y-1">
		<span>{$content.visitors.value} <strong class="text-xl"><CompactNumber value={visitors.total} /></strong></span>
		<span class="flex items-center gap-1">
			<StatPopover icon={ClockIcon} value={visitors.pending} label={pending}>
				<a class="underline underline-offset-4" href={resolve("visitors?status=pending")}>{pending}</a>
			</StatPopover>
			<StatPopover icon={BanIcon} value={visitors.blocked} label={blocked}>
				<a class="underline underline-offset-4" href={resolve("visitors?status=blocked")}>{blocked}</a>
			</StatPopover>
			<StatPopover icon={GhostIcon} value={visitors.anonymous} label={anonymous}>{anonymous}</StatPopover>
		</span>
	</Card.Content>
</Card.Root>
