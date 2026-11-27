import { dev } from '$app/env';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { ADMIN_COOKIE, LOGIN_PATH, cookieOptions, requiresAdmin } from '#lib/server/admin-auth.ts';
import { createPb } from '#lib/server/pb.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;

	if (requiresAdmin(pathname)) {
		const token = event.cookies.get(ADMIN_COOKIE);
		if (!token) redirect(303, LOGIN_PATH);

		// Verify against PocketBase on every admin request: the signature can only
		// be checked by the server that issued the token. authRefresh also extends it.
		const pb = createPb();
		pb.authStore.save(token, null);
		try {
			const { record, token: fresh } = await pb.collection('_superusers').authRefresh();
			event.cookies.set(ADMIN_COOKIE, fresh, cookieOptions(dev));
			event.locals.admin = { id: record.id, email: record.email as string };
			event.locals.pb = pb;
		} catch {
			event.cookies.delete(ADMIN_COOKIE, { path: '/admin' });
			redirect(303, LOGIN_PATH);
		}
	}

	const response = await resolve(event);
	if (pathname.startsWith('/admin')) {
		response.headers.set('cache-control', 'no-store');
		response.headers.set('x-robots-tag', 'noindex, nofollow');
	}
	return response;
};
