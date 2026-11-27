/**
 * Pure decisions behind the journey's slideshow controls, kept apart from the Svelte code so
 * they can be unit tested.
 */
import type { JourneyStop } from '#lib/stories/journey.ts';
import { formatDay } from '#lib/stories/rules.ts';

/** A swipe must move at least this far sideways... */
export const SWIPE_MIN_PX = 50;
/** ...and clearly more sideways than up or down. */
export const SWIPE_RATIO = 1.5;

/** The stop `delta` steps away, clamped to the journey; null when there is nowhere to go. */
export function targetIndex(index: number, delta: number, total: number): number | null {
	if (total <= 0) return null;
	const t = Math.min(total - 1, Math.max(0, index + delta));
	return t === index ? null : t;
}

/** How far through the journey, 0 to 1: stop 1 of N is 0, the last stop is 1. */
export function journeyProgress(index: number, total: number): number {
	if (total <= 1) return 1;
	return Math.min(1, Math.max(0, index / (total - 1)));
}

/** A horizontal swipe on the phone panel header: left = next (+1), right = previous (-1), else 0. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
	if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= SWIPE_RATIO * Math.abs(dy)) return 0;
	return dx < 0 ? 1 : -1;
}

/** "Kabale, Kisoro and Rukiga" from slugs. */
export function stopNames(districts: readonly string[], nameBySlug: ReadonlyMap<string, string>): string {
	const n = districts.map((s) => nameBySlug.get(s) ?? s);
	return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
}

/** "26 Jan 2026" or "26 Jan 2026 to 28 Jan 2026". */
export function stopDates(stop: Pick<JourneyStop<unknown>, 'firstDay' | 'lastDay'>): string {
	return stop.firstDay === stop.lastDay ? formatDay(stop.firstDay) : `${formatDay(stop.firstDay)} to ${formatDay(stop.lastDay)}`;
}

export interface ArrowParts {
	/** Small line above: "Next stop" / "Previous stop" (shown in capitals). */
	kicker: string;
	/** The district name(s), the main line. */
	names: string;
	/** "7 May 2026", plus " · date from publication" when no story gives an action date. */
	date: string;
	/** The accessible name: the visible words in order, "Next stop: Mbale, 7 May 2026". */
	aria: string;
}

/** The three lines on an arrow, naming the stop it goes to, and its accessible name. */
export function arrowParts(
	dir: 'previous' | 'next',
	stop: Pick<JourneyStop<unknown>, 'districts' | 'firstDay' | 'dateBasis'>,
	nameBySlug: ReadonlyMap<string, string>
): ArrowParts {
	const kicker = dir === 'next' ? 'Next stop' : 'Previous stop';
	const names = stopNames(stop.districts, nameBySlug);
	const day = formatDay(stop.firstDay);
	const date = stop.dateBasis === 'publication' ? `${day} · date from publication` : day;
	return { kicker, names, date, aria: `${kicker}: ${names}, ${date}` };
}
