<!--
	The journey's current stop: heading, dates, its stories, the undated count and the data note.
	- Desktop (sidebar): the slideshow controls live over the map (journey-controls.svelte); this
	  panel announces the stop and offers a way to jump to those controls from the keyboard.
	- Phones (`compact`, a panel over the bottom of the map): the controls are in the header
	  (Previous, stop count with progress, Next, Exit), then the district and the date. The panel
	  peeks (header only) until the grip is tapped or dragged up; then it lists the stories as
	  text rows. A sideways swipe on the header steps.
	A story opens the full story as a shallow history entry (Back closes it first).
-->
<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import XIcon from '@lucide/svelte/icons/x';
	import DataNote from '#lib/components/data-note.svelte';
	import StoryCard from '#lib/components/story-card.svelte';
	import StoryRow from '#lib/components/story-row.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { withSample } from '#lib/atlas/links.ts';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import type { JourneyStop } from '#lib/stories/journey.ts';
	import { cubicOut } from 'svelte/easing';
	import { fade, fly, slide } from 'svelte/transition';
	import { motion } from '#lib/motion.svelte.ts';
	import { useAtlas } from '../atlas-state.svelte.ts';
	import { openStory } from '../district-nav.ts';
	import StoryOverlay from '../story-overlay.svelte';
	import { arrowParts, journeyProgress, stopDates, stopNames, swipeStep } from './journey-controls-logic.ts';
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
	const atlas = useAtlas();
	const nameBySlug = $derived(new Map(districts.map((d) => [d.slug, d.name])));
	const stop = $derived(stops[index] ?? null);
	const total = $derived(stops.length);
	const progress = $derived(journeyProgress(index, total));
	const announcement = $derived(stop ? `Stop ${index + 1} of ${total}: ${stopNames(stop.districts, nameBySlug)}, ${stopDates(stop)}.` : '');
	/** "30 Jul 2026 · date from publication · 1 story" */
	const metaLine = $derived(
		stop
			? [
					stopDates(stop),
					stop.dateBasis === 'publication' ? 'date from publication' : null,
					stop.districts.length > 1 ? 'covers several districts' : null,
					`${stop.stories.length} ${stop.stories.length === 1 ? 'story' : 'stories'}`
				]
					.filter(Boolean)
					.join(' · ')
			: ''
	);
	const undatedNote = $derived(
		`${undated} published ${undated === 1 ? 'story has' : 'stories have'} no date and ${undated === 1 ? 'is' : 'are'} not on the journey.`
	);

	let heading = $state<HTMLElement | null>(null);
	$effect(() => {
		player.heading = heading;
		return () => {
			if (player.heading === heading) player.heading = null;
		};
	});

	/* ------------------------- phones: swipe the header ------------------------- */

	// touch-action: pan-y on the header leaves vertical scrolling to the browser (which then
	// cancels the pointer), so only a sideways swipe reaches pointerup. Buttons in the header
	// handle their own taps.
	let swipeFrom: { x: number; y: number; id: number } | null = null;
	function onpointerdown(e: PointerEvent) {
		if (!compact || !e.isPrimary || e.pointerType === 'mouse') return;
		if (e.target instanceof Element && e.target.closest('button, a')) return;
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

	/* --------------------- phones: the grip expands the panel --------------------- */

	// The grip has touch-action: none, so a vertical drag on it reaches pointerup: up expands,
	// down collapses. A tap toggles (the click handler).
	const DRAG_PX = 40;
	let gripFrom: { y: number; id: number } | null = null;
	let dragged = false;
	function gripDown(e: PointerEvent) {
		gripFrom = { y: e.clientY, id: e.pointerId };
		dragged = false;
	}
	function gripUp(e: PointerEvent) {
		const from = gripFrom;
		gripFrom = null;
		if (!from || e.pointerId !== from.id) return;
		const dy = e.clientY - from.y;
		if (Math.abs(dy) >= DRAG_PX) {
			dragged = true;
			atlas.journeyExpanded = dy < 0;
		}
	}
	function gripClick() {
		if (dragged) {
			dragged = false;
			return;
		}
		atlas.journeyExpanded = !atlas.journeyExpanded;
	}

	const ICON_BUTTON =
		'flex size-11 shrink-0 items-center justify-center rounded-full border text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-30';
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
			<p class="text-sm text-muted-foreground">{undatedNote}</p>
		{/if}
	</div>
{:else if compact}
	<div class="flex min-h-0 flex-col">
		<button
			type="button"
			data-journey-grip
			aria-expanded={atlas.journeyExpanded}
			aria-controls="journey-stories"
			class="mx-auto -mt-1 flex h-7 w-24 touch-none items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			onpointerdown={gripDown}
			onpointerup={gripUp}
			onpointercancel={() => (gripFrom = null)}
			onclick={gripClick}
		>
			<span aria-hidden="true" class="h-1.5 w-12 rounded-full bg-muted-foreground/40"></span>
			<span class="sr-only">{atlas.journeyExpanded ? 'Hide stories' : 'Show stories'}</span>
		</button>

		<!-- A sideways swipe here steps. -->
		<div data-journey-header role="group" aria-label="Current stop" class="touch-pan-y select-none" {onpointerdown} {onpointerup} {onpointercancel}>
			<div class="flex items-center gap-2">
				{#if player.prev}
					<button type="button" data-journey-prev aria-label={arrowParts('previous', player.prev, nameBySlug).aria} class={ICON_BUTTON} onclick={() => player.step(-1, 'keep')}>
						<ChevronLeftIcon class="size-5" aria-hidden="true" />
					</button>
				{:else}
					<span class="size-11 shrink-0" aria-hidden="true"></span>
				{/if}
				<div data-journey-bar class="flex min-w-0 flex-1 flex-col gap-1.5 px-1">
					<span class="text-xs tracking-[0.25em] text-primary tabular-nums uppercase">Stop {index + 1} of {total}</span>
					<div
						role="progressbar"
						aria-label="Journey progress"
						aria-valuemin={1}
						aria-valuemax={total}
						aria-valuenow={index + 1}
						aria-valuetext="Stop {index + 1} of {total}"
						class="h-1 w-full overflow-hidden rounded-full bg-muted"
					>
						<div data-journey-progress class="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out motion-reduce:transition-none" style:width="{progress * 100}%"></div>
					</div>
				</div>
				{#if player.next}
					<button type="button" data-journey-next aria-label={arrowParts('next', player.next, nameBySlug).aria} class={ICON_BUTTON} onclick={() => player.step(1, 'keep')}>
						<ChevronRightIcon class="size-5" aria-hidden="true" />
					</button>
				{:else}
					<span class="size-11 shrink-0" aria-hidden="true"></span>
				{/if}
				<button
					type="button"
					data-journey-exit
					class="flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					onclick={() => player.exit()}
				>
					<XIcon class="size-4" aria-hidden="true" /> Exit
				</button>
			</div>

			{#key stop.id}
				<div class="mt-2" in:fly={{ x: 28 * player.direction, duration: motion(300), easing: cubicOut }}>
					<h2 bind:this={heading} tabindex="-1" class="font-display text-2xl leading-tight font-semibold outline-none">
						{stopNames(stop.districts, nameBySlug)}
					</h2>
					<p class="mt-0.5 text-sm text-muted-foreground">
						{metaLine}
					</p>
				</div>
			{/key}
		</div>

		{#if atlas.journeyExpanded}
			<div id="journey-stories" class="mt-3 border-t pt-2" transition:slide={{ duration: motion(260), easing: cubicOut }}>
				{#key stop.id}
					<ul aria-label="Stories at this stop" class="-mx-3 divide-y">
						{#each stop.stories as story, i (story.id)}
							<li in:fade={{ duration: motion(240), delay: motion(i * 40) }}>
								<StoryRow {story} onopen={(el) => openStory(story, el)} />
							</li>
						{/each}
					</ul>
				{/key}
				{#if undated > 0}
					<p class="mt-2 text-xs text-muted-foreground">{undatedNote}</p>
				{/if}
				<p data-journey-note class="mt-3 text-xs text-muted-foreground">
					Counts don't measure corruption. Tags are not accusations. All from news reports.
					<a href="/about" class="underline underline-offset-2 hover:text-foreground">About the data</a>
				</p>
			</div>
		{/if}
	</div>
{:else}
	<div class="flex min-h-0 flex-col gap-4">
		<Button href={withSample('/map', sample)} variant="link" size="lg" class="-ms-3 w-fit text-base text-muted-foreground">
			<ArrowLeftIcon aria-hidden="true" /> Back to the map
		</Button>
		<div data-journey-header role="group" aria-label="Current stop">
			<!-- Each new stop slides in from the side it was reached from (no outro, so the old
			     and new stop never share the panel). -->
			{#key stop.id}
				<div in:fly={{ x: 28 * player.direction, duration: motion(320), easing: cubicOut }}>
					<p class="text-xs tracking-[0.3em] text-primary uppercase">The journey · Stop {index + 1} of {total}</p>
					<h2 bind:this={heading} tabindex="-1" class="mt-1 font-display text-4xl font-semibold outline-none">
						{stopNames(stop.districts, nameBySlug)}
					</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						{metaLine}
					</p>
				</div>
			{/key}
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
			<ul class="grid gap-2" aria-label="Stories at this stop">
				{#each stop.stories as story, i (story.id)}
					<li in:fly={{ x: 40 * player.direction, duration: motion(380), delay: motion(60 + i * 50), easing: cubicOut }}>
						<StoryCard {story} onopen={(el) => openStory(story, el)} />
					</li>
				{/each}
			</ul>
		{/key}

		{#if undated > 0}
			<p class="text-xs text-muted-foreground">{undatedNote}</p>
		{/if}
		<DataNote />
	</div>
{/if}

<StoryOverlay mode={compact ? 'drawer' : 'dialog'} />
