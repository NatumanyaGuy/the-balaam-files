import type PocketBase from 'pocketbase';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** Set only on /admin routes after the superuser token has been verified. */
			admin?: { id: string; email: string };
			/** PocketBase client authenticated as the admin. Only set with `admin`. */
			pb?: PocketBase;
		}
		// interface PageData {}
		interface PageState {
			/**
			 * Phones: the district shown in the drawer (shallow route over /map). Only that
			 * district's case file (its stories and silence), never the map data.
			 */
			district?: {
				district: { slug: string; name: string; region: string };
				stories: import('#lib/stories/case-file.ts').CaseFileStory[];
				stat: import('#lib/stories/rules.ts').DistrictStat | null;
				sample: boolean;
			};
			/** Phones: the district list sheet is open (shallow entry, so Back closes it). */
			sheet?: true;
			/**
			 * The story open in the dialog (desktop) or the stacked drawer (phone). Its own shallow
			 * entry on top of the district's, so Back closes the story first.
			 */
			story?: import('#lib/stories/case-file.ts').CaseFileStory;
		}
		// interface Platform {}
	}
}

export {};
