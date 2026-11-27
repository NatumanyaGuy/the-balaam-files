import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import type { Readable } from 'node:stream';
import { BlockedUrlError, assertUrlAllowed, safeLookup } from './ssrf.ts';

export type FetchErrorCode =
	| 'blocked'
	| 'timeout'
	| 'too_large'
	| 'http_error'
	| 'not_html'
	| 'too_many_redirects'
	| 'network';

export class FetchError extends Error {
	constructor(
		public code: FetchErrorCode,
		message: string,
		public status?: number
	) {
		super(message);
		this.name = 'FetchError';
	}
}

export interface FetchOptions {
	maxBytes?: number;
	totalTimeoutMs?: number;
	maxRedirects?: number;
	userAgent?: string;
	/** Test hook only: skips address blocking so a local test server can be used. */
	allowPrivateNetwork?: boolean;
}

export interface FetchedPage {
	finalUrl: string;
	status: number;
	html: string;
}

const DEFAULTS = {
	maxBytes: 2 * 1024 * 1024,
	totalTimeoutMs: 12_000,
	maxRedirects: 5,
	userAgent: 'TheBalaamFiles/1.0 (civic accountability archive; link-and-summary only)'
};

interface RawResponse {
	status: number;
	headers: http.IncomingHttpHeaders;
	body: Buffer;
}

function requestOnce(url: URL, o: Required<Omit<FetchOptions, 'allowPrivateNetwork'>> & { allowPrivateNetwork: boolean }, signal: AbortSignal): Promise<RawResponse> {
	return new Promise((resolve, reject) => {
		const lib = url.protocol === 'https:' ? https : http;
		const req = lib.request(
			url,
			{
				method: 'GET',
				signal,
				lookup: o.allowPrivateNetwork ? undefined : (safeLookup as never),
				headers: {
					'user-agent': o.userAgent,
					accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
					'accept-encoding': 'gzip, deflate, br',
					'accept-language': 'en'
				}
			},
			(res) => {
				const status = res.statusCode ?? 0;
				if (status >= 300 && status < 400) {
					res.resume();
					return resolve({ status, headers: res.headers, body: Buffer.alloc(0) });
				}

				const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
				let stream: Readable = res;
				if (encoding === 'gzip' || encoding === 'x-gzip') stream = res.pipe(zlib.createGunzip());
				else if (encoding === 'deflate') stream = res.pipe(zlib.createInflate());
				else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress());

				const chunks: Buffer[] = [];
				let size = 0;
				let settled = false;
				// Count decompressed bytes so a zip bomb cannot exhaust memory.
				stream.on('data', (c: Buffer) => {
					size += c.length;
					if (settled) return;
					if (size > o.maxBytes) {
						settled = true;
						reject(new FetchError('too_large', 'The page is too large to ingest.'));
						req.destroy();
						return;
					}
					chunks.push(c);
				});
				stream.on('end', () => {
					if (settled) return;
					settled = true;
					resolve({ status, headers: res.headers, body: Buffer.concat(chunks) });
				});
				stream.on('error', (e) => {
					if (settled) return;
					settled = true;
					reject(e);
				});
			}
		);
		req.on('error', reject);
		req.end();
	});
}

function decode(body: Buffer, contentType: string): string {
	const label = contentType.match(/charset=["']?([\w-]+)/i)?.[1]?.toLowerCase() ?? 'utf-8';
	try {
		return new TextDecoder(label).decode(body);
	} catch {
		return new TextDecoder('utf-8').decode(body);
	}
}

/**
 * Fetch a public web page safely: static URL checks, connect-time address vetting,
 * manual redirects (each hop re-checked), size and time caps, HTML only.
 */
export async function fetchPage(rawUrl: string, options: FetchOptions = {}): Promise<FetchedPage> {
	const o = { ...DEFAULTS, allowPrivateNetwork: false, ...options };
	const signal = AbortSignal.timeout(o.totalTimeoutMs);

	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		throw new FetchError('blocked', 'That is not a valid link.');
	}

	for (let hop = 0; hop <= o.maxRedirects; hop++) {
		try {
			assertUrlAllowed(url, { allowPrivateNetwork: o.allowPrivateNetwork });
		} catch (e) {
			if (e instanceof BlockedUrlError) throw new FetchError('blocked', e.message);
			throw e;
		}

		let res: RawResponse;
		try {
			res = await requestOnce(url, o, signal);
		} catch (e) {
			if (e instanceof FetchError) throw e;
			const err = e as NodeJS.ErrnoException & { cause?: unknown };
			if (err.cause instanceof FetchError) throw err.cause;
			if (signal.aborted || err.name === 'AbortError' || err.name === 'TimeoutError') {
				throw new FetchError('timeout', 'The site took too long to respond.');
			}
			if (err.code === 'EBLOCKED') throw new FetchError('blocked', 'That address is not a public website.');
			throw new FetchError('network', `Could not reach the site (${err.code ?? err.message}).`);
		}

		if (res.status >= 300 && res.status < 400) {
			const location = res.headers.location;
			if (!location) throw new FetchError('http_error', 'The site redirected without a destination.', res.status);
			url = new URL(location, url);
			continue;
		}

		if (res.status < 200 || res.status >= 300) {
			throw new FetchError('http_error', `The site answered with HTTP ${res.status}.`, res.status);
		}

		const contentType = String(res.headers['content-type'] ?? '');
		if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
			throw new FetchError('not_html', 'That link is not a web page (HTML).');
		}

		return { finalUrl: url.toString(), status: res.status, html: decode(res.body, contentType) };
	}

	throw new FetchError('too_many_redirects', 'The link redirected too many times.');
}
