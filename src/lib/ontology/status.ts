import type { HauntLevel } from '#lib/data/districts.ts';
import { ORDER_KINDS, OUTCOME_KINDS, type EventKind, type Phase, type RecordState, type Stage } from './enums.ts';

/**
 * Status is DERIVED from events. Nothing here is typed in by hand, and the
 * result does not depend on the order events arrive in.
 *
 * Counted events: published, citing a published article, and belonging to a
 * ghost or a visit.
 *
 * Stage (highest rank wins):
 *   reported < action_ordered < investigating < charged
 *   - action_ordered: a directive, interdiction or arrest order that has not been lifted
 *   - investigating:  an investigation was reported
 *   - charged:        charges were reported (progress, not an outcome)
 *
 * Outcomes are convicted, acquitted and recovered:
 *   - any outcome (no conflict)      -> stage resolved, phase laid_to_rest
 *   - convicted AND acquitted        -> stage disputed, phase haunting
 *   - disputed event, no outcome     -> stage disputed, phase haunting
 *   - disputed event with an outcome -> the outcome wins; isDisputed stays true
 *   - lifted                         -> cancels earlier orders only; wasLifted is true;
 *                                       the ghost does not rest
 *   - no_update                      -> no effect on status; only feeds asOf
 *
 * `lifted` is resolved by date, never by array position. A lifted event with no
 * date cancels every order. An order with no date is cancelled by any lifted event.
 *
 * Visit-level events (no ghost) never drive a ghost's status.
 */

export interface EventFact {
	id: string;
	kind: EventKind;
	ghostId?: string | null;
	visitId?: string | null;
	articleId: string;
	/** ISO date or datetime. Compared as a string after trimming to the day. */
	date?: string | null;
	state: RecordState;
}

export interface ArticleFact {
	id: string;
	state: RecordState;
}

export interface GhostStatus {
	phase: Phase;
	stage: Stage;
	isDisputed: boolean;
	wasLifted: boolean;
	/** Latest date among counted events (including no_update), or null. */
	asOf: string | null;
	/** How many counted events were used. */
	counted: number;
}

const day = (d: string | null | undefined): string | null => (d ? d.slice(0, 10) : null);

/**
 * Events the public may see: published, with a published article, and with a
 * ghost or a visit. Orphans (neither) are dropped here and never reach status.
 */
export function publicEvents<E extends EventFact>(
	events: readonly E[],
	articles: readonly ArticleFact[]
): E[] {
	const published = new Set(articles.filter((a) => a.state === 'published').map((a) => a.id));
	return events.filter(
		(e) => e.state === 'published' && published.has(e.articleId) && Boolean(e.ghostId || e.visitId)
	);
}

const STAGE_RANK: Stage[] = ['reported', 'action_ordered', 'investigating', 'charged'];

export function deriveGhostStatus(
	ghostId: string,
	events: readonly EventFact[],
	articles: readonly ArticleFact[]
): GhostStatus {
	const mine = publicEvents(events, articles).filter((e) => e.ghostId === ghostId);
	const kinds = new Set(mine.map((e) => e.kind));

	const lifts = mine.filter((e) => e.kind === 'lifted');
	const standingOrders = mine.filter(
		(e) =>
			ORDER_KINDS.has(e.kind) &&
			!lifts.some((l) => {
				const ld = day(l.date);
				const od = day(e.date);
				return ld === null || od === null || od <= ld;
			})
	);

	const outcomes = new Set([...kinds].filter((k) => OUTCOME_KINDS.has(k)));
	const conflict = outcomes.has('convicted') && outcomes.has('acquitted');
	const isDisputed = kinds.has('disputed');

	let rank = 0;
	if (standingOrders.length > 0) rank = 1;
	if (kinds.has('investigation')) rank = 2;
	if (kinds.has('charged')) rank = 3;

	let stage: Stage;
	let phase: Phase = 'haunting';
	if (conflict) stage = 'disputed';
	else if (outcomes.size > 0) {
		stage = 'resolved';
		phase = 'laid_to_rest';
	} else if (isDisputed) stage = 'disputed';
	else stage = STAGE_RANK[rank];

	const dates = mine.map((e) => day(e.date)).filter((d): d is string => d !== null);
	const asOf = dates.length ? dates.reduce((a, b) => (a >= b ? a : b)) : null;

	return {
		phase,
		stage,
		isDisputed,
		wasLifted: lifts.length > 0,
		asOf,
		counted: mine.length
	};
}

/* ----------------------------- map level ----------------------------- */

export interface GhostFact {
	id: string;
	districtSlug: string;
	state: RecordState;
	/** Set when this ghost was merged into another. Merged ghosts are not counted. */
	mergedInto?: string | null;
}

export interface DistrictTally {
	haunting: number;
	laid_to_rest: number;
}

/** Haunting ghosts weigh 1 each. Laid-to-rest ghosts alone leave a district quiet. */
export function hauntLevel(tally: DistrictTally): HauntLevel {
	const weight = tally.haunting;
	if (weight === 0) return 0;
	if (weight <= 1) return 1;
	if (weight <= 3) return 2;
	return 3;
}

export interface DerivedOntology {
	ghostStatus: Map<string, GhostStatus>;
	districtTally: Map<string, DistrictTally>;
	districtLevel: Record<string, HauntLevel>;
}

export function deriveOntology(snapshot: {
	ghosts: readonly GhostFact[];
	events: readonly EventFact[];
	articles: readonly ArticleFact[];
}): DerivedOntology {
	const ghostStatus = new Map<string, GhostStatus>();
	const districtTally = new Map<string, DistrictTally>();

	for (const g of snapshot.ghosts) {
		if (g.state !== 'published' || g.mergedInto) continue;
		const status = deriveGhostStatus(g.id, snapshot.events, snapshot.articles);
		ghostStatus.set(g.id, status);
		const t = districtTally.get(g.districtSlug) ?? { haunting: 0, laid_to_rest: 0 };
		t[status.phase === 'haunting' ? 'haunting' : 'laid_to_rest']++;
		districtTally.set(g.districtSlug, t);
	}

	const districtLevel: Record<string, HauntLevel> = {};
	for (const [slug, tally] of districtTally) districtLevel[slug] = hauntLevel(tally);
	return { ghostStatus, districtTally, districtLevel };
}

/* ------------------------------- merging ------------------------------- */

export interface MergeResult<E extends EventFact> {
	/** All events, with those of the duplicate repointed to the survivor. */
	events: E[];
	/** Ids of the events that moved. */
	moved: string[];
}

/**
 * Merge a duplicate ghost into a survivor. Every event is kept: events that
 * belonged to the duplicate now belong to the survivor. Nothing is deleted.
 */
export function mergeGhosts<E extends EventFact>(
	survivorId: string,
	duplicateId: string,
	events: readonly E[]
): MergeResult<E> {
	if (survivorId === duplicateId) throw new Error('Cannot merge a ghost into itself.');
	const moved: string[] = [];
	const out = events.map((e) => {
		if (e.ghostId !== duplicateId) return e;
		moved.push(e.id);
		return { ...e, ghostId: survivorId };
	});
	return { events: out, moved };
}
