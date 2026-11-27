/**
 * Pure rules for stories. Client-safe (no server imports): the admin review page
 * uses publishProblem for its live checklist. The server adds the wording check
 * (#lib/server/stories/publish.ts). pb/pb_hooks/stories.js mirrors
 * publishProblem; stories-parity.test.ts runs both.
 */

export type StoryState = 'draft' | 'published' | 'retracted';

export interface PublishFields {
	url?: string | null;
	summary?: string | null;
	/** Districts the story counts in. One for an ordinary story, two or more for a roundup. */
	districts?: readonly string[] | null;
	/**
	 * Roundup flag. When it is a boolean, the one-main-district rule applies. When it is
	 * undefined (the old article migration, which predates the flag) only "at least one" applies.
	 */
	is_roundup?: boolean | null;
	tags?: readonly string[] | null;
}

export const PUBLISH_MESSAGES = {
	url: 'A story needs a source URL.',
	summary: 'A story needs a summary.',
	districts: 'A story needs at least one district.',
	main_district: 'A story that is not a roundup needs exactly one main district. Move the others to "Also named", or mark it as covering several districts.',
	roundup_districts: 'A story that covers several districts needs at least two. Pick a main district instead, or add the others.',
	tags: 'A story needs at least one tag.'
} as const;

function isHttpUrl(s: string): boolean {
	try {
		const u = new URL(s.trim());
		return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.length > 0;
	} catch {
		return false;
	}
}

/** Everything still missing before a story may be published, in a fixed order. */
export function publishProblems(s: PublishFields): (keyof typeof PUBLISH_MESSAGES)[] {
	const out: (keyof typeof PUBLISH_MESSAGES)[] = [];
	if (!s.url || !isHttpUrl(s.url)) out.push('url');
	if (!s.summary || s.summary.trim() === '') out.push('summary');
	const count = new Set((s.districts ?? []).filter(Boolean)).size;
	if (count === 0) out.push('districts');
	else if (s.is_roundup === false && count > 1) out.push('main_district');
	else if (s.is_roundup === true && count < 2) out.push('roundup_districts');
	if (!s.tags || s.tags.filter(Boolean).length === 0) out.push('tags');
	return out;
}

/**
 * A story that predates the main-district rule: not a roundup, yet it lists several
 * districts. It stays as it is until someone edits it; the admin lists these for review.
 */
export function needsDistrictReview(s: { is_roundup?: boolean | null; districts?: readonly string[] | null }): boolean {
	return !s.is_roundup && new Set((s.districts ?? []).filter(Boolean)).size > 1;
}

/** The first problem as a message, or null when the story may be published. */
export function publishProblem(s: PublishFields): string | null {
	const first = publishProblems(s)[0];
	return first ? PUBLISH_MESSAGES[first] : null;
}

/** Split into sentences. Punctuation followed by whitespace ends a sentence. */
export function sentences(text: string): string[] {
	return text
		.split(/[.!?]+\s+/)
		.map((s) => s.trim())
		.filter(Boolean);
}

/* -------------------------------- dates -------------------------------- */

const DAY_MS = 86_400_000;

/** YYYY-MM-DD of an ISO or PocketBase date ("2026-11-03 00:00:00.000Z"), or null. */
export function dayOf(d: string | null | undefined): string | null {
	if (!d) return null;
	const day = d.slice(0, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
	const t = new Date(`${day}T00:00:00Z`);
	return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === day ? day : null;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export interface DatedStory {
	state: StoryState | string;
	/** When the visit or action happened, as the story reports it. */
	action_date?: string | null;
	published_at?: string | null;
	updated?: string | null;
	id?: string;
}

/**
 * The date a story sits at on a timeline: when the action happened, falling
 * back to when the story was published. Null if neither is a valid date.
 */
export function storyDate(s: Pick<DatedStory, 'action_date' | 'published_at'>): string | null {
	return dayOf(s.action_date) ?? dayOf(s.published_at);
}

/** Ties: last update, then id, so the order never depends on input order. */
function tieBreak(a: DatedStory, b: DatedStory): number {
	const ua = a.updated ?? '';
	const ub = b.updated ?? '';
	if (ua !== ub) return ua < ub ? 1 : -1;
	const ia = a.id ?? '';
	const ib = b.id ?? '';
	return ia < ib ? -1 : ia > ib ? 1 : 0;
}

/** Newest timeline date first; undated stories last. A total order (use with Array.prototype.sort). */
export function byTimelineDate(a: DatedStory, b: DatedStory): number {
	const da = storyDate(a);
	const db = storyDate(b);
	if (da !== db) {
		if (da === null) return 1;
		if (db === null) return -1;
		return da < db ? 1 : -1;
	}
	return tieBreak(a, b);
}

/** Oldest timeline date first; undated stories last. For the journey through time. */
export function chronological(a: DatedStory, b: DatedStory): number {
	const da = storyDate(a);
	const db = storyDate(b);
	if (da !== db) {
		if (da === null) return 1;
		if (db === null) return -1;
		return da < db ? -1 : 1;
	}
	return tieBreak(a, b);
}

/* ------------------------------ counting ------------------------------ */

export const VISITED_LABEL = 'Stories reported';
export const NO_STORIES_LABEL = 'No stories yet';

export interface DistrictStory extends DatedStory {
	/** District keys (slugs on the public side). */
	districts: readonly string[];
}

/** Each published story counts once in each distinct district it covers. */
export function countByDistrict(stories: readonly DistrictStory[]): Map<string, number> {
	const out = new Map<string, number>();
	for (const s of stories) {
		if (s.state !== 'published') continue;
		for (const d of new Set(s.districts)) if (d) out.set(d, (out.get(d) ?? 0) + 1);
	}
	return out;
}

export interface DistrictStat {
	count: number;
	/** Latest timeline date (action date, else publication date) among its stories, or null. */
	lastPublished: string | null;
}

/** Stats for every district with at least one published story. Others are absent ("No stories yet"). */
export function districtStats(stories: readonly DistrictStory[]): Record<string, DistrictStat> {
	const out: Record<string, DistrictStat> = {};
	for (const s of stories) {
		if (s.state !== 'published') continue;
		const day = storyDate(s);
		for (const d of new Set(s.districts)) {
			if (!d) continue;
			const cur = (out[d] ??= { count: 0, lastPublished: null });
			cur.count++;
			if (day && (cur.lastPublished === null || day > cur.lastPublished)) cur.lastPublished = day;
		}
	}
	return out;
}

/** Slugs of districts with at least one published story, sorted. */
export function visitedDistricts(stories: readonly DistrictStory[]): string[] {
	return [...countByDistrict(stories).keys()].sort();
}

export interface Headline {
	districtsVisited: number;
	ofTotal: number;
	stories: number;
	/** Latest `updated` among published stories (ISO-ish), or null. */
	lastUpdated: string | null;
}

export function headline(stories: readonly DistrictStory[], ofTotal: number): Headline {
	const published = stories.filter((s) => s.state === 'published');
	let lastUpdated: string | null = null;
	for (const s of published) if (s.updated && (lastUpdated === null || s.updated > lastUpdated)) lastUpdated = s.updated;
	return { districtsVisited: countByDistrict(published).size, ofTotal, stories: published.length, lastUpdated };
}

/** "3 Jun 2026" for a YYYY-MM-DD day. */
export function formatDay(day: string): string {
	return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
}

/** "2 stories, latest 22 Nov 2026", "1 story, date unknown" or "No stories yet". */
export function statLine(stat: DistrictStat | undefined): string {
	if (!stat) return NO_STORIES_LABEL;
	const n = `${stat.count} ${stat.count === 1 ? 'story' : 'stories'}`;
	return stat.lastPublished ? `${n}, latest ${formatDay(stat.lastPublished)}` : `${n}, date unknown`;
}
