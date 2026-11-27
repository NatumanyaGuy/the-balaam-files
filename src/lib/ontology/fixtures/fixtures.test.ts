import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';
import { validateExtraction } from '#lib/server/ingest/validate-extraction.ts';
import { checkSeed, seedFacts, type SeedRecords } from '../seed.ts';
import { deriveGhostStatus, deriveOntology } from '../status.ts';
import { allSeeds, busiaSeed, busiaVerifiableText, busiaWire, kisoroSeed, kisoroWire } from './index.ts';

describe('extraction schema accepts the fixtures', () => {
	it.each([
		['busia', busiaWire],
		['kisoro', kisoroWire]
	])('%s parses against ExtractionWire', (_name, wire) => {
		expect(v.safeParse(ExtractionWire, wire).success).toBe(true);
	});

	it('busia passes validateExtraction with no corrections, including its excerpt', () => {
		const { data, warnings } = validateExtraction(busiaWire, busiaVerifiableText);
		expect(warnings).toEqual([]);
		expect(data).toEqual(busiaWire);
	});

	it('kisoro passes validateExtraction with no corrections', () => {
		const { data, warnings } = validateExtraction(kisoroWire, '');
		expect(warnings).toEqual([]);
		expect(data).toEqual(kisoroWire);
	});
});

describe('seed records', () => {
	it.each([
		['busia', busiaSeed],
		['kisoro', kisoroSeed],
		['both', allSeeds]
	])('%s passes the seed integrity check', (_name, seed) => {
		expect(checkSeed(seed)).toEqual([]);
	});

	it('every seeded event cites a seeded article, and belongs to a ghost or a visit', () => {
		const articleIds = new Set(allSeeds.articles.map((a) => a.id));
		for (const e of allSeeds.events) {
			expect(articleIds.has(e.data.article), e.id).toBe(true);
			expect(Boolean(e.data.ghost || e.data.visit), e.id).toBe(true);
		}
	});

	it('stores no personal names and no article text', () => {
		const text = JSON.stringify(allSeeds);
		expect(text).not.toMatch(/Wafuba|Johnson/);
		for (const g of allSeeds.ghosts) {
			for (const r of g.data.accused_roles ?? []) expect(r.split(/\s+/).length).toBeLessThan(8);
		}
		for (const e of allSeeds.events) {
			expect((e.data.excerpt ?? '').split(/\s+/).filter(Boolean).length).toBeLessThan(15);
		}
	});

	it('all seed records are drafts, never public', () => {
		for (const list of [allSeeds.articles, allSeeds.visits, allSeeds.ghosts, allSeeds.events]) {
			for (const r of list) expect(r.data.state).toBe('draft');
		}
		const facts = seedFacts(allSeeds);
		expect(deriveOntology(facts).districtLevel).toEqual({});
	});

	it('the integrity check catches an event with no article', () => {
		const broken: SeedRecords = structuredClone(allSeeds);
		(broken.events[0].data as { article: string }).article = 'missing';
		expect(checkSeed(broken).map((p) => p.path)).toContain(`events[${broken.events[0].id}].article`);
	});

	it('the integrity check catches an event with neither ghost nor visit', () => {
		const broken: SeedRecords = structuredClone(allSeeds);
		delete broken.events[0].data.ghost;
		delete broken.events[0].data.visit;
		expect(checkSeed(broken).length).toBeGreaterThan(0);
	});

	it('the integrity check catches verdict wording and personal names', () => {
		const broken: SeedRecords = structuredClone(allSeeds);
		broken.ghosts[0].data.summary = 'The officer is a thief.';
		broken.ghosts[1].data.accused_roles = ['John Okello'];
		const paths = checkSeed(broken).map((p) => p.path);
		expect(paths).toContain(`ghosts[${broken.ghosts[0].id}].summary`);
		expect(paths).toContain(`ghosts[${broken.ghosts[1].id}].accused_roles`);
	});
});

describe('derived status of the fixtures (once published)', () => {
	const facts = seedFacts(allSeeds, 'published');
	const status = (id: string) => deriveGhostStatus(id, facts.events, facts.articles);

	it('Busia: ghost pupils are reported, the corruption group has an arrest order', () => {
		expect(status('busia-f1')).toMatchObject({ phase: 'haunting', stage: 'reported', counted: 1 });
		expect(status('busia-f2')).toMatchObject({ phase: 'haunting', stage: 'action_ordered', counted: 1 });
	});

	it('Kisoro: the visit-wide interdiction count does not move either ghost', () => {
		expect(status('kisoro-f1')).toMatchObject({ phase: 'haunting', stage: 'reported', counted: 1 });
		expect(status('kisoro-f2')).toMatchObject({ phase: 'haunting', stage: 'reported', counted: 1 });
	});

	it('both districts are haunted at level 2', () => {
		expect(deriveOntology(facts).districtLevel).toEqual({ busia: 2, kisoro: 2 });
	});

	it('keeps a second, different count for the same visit from another article', () => {
		const other = [
			...facts.events,
			{ id: 'k2', kind: 'interdiction_ordered' as const, ghostId: null, visitId: 'kisoro-v1', articleId: 'other', date: null, state: 'published' as const }
		];
		const articles = [...facts.articles, { id: 'other', state: 'published' as const }];
		// Both counts are kept. Neither changes ghost status.
		expect(other.filter((e) => e.visitId === 'kisoro-v1' && e.kind === 'interdiction_ordered')).toHaveLength(2);
		expect(deriveGhostStatus('kisoro-f2', other, articles).stage).toBe('reported');
	});

	it('a retracted article removes its events from status', () => {
		const retracted = facts.articles.map((a) => (a.id === 'busia-article' ? { ...a, state: 'retracted' as const } : a));
		expect(deriveGhostStatus('busia-f2', facts.events, retracted)).toMatchObject({ stage: 'reported', counted: 0 });
	});
});

describe('NOTES.md', () => {
	const notes = resolve(import.meta.dirname, 'NOTES.md');
	it('exists and lists what does not fit the ontology', () => {
		expect(existsSync(notes)).toBe(true);
		const text = readFileSync(notes, 'utf8');
		expect(text).toMatch(/do(es)? not fit/i);
		expect(text).toMatch(/Busia/);
		expect(text).toMatch(/Kisoro/);
	});
});
