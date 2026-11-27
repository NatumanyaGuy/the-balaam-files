import type { StoryTag } from './tags.ts';

/**
 * SAMPLE DATA, development only (`/map?sample` on the dev server). These are not
 * real stories, outlets or allegations, and the links go nowhere. No person is
 * named. The atlas shows the SAMPLE DATA notice whenever they are in use.
 * Dates are relative to "now". Sample images are empty (cards show the placeholder).
 */
export const SAMPLE_STORIES = true as const;

export interface PublicStory {
	id: string;
	url: string;
	title: string;
	outlet: string;
	published_at: string;
	/** When the visit or action happened ('' if the story doesn't say). */
	action_date: string;
	/** The outlet's feature image URL, or ''. Hotlinked, never copied. */
	image_url: string;
	summary: string;
	/** District slugs. */
	districts: string[];
	tags: StoryTag[];
	/** True when the story reports something specific in each of its districts. */
	is_roundup: boolean;
	/** Names of districts the story only mentions. Never counted. */
	mentioned: string[];
	source_type: string;
	state: 'published';
	updated: string;
}

const daysAgo = (now: Date, n: number) => `${new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10)} 00:00:00.000Z`;

export function sampleStories(now = new Date()): PublicStory[] {
	let i = 0;
	const s = (days: number, districts: string[], tags: StoryTag[], title: string, summary: string): PublicStory => ({
		id: `sample-${++i}`,
		url: `https://example.org/sample/${i}`,
		title,
		outlet: 'Sample Outlet',
		published_at: daysAgo(now, days),
		// Most sample visits happened a few days before the story; one story gives no date.
		action_date: i === 3 ? '' : daysAgo(now, days + 2 + (i % 3)),
		image_url: '',
		summary,
		districts,
		tags,
		// The one two-district sample is a roundup; the "mentioned" sample shows "Also named".
		is_roundup: districts.length > 1,
		mentioned: i === 1 ? ['Amuru'] : [],
		source_type: 'independent_news',
		state: 'published',
		updated: daysAgo(now, Math.max(0, days - 1))
	});
	return [
		s(5, ['gulu'], ['ghost_workers', 'interdiction'], 'Sample: payroll review announced', 'A sample outlet reported that officials announced a payroll review. Residents alleged that some names on the list were not real.'),
		s(40, ['gulu', 'amuru'], ['investigation'], 'Sample: audit promised in two districts', 'A sample story said an audit was promised. No result had been reported when it was published.'),
		s(120, ['masaka'], ['ghost_pupils'], 'Sample: enrolment figures questioned', 'A sample outlet reported claims that enrolment figures were higher than the pupils present. The district said it would check.'),
		s(200, ['mbale'], ['bribery_jobs', 'pushback'], 'Sample: recruitment claims disputed', 'Applicants alleged that jobs were offered for payment, according to a sample story. An official rejected the claims.'),
		s(300, ['kasese'], ['misused_funds', 'arrest'], 'Sample: arrest ordered over road funds', 'A sample outlet reported that an arrest was ordered over road funds. Later coverage was not found.'),
		s(15, ['kasese'], ['court'], 'Sample: case mentioned in court', 'A sample story said a related case was mentioned in court. No outcome was reported.'),
		s(95, ['arua'], ['ghost_projects'], 'Sample: unfinished project reported', 'Residents claimed a funded project was never finished, a sample outlet reported.')
	];
}
