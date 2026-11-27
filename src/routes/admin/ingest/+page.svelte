<script lang="ts">
	import { enhance } from '$app/forms';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state<string | null>(null);

	const fmt = (iso: string | null) =>
		iso ? new Date(iso.replace(' ', 'T')).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'date unknown';

	// The paste form opens when a fetch asked for it, with the link prefilled.
	const pasteOpen = $derived(!!form?.needsPaste);
	const pasteUrl = $derived(form?.needsPaste ? (form.url ?? '') : '');

	// Keep the "busy" label tied to the form that is submitting.
	function track(name: string) {
		return () => {
			busy = name;
			return async ({ update }: { update: () => Promise<void> }) => {
				await update();
				busy = null;
			};
		};
	}
</script>

<svelte:head>
	<title>Ingest · Admin · The Balaam Files</title>
</svelte:head>

<main class="mx-auto max-w-5xl px-6 py-8">
	<h1 class="font-display text-3xl font-semibold">Ingest stories</h1>
	<p class="text-muted-foreground mt-1 max-w-2xl text-sm">
		Paste a link. The server fetches the page and holds its text in memory only, then opens a
		draft for review. Nothing from the article body is stored. One link is one story; the same
		link can't be added twice.
	</p>

	<form method="POST" action="?/submitUrl" class="mt-6 flex flex-wrap items-start gap-3" use:enhance={track('url')}>
		<div class="min-w-64 flex-1">
			<label for="url" class="sr-only">Article link</label>
			<Input
				id="url"
				name="url"
				type="url"
				placeholder="https://www.monitor.co.ug/..."
				required
				value={form?.action === 'submitUrl' ? (form.url ?? '') : ''}
			/>
		</div>
		<Button type="submit" disabled={busy === 'url'}>{busy === 'url' ? 'Fetching…' : 'Fetch story'}</Button>
	</form>

	{#if form?.message}
		<div role="alert" class="mt-3 text-sm text-destructive">
			<p>{form.message}</p>
			{#if form.existingId}
				<a href="/admin/stories/{form.existingId}" class="mt-1 inline-block text-primary underline underline-offset-2">
					Open the existing story
				</a>
			{/if}
		</div>
	{/if}

	<details class="mt-6 rounded-md border bg-card p-4" open={pasteOpen}>
		<summary class="cursor-pointer text-sm font-medium">Paste the text instead (paywalled or blocked pages)</summary>
		<form method="POST" action="?/submitPaste" class="mt-4 space-y-3" use:enhance={track('paste')}>
			<div class="grid gap-3 sm:grid-cols-2">
				<div class="space-y-1.5 sm:col-span-2">
					<label for="p-url" class="text-sm">Article link (shown to readers as the source)</label>
					<Input id="p-url" name="url" type="url" required value={pasteUrl} />
				</div>
				<div class="space-y-1.5">
					<label for="p-title" class="text-sm">Headline (optional)</label>
					<Input id="p-title" name="title" />
				</div>
				<div class="space-y-1.5">
					<label for="p-outlet" class="text-sm">Outlet (optional)</label>
					<Input id="p-outlet" name="outlet" />
				</div>
				<div class="space-y-1.5">
					<label for="p-date" class="text-sm">Published (optional)</label>
					<Input id="p-date" name="publishedAt" type="date" />
				</div>
			</div>
			<div class="space-y-1.5">
				<label for="p-text" class="text-sm">Article text (kept in memory only, never stored)</label>
				<textarea id="p-text" name="text" rows="8" required class="w-full rounded-md border border-input bg-background p-2 text-sm"></textarea>
			</div>
			<Button type="submit" disabled={busy === 'paste'}>{busy === 'paste' ? 'Saving…' : 'Use pasted text'}</Button>
		</form>
	</details>

	<section class="mt-10" aria-labelledby="drafts-h">
		<h2 id="drafts-h" class="mb-3 text-sm tracking-wide text-muted-foreground uppercase">
			Drafts awaiting review ({data.drafts.length})
		</h2>
		{#if data.drafts.length === 0}
			<p class="text-sm text-muted-foreground">No drafts.</p>
		{:else}
			<ul class="space-y-2">
				{#each data.drafts as s (s.id)}
					<li>
						<a href="/admin/stories/{s.id}" class="block rounded-md border bg-card p-4 hover:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
							<span class="flex flex-wrap items-center gap-2">
								<Badge variant="secondary">draft</Badge>
								{#if s.missing > 0}
									<Badge variant="outline">{s.missing} missing for publishing</Badge>
								{:else}
									<Badge variant="outline">ready to approve</Badge>
								{/if}
								{#if !s.hasText}
									<Badge variant="outline">text expired</Badge>
								{/if}
								<span class="ml-auto text-xs text-muted-foreground">added {fmt(s.created)}</span>
							</span>
							<span class="mt-2 block font-display text-lg leading-snug">{s.title}</span>
							<span class="block text-sm break-all text-muted-foreground">{s.outlet || 'outlet unknown'} · {s.url}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if data.districtReview.length > 0}
		<section class="mt-10" aria-labelledby="review-h">
			<h2 id="review-h" class="mb-1 text-sm tracking-wide text-muted-foreground uppercase">
				Needs a main district ({data.districtReview.length})
			</h2>
			<p class="mb-3 max-w-2xl text-sm text-muted-foreground">
				These published stories list several districts without being marked as a roundup, so each is counted in all of them. Open one, pick the
				main district (the others move to “Also named”), or tick “covers several districts”.
			</p>
			<ul class="divide-y rounded-md border">
				{#each data.districtReview as s (s.id)}
					<li class="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
						<Badge variant="outline">{s.districtCount} districts</Badge>
						<a href="/admin/stories/{s.id}" class="flex-1 hover:underline">{s.title}</a>
						<span class="text-xs text-muted-foreground">{s.outlet || 'outlet unknown'}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="mt-10" aria-labelledby="recent-h">
		<h2 id="recent-h" class="mb-3 text-sm tracking-wide text-muted-foreground uppercase">Recently published or retracted</h2>
		{#if data.recent.length === 0}
			<p class="text-sm text-muted-foreground">Nothing yet.</p>
		{:else}
			<ul class="divide-y rounded-md border">
				{#each data.recent as s (s.id)}
					<li class="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
						<Badge variant={s.state === 'published' ? 'default' : 'outline'}>{s.state}</Badge>
						<a href="/admin/stories/{s.id}" class="flex-1 hover:underline">{s.title}</a>
						<span class="text-xs text-muted-foreground">{fmt(s.updated)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</main>
