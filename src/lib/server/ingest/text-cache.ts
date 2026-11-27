/**
 * Short-lived, in-memory holder for article text between "fetched" and
 * "extracted". Article text is deliberately never written to the database.
 * If the server restarts the text is gone and the job needs a re-fetch or re-paste.
 */
const TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 200;

const store = new Map<string, { text: string; expires: number }>();

function sweep(now: number) {
	for (const [k, v] of store) if (v.expires <= now) store.delete(k);
	while (store.size > MAX_ENTRIES) {
		const oldest = store.keys().next().value;
		if (oldest === undefined) break;
		store.delete(oldest);
	}
}

export const textCache = {
	set(jobId: string, text: string, now = Date.now()) {
		sweep(now);
		store.set(jobId, { text, expires: now + TTL_MS });
	},
	get(jobId: string, now = Date.now()): string | null {
		const hit = store.get(jobId);
		if (!hit) return null;
		if (hit.expires <= now) {
			store.delete(jobId);
			return null;
		}
		return hit.text;
	},
	has(jobId: string, now = Date.now()): boolean {
		return this.get(jobId, now) !== null;
	},
	delete(jobId: string) {
		store.delete(jobId);
	}
};
