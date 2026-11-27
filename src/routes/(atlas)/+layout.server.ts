import { dev } from '$app/env';
import { districtStats, headline, visitedDistricts } from '#lib/stories/rules.ts';
import { sampleStories } from '#lib/stories/sample.ts';
import { loadPublicStories } from '#lib/server/stories.ts';
import { createPb } from '#lib/server/pb.ts';
import type { LayoutServerLoad } from './$types';

/** The canonical district list: 135 districts plus Kampala. */
const DISTRICT_TOTAL = 136;

/**
 * Shared by /map and /district/<slug>. It only reads the `sample` search param, so it
 * doesn't run again when moving between districts; the map keeps its data and stays mounted.
 */
export const load: LayoutServerLoad = async ({ url }) => {
	const pb = createPb();
	const districts = await pb
		.collection('districts')
		.getFullList({ fields: 'id,slug,name,region', sort: 'name' });

	// Sample stories are only reachable in the dev server, via ?sample.
	const sample = dev && url.searchParams.has('sample');
	const now = new Date();
	const slugById = new Map(districts.map((d) => [d.id, d.slug as string]));
	const stories = sample ? sampleStories(now) : await loadPublicStories(pb, slugById);
	const stats = districtStats(stories);

	return {
		sample,
		/** Slugs of districts with at least one published story. */
		visited: visitedDistricts(stories),
		stats,
		headline: headline(stories, Math.max(DISTRICT_TOTAL, districts.length)),
		districts: districts.map((d) => ({
			slug: d.slug as string,
			name: d.name as string,
			region: d.region as string
		}))
	};
};
