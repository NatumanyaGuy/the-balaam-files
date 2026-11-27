import { storiesReady } from '#lib/server/stories.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	return {
		admin: locals.admin ? { email: locals.admin.email } : null,
		// Before the stories migration is applied, admin pages show a banner instead of a 500.
		storiesReady: locals.pb ? await storiesReady(locals.pb) : true
	};
};
