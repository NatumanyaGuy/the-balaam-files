/**
 * Checks that the story hooks and API rules are live on the remote PocketBase (POCKETBASE_URL).
 * Writes ONE test record (a draft story on example.org) and always deletes it.
 *
 *   bun scripts/check-remote-hooks.ts
 */
import { readEnv, signIn, trimUrl } from './lib/pb-admin.ts';

const env = readEnv();
const base = trimUrl(env.POCKETBASE_URL);
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`);
	if (!ok) failed++;
};

const admin = await signIn(base, env.PB_SUPERUSER_EMAIL, env.PB_SUPERUSER_PASSWORD);
check('superuser sign-in with the app login', true);

let id: string | null = null;
try {
	const created = await admin.send('POST', '/api/collections/stories/records', {
		url: 'https://Example.org/balaam-hook-check/?utm_source=x&b=2&a=1',
		title: 'Hook check',
		source_type: 'independent_news',
		state: 'draft'
	});
	const body = (await created.json()) as { id?: string; url?: string; message?: string };
	id = body.id ?? null;
	check('a draft story can be created', created.ok, body.message);
	check('the hook stores the canonical URL', body.url === 'https://example.org/balaam-hook-check?a=1&b=2', body.url);

	if (id) {
		const pub = await admin.send('PATCH', `/api/collections/stories/records/${id}`, { state: 'published' });
		const msg = ((await pub.json()) as { message?: string }).message ?? '';
		check('publishing without summary, district and tag is rejected', pub.status === 400, `HTTP ${pub.status} ${msg}`);
		check('with the publish rule message', /summary|district|tag|URL/i.test(msg), msg);
	}

	const anon = (await (await fetch(`${base}/api/collections/stories/records?perPage=200&fields=id,state`)).json()) as { items: { id: string; state: string }[] };
	check('anonymous sees only published stories', anon.items.length > 0 && anon.items.every((s) => s.state === 'published') && !anon.items.some((s) => s.id === id), `${anon.items.length} visible`);

	const signup = await fetch(`${base}/api/collections/users/records`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email: `hook-check-${Date.now()}@example.org`, password: 'hook-check-password-123', passwordConfirm: 'hook-check-password-123' })
	});
	check('anonymous sign-up is closed', !signup.ok, `HTTP ${signup.status}`);

	const districts = (await (await fetch(`${base}/api/collections/districts/records?perPage=1`)).json()) as { totalItems: number };
	check('the 136 districts are readable', districts.totalItems === 136, String(districts.totalItems));
} finally {
	if (id) {
		const del = await admin.send('DELETE', `/api/collections/stories/records/${id}`);
		check('the test story is deleted', del.status === 204, `HTTP ${del.status}`);
	}
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
