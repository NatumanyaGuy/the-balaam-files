import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import { ADMIN_COOKIE, cookieOptions } from '#lib/server/admin-auth.ts';
import { createPb } from '#lib/server/pb.ts';
import { createRateLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

// 8 attempts per 10 minutes per client address.
const limiter = createRateLimiter(8, 10 * 60 * 1000);

export const load: PageServerLoad = async ({ cookies }) => {
	// An already-valid session is verified by the hook on /admin; just send them there.
	if (cookies.get(ADMIN_COOKIE)) redirect(303, '/admin');
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		if (!limiter.take(getClientAddress())) {
			return fail(429, { email: '', message: 'Too many attempts. Try again in a few minutes.' });
		}

		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim();
		const password = String(form.get('password') ?? '');
		if (!email || !password) {
			return fail(400, { email, message: 'Enter your email and password.' });
		}

		const pb = createPb();
		try {
			await pb.collection('_superusers').authWithPassword(email, password);
		} catch {
			// One message for every failure, so the form never reveals which part was wrong.
			return fail(400, { email, message: 'Those details did not work.' });
		}

		cookies.set(ADMIN_COOKIE, pb.authStore.token, cookieOptions(dev));
		redirect(303, '/admin');
	}
};
