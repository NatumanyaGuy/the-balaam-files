import { describe, expect, it } from 'vitest';
import { checkPocketBase } from './health';

describe('checkPocketBase', () => {
	it('reports ok on 200', async () => {
		const f = (async () => new Response('{}', { status: 200 })) as typeof fetch;
		expect(await checkPocketBase('http://x', f)).toEqual({ ok: true, detail: 'reachable' });
	});

	it('reports failure on non-2xx', async () => {
		const f = (async () => new Response('', { status: 503 })) as typeof fetch;
		expect((await checkPocketBase('http://x', f)).ok).toBe(false);
	});

	it('does not throw when the network fails', async () => {
		const f = (async () => {
			throw new Error('ECONNREFUSED');
		}) as typeof fetch;
		const r = await checkPocketBase('http://x', f);
		expect(r.ok).toBe(false);
		expect(r.detail).toContain('ECONNREFUSED');
	});
});
