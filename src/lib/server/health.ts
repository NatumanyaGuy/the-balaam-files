export type Health = { ok: boolean; detail: string };

/** Ping PocketBase's health endpoint. Never throws. */
export async function checkPocketBase(
	baseUrl: string,
	fetchFn: typeof fetch = fetch,
	timeoutMs = 2000
): Promise<Health> {
	try {
		const res = await fetchFn(new URL('/api/health', baseUrl), {
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (!res.ok) return { ok: false, detail: `HTTP ${res.status}` };
		return { ok: true, detail: 'reachable' };
	} catch (e) {
		return { ok: false, detail: e instanceof Error ? e.message : 'unreachable' };
	}
}
