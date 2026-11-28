import { getContext, setContext } from 'svelte';
import { OPEN_SNAP } from '#lib/atlas/drawer.ts';

/** Route ids inside the (atlas) group. */
export const MAP_ROUTE = '/(atlas)/map';
export const DISTRICT_ROUTE = '/(atlas)/district/[slug]';
export const JOURNEY_ROUTE = '/(atlas)/journey';

/**
 * Sidebar state that has to survive moving between /map and /district/<slug>.
 * The layout owns one instance; pages read it from context.
 */
export class AtlasState {
	/** Search text in the district browser. */
	query = $state('');
	/** Regions whose accordion is open. All closed by default. */
	openRegions = $state<string[]>([]);
	/** Last scroll position of the district list. */
	listScroll = 0;
	/** The sidebar's scroll container (desktop panel or the phone sheet with the list). */
	scroller = $state<HTMLElement | null>(null);
	/**
	 * True when the current district was reached from /map in this tab, so
	 * "Back to districts" can use history.back() and land on the same list.
	 */
	canGoBack = $state(false);
	/**
	 * Phones: district being opened while its data loads, so the camera starts zooming on
	 * the tap rather than when the drawer appears.
	 */
	pendingSlug = $state<string | null>(null);
	/** Phones: the case file drawer's current height (fraction of the window), for framing the map. */
	drawerSnap = $state(OPEN_SNAP);
	/** Phones: height in pixels of the journey panel over the bottom of the map. */
	journeyInset = $state(0);
	/** Phones: the journey panel shows its stories (expanded) or only the stop header (peek). Kept across steps. */
	journeyExpanded = $state(false);
}

const KEY = Symbol('atlas');

export const setAtlas = (state: AtlasState) => setContext(KEY, state);
export const useAtlas = () => getContext<AtlasState>(KEY);
