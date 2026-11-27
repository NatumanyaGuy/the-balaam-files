/**
 * Build the district map data from geoBoundaries ADM3 (simplified).
 * Output: src/lib/data/uganda-districts.geo.json (GeoJSON, WGS84)
 *
 * Reconciles shape names to the canonical district list and fails loudly on any
 * mismatch. Coordinates are rounded to 4 decimals (about 11 m). Run: bun run build:map
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadGeoJson, representativePoint, type Geometry } from './lib/boundaries';
import { EXCLUDED_SHAPES, canonicalName, slugify } from './lib/districts';

const round = (n: number) => Math.round(n * 1e4) / 1e4;

function roundGeometry(g: Geometry): Geometry {
	const ring = (r: number[][]) => r.map(([x, y]) => [round(x), round(y)]);
	return g.type === 'Polygon'
		? { type: 'Polygon', coordinates: g.coordinates.map(ring) as never }
		: { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(ring)) as never };
}

const adm3 = await loadGeoJson('adm3');

const seen = new Set<string>();
const features: unknown[] = [];

for (const f of adm3.features) {
	const isLake = EXCLUDED_SHAPES.has(f.properties.shapeName);
	if (isLake) {
		features.push({ type: 'Feature', properties: { kind: 'lake' }, geometry: roundGeometry(f.geometry) });
		continue;
	}
	const name = canonicalName(f.properties.shapeName);
	const slug = slugify(name);
	if (seen.has(slug)) throw new Error(`Duplicate district slug: ${slug}`);
	seen.add(slug);
	const [lon, lat] = representativePoint(f.geometry);
	features.push({
		type: 'Feature',
		id: slug,
		properties: { kind: 'district', slug, name, cx: round(lon), cy: round(lat) },
		geometry: roundGeometry(f.geometry)
	});
}

const out = resolve(import.meta.dirname, '../src/lib/data/uganda-districts.geo.json');
mkdirSync(resolve(out, '..'), { recursive: true });
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }) + '\n');

console.log(`Wrote ${seen.size} districts + lake to ${out}`);
