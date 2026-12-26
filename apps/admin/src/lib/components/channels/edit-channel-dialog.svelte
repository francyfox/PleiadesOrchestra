<script lang="ts">
	import { UpdateChannelForm } from "admin-api/forms";
	import { useIntlayer } from "svelte-intlayer";
	import { channelActions, channelOverrides } from "#lib/actions.js";
	import type { Channel } from "#lib/api-types.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import ChannelFields from "./channel-fields.svelte";
	import { useChannelEnhance } from "./use-channel-enhance";

	/** Open while `channel` is set; `onClose` clears it. */
	let { channel, onClose }: { channel: Channel | null; onClose: () => void } =
		$props();

	const content = useIntlayer("channels");
	const common = useIntlayer("common");
	const submitted = useChannelEnhance(
		channelActions.update,
		() => onClose(),
		undefined,
		UpdateChannelForm,
		channelOverrides,
	);
	const errors = submitted.errors;
</script>

<Dialog.Root open={channel !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
	<Dialog.Content>
		{#if channel}
			<Dialog.Header><Dialog.Title>{$content.editTitle({ name: channel.name })}</Dialog.Title></Dialog.Header>
			<form use:submitted novalidate class="flex min-h-0 flex-col gap-3">
				<input type="hidden" name="id" value={channel.id} />
				<Dialog.Body>
					{#key channel.id}
						<ChannelFields id="edit" {channel} errors={$errors} />
					{/key}
				</Dialog.Body>
				<Dialog.Footer>
					<Button variant="ghost" type="button" onclick={onClose}>{$common.cancel.value}</Button>
					<Button type="submit">{$common.save.value}</Button>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
