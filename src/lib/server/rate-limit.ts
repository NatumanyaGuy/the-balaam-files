/**
 * Small in-memory sliding-window limiter. Good enough for a single Node
 * process (this app's deployment target). Not shared across instances.
 */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
	const hits = new Map<string, number[]>();

	return {
		/** Returns true if the call is allowed, and records it. */
		take(key: string): boolean {
			const t = now();
			const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
			if (recent.length >= limit) {
				hits.set(key, recent);
				return false;
			}
			recent.push(t);
			hits.set(key, recent);
			// Opportunistic cleanup so the map cannot grow without bound.
			if (hits.size > 5000) {
				for (const [k, v] of hits) if (v.every((x) => t - x >= windowMs)) hits.delete(k);
			}
			return true;
		}
	};
}
