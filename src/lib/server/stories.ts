import { ClientResponseError } from 'pocketbase';
import type PocketBase from 'pocketbase';
import type { PublicStory } from '#lib/stories/sample.ts';
import type { StoryTag } from '#lib/stories/tags.ts';

/**
 * Published stories for the public site, read through PocketBase's public API
 * rules (only `state = "published"` is visible), with district ids mapped to slugs.
 */
export async function loadPublicStories(
	pb: PocketBase,
	slugById: ReadonlyMap<string, string>,
	opts: { districtId?: string } = {}
): Promise<PublicStory[]> {
	try {
		const rows = await pb.collection('stories').getFullList({
			fields:
				'id,url,title,outlet,published_at,action_date,image_url,summary,districts,is_roundup,mentioned_districts,expand.mentioned_districts.name,tags,source_type,state,updated',
			expand: 'mentioned_districts',
			sort: '-published_at,-updated',
			...(opts.districtId ? { // Multi-relation: `districts ?= x` matches nothing; the any-match operator needs `.id`.
					filter: pb.filter('districts.id ?= {:d}', { d: opts.districtId }) } : {})
		});
		return rows
			.filter((r) => r.state === 'published')
			.map((r) => ({
				id: r.id,
				url: r.url as string,
				title: r.title as string,
				outlet: (r.outlet as string) ?? '',
				published_at: (r.published_at as string) ?? '',
				// Absent before migration 160 is applied.
				action_date: (r.action_date as string) ?? '',
				image_url: (r.image_url as string) ?? '',
				summary: (r.summary as string) ?? '',
				districts: ((r.districts as string[]) ?? []).map((id) => slugById.get(id)).filter((s): s is string => !!s),
				tags: ((r.tags as StoryTag[]) ?? []),
				// Absent before migration 170 is applied: every story then reads as a one-district story.
				is_roundup: r.is_roundup === true,
				mentioned: ((r.expand?.mentioned_districts as { name?: string }[] | undefined) ?? []).map((d) => d.name ?? '').filter(Boolean).sort(),
				source_type: r.source_type as string,
				state: 'published' as const,
				updated: r.updated as string
			}));
	} catch (e) {
		// The stories migration has not been applied to this PocketBase yet. Show a quiet map.
		if (e instanceof ClientResponseError && e.status === 404) {
			console.warn('PocketBase has no stories collection yet. Apply migration 1763400150_stories.js.');
			return [];
		}
		throw e;
	}
}

export const STORIES_NOT_READY =
	'PocketBase has not applied the stories migration yet. Restart PocketBase (it applies 1763400150_stories.js, 1763400160_story_media_dates.js and 1763400170_story_main_district.js; your data is backed up).';

/** False when the `stories` collection does not exist yet (PocketBase answers 404). Other errors are rethrown. */
export async function storiesReady(pb: Pick<PocketBase, 'collection'>): Promise<boolean> {
	try {
		await pb.collection('stories').getList(1, 1, { fields: 'id' });
		return true;
	} catch (e) {
		if (e instanceof ClientResponseError && e.status === 404) return false;
		throw e;
	}
}


