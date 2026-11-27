const TRACKING = /^(utm_|mc_|fbclid$|gclid$|igshid$|yclid$|msclkid$|mkt_tok$|_ga$|ref_src$|ref$|share$|cmpid$)/i;

/**
 * Normalise a URL for dedup: lowercase host, no fragment, no default port,
 * no tracking parameters, sorted query, no trailing slash (except the root).
 * Returns null if the input is not a valid http(s) URL.
 */
export function canonicalizeUrl(input: string): string | null {
	let u: URL;
	try {
		u = new URL(input.trim());
	} catch {
		return null;
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;

	u.hash = '';
	u.hostname = u.hostname.toLowerCase();
	if ((u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80')) {
		u.port = '';
	}

	const kept = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k));
	kept.sort(([a], [b]) => a.localeCompare(b));
	u.search = '';
	for (const [k, v] of kept) u.searchParams.append(k, v);

	if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
	return u.toString();
}
