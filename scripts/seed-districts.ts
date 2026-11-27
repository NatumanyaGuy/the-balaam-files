/**
 * Seed the districts collection from geoBoundaries ADM3 (137 shapes, minus the lake).
 * Region is derived by locating each district's representative point in the ADM1 regions.
 * Idempotent: upserts by slug. Run: bun run seed:districts
 */
import PocketBase from 'pocketbase';
import { geometryContains, loadGeoJson, representativePoint } from './lib/boundaries';
import { EXCLUDED_SHAPES, REGION_OVERRIDES, canonicalName, slugify } from './lib/districts';

process.loadEnvFile?.('.env');
const url = process.env.POCKETBASE_URL ?? 'http://127.0.0.1:8090';
const email = process.env.PB_SUPERUSER_EMAIL;
const password = process.env.PB_SUPERUSER_PASSWORD;
if (!email || !password) {
	console.error('PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD must be set in .env');
	process.exit(1);
}

const [adm1, adm3] = await Promise.all([loadGeoJson('adm1'), loadGeoJson('adm3')]);
const regions = adm1.features.map((f) => ({
	name: f.properties.shapeName.replace(/ Region$/, ''),
	geometry: f.geometry
}));

const pb = new PocketBase(url);
pb.autoCancellation(false);
await pb.collection('_superusers').authWithPassword(email, password);

let created = 0;
let updated = 0;
const perRegion: Record<string, number> = {};
const problems: string[] = [];

for (const f of adm3.features) {
	if (EXCLUDED_SHAPES.has(f.properties.shapeName)) continue;
	const name = canonicalName(f.properties.shapeName);
	const slug = slugify(name);
	const pt = representativePoint(f.geometry);
	const region =
		REGION_OVERRIDES[name] ?? regions.find((r) => geometryContains(r.geometry, pt))?.name;
	if (!region) {
		problems.push(`${name}: representative point not inside any region`);
		continue;
	}
	perRegion[region] = (perRegion[region] ?? 0) + 1;

	const body = { name, slug, region, geo_id: f.properties.shapeID };
	const existing = await pb
		.collection('districts')
		.getFirstListItem(`slug = "${slug}"`)
		.catch(() => null);
	if (existing) {
		updated++;
		await pb.collection('districts').update(existing.id, body);
	} else {
		created++;
		await pb.collection('districts').create(body);
	}
}

console.log(`Districts: ${created} created, ${updated} updated.`);
console.log('By region:', perRegion);
if (problems.length) {
	console.error('Problems:\n' + problems.join('\n'));
	process.exit(1);
}
