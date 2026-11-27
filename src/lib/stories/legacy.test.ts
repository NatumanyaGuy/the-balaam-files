import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildUrl, legacyArticles, urlParts } from './arbitraries.ts';
import { legacyTags, migrateArticles, trimSummary, unmigrate } from './legacy.ts';

describe('legacy migration', () => {
	it('makes exactly one story per article and loses none', () => {
		fc.assert(
			fc.property(legacyArticles, ({ articles, related }) => {
				const stories = migrateArticles(articles, related);
				expect(stories.length).toBe(articles.length);
				expect(stories.map((s) => s.legacy_id)).toEqual(articles.map((a) => a.id));
				expect(new Set(stories.map((s) => s.url)).size).toBe(stories.length);
				for (const s of stories) expect(s.summary.length).toBeLessThanOrEqual(600);
			})
		);
	});

	it('never publishes a story that would fail the publish rule', () => {
		fc.assert(
			fc.property(legacyArticles, ({ articles, related }) => {
				for (const s of migrateArticles(articles, related)) {
					if (s.state !== 'published') continue;
					expect(s.summary.trim()).not.toBe('');
					expect(s.districts.length).toBeGreaterThan(0);
					expect(s.tags.length).toBeGreaterThan(0);
				}
			})
		);
	});

	it('up then down restores the stories that existed before', () => {
		fc.assert(
			fc.property(
				legacyArticles,
				fc.array(fc.record({ url: urlParts.map(buildUrl), legacy_id: fc.constant('') }), { maxLength: 4 }),
				({ articles, related }, existing) => {
					const after = [...existing, ...migrateArticles(articles, related)];
					expect(unmigrate(after)).toEqual(existing);
				}
			)
		);
	});

	it('maps old kinds to tags', () => {
		expect(
			legacyTags({
				allegations: [
					{ ghost_type: 'teacher' },
					{ ghost_type: 'student' },
					{ ghost_type: 'other', summary: 'Officials allegedly took bribes for jobs.' }
				],
				actions: [{ type: 'suspension' }, { type: 'audit' }],
				outcomes: [{ type: 'acquitted' }, { type: 'recovered' }]
			})
		).toEqual(['ghost_workers', 'ghost_pupils', 'bribery_jobs', 'interdiction', 'investigation', 'court']);
		expect(legacyTags({ allegations: [{ ghost_type: 'other', summary: 'Land was sold.' }] })).toEqual([]);
	});

	it('trims long summaries to 600 characters', () => {
		const long = `${'A sentence about the visit. '.repeat(30)}`;
		const t = trimSummary(long);
		expect(t.length).toBeLessThanOrEqual(600);
		expect(t.endsWith('.')).toBe(true);
	});
});
