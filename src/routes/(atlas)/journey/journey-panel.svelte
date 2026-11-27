<!--
	The journey's current stop: heading, dates, its stories, the undated count and the data
	note. Shown in the sidebar (desktop) or as a panel over the bottom of the map (phones,
	`compact`). The slideshow controls live over the map (journey-controls.svelte); this panel
	only announces the stop, offers a way to jump to those controls from the keyboard, and on
	phones turns a left or right swipe on its header into a step.
	A story preview opens the full story as a shallow history entry (Back closes it first).
-->
<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import DataNote from '#lib/components/data-note.svelte';
	import StoryCard from '#lib/components/story-card.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { withSample } from '#lib/atlas/links.ts';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import type { JourneyStop } from '#lib/stories/journey.ts';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import { motion } from '#lib/motion.svelte.ts';
	import { openStory } from '../district-nav.ts';
	import StoryOverlay from '../story-overlay.svelte';
	import { stopDates, stopNames, swipeStep } from './journey-controls-logic.ts';
	import { useJourneyPlayer } from './journey-player.svelte.ts';

	let {
		stops,
		index,
		undated,
		districts,
		sample,
		compact = false
	}: {
		stops: JourneyStop<CaseFileStory>[];
		index: number;
		undated: number;
		districts: { slug: string; name: string }[];
		sample: boolean;
		compact?: boolean;
	} = $props();

	const player = useJourneyPlayer();
	const nameBySlug = $derived(new Map(districts.map((d) => [d.slug, d.name])));
	const stop = $derived(stops[index] ?? null);
	const total = $derived(stops.length);
	const announcement = $derived(stop ? `Stop ${index + 1} of ${total}: ${stopNames(stop.districts, nameBySlug)}, ${stopDates(stop)}.` : '');

	let heading = $state<HTMLElement | null>(null);
	$effect(() => {
		player.heading = heading;
		return () => {
			if (player.heading === heading) player.heading = null;
		};
	});

	/* ------------------------- phones: swipe the header ------------------------- */

	// touch-action: pan-y on the header leaves vertical scrolling to the browser (which then
	// cancels the pointer), so only a sideways swipe reaches pointerup.
	let swipeFrom: { x: number; y: number; id: number } | null = null;
	function onpointerdown(e: PointerEvent) {
		if (!compact || !e.isPrimary || e.pointerType === 'mouse') return;
		swipeFrom = { x: e.clientX, y: e.clientY, id: e.pointerId };
	}
	function onpointerup(e: PointerEvent) {
		const from = swipeFrom;
		swipeFrom = null;
		if (!from || e.pointerId !== from.id) return;
		const delta = swipeStep(e.clientX - from.x, e.clientY - from.y);
		if (delta !== 0) void player.step(delta, 'heading');
	}
	function onpointercancel() {
		swipeFrom = null;
	}
</script>

<p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

{#if !stop}
	<div class="flex flex-col gap-3">
		{#if !compact}
			<Button href={withSample('/map', sample)} variant="link" size="lg" class="-ms-3 w-fit text-base text-muted-foreground">
				<ArrowLeftIcon aria-hidden="true" /> Back to the map
			</Button>
		{/if}
		<h2 bind:this={heading} tabindex="-1" class="font-display text-3xl font-semibold outline-none">The journey</h2>
		<p class="text-sm text-muted-foreground">No published stories with a date yet, so there is no journey to follow.</p>
		{#if undated > 0}
			<p class="text-sm text-muted-foreground">
				{undated} published {undated === 1 ? 'story has' : 'stories have'} no date and {undated === 1 ? 'is' : 'are'} not on the journey.
			</p>
		{/if}
	</div>
{:else}
	<div class="flex min-h-0 flex-col {compact ? 'gap-3' : 'gap-4'}">
		{#if !compact}
			<Button href={withSample('/map', sample)} variant="link" size="lg" class="-ms-3 w-fit text-base text-muted-foreground">
				<ArrowLeftIcon aria-hidden="true" /> Back to the map
			</Button>
		{/if}
		<!-- On phones a sideways swipe here steps; the arrows over the map do the same for everyone. -->
		<div
			data-journey-header
			role="group"
			aria-label="Current stop"
			class={compact ? 'touch-pan-y select-none' : ''}
			{onpointerdown}
			{onpointerup}
			{onpointercancel}
		>
			{#if compact}
				<!-- A grip, as on a drawer: it hints that the header can be swiped. -->
				<div aria-hidden="true" class="mx-auto mb-2 h-1.5 w-12 rounded-full bg-muted"></div>
			{/if}
			<!-- Each new stop slides in from the side it was reached from (no outro, so the old
			     and new stop never share the panel). -->
			{#key stop.id}
				<div in:fly={{ x: 28 * player.direction, duration: motion(320), easing: cubicOut }}>
					<p class="text-xs tracking-[0.3em] text-primary uppercase">The journey · Stop {index + 1} of {total}</p>
					<h2
						bind:this={heading}
						tabindex="-1"
						class="mt-1 font-display font-semibold outline-none {compact ? 'text-2xl leading-tight' : 'text-4xl'}"
					>
						{stopNames(stop.districts, nameBySlug)}
					</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						{stopDates(stop)}{#if stop.dateBasis === 'publication'}<span> · date from publication</span>{/if}
						{#if stop.districts.length > 1}<span> · covers several districts</span>{/if}
						· {stop.stories.length} {stop.stories.length === 1 ? 'story' : 'stories'}
					</p>
				</div>
			{/key}
			{#if compact}
				<p class="mt-1 text-xs text-muted-foreground">Swipe here or use the arrows on the map to change stop.</p>
			{/if}
		</div>

		<!-- The controls are over the map, earlier in the page. This takes keyboard users there. -->
		<button
			type="button"
			class="sr-only rounded-md border bg-background px-3 py-2 text-sm focus:not-sr-only focus:w-fit focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			onclick={() => player.focusControls()}
		>
			Go to the journey controls
		</button>

		{#key stop.id}
			<ul
				class={compact ? '-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1' : 'grid gap-2'}
				aria-label="Stories at this stop"
			>
				{#each stop.stories as story, i (story.id)}
					<li
						class={compact ? 'w-[82%] shrink-0 snap-start' : ''}
						in:fly={{ x: 40 * player.direction, duration: motion(380), delay: motion(60 + i * 50), easing: cubicOut }}
					>
						<StoryCard {story} onopen={(el) => openStory(story, el)} />
					</li>
				{/each}
			</ul>
		{/key}

		{#if undated > 0}
			<p class="text-xs text-muted-foreground">
				{undated} published {undated === 1 ? 'story has' : 'stories have'} no date and {undated === 1 ? 'is' : 'are'} not on the journey.
			</p>
		{/if}
		<DataNote />
	</div>
{/if}

<StoryOverlay mode={compact ? 'drawer' : 'dialog'} />
