import type { PageServerLoad } from './$types';

const STATES = ['draft', 'published', 'retracted'] as const;
type Counts = Record<(typeof STATES)[number], number>;

export const load: PageServerLoad = async ({ locals, parent }) => {
	const pb = locals.pb!;
	const { storiesReady } = await parent();
	const stories: Counts = { draft: 0, published: 0, retracted: 0 };
	if (storiesReady) {
		for (const state of STATES) {
			const res = await pb
				.collection('stories')
				.getList(1, 1, { filter: pb.filter('state = {:state}', { state }), fields: 'id' });
			stories[state] = res.totalItems;
		}
	}
	const open = await pb
		.collection('corrections')
		.getList(1, 1, { filter: 'state = "open"', fields: 'id' });

	return { stories, openCorrections: open.totalItems };
};
