import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import raw from './uganda-districts.geo.json';

export type DistrictProps = {
	kind: 'district';
	slug: string;
	name: string;
	cx: number;
	cy: number;
};
export type LakeProps = { kind: 'lake' };
export type MapFeature = Feature<Polygon | MultiPolygon, DistrictProps | LakeProps>;

export const MAP_DATA = raw as unknown as FeatureCollection<
	Polygon | MultiPolygon,
	DistrictProps | LakeProps
>;

export const DISTRICT_FEATURES = MAP_DATA.features.filter(
	(f): f is Feature<Polygon | MultiPolygon, DistrictProps> => f.properties.kind === 'district'
);
export const LAKE_FEATURES = MAP_DATA.features.filter((f) => f.properties.kind === 'lake');

/** [west, south, east, north] in degrees. */
export type Bounds = [number, number, number, number];

/** [west, south, east, north] of Uganda, for fitting the camera. */
export const UGANDA_BOUNDS: Bounds = [29.55, -1.5, 35.05, 4.25];

/** Every [lon, lat] position in a (multi)polygon, in order. */
export function geometryPositions(geometry: { coordinates: unknown }): Position[] {
	const out: Position[] = [];
	const walk = (c: unknown): void => {
		if (Array.isArray(c) && typeof c[0] === 'number') out.push(c as Position);
		else if (Array.isArray(c)) c.forEach(walk);
	};
	walk(geometry.coordinates);
	return out;
}

let boundsBySlug: Map<string, Bounds> | undefined;

/** Bounding box of a district, for zooming the camera to it. Undefined for unknown slugs. */
export function districtBounds(slug: string): Bounds | undefined {
	boundsBySlug ??= new Map(
		DISTRICT_FEATURES.map((f) => {
			let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
			for (const [x, y] of geometryPositions(f.geometry)) {
				w = Math.min(w, x);
				e = Math.max(e, x);
				s = Math.min(s, y);
				n = Math.max(n, y);
			}
			return [f.properties.slug, [w, s, e, n]];
		})
	);
	return boundsBySlug.get(slug);
}

/** Bounding box around several districts (a journey stop). Unknown slugs are skipped; none known gives undefined. */
export function districtsBounds(slugs: readonly string[]): Bounds | undefined {
	let out: Bounds | undefined;
	for (const slug of slugs) {
		const b = districtBounds(slug);
		if (!b) continue;
		out = out ? [Math.min(out[0], b[0]), Math.min(out[1], b[1]), Math.max(out[2], b[2]), Math.max(out[3], b[3])] : [...b];
	}
	return out;
}

/** 0 = quiet ... 3 = most haunted */
export type HauntLevel = 0 | 1 | 2 | 3;

export const HAUNT_LABELS: Record<HauntLevel, string> = {
	0: 'Quiet',
	1: 'Whispers',
	2: 'Restless',
	3: 'Haunted'
};
