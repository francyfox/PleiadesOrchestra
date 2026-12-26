<script lang="ts">
	import type { HTMLAttributes } from "svelte/elements";
	import { cn, type WithElementRef } from "#lib/utils.js";

	/** The scrolling middle of a tall dialog: header and footer stay put. */
	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<!-- The padding keeps focus rings and input shadows from being cut by the scroll box. -->
<div
	bind:this={ref}
	data-slot="dialog-body"
	class={cn("-mx-2 flex min-h-0 flex-col gap-3 overflow-y-auto px-2 py-1 [&>*]:shrink-0", className)}
	{...restProps}
>
	{@render children?.()}
</div>
