import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalizeUrl } from '#lib/server/ingest/url.ts';
import { VERDICT, VERDICT_FOR_OUTCOMES } from '#lib/server/review/wording.ts';
import { storyPublishProblem, summaryErrors } from '#lib/server/stories/publish.ts';
import { buildUrl, districtId, legacyArticles, pbDate, summary, tag, urlParts, urlVariant } from './arbitraries.ts';
import { legacyActionDate, migrateArticles } from './legacy.ts';
import { dayOf, needsDistrictReview, publishProblem } from './rules.ts';
import { TAGS } from './tags.ts';

/** pb/pb_hooks/stories.js mirrors the TypeScript rules. These tests run both on the same inputs. */
const require = createRequire(import.meta.url);
const js = require(resolve(import.meta.dirname, '../../../../pb/pb_hooks/stories.js')) as {
	TAGS: string[];
	VERDICT: string[];
	VERDICT_FOR_OUTCOMES: string[];
	canonicalUrl: (u: string) => string | null;
	publishProblem: (s: object) => string | null;
	needsDistrictReview: (s: object) => boolean;
	summaryWordingProblem: (s: string) => string | null;
	storyProblem: (s: object) => string | null;
	migrateArticles: typeof migrateArticles;
	legacyActionDate: typeof legacyActionDate;
};

describe('pb_hooks/stories.js matches the TypeScript rules', () => {
	it('uses the same tags and word lists', () => {
		expect(js.TAGS).toEqual([...TAGS]);
		expect(js.VERDICT).toEqual(VERDICT);
		expect(js.VERDICT_FOR_OUTCOMES).toEqual(VERDICT_FOR_OUTCOMES);
	});

	it('canonicalises article links the same way', () => {
		fc.assert(
			fc.property(
				urlParts.chain((p) => fc.tuple(fc.constant(buildUrl(p)), urlVariant(p))),
				([base, variant]) => {
					expect(js.canonicalUrl(base)).toBe(canonicalizeUrl(base));
					expect(js.canonicalUrl(variant)).toBe(canonicalizeUrl(variant));
					// Idempotent on what the app stores.
					expect(js.canonicalUrl(canonicalizeUrl(base)!)).toBe(canonicalizeUrl(base));
				}
			)
		);
		for (const bad of ['', 'nope', 'ftp://x.org/a', 'mailto:a@b.c', 'http://']) {
			expect(js.canonicalUrl(bad), bad).toBeNull();
			expect(canonicalizeUrl(bad), bad).toBeNull();
		}
	});

	it('agrees on the publish rule', () => {
		fc.assert(
			fc.property(
				fc.record({
					url: fc.oneof(urlParts.map(buildUrl), fc.constantFrom('', 'nope', 'ftp://x.org/a')),
					summary: fc.oneof(summary, fc.constantFrom('', '  ')),
					districts: fc.array(districtId, { maxLength: 3 }),
					is_roundup: fc.constantFrom(true, false, undefined),
					tags: fc.array(tag, { maxLength: 2 })
				}),
				(s) => {
					expect(js.publishProblem(s)).toBe(publishProblem(s));
					expect(js.needsDistrictReview(s)).toBe(needsDistrictReview(s));
					expect(js.storyProblem({ ...s, state: 'published' }) === null).toBe(storyPublishProblem(s) === null);
					expect(js.storyProblem({ ...s, state: 'draft' })).toBeNull();
				}
			)
		);
	});

	it('agrees on summary wording', () => {
		fc.assert(
			fc.property(summary, (s) => {
				expect(js.summaryWordingProblem(s) === null).toBe(summaryErrors(s).length === 0);
			})
		);
	});

	it('picks the same legacy action date, the earliest valid linked date', () => {
		const date = fc.oneof(pbDate, fc.constant(''), fc.constant('2026-02-30'), fc.constant('soon'));
		fc.assert(
			fc.property(
				fc.record({
					actions: fc.array(fc.record({ announced_on: date }), { maxLength: 3 }),
					outcomes: fc.array(fc.record({ action_announced_on: date }), { maxLength: 2 }),
					events: fc.array(fc.record({ date }), { maxLength: 3 })
				}),
				(related) => {
					const ts = legacyActionDate(related);
					expect(js.legacyActionDate(related)).toBe(ts);
					const valid = [...related.actions.map((a) => a.announced_on), ...related.outcomes.map((o) => o.action_announced_on), ...related.events.map((e) => e.date)]
						.map((d) => dayOf(d))
						.filter((d): d is string => d !== null)
						.sort();
					expect(ts).toBe(valid[0] ?? '');
				}
			)
		);
	});

	it('maps old articles to the same stories', () => {
		fc.assert(
			fc.property(legacyArticles, ({ articles, related }) => {
				expect(js.migrateArticles(articles, related)).toEqual(migrateArticles(articles, related));
			})
		);
	});
});
