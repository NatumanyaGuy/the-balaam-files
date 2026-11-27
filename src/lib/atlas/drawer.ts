/**
 * Phone case-file drawer: its two heights and what the map camera needs from them.
 * Pure, so it can be tested without a browser. Heights are fractions of the window.
 */

/** Peek and open heights, lowest first (vaul needs ascending snap points). */
export const DRAWER_SNAPS = [0.45, 0.95];
/** The height the drawer opens at. */
export const OPEN_SNAP = DRAWER_SNAPS[DRAWER_SNAPS.length - 1];

/** The map must keep at least this many pixels of the district visible above the drawer. */
export const MIN_VISIBLE_MAP_PX = 56;

/** Vaul reports the active snap as a number, a CSS length or null. Anything else means the open height. */
export function snapFraction(snap: number | string | null | undefined): number {
	return typeof snap === 'number' && snap > 0 && snap <= 1 ? snap : OPEN_SNAP;
}

/** Pixels of the full-height drawer pushed below the bottom of the window (its translateY). */
export function drawerOffset(windowHeight: number, snap: number | string | null | undefined): number {
	return Math.max(0, windowHeight - drawerCover(windowHeight, snap));
}

/** Pixels at the bottom of the window covered by the drawer. */
export function drawerCover(windowHeight: number, snap: number | string | null | undefined): number {
	return Math.max(0, Math.round(windowHeight * snapFraction(snap)));
}

export interface VerticalPadding {
	top: number;
	bottom: number;
}

/**
 * Camera padding for framing a district above the drawer. `cover` is how much of the bottom
 * the drawer hides. The sum is clamped so MapLibre always has a canvas to fit into
 * (fitBounds throws when the padding is larger than the map).
 */
export function districtPadding(
	canvasHeight: number,
	cover: number,
	base: VerticalPadding = { top: 48, bottom: 112 }
): VerticalPadding {
	if (cover <= 0) return clampPadding(canvasHeight, base);
	// Under a drawer the map strip is small, so use tighter margins around the district.
	return clampPadding(canvasHeight, { top: Math.min(base.top, 24), bottom: cover + 12 });
}

function clampPadding(canvasHeight: number, p: VerticalPadding): VerticalPadding {
	const room = Math.max(0, canvasHeight - MIN_VISIBLE_MAP_PX);
	const top = Math.min(p.top, room);
	const bottom = Math.min(p.bottom, Math.max(0, room - top));
	return { top, bottom };
}
