/**
 * Superuser access to a PocketBase instance for deploy scripts. Credentials come from
 * app/.env (or the environment) and are never printed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function readEnv(): Record<string, string> {
	const out: Record<string, string> = {};
	try {
		for (const line of readFileSync(resolve(import.meta.dirname, '../../.env'), 'utf8').split(/\r?\n/)) {
			const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
			if (m && !line.trimStart().startsWith('#')) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
		}
	} catch {
		// no .env: rely on the environment
	}
	return { ...out, ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => typeof v === 'string') as [string, string][]) };
}

export const trimUrl = (u: string) => u.replace(/\/+$/, '');

export interface Admin {
	base: string;
	token: string;
	get: (path: string) => Promise<any>;
	send: (method: string, path: string, body?: unknown) => Promise<Response>;
}

export async function signIn(base: string, email: string, password: string): Promise<Admin> {
	base = trimUrl(base);
	const r = await fetch(`${base}/api/collections/_superusers/auth-with-password`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identity: email, password })
	});
	if (!r.ok) throw new Error(`superuser sign-in failed on ${base} (HTTP ${r.status})`);
	const { token } = (await r.json()) as { token: string };
	const send = (method: string, path: string, body?: unknown) =>
		fetch(`${base}${path}`, {
			method,
			headers: { authorization: token, ...(body !== undefined && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) },
			body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
		});
	const get = async (path: string) => {
		const res = await send('GET', path);
		if (!res.ok) throw new Error(`GET ${path} on ${base}: HTTP ${res.status}`);
		return res.json();
	};
	return { base, token, get, send };
}

/** Record count per collection (views and system auth collections included). */
export async function counts(a: Admin): Promise<Record<string, number>> {
	const cols = (await a.get('/api/collections?perPage=500')) as { items: { name: string; type: string }[] };
	const out: Record<string, number> = {};
	for (const c of cols.items.sort((x, y) => x.name.localeCompare(y.name))) {
		try {
			const r = await a.get(`/api/collections/${encodeURIComponent(c.name)}/records?perPage=1&fields=id`);
			out[c.name] = r.totalItems;
		} catch {
			out[c.name] = -1;
		}
	}
	return out;
}

export function compare(local: Record<string, number>, remote: Record<string, number>): { lines: string[]; same: boolean } {
	const names = [...new Set([...Object.keys(local), ...Object.keys(remote)])].sort();
	let same = true;
	const lines = names.map((n) => {
		const l = local[n] ?? '-';
		const r = remote[n] ?? '-';
		// Sign-in locations: each new place a superuser signs in from adds one. Not data.
		const ignored = n === '_authOrigins';
		if (l !== r && !ignored) same = false;
		return `  ${n.padEnd(22)} local ${String(l).padStart(5)}   remote ${String(r).padStart(5)}${l === r ? '' : ignored ? '   (sign-in locations, ignored)' : '   <-- differs'}`;
	});
	return { lines, same };
}
