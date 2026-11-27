<!--
	Shared layout for /map and /district/<slug>. The map lives here, so it stays mounted
	while you move between the district list and case files; only the sidebar content
	(the child page) changes.

	The sidebar is docked on the right, so it comes after the inset in the markup. The
	inset's built-in margins assume a left sidebar (peer selectors), so its margins are set
	here. --sidebar points at --muted inside this layout only.
-->
<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { drawerCover } from '#lib/atlas/drawer.ts';
	import HauntedMap from '#lib/components/haunted-map.svelte';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import AtlasSidebar from './atlas-sidebar.svelte';
	import DistrictDrawer from './district-drawer.svelte';
	import JourneyMobile from './journey-mobile.svelte';
	import { goToStop } from './journey/journey-nav.ts';
	import JourneyControls from './journey/journey-controls.svelte';
	import { JourneyPlayer, setJourneyPlayer, type JourneyView } from './journey/journey-player.svelte.ts';
	import { firstStopFor } from '#lib/stories/journey.ts';
	import { IsMobile } from '#lib/hooks/is-mobile.svelte.js';
	import { closeSheet, openDistrict, openSheet } from './district-nav.ts';
	import { AtlasState, DISTRICT_ROUTE, JOURNEY_ROUTE, MAP_ROUTE, setAtlas } from './atlas-state.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const atlas = setAtlas(new AtlasState());

	const slugOf = (target: {
		route: { id: string | null };
		params: Record<string, string> | null;
	}) => (target.route.id === DISTRICT_ROUTE ? (target.params?.slug ?? null) : null);

	// Zoom as soon as a navigation starts, not when its data arrives. On phones the case file
	// is a shallow route over /map, so page.route stays /map and the slug is in page.state.
	// pendingSlug covers the phone's data fetch before that shallow route is pushed.
	const selected = $derived(
		navigating.to
			? slugOf(navigating.to)
			: (atlas.pendingSlug ?? page.state.district?.district.slug ?? slugOf(page))
	);

	// Phones: the case file drawer opens at 85% height and can be dragged to a peek
	// (district-drawer.svelte), so frame the district in the part of the map above it.
	const mobile = new IsMobile();
	let innerHeight = $state(0);
	// Journey mode (/journey): the map shows the trail up to the current stop instead of the
	// story map. A district opened from the phone's list (shallow entry) takes over the map.
	const onJourney = $derived(
		(navigating.to ? navigating.to.route.id : page.route.id) === JOURNEY_ROUTE && !page.state.district && !atlas.pendingSlug
	);
	const trail = $derived(
		onJourney && page.route.id === JOURNEY_ROUTE
			? ((page.data.trail as { passed: string[]; current: string[] } | null | undefined) ?? { passed: [], current: [] })
			: null
	);

	// The journey's stepping, shared by the controls over the map, the panel and the keys.
	const player = setJourneyPlayer(
		new JourneyPlayer(() =>
			page.route.id === JOURNEY_ROUTE && page.data.stops
				? {
						stops: page.data.stops as JourneyView['stops'],
						index: (page.data.index as number | undefined) ?? 0,
						sample: data.sample
					}
				: null
		)
	);
	let legendHeight = $state(0);
	const showControls = $derived(trail !== null && player.total > 0);

	// Phones on the journey: the panel, then the legend (which the map lifts above
	// `bottomInset`), from the bottom up.
	const bottomInset = $derived(
		!mobile.current ? 0 : trail ? atlas.journeyInset : selected ? drawerCover(innerHeight, atlas.drawerSnap) : 0
	);
	const openName = $derived(
		page.route.id === DISTRICT_ROUTE ? (page.data.district?.name as string | undefined) : undefined
	);

	afterNavigate(({ from, to }) => {
		// Entering the journey: Exit can go back only if there is a page of this site behind it
		// (steps replace the entry, so it is still the one before the journey).
		if (to?.route.id === JOURNEY_ROUTE && from?.route.id !== JOURNEY_ROUTE) player.canGoBack = from !== null;
		if (to?.route.id !== DISTRICT_ROUTE) return;
		const fromMap = from?.route.id === MAP_ROUTE;
		const fromDistrict = from?.route.id === DISTRICT_ROUTE;
		// Switching districts replaces the entry, so the one before it is still /map.
		atlas.canGoBack = fromMap || (fromDistrict && atlas.canGoBack);
	});

	function onselect(slug: string) {
		// On the journey, a district jumps to its first stop. Districts the journey never reaches do nothing.
		if (trail) {
			const stops = (page.data.stops as { id: string; districts: string[] }[] | undefined) ?? [];
			const i = firstStopFor(stops, slug);
			if (i !== -1 && i !== page.data.index) {
				player.direction = i > (page.data.index as number) ? 1 : -1;
				void goToStop(stops[i].id, data.sample);
			}
			return;
		}
		if (slug !== selected) void openDistrict(slug, data.sample, atlas);
	}
</script>

<svelte:window bind:innerHeight />

<!-- Phones: the district list sheet is a shallow history entry, so Back closes it. -->
<Sidebar.Provider
	class="h-svh"
	style="--sidebar-width: 26rem; --sidebar: var(--muted);"
	openMobile={page.state.sheet === true}
	onOpenMobileChange={(open) => (open ? openSheet() : closeSheet())}
>
	<Sidebar.Inset
		class="min-h-0 overflow-hidden md:m-2 md:mr-0 md:h-[calc(100svh-1rem)] md:rounded-xl md:shadow-sm md:group-has-[[data-slot=sidebar][data-state=collapsed]]/sidebar-wrapper:mr-2"
	>
		<h1 class="sr-only">The haunted map{openName ? `: ${openName}` : trail ? ': the journey' : ''}</h1>
		<div class="relative min-h-0 flex-1">
			<HauntedMap
				visited={data.visited}
				stats={data.stats}
				selected={trail ? null : selected}
				{trail}
				{onselect}
				{bottomInset}
				bind:legendHeight
			/>
			{#if showControls}
				<JourneyControls districts={data.districts} mobile={mobile.current} panelInset={atlas.journeyInset} {legendHeight} />
			{/if}
			<Sidebar.Trigger
				class="absolute top-3 right-3 z-10 border bg-background/80 backdrop-blur-sm [&_svg]:-scale-x-100"
			/>
		</div>
	</Sidebar.Inset>
	<AtlasSidebar sample={data.sample} districts={data.districts} stats={data.stats} headline={data.headline}>
		{@render children()}
	</AtlasSidebar>
	<DistrictDrawer sample={data.sample} />
	<JourneyMobile sample={data.sample} districts={data.districts} />
</Sidebar.Provider>
