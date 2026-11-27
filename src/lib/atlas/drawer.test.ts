import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DRAWER_SNAPS, MIN_VISIBLE_MAP_PX, OPEN_SNAP, districtPadding, drawerCover, drawerOffset, snapFraction } from './drawer.ts';

describe('phone drawer heights', () => {
	it('opens at 95% and can peek lower, lowest snap first', () => {
		expect(OPEN_SNAP).toBe(0.95);
		expect(DRAWER_SNAPS).toEqual([...DRAWER_SNAPS].sort((a, b) => a - b));
		expect(DRAWER_SNAPS.length).toBe(2);
	});

	it('reads the snap vaul reports, falling back to the open height', () => {
		expect(snapFraction(0.45)).toBe(0.45);
		expect(snapFraction(null)).toBe(OPEN_SNAP);
		expect(snapFraction('300px')).toBe(OPEN_SNAP);
		expect(snapFraction(0)).toBe(OPEN_SNAP);
		expect(snapFraction(2)).toBe(OPEN_SNAP);
	});

	it('what is on screen plus what is pushed below it is the whole window', () => {
		fc.assert(
			fc.property(fc.integer({ min: 300, max: 2000 }), fc.constantFrom(...DRAWER_SNAPS, null), (h, snap) => {
				expect(drawerCover(h, snap) + drawerOffset(h, snap)).toBe(h);
			})
		);
	});

	it('a taller drawer never covers less of the window', () => {
		fc.assert(
			fc.property(fc.integer({ min: 300, max: 2000 }), (h) => {
				expect(drawerCover(h, DRAWER_SNAPS[1])).toBeGreaterThanOrEqual(drawerCover(h, DRAWER_SNAPS[0]));
				expect(drawerCover(h, DRAWER_SNAPS[1])).toBeLessThanOrEqual(h);
			})
		);
	});
});

describe('camera padding above the drawer', () => {
	it('never asks MapLibre to fit into less than the minimum strip, whatever the drawer covers', () => {
		fc.assert(
			fc.property(fc.integer({ min: 200, max: 2000 }), fc.integer({ min: 0, max: 3000 }), (canvas, cover) => {
				const { top, bottom } = districtPadding(canvas, cover);
				expect(top).toBeGreaterThanOrEqual(0);
				expect(bottom).toBeGreaterThanOrEqual(0);
				expect(canvas - top - bottom).toBeGreaterThanOrEqual(MIN_VISIBLE_MAP_PX);
			})
		);
	});

	it('leaves the desktop padding alone when nothing covers the map', () => {
		expect(districtPadding(800, 0)).toEqual({ top: 48, bottom: 112 });
	});

	it('reserves the drawer cover on a phone when there is room', () => {
		// 844px tall phone, drawer at the peek height.
		const cover = drawerCover(844, 0.45);
		expect(districtPadding(844, cover).bottom).toBe(cover + 12);
		// Open height: the strip is small, so the bottom padding is clamped, not the cover.
		const open = drawerCover(844, OPEN_SNAP);
		const p = districtPadding(844, open);
		expect(844 - p.top - p.bottom).toBeGreaterThanOrEqual(MIN_VISIBLE_MAP_PX);
	});

	it('a deeper drawer never frames the district lower than a shallower one', () => {
		fc.assert(
			fc.property(fc.integer({ min: 400, max: 1400 }), (h) => {
				const lo = districtPadding(h, drawerCover(h, DRAWER_SNAPS[0]));
				const hi = districtPadding(h, drawerCover(h, DRAWER_SNAPS[1]));
				expect(hi.bottom).toBeGreaterThanOrEqual(lo.bottom);
			})
		);
	});
});
