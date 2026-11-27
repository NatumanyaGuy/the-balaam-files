/**
 * Wording rules for text we publish in our own voice (summaries). The archive
 * reports what outlets reported. It never calls anyone a criminal, and it
 * never states a verdict.
 */

export interface WordingIssue {
	severity: 'error' | 'warning';
	word: string;
	message: string;
}

/** Words that state guilt or character. Always an error in a summary. */
export const VERDICT = [
	'thief', 'thieves', 'thieving', 'crook', 'crooks', 'crooked', 'fraudster', 'fraudsters', 'embezzler', 'embezzlers',
	'looter', 'looters', 'looted', 'looting', 'swindler', 'swindlers', 'scoundrel', 'criminal', 'criminals', 'culprit',
	'culprits', 'guilty', 'corrupt', 'racketeer', 'racketeers', 'plunder', 'plundered', 'plunderer', 'conman', 'crime',
	'proved', 'proven'
];

/** Allowed only where the record itself is a reported court outcome. */
export const VERDICT_FOR_OUTCOMES = ['convicted', 'conviction', 'acquitted', 'acquittal', 'sentenced', 'jailed', 'imprisoned'];

/** Softer terms: allowed, but worth a second look. */
const WARN = ['stole', 'stolen', 'steal', 'theft', 'fraud', 'fraudulent', 'embezzled', 'embezzlement', 'scam', 'scandal'];

const HEDGES = /\b(alleg\w*|reported\w*|said|says|according to|claimed?|claims|accus\w*|purported\w*|apparent\w*|reportedly|told)\b/i;

const wordRe = (w: string) => new RegExp(`\\b${w.replace(/\s+/g, '\\s+')}\\b`, 'i');

export function lintWording(
	text: string,
	opts: { allowCourtOutcomeWords?: boolean } = {}
): WordingIssue[] {
	const issues: WordingIssue[] = [];
	for (const w of VERDICT) {
		if (wordRe(w).test(text)) {
			issues.push({
				severity: 'error',
				word: w,
				message: `"${w}" states a verdict or character. Describe what was reported instead.`
			});
		}
	}
	if (!opts.allowCourtOutcomeWords) {
		for (const w of VERDICT_FOR_OUTCOMES) {
			if (wordRe(w).test(text)) {
				issues.push({
					severity: 'error',
					word: w,
					message: `"${w}" is a court outcome. Only use it for a reported outcome record, worded as reported.`
				});
			}
		}
	}
	for (const w of WARN) {
		if (wordRe(w).test(text)) {
			issues.push({
				severity: 'warning',
				word: w,
				message: `"${w}" is strong wording. Make sure it is clearly attributed ("alleged", "reported", "said").`
			});
		}
	}
	return issues;
}

/** True if the sentence attributes its claim ("alleged", "reported", "said"...). */
export function isHedged(text: string): boolean {
	return HEDGES.test(text);
}
