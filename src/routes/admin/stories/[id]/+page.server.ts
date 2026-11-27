import { error, fail, redirect } from '@sveltejs/kit';
import { ClientResponseError } from 'pocketbase';
import { GROQ_API_KEY, GROQ_MODEL } from '$app/env/private';
import { refetchStory, runStoryExtraction, submitStoryPaste } from '#lib/server/ingest/story-service.ts';
import { textCache } from '#lib/server/ingest/text-cache.ts';
import { actionDateWarnings, summaryWarnings } from '#lib/server/ingest/validate-story.ts';
import { createRateLimiter } from '#lib/server/rate-limit.ts';
import { STORIES_NOT_READY, storiesReady } from '#lib/server/stories.ts';
import { readStoryForm, toRecord } from '#lib/server/stories/form.ts';
import { storyPublishProblem } from '#lib/server/stories/publish.ts';
import type { Actions, PageServerLoad } from './$types';

// Groq's free tier is small. Keep a lid on how fast the admin can fire requests.
const extractLimiter = createRateLimiter(8, 60_000);

const day = (d: unknown) => (typeof d === 'string' && d ? d.slice(0, 10) : '');

export const load: PageServerLoad = async ({ locals, params }) => {
	const pb = locals.pb!;
	if (!(await storiesReady(pb))) error(503, STORIES_NOT_READY);
	const story = await pb.collection('stories').getOne(params.id).catch(() => null);
	if (!story) error(404, 'No such story');
	const districts = await pb.collection('districts').getFullList({ fields: 'id,name,region', sort: 'name' });
	const summary = (story.summary as string) ?? '';
	return {
		story: {
			id: story.id,
			url: story.url as string,
			original_url: (story.original_url as string) ?? '',
			title: story.title as string,
			outlet: (story.outlet as string) ?? '',
			published_at: day(story.published_at),
			action_date: day(story.action_date),
			image_url: (story.image_url as string) ?? '',
			summary,
			districts: (story.districts as string[]) ?? [],
			// Absent until migration 170 is applied.
			is_roundup: story.is_roundup === true,
			mentioned_districts: (story.mentioned_districts as string[]) ?? [],
			tags: (story.tags as string[]) ?? [],
			source_type: story.source_type as string,
			state: story.state as 'draft' | 'published' | 'retracted',
			legacy_id: (story.legacy_id as string) ?? '',
			updated: story.updated as string
		},
		hasText: textCache.has(story.id),
		/** Recomputed on every load. Extraction warnings are only returned by the extract action. */
		liveWarnings: [...summaryWarnings(summary), ...actionDateWarnings(story.action_date as string, story.published_at as string)],
		districts: districts.map((d) => ({ id: d.id, name: d.name as string, region: d.region as string }))
	};
};

async function current(locals: App.Locals, id: string) {
	const story = await locals.pb!.collection('stories').getOne(id, { fields: 'id,url,state' }).catch(() => null);
	if (!story) error(404, 'No such story');
	return story;
}

/** Save the form. `publish` runs the full publish rule (fields + wording) first. */
async function saveForm(request: Request, locals: App.Locals, id: string, publish: boolean) {
	const story = await current(locals, id);
	const form = await request.formData();
	const parsed = readStoryForm(form);
	const action = publish ? 'approve' : 'save';
	if (!parsed.success) {
		return fail(400, { action, message: parsed.issues.map((i) => i.message).join(' ') });
	}
	const state = publish ? 'published' : story.state;
	// A published story stays under the publish rule when edited.
	if (state === 'published') {
		const problem = storyPublishProblem({ ...parsed.output, url: story.url as string });
		if (problem) return fail(400, { action, message: `Not published: ${problem}` });
	}
	try {
		await locals.pb!.collection('stories').update(id, { ...toRecord(parsed.output), state });
	} catch (e) {
		// PocketBase hook errors (publish rule, wording, unique URL) carry their text in response.message.
		const message =
			e instanceof ClientResponseError ? (e.response?.message as string) || e.message : e instanceof Error ? e.message : 'Could not save.';
		return fail(400, { action, message: `Could not save: ${message}` });
	}
	return { action, success: true as const, message: publish ? 'Published.' : 'Saved.' };
}

export const actions: Actions = {
	extract: async ({ locals, params, getClientAddress }) => {
		await current(locals, params.id);
		if (!extractLimiter.take(getClientAddress())) {
			return fail(429, { action: 'extract' as const, message: 'Too many extractions in a minute. Wait a moment.' });
		}
		const r = await runStoryExtraction(locals.pb!, params.id, { apiKey: GROQ_API_KEY, model: GROQ_MODEL });
		if (!r.ok) return fail(400, { action: 'extract' as const, message: r.message });
		return {
			action: 'extract' as const,
			success: true as const,
			message: `Proposal from ${r.model} written into the draft. Review every field before approving.`,
			warnings: r.warnings,
			matches: r.matches,
			truncated: r.truncated
		};
	},

	save: async ({ request, locals, params }) => saveForm(request, locals, params.id, false),
	approve: async ({ request, locals, params }) => saveForm(request, locals, params.id, true),

	/** Reject deletes a DRAFT and forgets its text. Published stories are retracted instead. */
	reject: async ({ locals, params }) => {
		const story = await current(locals, params.id);
		if (story.state !== 'draft') return fail(400, { action: 'reject' as const, message: 'Only drafts can be rejected. Retract a published story instead.' });
		await locals.pb!.collection('stories').delete(params.id);
		textCache.delete(params.id);
		redirect(303, '/admin/ingest');
	},

	retract: async ({ locals, params }) => {
		const story = await current(locals, params.id);
		if (story.state !== 'published') return fail(400, { action: 'retract' as const, message: 'Only published stories can be retracted.' });
		await locals.pb!.collection('stories').update(params.id, { state: 'retracted' });
		return { action: 'retract' as const, success: true as const, message: 'Retracted. It no longer appears on the public site.' };
	},

	/** Back to draft, for example to correct and publish again. */
	restore: async ({ locals, params }) => {
		const story = await current(locals, params.id);
		if (story.state === 'draft') return fail(400, { action: 'restore' as const, message: 'This is already a draft.' });
		await locals.pb!.collection('stories').update(params.id, { state: 'draft' });
		return { action: 'restore' as const, success: true as const, message: 'Moved back to draft.' };
	},

	refetch: async ({ locals, params }) => {
		const r = await refetchStory(locals.pb!, params.id);
		if (!r.ok) return fail(400, { action: 'refetch' as const, message: r.message, needsPaste: !!r.needsPaste });
		return { action: 'refetch' as const, success: true as const, message: 'Fetched again. You can extract now.' };
	},

	paste: async ({ request, locals, params }) => {
		const story = await current(locals, params.id);
		const form = await request.formData();
		const r = await submitStoryPaste(locals.pb!, { storyId: params.id, url: story.url as string, text: String(form.get('text') ?? '') });
		if (!r.ok) return fail(400, { action: 'paste' as const, message: r.message, needsPaste: true });
		return { action: 'paste' as const, success: true as const, message: 'Text held in memory. You can extract now.' };
	}
};
