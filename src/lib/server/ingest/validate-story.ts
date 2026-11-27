import { SUMMARY_MAX_CHARS } from '#lib/ontology/collections.ts';
import { trimSummary } from '#lib/stories/legacy.ts';
import { lintStorySummary, sentences } from '../stories/publish.ts';
import type { StoryExtraction } from './story-extraction-schema.ts';
import { fold } from './validate-extraction.ts';

export interface StoryWarning {
	code:
		| 'bad_date'
		| 'action_after_publication'
		| 'summary_too_long'
		| 'summary_sentences'
		| 'wording'
		| 'wording_strong'
		| 'copied_text'
		| 'duplicate_tag'
		| 'outlet_from_page'
		| 'no_tags'
		| 'no_districts'
		| 'many_districts_not_roundup'
		| 'roundup_with_one_district'
		| 'title_district_mismatch';
	field: 'title' | 'outlet' | 'published_at' | 'action_date' | 'summary' | 'districts' | 'tags';
	message: string;
	/** Errors block publishing; warnings are for the reviewer. */
	severity: 'error' | 'warning';
}

/** A run of this many words copied from the article triggers a warning. */
export const COPY_RUN_WORDS = 8;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function validDay(value: string): boolean {
	if (!ISO_DAY.test(value)) return false;
	const d = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const tokens = (s: string) =>
	fold(s)
		.replace(/[^a-z0-9' ]+/g, ' ')
		.split(/\s+/)
		.filter(Boolean);

/** The first run of COPY_RUN_WORDS or more summary words that also appears in the article, or null. */
export function copiedRun(summary: string, articleText: string, n = COPY_RUN_WORDS): string | null {
	const a = tokens(articleText);
	const s = tokens(summary);
	if (a.length < n || s.length < n) return null;
	const grams = new Set<string>();
	for (let i = 0; i + n <= a.length; i++) grams.add(a.slice(i, i + n).join(' '));
	for (let i = 0; i + n <= s.length; i++) {
		const g = s.slice(i, i + n).join(' ');
		if (grams.has(g)) return g;
	}
	return null;
}

/** A warning when the action date is after the publication date (used on page load too). */
export function actionDateWarnings(actionDate: string | null | undefined, publishedAt: string | null | undefined): StoryWarning[] {
	const a = actionDate?.slice(0, 10);
	const p = publishedAt?.slice(0, 10);
	if (!a || !p || !validDay(a) || !validDay(p) || a <= p) return [];
	return [
		{
			code: 'action_after_publication',
			field: 'action_date',
			severity: 'warning',
			message: `The action date (${a}) is after the publication date (${p}). Check both.`
		}
	];
}

/** Warnings about the wording of a summary alone (used on page load too). */
export function summaryWarnings(summary: string): StoryWarning[] {
	const out: StoryWarning[] = [];
	if (summary.length > SUMMARY_MAX_CHARS) {
		out.push({ code: 'summary_too_long', field: 'summary', severity: 'error', message: `The summary is ${summary.length} characters; the limit is ${SUMMARY_MAX_CHARS}.` });
	}
	const n = sentences(summary).length;
	if (summary.trim() && (n < 2 || n > 3)) {
		out.push({ code: 'summary_sentences', field: 'summary', severity: 'warning', message: `The summary has ${n} sentence${n === 1 ? '' : 's'}; aim for 2 or 3.` });
	}
	for (const issue of lintStorySummary(summary)) {
		out.push({
			code: issue.severity === 'error' ? 'wording' : 'wording_strong',
			field: 'summary',
			severity: issue.severity,
			message: issue.message
		});
	}
	return out;
}

const placeKey = (s: string) => fold(s).replace(/\b(district|city|municipality)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** True when the headline contains the place name as whole words. */
function inTitle(title: string, name: string): boolean {
	const k = placeKey(name);
	return k !== '' && ` ${placeKey(title)} `.includes(` ${k} `);
}

/**
 * Applies the one-main-district rule to the model's names (in place) and reports what it did:
 * - a story that is not a roundup keeps its first district; the rest move to mentioned_districts
 * - a "roundup" with fewer than two districts is not a roundup
 * - a name is either counted or mentioned, never both
 * The headline never adds a district. It only raises a warning when it names a district other than the main one.
 */
function settleDistricts(data: StoryExtraction): StoryWarning[] {
	const out: StoryWarning[] = [];
	const clean = (xs: string[]) => {
		const seen = new Set<string>();
		return xs
			.map((x) => x.trim())
			.filter((x) => {
				const k = placeKey(x);
				if (!k || seen.has(k)) return false;
				seen.add(k);
				return true;
			});
	};
	let counted = clean(data.districts);
	let mentioned = clean(data.mentioned_districts);

	if (data.is_roundup && counted.length < 2) {
		data.is_roundup = false;
		out.push({
			code: 'roundup_with_one_district',
			field: 'districts',
			severity: 'warning',
			message: 'The AI marked this as covering several districts but gave fewer than two, so it is treated as a one-district story.'
		});
	}
	if (!data.is_roundup && counted.length > 1) {
		const [main, ...rest] = counted;
		out.push({
			code: 'many_districts_not_roundup',
			field: 'districts',
			severity: 'warning',
			message: `Several districts were proposed but this is not a roundup. "${main}" is the main district; ${rest.join(', ')} moved to "Also named". Check which one the story is about.`
		});
		counted = [main];
		mentioned = [...mentioned, ...rest];
	}
	const countedKeys = new Set(counted.map(placeKey));
	mentioned = clean(mentioned).filter((m) => !countedKeys.has(placeKey(m)));

	if (!data.is_roundup && counted.length === 1) {
		const named = [...counted, ...mentioned].filter((n) => inTitle(data.title, n));
		if (named.length > 0 && !named.some((n) => placeKey(n) === placeKey(counted[0]))) {
			out.push({
				code: 'title_district_mismatch',
				field: 'districts',
				severity: 'warning',
				message: `The headline names ${named.join(', ')} but the main district is ${counted[0]}. Check the article before approving.`
			});
		}
	}
	data.districts = counted;
	data.mentioned_districts = mentioned;
	return out;
}

/**
 * Checks the JSON schema cannot express. It reports problems for the reviewer
 * and never invents data. The only changes: an invalid date is cleared, tags
 * are de-duplicated, an empty outlet falls back to the page's, and an
 * over-long summary is trimmed to the field limit (with a warning).
 */
export function validateStory(
	input: StoryExtraction,
	articleText: string,
	page: { outlet: string }
): { data: StoryExtraction; warnings: StoryWarning[] } {
	const warnings: StoryWarning[] = [];
	const data: StoryExtraction = structuredClone(input);

	data.title = data.title.trim();
	data.summary = data.summary.trim();

	if (data.published_at !== null && !validDay(data.published_at)) {
		warnings.push({ code: 'bad_date', field: 'published_at', severity: 'warning', message: `"${data.published_at}" is not a valid YYYY-MM-DD date; cleared.` });
		data.published_at = null;
	}

	if (data.action_date !== null && !validDay(data.action_date)) {
		warnings.push({ code: 'bad_date', field: 'action_date', severity: 'warning', message: `Action date "${data.action_date}" is not a valid YYYY-MM-DD date; cleared.` });
		data.action_date = null;
	}
	warnings.push(...actionDateWarnings(data.action_date, data.published_at));

	if (!data.outlet?.trim()) {
		data.outlet = page.outlet || null;
		if (page.outlet) warnings.push({ code: 'outlet_from_page', field: 'outlet', severity: 'warning', message: `No outlet given; used "${page.outlet}" from the page.` });
	} else {
		data.outlet = data.outlet.trim();
	}

	const tags = [...new Set(data.tags)];
	if (tags.length !== data.tags.length) {
		warnings.push({ code: 'duplicate_tag', field: 'tags', severity: 'warning', message: 'Repeated tags were removed.' });
		data.tags = tags;
	}
	if (data.tags.length === 0) warnings.push({ code: 'no_tags', field: 'tags', severity: 'warning', message: 'No tag was proposed. Pick at least one before publishing.' });

	warnings.push(...settleDistricts(data));
	if (data.districts.length === 0) warnings.push({ code: 'no_districts', field: 'districts', severity: 'warning', message: 'No district was named. Pick at least one before publishing.' });

	const copied = copiedRun(data.summary, articleText);
	if (copied) {
		warnings.push({ code: 'copied_text', field: 'summary', severity: 'warning', message: `The summary may copy the article ("${copied}…"). Rewrite it in your own words.` });
	}

	warnings.push(...summaryWarnings(data.summary));
	if (data.summary.length > SUMMARY_MAX_CHARS) data.summary = trimSummary(data.summary);

	return { data, warnings };
}
