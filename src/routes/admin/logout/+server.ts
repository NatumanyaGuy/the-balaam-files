import { redirect } from '@sveltejs/kit';
import { ADMIN_COOKIE, LOGIN_PATH } from '#lib/server/admin-auth.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies }) => {
	cookies.delete(ADMIN_COOKIE, { path: '/admin' });
	redirect(303, LOGIN_PATH);
};
