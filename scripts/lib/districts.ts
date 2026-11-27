/**
 * geoBoundaries ADM3 uses some misspellings and one non-district feature.
 * Canonical names follow Wikipedia's 2020 district list. Variants that
 * outlets commonly print are matched in src/lib/server/matching/match.ts.
 */
export const EXCLUDED_SHAPES = new Set(['Lake Victoria']);

/** geoBoundaries shapeName -> canonical name */
export const NAME_FIXES: Record<string, string> = {
	Kalanga: 'Kalangala',
	Kitagwenga: 'Kitagwenda',
	Rubirzi: 'Rubirizi',
	Ssembabule: 'Sembabule',
	'Madi Okollo': 'Madi-Okollo'
};

/** Districts whose representative point falls in the lake, outside every region polygon. */
export const REGION_OVERRIDES: Record<string, 'Central' | 'Eastern' | 'Northern' | 'Western'> = {
	Kalangala: 'Central'
};

export function canonicalName(shapeName: string): string {
	return NAME_FIXES[shapeName] ?? shapeName;
}

export function slugify(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
