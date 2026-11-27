import { stopIndex, trailAt } from '#lib/stories/journey.ts';
import type { PageLoad } from './$types';

/** The current stop from ?stop=<id>. Unknown or missing ids give the first stop. */
export const load: PageLoad = ({ data, url }) => {
	const index = stopIndex(data.stops, url.searchParams.get('stop'));
	return { ...data, index, trail: data.stops.length > 0 ? trailAt(data.stops, index) : null };
};
