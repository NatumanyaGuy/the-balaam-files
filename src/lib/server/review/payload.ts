import * as v from 'valibot';
import { Excerpt, AccusedRoles } from '#lib/ontology/collections.ts';
import { EventKind, Framing, GhostKind, SourceType } from '#lib/ontology/enums.ts';

/**
 * What the reviewer submits. Everything is explicit: each finding is created
 * as a new ghost or linked to an existing one, and nothing is merged by the
 * system on its own. There are no people or organisations to link. Accused
 * parties are roles in `accusedRoles`.
 */

const nullableString = v.nullable(v.string());

export const ReviewPayload = v.object({
	article: v.object({
		url: v.string(),
		title: v.string(),
		outlet: v.string(),
		publishedAt: nullableString,
		ownSummary: v.string(),
		sourceType: SourceType
	}),
	visits: v.array(
		v.object({
			ref: v.string(),
			include: v.boolean(),
			districtId: nullableString,
			date: nullableString,
			summary: v.string()
		})
	),
	findings: v.array(
		v.object({
			ref: v.string(),
			include: v.boolean(),
			kind: GhostKind,
			/** Required for other_graft. */
			theme: nullableString,
			visitRef: nullableString,
			districtId: nullableString,
			location: nullableString,
			summary: v.string(),
			amountUgx: v.nullable(v.number()),
			amountNote: nullableString,
			accusedRoles: AccusedRoles,
			/** Attach to an existing ghost instead of creating a new one. */
			existingGhostId: nullableString
		})
	),
	events: v.array(
		v.object({
			ref: v.string(),
			include: v.boolean(),
			kind: EventKind,
			findingRef: nullableString,
			visitRef: nullableString,
			date: nullableString,
			detail: v.string(),
			framing: Framing,
			excerpt: v.nullable(Excerpt),
			count: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0))),
			countNote: nullableString
		})
	)
});
export type ReviewPayload = v.InferOutput<typeof ReviewPayload>;
