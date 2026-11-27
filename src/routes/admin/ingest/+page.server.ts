import { fail, redirect } from '@sveltejs/kit';
import { textCache } from '#lib/server/ingest/text-cache.ts';
import { submitStoryPaste, submitStoryUrl } from '#lib/server/ingest/story-service.ts';
import { STORIES_NOT_READY, storiesReady } from '#lib/server/stories.ts';
import { needsDistrictReview, publishProblems } from '#lib/stories/rules.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Ingest (simplify-to-stories): paste a link (or the text, for paywalled pages).
 * Each one becomes a DRAFT story and opens its review page. The older ingest_jobs
 * flow is legacy; its rows are left alone.
 */
export const load: PageServerLoad = async ({ locals, parent }) => {
	const pb = locals.pb!;
	if (!(await parent()).storiesReady) return { drafts: [], recent: [], districtReview: [] };
	const fields = 'id,url,title,outlet,state,summary,districts,is_roundup,tags,created,updated';
	const [drafts, recent, published] = await Promise.all([
		pb.collection('stories').getList(1, 100, { filter: 'state = "draft"', sort: '-created', fields }),
		pb.collection('stories').getList(1, 20, { filter: 'state != "draft"', sort: '-updated', fields }),
		pb.collection('stories').getFullList({ filter: 'state = "published"', sort: '-updated', fields: 'id,title,outlet,districts,is_roundup' })
	]);
	// Published stories that list several districts without being a roundup: they predate the
	// main-district rule. They stay on the map until someone picks a main district (or ticks roundup).
	const districtReview = published
		.filter((s) => needsDistrictReview({ districts: s.districts as string[], is_roundup: s.is_roundup === true }))
		.map((s) => ({ id: s.id, title: s.title as string, outlet: (s.outlet as string) ?? '', districtCount: new Set(s.districts as string[]).size }));
	const row = (s: (typeof drafts.items)[number]) => ({
		id: s.id,
		url: s.url as string,
		title: s.title as string,
		outlet: (s.outlet as string) ?? '',
		state: s.state as string,
		created: s.created as string,
		updated: s.updated as string,
		missing: publishProblems({ url: s.url, summary: s.summary, districts: s.districts, is_roundup: s.is_roundup === true, tags: s.tags }).length,
		hasText: textCache.has(s.id)
	});
	return { drafts: drafts.items.map(row), recent: recent.items.map(row), districtReview };
};

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export const actions: Actions = {
	submitUrl: async ({ request, locals }) => {
		const form = await request.formData();
		const url = str(form, 'url');
		if (!(await storiesReady(locals.pb!))) {
			return fail(503, { action: 'submitUrl' as const, url, message: STORIES_NOT_READY, existingId: null, needsPaste: false });
		}
		const result = await submitStoryUrl(locals.pb!, url);
		if (result.ok) redirect(303, `/admin/stories/${result.storyId}`);
		return fail(400, {
			action: 'submitUrl' as const,
			url: result.url ?? url,
			message: result.message,
			existingId: result.existing?.id ?? null,
			needsPaste: !!result.needsPaste
		});
	},

	submitPaste: async ({ request, locals }) => {
		const form = await request.formData();
		const input = {
			url: str(form, 'url'),
			text: String(form.get('text') ?? ''),
			title: str(form, 'title'),
			outlet: str(form, 'outlet'),
			publishedAt: str(form, 'publishedAt')
		};
		if (!(await storiesReady(locals.pb!))) {
			return fail(503, { action: 'submitPaste' as const, url: input.url, message: STORIES_NOT_READY, existingId: null, needsPaste: true });
		}
		const result = await submitStoryPaste(locals.pb!, input);
		if (result.ok) redirect(303, `/admin/stories/${result.storyId}`);
		return fail(400, {
			action: 'submitPaste' as const,
			url: input.url,
			message: result.message,
			existingId: result.existing?.id ?? null,
			needsPaste: true
		});
	}
};
