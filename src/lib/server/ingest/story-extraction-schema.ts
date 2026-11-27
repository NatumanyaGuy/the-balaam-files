import * as v from 'valibot';
import { SourceType } from '#lib/ontology/enums.ts';
import { StoryTag } from '#lib/stories/tags.ts';

/**
 * What the model returns for one news story: exactly these nine fields.
 * Plain types only (Groq strict structured output: every field required,
 * optional values nullable). Stricter checks happen in validateStory().
 */
export const StoryExtraction = v.object({
	title: v.string(),
	outlet: v.nullable(v.string()),
	/** YYYY-MM-DD or null. */
	published_at: v.nullable(v.string()),
	/** When the visit or announced action happened, as the article states it. YYYY-MM-DD or null. */
	action_date: v.nullable(v.string()),
	/** 2 to 3 sentences in the model's own words. Never copied from the article. */
	summary: v.string(),
	/**
	 * The districts the story counts in, as the article writes them, without the word "District".
	 * One (the main district) unless is_roundup.
	 */
	districts: v.array(v.string()),
	/** True only when the article reports something specific in each of several districts. */
	is_roundup: v.boolean(),
	/** Districts the article names but is not about (background, comparison, next stop). Not counted. */
	mentioned_districts: v.array(v.string()),
	tags: v.array(StoryTag),
	source_type: SourceType
});
export type StoryExtraction = v.InferOutput<typeof StoryExtraction>;
