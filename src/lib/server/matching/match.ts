import { jaroWinkler, normalisePlace } from './normalise.ts';

/**
 * District matching. The ontology stores no people or organisations, so the
 * only thing an extraction needs to be matched against is the district list.
 * Everything here SUGGESTS: a reviewer confirms the district.
 */

export type MatchReason = 'exact' | 'alias' | 'fuzzy' | 'city_in_district';
export type Confidence = 'exact' | 'likely' | 'possible';

export interface IndexEntry {
	/** The database id of the district. */
	id: string;
	/** Display label, shown to the reviewer. */
	label: string;
	/** The name this entry was built from. */
	text: string;
	normalised: string;
	/** Region, to tell similar names apart. */
	context: string;
}

export interface Candidate {
	id: string;
	label: string;
	score: number;
	confidence: Confidence;
	reason: MatchReason;
	/** Which name produced the match. */
	via: string;
	context: string;
}

export interface MatchResult {
	query: string;
	candidates: Candidate[];
	/** More than one record fits equally well: the reviewer must choose. */
	ambiguous: boolean;
}

const MAX_CANDIDATES = 5;

const confidence = (score: number): Confidence | null =>
	score >= 0.99 ? 'exact' : score >= 0.8 ? 'likely' : score >= 0.55 ? 'possible' : null;

function rank(query: string, found: Candidate[]): MatchResult {
	const best = new Map<string, Candidate>();
	for (const c of found) {
		const prev = best.get(c.id);
		if (!prev || c.score > prev.score) best.set(c.id, c);
	}
	const candidates = [...best.values()].sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATES);
	const top = candidates[0];
	const ambiguous = !!top && candidates.filter((c) => Math.abs(c.score - top.score) < 0.001).length > 1;
	return { query, candidates, ambiguous };
}

function toCandidate(e: IndexEntry, score: number, reason: MatchReason): Candidate | null {
	const conf = confidence(score);
	if (!conf) return null;
	return {
		id: e.id,
		label: e.label,
		score: Math.round(score * 1000) / 1000,
		confidence: conf,
		reason,
		via: e.text,
		context: e.context
	};
}

/**
 * Cities and towns whose own name differs from the district that contains them.
 * Cases in these cities are filed under the parent district (a project decision).
 * Only well-established parents are listed. Others fall through to fuzzy matching.
 */
export const PLACE_TO_DISTRICT: Record<string, string> = {
	'fort portal': 'kabarole',
	entebbe: 'wakiso',
	kira: 'wakiso',
	nansana: 'wakiso',
	'makindye ssabagabo': 'wakiso',
	ssabagabo: 'wakiso'
};

/** Alternative spellings seen in the press, mapped to the canonical normalised name. */
export const DISTRICT_SPELLINGS: Record<string, string> = {
	kasanda: 'kassanda',
	kyankwazi: 'kyankwanzi',
	sembabule: 'sembabule',
	ssembabule: 'sembabule'
};

export function matchDistrict(name: string | null, index: IndexEntry[]): MatchResult | null {
	if (!name) return null;
	const raw = normalisePlace(name);
	if (!raw) return null;
	const spelled = DISTRICT_SPELLINGS[raw];
	const place = spelled ?? raw;
	const found: Candidate[] = [];

	for (const e of index) {
		if (e.normalised === place) {
			const c = toCandidate(e, 1, spelled && spelled !== raw ? 'alias' : 'exact');
			if (c) found.push(c);
			continue;
		}
		// Districts are single or double word names; compare as whole strings, not token sets.
		const s = jaroWinkler(place, e.normalised);
		if (s >= 0.93) {
			const c = toCandidate(e, Math.min(s * 0.95, 0.94), 'fuzzy');
			if (c) found.push(c);
		}
	}

	const parent = PLACE_TO_DISTRICT[place];
	if (parent) {
		for (const e of index) {
			if (e.normalised === parent) {
				const c = toCandidate(e, 0.9, 'city_in_district');
				if (c) found.push(c);
			}
		}
	}
	return rank(name, found);
}

export interface DistrictRow {
	id: string;
	name: string;
	region?: string;
}

export function buildIndex(districts: DistrictRow[]): IndexEntry[] {
	return districts.map((d) => ({
		id: d.id,
		label: d.name,
		text: d.name,
		normalised: normalisePlace(d.name),
		context: d.region ?? ''
	}));
}
