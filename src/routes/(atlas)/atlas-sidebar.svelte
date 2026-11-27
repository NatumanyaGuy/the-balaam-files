<!--
	The right-hand sidebar shell for the (atlas) layout. The child page fills it:
	the district browser on /map, a case file on /district/<slug>. On phones this is a
	sheet that only ever shows the district browser; case files use district-drawer.svelte.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { DISTRICT_ROUTE, JOURNEY_ROUTE, MAP_ROUTE, useAtlas } from './atlas-state.svelte.ts';
	import type { DistrictStat, Headline } from '#lib/stories/rules.ts';
	import DistrictBrowser from './map/district-browser.svelte';

	let {
		sample,
		districts,
		stats,
		headline,
		children
	}: {
		sample: boolean;
		districts: { slug: string; name: string; region: string }[];
		stats: Record<string, DistrictStat>;
		headline: Headline;
		children: Snippet;
	} = $props();

	const sidebar = Sidebar.useSidebar();
	const atlas = useAtlas();

	// Remember where the list was scrolled; the list unmounts when a case file opens.
	function onScroll() {
		if (page.route.id === MAP_ROUTE && atlas.scroller) atlas.listScroll = atlas.scroller.scrollTop;
	}
</script>

<!-- On phones the sidebar is a portalled Sheet outside the Provider, so it also gets the
     muted background with a class. -->
<Sidebar.Root
	side="right"
	variant="inset"
	collapsible="offcanvas"
	class="data-[mobile=true]:bg-muted"
>
	<Sidebar.Content bind:ref={atlas.scroller} class="px-2 pt-2" onscroll={onScroll}>
		<!-- On phones the sheet is only the district list; case files open in the drawer and the
		     journey is a panel over the map. Those routes would otherwise render their page in here. -->
		{#if sidebar.isMobile && (page.route.id === DISTRICT_ROUTE || page.route.id === JOURNEY_ROUTE)}
			<DistrictBrowser {districts} {sample} {stats} {headline} />
		{:else}
			{@render children()}
		{/if}
	</Sidebar.Content>

	{#if sample}
		<Sidebar.Footer>
			<p
				role="note"
				class="rounded-md border border-dashed border-haunted px-2 py-1.5 text-xs text-haunted"
			>
				SAMPLE DATA (development only). These are not real allegations.
			</p>
		</Sidebar.Footer>
	{/if}
</Sidebar.Root>
