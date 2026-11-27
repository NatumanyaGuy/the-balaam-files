import { canonicalizeUrl } from '#lib/server/ingest/url.ts';
import { storyPublishProblem } from '#lib/server/stories/publish.ts';
import { dayOf } from './rules.ts';
import { TAGS, type StoryTag } from './tags.ts';

/**
 * Old eight-table schema -> stories, one story per article. Server and test
 * only (it imports server modules). pb/pb_hooks/stories.js holds the same
 * mapping for the migration; stories-parity.test.ts runs both.
 */

export const SUMMARY_MAX = 600;

export interface LegacyArticle {
	id: string;
	url: string;
	outlet?: string | null;
	title: string;
	published_at?: string | null;
	own_summary?: string | null;
	state: string;
}

/** The old records an article's evidence rows point at. `district` is a district id. */
export interface LegacyRelated {
	allegations?: { ghost_type: string; summary?: string | null; district?: string | null }[];
	actions?: { type: string; district?: string | null }[];
	/** `district` is the district of the outcome's action. */
	outcomes?: { type: string; district?: string | null }[];
	events?: { district?: string | null }[];
}

export interface LegacyStory {
	legacy_id: string;
	url: string;
	outlet: string;
	title: string;
	published_at: string;
	summary: string;
	districts: string[];
	tags: StoryTag[];
	source_type: 'independent_news';
	state: string;
}

const BRIBERY = /\b(brib\w*|jobs?|recruit\w*)\b/i;
const FUNDS = /\b(funds?|money|misus\w*|divert\w*|embezzl\w*)\b/i;

export function trimSummary(text: string | null | undefined): string {
	const s = (text ?? '').trim();
	if (s.length <= SUMMARY_MAX) return s;
	const cut = s.slice(0, SUMMARY_MAX);
	const i = cut.lastIndexOf('. ');
	if (i >= 200) return cut.slice(0, i + 1);
	return cut.slice(0, SUMMARY_MAX - 1).replace(/\s+$/, '') + '\u2026';
}

export function legacyTags(related: LegacyRelated): StoryTag[] {
	const got = new Set<StoryTag>();
	for (const a of related.allegations ?? []) {
		const g = a.ghost_type;
		if (g === 'employee' || g === 'teacher' || g === 'payroll') got.add('ghost_workers');
		else if (g === 'student') got.add('ghost_pupils');
		else if (g === 'project') got.add('ghost_projects');
		else if (g === 'other') {
			if (BRIBERY.test(a.summary ?? '')) got.add('bribery_jobs');
			if (FUNDS.test(a.summary ?? '')) got.add('misused_funds');
		}
	}
	for (const a of related.actions ?? []) {
		if (a.type === 'interdiction' || a.type === 'suspension') got.add('interdiction');
		else if (a.type === 'arrest_order') got.add('arrest');
		else if (a.type === 'investigation' || a.type === 'audit') got.add('investigation');
	}
	for (const o of related.outcomes ?? []) {
		if (o.type === 'charged' || o.type === 'convicted' || o.type === 'acquitted') got.add('court');
	}
	return TAGS.filter((t) => got.has(t));
}

export function legacyDistricts(related: LegacyRelated): string[] {
	const seen = new Set<string>();
	for (const group of [related.allegations, related.actions, related.outcomes, related.events]) {
		for (const r of group ?? []) if (r.district) seen.add(r.district);
	}
	// Plain code-unit order, as the JS mirror's Array.prototype.sort.
	return [...seen].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function migrateArticles(
	articles: readonly LegacyArticle[],
	relatedById: Readonly<Record<string, LegacyRelated>>
): LegacyStory[] {
	const taken = new Set<string>();
	return articles.map((a) => {
		const related = relatedById[a.id] ?? {};
		const raw = a.url ?? '';
		const canonical = canonicalizeUrl(raw) ?? raw;
		const url = taken.has(canonical) ? raw : canonical;
		taken.add(url);
		const story: LegacyStory = {
			legacy_id: a.id,
			url,
			outlet: a.outlet ?? '',
			title: a.title ?? '',
			published_at: a.published_at ?? '',
			summary: trimSummary(a.own_summary),
			districts: legacyDistricts(related),
			tags: legacyTags(related),
			source_type: 'independent_news',
			state: a.state || 'draft'
		};
		if (story.state === 'published' && storyPublishProblem(story) !== null) story.state = 'draft';
		return story;
	});
}

/** Dates linked to an old article, for migration 160. */
export interface LegacyDates {
	actions?: { announced_on?: string | null }[];
	/** The announced_on of the action each outcome belongs to. */
	outcomes?: { action_announced_on?: string | null }[];
	events?: { date?: string | null }[];
}

/** Earliest valid day among the linked dates (YYYY-MM-DD), or '' when there is none. */
export function legacyActionDate(related: LegacyDates): string {
	const days = [
		...(related.actions ?? []).map((a) => dayOf(a.announced_on)),
		...(related.outcomes ?? []).map((o) => dayOf(o.action_announced_on)),
		...(related.events ?? []).map((e) => dayOf(e.date))
	].filter((d): d is string => d !== null);
	return days.length ? days.reduce((a, b) => (b < a ? b : a)) : '';
}

/** The down migration: remove migrated rows only. Rows added later are kept. */
export function unmigrate<T extends { legacy_id?: string | null }>(stories: readonly T[]): T[] {
	return stories.filter((s) => !s.legacy_id);
}
