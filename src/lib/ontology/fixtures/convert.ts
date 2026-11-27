import type { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';
import type { Region } from '../enums.ts';
import type { SeedRecords } from '../seed.ts';

/**
 * Used where a visit needs a date and the source we could read did not give
 * one. It is a placeholder, not a fact. Fixtures that use it stay "draft" and
 * are never shown to readers.
 */
export const UNVERIFIED_DATE = '2026-01-01';

export interface FixtureMeta {
	key: string;
	url: string;
	originalUrl?: string;
	outlet: string;
	title: string;
	publishedAt: string | null;
	/** How much of the article we could read when this fixture was written. */
	completeness: 'full' | 'snippet_only' | 'headline_only';
	district: { name: string; slug: string; region: Region };
}

/**
 * Turn an extraction (what the ingester returns) into seed records (what we
 * would write to PocketBase). Everything is created as "draft", because a
 * person must review it before it is published.
 */
export function wireToSeed(meta: FixtureMeta, wire: ExtractionWire): SeedRecords {
	const k = meta.key;
	const districtId = `${k}-district`;
	const articleId = `${k}-article`;
	const visitId = (ref: string) => `${k}-${ref}`;
	const ghostId = (ref: string) => `${k}-${ref}`;
	const firstVisitDate = wire.visits.find((x) => x.date)?.date ?? meta.publishedAt ?? UNVERIFIED_DATE;

	return {
		districts: [{ id: districtId, data: { name: meta.district.name, slug: meta.district.slug, region: meta.district.region } }],
		articles: [
			{
				id: articleId,
				data: {
					url: meta.url,
					...(meta.originalUrl ? { original_url: meta.originalUrl } : {}),
					outlet: meta.outlet,
					title: meta.title,
					...(meta.publishedAt ? { published_at: meta.publishedAt } : {}),
					own_summary: wire.article.own_summary,
					source_type: wire.article.source_type,
					ingest_mode: 'url',
					state: 'draft'
				}
			}
		],
		visits: wire.visits.map((x) => ({
			id: visitId(x.ref),
			data: { district: districtId, date: x.date ?? firstVisitDate, summary: x.summary, state: 'draft' as const }
		})),
		ghosts: wire.findings.map((f) => ({
			id: ghostId(f.ref),
			data: {
				kind: f.kind,
				district: districtId,
				...(f.visit_ref ? { visit: visitId(f.visit_ref) } : {}),
				...(f.location ? { location: f.location } : {}),
				summary: f.summary,
				...(f.amount_ugx !== null ? { amount_ugx: f.amount_ugx } : {}),
				...(f.amount_note ? { amount_note: f.amount_note } : {}),
				accused_roles: f.accused_roles,
				state: 'draft' as const
			}
		})),
		events: wire.events.map((e) => ({
			id: `${k}-${e.ref}`,
			data: {
				kind: e.kind,
				...(e.finding_ref ? { ghost: ghostId(e.finding_ref) } : {}),
				...(e.visit_ref ? { visit: visitId(e.visit_ref) } : {}),
				article: articleId,
				...(e.date ? { date: e.date } : {}),
				detail: e.detail,
				framing: e.framing,
				...(e.excerpt ? { excerpt: e.excerpt } : {}),
				...(e.count !== null ? { count: e.count } : {}),
				...(e.count_note ? { count_note: e.count_note } : {}),
				state: 'draft' as const
			}
		}))
	};
}
