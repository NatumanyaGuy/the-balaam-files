import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isPageChange, nextProgress, TRICKLE_CAP } from './nav-progress-logic.ts';

const path = fc.stringMatching(/^\/[a-z0-9-][a-z0-9/-]{0,20}$/);
const query = fc.stringMatching(/^(\?[a-z0-9=&]{0,12})?$/);

describe('nextProgress', () => {
	it('never decreases and stays below 1', () => {
		fc.assert(
			fc.property(fc.double({ min: 0, max: 0.999, noNaN: true }), (p) => {
				const n = nextProgress(p);
				expect(n).toBeGreaterThanOrEqual(p);
				expect(n).toBeLessThan(1);
			})
		);
	});

	it('converges to the cap', () => {
		let p = 0.1;
		for (let i = 0; i < 100; i++) p = nextProgress(p);
		expect(p).toBeGreaterThan(TRICKLE_CAP - 0.001);
		expect(p).toBeLessThanOrEqual(TRICKLE_CAP);
	});
});

describe('isPageChange', () => {
	it('is false when only search or hash differs', () => {
		fc.assert(
			fc.property(path, query, query, (p, a, b) => {
				const base = 'http://localhost';
				expect(isPageChange(new URL(p + a, base), new URL(p + b + '#x', base))).toBe(false);
			})
		);
	});

	it('is true for different pathnames', () => {
		fc.assert(
			fc.property(path, path, (a, b) => {
				fc.pre(a !== b);
				expect(isPageChange({ pathname: a }, { pathname: b })).toBe(true);
			})
		);
	});

	it('is false when either side is missing', () => {
		expect(isPageChange(null, { pathname: '/a' })).toBe(false);
		expect(isPageChange({ pathname: '/a' }, undefined)).toBe(false);
	});
});
