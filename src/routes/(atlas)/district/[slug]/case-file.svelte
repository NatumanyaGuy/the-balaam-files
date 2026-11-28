<!--
	The body of a district case file, shown in the map sidebar (and the phone drawer): a
	summary line, then compact previews of the district's stories, newest first. A preview
	opens the full story in a dialog (desktop) or a drawer stacked on the case file (phone,
	`inDrawer`). Opening a story is a shallow history entry (page.state.story), so Back closes
	the story first and then the case file.
	The host supplies the heading so it controls its level and focus.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import { motion } from '#lib/motion.svelte.ts';
	import DataNote from '#lib/components/data-note.svelte';
	import GhostMark from '#lib/components/ghost-mark.svelte';
	import StoryCard from '#lib/components/story-card.svelte';
	import type { CaseFileData } from '#lib/stories/case-file.ts';
	import { formatDay } from '#lib/stories/rules.ts';
	import { openStory } from '../../district-nav.ts';
	import StoryOverlay from '../../story-overlay.svelte';

	let {
		data,
		title,
		inDrawer = false
	}: { data: CaseFileData; title: Snippet<[name: string]>; inDrawer?: boolean } = $props();

	// Cards past this index enter together with the last staggered one, so a long list isn't slow.
	const MAX_STAGGER = 7;

	const n = $derived(data.stories.length);
	const outlets = $derived(new Set(data.stories.map((s) => s.outlet || 'unknown')).size);
	const latest = $derived(data.stat?.lastPublished ?? null);
	// Decorative; the summary line says it in words.
	const ghostColour = $derived(n > 0 ? 'var(--haunt-visited)' : 'var(--muted-foreground)');

	// The open story lives in history (page.state.story, a shallow entry), so Back closes it
	// before the case file. Switching districts replaces the entry, which drops the story.
</script>

<p class="flex items-center gap-2 text-xs tracking-[0.3em] text-primary uppercase">
	<span class="inline-flex" style:color={ghostColour}><GhostMark class="size-5" /></span>
	Case file · {data.district.region}
</p>
{@render title(data.district.name)}

<p class="mt-1 text-xs text-muted-foreground">
	{#if n === 0}
		No published stories for this district yet.
	{:else}
		{n} {n === 1 ? 'story' : 'stories'} from {outlets} {outlets === 1 ? 'outlet' : 'outlets'}.
		- {#if latest}Latest: {formatDay(latest)}.{/if}
	{/if}
</p>

{#if n > 0}
	<h3 class="mt-6 text-xs tracking-[0.2em] text-muted-foreground uppercase">Stories, newest first</h3>
	<ul class="mt-2 grid gap-2">
		{#each data.stories as story, i (story.id)}
			<li in:fly|global={{ y: 12, duration: motion(280), delay: motion(Math.min(i, MAX_STAGGER) * 40), easing: cubicOut }}>
				<StoryCard {story} onopen={(el) => openStory(story, el)} />
			</li>
		{/each}
	</ul>
	<DataNote class="mt-6" />
{/if}

<StoryOverlay mode={inDrawer ? 'nested' : 'dialog'} />
