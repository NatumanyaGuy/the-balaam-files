import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SWIPE_MIN_PX, SWIPE_RATIO, arrowParts, journeyProgress, stopNames, swipeStep, targetIndex } from './journey-controls-logic.ts';

describe('targetIndex', () => {
	it('steps within the journey and returns null at the ends', () => {
		expect(targetIndex(0, 1, 5)).toBe(1);
		expect(targetIndex(4, 1, 5)).toBeNull();
		expect(targetIndex(0, -1, 5)).toBeNull();
		expect(targetIndex(2, -1, 5)).toBe(1);
		expect(targetIndex(0, 1, 0)).toBeNull();
	});
	it('always lands inside the journey', () => {
		fc.assert(
			fc.property(fc.integer({ min: 1, max: 50 }), fc.nat(), fc.integer({ min: -3, max: 3 }), (total, i, d) => {
				const t = targetIndex(i % total, d, total);
				if (t !== null) expect(t >= 0 && t < total && t !== i % total).toBe(true);
			})
		);
	});
});

describe('journeyProgress', () => {
	it('is 0 at the first stop and 1 at the last', () => {
		expect(journeyProgress(0, 7)).toBe(0);
		expect(journeyProgress(6, 7)).toBe(1);
		expect(journeyProgress(0, 1)).toBe(1);
	});
	it('stays within 0 and 1 and grows with each stop', () => {
		fc.assert(
			fc.property(fc.integer({ min: 2, max: 40 }), fc.nat(), (total, n) => {
				const i = n % total;
				const p = journeyProgress(i, total);
				expect(p >= 0 && p <= 1).toBe(true);
				if (i + 1 < total) expect(journeyProgress(i + 1, total)).toBeGreaterThan(p);
			})
		);
	});
});

describe('swipeStep', () => {
	it('left is next, right is previous', () => {
		expect(swipeStep(-80, 5)).toBe(1);
		expect(swipeStep(80, -5)).toBe(-1);
	});
	it('ignores short or mostly vertical movement', () => {
		expect(swipeStep(-30, 0)).toBe(0);
		expect(swipeStep(-80, 70)).toBe(0);
		expect(swipeStep(0, 200)).toBe(0);
	});
	it('only steps when far enough and clearly sideways', () => {
		fc.assert(
			fc.property(fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 }), (dx, dy) => {
				const s = swipeStep(dx, dy);
				const sideways = Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > SWIPE_RATIO * Math.abs(dy);
				expect(s !== 0).toBe(sideways);
				if (s !== 0) expect(s).toBe(dx < 0 ? 1 : -1);
			})
		);
	});
});

describe('labels', () => {
	const names = new Map([
		['kabale', 'Kabale'],
		['kisoro', 'Kisoro'],
		['rukiga', 'Rukiga']
	]);
	it('joins district names', () => {
		expect(stopNames(['kabale'], names)).toBe('Kabale');
		expect(stopNames(['kabale', 'kisoro', 'rukiga'], names)).toBe('Kabale, Kisoro and Rukiga');
		expect(stopNames(['nowhere'], names)).toBe('nowhere');
	});
	it('splits the arrow into a kicker, the names and the date', () => {
		expect(arrowParts('next', { districts: ['kabale'], firstDay: '2026-05-07', dateBasis: 'action' }, names)).toEqual({
			kicker: 'Next stop',
			names: 'Kabale',
			date: '7 May 2026',
			aria: 'Next stop: Kabale, 7 May 2026'
		});
		const roundup = arrowParts('previous', { districts: ['kisoro', 'rukiga'], firstDay: '2026-01-26', dateBasis: 'action' }, names);
		expect(roundup.kicker).toBe('Previous stop');
		expect(roundup.names).toBe('Kisoro and Rukiga');
	});
	it('notes when the date comes from publication', () => {
		const p = arrowParts('next', { districts: ['kabale'], firstDay: '2026-05-07', dateBasis: 'publication' }, names);
		expect(p.date).toBe('7 May 2026 · date from publication');
		expect(p.aria).toBe('Next stop: Kabale, 7 May 2026 · date from publication');
	});
	it('the accessible name contains the visible lines in order', () => {
		for (const dir of ['next', 'previous'] as const) {
			for (const dateBasis of ['action', 'publication'] as const) {
				const p = arrowParts(dir, { districts: ['kabale', 'kisoro', 'rukiga'], firstDay: '2026-11-18', dateBasis }, names);
				const a = p.aria.indexOf(p.kicker);
				const b = p.aria.indexOf(p.names, a + p.kicker.length);
				const c = p.aria.indexOf(p.date, b + p.names.length);
				expect(a === 0 && b > a && c > b).toBe(true);
			}
		}
	});
});
