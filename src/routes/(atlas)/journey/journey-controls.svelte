<!--
	The journey's slideshow controls, over the map (rendered by the atlas layout on /journey):
	- Top left: Exit, "Stop n of N" and a progress bar.
	- Previous and Next at the map's edges, each naming the stop it goes to and hidden at the
	  first / last stop. On wide screens (lg) each is a full-height dark gradient over the edge
	  of the map, like a slideshow; on smaller screens a round button.
	Left and right arrow keys step too. The wrapper ignores pointer events, so the map can still
	be dragged between the controls. Transitions are skipped under reduced motion.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade, fly } from 'svelte/transition';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import XIcon from '@lucide/svelte/icons/x';
	import { motion } from '#lib/motion.svelte.ts';
	import { arrowParts, journeyProgress, type ArrowParts } from './journey-controls-logic.ts';
	import { useJourneyPlayer } from './journey-player.svelte.ts';

	let {
		districts,
		mobile,
		panelInset = 0,
		legendHeight = 0
	}: {
		districts: { slug: string; name: string }[];
		mobile: boolean;
		/** Phones: height of the journey panel over the bottom of the map. */
		panelInset?: number;
		/** Height of the map legend, which the edges keep clear of. */
		legendHeight?: number;
	} = $props();

	const player = useJourneyPlayer();
	const nameBySlug = $derived(new Map(districts.map((d) => [d.slug, d.name])));
	const wide = new MediaQuery('min-width: 1024px', false);
	const progress = $derived(journeyProgress(player.index, player.total));

	// Phones: the panel, then the legend, from the bottom up; the arrows sit in the middle of
	// the map above both. Wide screens: the edges stop above the legend (left) and the zoom
	// buttons (right), and below the progress box and the sidebar button.
	const arrowsBottom = $derived(mobile ? panelInset + 12 + legendHeight + 8 : 0);
	const EDGE_TOP = 76;
	const leftEdgeBottom = $derived(legendHeight + 28);
	const RIGHT_EDGE_BOTTOM = 96;

	function onkeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		if (page.state.story || page.state.sheet || page.state.district) return;
		const t = e.target;
		if (t instanceof Element && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role=slider], [role=listbox], .maplibregl-canvas')) return;
		e.preventDefault();
		void player.step(e.key === 'ArrowRight' ? 1 : -1, 'heading');
	}

	// Fade the ends of each edge so it reads as shading on the map, not a box.
	const EDGE_MASK = 'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)';
	const EDGE =
		'group/arrow pointer-events-auto absolute isolate flex w-[min(16rem,24%)] items-center gap-2 text-white focus-visible:outline-none';
	const ROUND =
		'flex size-12 items-center justify-center rounded-full border border-white/25 bg-black/75 text-white shadow-lg backdrop-blur-sm transition-colors group-hover/arrow:bg-black/90 group-focus-visible/arrow:ring-2 group-focus-visible/arrow:ring-ring group-focus-visible/arrow:ring-offset-2 group-focus-visible/arrow:ring-offset-black md:size-14';
	const ROUND_LABEL = 'block max-w-[7.5rem] rounded-md bg-black/80 px-2 py-1 text-center text-white md:max-w-[9rem]';
</script>

<!--
	The three lines on an arrow: a small "NEXT STOP" kicker, the district in the display face
	(the main line), then the date. Visual only; the button's aria-label says the same words.
-->
{#snippet lines(parts: ArrowParts, kind: 'edge' | 'round')}
	<span aria-hidden="true" class="block">
		<span
			class="block uppercase {kind === 'edge' ? 'text-[0.7rem] tracking-[0.25em] text-white/70' : 'text-[0.6rem] tracking-[0.2em] text-white/75'}"
		>
			{parts.kicker}
		</span>
		<span
			data-journey-arrow-name
			class="mt-0.5 line-clamp-2 block font-display font-semibold text-white {kind === 'edge'
				? 'text-xl leading-tight group-focus-visible/arrow:underline group-focus-visible/arrow:underline-offset-4'
				: 'text-sm leading-snug'}"
		>
			{parts.names}
		</span>
		<span class="mt-0.5 block text-white/75 {kind === 'edge' ? 'text-xs' : 'text-[0.65rem] leading-snug'}">{parts.date}</span>
	</span>
{/snippet}

<svelte:window {onkeydown} />

<!-- Phones: the controls are in the journey panel's header; only the arrow keys work from here. -->
{#if !mobile}
<div
	bind:this={player.controls}
	id="journey-controls"
	role="region"
	aria-label="Journey controls"
	class="pointer-events-none absolute inset-0 z-[9]"
	transition:fade|global={{ duration: motion(250) }}
>
	<!-- Exit and progress -->
	<div
		data-journey-bar
		class="pointer-events-auto absolute top-3 left-3 flex items-center gap-3 rounded-lg border border-white/15 bg-black/80 py-1.5 ps-1.5 pe-4 text-white shadow-lg backdrop-blur-sm"
		in:fly|global={{ y: -12, duration: motion(300) }}
	>
		<button
			type="button"
			data-journey-exit
			class="flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-white/90 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			onclick={() => player.exit()}
		>
			<XIcon class="size-4" aria-hidden="true" /> Exit
		</button>
		<span aria-hidden="true" class="h-6 w-px bg-white/20"></span>
		<div class="flex w-32 flex-col gap-1.5">
			<span class="text-xs tabular-nums">Stop {player.index + 1} of {player.total}</span>
			<div
				role="progressbar"
				aria-label="Journey progress"
				aria-valuemin={1}
				aria-valuemax={player.total}
				aria-valuenow={player.index + 1}
				aria-valuetext="Stop {player.index + 1} of {player.total}"
				class="h-1 w-full overflow-hidden rounded-full bg-white/25"
			>
				<div
					data-journey-progress
					class="h-full rounded-full bg-white transition-[width] duration-500 ease-out motion-reduce:transition-none"
					style:width="{progress * 100}%"
				></div>
			</div>
		</div>
	</div>

	{#if wide.current && !mobile}
		{#if player.prev}
			{@const target = player.prev}
			<button
				type="button"
				data-journey-prev
				aria-label={arrowParts('previous', target, nameBySlug).aria}
				class="{EDGE} left-0 justify-start ps-4 text-start"
				style:top="{EDGE_TOP}px"
				style:bottom="{leftEdgeBottom}px"
				onclick={() => player.step(-1, 'keep')}
				transition:fade={{ duration: motion(200) }}
			>
				<span
					aria-hidden="true"
					class="absolute inset-0 -z-10 bg-linear-to-r from-black/90 via-black/55 to-transparent opacity-75 transition-opacity duration-300 group-hover/arrow:opacity-100 group-focus-visible/arrow:opacity-100"
					style:mask-image={EDGE_MASK}
				></span>
				<ChevronLeftIcon
					class="size-10 shrink-0 transition-transform duration-300 group-hover/arrow:-translate-x-1 group-focus-visible/arrow:-translate-x-1 motion-reduce:transition-none"
					aria-hidden="true"
				/>
				{#key target.id}
					<span class="min-w-0" in:fade={{ duration: motion(250) }}>
						{@render lines(arrowParts('previous', target, nameBySlug), 'edge')}
					</span>
				{/key}
			</button>
		{/if}
		{#if player.next}
			{@const target = player.next}
			<button
				type="button"
				data-journey-next
				aria-label={arrowParts('next', target, nameBySlug).aria}
				class="{EDGE} right-0 justify-end pe-4 text-end"
				style:top="{EDGE_TOP}px"
				style:bottom="{RIGHT_EDGE_BOTTOM}px"
				onclick={() => player.step(1, 'keep')}
				transition:fade={{ duration: motion(200) }}
			>
				<span
					aria-hidden="true"
					class="absolute inset-0 -z-10 bg-linear-to-l from-black/90 via-black/55 to-transparent opacity-75 transition-opacity duration-300 group-hover/arrow:opacity-100 group-focus-visible/arrow:opacity-100"
					style:mask-image={EDGE_MASK}
				></span>
				{#key target.id}
					<span class="min-w-0" in:fade={{ duration: motion(250) }}>
						{@render lines(arrowParts('next', target, nameBySlug), 'edge')}
					</span>
				{/key}
				<ChevronRightIcon
					class="size-10 shrink-0 transition-transform duration-300 group-hover/arrow:translate-x-1 group-focus-visible/arrow:translate-x-1 motion-reduce:transition-none"
					aria-hidden="true"
				/>
			</button>
		{/if}
	{:else}
		<div class="absolute inset-x-0 top-16 flex items-center px-2 md:px-4" style:bottom="{arrowsBottom}px">
			{#if player.prev}
				{@const target = player.prev}
				{@const parts = arrowParts('previous', target, nameBySlug)}
				<button
					type="button"
					data-journey-prev
					aria-label={parts.aria}
					class="group/arrow pointer-events-auto flex flex-col items-center gap-1.5 rounded-xl focus-visible:outline-none"
					onclick={() => player.step(-1, 'keep')}
					transition:fade={{ duration: motion(200) }}
				>
					<span class={ROUND} aria-hidden="true"><ChevronLeftIcon class="size-7" /></span>
					{#key target.id}
						<span class={ROUND_LABEL} in:fade={{ duration: motion(250) }}>{@render lines(parts, 'round')}</span>
					{/key}
				</button>
			{/if}
			{#if player.next}
				{@const target = player.next}
				{@const parts = arrowParts('next', target, nameBySlug)}
				<button
					type="button"
					data-journey-next
					aria-label={parts.aria}
					class="group/arrow pointer-events-auto ms-auto flex flex-col items-center gap-1.5 rounded-xl focus-visible:outline-none"
					onclick={() => player.step(1, 'keep')}
					transition:fade={{ duration: motion(200) }}
				>
					<span class={ROUND} aria-hidden="true"><ChevronRightIcon class="size-7" /></span>
					{#key target.id}
						<span class={ROUND_LABEL} in:fade={{ duration: motion(250) }}>{@render lines(parts, 'round')}</span>
					{/key}
				</button>
			{/if}
		</div>
	{/if}
</div>
{/if}
