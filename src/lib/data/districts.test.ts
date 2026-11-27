import { describe, expect, it } from 'vitest';
import {
	DISTRICT_FEATURES,
	LAKE_FEATURES,
	UGANDA_BOUNDS,
	districtBounds,
	districtsBounds,
	geometryPositions
} from './districts';

function bbox(f: { geometry: { coordinates: unknown } }) {
	const pts = geometryPositions(f.geometry);
	const xs = pts.map((p) => p[0]);
	const ys = pts.map((p) => p[1]);
	return {
		w: Math.min(...xs),
		e: Math.max(...xs),
		s: Math.min(...ys),
		n: Math.max(...ys),
		n_pts: pts.length
	};
}

describe('districtBounds', () => {
	it('returns a box inside Uganda that contains the label point', () => {
		const b = districtBounds('gulu');
		expect(b).toBeDefined();
		const [w, s, e, n] = b!;
		const [W, S, E, N] = UGANDA_BOUNDS;
		expect(w).toBeLessThan(e);
		expect(s).toBeLessThan(n);
		expect(w).toBeGreaterThanOrEqual(W - 0.3);
		expect(e).toBeLessThanOrEqual(E + 0.3);
		expect(s).toBeGreaterThanOrEqual(S - 0.3);
		expect(n).toBeLessThanOrEqual(N + 0.3);
		const gulu = DISTRICT_FEATURES.find((f) => f.properties.slug === 'gulu')!;
		expect(gulu.properties.cx).toBeGreaterThanOrEqual(w);
		expect(gulu.properties.cx).toBeLessThanOrEqual(e);
		expect(gulu.properties.cy).toBeGreaterThanOrEqual(s);
		expect(gulu.properties.cy).toBeLessThanOrEqual(n);
	});

	it('returns undefined for an unknown slug', () => {
		expect(districtBounds('atlantis')).toBeUndefined();
	});

	it('has a box for every district', () => {
		for (const f of DISTRICT_FEATURES) {
			expect(districtBounds(f.properties.slug), f.properties.slug).toHaveLength(4);
		}
	});
});

describe('uganda district map data', () => {
	it('has 136 districts (135 districts plus Kampala) and the lake', () => {
		expect(DISTRICT_FEATURES).toHaveLength(136);
		expect(LAKE_FEATURES).toHaveLength(1);
	});

	it('has unique slugs', () => {
		const slugs = DISTRICT_FEATURES.map((f) => f.properties.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
	});

	it('uses corrected names, not the source misspellings', () => {
		const names = new Set(DISTRICT_FEATURES.map((f) => f.properties.name));
		for (const bad of ['Kalanga', 'Kitagwenga', 'Rubirzi', 'Ssembabule', 'Lake Victoria']) {
			expect(names.has(bad)).toBe(false);
		}
		for (const good of ['Kalangala', 'Kitagwenda', 'Rubirizi', 'Sembabule', 'Kampala']) {
			expect(names.has(good)).toBe(true);
		}
	});

	// Regression: the first map build drew every district at full-canvas size
	// (inverted polygons). These checks would have caught it.
	it('keeps each district small and inside Uganda', () => {
		const [W, S, E, N] = UGANDA_BOUNDS;
		for (const f of DISTRICT_FEATURES) {
			const b = bbox(f);
			expect(b.e - b.w, f.properties.slug).toBeLessThan(2.6);
			expect(b.n - b.s, f.properties.slug).toBeLessThan(2.6);
			expect(b.w, f.properties.slug).toBeGreaterThanOrEqual(W - 0.3);
			expect(b.e, f.properties.slug).toBeLessThanOrEqual(E + 0.3);
			expect(b.s, f.properties.slug).toBeGreaterThanOrEqual(S - 0.3);
			expect(b.n, f.properties.slug).toBeLessThanOrEqual(N + 0.3);
			expect(b.n_pts, f.properties.slug).toBeGreaterThan(8);
		}
	});

	it('places each label point inside its own district bounding box', () => {
		for (const f of DISTRICT_FEATURES) {
			const b = bbox(f);
			const { cx, cy } = f.properties;
			expect(cx).toBeGreaterThanOrEqual(b.w);
			expect(cx).toBeLessThanOrEqual(b.e);
			expect(cy).toBeGreaterThanOrEqual(b.s);
			expect(cy).toBeLessThanOrEqual(b.n);
		}
	});

	it('spreads districts across the country rather than stacking them', () => {
		const xs = DISTRICT_FEATURES.map((f) => f.properties.cx);
		const ys = DISTRICT_FEATURES.map((f) => f.properties.cy);
		expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(4);
		expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(4);
	});
});

describe('districtsBounds', () => {
	const slugs = DISTRICT_FEATURES.slice(0, 40).map((f) => f.properties.slug);
	it('contains every district it was given', () => {
		for (let i = 0; i + 3 <= slugs.length; i += 3) {
			const group = slugs.slice(i, i + 3);
			const u = districtsBounds(group)!;
			for (const s of group) {
				const b = districtBounds(s)!;
				expect(u[0] <= b[0] && u[1] <= b[1] && u[2] >= b[2] && u[3] >= b[3]).toBe(true);
			}
		}
	});
	it('is one district\'s box for one district, and skips unknown slugs', () => {
		expect(districtsBounds([slugs[0]])).toEqual(districtBounds(slugs[0]));
		expect(districtsBounds([slugs[0], 'atlantis'])).toEqual(districtBounds(slugs[0]));
		expect(districtsBounds(['atlantis'])).toBeUndefined();
		expect(districtsBounds([])).toBeUndefined();
	});
});
