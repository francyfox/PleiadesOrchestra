<script lang="ts">
	import { UserRegisterForm } from "admin-api/forms";
	import { useIntlayer, useLocale } from "svelte-intlayer";
	import { authActions, registerOverrides } from "#lib/actions.js";
	import {
		authErrorText,
		useAuthForm,
	} from "#lib/components/auth/auth-form.svelte.js";
	import ResendMail from "#lib/components/auth/resend-mail.svelte";
	import FormField from "#lib/components/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { FieldError } from "#lib/components/ui/field-error/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { TimeZoneSelect } from "#lib/components/ui/time-zone-select/index.js";
	import { useFieldErrorText } from "#lib/forms/use-field-error-text.js";
	import { keepRedirect } from "#lib/guards.js";
	import { browserTimeZone } from "#lib/i18n/time-zone.js";
	import { legalLinks } from "#lib/legal-links.js";
	import { resolve } from "$app/paths";
	import { page } from "$app/state";

	const content = useIntlayer("auth");
	const { locale } = useLocale();
	const form = useAuthForm(authActions.userRegister, undefined, {
		schema: UserRegisterForm,
		overrides: registerOverrides,
	});
	const errorText = useFieldErrorText();
	let zone = $state(browserTimeZone());
	const links = $derived(legalLinks($locale));
	const acceptError = $derived($errorText(form.errors?.acceptPolicy));
	const error = $derived(
		form.failure ? authErrorText($content.errors, form.failure) : null,
	);
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{$content.register.title.value}</Card.Title>
		<Card.Description>{$content.register.subtitle.value}</Card.Description>
	</Card.Header>
	<Card.Content class="grid gap-4">
		{#if form.done}
			<p class="text-sm">{$content.register.sent({ email: form.email })}</p>
			<ResendMail email={form.email} />
		{:else}
			<form onsubmit={form.submit} oninput={form.clear} novalidate class="grid gap-4">
				<input type="hidden" name="locale" value={$locale} />
				<FormField id="name" label={$content.fields.name.value} autocomplete="name" />
				<FormField id="email" label={$content.fields.email.value} type="email" autocomplete="email" required error={$errorText(form.errors?.email)} />
				<FormField id="password" label={$content.fields.password.value} type="password" autocomplete="new-password" required error={$errorText(form.errors?.password)} />
				<div class="grid gap-2">
					<Label>{$content.fields.timeZone.value}</Label>
					<TimeZoneSelect bind:value={zone} name="timeZone" ariaLabel={$content.fields.timeZone.value} searchPlaceholder={$content.fields.timeZoneSearch.value} emptyText={$content.fields.timeZoneEmpty.value} class="w-full" />
				</div>
				<div class="grid gap-2">
					<div class="flex items-start gap-2">
						<Checkbox id="acceptPolicy" name="acceptPolicy" class="mt-0.5" aria-required="true" aria-invalid={!!acceptError} aria-describedby={acceptError ? "acceptPolicy-error" : undefined} onCheckedChange={() => form.clearField("acceptPolicy")} />
						<Label for="acceptPolicy" required class="block leading-snug">
							{$content.register.accept.before.value}
							<a href={links.terms} target="_blank" rel="noopener noreferrer" class="underline underline-offset-4">{$content.register.accept.terms.value}</a>
							{$content.register.accept.and.value}
							<a href={links.privacy} target="_blank" rel="noopener noreferrer" class="underline underline-offset-4">{$content.register.accept.privacy.value}</a>
							{$content.register.accept.after.value}
						</Label>
					</div>
					{#if acceptError}<FieldError id="acceptPolicy-error">{acceptError}</FieldError>{/if}
				</div>
				{#if error}
					<p class="text-sm text-destructive">{error}</p>
				{/if}
				<Button type="submit" class="w-full" disabled={form.pending}>{$content.register.submit.value}</Button>
			</form>
		{/if}
		<a href={resolve(`user/login${keepRedirect(page.url)}`)} class="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">{$content.register.hasAccount.value}</a>
	</Card.Content>
</Card.Root>
