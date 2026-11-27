import * as v from 'valibot';
import {
	CorrectionState,
	EventKind,
	Framing,
	GhostKind,
	IngestMode,
	JobState,
	RecordState,
	Region,
	SourceType,
	TargetCollection,
	Stage
} from './enums.ts';
import { StoryTag } from '#lib/stories/tags.ts';

/**
 * Valibot schemas and types for the seven PocketBase collections described in
 * pb-modifications.json. Each collection has:
 *  - a Record schema: what PocketBase returns (ids, timestamps; empty
 *    relations and dates come back as '')
 *  - an Input schema: what we send on create (no id or timestamps)
 *
 * Field limits mirror the JSON file; collections.test.ts checks they match.
 */

/** Excerpts must be shorter than this many words. Never store article text. */
export const EXCERPT_MAX_WORDS = 14;

export function wordCount(text: string): number {
	const t = text.trim();
	return t === '' ? 0 : t.split(/\s+/).length;
}

const meta = {
	id: v.string(),
	created: v.string(),
	updated: v.string()
};

const text = (max: number) => v.pipe(v.string(), v.maxLength(max));
const reqText = (max: number) => v.pipe(v.string(), v.minLength(1), v.maxLength(max));
const rel = v.pipe(v.string(), v.minLength(1));
const url = v.pipe(v.string(), v.url());
const date = v.pipe(v.string(), v.minLength(8));
const nonNegInt = v.pipe(v.number(), v.integer(), v.minValue(0));

/** Role titles of the accused (for example "District Education Officer"). Never personal names. */
export const AccusedRoles = v.pipe(v.array(reqText(120)), v.maxLength(20));

/** A short excerpt: under 15 words and at most 150 characters. */
export const Excerpt = v.pipe(
	v.string(),
	v.maxLength(150),
	v.check((s) => wordCount(s) <= EXCERPT_MAX_WORDS, `Excerpts must be under 15 words.`)
);

/* ----------------------------- districts ----------------------------- */

const districtFields = {
	name: reqText(120),
	slug: reqText(120),
	region: Region,
	geo_id: v.optional(text(80)),
	note: v.optional(text(300))
};
export const DistrictInput = v.object(districtFields);
export const DistrictRecord = v.object({ ...meta, ...districtFields });
export type DistrictInput = v.InferOutput<typeof DistrictInput>;
export type DistrictRecord = v.InferOutput<typeof DistrictRecord>;

/* ------------------------------ articles ------------------------------ */

const articleFields = {
	url,
	original_url: v.optional(url),
	outlet: v.optional(text(120)),
	title: reqText(400),
	published_at: v.optional(date),
	/** Our own words, never copied from the article. */
	own_summary: v.optional(text(700)),
	source_type: SourceType,
	ingest_mode: IngestMode,
	text_hash: v.optional(text(80)),
	state: RecordState
};
export const ArticleInput = v.object(articleFields);
export const ArticleRecord = v.object({
	...meta,
	...articleFields,
	original_url: v.optional(v.string()),
	published_at: v.optional(v.string())
});
export type ArticleInput = v.InferOutput<typeof ArticleInput>;
export type ArticleRecord = v.InferOutput<typeof ArticleRecord>;

/* ------------------------------- visits ------------------------------- */

const visitFields = {
	district: rel,
	date,
	summary: reqText(500),
	state: RecordState
};
export const VisitInput = v.object(visitFields);
export const VisitRecord = v.object({ ...meta, ...visitFields });
export type VisitInput = v.InferOutput<typeof VisitInput>;
export type VisitRecord = v.InferOutput<typeof VisitRecord>;

/* ------------------------------- ghosts ------------------------------- */

const ghostFields = {
	kind: GhostKind,
	district: rel,
	visit: v.optional(rel),
	location: v.optional(text(200)),
	summary: reqText(400),
	amount_ugx: v.optional(nonNegInt),
	amount_note: v.optional(text(200)),
	accused_roles: v.optional(AccusedRoles),
	first_reported_on: v.optional(date),
	/** Set when this ghost was merged into a duplicate (addition to pb-modifications.json). */
	merged_into: v.optional(rel),
	state: RecordState
};
/**
 * Status is derived from events and written only by the derive function. It is
 * deliberately absent from the Input schema, so a hand-typed status is rejected
 * at the boundary. The Record schema carries it as a read-only cache.
 */
export const GhostInput = v.strictObject(ghostFields);
export const GhostRecord = v.object({
	...meta,
	...ghostFields,
	status: v.optional(v.union([Stage, v.literal('')]))
});
export type GhostInput = v.InferOutput<typeof GhostInput>;
export type GhostRecord = v.InferOutput<typeof GhostRecord>;

/* ------------------------------- events ------------------------------- */

const eventFields = {
	kind: EventKind,
	ghost: v.optional(rel),
	visit: v.optional(rel),
	/** Exactly one article. */
	article: rel,
	date: v.optional(date),
	detail: reqText(500),
	framing: Framing,
	excerpt: v.optional(Excerpt),
	count: v.optional(nonNegInt),
	count_note: v.optional(text(200)),
	state: RecordState
};

const NEEDS_GHOST_OR_VISIT = 'An event must belong to a ghost, a visit, or both.';

export const EventInput = v.pipe(
	v.object(eventFields),
	v.check((e) => Boolean(e.ghost) || Boolean(e.visit), NEEDS_GHOST_OR_VISIT)
);
export const EventRecord = v.pipe(
	v.object({ ...meta, ...eventFields }),
	v.check((e) => Boolean(e.ghost) || Boolean(e.visit), NEEDS_GHOST_OR_VISIT)
);
export type EventInput = v.InferOutput<typeof EventInput>;
export type EventRecord = v.InferOutput<typeof EventRecord>;

/* ----------------------------- ingest_jobs ----------------------------- */

const ingestJobFields = {
	url: v.optional(url),
	mode: IngestMode,
	state: JobState,
	article: v.optional(rel),
	extraction: v.optional(v.unknown()),
	matches: v.optional(v.unknown()),
	error: v.optional(text(1000)),
	reject_reason: v.optional(text(500)),
	model: v.optional(text(100))
};
export const IngestJobInput = v.object(ingestJobFields);
export const IngestJobRecord = v.object({ ...meta, ...ingestJobFields });
export type IngestJobInput = v.InferOutput<typeof IngestJobInput>;
export type IngestJobRecord = v.InferOutput<typeof IngestJobRecord>;

/* ----------------------------- corrections ----------------------------- */

const correctionFields = {
	target_collection: v.optional(TargetCollection),
	target_id: v.optional(text(40)),
	description: reqText(2000),
	contact: v.optional(text(200)),
	state: CorrectionState,
	public_note: v.optional(text(1000))
};
export const CorrectionInput = v.object(correctionFields);
export const CorrectionRecord = v.object({ ...meta, ...correctionFields });
export type CorrectionInput = v.InferOutput<typeof CorrectionInput>;
export type CorrectionRecord = v.InferOutput<typeof CorrectionRecord>;

/* ------------------------------- stories ------------------------------- */

/** Our own words, 2 to 3 sentences. Never article text. */
export const SUMMARY_MAX_CHARS = 600;

const storyFields = {
	/** Stored canonical (canonicalizeUrl). Unique. */
	url,
	outlet: v.optional(text(120)),
	title: reqText(400),
	published_at: v.optional(date),
	summary: v.optional(text(SUMMARY_MAX_CHARS)),
	/** Districts the story counts in: one (its main district), or several when is_roundup. */
	districts: v.optional(v.array(rel)),
	/** True when the story reports something specific in each of several districts. */
	is_roundup: v.optional(v.boolean()),
	/** Districts the article names but is not about. Shown as "Also named", never counted. */
	mentioned_districts: v.optional(v.array(rel)),
	tags: v.optional(v.array(StoryTag)),
	source_type: SourceType,
	original_url: v.optional(url),
	state: RecordState,
	/** Old article id, set only on rows created by the stories migration. */
	legacy_id: v.optional(text(40)),
	/** The outlet's feature image (og:image). A link only; the file is never copied. */
	image_url: v.optional(url),
	/** When the visit or action happened, as the story reports it. The timeline date falls back to published_at. */
	action_date: v.optional(date)
};
export const StoryInput = v.object(storyFields);
export const StoryRecord = v.object({
	...meta,
	...storyFields,
	published_at: v.optional(v.string()),
	original_url: v.optional(v.string()),
	image_url: v.optional(v.string()),
	action_date: v.optional(v.string())
});
export type StoryInput = v.InferOutput<typeof StoryInput>;
export type StoryRecord = v.InferOutput<typeof StoryRecord>;

/* ------------------------------ helpers ------------------------------ */

/**
 * PocketBase returns '' (or null) for empty optional fields. Drop them before
 * parsing a Record schema, so optional fields are simply absent.
 */
export function dropEmpty<T extends Record<string, unknown>>(record: T): Partial<T> {
	return Object.fromEntries(
		Object.entries(record).filter(([, value]) => value !== '' && value !== null)
	) as Partial<T>;
}

const ROLE_WORDS =
	/\b(officer|chairperson|chairman|head|headteacher|teacher|secretary|clerk|engineer|accountant|director|commissioner|manager|administrator|official|officials|inspector|councillor|mayor|treasurer|auditor|assistant|coordinator|supervisor|principal|deputy|resident|cao|deo|cfo|rdc|lc\d?)\b/i;
const HONORIFIC = /^(mr|mrs|ms|miss|hon|dr|prof|eng|rev|sir)\.?\s/i;

/**
 * Soft check: accused_roles should be titles, not names. Returns the entries
 * that look like personal names so a reviewer can fix them.
 */
export function nameLikeRoles(roles: readonly string[]): string[] {
	return roles.filter((r) => {
		const t = r.trim();
		if (HONORIFIC.test(t)) return true;
		if (ROLE_WORDS.test(t)) return false;
		const parts = t.split(/\s+/);
		return parts.length >= 2 && parts.length <= 4 && parts.every((p) => /^[A-Z][a-z'’-]+$/.test(p));
	});
}
