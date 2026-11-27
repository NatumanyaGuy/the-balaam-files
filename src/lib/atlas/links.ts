/** Region order used everywhere districts are listed. */
export const REGIONS = ['Central', 'Eastern', 'Northern', 'Western'] as const;

/**
 * Keep `?sample` on internal links while browsing sample fixtures, so the shared
 * map layout's data doesn't switch back to real data mid-visit.
 */
export function withSample(href: string, sample: boolean): string {
	if (!sample) return href;
	const hashAt = href.indexOf('#');
	const base = hashAt === -1 ? href : href.slice(0, hashAt);
	const hash = hashAt === -1 ? '' : href.slice(hashAt);
	const [path, query = ''] = base.split('?');
	const params = query.split('&').filter(Boolean);
	if (params.some((p) => p === 'sample' || p.startsWith('sample='))) return href;
	return `${path}?${[...params, 'sample'].join('&')}${hash}`;
}

type HasRegion = { name: string; region: string };

/** Districts grouped by region in REGIONS order, names sorted; unknown regions last. */
export function groupByRegion<T extends HasRegion>(districts: T[]) {
	const known: readonly string[] = REGIONS;
	const regions = [...new Set(districts.map((d) => d.region))].sort((a, b) => {
		const ia = known.indexOf(a);
		const ib = known.indexOf(b);
		return (ia === -1 ? known.length : ia) - (ib === -1 ? known.length : ib) || a.localeCompare(b);
	});
	return regions.map((region) => ({
		region,
		items: districts.filter((d) => d.region === region).sort((a, b) => a.name.localeCompare(b.name))
	}));
}
