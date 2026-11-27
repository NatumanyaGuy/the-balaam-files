import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FetchError, fetchPage } from './fetch.ts';

let server: http.Server;
let base: string;

beforeAll(async () => {
	server = http.createServer((req, res) => {
		const url = new URL(req.url!, 'http://x');
		switch (url.pathname) {
			case '/ok':
				res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
				return res.end('<html><body>héllo</body></html>');
			case '/gzip':
				res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
				return res.end(zlib.gzipSync('<html>zipped</html>'));
			case '/redirect':
				res.writeHead(302, { location: '/ok' });
				return res.end();
			case '/loop':
				res.writeHead(302, { location: '/loop' });
				return res.end();
			case '/json':
				res.writeHead(200, { 'content-type': 'application/json' });
				return res.end('{}');
			case '/paywall':
				res.writeHead(403, { 'content-type': 'text/html' });
				return res.end('no');
			case '/big':
				res.writeHead(200, { 'content-type': 'text/html' });
				return res.end('x'.repeat(5000));
			case '/bomb':
				res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
				return res.end(zlib.gzipSync('a'.repeat(5_000_000)));
			case '/slow':
				return void setTimeout(() => res.end('late'), 3000);
		}
		res.writeHead(404).end();
	});
	await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
	server.closeAllConnections();
	server.close();
});

const local = { allowPrivateNetwork: true };

describe('fetchPage', () => {
	it('fetches and decodes HTML', async () => {
		const r = await fetchPage(`${base}/ok`, local);
		expect(r.html).toContain('héllo');
		expect(r.status).toBe(200);
	});

	it('decompresses gzip', async () => {
		expect((await fetchPage(`${base}/gzip`, local)).html).toBe('<html>zipped</html>');
	});

	it('follows redirects and reports the final URL', async () => {
		const r = await fetchPage(`${base}/redirect`, local);
		expect(r.finalUrl).toBe(`${base}/ok`);
	});

	it('stops redirect loops', async () => {
		await expect(fetchPage(`${base}/loop`, { ...local, maxRedirects: 3 })).rejects.toMatchObject({
			code: 'too_many_redirects'
		});
	});

	it('rejects non-HTML', async () => {
		await expect(fetchPage(`${base}/json`, local)).rejects.toMatchObject({ code: 'not_html' });
	});

	it('reports HTTP errors with the status', async () => {
		await expect(fetchPage(`${base}/paywall`, local)).rejects.toMatchObject({ code: 'http_error', status: 403 });
	});

	it('enforces the size cap, including after decompression', async () => {
		await expect(fetchPage(`${base}/big`, { ...local, maxBytes: 1000 })).rejects.toMatchObject({ code: 'too_large' });
		await expect(fetchPage(`${base}/bomb`, { ...local, maxBytes: 100_000 })).rejects.toMatchObject({ code: 'too_large' });
	});

	it('enforces the time limit', async () => {
		await expect(fetchPage(`${base}/slow`, { ...local, totalTimeoutMs: 300 })).rejects.toMatchObject({ code: 'timeout' });
	});
});

describe('fetchPage SSRF protection (no test bypass)', () => {
	it('blocks private targets before connecting', async () => {
		for (const u of ['http://127.0.0.1/', 'http://localhost/', 'http://169.254.169.254/', 'file:///etc/passwd', 'http://[::1]/']) {
			await expect(fetchPage(u)).rejects.toBeInstanceOf(FetchError);
			await expect(fetchPage(u)).rejects.toMatchObject({ code: 'blocked' });
		}
	});

	it('blocks a hostname that resolves to a loopback address (connect-time check)', async () => {
		// The connect-time guard vets what DNS returns, not what the URL looks like.
		const { safeLookup } = await import('./ssrf.ts');
		const result = await new Promise<{ code?: string } | null>((resolve) => {
			safeLookup('localhost', {}, (err) => resolve(err));
		});
		expect(result?.code).toBe('EBLOCKED');
	});
});
