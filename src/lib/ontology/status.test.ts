import * as fc from 'fast-check';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { EventInput } from './collections.ts';
import { EventKind, RecordState } from './enums.ts';
import { sampleSnapshot } from './sample.ts';
import {
	deriveGhostStatus,
	deriveOntology,
	hauntLevel,
	mergeGhosts,
	publicEvents,
	type ArticleFact,
	type EventFact
} from './status.ts';

const pubArticle: ArticleFact = { id: 'a1', state: 'published' };
let n = 0;
const ev = (kind: EventFact['kind'], extra: Partial<EventFact> = {}): EventFact => ({
	id: `e${++n}`,
	kind,
	ghostId: 'g1',
	articleId: 'a1',
	state: 'published',
	date: null,
	...extra
});
const status = (events: EventFact[], articles: ArticleFact[] = [pubArticle]) =>
	deriveGhostStatus('g1', events, articles);

describe('deriveGhostStatus: examples', () => {
	it('a ghost with no counted events is reported and haunting', () => {
		expect(status([])).toMatchObject({ phase: 'haunting', stage: 'reported', counted: 0, asOf: null });
	});
	it('reported event keeps stage reported', () => {
		expect(status([ev('reported')]).stage).toBe('reported');
	});
	it.each(['directive', 'interdiction_ordered', 'arrest_ordered'] as const)('%s gives action_ordered', (k) => {
		expect(status([ev(k)])).toMatchObject({ stage: 'action_ordered', phase: 'haunting' });
	});
	it('investigation outranks an order', () => {
		expect(status([ev('interdiction_ordered'), ev('investigation')]).stage).toBe('investigating');
	});
	it('charged outranks investigation and stays haunting', () => {
		expect(status([ev('investigation'), ev('charged')])).toMatchObject({ stage: 'charged', phase: 'haunting' });
	});
	it.each(['convicted', 'acquitted', 'recovered'] as const)('%s lays the ghost to rest', (k) => {
		expect(status([ev('reported'), ev(k)])).toMatchObject({ stage: 'resolved', phase: 'laid_to_rest' });
	});
	it('convicted plus acquitted is disputed and haunting', () => {
		expect(status([ev('convicted'), ev('acquitted')])).toMatchObject({ stage: 'disputed', phase: 'haunting' });
	});
	it('a rebuttal with no outcome sets stage disputed', () => {
		expect(status([ev('reported'), ev('disputed')])).toMatchObject({
			stage: 'disputed', phase: 'haunting', isDisputed: true
		});
	});
	it('with an outcome, the outcome wins and isDisputed stays', () => {
		expect(status([ev('disputed'), ev('recovered')])).toMatchObject({
			stage: 'resolved', phase: 'laid_to_rest', isDisputed: true
		});
	});
	it('lifted cancels earlier orders only', () => {
		const s = status([
			ev('interdiction_ordered', { date: '2026-06-01' }),
			ev('lifted', { date: '2026-06-10' })
		]);
		expect(s).toMatchObject({ stage: 'reported', phase: 'haunting', wasLifted: true });
	});
	it('lifted does not cancel a later order', () => {
		const s = status([
			ev('lifted', { date: '2026-06-10' }),
			ev('arrest_ordered', { date: '2026-06-20' })
		]);
		expect(s).toMatchObject({ stage: 'action_ordered', wasLifted: true });
	});
	it('an undated lifted cancels every order', () => {
		expect(status([ev('directive', { date: '2026-06-01' }), ev('lifted')]).stage).toBe('reported');
	});
	it('lifted does not cancel an investigation', () => {
		expect(status([ev('investigation', { date: '2026-06-01' }), ev('lifted', { date: '2026-06-10' })]).stage).toBe('investigating');
	});
	it('no_update changes nothing but asOf', () => {
		const s = status([ev('interdiction_ordered', { date: '2026-06-01' }), ev('no_update', { date: '2026-09-01' })]);
		expect(s).toMatchObject({ stage: 'action_ordered', phase: 'haunting', asOf: '2026-09-01' });
	});
	it('ignores draft events and events with an unpublished article', () => {
		expect(status([ev('convicted', { state: 'draft' })]).phase).toBe('haunting');
		expect(status([ev('convicted')], [{ id: 'a1', state: 'draft' }]).phase).toBe('haunting');
		expect(status([ev('convicted')], [{ id: 'a1', state: 'retracted' }]).phase).toBe('haunting');
		expect(status([ev('convicted')], []).phase).toBe('haunting');
	});
	it('ignores events of other ghosts and visit-level events', () => {
		expect(status([ev('convicted', { ghostId: 'g2' }), ev('convicted', { ghostId: null, visitId: 'v1' })]).phase).toBe('haunting');
	});
});

describe('deriveOntology', () => {
	it('tallies haunting ghosts per district and skips merged or unpublished ghosts', () => {
		const out = deriveOntology({
			articles: [pubArticle],
			events: [ev('recovered', { ghostId: 'g2' })],
			ghosts: [
				{ id: 'g1', districtSlug: 'busia', state: 'published' },
				{ id: 'g2', districtSlug: 'busia', state: 'published' },
				{ id: 'g3', districtSlug: 'busia', state: 'draft' },
				{ id: 'g4', districtSlug: 'busia', state: 'published', mergedInto: 'g1' }
			]
		});
		expect(out.districtTally.get('busia')).toEqual({ haunting: 1, laid_to_rest: 1 });
		expect(out.districtLevel.busia).toBe(1);
	});
	it('level bands', () => {
		expect([0, 1, 2, 3, 4].map((haunting) => hauntLevel({ haunting, laid_to_rest: 0 }))).toEqual([0, 1, 2, 2, 3]);
		expect(hauntLevel({ haunting: 0, laid_to_rest: 9 })).toBe(0);
	});
});

describe('sample data', () => {
	it('gives each sample district its expected haunt level', () => {
		expect(deriveOntology(sampleSnapshot).districtLevel).toEqual({
			gulu: 2,
			masaka: 1,
			mbale: 0,
			kasese: 3,
			arua: 1
		});
	});
});

/* ------------------------------ properties ------------------------------ */

const kind = fc.constantFrom(...EventKind.options);
const state = fc.constantFrom(...RecordState.options);
const dateArb = fc.option(
	fc.integer({ min: 0, max: 400 }).map((d) => new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10)),
	{ nil: null }
);
const eventArb = fc.record({
	id: fc.uuid(),
	kind,
	ghostId: fc.option(fc.constantFrom('g1', 'g2'), { nil: null }),
	visitId: fc.option(fc.constantFrom('v1', 'v2'), { nil: null }),
	articleId: fc.constantFrom('a1', 'a2', 'a3', 'a4'),
	date: dateArb,
	state
});
const eventsArb = fc.array(eventArb, { maxLength: 25 }).map((list) =>
	// unique ids so merging can be checked by id
	list.map((e, i) => ({ ...e, id: `${e.id}-${i}` }))
);
const articlesArb = fc.array(
	fc.record({ id: fc.constantFrom('a1', 'a2', 'a3', 'a4'), state }),
	{ maxLength: 6 }
);

describe('properties', () => {
	it('1. every public event has a published article', () => {
		fc.assert(
			fc.property(eventsArb, articlesArb, (events, articles) => {
				const published = new Set(articles.filter((a) => a.state === 'published').map((a) => a.id));
				for (const e of publicEvents(events, articles)) {
					expect(e.state).toBe('published');
					expect(published.has(e.articleId)).toBe(true);
				}
			})
		);
	});

	it('2. every valid event belongs to a ghost or a visit, and orphans never affect status', () => {
		fc.assert(
			fc.property(
				fc.record({
					kind,
					ghost: fc.option(fc.constant('g1'), { nil: undefined }),
					visit: fc.option(fc.constant('v1'), { nil: undefined }),
					article: fc.constant('a1'),
					detail: fc.constant('Something was reported'),
					framing: fc.constant('reported_fact' as const),
					state: fc.constant('published' as const)
				}),
				(input) => {
					const ok = v.safeParse(EventInput, input).success;
					expect(ok).toBe(Boolean(input.ghost || input.visit));
				}
			)
		);
		fc.assert(
			fc.property(eventsArb, articlesArb, kind, (events, articles, k) => {
				const orphan: EventFact = { id: 'orphan', kind: k, ghostId: null, visitId: null, articleId: 'a1', state: 'published', date: null };
				const withArticles = [...articles, pubArticle];
				expect(publicEvents([orphan], withArticles)).toEqual([]);
				expect(deriveGhostStatus('g1', [...events, orphan], withArticles)).toEqual(
					deriveGhostStatus('g1', events, withArticles)
				);
			})
		);
	});

	it('3. status does not depend on insertion order', () => {
		fc.assert(
			fc.property(eventsArb, articlesArb, fc.integer(), (events, articles, seed) => {
				const shuffled = fc.sample(fc.shuffledSubarray(events, { minLength: events.length, maxLength: events.length }), {
					seed,
					numRuns: 1
				})[0];
				expect(deriveGhostStatus('g1', shuffled, articles)).toEqual(deriveGhostStatus('g1', events, articles));
				expect(deriveGhostStatus('g1', [...events].reverse(), articles)).toEqual(
					deriveGhostStatus('g1', events, articles)
				);
			})
		);
	});

	it('4. adding an outcome event never moves a ghost back to reported', () => {
		fc.assert(
			fc.property(eventsArb, articlesArb, fc.constantFrom('convicted', 'acquitted', 'recovered' as const), dateArb, (events, articles, k, date) => {
				const withArticles = [...articles, pubArticle];
				const outcome: EventFact = { id: 'outcome', kind: k, ghostId: 'g1', articleId: 'a1', state: 'published', date };
				const after = deriveGhostStatus('g1', [...events, outcome], withArticles);
				expect(after.stage).not.toBe('reported');
				// resolved, or disputed when convicted and acquitted both stand
				expect(['resolved', 'disputed']).toContain(after.stage);
				expect(after.phase).toBe(after.stage === 'resolved' ? 'laid_to_rest' : 'haunting');
			})
		);
	});

	it('5. merging duplicates keeps every event', () => {
		fc.assert(
			fc.property(eventsArb, articlesArb, (events, articles) => {
				const merged = mergeGhosts('g1', 'g2', events);
				expect(merged.events.map((e) => e.id)).toEqual(events.map((e) => e.id));
				expect(merged.events.some((e) => e.ghostId === 'g2')).toBe(false);
				// events that were not the duplicate's are untouched
				events.forEach((e, i) => {
					if (e.ghostId !== 'g2') expect(merged.events[i]).toEqual(e);
				});
				expect(merged.moved.sort()).toEqual(events.filter((e) => e.ghostId === 'g2').map((e) => e.id).sort());
				// the survivor's status equals the status over the union of both ghosts' events
				const union = events
					.filter((e) => e.ghostId === 'g1' || e.ghostId === 'g2')
					.map((e) => ({ ...e, ghostId: 'g1' }));
				expect(deriveGhostStatus('g1', merged.events, articles)).toEqual(deriveGhostStatus('g1', union, articles));
			})
		);
	});

	it('merging a ghost into itself throws', () => {
		expect(() => mergeGhosts('g1', 'g1', [])).toThrow();
	});
});
