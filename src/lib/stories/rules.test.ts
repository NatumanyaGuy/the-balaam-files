import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalizeUrl } from '#lib/server/ingest/url.ts';
import { isDuplicateUrl, storyPublishProblem } from '#lib/server/stories/publish.ts';
import { buildUrl, districtId, isoDay, publicStory, tag, urlParts, urlVariant } from './arbitraries.ts';
import {
	countByDistrict,
	daysBetween,
	districtStats,
	headline,
	needsDistrictReview,
	publishProblem,
	storyDate,
	visitedDistricts,
	byTimelineDate,
	chronological,
	statLine
} from './rules.ts';


describe('URL uniqueness', () => {
	it('every variant of a link canonicalises to the same URL and is a duplicate', () => {
		fc.assert(
			fc.property(
				urlParts.chain((p) => fc.tuple(fc.constant(buildUrl(p)), urlVariant(p))),
				([base, variant]) => {
					expect(canonicalizeUrl(variant)).toBe(canonicalizeUrl(base));
					expect(isDuplicateUrl(variant, [base])).toBe(true);
				}
			)
		);
	});

	it('a store keyed by canonical URL accepts each link once, whatever variants arrive', () => {
		fc.assert(
			fc.property(
				fc.uniqueArray(urlParts, { minLength: 1, maxLength: 5, selector: (p) => canonicalizeUrl(buildUrl(p)) }).chain((links) =>
					fc.tuple(fc.constant(links), fc.array(fc.oneof(...links.map((p) => urlVariant(p))), { maxLength: 15 }))
				),
				([links, arrivals]) => {
					const stored: string[] = [];
					for (const url of [...links.map(buildUrl), ...arrivals]) {
						if (!isDuplicateUrl(url, stored)) stored.push(canonicalizeUrl(url)!);
					}
					expect(stored.length).toBe(links.length);
				}
			)
		);
		// Heavy property: it can pass 5 s when the whole suite runs in parallel.
	}, 30_000);

	it('different paths are different stories', () => {
		expect(isDuplicateUrl('https://monitor.co.ug/a', ['https://monitor.co.ug/b'])).toBe(false);
		expect(isDuplicateUrl('not a url', ['not a url'])).toBe(false);
	});
});

describe('publish requires summary, district, URL and tag', () => {
	const fields = fc.record({
		url: fc.oneof(urlParts.map(buildUrl), fc.constantFrom('', 'nope', 'ftp://x.org/a')),
		summary: fc.oneof(fc.constant(''), fc.constant('   '), fc.constant('Officials were reported interdicted.')),
		districts: fc.array(districtId, { maxLength: 3 }),
		tags: fc.array(tag, { maxLength: 3 })
	});

	it('is allowed exactly when all four are present', () => {
		fc.assert(
			fc.property(fields, (s) => {
				const complete =
					/^https?:/.test(s.url) && s.summary.trim() !== '' && s.districts.length > 0 && s.tags.length > 0;
				expect(publishProblem(s) === null).toBe(complete);
				expect(storyPublishProblem(s) === null).toBe(complete);
			})
		);
	});

	it('also blocks definitive-guilt wording', () => {
		const ok = { url: 'https://a.co.ug/x', districts: ['busia'], tags: ['arrest'] };
		expect(storyPublishProblem({ ...ok, summary: 'The official is a thief.' })).toMatch(/thief/);
		expect(storyPublishProblem({ ...ok, summary: 'An officer was convicted.' })).toMatch(/convicted/);
		expect(storyPublishProblem({ ...ok, summary: 'The outlet reported that an officer was convicted.' })).toBeNull();
	});
});

describe('timeline date', () => {
	it('prefers a valid action date and falls back to the publication date', () => {
		fc.assert(
			fc.property(publicStory, (s) => {
				const action = /^\d{4}-\d{2}-\d{2}/.test(s.action_date) && s.action_date.slice(0, 10) !== '2026-02-30' ? s.action_date.slice(0, 10) : null;
				const published = s.published_at ? s.published_at.slice(0, 10) : null;
				expect(storyDate(s)).toBe(action ?? published);
			})
		);
		expect(storyDate({ action_date: '2026-06-03', published_at: '2026-06-05 00:00:00.000Z' })).toBe('2026-06-03');
		expect(storyDate({ action_date: '', published_at: '2026-06-05 00:00:00.000Z' })).toBe('2026-06-05');
		expect(storyDate({ action_date: '', published_at: '' })).toBeNull();
	});

	const orders = [
		['byTimelineDate', byTimelineDate, (a: string, b: string) => (a < b ? 1 : -1)],
		['chronological', chronological, (a: string, b: string) => (a < b ? -1 : 1)]
	] as const;
	for (const [name, cmp, dir] of orders) {
		it(`${name} is a consistent total order with undated stories last`, () => {
			fc.assert(
				fc.property(publicStory, publicStory, publicStory, (a, b, c) => {
					expect(Math.sign(cmp(a, b))).toBe(-Math.sign(cmp(b, a)) || 0);
					if (cmp(a, b) <= 0 && cmp(b, c) <= 0) expect(cmp(a, c)).toBeLessThanOrEqual(0);
					const da = storyDate(a);
					const db = storyDate(b);
					if (da && !db) expect(cmp(a, b)).toBeLessThan(0);
					if (da && db && da !== db) expect(Math.sign(cmp(a, b))).toBe(dir(da, db));
				})
			);
		});
		it(`${name} gives the same order whatever the input order`, () => {
			fc.assert(
				fc.property(fc.uniqueArray(publicStory, { maxLength: 10, selector: (s) => s.id }), (list) => {
					const once = [...list].sort(cmp).map((s) => s.id);
					const reversed = [...list].reverse().sort(cmp).map((s) => s.id);
					expect(reversed).toEqual(once);
				})
			);
		});
	}
});

describe('districts', () => {
	it('a story with several districts counts once in each', () => {
		fc.assert(
			fc.property(fc.array(publicStory, { maxLength: 15 }), (stories) => {
				const counts = countByDistrict(stories);
				const stats = districtStats(stories);
				const published = stories.filter((s) => s.state === 'published');
				for (const [d, n] of counts) {
					expect(n).toBe(published.filter((s) => (s.districts as readonly string[]).includes(d)).length);
					expect(stats[d].count).toBe(n);
				}
				const total = [...counts.values()].reduce((a, b) => a + b, 0);
				expect(total).toBe(published.reduce((a, s) => a + new Set(s.districts).size, 0));
				expect(Object.keys(stats).sort()).toEqual([...counts.keys()].sort());
				expect(visitedDistricts(stories)).toEqual([...counts.keys()].sort());
			})
		);
	});

	it('drafts and retracted stories never count or mark a district visited', () => {
		fc.assert(
			fc.property(fc.array(publicStory, { maxLength: 10 }), fc.array(districtId, { minLength: 1, maxLength: 3 }), (stories, ds) => {
				const hidden = [
					{ state: 'draft', districts: ds, published_at: '2026-06-01' },
					{ state: 'retracted', districts: ds, published_at: '2026-06-02' }
				];
				expect(districtStats([...stories, ...hidden])).toEqual(districtStats(stories));
				expect(visitedDistricts([...stories, ...hidden])).toEqual(visitedDistricts(stories));
			})
		);
	});

	it('latest date per district is the latest timeline date', () => {
		const stats = districtStats([
			{ state: 'published', districts: ['busia'], action_date: '2026-06-01', published_at: '2026-11-01' },
			{ state: 'published', districts: ['busia'], action_date: '', published_at: '2026-07-01' }
		]);
		expect(stats.busia).toEqual({ count: 2, lastPublished: '2026-07-01' });
	});

	it('headline counts districts visited, published stories and the latest update', () => {
		const h = headline(
			[
				{ state: 'published', districts: ['busia', 'gulu'], updated: '2026-11-02 10:00:00.000Z' },
				{ state: 'published', districts: ['busia'], updated: '2026-11-05 10:00:00.000Z' },
				{ state: 'draft', districts: ['kisoro'], updated: '2026-11-09 10:00:00.000Z' }
			],
			136
		);
		expect(h).toEqual({ districtsVisited: 2, ofTotal: 136, stories: 2, lastUpdated: '2026-11-05 10:00:00.000Z' });
	});

	it('describes a district in words', () => {
		const stats = districtStats([{ state: 'published', districts: ['busia'], published_at: '2026-11-22' }]);
		expect(statLine(stats.busia)).toBe('1 story, latest 22 Nov 2026');
		expect(statLine(undefined)).toBe('No stories yet');
		expect(statLine(districtStats([{ state: 'published', districts: ['gulu'], published_at: '' }]).gulu)).toBe('1 story, date unknown');
	});

	it('days between is exact across month ends', () => {
		fc.assert(
			fc.property(isoDay, isoDay, (a, b) => {
				expect(daysBetween(a, b) + daysBetween(b, a)).toBe(0);
			})
		);
		expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
		expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
	});
});

describe('one main district, or an explicit roundup', () => {
	const base = { url: 'https://a.co.ug/x', summary: 'Officials were reported interdicted.', tags: ['arrest'] };
	const some = fc.uniqueArray(districtId, { minLength: 2, maxLength: 4 });

	it('a story that is not a roundup needs exactly one district', () => {
		fc.assert(
			fc.property(some, (ds) => {
				expect(publishProblem({ ...base, districts: ds, is_roundup: false })).toMatch(/exactly one main district/);
				expect(publishProblem({ ...base, districts: [ds[0]], is_roundup: false })).toBeNull();
			})
		);
	});

	it('a roundup needs at least two districts', () => {
		fc.assert(
			fc.property(some, (ds) => {
				expect(publishProblem({ ...base, districts: ds, is_roundup: true })).toBeNull();
				expect(publishProblem({ ...base, districts: [ds[0]], is_roundup: true })).toMatch(/at least two/);
			})
		);
	});

	it('no district is still the plain "at least one district" problem', () => {
		expect(publishProblem({ ...base, districts: [], is_roundup: false })).toMatch(/at least one district/);
		expect(publishProblem({ ...base, districts: [], is_roundup: true })).toMatch(/at least one district/);
	});

	it('repeating one district does not make a roundup', () => {
		expect(publishProblem({ ...base, districts: ['busia', 'busia'], is_roundup: false })).toBeNull();
		expect(publishProblem({ ...base, districts: ['busia', 'busia'], is_roundup: true })).toMatch(/at least two/);
	});

	it('without the flag (old article migration) only "at least one" applies', () => {
		expect(publishProblem({ ...base, districts: ['busia', 'kisoro', 'gulu'] })).toBeNull();
	});

	it('lists stories that still need a main district', () => {
		expect(needsDistrictReview({ districts: ['a', 'b'] })).toBe(true);
		expect(needsDistrictReview({ districts: ['a', 'b'], is_roundup: false })).toBe(true);
		expect(needsDistrictReview({ districts: ['a', 'b'], is_roundup: true })).toBe(false);
		expect(needsDistrictReview({ districts: ['a'] })).toBe(false);
		expect(needsDistrictReview({ districts: ['a', 'a'] })).toBe(false);
		expect(needsDistrictReview({})).toBe(false);
	});

	it('counts only the districts a story counts in, never the ones it only names', () => {
		const stories = [
			{ id: '1', state: 'published' as const, action_date: '', published_at: '', updated: '', districts: ['kanungu'], mentioned_districts: ['kabale', 'kisoro'] }
		];
		expect([...countByDistrict(stories).keys()]).toEqual(['kanungu']);
		expect(Object.keys(districtStats(stories))).toEqual(['kanungu']);
	});
});
