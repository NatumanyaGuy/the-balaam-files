import { POCKETBASE_URL } from '$app/env/private';
import { checkPocketBase } from '#lib/server/health.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	return { health: await checkPocketBase(POCKETBASE_URL, fetch) };
};
