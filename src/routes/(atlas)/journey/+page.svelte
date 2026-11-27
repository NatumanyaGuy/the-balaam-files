<!--
	/journey in the sidebar (desktop). On phones the sidebar sheet only lists districts and
	the journey is a panel over the map (journey-mobile.svelte); the map's trail comes from
	this route's data in both cases (+layout.svelte).
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { useAtlas } from '../atlas-state.svelte.ts';
	import JourneyPanel from './journey-panel.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const atlas = useAtlas();
	const stop = $derived(data.stops[data.index] ?? null);

	// The sidebar may still be scrolled from the district list.
	onMount(() => {
		tick().then(() => atlas.scroller?.scrollTo({ top: 0 }));
	});
</script>

<svelte:head>
	<title>{stop ? `The journey, stop ${data.index + 1}` : 'The journey'} · The Balaam Files</title>
</svelte:head>

<section class="px-2 pb-6">
	<JourneyPanel stops={data.stops} index={data.index} undated={data.undated} districts={data.districts} sample={data.sample} />
</section>
