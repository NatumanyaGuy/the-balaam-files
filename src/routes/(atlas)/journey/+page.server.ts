import { dev } from '$app/env';
import { toCaseFileStory } from '#lib/stories/case-file.ts';
import { buildJourney } from '#lib/stories/journey.ts';
import { sampleStories } from '#lib/stories/sample.ts';
import { createPb } from '#lib/server/pb.ts';
import { loadPublicStories } from '#lib/server/stories.ts';
import type { PageServerLoad } from './$types';

/**
 * Every stop of the journey. Reads only the `sample` search param, so stepping between stops
 * (?stop=) doesn't run it again; +page.ts picks the current stop.
 */
export const load: PageServerLoad = async ({ url }) => {
	const sample = dev && url.searchParams.has('sample');
	let stories;
	if (sample) {
		stories = sampleStories(new Date());
	} else {
		const pb = createPb();
		const districts = await pb.collection('districts').getFullList({ fields: 'id,slug' });
		stories = await loadPublicStories(pb, new Map(districts.map((d) => [d.id, d.slug as string])));
	}
	const { stops, undated } = buildJourney(stories);
	return {
		stops: stops.map((s) => ({ ...s, stories: s.stories.map(toCaseFileStory) })),
		undated
	};
};
