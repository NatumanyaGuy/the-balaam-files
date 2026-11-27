import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const CACHE_DIR = resolve(import.meta.dirname, '../.cache');

const BASE =
	'https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/UGA';

export const SOURCES = {
	adm1: `${BASE}/ADM1/geoBoundaries-UGA-ADM1_simplified.geojson`,
	adm3: `${BASE}/ADM3/geoBoundaries-UGA-ADM3_simplified.geojson`
} as const;

type Position = [number, number];
type Ring = Position[];
export type Geometry =
	| { type: 'Polygon'; coordinates: Ring[] }
	| { type: 'MultiPolygon'; coordinates: Ring[][] };
export type Feature = {
	type: 'Feature';
	properties: { shapeName: string; shapeID: string };
	geometry: Geometry;
};
export type FeatureCollection = { type: 'FeatureCollection'; features: Feature[] };

/** Download once, then read from scripts/.cache. */
export async function loadGeoJson(key: keyof typeof SOURCES): Promise<FeatureCollection> {
	const file = resolve(CACHE_DIR, `${key}.geojson`);
	if (!existsSync(file)) {
		const res = await fetch(SOURCES[key]);
		if (!res.ok) throw new Error(`Download failed for ${key}: HTTP ${res.status}`);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, Buffer.from(await res.arrayBuffer()));
	}
	return JSON.parse(readFileSync(file, 'utf8')) as FeatureCollection;
}

function inRing(pt: Position, ring: Ring): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

function inPolygon(pt: Position, rings: Ring[]): boolean {
	if (!inRing(pt, rings[0])) return false;
	return !rings.slice(1).some((hole) => inRing(pt, hole));
}

/** Planar point-in-geometry (avoids winding-order pitfalls of spherical tests). */
export function geometryContains(geometry: Geometry, pt: Position): boolean {
	return geometry.type === 'Polygon'
		? inPolygon(pt, geometry.coordinates)
		: geometry.coordinates.some((poly) => inPolygon(pt, poly));
}

/** Polygon area-weighted centroid of the largest outer ring (good enough for region lookup). */
export function representativePoint(geometry: Geometry): Position {
	const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
	let best: { area: number; c: Position } | null = null;
	for (const poly of polys) {
		const ring = poly[0];
		let a = 0,
			cx = 0,
			cy = 0;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
			a += f;
			cx += (ring[j][0] + ring[i][0]) * f;
			cy += (ring[j][1] + ring[i][1]) * f;
		}
		a /= 2;
		if (a === 0) continue;
		const c: Position = [cx / (6 * a), cy / (6 * a)];
		if (!best || Math.abs(a) > best.area) best = { area: Math.abs(a), c };
	}
	if (!best) throw new Error('Degenerate geometry');
	return best.c;
}
