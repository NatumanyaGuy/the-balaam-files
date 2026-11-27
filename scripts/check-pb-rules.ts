/**
 * Verifies the PocketBase schema, API rules, hooks and migrations against
 * THROWAWAY PocketBase instances (temp data dirs, port 8091). Your real pb_data
 * is never touched.
 *
 * Phase A: stories on the OLD eight-table schema (what the real instance has).
 *   1. Apply only 000 + 100, seed old-schema rows.
 *   2. Start with the full migration chain WITHOUT the v2 flag: 150 copies the
 *      articles into stories, 200 is a no-op. Check the copy, rules and hooks.
 *   3. migrate down 2 (200 no-op, then 150): migrated rows go, a hand-made story
 *      stays, old tables are untouched. migrate up again: the copy comes back.
 * Phase B: the legacy ontology v2 checks, with BALAAM_APPLY_ONTOLOGY_V2=1.
 *
 * Run: bun run check:pb
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import PocketBase, { ClientResponseError } from 'pocketbase';

const PB_DIR = resolve(import.meta.dirname, '../../pb');
const MIGRATIONS = join(PB_DIR, 'pb_migrations');
const HOOKS = join(PB_DIR, 'pb_hooks');
const PORT = 8091;
const URL = `http://127.0.0.1:${PORT}`;
const EMAIL = 'rules-check@example.com';
const PASSWORD = 'rules-check-password-123';
// PB_BIN runs the same checks on another build, e.g. the PocketHost CLI's PocketBase fork:
//   PB_BIN=tools/pockethost/pockethost.exe bun run check:pb
const exe = process.env.PB_BIN ? resolve(process.env.PB_BIN) : join(PB_DIR, 'pocketbase.exe');
const temps: string[] = [];

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`);
	if (!ok) failures++;
}

async function rejects(p: Promise<unknown>): Promise<number | null> {
	try {
		await p;
		return null;
	} catch (e) {
		return e instanceof ClientResponseError ? e.status : -1;
	}
}

function tempDir(prefix: string) {
	const d = mkdtempSync(join(tmpdir(), prefix));
	temps.push(d);
	return d;
}

interface Dirs {
	data: string;
	migrations: string;
	hooks: string;
	env?: Record<string, string>;
}
const args = (d: Dirs) => [`--dir=${d.data}`, `--migrationsDir=${d.migrations}`, `--hooksDir=${d.hooks}`];
const envOf = (d: Dirs) => {
	const env = { ...process.env, ...(d.env ?? {}) };
	if (!d.env?.BALAAM_APPLY_ONTOLOGY_V2) delete env.BALAAM_APPLY_ONTOLOGY_V2;
	return env;
};

function run(d: Dirs, ...cmd: string[]) {
	// Always an explicit temp --dir: PocketBase's default would be the real pb_data.
	if (!temps.includes(d.data)) throw new Error('refusing to run pocketbase outside a temp data dir');
	// `migrate down` asks for confirmation on stdin.
	const r = spawnSync(exe, [...cmd, ...args(d)], { encoding: 'utf8', env: envOf(d), input: 'y\n' });
	if (r.status !== 0) throw new Error(`pocketbase ${cmd.join(' ')} failed: ${r.stderr || r.stdout}`);
	return r.stdout + r.stderr;
}

async function serve(d: Dirs): Promise<{ admin: PocketBase; anon: PocketBase; stop: () => Promise<void> }> {
	if (!temps.includes(d.data)) throw new Error('refusing to serve outside a temp data dir');
	const server: ChildProcess = spawn(exe, ['serve', `--http=127.0.0.1:${PORT}`, ...args(d)], { stdio: 'ignore', env: envOf(d) });
	let up = false;
	for (let i = 0; i < 75 && !up; i++) {
		try {
			up = (await fetch(`${URL}/api/health`)).ok;
		} catch {
			/* not up yet */
		}
		if (!up) await new Promise((r) => setTimeout(r, 200));
	}
	if (!up) {
		server.kill();
		throw new Error('PocketBase did not start');
	}
	const admin = new PocketBase(URL);
	admin.autoCancellation(false);
	await admin.collection('_superusers').authWithPassword(EMAIL, PASSWORD);
	const anon = new PocketBase(URL);
	anon.autoCancellation(false);
	return {
		admin,
		anon,
		stop: async () => {
			server.kill();
			await new Promise((r) => setTimeout(r, 700));
		}
	};
}

const OLD = ['districts', 'articles', 'allegations', 'actions', 'outcomes', 'evidence', 'events', 'people', 'orgs', 'aliases', 'status_events', 'ingest_jobs', 'corrections'];

async function oldCounts(admin: PocketBase) {
	const out: Record<string, number> = {};
	for (const n of OLD) out[n] = (await admin.collection(n).getList(1, 1, { fields: 'id' })).totalItems;
	return out;
}

/* ============================== Phase A ============================== */

async function phaseA() {
	console.log('\n== Phase A: stories on the old eight-table schema ==');
	const data = tempDir('balaam-pb-old-');
	const oldMigrations = tempDir('balaam-mig-old-');
	const noHooks = tempDir('balaam-hooks-none-');
	for (const f of ['1763400000_init_schema.js', '1763400100_review_publish.js']) copyFileSync(join(MIGRATIONS, f), join(oldMigrations, f));

	const seedDirs: Dirs = { data, migrations: oldMigrations, hooks: noHooks };
	run(seedDirs, 'superuser', 'upsert', EMAIL, PASSWORD);

	// ---- seed old-schema rows (no hooks, as the old schema had none for these) ----
	let pb = await serve(seedDirs);
	const { admin, anon } = pb;
	const busia = await admin.collection('districts').create({ name: 'Busia', slug: 'busia', region: 'Eastern' });
	const gulu = await admin.collection('districts').create({ name: 'Gulu', slug: 'gulu', region: 'Northern' });
	const art = (n: string, extra: Record<string, unknown>) =>
		admin.collection('articles').create({ url: `https://www.monitor.co.ug/news/${n}`, title: `Story ${n}`, outlet: 'Daily Monitor', ingest_mode: 'url', state: 'published', own_summary: `Officials in the district were reportedly interdicted after a visit (${n}).`, published_at: '2026-06-01 00:00:00.000Z', ...extra });
	const a1 = await art('busia-ghost-workers', { url: 'https://WWW.Monitor.co.ug/news/busia-ghost-workers/?utm_source=x#top' });
	const a2 = await art('no-summary', { own_summary: '' });
	const a3 = await art('gulu-jobs', { state: 'draft' });
	const a4 = await art('wording', { own_summary: 'The officer is a thief.' });
	const a5 = await art('gulu-event', {});
	const allegation = (ghost_type: string, district: string, summary = 'Alleged irregularity') =>
		admin.collection('allegations').create({ ghost_type, district, summary, state: 'published' });
	const action = (type: string, district: string, announced_on = '2026-06-01') =>
		admin.collection('actions').create({ type, district, announced_on, summary: 'Announced', state: 'published' });
	const ev = (article: string, link: Record<string, string>) => admin.collection('evidence').create({ article, framing: 'reported_fact', ...link });

	await ev(a1.id, { allegation: (await allegation('employee', busia.id)).id });
	await ev(a1.id, { action: (await action('interdiction', busia.id, '2026-05-20')).id });
	await ev(a1.id, { action: (await action('investigation', busia.id, '2026-05-28')).id });
	await ev(a2.id, { allegation: (await allegation('teacher', busia.id)).id });
	await ev(a3.id, { allegation: (await allegation('other', gulu.id, 'Jobs were allegedly sold for bribes')).id });
	const arrest = await action('arrest_order', gulu.id);
	await ev(a3.id, { action: arrest.id });
	const outcome = await admin.collection('outcomes').create({ action: arrest.id, type: 'convicted', summary: 'Reported', state: 'published' });
	await ev(a3.id, { outcome: outcome.id });
	await ev(a4.id, { allegation: (await allegation('student', busia.id)).id });
	const event = await admin.collection('events').create({ kind: 'visit', date: '2026-04-15', district: gulu.id, summary: 'Visit', state: 'published' });
	await ev(a5.id, { event: event.id });
	await admin.collection('aliases').create({ kind: 'district', ref_id: busia.id, alias: 'Busia Town', normalised: 'busia town' });
	await admin.collection('ingest_jobs').create({ mode: 'url', state: 'failed', url: 'https://example.com/x' });

	const signupBefore = await rejects(anon.collection('users').create({ email: 'early@example.com', password: 'early-password-123', passwordConfirm: 'early-password-123' }));
	check('before the migration, the default users collection allows sign-up (what we close)', signupBefore === null, String(signupBefore));
	const before = await oldCounts(admin);
	await pb.stop();

	// ---- full chain, no v2 flag ----
	const realDirs: Dirs = { data, migrations: MIGRATIONS, hooks: HOOKS };
	pb = await serve(realDirs);
	await checkMigrated(pb.admin, pb.anon, before, { busia: busia.id, gulu: gulu.id }, { a1: a1.id, a2: a2.id, a3: a3.id, a4: a4.id, a5: a5.id });
	await checkStoryRules(pb.admin, pb.anon, busia.id);
	await checkMainDistrict(pb.admin, busia.id, gulu.id);
	const manual = await pb.admin.collection('stories').getFirstListItem('legacy_id = ""');
	await pb.stop();

	// ---- down 3 (200 is a no-op, then 170, then 160) ----
	const upTo150 = tempDir('balaam-mig-150-');
	for (const f of ['1763400000_init_schema.js', '1763400100_review_publish.js', '1763400150_stories.js']) copyFileSync(join(MIGRATIONS, f), join(upTo150, f));
	const down160 = run(realDirs, 'migrate', 'down', '3');
	check(
		'migrate down reverted 200, 170 and 160',
		/1763400200_ontology_v2/.test(down160) && /1763400170_story_main_district/.test(down160) && /1763400160_story_media_dates/.test(down160),
		down160.slice(0, 400)
	);
	pb = await serve({ ...realDirs, migrations: upTo150 });
	const fieldsAfter160 = (await pb.admin.collections.getOne('stories')).fields.map((f) => f.name);
	check('down of 170 removes is_roundup and mentioned_districts', !fieldsAfter160.includes('is_roundup') && !fieldsAfter160.includes('mentioned_districts'));
	check('down of 160 removes image_url and action_date', !fieldsAfter160.includes('image_url') && !fieldsAfter160.includes('action_date'));
	check('down of 160 keeps every story', (await pb.admin.collection('stories').getFullList()).length === before.articles + 1);
	await pb.stop();

	// ---- down 1 more (150) ----
	const downOut = run({ ...realDirs, migrations: upTo150 }, 'migrate', 'down', '1');
	check('migrate down reverted 150', /1763400150_stories/.test(downOut), downOut.slice(0, 300));
	pb = await serve({ ...realDirs, migrations: oldMigrations });
	const afterDown = await pb.admin.collection('stories').getFullList();
	check('down removes every migrated story', afterDown.every((s) => !s.legacy_id), `${afterDown.length} left`);
	check('down keeps stories created after the migration (collection kept)', afterDown.some((s) => s.id === manual.id));
	check('down leaves the old collections and their rows untouched', JSON.stringify(await oldCounts(pb.admin)) === JSON.stringify(before), JSON.stringify(await oldCounts(pb.admin)));
	await pb.stop();

	// ---- up again ----
	pb = await serve(realDirs);
	const again = await pb.admin.collection('stories').getFullList();
	check('up again re-creates one story per article', again.filter((s) => s.legacy_id).length === before.articles, `${again.length}`);
	check('up again keeps the hand-made story', again.some((s) => s.id === manual.id));
	check('up again restores the migrated action dates', again.some((s) => String(s.action_date).startsWith('2026-05-20')));
	check('up again leaves the old rows untouched', JSON.stringify(await oldCounts(pb.admin)) === JSON.stringify(before));
	await pb.stop();
}

async function checkMigrated(
	admin: PocketBase,
	anon: PocketBase,
	before: Record<string, number>,
	d: { busia: string; gulu: string },
	a: Record<'a1' | 'a2' | 'a3' | 'a4' | 'a5', string>
) {
	const names = (await admin.collections.getFullList()).map((c) => c.name);
	check('stories collection created', names.includes('stories'));
	for (const n of OLD) check(`old collection kept: ${n}`, names.includes(n));
	for (const n of ['ghosts', 'visits']) check(`ontology v2 not applied without the flag: no ${n}`, !names.includes(n));
	check('old row counts unchanged', JSON.stringify(await oldCounts(admin)) === JSON.stringify(before), JSON.stringify(await oldCounts(admin)));

	const stories = await admin.collection('stories').getFullList();
	const by = (id: string) => stories.find((s) => s.legacy_id === id);
	check('one story per old article', stories.length === before.articles && Object.values(a).every((id) => by(id)), `${stories.length}/${before.articles}`);

	const s1 = by(a.a1)!;
	check('migrated URL is canonical', s1.url === 'https://www.monitor.co.ug/news/busia-ghost-workers', s1.url);
	check('migrated tags come from allegation and action kinds', JSON.stringify(s1.tags) === JSON.stringify(['ghost_workers', 'interdiction', 'investigation']), JSON.stringify(s1.tags));
	const storyFields = (await admin.collections.getOne('stories')).fields.map((f) => f.name);
	check('migration 160 adds image_url and action_date', storyFields.includes('image_url') && storyFields.includes('action_date'));
	check('migration 170 adds is_roundup and mentioned_districts', storyFields.includes('is_roundup') && storyFields.includes('mentioned_districts'));
	check('migration 170 leaves every story as a one-district story (is_roundup false)', stories.every((s) => s.is_roundup === false));
	const day = (x: unknown) => String(x ?? '').slice(0, 10);
	check('migrated action date is the earliest linked action date', day(s1.action_date) === '2026-05-20', day(s1.action_date));
	check('outcome gives its action date', day(by(a.a3)!.action_date) === '2026-06-01', day(by(a.a3)!.action_date));
	check('event gives its date', day(by(a.a5)!.action_date) === '2026-04-15', day(by(a.a5)!.action_date));
	check('no linked date leaves the action date empty', day(by(a.a2)!.action_date) === '');
	check('migrated districts come from the evidence', JSON.stringify(s1.districts) === JSON.stringify([d.busia]));
	check('complete published article stays published', s1.state === 'published' && s1.source_type === 'independent_news');
	check('summary copied from own_summary', s1.summary.startsWith('Officials in the district'));
	check('article with no summary becomes a draft', by(a.a2)!.state === 'draft');
	const s3 = by(a.a3)!;
	check('draft stays draft; other + bribes, arrest order and outcome map to tags', s3.state === 'draft' && JSON.stringify(s3.tags) === JSON.stringify(['bribery_jobs', 'arrest', 'court']), JSON.stringify(s3.tags));
	check('outcome district comes from its action', JSON.stringify(s3.districts) === JSON.stringify([d.gulu]));
	check('guilt wording in a published summary makes it a draft', by(a.a4)!.state === 'draft');
	const s5 = by(a.a5)!;
	check('event evidence gives the district; no tags means draft', JSON.stringify(s5.districts) === JSON.stringify([d.gulu]) && s5.tags.length === 0 && s5.state === 'draft');

	const pub = await anon.collection('stories').getFullList();
	check('anonymous sees only published stories', pub.length === 1 && pub[0].id === s1.id, `${pub.length}`);
	const users = await admin.collections.getOne('users');
	check('users collection rules are all superuser only', [users.listRule, users.viewRule, users.createRule, users.updateRule, users.deleteRule].every((r) => r === null));
	check('anonymous sign-up is closed', (await rejects(anon.collection('users').create({ email: 'late@example.com', password: 'late-password-123', passwordConfirm: 'late-password-123' }))) !== null);
}

async function checkStoryRules(admin: PocketBase, anon: PocketBase, district: string) {
	const ok = { title: 'T', source_type: 'independent_news', summary: 'Officials were reportedly interdicted after the visit.', districts: [district], tags: ['interdiction'] };
	check('anonymous cannot create stories', (await rejects(anon.collection('stories').create({ ...ok, url: 'https://x.ug/a', state: 'draft' }))) !== null);
	const draft = await admin.collection('stories').create({ url: 'https://NewVision.co.ug/news/one/?utm_campaign=y&b=2&a=1', title: 'Draft', source_type: 'independent_news', state: 'draft' });
	check('hook stores the canonical URL', draft.url === 'https://newvision.co.ug/news/one?a=1&b=2', draft.url);
	check('a variant of an existing URL is rejected', (await rejects(admin.collection('stories').create({ url: 'https://newvision.co.ug/news/one?b=2&a=1#x', title: 'Dup', source_type: 'independent_news', state: 'draft' }))) !== null);
	check('an incomplete draft is allowed', draft.state === 'draft');
	check('publishing without summary, district and tag is rejected', (await rejects(admin.collection('stories').update(draft.id, { state: 'published' }))) === 400);
	check('publishing without a tag is rejected', (await rejects(admin.collection('stories').update(draft.id, { ...ok, tags: [], state: 'published' }))) === 400);
	check('publishing with guilt wording is rejected', (await rejects(admin.collection('stories').update(draft.id, { ...ok, summary: 'The officer is a criminal.', state: 'published' }))) === 400);
	check('a court-outcome word is allowed when attributed', (await rejects(admin.collection('stories').update(draft.id, { ...ok, summary: 'The outlet reported that an officer was convicted.', state: 'published' }))) === null);
	check('a complete story can be published', (await admin.collection('stories').getOne(draft.id)).state === 'published');
	check('anonymous sees the newly published story', (await anon.collection('stories').getFullList()).some((s) => s.id === draft.id));
	await admin.collection('stories').update(draft.id, { state: 'retracted' });
	check('a retracted story is hidden', !(await anon.collection('stories').getFullList()).some((s) => s.id === draft.id));
	check('anonymous cannot update or delete stories', (await rejects(anon.collection('stories').update(draft.id, { title: 'x' }))) !== null && (await rejects(anon.collection('stories').delete(draft.id))) !== null);
}

/** One main district per story, or an explicit roundup. Creates its stories and deletes them again. */
async function checkMainDistrict(admin: PocketBase, d1: string, d2: string) {
	const base = { title: 'T', source_type: 'independent_news', summary: 'Officials were reportedly interdicted after the visit.', tags: ['interdiction'] };
	const made: string[] = [];
	const create = async (n: string, extra: Record<string, unknown>) => {
		const r = await admin.collection('stories').create({ ...base, url: `https://main.example.ug/${n}`, ...extra });
		made.push(r.id);
		return r;
	};
	try {
		const s = await create('one', { state: 'draft', districts: [d1, d2] });
		check('a draft may list several districts while it is being reviewed', s.state === 'draft');
		check('publishing several districts without the roundup flag is rejected', (await rejects(admin.collection('stories').update(s.id, { state: 'published' }))) === 400);
		check(
			'moving the other district to mentioned_districts lets it publish',
			(await rejects(admin.collection('stories').update(s.id, { districts: [d1], mentioned_districts: [d2], state: 'published' }))) === null
		);
		const pub = await admin.collection('stories').getOne(s.id);
		check('the mentioned district is stored and is not a counted district', JSON.stringify(pub.mentioned_districts) === JSON.stringify([d2]) && JSON.stringify(pub.districts) === JSON.stringify([d1]));
		check('a counted district list is filterable and ignores mentioned districts', (await admin.collection('stories').getFullList({ filter: `districts.id ?= "${d2}" && id = "${s.id}"` })).length === 0);

		check('a roundup with one district is rejected', (await rejects(admin.collection('stories').update(s.id, { is_roundup: true }))) === 400);
		check('a roundup with two districts can be published', (await rejects(admin.collection('stories').update(s.id, { is_roundup: true, districts: [d1, d2], mentioned_districts: [] }))) === null);
		const r = await admin.collection('stories').getOne(s.id);
		check('the roundup flag is stored', r.is_roundup === true);
		check('a published roundup cannot drop back to one district', (await rejects(admin.collection('stories').update(s.id, { districts: [d1] }))) === 400);

		// A story migrated from an old article keeps working until someone reviews its districts.
		const old = await create('legacy', { state: 'published', districts: [d1, d2], legacy_id: 'legacy-test-1' });
		check('a migrated multi-district story is stored as published', old.state === 'published');
		check('it can still be retagged, retracted and restored while its districts are unchanged', (await rejects(admin.collection('stories').update(old.id, { tags: ['arrest'] }))) === null && (await rejects(admin.collection('stories').update(old.id, { state: 'retracted' }))) === null && (await rejects(admin.collection('stories').update(old.id, { state: 'draft' }))) === null);
		await admin.collection('stories').update(old.id, { state: 'published' }).catch(() => null);
		check('changing its districts without a flag applies the one-district rule', (await rejects(admin.collection('stories').update(old.id, { districts: [d2, d1] }))) === 400);
	} finally {
		for (const id of made) await admin.collection('stories').delete(id).catch(() => null);
	}
}

/* ============================== Phase B ============================== */

async function phaseB() {
	console.log('\n== Phase B: legacy ontology v2 (BALAAM_APPLY_ONTOLOGY_V2=1) ==');
	const dirs: Dirs = { data: tempDir('balaam-pb-v2-'), migrations: MIGRATIONS, hooks: HOOKS, env: { BALAAM_APPLY_ONTOLOGY_V2: '1' } };
	run(dirs, 'superuser', 'upsert', EMAIL, PASSWORD);
	const pb = await serve(dirs);
	try {
		await legacyChecks(pb.admin, pb.anon);
	} finally {
		await pb.stop();
	}
}

async function legacyChecks(admin: PocketBase, anon: PocketBase) {
	// ---- collections ----
	const names = (await admin.collections.getFullList()).map((c) => c.name);
	for (const n of ['districts', 'articles', 'visits', 'ghosts', 'events', 'ingest_jobs', 'corrections', 'stories']) {
		check(`collection exists: ${n}`, names.includes(n));
	}
	for (const n of ['people', 'orgs', 'aliases', 'allegations', 'actions', 'outcomes', 'evidence', 'status_events']) {
		check(`old collection is gone: ${n}`, !names.includes(n));
	}
	const ghostFields = (await admin.collections.getOne('ghosts')).fields.map((f) => f.name);
	check('ghosts has merged_into', ghostFields.includes('merged_into'));

	const district = await admin.collection('districts').create({ name: 'Testville', slug: 'testville', region: 'Central' });
	check('anonymous can read districts', (await anon.collection('districts').getFullList()).length === 1);

	// ---- superuser-only and corrections ----
	check('anonymous blocked from ingest_jobs', [403, 404].includes((await rejects(anon.collection('ingest_jobs').getList(1, 1))) ?? 0));
	check('anonymous cannot create corrections', (await rejects(anon.collection('corrections').create({ description: 'x', state: 'open' }))) !== null);
	await admin.collection('corrections').create({ description: 'open one', state: 'open' });
	await admin.collection('corrections').create({ description: 'applied one', state: 'applied', public_note: 'fixed', target_collection: 'stories' });
	const corr = await anon.collection('corrections').getFullList();
	check('anonymous sees only applied corrections (and they can target stories)', corr.length === 1 && corr[0].state === 'applied');

	// ---- articles, visits, ghosts ----
	const draftArticle = await admin.collection('articles').create({
		url: 'https://example.com/draft', title: 'Draft', source_type: 'independent_news', ingest_mode: 'url', state: 'draft'
	});
	const article = await admin.collection('articles').create({
		url: 'https://example.com/a', title: 'T', source_type: 'independent_news', ingest_mode: 'url', state: 'published'
	});
	check('anonymous sees only published articles', (await anon.collection('articles').getFullList()).length === 1);

	const visit = await admin.collection('visits').create({ district: district.id, date: '2026-06-01', summary: 'A visit', state: 'published' });
	const ghost = await admin.collection('ghosts').create({
		kind: 'pupil', district: district.id, visit: visit.id, summary: 'Alleged ghost pupils', state: 'draft', status: 'resolved',
		accused_roles: ['District Education Officer']
	});
	check('a hand-typed ghost status is overwritten', ghost.status === 'reported', `status=${ghost.status}`);
	check('draft ghost hidden from anonymous', (await anon.collection('ghosts').getFullList()).length === 0);
	await admin.collection('ghosts').update(ghost.id, { state: 'published' });
	check('published ghost visible', (await anon.collection('ghosts').getFullList()).length === 1);
	check('names in accused_roles rejected', (await rejects(admin.collection('ghosts').create({ kind: 'worker', district: district.id, summary: 's', state: 'draft', accused_roles: ['Hon. Someone Else'] }))) !== null);
	check('a ghost cannot be merged into itself', (await rejects(admin.collection('ghosts').update(ghost.id, { merged_into: ghost.id }))) !== null);

	// ---- events ----
	const ev = (extra: Record<string, unknown>) => ({
		kind: 'reported', article: article.id, detail: 'Something was reported', framing: 'reported_fact', state: 'published', ...extra
	});
	check('event with neither ghost nor visit rejected', (await rejects(admin.collection('events').create(ev({})))) !== null);
	check('event without an article rejected', (await rejects(admin.collection('events').create({ kind: 'reported', ghost: ghost.id, detail: 'x', framing: 'reported_fact', state: 'published' }))) !== null);
	check('excerpt of 15 words rejected', (await rejects(admin.collection('events').create(ev({ ghost: ghost.id, excerpt: Array(15).fill('w').join(' ') })))) !== null);
	check('excerpt of 14 words accepted', (await rejects(admin.collection('events').create(ev({ ghost: ghost.id, excerpt: Array(14).fill('w').join(' ') })))) === null);
	check('published event with a draft article rejected', (await rejects(admin.collection('events').create(ev({ ghost: ghost.id, article: draftArticle.id })))) !== null);
	check('draft event with a draft article accepted', (await rejects(admin.collection('events').create(ev({ ghost: ghost.id, article: draftArticle.id, state: 'draft' })))) === null);
	check('visit-only event accepted', (await rejects(admin.collection('events').create(ev({ visit: visit.id, kind: 'interdiction_ordered', count: 29, count_note: 'officials interdicted' })))) === null);

	const status = async () => (await admin.collection('ghosts').getOne(ghost.id)).status as string;
	check('status after a reported event is reported', (await status()) === 'reported');
	const order = await admin.collection('events').create(ev({ ghost: ghost.id, kind: 'interdiction_ordered', date: '2026-06-02' }));
	check('an interdiction moves status to action_ordered', (await status()) === 'action_ordered', await status());
	const visitOnlyBefore = await status();
	await admin.collection('events').create(ev({ visit: visit.id, kind: 'convicted' }));
	check('a visit-level event does not change ghost status', (await status()) === visitOnlyBefore);
	await admin.collection('events').create(ev({ ghost: ghost.id, kind: 'lifted', date: '2026-06-10' }));
	check('lifting the order drops status back to reported', (await status()) === 'reported', await status());
	const outcome = await admin.collection('events').create(ev({ ghost: ghost.id, kind: 'recovered' }));
	check('a recovered event moves status to resolved', (await status()) === 'resolved', await status());

	const publicEvents = await anon.collection('events').getFullList();
	check('anonymous sees published events of published articles', publicEvents.length >= 4, `n=${publicEvents.length}`);
	check('anonymous never sees events of a draft article', publicEvents.every((e) => e.article === article.id));

	await admin.collection('articles').update(article.id, { state: 'retracted' });
	check('events disappear when their article is retracted', (await anon.collection('events').getFullList()).length === 0);
	check('status falls back when the article is retracted', (await status()) === 'reported', await status());
	await admin.collection('articles').update(article.id, { state: 'published' });
	check('status returns when the article is published again', (await status()) === 'resolved', await status());

	await admin.collection('events').update(outcome.id, { state: 'retracted' });
	check('a retracted event no longer counts', (await status()) === 'reported', await status());
	await admin.collection('events').delete(order.id);

	// ---- merging ----
	const dup = await admin.collection('ghosts').create({ kind: 'pupil', district: district.id, summary: 'Duplicate', state: 'published' });
	check('duplicate ghost visible before merging', (await anon.collection('ghosts').getFullList()).length === 2);
	await admin.collection('ghosts').update(dup.id, { merged_into: ghost.id });
	check('merged ghost leaves the public API', (await anon.collection('ghosts').getFullList()).length === 1);
	await admin.collection('ghosts').update(ghost.id, { state: 'retracted' });
	check('retracted ghost hidden', (await anon.collection('ghosts').getFullList()).length === 0);
}

try {
	mkdirSync(tmpdir(), { recursive: true });
	await phaseA();
	await phaseB();
} catch (e) {
	console.error('Unexpected error:', e);
	failures++;
} finally {
	for (const d of temps) rmSync(d, { recursive: true, force: true });
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
