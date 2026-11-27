import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit.ts';

describe('createRateLimiter', () => {
	it('blocks after the limit and recovers after the window', () => {
		let t = 0;
		const rl = createRateLimiter(2, 1000, () => t);
		expect(rl.take('a')).toBe(true);
		expect(rl.take('a')).toBe(true);
		expect(rl.take('a')).toBe(false);
		expect(rl.take('b')).toBe(true);
		t = 1001;
		expect(rl.take('a')).toBe(true);
	});
});
