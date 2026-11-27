import type { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';
import { wireToSeed, type FixtureMeta } from './convert.ts';

/**
 * Monitor: "Balaam uncovers ghost pupils, orders arrests in Busia graft crackdown".
 *
 * COMPLETENESS: snippet_only. The only readable copy was a syndicated MSN page
 * whose body could not be fetched. This fixture records only what the public
 * search snippets of that page state. Dates are unknown ("on Wednesday"), so the
 * visit date is null in the extraction. The arrested officials' names are
 * deliberately NOT stored: accused parties are roles only.
 *
 * Own words throughout. The one excerpt is nine words, taken from the snippet.
 */
export const busiaMeta: FixtureMeta = {
	key: 'busia',
	url: 'https://www.msn.com/en-xl/news/news/balaam-uncovers-ghost-pupils-orders-arrests-in-busia-graft-crackdown/ar-AA2cW6jI',
	outlet: 'The Monitor (via MSN)',
	title: 'Balaam uncovers ghost pupils, orders arrests in Busia graft crackdown',
	publishedAt: null,
	completeness: 'snippet_only',
	district: { name: 'Busia', slug: 'busia', region: 'Eastern' }
};

/** The only text the excerpt can be checked against. A short phrase, not article text. */
export const busiaVerifiableText = 'uncovering discrepancies in pupil enrolment figures in primary schools';

export const busiaWire: ExtractionWire = {
	relevant: true,
	relevance_note: 'Reports a ministerial visit to Busia with alleged ghost pupils and ordered arrests.',
	article: {
		title: busiaMeta.title,
		outlet: 'The Monitor',
		published_at: null,
		own_summary: 'The minister led an anti-graft campaign in Busia and ordered arrests of district staff.',
		source_type: 'syndicated'
	},
	visits: [
		{
			ref: 'v1',
			district_name: 'Busia',
			date: null,
			summary: 'The minister held an anti-graft campaign visit in Busia on a Wednesday.'
		}
	],
	findings: [
		{
			ref: 'f1',
			kind: 'pupil',
			theme: null,
			visit_ref: 'v1',
			district_name: 'Busia',
			location: 'Primary schools',
			summary: 'Reported mismatch between pupil enrolment figures and pupils found in primary schools.',
			amount_ugx: null,
			amount_note: null,
			accused_roles: []
		},
		{
			ref: 'f2',
			kind: 'other_graft',
			theme: 'alleged corruption in district departments',
			visit_ref: 'v1',
			district_name: 'Busia',
			location: null,
			summary: 'Alleged corruption in the procurement, medical and community services departments.',
			amount_ugx: null,
			amount_note: null,
			accused_roles: [
				'Deputy Town Clerk',
				'District procurement department staff',
				'District medical department staff',
				'District community services department staff'
			]
		}
	],
	events: [
		{
			ref: 'e1',
			kind: 'reported',
			finding_ref: 'f1',
			visit_ref: 'v1',
			date: null,
			detail: 'The minister reported discrepancies in pupil enrolment figures at the visit.',
			framing: 'quoted_allegation',
			excerpt: 'uncovering discrepancies in pupil enrolment figures in primary schools',
			count: null,
			count_note: null
		},
		{
			ref: 'e2',
			kind: 'arrest_ordered',
			finding_ref: 'f2',
			visit_ref: 'v1',
			date: null,
			detail: 'The minister ordered the arrest of a deputy town clerk and 11 district workers.',
			framing: 'reported_fact',
			excerpt: null,
			count: 12,
			count_note: 'one deputy town clerk plus 11 district workers'
		}
	]
};

export const busiaSeed = wireToSeed(busiaMeta, busiaWire);
