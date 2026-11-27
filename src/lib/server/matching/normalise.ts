/**
 * Place-name normalisation for matching the districts an article names. The
 * output is only used for comparison. It is never shown to readers.
 */

export function foldAccents(s: string): string {
	return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

function baseTokens(s: string): string[] {
	return foldAccents(s)
		.toLowerCase()
		.replace(/[\u2018\u2019']/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.split(' ')
		.filter(Boolean);
}

const PLACE_SUFFIXES = [
	['capital', 'city'],
	['capital', 'city', 'authority'],
	['municipal', 'council'],
	['municipality'],
	['town', 'council'],
	['district'],
	['city'],
	['town'],
	['dlg']
];

/** District, city or town names as they appear in articles. Strips "District", "City", "Municipality"... */
export function normalisePlace(name: string): string {
	let tokens = baseTokens(name).filter((t) => t !== 'the' && t !== 'of');
	if (tokens[0] === 'district' && tokens.length > 1) tokens = tokens.slice(1);
	for (const suffix of PLACE_SUFFIXES) {
		if (tokens.length > suffix.length && suffix.every((w, i) => tokens[tokens.length - suffix.length + i] === w)) {
			tokens = tokens.slice(0, tokens.length - suffix.length);
			break;
		}
	}
	return tokens.join(' ');
}

/** Jaro-Winkler similarity in [0, 1]. */
export function jaroWinkler(a: string, b: string): number {
	if (a === b) return a.length === 0 ? 0 : 1;
	if (!a.length || !b.length) return 0;

	const matchWindow = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
	const aMatched = new Array<boolean>(a.length).fill(false);
	const bMatched = new Array<boolean>(b.length).fill(false);

	let matches = 0;
	for (let i = 0; i < a.length; i++) {
		const start = Math.max(0, i - matchWindow);
		const end = Math.min(b.length - 1, i + matchWindow);
		for (let j = start; j <= end; j++) {
			if (bMatched[j] || a[i] !== b[j]) continue;
			aMatched[i] = bMatched[j] = true;
			matches++;
			break;
		}
	}
	if (matches === 0) return 0;

	let transpositions = 0;
	let k = 0;
	for (let i = 0; i < a.length; i++) {
		if (!aMatched[i]) continue;
		while (!bMatched[k]) k++;
		if (a[i] !== b[k]) transpositions++;
		k++;
	}

	const jaro = (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;

	let prefix = 0;
	for (let i = 0; i < Math.min(4, a.length, b.length); i++) {
		if (a[i] === b[i]) prefix++;
		else break;
	}
	return jaro + prefix * 0.1 * (1 - jaro);
}
