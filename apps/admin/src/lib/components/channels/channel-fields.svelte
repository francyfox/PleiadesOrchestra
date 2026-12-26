<script lang="ts">
	import { useIntlayer } from "svelte-intlayer";
	import type { Channel } from "#lib/api-types.js";
	import FormField from "#lib/components/form-field.svelte";
	import * as Accordion from "#lib/components/ui/accordion/index.js";
	import { HelpTip } from "#lib/components/ui/help-tip/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Switch } from "#lib/components/ui/switch/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import type { FieldError } from "#lib/forms/field-errors.js";
	import { useFieldErrorText } from "#lib/forms/use-field-error-text.js";
	import { isStaff } from "#lib/guards.js";
	import { page } from "$app/state";
	import AccessModeSelect from "./access-mode-select.svelte";
	import ChannelLimitsFields from "./channel-limits-fields.svelte";
	import IntentSetsField from "./intent-sets-field.svelte";

	/** The fields of the create (no `channel`) and edit dialogs, in accordion sections. */
	let {
		id,
		channel,
		errors,
	}: {
		id: string;
		channel?: Channel;
		errors: Record<string, FieldError> | undefined;
	} = $props();

	const content = useIntlayer("channels");
	const errorText = useFieldErrorText();
	const staff = $derived(isStaff(page.data.admin?.level ?? 200));
	const web = $derived(!channel || channel.kind === "web");

	let section = $state("main");
	/** A section with an invalid field opens by itself: its message would be hidden otherwise. */
	$effect(() => {
		const names = Object.keys(errors ?? {});
		if (names.length === 0) return;
		const limits = ["expiresAt", "spendLimits"];
		section = names.every((name) => limits.includes(name)) ? "limits" : "main";
	});

	// Closed sections stay in the DOM (`forceMount`): their inputs must still be sent.
	const body = (name: string) =>
		section === name ? "grid gap-3 px-1" : "hidden";
</script>

<Accordion.Root type="single" bind:value={section}>
	<Accordion.Item value="main">
		<Accordion.Trigger>{$content.sections.main.value}</Accordion.Trigger>
		<Accordion.Content forceMount class={body("main")}>
			<FormField id="{id}-name" name="name" label={$content.create.name.value} required={!channel} value={channel?.name} error={$errorText(errors?.name)} />
			<div class="grid gap-2">
				<Label for="{id}-access">{$content.columns.access.value}</Label>
				<AccessModeSelect id="{id}-access" value={channel?.accessMode} />
			</div>
			{#if web}
				<FormField id="{id}-catalog-language" name="catalogLanguage" label={$content.catalogLanguage.value} help={$content.catalogLanguageHint.value} placeholder="en" value={channel?.catalogLanguage ?? "en"} error={$errorText(errors?.catalogLanguage)} />
				<div class="grid gap-2">
					<div class="flex items-center gap-1.5">
						<Label for="{id}-origins">{$content.allowedOrigins.value}</Label>
						<HelpTip text={$content.originsFormat.value} />
					</div>
					<Textarea id="{id}-origins" name="allowedOrigins" placeholder={"https://example.com\nhttp://localhost:5173"} value={channel?.allowedOrigins.join("\n") ?? ""} aria-invalid={!!errors?.allowedOrigins} />
					{#if errors?.allowedOrigins}<p class="text-xs text-destructive">{$content.originsFormat.value}</p>{/if}
				</div>
			{/if}
		</Accordion.Content>
	</Accordion.Item>
	{#if web}
		<Accordion.Item value="behaviour">
			<Accordion.Trigger>{$content.sections.behaviour.value}</Accordion.Trigger>
			<Accordion.Content forceMount class={body("behaviour")}>
				<IntentSetsField selected={channel?.intentSets} />
				{#if channel}
					<!-- Off sends no input at all: the marker says the switch was on the form. -->
					<input type="hidden" name="severalTasksShown" value="1" />
					<div class="flex items-center gap-2">
						<Switch id="{id}-several-tasks" name="severalTasks" checked={channel.severalTasks} />
						<Label for="{id}-several-tasks">{$content.severalTasks.label.value}</Label>
						<HelpTip text={$content.severalTasks.hint.value} />
					</div>
				{/if}
			</Accordion.Content>
		</Accordion.Item>
	{/if}
	{#if staff}
		<Accordion.Item value="limits">
			<Accordion.Trigger>{$content.sections.limits.value}</Accordion.Trigger>
			<Accordion.Content forceMount class={body("limits")}>
				<ChannelLimitsFields {id} expiresAt={channel?.expiresAt} limits={channel?.spendLimits} expiresError={$errorText(errors?.expiresAt)} limitsError={$errorText(errors?.spendLimits)} />
			</Accordion.Content>
		</Accordion.Item>
	{/if}
</Accordion.Root>
