import * as fc from 'fast-check';
import { TAGS } from './tags.ts';

/** Shared fast-check generators for story tests. Test-only. */

const segment = fc.stringMatching(/^[a-z0-9-]{1,10}$/);
const host = fc
	.tuple(fc.stringMatching(/^[a-z][a-z0-9]{1,10}$/), fc.constantFrom('co.ug', 'com', 'org', 'ug'))
	.map(([n, tld]) => `${n}.${tld}`);
const paramKey = fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/).filter((k) => !/^(ref|share|cmpid|mc_.*|utm_.*)$/.test(k));
const paramValue = fc.stringMatching(/^[a-z0-9 ./:-]{0,8}$/);

export interface UrlParts {
	scheme: 'http' | 'https';
	host: string;
	path: string[];
	params: [string, string][];
}

export const urlParts: fc.Arbitrary<UrlParts> = fc.record({
	scheme: fc.constantFrom('http' as const, 'https' as const),
	host,
	path: fc.array(segment, { maxLength: 4 }),
	params: fc.uniqueArray(fc.tuple(paramKey, paramValue), { maxLength: 3, selector: ([k]) => k })
});

const enc = (s: string) => encodeURIComponent(s);

export function buildUrl(p: UrlParts): string {
	const q = p.params.map(([k, v]) => `${enc(k)}=${enc(v)}`).join('&');
	return `${p.scheme}://${p.host}/${p.path.join('/')}${q ? `?${q}` : ''}`;
}

/** A variant of the same link that canonicalises to the same URL. */
export const urlVariant = (p: UrlParts) =>
	fc
		.record({
			upperHost: fc.boolean(),
			defaultPort: fc.boolean(),
			trailingSlash: fc.boolean(),
			fragment: fc.option(fc.stringMatching(/^[a-z0-9]{1,6}$/), { nil: undefined }),
			tracking: fc.subarray(['utm_source=x', 'utm_campaign=y', 'fbclid=abc', 'gclid=1']),
			shuffle: fc.boolean()
		})
		.map((o) => {
			const h = o.upperHost ? p.host.toUpperCase() : p.host;
			const port = o.defaultPort ? (p.scheme === 'https' ? ':443' : ':80') : '';
			const path = `/${p.path.join('/')}${o.trailingSlash && p.path.length ? '/' : ''}`;
			const params = p.params.map(([k, v]) => `${enc(k)}=${enc(v)}`);
			if (o.shuffle) params.reverse();
			const all = [...params, ...o.tracking];
			return `${p.scheme}://${h}${port}${path}${all.length ? `?${all.join('&')}` : ''}${o.fragment ? `#${o.fragment}` : ''}`;
		});

export const tag = fc.constantFrom(...TAGS);
export const districtId = fc.constantFrom('busia', 'kisoro', 'gulu', 'kampala', 'wakiso', 'mbale');

/** A day between 2025-01-01 and 2027-06-30. */
export const isoDay = fc
	.integer({ min: 0, max: 910 })
	.map((d) => new Date(Date.UTC(2025, 0, 1 + d)).toISOString().slice(0, 10));
export const pbDate = isoDay.map((d) => `${d} 00:00:00.000Z`);

export const storyState = fc.constantFrom('draft', 'published', 'retracted');

export const publicStory = fc.record({
	id: fc.stringMatching(/^[a-z0-9]{3}$/),
	state: storyState,
	action_date: fc.oneof(pbDate, fc.constant(''), fc.constant('2026-02-30 00:00:00.000Z'), fc.constant('not a date')),
	published_at: fc.option(pbDate, { nil: '' }),
	districts: fc.array(districtId, { maxLength: 4 }),
	updated: pbDate
});

/** Summary sentences from a small vocabulary that includes guilt words and hedges. */
const words = fc.constantFrom(
	'the', 'district', 'officials', 'funds', 'were', 'missing', 'audit', 'school',
	'alleged', 'reported', 'said', 'according to',
	'guilty', 'corrupt', 'thief', 'looted', 'convicted', 'acquitted', 'sentenced', 'fraud', 'stolen'
);
export const sentence = fc.array(words, { minLength: 1, maxLength: 10 }).map((w) => w.join(' '));
export const summary = fc.array(sentence, { maxLength: 3 }).map((s) => s.map((x) => `${x}.`).join(' '));

/* ----------------------- old eight-table schema ----------------------- */

export interface GenLegacyArticle {
	id: string;
	url: string;
	outlet: string | null;
	title: string;
	published_at: string | null;
	own_summary: string;
	state: string;
}
export interface GenLegacyRelated {
	allegations: { ghost_type: string; summary: string; district: string | null }[];
	actions: { type: string; district: string | null }[];
	outcomes: { type: string; district: string | null }[];
	events: { district: string | null }[];
}

export const legacyRelated: fc.Arbitrary<GenLegacyRelated> = fc.record({
	allegations: fc.array(
		fc.record({
			ghost_type: fc.constantFrom('employee', 'student', 'teacher', 'project', 'payroll', 'other'),
			summary: fc.constantFrom('Jobs were allegedly sold.', 'Funds were reportedly diverted.', 'Land was sold.', ''),
			district: fc.option(districtId, { nil: null })
		}),
		{ maxLength: 3 }
	),
	actions: fc.array(
		fc.record({
			type: fc.constantFrom('interdiction', 'arrest_order', 'investigation', 'audit', 'suspension', 'other'),
			district: fc.option(districtId, { nil: null })
		}),
		{ maxLength: 3 }
	),
	outcomes: fc.array(
		fc.record({
			type: fc.constantFrom('charged', 'convicted', 'acquitted', 'recovered', 'report_published', 'reinstated', 'withdrawn', 'other'),
			district: fc.option(districtId, { nil: null })
		}),
		{ maxLength: 2 }
	),
	events: fc.array(fc.record({ district: fc.option(districtId, { nil: null }) }), { maxLength: 2 })
});

export const legacyArticles: fc.Arbitrary<{ articles: GenLegacyArticle[]; related: Record<string, GenLegacyRelated> }> = fc
	.uniqueArray(
		fc.record({
			url: urlParts.map(buildUrl),
			outlet: fc.option(fc.constantFrom('Daily Monitor', 'New Vision', 'The Observer'), { nil: null }),
			title: fc.constantFrom('Minister visits district', 'Officials interdicted', 'Audit ordered'),
			published_at: fc.option(fc.constantFrom('2026-06-01 00:00:00.000Z', '2026-09-15 00:00:00.000Z'), { nil: '' }),
			own_summary: fc.oneof(summary, fc.constant(''), fc.constant('x'.repeat(700))),
			state: fc.constantFrom('draft', 'published', 'retracted'),
			related: legacyRelated
		}),
		{ maxLength: 8, selector: (a) => a.url }
	)
	.map((list) => ({
		articles: list.map(({ related: _r, ...a }, i) => ({ id: `art${i}`, ...a })),
		related: Object.fromEntries(list.map((a, i) => [`art${i}`, a.related]))
	}));
