<!--
	A story as one compact text row (phone journey panel): title, outlet and date, chevron.
	The whole row is one button that opens the full story (with its image) in a drawer.
-->
<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import { formatDay } from '#lib/stories/rules.ts';

	let { story, onopen }: { story: Omit<CaseFileStory, 'id'>; onopen: (el: HTMLButtonElement) => void } = $props();

	const date = $derived(
		story.action_date ? formatDay(story.action_date) : story.published_at ? `Published ${formatDay(story.published_at)}` : 'Date unknown'
	);
</script>

<button
	type="button"
	aria-haspopup="dialog"
	data-story-row
	class="flex min-h-14 w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
	onclick={(e) => onopen(e.currentTarget)}
>
	<span class="min-w-0 flex-1">
		<span class="line-clamp-2 block font-display text-base leading-snug">{story.title}</span>
		<span class="mt-0.5 block text-xs text-muted-foreground">{story.outlet || 'Outlet unknown'} · {date}</span>
	</span>
	<ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
	<span class="sr-only">(opens details)</span>
</button>
