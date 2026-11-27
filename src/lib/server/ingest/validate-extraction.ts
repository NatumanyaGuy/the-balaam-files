import { EXCERPT_MAX_WORDS, nameLikeRoles, wordCount } from '#lib/ontology/collections.ts';
import { lintWording } from '../review/wording.ts';
import type { ExtractionWire } from './extraction-schema.ts';

export interface ExtractionWarning {
	code:
		| 'excerpt_too_long'
		| 'excerpt_not_found'
		| 'bad_date'
		| 'bad_amount'
		| 'bad_count'
		| 'unknown_ref'
		| 'duplicate_ref'
		| 'duplicate_theme'
		| 'orphan_event'
		| 'accused_name_like'
		| 'wording'
		| 'not_relevant_but_records'
		| 'list_truncated';
	path: string;
	message: string;
}

export const MAX_VISITS = 6;
export const MAX_FINDINGS = 12;
export const MAX_EVENTS = 24;
/** Excerpts must be shorter than 15 words. */
export const MAX_EXCERPT_WORDS = EXCERPT_MAX_WORDS;

/** Lowercase, straighten quotes and dashes, collapse whitespace. For matching only. */
export function fold(s: string): string {
	return s
		.toLowerCase()
		.replace(/[\u2018\u2019\u201a\u2032]/g, "'")
		.replace(/[\u201c\u201d\u201e\u2033]/g, '"')
		.replace(/[\u2010-\u2015\u2212]/g, '-')
		.replace(/\u2026/g, '...')
		.replace(/\s+/g, ' ')
		.trim();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanDate(value: string | null, path: string, warnings: ExtractionWarning[]): string | null {
	if (value === null) return null;
	const d = new Date(`${value}T00:00:00Z`);
	if (!ISO_DATE.test(value) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
		warnings.push({ code: 'bad_date', path, message: `"${value}" is not a valid YYYY-MM-DD date; cleared.` });
		return null;
	}
	return value;
}

/** Themes are compared loosely: case, punctuation and extra spaces do not matter. */
export function themeKey(theme: string | null): string {
	return fold(theme ?? '')
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Semantic checks the JSON schema cannot express. Returns a cleaned copy plus
 * warnings. It never invents data: anything doubtful is cleared, merged or
 * dropped, and every change is reported so the reviewer can see it.
 *
 * Grouping rule: literal ghosts keep their own finding. `other_graft`
 * findings that share a visit and a theme are merged into the first one, and
 * their events move with them, so no event is lost.
 */
export function validateExtraction(
	input: ExtractionWire,
	articleText: string
): { data: ExtractionWire; warnings: ExtractionWarning[] } {
	const warnings: ExtractionWarning[] = [];
	const data: ExtractionWire = structuredClone(input);
	const text = fold(articleText);

	const cap = <T>(list: T[], max: number, name: string): T[] => {
		if (list.length > max) {
			warnings.push({ code: 'list_truncated', path: name, message: `Kept the first ${max} of ${list.length}.` });
			return list.slice(0, max);
		}
		return list;
	};
	data.visits = cap(data.visits, MAX_VISITS, 'visits');
	data.findings = cap(data.findings, MAX_FINDINGS, 'findings');
	data.events = cap(data.events, MAX_EVENTS, 'events');

	// Drop duplicate refs (keep the first) so references stay unambiguous.
	const dedupe = <T extends { ref: string }>(list: T[], name: string): T[] => {
		const seen = new Set<string>();
		return list.filter((item, i) => {
			if (seen.has(item.ref)) {
				warnings.push({ code: 'duplicate_ref', path: `${name}[${i}]`, message: `Duplicate ref "${item.ref}" removed.` });
				return false;
			}
			seen.add(item.ref);
			return true;
		});
	};
	data.visits = dedupe(data.visits, 'visits');
	data.findings = dedupe(data.findings, 'findings');
	data.events = dedupe(data.events, 'events');

	const visitRefs = new Set(data.visits.map((x) => x.ref));
	const single = (value: string | null, set: Set<string>, path: string): string | null => {
		if (value === null) return null;
		if (set.has(value)) return value;
		warnings.push({ code: 'unknown_ref', path, message: `Reference "${value}" does not exist; cleared.` });
		return null;
	};

	data.visits.forEach((x, i) => {
		x.date = cleanDate(x.date, `visits[${i}].date`, warnings);
	});
	if (data.article.published_at !== null) {
		data.article.published_at = cleanDate(data.article.published_at, 'article.published_at', warnings);
	}

	data.findings.forEach((f, i) => {
		const p = `findings[${i}]`;
		f.visit_ref = single(f.visit_ref, visitRefs, `${p}.visit_ref`);
		if (f.amount_ugx !== null && (!Number.isFinite(f.amount_ugx) || f.amount_ugx < 0)) {
			warnings.push({ code: 'bad_amount', path: `${p}.amount_ugx`, message: 'Amount is not a valid positive number; cleared.' });
			f.amount_ugx = null;
		} else if (f.amount_ugx !== null) {
			f.amount_ugx = Math.round(f.amount_ugx);
		}
		// Roles only. A personal name is removed and reported.
		const names = new Set(nameLikeRoles(f.accused_roles));
		if (names.size > 0) {
			warnings.push({
				code: 'accused_name_like',
				path: `${p}.accused_roles`,
				message: `${[...names].map((n) => `"${n}"`).join(', ')} looks like a personal name; removed. Accused parties are stored as roles only.`
			});
			f.accused_roles = f.accused_roles.filter((r) => !names.has(r));
		}
		f.accused_roles = [...new Set(f.accused_roles.map((r) => r.trim()).filter(Boolean))];
		// Literal ghosts carry no theme; other_graft keeps the one it was given.
		if (f.kind !== 'other_graft') f.theme = null;
	});

	// GROUPING RULE: merge other_graft findings that share a visit and a theme.
	const firstOfGroup = new Map<string, string>();
	const mergedInto = new Map<string, string>();
	for (const f of data.findings) {
		if (f.kind !== 'other_graft') continue;
		const place = f.visit_ref ?? `district:${fold(f.district_name ?? '')}`;
		const key = `${place}|${themeKey(f.theme)}`;
		const first = firstOfGroup.get(key);
		if (!first) {
			firstOfGroup.set(key, f.ref);
			continue;
		}
		mergedInto.set(f.ref, first);
	}
	if (mergedInto.size > 0) {
		const byRef = new Map(data.findings.map((f) => [f.ref, f]));
		for (const [dup, keep] of mergedInto) {
			const target = byRef.get(keep)!;
			const source = byRef.get(dup)!;
			target.accused_roles = [...new Set([...target.accused_roles, ...source.accused_roles])];
			if (target.amount_ugx === null) {
				target.amount_ugx = source.amount_ugx;
				target.amount_note = target.amount_note ?? source.amount_note;
			}
			warnings.push({
				code: 'duplicate_theme',
				path: `findings.${dup}`,
				message: `"${dup}" repeats the theme of "${keep}" in the same visit; merged into it. Its events were kept.`
			});
		}
		data.findings = data.findings.filter((f) => !mergedInto.has(f.ref));
		for (const e of data.events) {
			if (e.finding_ref && mergedInto.has(e.finding_ref)) e.finding_ref = mergedInto.get(e.finding_ref)!;
		}
	}

	const findingRefs = new Set(data.findings.map((f) => f.ref));

	const checkExcerpt = (excerpt: string | null, path: string): string | null => {
		if (excerpt === null) return null;
		const trimmed = excerpt.trim();
		if (!trimmed) return null;
		if (wordCount(trimmed) > MAX_EXCERPT_WORDS) {
			warnings.push({ code: 'excerpt_too_long', path, message: `Quote must be under 15 words; removed.` });
			return null;
		}
		// Allow the model to have dropped a trailing ellipsis or added surrounding quotes.
		const needle = fold(trimmed).replace(/^["']|["']$/g, '').replace(/\.\.\.$/, '').trim();
		if (!needle || !text.includes(needle)) {
			warnings.push({ code: 'excerpt_not_found', path, message: 'Quote is not word-for-word in the article; removed.' });
			return null;
		}
		return trimmed;
	};

	// Events: must belong to a finding or a visit. Orphans are dropped.
	data.events = data.events.filter((e, i) => {
		const p = `events[${i}]`;
		e.finding_ref = single(e.finding_ref, findingRefs, `${p}.finding_ref`);
		e.visit_ref = single(e.visit_ref, visitRefs, `${p}.visit_ref`);
		if (!e.finding_ref && !e.visit_ref) {
			warnings.push({ code: 'orphan_event', path: p, message: `Event "${e.ref}" belongs to no finding and no visit; removed.` });
			return false;
		}
		e.date = cleanDate(e.date, `${p}.date`, warnings);
		e.excerpt = checkExcerpt(e.excerpt, `${p}.excerpt`);
		if (e.count !== null && (!Number.isInteger(e.count) || e.count < 0)) {
			warnings.push({ code: 'bad_count', path: `${p}.count`, message: 'Count is not a whole number of at least 0; cleared.' });
			e.count = null;
			e.count_note = null;
		}
		return true;
	});

	// Our own summaries must not state guilt. Report, never rewrite.
	const lint = (value: string, path: string, outcome = false) => {
		for (const issue of lintWording(value, { allowCourtOutcomeWords: outcome }).filter((x) => x.severity === 'error')) {
			warnings.push({ code: 'wording', path, message: issue.message });
		}
	};
	lint(data.article.own_summary, 'article.own_summary');
	data.visits.forEach((x, i) => lint(x.summary, `visits[${i}].summary`));
	data.findings.forEach((f, i) => lint(f.summary, `findings[${i}].summary`));
	data.events.forEach((e, i) =>
		lint(e.detail, `events[${i}].detail`, ['convicted', 'acquitted', 'recovered', 'charged'].includes(e.kind))
	);

	if (!data.relevant) {
		const n = data.findings.length + data.events.length + data.visits.length;
		if (n > 0) {
			warnings.push({ code: 'not_relevant_but_records', path: 'relevant', message: 'Article was marked not relevant but records were returned.' });
		}
	}

	return { data, warnings };
}
