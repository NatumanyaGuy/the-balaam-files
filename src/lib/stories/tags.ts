import * as v from 'valibot';

/**
 * The fixed tag list for stories. Tags describe what a story REPORTS. They are
 * not accusations. Mirrored in pb/pb_hooks/stories.js and the `stories.tags`
 * select in pb-modifications.json (tests check both).
 */
export const TAGS = [
	'ghost_workers',
	'ghost_pupils',
	'ghost_projects',
	'ghost_schools',
	'bribery_jobs',
	'misused_funds',
	'interdiction',
	'arrest',
	'investigation',
	'court',
	'pushback'
] as const;

export const StoryTag = v.picklist(TAGS);
export type StoryTag = v.InferOutput<typeof StoryTag>;

/** Icon keys resolved to components in tag-chip.svelte. `ghost` is the GhostMark. */
export type TagIcon = 'ghost' | 'hand-coins' | 'banknote' | 'user-x' | 'lock' | 'search' | 'gavel' | 'megaphone';

export interface TagInfo {
	label: string;
	/** One line, used in the admin form, the LLM prompt and the About page. */
	meaning: string;
	icon: TagIcon;
}

export const TAG_INFO: Record<StoryTag, TagInfo> = {
	ghost_workers: {
		label: 'Ghost workers',
		meaning: 'Reports of people on a payroll who allegedly do not work there or do not exist (including teachers).',
		icon: 'ghost'
	},
	ghost_pupils: {
		label: 'Ghost pupils',
		meaning: 'Reports of pupils or students allegedly counted for funding but not present.',
		icon: 'ghost'
	},
	ghost_projects: {
		label: 'Ghost projects',
		meaning: 'Reports of projects allegedly paid for but not built or not delivered.',
		icon: 'ghost'
	},
	ghost_schools: {
		label: 'Ghost schools',
		meaning: 'Reports of schools allegedly funded but not operating or not existing.',
		icon: 'ghost'
	},
	bribery_jobs: {
		label: 'Jobs for bribes',
		meaning: 'Allegations that jobs or promotions were given in exchange for payment.',
		icon: 'hand-coins'
	},
	misused_funds: {
		label: 'Misused funds',
		meaning: 'Allegations that public money was diverted, misused or not accounted for.',
		icon: 'banknote'
	},
	interdiction: {
		label: 'Interdiction',
		meaning: 'An official was reported interdicted or suspended, or such an order was announced.',
		icon: 'user-x'
	},
	arrest: {
		label: 'Arrest',
		meaning: 'An arrest was reported, or an order to arrest was announced.',
		icon: 'lock'
	},
	investigation: {
		label: 'Investigation',
		meaning: 'An investigation or audit was reported or announced.',
		icon: 'search'
	},
	court: {
		label: 'Court',
		meaning: 'Court proceedings were reported: charges, a trial or a court outcome.',
		icon: 'gavel'
	},
	pushback: {
		label: 'Pushback',
		meaning: 'Someone named in the story, or an institution, rejected or disputed the claims.',
		icon: 'megaphone'
	}
};

export const isGhostTag = (t: StoryTag) => TAG_INFO[t].icon === 'ghost';
