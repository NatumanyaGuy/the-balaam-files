/**
 * Journey mode: the campaign as a sequence of stops, in the order the stories report it.
 * Pure, so it can be tested without a server or a browser.
 *
 * A stop is one district (or one roundup's set of districts) over a short window. Each story
 * is placed on its timeline date (storyDate: the action date, else the publication date).
 * Stories about the same district set whose dates are at most `windowDays` apart join the
 * same stop, so two outlets covering one visit become one stop; a later visit is a new stop.
 */
import { chronological, daysBetween, dayOf, storyDate, type DatedStory } from './rules.ts';

export const JOURNEY_WINDOW_DAYS = 3;

/** Map legend labels in journey mode (each map state has a text label, never colour alone). */
export const JOURNEY_CURRENT_LABEL = 'Current stop';
export const JOURNEY_PASSED_LABEL = 'Earlier stops';
export const JOURNEY_LATER_LABEL = 'Not reached yet';

export interface JourneyInput extends DatedStory {
	id: string;
	/** District slugs the story counts in. */
	districts: readonly string[];
}

export interface JourneyStop<T> {
	/** Stable across rebuilds while the stop's first day and districts stay the same. */
	id: string;
	/** District slugs, sorted. Several for a roundup. */
	districts: string[];
	/** YYYY-MM-DD of the earliest and latest story in the stop. */
	firstDay: string;
	lastDay: string;
	/** 'publication' when no story in the stop gives an action date. */
	dateBasis: 'action' | 'publication';
	/** Oldest first. */
	stories: T[];
}

export interface Journey<T> {
	stops: JourneyStop<T>[];
	/** Published stories left out because they have no valid date. */
	undated: number;
}

/** Up to two districts in the id, then a count, so roundup ids stay short. */
function stopId(firstDay: string, districts: string[]): string {
	const head = districts.slice(0, 2).join('-');
	const more = districts.length > 2 ? `-and-${districts.length - 2}` : '';
	return `${firstDay}-${head}${more}`;
}

export function buildJourney<T extends JourneyInput>(
	stories: readonly T[],
	opts: { windowDays?: number } = {}
): Journey<T> {
	const windowDays = opts.windowDays ?? JOURNEY_WINDOW_DAYS;
	let undated = 0;
	const dated: { story: T; day: string; key: string; districts: string[] }[] = [];
	for (const s of stories) {
		if (s.state !== 'published') continue;
		const districts = [...new Set(s.districts.filter(Boolean))].sort();
		if (districts.length === 0) continue;
		const day = storyDate(s);
		if (!day) {
			undated++;
			continue;
		}
		dated.push({ story: s, day, key: districts.join('|'), districts });
	}
	// Oldest first, with a total order (ties by update time, then id), so the result never
	// depends on the order the stories arrived in.
	dated.sort((a, b) => chronological(a.story, b.story));

	type Draft = { key: string; districts: string[]; firstDay: string; lastDay: string; items: { story: T; day: string }[] };
	const drafts: Draft[] = [];
	const latestByKey = new Map<string, Draft>();
	for (const d of dated) {
		const open = latestByKey.get(d.key);
		if (open && daysBetween(open.lastDay, d.day) <= windowDays) {
			open.items.push({ story: d.story, day: d.day });
			if (d.day > open.lastDay) open.lastDay = d.day;
			continue;
		}
		const draft: Draft = { key: d.key, districts: d.districts, firstDay: d.day, lastDay: d.day, items: [{ story: d.story, day: d.day }] };
		drafts.push(draft);
		latestByKey.set(d.key, draft);
	}

	drafts.sort((a, b) => (a.firstDay !== b.firstDay ? (a.firstDay < b.firstDay ? -1 : 1) : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

	const used = new Map<string, number>();
	const stops = drafts.map((d): JourneyStop<T> => {
		const base = stopId(d.firstDay, d.districts);
		const n = (used.get(base) ?? 0) + 1;
		used.set(base, n);
		return {
			id: n === 1 ? base : `${base}-${n}`,
			districts: d.districts,
			firstDay: d.firstDay,
			lastDay: d.lastDay,
			dateBasis: d.items.some((x) => dayOf(x.story.action_date) !== null) ? 'action' : 'publication',
			stories: d.items.map((x) => x.story)
		};
	});
	return { stops, undated };
}

/**
 * The map trail at stop `index`: districts of earlier stops (passed) and of this one
 * (current). A district in the current stop is only listed as current.
 */
export function trailAt(stops: readonly { districts: readonly string[] }[], index: number): { passed: string[]; current: string[] } {
	const stop = stops[index];
	if (!stop) return { passed: [], current: [] };
	const current = [...new Set(stop.districts)];
	const now = new Set(current);
	const passed = new Set<string>();
	for (let i = 0; i < index; i++) for (const d of stops[i].districts) if (!now.has(d)) passed.add(d);
	return { passed: [...passed].sort(), current };
}

/** The first stop that includes this district, or -1. */
export function firstStopFor(stops: readonly { districts: readonly string[] }[], slug: string): number {
	return stops.findIndex((s) => s.districts.includes(slug));
}

/** The stop for a ?stop= id: unknown or missing ids give the first stop. */
export function stopIndex(stops: readonly { id: string }[], id: string | null | undefined): number {
	const i = id ? stops.findIndex((s) => s.id === id) : -1;
	return i === -1 ? 0 : i;
}
