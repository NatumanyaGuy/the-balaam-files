import * as v from 'valibot';

/**
 * Shared vocabularies for the ontology. They mirror the select fields in
 * pb-modifications.json (a test checks they have not drifted), and the LLM
 * extraction schema reuses them.
 */

/** Literal kinds each get their own record. other_graft is grouped by theme per visit. */
export const GhostKind = v.picklist([
	'worker',
	'pupil',
	'teacher',
	'school',
	'project',
	'payroll',
	'other_graft'
]);
export type GhostKind = v.InferOutput<typeof GhostKind>;

export const EventKind = v.picklist([
	'reported',
	'disputed',
	'directive',
	'interdiction_ordered',
	'arrest_ordered',
	'investigation',
	'charged',
	'convicted',
	'acquitted',
	'recovered',
	'lifted',
	'no_update'
]);
export type EventKind = v.InferOutput<typeof EventKind>;

export const Framing = v.picklist(['reported_fact', 'quoted_allegation', 'official_statement']);
export type Framing = v.InferOutput<typeof Framing>;

export const RecordState = v.picklist(['draft', 'published', 'retracted']);
export type RecordState = v.InferOutput<typeof RecordState>;

export const Region = v.picklist(['Central', 'Eastern', 'Northern', 'Western']);
export type Region = v.InferOutput<typeof Region>;

export const SourceType = v.picklist(['independent_news', 'ministry', 'syndicated', 'opinion_analysis']);
export type SourceType = v.InferOutput<typeof SourceType>;

export const IngestMode = v.picklist(['url', 'pasted']);
export type IngestMode = v.InferOutput<typeof IngestMode>;

export const JobState = v.picklist([
	'queued',
	'fetched',
	'extracted',
	'in_review',
	'published',
	'rejected',
	'failed'
]);
export type JobState = v.InferOutput<typeof JobState>;

export const CorrectionState = v.picklist(['open', 'applied', 'rejected']);
export type CorrectionState = v.InferOutput<typeof CorrectionState>;

export const TargetCollection = v.picklist(['articles', 'visits', 'ghosts', 'events', 'stories']);
export type TargetCollection = v.InferOutput<typeof TargetCollection>;

/** Stored in ghosts.status (a cache of the derived stage). */
export const Stage = v.picklist([
	'reported',
	'action_ordered',
	'investigating',
	'charged',
	'resolved',
	'disputed'
]);
export type Stage = v.InferOutput<typeof Stage>;

/** The headline: still haunting, or laid to rest by a reported outcome. */
export const Phase = v.picklist(['haunting', 'laid_to_rest']);
export type Phase = v.InferOutput<typeof Phase>;

/** Event kinds that count as outcomes. */
export const OUTCOME_KINDS: ReadonlySet<EventKind> = new Set(['convicted', 'acquitted', 'recovered']);

/** Event kinds that can later be cancelled by a `lifted` event. */
export const ORDER_KINDS: ReadonlySet<EventKind> = new Set([
	'directive',
	'interdiction_ordered',
	'arrest_ordered'
]);

export const GHOST_KIND_LABELS: Record<GhostKind, string> = {
	worker: 'Ghost worker',
	pupil: 'Ghost pupil',
	teacher: 'Ghost teacher',
	school: 'Ghost school',
	project: 'Ghost project',
	payroll: 'Ghost payroll',
	other_graft: 'Other alleged irregularity'
};

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
	reported: 'Reported',
	disputed: 'Disputed',
	directive: 'Directive issued',
	interdiction_ordered: 'Interdiction ordered',
	arrest_ordered: 'Arrest ordered',
	investigation: 'Investigation reported',
	charged: 'Charges reported',
	convicted: 'Conviction reported',
	acquitted: 'Acquittal reported',
	recovered: 'Funds reported recovered',
	lifted: 'Order lifted',
	no_update: 'No update reported'
};

export const FRAMING_LABELS: Record<Framing, string> = {
	reported_fact: 'Reported by the outlet',
	quoted_allegation: 'Quoted allegation',
	official_statement: 'Official statement'
};
