import { canonicalizeUrl } from '../ingest/url.ts';
import { isHedged, lintWording, type WordingIssue } from '../review/wording.ts';
import { publishProblem, sentences, type PublishFields } from '#lib/stories/rules.ts';

/**
 * Server-side story checks. pb/pb_hooks/stories.js mirrors them for direct
 * API writes; stories-parity.test.ts runs both.
 */

export { sentences };

/**
 * Wording issues in a story summary. Definitive-guilt words are always errors.
 * Court-outcome words (convicted, acquitted, sentenced...) are allowed only in a
 * sentence that attributes them ("an outlet reported", "alleged", "said").
 */
export function lintStorySummary(summary: string): WordingIssue[] {
	const out: WordingIssue[] = [];
	const seen = new Set<string>();
	for (const sentence of sentences(summary)) {
		for (const issue of lintWording(sentence, { allowCourtOutcomeWords: isHedged(sentence) })) {
			const key = `${issue.severity}:${issue.word}`;
			if (seen.has(key)) continue;
			seen.add(key);
			out.push(issue);
		}
	}
	return out;
}

export const summaryErrors = (summary: string) => lintStorySummary(summary).filter((i) => i.severity === 'error');

/** Publish rule plus wording: the first problem as a message, or null. */
export function storyPublishProblem(s: PublishFields): string | null {
	const missing = publishProblem(s);
	if (missing) return missing;
	const wording = summaryErrors(s.summary ?? '')[0];
	return wording ? `Summary wording: ${wording.message}` : null;
}

/** True if `url` matches one of `existing` after canonicalising both. */
export function isDuplicateUrl(url: string, existing: readonly string[]): boolean {
	const c = canonicalizeUrl(url);
	if (!c) return false;
	return existing.some((e) => canonicalizeUrl(e) === c);
}
