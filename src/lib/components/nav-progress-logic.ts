/** Pure rules for the page-navigation progress bar. */

/** A navigation must be pending this long before the bar shows. */
export const SHOW_DELAY_MS = 150;

/** The trickle never goes past this; the bar only reaches 100% when the navigation ends. */
export const TRICKLE_CAP = 0.9;

type UrlLike = { pathname: string };

/**
 * True only for a change of page. Search or hash changes (journey steps use `?stop=`)
 * and unknown ends are not page changes.
 */
export function isPageChange(from: UrlLike | null | undefined, to: UrlLike | null | undefined): boolean {
	if (!from || !to) return false;
	return from.pathname !== to.pathname;
}

/** One trickle step: moves a fifth of the way to the cap, so it slows down and never arrives. */
export function nextProgress(p: number): number {
	if (p >= TRICKLE_CAP) return p;
	return p + (TRICKLE_CAP - p) * 0.2;
}
