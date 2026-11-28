<!--
	Phones on /journey: the journey as a panel over the bottom of the map. Not modal, so the
	map and its trail stay visible and can be panned. Its height is reported to the layout,
	which frames the current stop in the map above it. Hidden while a district from the list
	is open in its own drawer.
-->
<script lang="ts">
	import { page } from '$app/state';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import type { JourneyStop } from '#lib/stories/journey.ts';
	import { IsMobile } from '#lib/hooks/is-mobile.svelte.js';
	import { motion } from '#lib/motion.svelte.ts';
	import { cubicOut } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import { JOURNEY_ROUTE, useAtlas } from './atlas-state.svelte.ts';
	import JourneyPanel from './journey/journey-panel.svelte';

	let { sample, districts }: { sample: boolean; districts: { slug: string; name: string }[] } = $props();

	const mobile = new IsMobile();
	const atlas = useAtlas();

	const journey = $derived(
		mobile.current && page.route.id === JOURNEY_ROUTE && !page.state.district && page.data.stops
			? {
					stops: page.data.stops as JourneyStop<CaseFileStory>[],
					index: (page.data.index as number) ?? 0,
					undated: (page.data.undated as number) ?? 0
				}
			: null
	);

	let height = $state(0);
	$effect(() => {
		atlas.journeyInset = journey ? height : 0;
	});
</script>

<svelte:head>
	{#if journey}
		<title>{journey.stops.length ? `The journey, stop ${journey.index + 1}` : 'The journey'} · The Balaam Files</title>
	{/if}
</svelte:head>

{#if journey}
	<section
		bind:clientHeight={height}
		transition:fly={{ y: 48, duration: motion(320), easing: cubicOut }}
		aria-label="The journey"
		class="fixed inset-x-0 bottom-0 z-20 flex max-h-[60svh] flex-col overflow-y-auto overscroll-contain rounded-t-xl border-t bg-popover px-4 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] text-popover-foreground shadow-lg"
	>
		<JourneyPanel compact stops={journey.stops} index={journey.index} undated={journey.undated} {districts} {sample} />
	</section>
{/if}
