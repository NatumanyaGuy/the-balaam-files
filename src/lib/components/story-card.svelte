<!--
	Compact preview of one story: the outlet's image as a grayscale background (colour on
	hover or keyboard focus), a dark overlay, and the outlet, date, title and first tags on
	top. The whole card is one button that opens the full details. The image is decorative.
-->
<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import GhostMark from './ghost-mark.svelte';
	import TagChip from './tag-chip.svelte';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import { formatDay } from '#lib/stories/rules.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';


	let {
		story,
		onopen
	}: { story: Omit<CaseFileStory, 'id'>; onopen: (el: HTMLButtonElement) => void } = $props();

	// Reset when the image changes (the drawer reuses cards across districts).
	let failedFor = $state<string | null>(null);
	const showImage = $derived(!!story.image_url && failedFor !== story.image_url);
	const date = $derived(
		story.action_date
			? `Action ${formatDay(story.action_date)}`
			: story.published_at
				? `Published ${formatDay(story.published_at)}`
				: 'Date unknown'
	);
	const MAX_TAGS = 2;
	const extraTags = $derived(Math.max(0, story.tags.length - MAX_TAGS));
</script>

<button
	type="button"
	aria-haspopup="dialog"
	class="group/card relative isolate flex h-44 w-full
	 flex-col justify-end overflow-hidden rounded  text-left text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
	onclick={(e) => onopen(e.currentTarget)}
>
	{#if showImage}
		<img
			src={story.image_url}
			alt=""
			loading="lazy"
			decoding="async"
			referrerpolicy="no-referrer"
			class="absolute inset-0 -z-20 h-full w-full object-cover grayscale transition-[filter] duration-300 group-hover/card:grayscale-0 group-focus-visible/card:grayscale-0"
			onerror={() => (failedFor = story.image_url)}
		/>
	{:else}
		<span class="absolute inset-0 -z-20 flex items-center justify-center bg-card" data-testid="image-placeholder">
			<GhostMark class="size-10 text-muted-foreground/30" />
		</span>
	{/if}
	<span aria-hidden="true" class="absolute inset-0 -z-10 bg-linear-to-t from-black via-black/85 to-black/65"></span>

	<span class="block p-3">
		<span class="block text-xs text-white/80">{story.outlet || 'Outlet unknown'} · {date}{@html story.is_roundup ? ' <br /> <span class="underline">  · Multi-district story </span> ' : ''}</span>
		<span class="mt-0.5 line-clamp-2 block font-display text-base leading-snug">{story.title}</span>
		<span class="mt-2 flex items-center gap-1.5">
			{#each story.tags.slice(0, MAX_TAGS) as t (t)}
				<TagChip tag={t} />
			{/each}
			{#if extraTags > 0}
<Badge variant="default" >
					<span class="text-xs">+{extraTags} </span>
</Badge>
			{/if}
			<!-- <span class="ms-auto inline-flex shrink-0 items-center gap-1 text-xs text-white/90">
				View more <ArrowRightIcon class="size-3.5" aria-hidden="true" />
			</span> -->
		</span>
	</span>
	<span class="sr-only">(opens details)</span>
</button>
