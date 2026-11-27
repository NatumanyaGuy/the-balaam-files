import type PocketBase from 'pocketbase';
import type { ExtractionWire } from '../ingest/extraction-schema.ts';
import { buildIndex, matchDistrict, type IndexEntry, type MatchResult } from './match.ts';

export interface JobMatches {
	createdAt: string;
	/** Keyed by the district name exactly as the model returned it. */
	districts: Record<string, MatchResult | null>;
}

/** Load the districts we match against (136 rows, one pass). */
export async function loadMatchIndex(pb: PocketBase): Promise<IndexEntry[]> {
	const districts = await pb.collection('districts').getFullList({ fields: 'id,name,region' });
	return buildIndex(districts.map((d) => ({ id: d.id, name: d.name, region: d.region })));
}

export function matchExtraction(data: ExtractionWire, index: IndexEntry[], now = new Date()): JobMatches {
	const names = new Set(
		[...data.visits, ...data.findings].map((r) => r.district_name).filter((n): n is string => !!n)
	);
	const districts: JobMatches['districts'] = {};
	for (const name of names) districts[name] = matchDistrict(name, index);
	return { createdAt: now.toISOString(), districts };
}

export interface NameMatches {
	/** Pre-selected: an unambiguous exact or likely match. */
	selected: { id: string; label: string; name: string; reason: string }[];
	/** Possible or ambiguous matches: shown as suggestions, never pre-selected. */
	suggestions: { name: string; candidates: { id: string; label: string; confidence: string }[] }[];
	/** Names that match no district. */
	unmatched: string[];
}

/** Match the district names a story mentions (simplify-to-stories). */
export function matchNames(names: readonly string[], index: IndexEntry[]): NameMatches {
	const out: NameMatches = { selected: [], suggestions: [], unmatched: [] };
	const chosen = new Set<string>();
	for (const name of new Set(names.map((n) => n.trim()).filter(Boolean))) {
		const m = matchDistrict(name, index);
		const top = m?.candidates[0];
		if (!m || !top) {
			out.unmatched.push(name);
			continue;
		}
		if (!m.ambiguous && (top.confidence === 'exact' || top.confidence === 'likely')) {
			if (!chosen.has(top.id)) {
				chosen.add(top.id);
				out.selected.push({ id: top.id, label: top.label, name, reason: top.reason });
			}
			continue;
		}
		out.suggestions.push({
			name,
			candidates: m.candidates.map((c) => ({ id: c.id, label: c.label, confidence: c.confidence }))
		});
	}
	return out;
}
