/**
 * Opening and closing a district's case file, and the phone's district list sheet.
 * On phones both are shallow routes (https://svelte.dev/docs/kit/shallow-routing) over
 * /map, so Back and swipe gestures close them. Elsewhere a district is a normal
 * navigation to the sidebar page.
 */
import { goto, preloadData } from '$app/navigation';
import { page } from '$app/state';
import { withSample } from '#lib/atlas/links.ts';
import { DISTRICT_ROUTE, type AtlasState } from './atlas-state.svelte.ts';
import type { CaseFileStory } from '#lib/stories/case-file.ts';
import { planCloseDistrict, planCloseStory, planLanding, planOpen, planOpenStory } from './district-nav-plan.ts';

/** A plain, cloneable copy for history state (the values are JSON: strings, numbers, arrays). */
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Matches IsMobile's breakpoint (768px). */
const isMobileNow = () => window.matchMedia('(max-width: 767px)').matches;

export async function openDistrict(slug: string, sample: boolean, atlas: AtlasState) {
	const href = withSample(`/district/${slug}`, sample);
	const plan = planOpen({
		mobile: isMobileNow(),
		onDistrictRoute: page.route.id === DISTRICT_ROUTE,
		hasShallowDistrict: page.state.district != null,
		hasShallowSheet: page.state.sheet === true
	});

	if (!plan.shallow) {
		await goto(href, { replace: plan.replace, reset: false });
		return;
	}

	// Start the camera now, as a normal navigation does on desktop, not when the data arrives.
	atlas.pendingSlug = slug;
	try {
		// Run the route's load, as SvelteKit would on navigation, and keep only what the
		// drawer needs. The merged data also carries the map's GeoJSON, too big for history.
		const result = await preloadData(href);
		if (result.type !== 'loaded' || result.status !== 200) {
			await goto(href);
			return;
		}
		await goto(href, {
			shallow: true,
			replace: plan.replace,
			reset: false,
			state: {
				district: {
					district: result.data.district,
					stories: result.data.stories,
					stat: result.data.stat,
					sample
				}
			}
		});
	} finally {
		if (atlas.pendingSlug === slug) atlas.pendingSlug = null;
	}
}

export function closeDistrict(sample: boolean) {
	const plan = planCloseDistrict({ hasShallowDistrict: page.state.district != null, hasStory: page.state.story != null });
	if (plan === 'back') history.back();
	else if (plan === 'back2') history.go(-2);
	else void goto(withSample('/map', sample));
}

/**
 * Open a story (desktop dialog or the phone's stacked drawer) as a shallow history entry on
 * the current URL, so Back closes it before anything else. History state must be cloneable,
 * so the story is copied as plain data (it may come from reactive state).
 */
export function openStory(story: CaseFileStory, from?: HTMLElement | null) {
	if (page.state.story?.id === story.id) return;
	opener = from ?? null;
	closingStory = null;
	const state = planOpenStory(plain(page.state), plain(story));
	void goto('', { shallow: true, reset: false, state });
}

/**
 * Close the open story by undoing its entry. A drawer can report "closed" twice (drag release,
 * then the open prop changing) before page.state updates, and a second history.back() would
 * also close the district. So each opened story is closed at most once.
 */
let closingStory: string | null = null;
/** The preview that opened the current story, so focus can go back to it on close. */
let opener: HTMLElement | null = null;
export const storyOpener = () => opener;
/** A story entry is showing again (opened, or restored by Forward): it may be closed once more. */
export function storyShown() {
	closingStory = null;
}
export function closeStory() {
	if (planCloseStory(page.state) !== 'back') return;
	const id = page.state.story!.id;
	if (closingStory === id) return;
	closingStory = id;
	history.back();
}

/**
 * Phones that landed on /district/<slug>: replace that entry with /map and push the district
 * as a shallow entry, so Back closes the drawer instead of leaving the site. `hold` keeps the
 * drawer showing this district while the entry is swapped. The URL ends as /district/<slug>.
 */
export async function adoptLanding(district: NonNullable<App.PageState['district']>, atlas: AtlasState, hold: (d: typeof district | null) => void) {
	if (!planLanding({ mobile: isMobileNow(), onDistrictRoute: page.route.id === DISTRICT_ROUTE, hasShallowDistrict: page.state.district != null })) return;
	const href = withSample(`/district/${district.district.slug}`, district.sample);
	const snapshot = plain(district);
	hold(snapshot);
	atlas.pendingSlug = snapshot.district.slug;
	try {
		await goto(withSample('/map', district.sample), { replace: true, reset: false });
		await goto(href, { shallow: true, reset: false, state: { district: snapshot } });
	} finally {
		if (atlas.pendingSlug === snapshot.district.slug) atlas.pendingSlug = null;
		hold(null);
	}
}

/** Phones: open the district list sheet as a history entry on the current URL. */
export function openSheet() {
	if (page.state.sheet) return;
	void goto('', { shallow: true, reset: false, state: { sheet: true } });
}

/** Phones: close the sheet by undoing its entry. Already gone (e.g. replaced) means nothing to do. */
export function closeSheet() {
	if (page.state.sheet) history.back();
}
