/**
 * Pure decisions behind opening and closing a district. Kept apart from district-nav.ts
 * (which needs the browser and SvelteKit) so they can be unit tested.
 */

export type OpenPlan = {
	/** Keep /map rendered and show the case file in the drawer (history entry only). */
	shallow: boolean;
	/** Replace the current history entry instead of pushing a new one. */
	replace: boolean;
};

/**
 * - Desktop: a normal navigation; switching between districts replaces the entry.
 * - Phone on /map: a shallow entry. If a shallow entry is already showing (another
 *   district's drawer, or the district list sheet) it is replaced, so one Back returns
 *   to /map with nothing open.
 * - Phone that landed on /district/<slug> (no /map entry behind it): a normal replace, so
 *   the drawer keeps reading the route's own data.
 */
export function planOpen(opts: {
	mobile: boolean;
	onDistrictRoute: boolean;
	hasShallowDistrict: boolean;
	hasShallowSheet?: boolean;
}): OpenPlan {
	if (!opts.mobile) return { shallow: false, replace: opts.onDistrictRoute };
	if (opts.onDistrictRoute) return { shallow: false, replace: true };
	return { shallow: true, replace: opts.hasShallowDistrict || !!opts.hasShallowSheet };
}

/** A shallow entry is undone with Back; a direct landing has nothing behind it, so go to /map. */
export function planClose(hasShallowDistrict: boolean): 'back' | 'map' {
	return hasShallowDistrict ? 'back' : 'map';
}

/**
 * Closing the phone district drawer. An open story is its own entry on top of the district's,
 * so both are undone together ('back2'). Without a shallow district entry there is nothing to
 * go back to, so go to /map.
 */
export function planCloseDistrict(opts: { hasShallowDistrict: boolean; hasStory: boolean }): 'back' | 'back2' | 'map' {
	if (!opts.hasShallowDistrict) return 'map';
	return opts.hasStory ? 'back2' : 'back';
}

/**
 * Opening a story (dialog on desktop, stacked drawer on a phone): a new shallow entry on the
 * same URL. The rest of the state (the phone's district) is kept, so the case file stays
 * rendered under the story and Back only closes the story.
 */
export function planOpenStory<S extends object, T>(state: S, story: T): S & { story: T } {
	return { ...state, story };
}

/** Closing a story undoes its entry. No story in this entry means there is nothing to close. */
export function planCloseStory(state: { story?: unknown }): 'back' | 'none' {
	return state.story ? 'back' : 'none';
}

/**
 * A phone that landed directly on /district/<slug> (for example from a shared link) has no
 * /map entry behind the drawer, so Back would leave the site. Swap that entry for /map and
 * push the district as a shallow entry on top: the URL still reads /district/<slug>, the
 * first Back closes the drawer and a reload still opens the district.
 */
export function planLanding(opts: { mobile: boolean; onDistrictRoute: boolean; hasShallowDistrict: boolean }): boolean {
	return opts.mobile && opts.onDistrictRoute && !opts.hasShallowDistrict;
}
