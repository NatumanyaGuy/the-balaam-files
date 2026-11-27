import * as v from 'valibot';
import { SUMMARY_MAX_CHARS } from '#lib/ontology/collections.ts';
import { SourceType } from '#lib/ontology/enums.ts';
import { StoryTag } from '#lib/stories/tags.ts';
import { pbDay } from '../ingest/story-service.ts';

/** The review form (admin). Validated on the server for every submit. */
export const StoryForm = v.object({
	title: v.pipe(v.string(), v.trim(), v.minLength(1, 'A title is needed.'), v.maxLength(400)),
	outlet: v.pipe(v.string(), v.trim(), v.maxLength(120)),
	published_at: v.union([v.literal(''), v.pipe(v.string(), v.isoDate('The date must be YYYY-MM-DD.'))]),
	summary: v.pipe(v.string(), v.trim(), v.maxLength(SUMMARY_MAX_CHARS, `The summary must be at most ${SUMMARY_MAX_CHARS} characters.`)),
	/** Districts the story counts in: one, or several when is_roundup. */
	districts: v.array(v.pipe(v.string(), v.minLength(1))),
	is_roundup: v.boolean(),
	/** Named in the article, not counted. */
	mentioned_districts: v.array(v.pipe(v.string(), v.minLength(1))),
	tags: v.array(StoryTag),
	source_type: SourceType,
	original_url: v.union([v.literal(''), v.pipe(v.string(), v.trim(), v.url('The original link must be a full URL.'))]),
	/** The outlet's image URL. A link only; never downloaded. */
	image_url: v.union([
		v.literal(''),
		v.pipe(
			v.string(),
			v.url('The image link must be a full URL.'),
			v.maxLength(2000, 'The image link is too long.'),
			v.check((s) => /^https?:\/\//i.test(s), 'The image link must start with http:// or https://.')
		)
	]),
	action_date: v.union([v.literal(''), v.pipe(v.string(), v.isoDate('The action date must be YYYY-MM-DD.'))])
});
export type StoryForm = v.InferOutput<typeof StoryForm>;

export function readStoryForm(form: FormData): v.SafeParseResult<typeof StoryForm> {
	const str = (k: string) => String(form.get(k) ?? '');
	const counted = [...new Set(form.getAll('districts').map(String).filter(Boolean))];
	return v.safeParse(StoryForm, {
		title: str('title'),
		outlet: str('outlet'),
		published_at: str('published_at').trim(),
		summary: str('summary').replace(/\r\n?/g, '\n'),
		districts: counted,
		is_roundup: form.get('is_roundup') === 'on',
		// A district is counted or mentioned, never both.
		mentioned_districts: [...new Set(form.getAll('mentioned_districts').map(String).filter(Boolean))].filter((id) => !counted.includes(id)),
		tags: [...new Set(form.getAll('tags').map(String).filter(Boolean))],
		source_type: str('source_type'),
		original_url: str('original_url').trim(),
		image_url: str('image_url').trim(),
		action_date: str('action_date').trim()
	});
}

/** Fields for PocketBase. */
export function toRecord(f: StoryForm) {
	return {
		title: f.title,
		outlet: f.outlet,
		published_at: pbDay(f.published_at),
		summary: f.summary,
		districts: f.districts,
		is_roundup: f.is_roundup,
		mentioned_districts: f.mentioned_districts,
		tags: f.tags,
		source_type: f.source_type,
		original_url: f.original_url,
		image_url: f.image_url,
		action_date: pbDay(f.action_date)
	};
}
