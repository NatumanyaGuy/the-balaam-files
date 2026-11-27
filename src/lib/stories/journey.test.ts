import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { districtId, isoDay } from './arbitraries.ts';
import { buildJourney, firstStopFor, stopIndex, trailAt } from './journey.ts';
import { dayOf, storyDate } from './rules.ts';

type S = { id: string; state: string; action_date: string; published_at: string; updated: string; districts: string[] };

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const story = fc.record({
	state: fc.constantFrom('published', 'published', 'published', 'draft', 'retracted'),
	action_date: fc.oneof(isoDay, fc.constant(''), fc.constant('2026-02-30')),
	published_at: fc.oneof(isoDay, fc.constant('')),
	updated: isoDay,
	districts: fc.uniqueArray(districtId, { minLength: 1, maxLength: 3 })
});
const stories = fc.array(story, { maxLength: 25 }).map((xs) => xs.map((s, i): S => ({ ...s, id: `s${i}` })));

const one = (id: string, day: string, districts = ['gulu'], extra: Partial<S> = {}): S => ({
	id,
	state: 'published',
	action_date: day,
	published_at: '',
	updated: '2026-01-01',
	districts,
	...extra
});

describe('buildJourney', () => {
	it('puts every dated published story in exactly one stop and counts the undated ones', () => {
		fc.assert(
			fc.property(stories, (xs) => {
				const { stops, undated } = buildJourney(xs);
				const placed = stops.flatMap((s) => s.stories.map((x) => x.id));
				const expected = xs.filter((s) => s.state === 'published' && storyDate(s)).map((s) => s.id);
				expect(placed.sort()).toEqual(expected.sort());
				expect(undated).toBe(xs.filter((s) => s.state === 'published' && !storyDate(s)).length);
			})
		);
	});

	it('orders stops by first day and gives each a unique id', () => {
		fc.assert(
			fc.property(stories, (xs) => {
				const { stops } = buildJourney(xs);
				for (let i = 1; i < stops.length; i++) expect(stops[i - 1].firstDay <= stops[i].firstDay).toBe(true);
				expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
				for (const s of stops) {
					expect(s.firstDay <= s.lastDay).toBe(true);
					for (const x of s.stories) expect([...new Set(x.districts)].sort()).toEqual(s.districts);
				}
			})
		);
	});

	it('does not depend on the order the stories arrive in', () => {
		fc.assert(
			fc.property(stories, (xs) => {
				const a = buildJourney(xs);
				const b = buildJourney([...xs].reverse());
				expect(b.stops.map((s) => [s.id, s.stories.map((x) => x.id)])).toEqual(a.stops.map((s) => [s.id, s.stories.map((x) => x.id)]));
			})
		);
	});

	it('merges stories about one district up to 3 days apart, and splits at 4 or more', () => {
		fc.assert(
			fc.property(isoDay, fc.integer({ min: 0, max: 12 }), (day, gap) => {
				const { stops } = buildJourney([one('a', day), one('b', addDays(day, gap))]);
				expect(stops.length).toBe(gap <= 3 ? 1 : 2);
			})
		);
	});

	it('keeps a roundup as its own stop, apart from single-district stories on the same days', () => {
		const { stops } = buildJourney([one('a', '2026-11-01', ['kabale']), one('r', '2026-11-01', ['kabale', 'kisoro']), one('b', '2026-11-02', ['kisoro'])]);
		expect(stops.map((s) => s.districts)).toEqual([['kabale'], ['kabale', 'kisoro'], ['kisoro']]);
		const merged = buildJourney([one('r1', '2026-11-01', ['kisoro', 'kabale']), one('r2', '2026-11-03', ['kabale', 'kisoro'])]);
		expect(merged.stops.length).toBe(1);
	});

	it('a later visit to the same district is a new stop', () => {
		const { stops } = buildJourney([one('a', '2026-01-10'), one('b', '2026-06-10'), one('c', '2026-06-11')]);
		expect(stops.map((s) => s.stories.map((x) => x.id))).toEqual([['a'], ['b', 'c']]);
		expect(stops[1].id).toBe('2026-06-10-gulu');
	});

	it('labels a stop "from publication" only when no story in it gives an action date', () => {
		const pub = one('p', '', ['gulu'], { published_at: '2026-03-01' });
		expect(buildJourney([pub]).stops[0].dateBasis).toBe('publication');
		expect(buildJourney([pub, one('a', '2026-03-02')]).stops[0].dateBasis).toBe('action');
		expect(dayOf(buildJourney([pub]).stops[0].firstDay)).toBe('2026-03-01');
	});

	it('ignores drafts and retracted stories entirely', () => {
		const { stops, undated } = buildJourney([one('d', '2026-01-01', ['gulu'], { state: 'draft' }), one('r', '', ['gulu'], { state: 'retracted' })]);
		expect(stops).toEqual([]);
		expect(undated).toBe(0);
	});
});

describe('trail', () => {
	it('never lists a district as both passed and current, and passed comes only from earlier stops', () => {
		fc.assert(
			fc.property(stories, fc.nat(), (xs, n) => {
				const { stops } = buildJourney(xs);
				if (stops.length === 0) return;
				const i = n % stops.length;
				const { passed, current } = trailAt(stops, i);
				expect(current).toEqual(stops[i].districts);
				for (const d of passed) {
					expect(current.includes(d)).toBe(false);
					expect(stops.slice(0, i).some((s) => s.districts.includes(d))).toBe(true);
				}
				const earlier = new Set(stops.slice(0, i).flatMap((s) => s.districts));
				for (const d of earlier) expect(passed.includes(d) || current.includes(d)).toBe(true);
			})
		);
	});

	it('is empty past the end', () => {
		expect(trailAt([], 0)).toEqual({ passed: [], current: [] });
	});

	it('finds stops by id and district', () => {
		const stops = [{ id: 'a', districts: ['gulu'] }, { id: 'b', districts: ['kabale', 'kisoro'] }];
		expect(stopIndex(stops, 'b')).toBe(1);
		expect(stopIndex(stops, 'nope')).toBe(0);
		expect(stopIndex(stops, null)).toBe(0);
		expect(firstStopFor(stops, 'kisoro')).toBe(1);
		expect(firstStopFor(stops, 'mbale')).toBe(-1);
	});
});
