import { error } from '@sveltejs/kit';
import { dev } from '$app/env';
import { toCaseFileStory } from '#lib/stories/case-file.ts';
import { byTimelineDate, districtStats } from '#lib/stories/rules.ts';
import { sampleStories } from '#lib/stories/sample.ts';
import { createPb } from '#lib/server/pb.ts';
import { loadPublicStories } from '#lib/server/stories.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const pb = createPb();
	const slug = params.slug;
	if (!/^[a-z0-9-]+$/.test(slug)) error(404, 'No such district');

	const district = await pb
		.collection('districts')
		.getFirstListItem(pb.filter('slug = {:slug}', { slug }))
		.catch(() => null);
	if (!district) error(404, 'No such district');

	const sample = dev && url.searchParams.has('sample');
	const stories = (
		sample
			? sampleStories(new Date()).filter((s) => s.districts.includes(slug))
			: await loadPublicStories(pb, new Map([[district.id, slug]]), { districtId: district.id })
	).sort(byTimelineDate);

	return {
		district: {
			slug: district.slug as string,
			name: district.name as string,
			region: district.region as string
		},
		// Only what the case file shows. On phones this goes into history state, so keep it small.
		stories: stories.map(toCaseFileStory),
		stat: districtStats(stories)[slug] ?? null
	};
};
