import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import * as fc from 'fast-check';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { EventInput, nameLikeRoles, wordCount } from './collections.ts';
import { EventKind } from './enums.ts';
import { deriveGhostStatus, type EventFact } from './status.ts';

/**
 * The PocketBase hooks cannot import TypeScript, so pb/pb_hooks/ontology.js
 * mirrors the rules. These tests run both on the same inputs.
 */
const require = createRequire(import.meta.url);
const pbRules = require(resolve(import.meta.dirname, '../../../../pb/pb_hooks/ontology.js')) as {
	deriveStatus: (events: { kind: string; date: string }[]) => {
		phase: string;
		stage: string;
		isDisputed: boolean;
		wasLifted: boolean;
		asOf: string | null;
		counted: number;
	};
	eventProblem: (app: unknown, record: FakeRecord) => string | null;
	ghostProblem: (record: FakeRecord) => string | null;
	wordCount: (s: string) => number;
};

class FakeRecord {
	id = 'r1';
	constructor(private fields: Record<string, string>) {}
	getString(k: string) {
		return this.fields[k] ?? '';
	}
	get(k: string) {
		return this.fields[k] ?? null;
	}
}

const day = fc
	.integer({ min: 0, max: 400 })
	.map((d) => new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10));
const events = fc.array(
	fc.record({
		kind: fc.constantFrom(...EventKind.options),
		date: fc.option(day, { nil: null })
	}),
	{ maxLength: 20 }
);

describe('pb_hooks/ontology.js matches the TypeScript status rules', () => {
	it('derives the same status for any set of counted events', () => {
		fc.assert(
			fc.property(events, (list) => {
				const facts: EventFact[] = list.map((e, i) => ({
					id: `e${i}`,
					kind: e.kind,
					ghostId: 'g',
					articleId: 'a',
					date: e.date,
					state: 'published'
				}));
				const ts = deriveGhostStatus('g', facts, [{ id: 'a', state: 'published' }]);
				// PocketBase stores dates as "YYYY-MM-DD 00:00:00.000Z" and returns '' for none.
				const js = pbRules.deriveStatus(list.map((e) => ({ kind: e.kind, date: e.date ? `${e.date} 00:00:00.000Z` : '' })));
				expect(js).toEqual(ts);
			})
		);
	});
});

describe('hook validation matches the schemas', () => {
	const app = {
		findRecordById: (_: string, id: string) => ({ getString: () => (id === 'pub' ? 'published' : 'draft') })
	};
	const base = { kind: 'reported', article: 'pub', detail: 'x', framing: 'reported_fact', state: 'published' };

	it('agrees on the ghost-or-visit rule', () => {
		for (const [ghost, visit] of [['', ''], ['g', ''], ['', 'v'], ['g', 'v']]) {
			const input = { ...base, ...(ghost ? { ghost } : {}), ...(visit ? { visit } : {}) };
			const schemaOk = v.safeParse(EventInput, input).success;
			const hookOk = pbRules.eventProblem(app, new FakeRecord({ ...input, ghost, visit })) === null;
			expect(hookOk, `${ghost}/${visit}`).toBe(schemaOk);
		}
	});

	it('agrees on the excerpt length limit', () => {
		for (const n of [0, 1, 14, 15, 30]) {
			const excerpt = Array(n).fill('word').join(' ');
			const schemaOk = v.safeParse(EventInput, { ...base, ghost: 'g', excerpt }).success;
			const hookOk = pbRules.eventProblem(app, new FakeRecord({ ...base, ghost: 'g', excerpt })) === null;
			expect(hookOk, `${n} words`).toBe(schemaOk);
			expect(pbRules.wordCount(excerpt)).toBe(wordCount(excerpt));
		}
	});

	it('rejects a published event whose article is not published', () => {
		const problem = pbRules.eventProblem(app, new FakeRecord({ ...base, ghost: 'g', article: 'nope' }));
		expect(problem).toMatch(/published article/);
		expect(pbRules.eventProblem(app, new FakeRecord({ ...base, ghost: 'g', article: 'nope', state: 'draft' }))).toBeNull();
	});

	it('rejects honorific-style names in accused_roles, as the TypeScript check does', () => {
		for (const role of ['Hon. Someone', 'Mr Okello', 'Dr. Jane']) {
			expect(nameLikeRoles([role])).toEqual([role]);
			expect(pbRules.ghostProblem(new FakeRecord({ accused_roles: JSON.stringify([role]) }))).toMatch(/not names/);
		}
		for (const role of ['District Education Officer', 'Town Clerk']) {
			expect(nameLikeRoles([role])).toEqual([]);
			expect(pbRules.ghostProblem(new FakeRecord({ accused_roles: JSON.stringify([role]) }))).toBeNull();
		}
	});

	it('rejects a ghost merged into itself', () => {
		expect(pbRules.ghostProblem(new FakeRecord({ merged_into: 'r1' }))).toMatch(/itself/);
	});
});
