<script lang="ts">
	import PlusIcon from "@lucide/svelte/icons/plus";
	import { CreateChannelForm } from "admin-api/forms";
	import { useIntlayer } from "svelte-intlayer";
	import { channelActions, channelOverrides } from "#lib/actions.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import ChannelFields from "./channel-fields.svelte";
	import { useChannelEnhance } from "./use-channel-enhance";

	/** The "+ Add" button of the channels page and the dialog with the new-channel form. */
	const content = useIntlayer("channels");
	const common = useIntlayer("common");

	let open = $state(false);
	const submitted = useChannelEnhance(
		channelActions.create,
		undefined,
		() => {
			open = false;
		},
		CreateChannelForm,
		channelOverrides,
	);
	const errors = submitted.errors;
</script>

<Button onclick={() => (open = true)}>
	<PlusIcon class="size-4" />
	{$common.add.value}
</Button>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{$content.create.title.value}</Dialog.Title>
			<Dialog.Description>{$content.create.hint.value}</Dialog.Description>
		</Dialog.Header>
		<form use:submitted novalidate class="flex min-h-0 flex-col gap-3">
			<Dialog.Body>
				<ChannelFields id="create" errors={$errors} />
			</Dialog.Body>
			<Dialog.Footer>
				<Button variant="ghost" type="button" onclick={() => (open = false)}>{$common.cancel.value}</Button>
				<Button type="submit">{$common.create.value}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
