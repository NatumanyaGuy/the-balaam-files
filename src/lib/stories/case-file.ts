import { dayOf, type DistrictStat } from './rules.ts';
import type { PublicStory } from './sample.ts';
import type { StoryTag } from './tags.ts';

/** A story as shown on a case file (small: it also travels in phone history state). */
export interface CaseFileStory {
	id: string;
	url: string;
	title: string;
	outlet: string;
	/** YYYY-MM-DD or ''. */
	published_at: string;
	/** YYYY-MM-DD or '': when the visit or action happened. */
	action_date: string;
	/** The outlet's feature image URL, or ''. */
	image_url: string;
	summary: string;
	tags: StoryTag[];
	/** The story reports something specific in each of several districts. */
	is_roundup: boolean;
	/** Names of districts the story only mentions ("Also named"). Never counted. */
	mentioned: string[];
}

export interface CaseFileData {
	district: { slug: string; name: string; region: string };
	stories: CaseFileStory[];
	stat: DistrictStat | null;
}

/** Only what a story preview and its details show (small: it also travels in history state). */
export function toCaseFileStory(s: PublicStory): CaseFileStory {
	return {
		id: s.id,
		url: s.url,
		title: s.title,
		outlet: s.outlet,
		published_at: dayOf(s.published_at) ?? '',
		action_date: dayOf(s.action_date) ?? '',
		image_url: s.image_url,
		summary: s.summary,
		tags: s.tags,
		is_roundup: s.is_roundup,
		mentioned: s.mentioned
	};
}
