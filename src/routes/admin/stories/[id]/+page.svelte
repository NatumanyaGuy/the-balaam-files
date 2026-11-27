<!--
	Review one story: extract with AI, edit every field, then Approve (publish), Save draft or
	Reject (deletes the draft). Published stories can be retracted. The server re-checks the
	publish rule and the wording on every submit; this page only mirrors it for convenience.
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import XIcon from '@lucide/svelte/icons/x';
	import TagChip from '#lib/components/tag-chip.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Command from '#lib/components/ui/command/index.js';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { PUBLISH_MESSAGES, needsDistrictReview, publishProblems, sentences } from '#lib/stories/rules.ts';
	import { TAGS, TAG_INFO, type StoryTag } from '#lib/stories/tags.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Editable copies. They reset whenever the server sends a new version of the story
	// (after Extract or Save), and keep the admin's edits when a submit fails.
	let title = $derived(data.story.title);
	let outlet = $derived(data.story.outlet);
	let publishedAt = $derived(data.story.published_at);
	let summary = $derived(data.story.summary);
	let sourceType = $derived(data.story.source_type);
	let originalUrl = $derived(data.story.original_url);
	let imageUrl = $derived(data.story.image_url);
	let actionDate = $derived(data.story.action_date);
	// Reset whenever the URL changes, so a fixed link gets another try.
	let imageFailedFor = $state<string | null>(null);
	const imageBroken = $derived(imageFailedFor !== null && imageFailedFor === imageUrl);
	const actionAfterPublication = $derived(!!actionDate && !!publishedAt && actionDate > publishedAt);
	// Districts the story counts in (one, or several for a roundup) and districts it only names.
	let selected = $derived<string[]>([...data.story.districts]);
	let mentioned = $derived<string[]>([...data.story.mentioned_districts]);
	let isRoundup = $derived(data.story.is_roundup);
	let tags = $derived<string[]>([...data.story.tags]);
	let query = $state('');
	let mentionedQuery = $state('');
	let busy = $state<string | null>(null);

	const districtById = $derived(new Map(data.districts.map((d) => [d.id, d])));
	const missing = $derived(publishProblems({ url: data.story.url, summary, districts: selected, is_roundup: isRoundup, tags }));
	const needsReview = $derived(needsDistrictReview({ districts: selected, is_roundup: isRoundup }));
	const sentenceCount = $derived(sentences(summary).length);
	const isDraft = $derived(data.story.state === 'draft');

	const extract = $derived(
		form?.action === 'extract' && 'warnings' in form && form.warnings && form.matches
			? { warnings: form.warnings, matches: form.matches, truncated: !!form.truncated }
			: null
	);
	const warnings = $derived.by(() => {
		const seen = new Set<string>();
		return [...(extract?.warnings ?? []), ...data.liveWarnings].filter((w) => {
			if (seen.has(w.message)) return false;
			seen.add(w.message);
			return true;
		});
	});

	const SOURCE_TYPES = [
		['independent_news', 'Independent news'],
		['ministry', 'Ministry statement'],
		['syndicated', 'Syndicated or copied'],
		['opinion_analysis', 'Opinion or analysis']
	] as const;

	/** Count the story in this district. Without the roundup box it replaces the main district, which moves to "Also named". */
	function addDistrict(id: string) {
		if (!selected.includes(id)) {
			if (isRoundup) selected = [...selected, id];
			else {
				mentioned = [...new Set([...mentioned, ...selected])].filter((d) => d !== id);
				selected = [id];
			}
		}
		mentioned = mentioned.filter((d) => d !== id);
		query = '';
	}
	function removeDistrict(id: string) {
		selected = selected.filter((d) => d !== id);
	}
	function addMentioned(id: string) {
		if (!mentioned.includes(id) && !selected.includes(id)) mentioned = [...mentioned, id];
		mentionedQuery = '';
	}
	function removeMentioned(id: string) {
		mentioned = mentioned.filter((d) => d !== id);
	}
	/** Turning the roundup box off keeps the first district as main and moves the rest to "Also named". */
	function setRoundup(on: boolean) {
		isRoundup = on;
		if (!on && selected.length > 1) {
			const [main, ...rest] = selected;
			selected = [main];
			mentioned = [...new Set([...mentioned, ...rest])];
		}
	}
	function toggleTag(t: StoryTag, on: boolean) {
		tags = on ? [...new Set([...tags, t])] : tags.filter((x) => x !== t);
	}

	function track(name: string, confirmText?: string) {
		return ({ cancel }: { cancel: () => void }) => {
			if (confirmText && !confirm(confirmText)) {
				cancel();
				return;
			}
			busy = name;
			return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
				await update({ reset: false });
				busy = null;
			};
		};
	}
</script>

{#snippet chips(ids: string[], label: string, empty: string, remove: (id: string) => void)}
	<ul class="flex flex-wrap gap-2" aria-label={label}>
		{#each ids as id (id)}
			<li class="inline-flex items-center gap-1 rounded-full border bg-secondary py-0.5 ps-3 pe-1 text-sm">
				{districtById.get(id)?.name ?? id}
				<button
					type="button"
					class="rounded-full p-1 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					onclick={() => remove(id)}
				>
					<XIcon class="size-3.5" aria-hidden="true" />
					<span class="sr-only">Remove {districtById.get(id)?.name ?? id}</span>
				</button>
			</li>
		{:else}
			<li class="text-sm text-muted-foreground">{empty}</li>
		{/each}
	</ul>
{/snippet}

{#snippet picker(label: string, placeholder: string, value: string, setValue: (v: string) => void, exclude: string[], add: (id: string) => void)}
	<Command.Root {label} class="rounded-md border" loop>
		<div class="px-2 pt-2">
			<Command.Input {placeholder} {value} oninput={(e: Event & { currentTarget: HTMLInputElement }) => setValue(e.currentTarget.value)} />
		</div>
		{#if value.trim()}
			<Command.List class="max-h-56 overflow-y-auto p-1">
				<Command.Empty>No district matches “{value.trim()}”.</Command.Empty>
				{#each data.districts.filter((d) => !exclude.includes(d.id)) as d (d.id)}
					<Command.Item value={d.name} onSelect={() => add(d.id)}>
						{d.name} <span class="ms-auto text-xs text-muted-foreground">{d.region}</span>
					</Command.Item>
				{/each}
			</Command.List>
		{/if}
	</Command.Root>
{/snippet}

<svelte:head>
	<title>Review · {data.story.title} · Admin · The Balaam Files</title>
</svelte:head>

<main class="mx-auto max-w-5xl px-6 py-8">
	<a href="/admin/ingest" class="text-sm text-muted-foreground hover:text-foreground">← All drafts</a>
	<div class="mt-3 flex flex-wrap items-center gap-2">
		<Badge variant={data.story.state === 'published' ? 'default' : data.story.state === 'draft' ? 'secondary' : 'outline'}>
			{data.story.state}
		</Badge>
		{#if data.story.legacy_id}<Badge variant="outline">migrated from an old article</Badge>{/if}
	</div>
	<h1 class="mt-2 font-display text-3xl font-semibold">Review story</h1>
	<p class="mt-1 text-sm break-all">
		<a href={data.story.url} target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline">
			{data.story.url}
			<ExternalLinkIcon class="size-3.5" aria-hidden="true" />
			<span class="sr-only">(opens in a new tab)</span>
		</a>
	</p>

	{#if form?.message}
		<p role={form && 'success' in form && form.success ? 'status' : 'alert'} class="mt-4 text-sm {form && 'success' in form && form.success ? 'text-foreground' : 'text-destructive'}">
			{form.message}
		</p>
	{/if}

	<!-- AI extraction and the in-memory text -->
	{#if isDraft}
		<section class="mt-6 rounded-md border bg-card p-4" aria-labelledby="ai-h">
			<h2 id="ai-h" class="text-sm font-medium">AI proposal</h2>
			{#if data.hasText}
				<p class="mt-1 text-sm text-muted-foreground">
					The article text is in memory. Extract fills the fields below with a proposal; you still review and approve.
				</p>
				<form method="POST" action="?/extract" class="mt-3" use:enhance={track('extract')}>
					<Button type="submit" size="sm" disabled={busy === 'extract'}>
						{busy === 'extract' ? 'Reading the story…' : data.story.summary ? 'Extract again' : 'Extract with AI'}
					</Button>
				</form>
			{:else}
				<p class="mt-1 text-sm text-muted-foreground">
					Text expired: fetch again or paste. The text is held in memory for 30 minutes and lost on restart.
				</p>
				<div class="mt-3 flex flex-wrap gap-2">
					<Button type="button" size="sm" disabled>Extract with AI</Button>
					<form method="POST" action="?/refetch" use:enhance={track('refetch')}>
						<Button type="submit" size="sm" variant="outline" disabled={busy === 'refetch'}>
							{busy === 'refetch' ? 'Fetching…' : 'Fetch again'}
						</Button>
					</form>
				</div>
				<details class="mt-3" open={!!(form && 'needsPaste' in form && form.needsPaste)}>
					<summary class="cursor-pointer text-sm text-primary">Paste the text for this link</summary>
					<form method="POST" action="?/paste" class="mt-3 space-y-2" use:enhance={track('paste')}>
						<label for="paste-text" class="sr-only">Article text</label>
						<textarea id="paste-text" name="text" rows="6" required class="w-full rounded-md border border-input bg-background p-2 text-sm"></textarea>
						<Button type="submit" size="sm" disabled={busy === 'paste'}>Use pasted text</Button>
					</form>
				</details>
			{/if}

			{#if extract?.truncated}
				<p class="mt-3 text-sm text-muted-foreground">The article was long; only its beginning was sent to the AI.</p>
			{/if}
			{#if extract && (extract.matches.suggestions.length > 0 || extract.matches.unmatched.length > 0)}
				<div class="mt-3 space-y-2 text-sm">
					{#each extract.matches.suggestions as s (s.name)}
						<p>
							“{s.name}” might be:
							{#each s.candidates as c (c.id)}
								<Button type="button" size="sm" variant="outline" class="ms-1" onclick={() => addDistrict(c.id)}>
									Add {c.label} ({c.confidence})
								</Button>
							{/each}
						</p>
					{/each}
					{#if extract.matches.unmatched.length > 0}
						<p class="text-muted-foreground">No district matched: {extract.matches.unmatched.join(', ')}.</p>
					{/if}
				</div>
			{/if}
		</section>
	{/if}

	{#if warnings.length > 0}
		<section class="mt-6" aria-labelledby="warn-h">
			<h2 id="warn-h" class="text-sm font-medium">Check before approving</h2>
			<ul class="mt-2 space-y-1 text-sm">
				{#each warnings as w (w.message)}
					<li class={w.severity === 'error' ? 'text-destructive' : 'text-muted-foreground'}>
						<span class="font-medium">{w.severity === 'error' ? 'Blocks publishing:' : 'Warning:'}</span>
						{w.message}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<form method="POST" action="?/save" class="mt-8 grid gap-6 lg:grid-cols-[1fr_18rem]" use:enhance={track('save')}>
		<div class="space-y-5">
			<div class="space-y-1.5">
				<label for="f-title" class="text-sm font-medium">Title</label>
				<Input id="f-title" name="title" required maxlength={400} value={title} oninput={(e) => (title = e.currentTarget.value)} />
			</div>
			<div class="grid gap-4 sm:grid-cols-3">
				<div class="space-y-1.5">
					<label for="f-outlet" class="text-sm font-medium">Outlet</label>
					<Input id="f-outlet" name="outlet" maxlength={120} value={outlet} oninput={(e) => (outlet = e.currentTarget.value)} />
				</div>
				<div class="space-y-1.5">
					<label for="f-date" class="text-sm font-medium">Published</label>
					<Input id="f-date" name="published_at" type="date" value={publishedAt} oninput={(e) => (publishedAt = e.currentTarget.value)} />
				</div>
				<div class="space-y-1.5">
					<label for="f-source" class="text-sm font-medium">Source type</label>
					<select
						id="f-source"
						name="source_type"
						class="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
						value={sourceType}
						onchange={(e) => (sourceType = e.currentTarget.value)}
					>
						{#each SOURCE_TYPES as [value, label] (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
				</div>
			</div>
			<div class="space-y-1.5">
				<label for="f-action" class="text-sm font-medium">Action date (when the visit or action happened)</label>
				<Input id="f-action" name="action_date" type="date" class="max-w-56" value={actionDate} oninput={(e) => (actionDate = e.currentTarget.value)} />
				<p class="text-xs text-muted-foreground">
					Leave empty if the story doesn't say. The timeline then uses the publication date.
				</p>
				{#if actionAfterPublication}
					<p class="text-xs text-destructive" role="status">The action date is after the publication date. Check both.</p>
				{/if}
			</div>

			<div class="space-y-1.5">
				<label for="f-image" class="text-sm font-medium">Feature image URL (linked from the outlet, never copied)</label>
				<div class="flex gap-2">
					<Input id="f-image" name="image_url" type="url" maxlength={2000} value={imageUrl} oninput={(e) => (imageUrl = e.currentTarget.value)} />
					<Button type="button" variant="outline" disabled={!imageUrl} onclick={() => (imageUrl = '')}>Clear</Button>
				</div>
				<div class="mt-2 aspect-[16/9] w-full max-w-md overflow-hidden rounded-md border bg-muted">
					{#if imageUrl && !imageBroken}
						<img
							src={imageUrl}
							alt=""
							loading="lazy"
							referrerpolicy="no-referrer"
							class="h-full w-full object-cover"
							onerror={() => (imageFailedFor = imageUrl)}
						/>
					{:else}
						<p class="flex h-full items-center justify-center text-sm text-muted-foreground">
							{imageUrl ? 'Image could not be loaded' : 'No image'}
						</p>
					{/if}
				</div>
			</div>

			<div class="space-y-1.5">
				<label for="f-original" class="text-sm font-medium">Original link (optional, for syndicated copies)</label>
				<Input id="f-original" name="original_url" type="url" value={originalUrl} oninput={(e) => (originalUrl = e.currentTarget.value)} />
			</div>

			<div class="space-y-1.5">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<label for="f-summary" class="text-sm font-medium">Summary (your own words, 2 to 3 sentences)</label>
					<span class="text-xs tabular-nums {summary.length > 600 ? 'text-destructive' : 'text-muted-foreground'}" aria-live="polite">
						{summary.length}/600 characters · {sentenceCount} {sentenceCount === 1 ? 'sentence' : 'sentences'}
					</span>
				</div>
				<textarea
					id="f-summary"
					name="summary"
					rows="5"
					maxlength={600}
					class="w-full rounded-md border border-input bg-background p-2 text-sm"
					value={summary}
					oninput={(e) => (summary = e.currentTarget.value)}
				></textarea>
				<p class="text-xs text-muted-foreground">
					Describe what was reported as reported. Never name an accused person; use a role. Never copy the article.
				</p>
			</div>

			<fieldset class="space-y-2">
				<legend class="text-sm font-medium">{isRoundup ? 'Districts covered' : 'Main district'}</legend>
				<p class="text-xs text-muted-foreground">
					{isRoundup
						? 'The story counts in each of these. Only list a district if the article reports something specific that happened there.'
						: 'The one district this story is about: where the visit, baraza or action happened. The map counts the story only here.'}
				</p>
				{#each selected as id (id)}
					<input type="hidden" name="districts" value={id} />
				{/each}
				{@render chips(selected, 'Selected districts', 'None selected.', removeDistrict)}
				{@render picker('Add a district', isRoundup ? 'Type to add a district' : 'Type to set the main district', query, (v) => (query = v), selected, addDistrict)}
				<label class="flex items-start gap-2 text-sm">
					<input
						type="checkbox"
						name="is_roundup"
						class="mt-0.5 rounded border-input bg-background"
						checked={isRoundup}
						onchange={(e) => setRoundup(e.currentTarget.checked)}
					/>
					<span>
						Multi-district story
						<span class="block text-xs text-muted-foreground">Tick this only for a roundup that reports separate content in each district.</span>
					</span>
				</label>
				{#if needsReview}
					<p class="rounded-md border border-ring p-2 text-sm" role="status">
						This story lists several districts but is not marked as a roundup. Pick the main district, or tick the box.
					</p>
				{/if}
			</fieldset>

			<fieldset class="space-y-2">
				<legend class="text-sm font-medium">Also named</legend>
				<p class="text-xs text-muted-foreground">Districts the article mentions but is not about. They are shown as text on the story and are never counted.</p>
				{#each mentioned as id (id)}
					<input type="hidden" name="mentioned_districts" value={id} />
				{/each}
				{@render chips(mentioned, 'Districts also named', 'None.', removeMentioned)}
				{@render picker('Add a district that is only named', 'Type to add a district', mentionedQuery, (v) => (mentionedQuery = v), [...selected, ...mentioned], addMentioned)}
			</fieldset>

			<fieldset class="space-y-2">
				<legend class="text-sm font-medium">Tags (what the story reports, not accusations)</legend>
				<div class="grid gap-2 sm:grid-cols-2">
					{#each TAGS as t (t)}
						<label class="flex items-start gap-2 rounded-md border p-2 text-sm hover:border-ring">
							<input
								type="checkbox"
								name="tags"
								value={t}
								class="mt-0.5 rounded border-input bg-background"
								checked={tags.includes(t)}
								onchange={(e) => toggleTag(t, e.currentTarget.checked)}
							/>
							<span>
								<TagChip tag={t} />
								<span class="mt-1 block text-xs text-muted-foreground">{TAG_INFO[t].meaning}</span>
							</span>
						</label>
					{/each}
				</div>
			</fieldset>
		</div>

		<aside class="space-y-4 lg:sticky lg:top-6 lg:self-start">
			<section class="rounded-md border bg-card p-4" aria-labelledby="check-h">
				<h2 id="check-h" class="text-sm font-medium">Missing for publishing</h2>
				{#if missing.length === 0}
					<p class="mt-2 text-sm">Nothing missing. The server also checks the wording.</p>
				{:else}
					<ul class="mt-2 list-disc space-y-1 ps-5 text-sm">
						{#each missing as m (m)}
							<li>{PUBLISH_MESSAGES[m]}</li>
						{/each}
					</ul>
				{/if}
			</section>
			<div class="flex flex-col gap-2">
				{#if data.story.state !== 'retracted'}
					<Button type="submit" formaction="?/approve" disabled={missing.length > 0 || busy !== null}>
						{data.story.state === 'published' ? 'Save and keep published' : 'Approve (publish)'}
					</Button>
				{/if}
				{#if data.story.state !== 'published'}
					<Button type="submit" variant="secondary" disabled={busy !== null}>
						{busy === 'save' ? 'Saving…' : isDraft ? 'Save draft' : 'Save (stays retracted)'}
					</Button>
				{/if}
			</div>
		</aside>
	</form>

	<div class="mt-8 flex flex-wrap gap-2 border-t pt-6">
		{#if isDraft}
			<form method="POST" action="?/reject" use:enhance={track('reject', 'Reject and delete this draft? This cannot be undone.')}>
				<Button type="submit" variant="destructive" disabled={busy !== null}>Reject (delete draft)</Button>
			</form>
		{:else if data.story.state === 'published'}
			<form method="POST" action="?/retract" use:enhance={track('retract', 'Retract this story? It disappears from the public site.')}>
				<Button type="submit" variant="outline" disabled={busy !== null}>Retract</Button>
			</form>
		{/if}
		{#if !isDraft}
			<form method="POST" action="?/restore" use:enhance={track('restore')}>
				<Button type="submit" variant="ghost" disabled={busy !== null}>Move back to draft</Button>
			</form>
		{/if}
	</div>
</main>
