import { isHedged, lintWording } from '#lib/server/review/wording.ts';

/**
 * Finds definitive-guilt wording in text readers will see (Svelte markup).
 *
 * What is scanned: visible text, and the attributes that readers or screen
 * readers get (alt, title, aria-label, placeholder). Scripts, styles and
 * `{expressions}` are skipped, so code never trips the check.
 *
 * Rules: the verdict words in wording.ts are errors. Court-outcome words
 * (convicted, acquitted...) are allowed only in a sentence that attributes
 * them ("reported", "alleged", "said"...). Campaign names are removed first.
 */

export interface CopyIssue {
	line: number;
	word: string;
	message: string;
	text: string;
}

/** Proper names that contain flagged words but are not our claims. */
export const ALLOWED_PHRASES = ['Expose the Corrupt'];

const ATTRS = ['alt', 'title', 'aria-label', 'placeholder'];

function blankOut(source: string, re: RegExp): string {
	// Keep newlines so line numbers stay right.
	return source.replace(re, (m) => m.replace(/[^\n]/g, ' '));
}

export function extractCopy(source: string): { line: number; text: string }[] {
	let s = blankOut(source, /<script\b[\s\S]*?<\/script>/gi);
	s = blankOut(s, /<style\b[\s\S]*?<\/style>/gi);
	s = blankOut(s, /<!--[\s\S]*?-->/g);

	const out: { line: number; text: string }[] = [];
	const lineOf = (index: number) => s.slice(0, index).split('\n').length;

	// Attributes with literal text values.
	for (const attr of ATTRS) {
		const re = new RegExp(`\\b${attr}\\s*=\\s*"([^"{}]*)"`, 'gi');
		for (const m of s.matchAll(re)) out.push({ line: lineOf(m.index!), text: m[1] });
	}

	// Text between tags: drop tags and {expressions}.
	const stripped = s
		.replace(/\{[^{}]*\}/g, (m) => m.replace(/[^\n]/g, ' '))
		.replace(/<[^>]*>/g, (m) => m.replace(/[^\n]/g, ' '));
	let line = 1;
	for (const chunk of stripped.split('\n')) {
		const text = chunk.trim();
		if (text) out.push({ line, text });
		line++;
	}
	return out;
}

export function scanCopy(source: string): CopyIssue[] {
	const issues: CopyIssue[] = [];
	for (const { line, text } of extractCopy(source)) {
		let t = text;
		for (const phrase of ALLOWED_PHRASES) t = t.replace(new RegExp(phrase, 'gi'), ' ');
		// Court-outcome words are fine when the sentence attributes them.
		const attributed = isHedged(t);
		for (const issue of lintWording(t, { allowCourtOutcomeWords: attributed })) {
			if (issue.severity !== 'error') continue;
			issues.push({ line, word: issue.word, message: issue.message, text });
		}
	}
	return issues;
}
