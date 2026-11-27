import type { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';
import { wireToSeed, type FixtureMeta } from './convert.ts';

/**
 * Observer: "Balaam interdicts 29 Kisoro officials over Shs 900m theft, ghost schools".
 *
 * COMPLETENESS: headline_only. This article could not be found or read, so the
 * fixture holds only what its headline states: 29 officials interdicted in
 * Kisoro, a sum of Shs 900m, and ghost schools. Nothing else is invented. The
 * URL is a placeholder that points at the outlet's home page and must be
 * replaced with the real link before this is ever published. Dates are unknown.
 *
 * The headline's word for the money is the outlet's. Our own text says
 * "alleged loss of funds".
 */
export const kisoroMeta: FixtureMeta = {
	key: 'kisoro',
	url: 'https://observer.ug/#placeholder-kisoro-article',
	outlet: 'The Observer',
	title: 'Balaam interdicts 29 Kisoro officials over Shs 900m theft, ghost schools',
	publishedAt: null,
	completeness: 'headline_only',
	district: { name: 'Kisoro', slug: 'kisoro', region: 'Western' }
};

export const kisoroWire: ExtractionWire = {
	relevant: true,
	relevance_note: 'Reports an interdiction in Kisoro linked to alleged lost funds and ghost schools.',
	article: {
		title: kisoroMeta.title,
		outlet: 'The Observer',
		published_at: null,
		own_summary: 'The minister interdicted 29 Kisoro officials over alleged lost funds and ghost schools.',
		source_type: 'independent_news'
	},
	visits: [
		{
			ref: 'v1',
			district_name: 'Kisoro',
			date: null,
			summary: 'The minister visited Kisoro and ordered a mass interdiction of district officials.'
		}
	],
	findings: [
		{
			ref: 'f1',
			kind: 'school',
			theme: null,
			visit_ref: 'v1',
			district_name: 'Kisoro',
			location: null,
			summary: 'Alleged ghost schools in the district.',
			amount_ugx: null,
			amount_note: null,
			accused_roles: []
		},
		{
			ref: 'f2',
			kind: 'other_graft',
			theme: 'alleged loss of funds',
			visit_ref: 'v1',
			district_name: 'Kisoro',
			location: null,
			summary: 'Alleged loss of about Shs 900m in public funds.',
			amount_ugx: 900_000_000,
			amount_note: 'Shs 900m, as given in the headline',
			accused_roles: []
		}
	],
	events: [
		{
			ref: 'e1',
			kind: 'reported',
			finding_ref: 'f1',
			visit_ref: null,
			date: null,
			detail: 'The headline reports ghost schools in Kisoro.',
			framing: 'reported_fact',
			excerpt: null,
			count: null,
			count_note: null
		},
		{
			ref: 'e2',
			kind: 'reported',
			finding_ref: 'f2',
			visit_ref: null,
			date: null,
			detail: 'The headline reports a loss of Shs 900m.',
			framing: 'reported_fact',
			excerpt: null,
			count: null,
			count_note: null
		},
		{
			ref: 'e3',
			kind: 'interdiction_ordered',
			finding_ref: null,
			visit_ref: 'v1',
			date: null,
			detail: 'The minister interdicted 29 Kisoro officials.',
			framing: 'reported_fact',
			excerpt: null,
			count: 29,
			count_note: 'officials interdicted'
		}
	]
};

export const kisoroSeed = wireToSeed(kisoroMeta, kisoroWire);
