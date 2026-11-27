<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import type { LayoutProps } from './$types';

	// Same text as STORIES_NOT_READY in #lib/server/stories.ts (server modules can't be imported here).
	const STORIES_NOT_READY =
		'PocketBase has not applied the stories migration yet. Restart PocketBase (it applies 1763400150_stories.js and 1763400160_story_media_dates.js; your data is backed up).';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if data.admin}
	<header class="border-b">
		<div class="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
			<a href="/admin" class="font-display text-lg">Balaam Files · Admin</a>
			<nav class="flex flex-1 gap-4 text-sm" aria-label="Admin">
				<a href="/admin" class="hover:text-primary">Dashboard</a>
				<a href="/admin/ingest" class="hover:text-primary">Ingest</a>
				<a href="/" class="text-muted-foreground hover:text-primary">View public site</a>
			</nav>
			<span class="text-muted-foreground text-sm">{data.admin.email}</span>
			<form method="POST" action="/admin/logout">
				<Button type="submit" variant="outline" size="sm">Log out</Button>
			</form>
		</div>
	</header>
{/if}

{#if data.admin && !data.storiesReady}
	<div role="alert" class="border-b border-destructive/40 bg-destructive/10">
		<p class="mx-auto max-w-5xl px-6 py-3 text-sm text-destructive">{STORIES_NOT_READY}</p>
	</div>
{/if}

{@render children()}
