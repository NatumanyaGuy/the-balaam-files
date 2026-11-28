<!--
	Full-bleed MapLibre map of Uganda's districts. A district with at least one published
	story is red ("Stories reported"); the rest are grey ("No stories yet").
	Fills its parent, so the parent must have a height. Clicking a district calls
	`onselect(slug)`; the host decides how to open it.
-->
<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { setWorkerUrl, type Map as MapLibreMap, type PaddingOptions } from 'maplibre-gl';
	// Let Vite bundle the MapLibre web worker; the default worker URL 404s under Vite.
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { browser } from '$app/env';
	import { MIN_VISIBLE_MAP_PX, districtPadding } from '#lib/atlas/drawer.ts';
	import {
		BackgroundLayer,
		FeatureState,
		FillLayer,
		GeoJSONSource,
		LineLayer,
		MapLibre,
		NavigationControl
	} from 'svelte-maplibre-gl';
	import type { ExpressionSpecification, LngLatBoundsLike } from 'maplibre-gl';
	import type { FeatureCollection } from 'geojson';
	import { DISTRICT_FEATURES, LAKE_FEATURES, UGANDA_BOUNDS, districtsBounds } from '#lib/data/districts.ts';
	import { NO_STORIES_LABEL, VISITED_LABEL, statLine, type DistrictStat } from '#lib/stories/rules.ts';
	import { JOURNEY_CURRENT_LABEL, JOURNEY_LATER_LABEL, JOURNEY_PASSED_LABEL } from '#lib/stories/journey.ts';

	import DistrictTooltip, { tooltipSupported } from './district-tooltip.svelte';
	import MapLoading from './map-loading.svelte';

	if (browser) setWorkerUrl(workerUrl);

	let {
		visited = [],
		stats = {},
		selected = null,
		onselect,
		bottomInset = 0,
		trail = null,
		legendHeight = $bindable(0)
	}: {
		/** Height of the legend box (read-only), so controls over the map can keep clear of it. */
		legendHeight?: number;
		/**
		 * Journey mode. Districts of earlier stops (passed) and of the current stop are red, the
		 * current stop is outlined and the camera fits it; everything else is grey. `visited` and
		 * `selected` are ignored while it is set.
		 */
		trail?: { passed: string[]; current: string[] } | null;
		/** Slugs of districts with at least one published story ("Stories reported"). */
		visited?: string[];
		/** Story count and latest date per slug, for the tooltip and hover line. */
		stats?: Record<string, DistrictStat>;
		/**
		 * Slug of the district currently open. It is outlined, and the camera zooms to it.
		 * Setting it back to null zooms out to the whole country.
		 */
		selected?: string | null;
		onselect?: (slug: string) => void;
		/** Pixels at the bottom covered by something (the phone's case file drawer). */
		bottomInset?: number;
	} = $props();

	let map = $state.raw<MapLibreMap>();
	let styleLoaded = $state(false);
	let hovered = $state<string | null>(null);

	// Leave room at the bottom for the legend.
	const COUNTRY_PADDING: PaddingOptions = { top: 24, bottom: 96, left: 24, right: 24 };
	const DISTRICT_PADDING = { top: 48, bottom: 112, left: 48, right: 48 } satisfies PaddingOptions;
	/** Room for the journey's Exit and progress box at the top left. */
	const JOURNEY_TOP_PAD = 76;
	const reducedMotion = browser && matchMedia('(prefers-reduced-motion: reduce)').matches;
	// Touch screens fire emulated mouse events on tap that never "leave", which would keep
	// the outline and legend name stuck. Hover is only tracked for a real pointer.
	const finePointer = browser && matchMedia('(hover: hover) and (pointer: fine)').matches;

	// Camera follows `selected`. The first run only acts if the map starts with a
	// district open; otherwise the initial `bounds` already frames the country.
	// It also reframes when the phone drawer changes height (bottomInset), so the district
	// stays in the strip of map above it.
	// In journey mode the target is the current stop's districts (several for a roundup).
	const focus = $derived<string[] | null>(trail ? trail.current : selected ? [selected] : null);
	const focusKey = $derived(focus && focus.length > 0 ? focus.join(',') : null);
	let framed: string | null | undefined;
	let framedInset = 0;
	$effect(() => {
		const key = focusKey;
		const slugs = untrack(() => focus) ?? [];
		// The journey panel doesn't slide away, so the legend is lifted above it: keep the
		// district clear of both.
		const inset = trail && bottomInset > 0 ? bottomInset + untrack(() => legendHeight) + 12 : bottomInset;
		if (!map) return;
		const first = framed === undefined;
		const unchanged = key === framed && (key === null || inset === framedInset);
		if (unchanged || (first && key === null)) {
			framed = key;
			framedInset = inset;
			return;
		}
		framed = key;
		framedInset = inset;
		const bounds = key ? districtsBounds(slugs) : undefined;
		const duration = reducedMotion || first ? 0 : 1200;
		// Clamped to the canvas: fitBounds throws when the padding is larger than the map.
		const height = map.getContainer().clientHeight;
		const fitted = districtPadding(height, inset, { top: DISTRICT_PADDING.top, bottom: DISTRICT_PADDING.bottom });
		const bottom = fitted.bottom;
		// The journey's Exit and progress box sits at the top left: leave it room, within what
		// the canvas can spare (the bottom padding is already clamped).
		const top = trail ? Math.max(fitted.top, Math.min(JOURNEY_TOP_PAD, height - MIN_VISIBLE_MAP_PX - bottom)) : fitted.top;
		// The journey's Previous / Next controls sit at the map's sides: keep the stop clear of them
		// (round buttons on small screens, wider gradient edges on large ones).
		const width = map.getContainer().clientWidth;
		const side = trail
			? width >= 900
				? Math.min(240, Math.round(width * 0.22))
				: Math.min(140, Math.round(width * 0.29))
			: inset > 0
				? 24
				: DISTRICT_PADDING.left;
		const padding = { ...DISTRICT_PADDING, top, bottom, left: side, right: side };
		if (bounds) map.fitBounds(bounds, { padding, maxZoom: 9, duration });
		else map.fitBounds(UGANDA_BOUNDS, { padding: COUNTRY_PADDING, duration });
	});

	/**
	 * MapLibre cannot read CSS variables or oklch(), so these hex values mirror
	 * layout.css: visited = --haunt-visited (stories reported), none = --haunt-none (no stories),
	 * outline = --background, highlight = --primary.
	 * ground (outside Uganda) and lake are darker greys than any district.
	 */
	const COLORS = {
		visited: '#b02a2d',
		none: '#161616',
		ground: '#030403',
		outline: '#050706',
		highlight: '#f2f2f2',
		lake: '#0f0f0f'
	} as const;

	const nameBySlug = new Map(DISTRICT_FEATURES.map((f) => [f.properties.slug, f.properties.name]));
	const labelPoint = new Map(
		DISTRICT_FEATURES.map((f) => [
			f.properties.slug,
			[f.properties.cx, f.properties.cy] as [number, number]
		])
	);

	// Tooltip: pinned to the hovered district's label point. Hidden while dragging and
	// for the open district, which the sidebar already shows.
	let dragging = $state(false);
	let tooltip = $state<{ name: string; label: string; detail: string; x: number; y: number } | null>(null);
	$effect(() => {
		const slug = hovered;
		if (!tooltipSupported || !map || !slug || dragging || outlined.includes(slug)) {
			tooltip = null;
			return;
		}
		const m = map;
		const place = () => {
			const p = m.project(labelPoint.get(slug)!);
			tooltip = {
				name: nameBySlug.get(slug) ?? '',
				label: labelOf(slug),
				detail: stats[slug] ? statLine(stats[slug]) : '',
				x: p.x,
				y: p.y
			};
		};
		place();
		m.on('move', place);
		return () => m.off('move', place);
	});
	// Red districts: those with stories, or in journey mode those reached so far.
	const passedSet = $derived(new Set(trail?.passed ?? []));
	const currentSet = $derived(new Set(trail?.current ?? []));
	const visitedSet = $derived(trail ? new Set([...passedSet, ...currentSet]) : new Set(visited));
	const isVisited = (slug: string) => visitedSet.has(slug);
	const labelOf = (slug: string) =>
		trail
			? currentSet.has(slug)
				? JOURNEY_CURRENT_LABEL
				: passedSet.has(slug)
					? JOURNEY_PASSED_LABEL
					: JOURNEY_LATER_LABEL
			: isVisited(slug)
				? VISITED_LABEL
				: NO_STORIES_LABEL;
	/** Outlined districts: the open one, or the current journey stop. */
	const outlined = $derived(trail ? trail.current : selected ? [selected] : []);

	const districts = $derived<FeatureCollection>({
		type: 'FeatureCollection',
		features: DISTRICT_FEATURES.map((f) => ({
			...f,
			properties: { ...f.properties, visited: isVisited(f.properties.slug) }
		}))
	});
	const lake: FeatureCollection = { type: 'FeatureCollection', features: LAKE_FEATURES };

	const visitedCount = $derived(DISTRICT_FEATURES.filter((f) => isVisited(f.properties.slug)).length);
	/** Phones on the journey: the legend is one short line over the panel. */
	const slim = $derived(!!trail && bottomInset > 0);
	const legend = $derived<{ key: string; label: string; slimLabel?: string; swatch: string; outline: boolean; count: number }[]>(
		trail
			? [
					{ key: 'current', label: JOURNEY_CURRENT_LABEL, slimLabel: 'Current', swatch: 'var(--haunt-visited)', outline: true, count: currentSet.size },
					{ key: 'passed', label: JOURNEY_PASSED_LABEL, slimLabel: 'Earlier', swatch: 'var(--haunt-visited)', outline: false, count: passedSet.size },
					{ key: 'later', label: JOURNEY_LATER_LABEL, slimLabel: 'Not yet', swatch: 'var(--haunt-none)', outline: false, count: DISTRICT_FEATURES.length - visitedCount }
				]
			: [
					{ key: 'visited', label: VISITED_LABEL, swatch: 'var(--haunt-visited)', outline: false, count: visitedCount },
					{ key: 'none', label: NO_STORIES_LABEL, swatch: 'var(--haunt-none)', outline: false, count: DISTRICT_FEATURES.length - visitedCount }
				]
	);

	const fillColor: ExpressionSpecification = ['case', ['boolean', ['get', 'visited'], false], COLORS.visited, COLORS.none];
	const lit: ExpressionSpecification = [
		'any',
		['boolean', ['feature-state', 'hover'], false],
		['boolean', ['feature-state', 'selected'], false]
	];

	const bounds: LngLatBoundsLike = UGANDA_BOUNDS;
	const maxBounds: LngLatBoundsLike = [
		UGANDA_BOUNDS[0] - 3,
		UGANDA_BOUNDS[1] - 3,
		UGANDA_BOUNDS[2] + 3,
		UGANDA_BOUNDS[3] + 3
	];
</script>

<div
	class="relative h-full w-full"
	role="group"
	aria-label="Interactive map of Uganda by district. The district list has the same links."
>
	<MapLibre
		bind:map
		class="h-full w-full"
		style={{ version: 8, sources: {}, layers: [] }}
		{bounds}
		fitBoundsOptions={{ padding: COUNTRY_PADDING }}
		{maxBounds}
		minZoom={5}
		maxZoom={11}
		autoloadGlobalCss={false}
		attributionControl={false}
		dragRotate={false}
		pitchWithRotate={false}
		cursor={hovered ? 'pointer' : ''}
		onload={() => (styleLoaded = true)}
		ondragstart={() => (dragging = true)}
		ondragend={() => (dragging = false)}
	>
		<BackgroundLayer paint={{ 'background-color': COLORS.ground }} />

		<GeoJSONSource data={lake}>
			<FillLayer paint={{ 'fill-color': COLORS.lake }} />
		</GeoJSONSource>

		<GeoJSONSource data={districts} promoteId="slug">
			<FillLayer
				paint={{ 'fill-color': fillColor }}
				onmousemove={(e) => {
					if (finePointer) hovered = e.features?.[0]?.properties.slug ?? null;
				}}
				onmouseleave={() => (hovered = null)}
				onclick={(e) => {
					const slug = e.features?.[0]?.properties.slug;
					if (slug) onselect?.(slug);
				}}
			/>
			<LineLayer
				paint={{
					'line-color': ['case', lit, COLORS.highlight, COLORS.outline],
					'line-width': ['case', lit, 2.5, 0.8]
				}}
			/>
			{#if hovered}
				<FeatureState id={hovered} state={{ hover: true }} />
			{/if}
			<!-- Feature state throws until the style has loaded, which matters when the page
			     opens with a district already selected (/district/<slug>). -->
			{#if styleLoaded}
				{#each outlined as slug (slug)}
					<FeatureState id={slug} state={{ selected: true }} />
				{/each}
			{/if}
		</GeoJSONSource>

		<NavigationControl showCompass={false} position="bottom-right" />
	</MapLibre>

	<!-- In the server-rendered HTML, so it shows before any script runs. Gone once MapLibre has loaded. -->
	{#if !styleLoaded}
		<div class="absolute inset-0 z-[5]" out:fade={{ duration: reducedMotion ? 0 : 300 }}>
			<MapLoading />
		</div>
	{/if}

	{#if tooltipSupported}
		<DistrictTooltip target={tooltip} />
	{/if}

	<!-- Lifted above the phone's journey panel, which does not slide away like the drawer. -->
	<!-- Over the phone's journey panel the legend is one line (the three states only), so the
	     stop has room. -->
	<div
		class="pointer-events-none absolute bottom-4 left-4 z-10 max-w-[calc(100%-5rem)] rounded-md border border-border bg-background/80 backdrop-blur-sm {slim
			? 'px-2.5 py-1.5 text-xs'
			: 'px-3 py-2 text-sm'}"
		style:bottom={slim ? `${bottomInset + 12}px` : undefined}
		bind:clientHeight={legendHeight}
	>
		{#if !slim}
			<p class="min-h-6 font-display text-base" aria-live="polite">
				{#if hovered}
					{nameBySlug.get(hovered)}: {trail ? labelOf(hovered) : statLine(stats[hovered])}
				{:else if trail}
					The journey so far
				{:else}
					Pick a district
				{/if}
			</p>
			<p class="text-xs text-muted-foreground">{trail ? 'Stops in the order the stories report them' : 'Districts with published news stories'}</p>
		{/if}
		<ul class="flex flex-wrap gap-x-3 gap-y-1 {slim ? '' : 'mt-1'}" aria-label={trail ? 'Legend: journey stops' : 'Legend: districts with published news stories'}>
			{#each legend as row (row.key)}
				<li class="flex items-center gap-1.5">
					<span
						class="inline-block {slim ? 'size-2.5' : 'size-3'} rounded-sm border {row.outline ? 'border-2 border-foreground' : 'border-border'}"
						style:background={row.swatch}
					></span>
					{slim ? (row.slimLabel ?? row.label) : row.label}
					{#if !slim}<span class="text-muted-foreground tabular-nums">{row.count}</span>{/if}
				</li>
			{/each}
		</ul>
		<!-- The data note, once per view: here while the map shows story data and no district is
		     open (an open case file shows the full note; the journey panel shows it too). -->
		{#if visitedCount > 0 && !selected && !trail}
			<p class="mt-1.5 text-xs text-muted-foreground">
				Counts don't measure corruption. Tags are not accusations. All from news reports.
			</p>
		{/if}
	</div>
</div>
