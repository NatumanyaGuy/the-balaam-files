/**
 * Commit guard. Fails (exit 1) when:
 *  - UI copy (src/**.svelte) contains definitive-guilt wording
 *  - a story summary in the dev sample or a story seed file contains such wording
 *    (court-outcome words are allowed only in an attributed sentence)
 *  - seed data or fixtures contain such wording, a personal name in accused_roles,
 *    an event with no source article, or an event with neither ghost nor visit
 *  - an ingester fixture does not pass the extraction validator cleanly
 *  - .kiro is ignored by .gitignore
 *
 * Run: bun run guard      (also run by .githooks/pre-commit and a Kiro hook)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import * as v from 'valibot';
import { ignoresPath } from '#lib/guard/gitignore.ts';
import { scanCopy } from '#lib/guard/copy.ts';
import { allSeeds, busiaVerifiableText, busiaWire, kisoroWire } from '#lib/ontology/fixtures/index.ts';
import { checkSeed } from '#lib/ontology/seed.ts';
import { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';
import { validateExtraction } from '#lib/server/ingest/validate-extraction.ts';
import { lintWording } from '#lib/server/review/wording.ts';
import { summaryErrors } from '#lib/server/stories/publish.ts';
import { sampleStories } from '#lib/stories/sample.ts';

const root = resolve(import.meta.dirname, '..');
const problems: string[] = [];
const fail = (where: string, message: string) => problems.push(`${where}: ${message}`);

function* walk(dir: string): Generator<string> {
	for (const name of readdirSync(dir)) {
		if (['node_modules', '.svelte-kit', 'build', '.git'].includes(name)) continue;
		const full = join(dir, name);
		if (statSync(full).isDirectory()) yield* walk(full);
		else yield full;
	}
}

// 1. UI copy
let copyFiles = 0;
for (const file of walk(join(root, 'src'))) {
	if (!file.endsWith('.svelte')) continue;
	copyFiles++;
	for (const issue of scanCopy(readFileSync(file, 'utf8'))) {
		fail(`${relative(root, file)}:${issue.line}`, `"${issue.word}" in "${issue.text.slice(0, 80)}". ${issue.message}`);
	}
}

// 2. Seed data: typed fixtures
for (const p of checkSeed(allSeeds)) fail(`seed ${p.path}`, p.message);
for (const [name, wire, text] of [
	['busia', busiaWire, busiaVerifiableText],
	['kisoro', kisoroWire, '']
] as const) {
	if (!v.safeParse(ExtractionWire, wire).success) fail(`fixture ${name}`, 'does not match the extraction schema.');
	for (const w of validateExtraction(wire, text).warnings) fail(`fixture ${name} ${w.path}`, `${w.code}: ${w.message}`);
}

// 2b. Story sample and story summaries: same wording rule as publishing a story.
const samples = sampleStories(new Date('2026-11-24T00:00:00Z'));
for (const s of samples) {
	for (const i of summaryErrors(s.summary)) fail(`story sample ${s.id}`, `"${i.word}" in "${s.summary.slice(0, 80)}". ${i.message}`);
	for (const i of summaryErrors(s.title)) fail(`story sample ${s.id} title`, `"${i.word}" in "${s.title.slice(0, 80)}". ${i.message}`);
}

// 3. Seed data: any JSON under seed/ or src/**/fixtures (text values only)
let jsonFiles = 0;
for (const base of ['seed', join('src', 'lib')]) {
	const dir = join(root, base);
	if (!existsSync(dir)) continue;
	for (const file of walk(dir)) {
		if (!file.endsWith('.json') || !/(seed|fixtures)/i.test(file)) continue;
		jsonFiles++;
		const strings: string[] = [];
		JSON.parse(readFileSync(file, 'utf8'), (_k, value) => {
			if (typeof value === 'string') strings.push(value);
			return value;
		});
		for (const s of strings) {
			for (const i of lintWording(s, { allowCourtOutcomeWords: false }).filter((x) => x.severity === 'error')) {
				fail(relative(root, file), `"${i.word}" in "${s.slice(0, 80)}". ${i.message}`);
			}
		}
		// Story seeds: every record with a summary gets the story rule (court words only when attributed).
		const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
		const records = Array.isArray(parsed) ? parsed : [];
		for (const r of records as { summary?: unknown }[]) {
			if (typeof r?.summary !== 'string') continue;
			for (const i of summaryErrors(r.summary)) fail(`${relative(root, file)} story summary`, i.message);
		}
	}
}

// 4. .kiro must not be ignored
for (const gi of [join(root, '.gitignore'), join(root, '..', '.gitignore')]) {
	if (!existsSync(gi)) continue;
	if (ignoresPath(readFileSync(gi, 'utf8'), '.kiro/steering/product.md')) {
		fail(relative(join(root, '..'), gi), '.kiro is ignored. Steering, specs and hooks must be committed.');
	}
}

if (problems.length) {
	console.error(`Guard failed (${problems.length}):\n` + problems.map((p) => `  - ${p}`).join('\n'));
	process.exit(1);
}
console.log(
	`Guard passed: ${copyFiles} Svelte files, ${allSeeds.events.length} seeded events, ${samples.length} sample stories, ${jsonFiles} JSON seed files, .kiro tracked.`
);
