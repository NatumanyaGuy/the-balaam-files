import * as v from 'valibot';
import { EventKind, Framing, GhostKind, SourceType } from '#lib/ontology/enums.ts';

/**
 * The shape the model must return ("wire" schema): one article, the visits it
 * describes, the findings (ghost candidates) and the events.
 *
 * It is deliberately plain (strings, numbers, booleans, enums, arrays, nullable)
 * because Groq's strict structured output supports only a JSON-schema subset:
 * every field is required and optional values are nullable. Stricter rules
 * (dates, excerpt length, grouping, reference integrity) are checked afterwards
 * in validateExtraction().
 *
 * `ref` values are local labels like "v1", "f2" or "e3" that tie records
 * together inside one article. They are not database ids.
 *
 * GROUPING RULE
 *  - Literal ghosts (worker, pupil, teacher, school, project, payroll) each
 *    get their own finding.
 *  - Everything else is `other_graft`, grouped by THEME per visit (for example
 *    "jobs for bribes", "land sales", "misused funds"). Never one finding per
 *    sentence.
 *  - Accused parties are ROLES ("District Education Officer"), never names.
 *  - Visit-level counts (for example 29 interdicted) are events with count and
 *    count_note, attached to the visit.
 */

const Article = v.object({
	title: v.string(),
	outlet: v.nullable(v.string()),
	/** YYYY-MM-DD or null. */
	published_at: v.nullable(v.string()),
	/** The extractor's own words. Never copied from the article. */
	own_summary: v.string(),
	source_type: SourceType
});

const Visit = v.object({
	ref: v.string(),
	/** District name as the article writes it. */
	district_name: v.nullable(v.string()),
	/** YYYY-MM-DD or null. */
	date: v.nullable(v.string()),
	/** The extractor's own words. */
	summary: v.string()
});

const Finding = v.object({
	ref: v.string(),
	kind: GhostKind,
	/** Required for other_graft (for example "jobs for bribes"). Null for literal kinds. */
	theme: v.nullable(v.string()),
	visit_ref: v.nullable(v.string()),
	district_name: v.nullable(v.string()),
	location: v.nullable(v.string()),
	/** The extractor's own words. */
	summary: v.string(),
	amount_ugx: v.nullable(v.number()),
	amount_note: v.nullable(v.string()),
	/** Role titles only, for example "District Education Officer". Never personal names. */
	accused_roles: v.array(v.string())
});

const Event = v.object({
	ref: v.string(),
	kind: EventKind,
	/** An event belongs to a finding, a visit, or both. Never neither. */
	finding_ref: v.nullable(v.string()),
	visit_ref: v.nullable(v.string()),
	date: v.nullable(v.string()),
	/** The extractor's own words. */
	detail: v.string(),
	framing: Framing,
	/** A verbatim quote of fewer than 15 words from the article, or null. */
	excerpt: v.nullable(v.string()),
	/** A count stated by this article (for example 29 interdicted), or null. */
	count: v.nullable(v.number()),
	count_note: v.nullable(v.string())
});

export const ExtractionWire = v.object({
	/** True only if the article reports allegations of corruption or actions by the Ministry of Local Government. */
	relevant: v.boolean(),
	relevance_note: v.string(),
	article: Article,
	visits: v.array(Visit),
	findings: v.array(Finding),
	events: v.array(Event)
});
export type ExtractionWire = v.InferOutput<typeof ExtractionWire>;

export type WireArticle = v.InferOutput<typeof Article>;
export type WireVisit = v.InferOutput<typeof Visit>;
export type WireFinding = v.InferOutput<typeof Finding>;
export type WireEvent = v.InferOutput<typeof Event>;
