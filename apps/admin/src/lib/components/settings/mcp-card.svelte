<script lang="ts">
	import { useIntlayer } from "svelte-intlayer";
	import { mcpActions } from "#lib/actions.js";
	import CodeBlock from "#lib/components/code-block.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Tabs from "#lib/components/ui/tabs/index.js";
	import { useActionEnhance } from "#lib/components/use-action-enhance.js";
	import { MCP_CLIENTS, MCP_TARGET, mcpCommands } from "#lib/mcp-connect.js";

	/** `/preferences` (staff) and `/settings` (`customer`: own sites only): a 30-day key for the panel's MCP server and the snippet for each client. Shown once, kept only in this component. */
	let { customer = false }: { customer?: boolean } = $props();
	const content = useIntlayer("settings");
	let issued = $state<{ key: string; expiresAt: number }>();
	const generate = useActionEnhance({
		run: mcpActions.issueKey,
		quietSuccess: () => true,
		onSuccess: (data) => {
			issued = data as { key: string; expiresAt: number };
		},
		errorText: (code) =>
			code === "not_found" ? $content.mcp.off.value : undefined,
	});
	const commands = $derived(
		issued
			? mcpCommands(`${location.origin}/api/mcp-server`, issued.key)
			: undefined,
	);
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{$content.mcp.title.value}</Card.Title>
		<Card.Description>{(customer ? $content.mcp.descriptionCustomer : $content.mcp.description).value}</Card.Description>
	</Card.Header>
	<Card.Content class="grid gap-4">
		<form use:generate>
			<Button type="submit" variant={issued ? "outline" : "default"}>
				{issued ? $content.mcp.regenerate.value : $content.mcp.generate.value}
			</Button>
		</form>
		{#if issued && commands}
			<p class="text-muted-foreground text-xs">
				{$content.mcp.once({ date: new Date(issued.expiresAt).toLocaleDateString() }).value}
			</p>
			<Tabs.Root value="claude">
				<Tabs.List>
					{#each MCP_CLIENTS as client (client)}
						<Tabs.Trigger value={client}>{$content.mcp.clients[client].value}</Tabs.Trigger>
					{/each}
				</Tabs.List>
				{#each MCP_CLIENTS as client (client)}
					<Tabs.Content value={client} class="grid gap-1">
						<span class="text-muted-foreground text-xs">{MCP_TARGET[client]}</span>
						<CodeBlock code={commands[client]} lang="bash" label={$content.mcp.clients[client].value} />
					</Tabs.Content>
				{/each}
			</Tabs.Root>
		{/if}
	</Card.Content>
</Card.Root>
