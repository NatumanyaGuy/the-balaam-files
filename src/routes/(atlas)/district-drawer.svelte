<!--
	Phones: the district case file as a bottom drawer over the map. Modal: the overlay
	blocks the map, so the drawer has to be closed (tap outside, swipe down, Back) before
	another district can be picked. It reads the
	shallow state set by openDistrict, or the route's own data when the phone landed
	directly on /district/<slug>.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Drawer from '#lib/components/ui/drawer/index.js';
	import { IsMobile } from '#lib/hooks/is-mobile.svelte.js';
	import { DRAWER_SNAPS, OPEN_SNAP, drawerOffset, snapFraction } from '#lib/atlas/drawer.ts';
	import { DISTRICT_ROUTE, useAtlas } from './atlas-state.svelte.ts';
	import { adoptLanding, closeDistrict } from './district-nav.ts';
	import type { CaseFileData } from '#lib/stories/case-file.ts';
	import CaseFile from './district/[slug]/case-file.svelte';

	let { sample }: { sample: boolean } = $props();

	const mobile = new IsMobile();
	const atlas = useAtlas();

	// While a direct landing swaps its history entry (adoptLanding), keep showing that district.
	let held = $state<NonNullable<App.PageState['district']> | null>(null);

	const current = $derived.by<CaseFileData | null>(() => {
		const s = page.state.district ?? held;
		if (s) return { district: s.district, stories: s.stories ?? [], stat: s.stat ?? null };
		if (page.route.id === DISTRICT_ROUTE && page.data.district) {
			return {
				district: page.data.district as CaseFileData['district'],
				stories: (page.data.stories as CaseFileData['stories'] | undefined) ?? [],
				stat: (page.data.stat as CaseFileData['stat'] | undefined) ?? null
			};
		}
		return null;
	});
	const open = $derived(mobile.current && current !== null);

	// Keep the last case file on screen while the drawer slides away.
	let shown = $state<CaseFileData | null>(null);
	$effect(() => {
		if (current) shown = current;
	});

	// Two heights: opens tall (85%) and can be dragged down to a peek. The map camera follows
	// the height (atlas.drawerSnap), so the district stays visible above the drawer.
	let activeSnapPoint = $state<number | string | null>(OPEN_SNAP);
	$effect(() => {
		if (open) activeSnapPoint = OPEN_SNAP;
	});
	$effect(() => {
		atlas.drawerSnap = open ? snapFraction(activeSnapPoint) : OPEN_SNAP;
	});

	// How far the full-height drawer sits below the screen edge at the current height.
	// vaul-svelte 1.x positions the drawer, before its first snap animation, with
	// --snap-point-height taken from ctx.activeSnapPointIndex, which its root context does not
	// expose, so it always uses the FIRST (peek) snap. The drawer then opened at 45%. We set the
	// value ourselves (on <html>, which the portalled drawer inherits from) and override vaul's.
	let innerHeight = $state(0);
	const offset = $derived(drawerOffset(innerHeight, activeSnapPoint));
	$effect(() => {
		const root = document.documentElement;
		root.style.setProperty('--district-drawer-offset', `${offset}px`);
		return () => root.style.removeProperty('--district-drawer-offset');
	});

	// A phone that landed on /district/<slug> gets /map behind the drawer, once, so Back closes
	// the drawer instead of leaving the site.
	let adopted = false;
	$effect(() => {
		if (adopted || !mobile.current || page.route.id !== DISTRICT_ROUTE || page.state.district || !page.data.district) return;
		adopted = true;
		const d = current!;
		void adoptLanding({ district: d.district, stories: d.stories, stat: d.stat, sample }, atlas, (h) => (held = h));
	});

	// Closing goes through history, which clears the state a moment later. Don't close twice.
	let closing = false;
	$effect(() => {
		if (!open) closing = false;
	});
	function close() {
		if (closing) return;
		closing = true;
		closeDistrict(sample);
	}

	// Each time a case file opens (including switching districts), move focus to its heading
	// so screen readers announce it.
	let heading = $state<HTMLElement | null>(null);
	$effect(() => {
		if (!open) return;
		void shown?.district.slug;
		tick().then(() => heading?.focus({ preventScroll: true }));
	});
</script>

<svelte:window bind:innerHeight />

<svelte:head>
	{#if open && shown}
		<title>{shown.district.name} · The haunted map · The Balaam Files</title>
	{/if}
</svelte:head>

<Drawer.Root
	{open}
	onOpenChange={(o) => {
		// With a story on top, only the story closes (its own handler goes back one entry).
		if (!o && open && !page.state.story) close();
	}}
	snapPoints={DRAWER_SNAPS}
	fadeFromIndex={0}
	bind:activeSnapPoint
	shouldScaleBackground={false}
>
	<!-- Dim the map without blurring it, so the camera's zoom stays visible behind. -->
	<Drawer.Content
		overlayClass="bg-black/40 supports-backdrop-filter:backdrop-blur-none"
		class="h-full data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[100svh] [--snap-point-height:var(--district-drawer-offset,0px)]!"
	>
		<Drawer.Description class="sr-only">District case file</Drawer.Description>
		<!-- Not scrolled, so dragging here (and the handle above) moves the drawer between its heights. -->
		<div class="shrink-0 px-4 pt-1">
			<Button
				variant="link"
				size="lg"
				class="-ms-3 w-fit text-base text-muted-foreground"
				onclick={close}
			>
				<ArrowLeftIcon aria-hidden="true" /> Back to the map
			</Button>
		</div>
		<!--
			The case file scrolls. data-vaul-no-drag matters: below the full height vaul treats every
			touch inside the drawer as a drag (it is translated), so without it the list can't scroll.
			The drawer is full height and slid down, so part of it is below the screen edge. The
			bottom padding includes that part (offset), so the last story can always be scrolled
			into view at either height.
		-->
		<div
			data-vaul-no-drag
			class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2"
			style:padding-bottom="calc({offset}px + env(safe-area-inset-bottom, 0px) + 2rem)"
		>
			{#if shown}
				<CaseFile data={shown} inDrawer>
					{#snippet title(name)}
						<Drawer.Title
							bind:ref={heading}
							tabindex={-1}
							class="mt-2 font-display text-4xl font-semibold outline-none"
						>
							{name}
						</Drawer.Title>
					{/snippet}
				</CaseFile>
			{/if}
		</div>
	</Drawer.Content>
</Drawer.Root>
