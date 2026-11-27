<!--
	Full details of one story, shown in a dialog (desktop) or a nested drawer (phone).
	The host renders the title (Dialog.Title or Drawer.Title) so it is the accessible name.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GhostMark from './ghost-mark.svelte';
	import TagChip from './tag-chip.svelte';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import { formatDay } from '#lib/stories/rules.ts';

	let { story, title }: { story: Omit<CaseFileStory, 'id'>; title: Snippet<[string]> } = $props();

	let failedFor = $state<string | null>(null);
	const showImage = $derived(!!story.image_url && failedFor !== story.image_url);
</script>

<div class="group relative isolate flex aspect-[16/9] w-full flex-col justify-end overflow-hidden bg-card">
	{#if showImage}
		<img
			src={story.image_url}
			alt=""
			loading="lazy"
			decoding="async"
			referrerpolicy="no-referrer"
			class="absolute inset-0 -z-20 h-full w-full object-cover grayscale-50 transition-[filter] duration-300 "
			onerror={() => (failedFor = story.image_url)}
		/>
	{:else}
		<div class="absolute inset-0 -z-20 flex items-center justify-center" data-testid="image-placeholder">
			<GhostMark class="size-12 text-muted-foreground/40" />
		</div>
	{/if}
	<div aria-hidden="true" class="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/55 to-black/40"></div>
	<div class="p-5 text-white">
		<p class="text-xs text-white/80">{story.outlet || 'Outlet unknown'}</p>
		{@render title(story.title)}
	</div>
</div>

<div class="space-y-4 p-5">
	<dl class="grid grid-cols-2 gap-3 text-sm">
		<div>
			<dt class="text-xs text-muted-foreground">Action date</dt>
			<dd>{story.action_date ? formatDay(story.action_date) : 'Not stated'}</dd>
		</div>
		<div>
			<dt class="text-xs text-muted-foreground">Published</dt>
			<dd>{story.published_at ? formatDay(story.published_at) : 'Unknown'}</dd>
		</div>
	</dl>
	{#if story.summary}
		<p class="text-base leading-relaxed">{story.summary}</p>
	{/if}
	{#if story.is_roundup}
		<p class="text-sm text-muted-foreground">Covers several districts. It counts in each of them.</p>
	{/if}
	{#if story.mentioned.length > 0}
		<p class="text-sm text-muted-foreground">
			<span class="text-foreground">Also named:</span>
			{story.mentioned.join(', ')}. The story is not counted in {story.mentioned.length === 1 ? 'that district' : 'these districts'}.
		</p>
	{/if}
	{#if story.tags.length > 0}
		<ul class="flex flex-wrap gap-1.5" aria-label="Tags (what the story reports, not accusations)">
			{#each story.tags as t (t)}
				<li><TagChip tag={t} /></li>
			{/each}
		</ul>
	{/if}
	<a
		href={story.url}
		target="_blank"
		rel="noopener noreferrer"
		class="inline-flex items-center gap-1 text-sm text-foreground underline underline-offset-2 hover:text-muted-foreground"
	>
		Read the story at {story.outlet || 'the source'}
		<ExternalLinkIcon class="size-3.5" aria-hidden="true" />
		<span class="sr-only">(opens in a new tab)</span>
	</a>
</div>
