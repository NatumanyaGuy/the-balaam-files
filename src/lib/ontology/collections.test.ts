import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { StoryTag } from '#lib/stories/tags.ts';
import {
	ArticleInput,
	ArticleRecord,
	CorrectionInput,
	CorrectionRecord,
	DistrictInput,
	DistrictRecord,
	EventInput,
	EventRecord,
	GhostInput,
	GhostRecord,
	IngestJobInput,
	IngestJobRecord,
	StoryInput,
	StoryRecord,
	VisitInput,
	VisitRecord,
	nameLikeRoles,
	wordCount
} from './collections.ts';

/* ------------------------- drift against the PB JSON ------------------------- */

type PbField = {
	name: string;
	type: string;
	required?: boolean;
	values?: string[];
	max?: number;
	primaryKey?: boolean;
	system?: boolean;
};
type PbCollection = { name: string; fields: PbField[] };

const pb: PbCollection[] = JSON.parse(
	readFileSync(resolve(import.meta.dirname, '../../../pb-modifications.json'), 'utf8')
);

// Collections: schema = Record schema.
const RECORDS: Record<string, unknown> = {
	districts: DistrictRecord,
	articles: ArticleRecord,
	visits: VisitRecord,
	ghosts: GhostRecord,
	events: EventRecord,
	ingest_jobs: IngestJobRecord,
	corrections: CorrectionRecord,
	stories: StoryRecord
};

/** Fields we add on purpose beyond pb-modifications.json. */
const ADDITIONS: Record<string, string[]> = { ghosts: ['merged_into'] };
/** Fields written by the system, not by input. */
const DERIVED: Record<string, string[]> = { ghosts: ['status'] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const entriesOf = (s: any): Record<string, any> => (s.entries ?? s.pipe[0].entries) as Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const unwrap = (e: any): any => (e.type === 'optional' ? e.wrapped : e);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function maxOf(e: any): number | undefined {
	const inner = unwrap(e);
	const action = inner.pipe?.find((a: { type: string }) => a.type === 'max_length');
	return action?.requirement;
}

describe('schemas match pb-modifications.json', () => {
	it('covers exactly the seven ontology collections plus stories', () => {
		expect(pb.map((c) => c.name).sort()).toEqual(Object.keys(RECORDS).sort());
	});

	for (const col of pb) {
		describe(col.name, () => {
			const entries = entriesOf(RECORDS[col.name]);
			const fields = col.fields.filter((f) => !['id', 'created', 'updated'].includes(f.name));

			it('has every PocketBase field and no unexplained extras', () => {
				const expected = new Set([...fields.map((f) => f.name), ...(ADDITIONS[col.name] ?? [])]);
				const actual = new Set(Object.keys(entries).filter((k) => !['id', 'created', 'updated'].includes(k)));
				expect([...actual].sort()).toEqual([...expected].sort());
			});

			for (const f of fields) {
				if (DERIVED[col.name]?.includes(f.name)) continue;
				it(`${f.name}: required flag, select values and max length`, () => {
					const e = entries[f.name];
					expect(e, `missing ${f.name}`).toBeDefined();
					if (f.type === 'relation' || f.type === 'select' || f.type === 'text' || f.type === 'url' || f.type === 'date' || f.type === 'number' || f.type === 'json') {
						expect(e.type === 'optional', `${f.name} optional`).toBe(!f.required);
					}
					if (f.type === 'select') {
						// Multi-selects are arrays of the picklist.
						const inner = unwrap(e);
						const options = inner.type === 'array' ? inner.item.options : inner.options;
						expect([...options].sort()).toEqual([...(f.values ?? [])].sort());
					}
					if (f.type === 'text' && f.max) expect(maxOf(e)).toBe(f.max);
				});
			}
		});
	}

	it('ghost Input rejects a hand-typed status', () => {
		const r = v.safeParse(GhostInput, {
			kind: 'worker', district: 'd1', summary: 'x', state: 'draft', status: 'resolved'
		});
		expect(r.success).toBe(false);
	});

	it('ghost status select matches the PB field', () => {
		const ghosts = pb.find((c) => c.name === 'ghosts')!;
		const status = ghosts.fields.find((f) => f.name === 'status')!;
		for (const value of status.values!) {
			const r = v.safeParse(GhostRecord, {
				id: 'a', created: '', updated: '', kind: 'worker', district: 'd', summary: 's', state: 'draft', status: value
			});
			expect(r.success, value).toBe(true);
		}
	});
});

/* ----------------------------- behaviour ----------------------------- */

const base = { article: 'art1', detail: 'Interdiction ordered', framing: 'reported_fact', kind: 'reported', state: 'published' } as const;

describe('EventInput', () => {
	it('rejects an event with neither ghost nor visit', () => {
		expect(v.safeParse(EventInput, base).success).toBe(false);
	});
	it('accepts a ghost, a visit, or both', () => {
		expect(v.safeParse(EventInput, { ...base, ghost: 'g1' }).success).toBe(true);
		expect(v.safeParse(EventInput, { ...base, visit: 'v1' }).success).toBe(true);
		expect(v.safeParse(EventInput, { ...base, ghost: 'g1', visit: 'v1' }).success).toBe(true);
	});
	it('requires an article', () => {
		const { article: _a, ...noArticle } = { ...base, ghost: 'g1' };
		expect(v.safeParse(EventInput, noArticle).success).toBe(false);
	});
	it('limits excerpts to under 15 words', () => {
		const ok = Array(14).fill('word').join(' ');
		const bad = Array(15).fill('word').join(' ');
		expect(v.safeParse(EventInput, { ...base, ghost: 'g1', excerpt: ok }).success).toBe(true);
		expect(v.safeParse(EventInput, { ...base, ghost: 'g1', excerpt: bad }).success).toBe(false);
	});
	it('keeps counts with a note', () => {
		const r = v.safeParse(EventInput, { ...base, visit: 'v1', kind: 'interdiction_ordered', count: 29, count_note: 'officials interdicted' });
		expect(r.success).toBe(true);
	});
	it('rejects a negative or fractional count', () => {
		expect(v.safeParse(EventInput, { ...base, visit: 'v1', count: -1 }).success).toBe(false);
		expect(v.safeParse(EventInput, { ...base, visit: 'v1', count: 1.5 }).success).toBe(false);
	});
});

describe('other inputs', () => {
	it('district needs a valid region', () => {
		expect(v.safeParse(DistrictInput, { name: 'Gulu', slug: 'gulu', region: 'Northern' }).success).toBe(true);
		expect(v.safeParse(DistrictInput, { name: 'Gulu', slug: 'gulu', region: 'North' }).success).toBe(false);
	});
	it('article needs a url, title, source type, mode and state', () => {
		const ok = { url: 'https://example.com/a', title: 'T', source_type: 'independent_news', ingest_mode: 'url', state: 'draft' };
		expect(v.safeParse(ArticleInput, ok).success).toBe(true);
		expect(v.safeParse(ArticleInput, { ...ok, url: 'nope' }).success).toBe(false);
	});
	it('visit needs a district, date and summary', () => {
		expect(v.safeParse(VisitInput, { district: 'd', date: '2026-06-01', summary: 's', state: 'draft' }).success).toBe(true);
		expect(v.safeParse(VisitInput, { district: 'd', date: '2026-06-01', state: 'draft' }).success).toBe(false);
	});
	it('ghost accepts roles as strings', () => {
		const r = v.safeParse(GhostInput, {
			kind: 'pupil', district: 'd', summary: 's', state: 'draft', accused_roles: ['District Education Officer']
		});
		expect(r.success).toBe(true);
	});
	it('ingest job and correction parse', () => {
		expect(v.safeParse(IngestJobInput, { mode: 'pasted', state: 'queued' }).success).toBe(true);
		expect(v.safeParse(CorrectionInput, { description: 'typo', state: 'open' }).success).toBe(true);
		expect(v.safeParse(CorrectionInput, { state: 'open' }).success).toBe(false);
	});
});

describe('stories', () => {
	const ok = { url: 'https://www.monitor.co.ug/a', title: 'T', source_type: 'independent_news', state: 'draft' };
	it('needs a url, title, source type and state; everything else is optional on a draft', () => {
		expect(v.safeParse(StoryInput, ok).success).toBe(true);
		expect(v.safeParse(StoryInput, { ...ok, url: 'nope' }).success).toBe(false);
		expect(v.safeParse(StoryInput, { ...ok, title: '' }).success).toBe(false);
	});
	it('accepts only the fixed tags and a 600-character summary', () => {
		expect(v.safeParse(StoryInput, { ...ok, tags: ['ghost_workers', 'court'] }).success).toBe(true);
		expect(v.safeParse(StoryInput, { ...ok, tags: ['guilty'] }).success).toBe(false);
		expect(v.safeParse(StoryInput, { ...ok, summary: 'x'.repeat(601) }).success).toBe(false);
	});
	it('tag select matches pb-modifications.json', () => {
		const tags = pb.find((c) => c.name === 'stories')!.fields.find((f) => f.name === 'tags')!;
		expect(tags.values).toEqual([...StoryTag.options]);
	});
});

describe('helpers', () => {
	it('counts words', () => {
		expect(wordCount('')).toBe(0);
		expect(wordCount('  a  b ')).toBe(2);
	});
	it('flags name-like roles but not titles', () => {
		expect(nameLikeRoles(['District Education Officer', 'Chief Administrative Officer', 'Hon. Someone', 'John Okello'])).toEqual([
			'Hon. Someone',
			'John Okello'
		]);
	});
});
