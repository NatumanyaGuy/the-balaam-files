import type { ArticleFact, EventFact, GhostFact } from './status.ts';

/**
 * SAMPLE DATA, development only. These are not real allegations or events.
 * They exist to exercise the map and status logic before real data is ingested.
 * No person is named. The map shows a banner whenever they are in use.
 */
export const SAMPLE_DATA = true as const;

const article: ArticleFact = { id: 's-article', state: 'published' };

const ghost = (id: string, districtSlug: string): GhostFact => ({ id, districtSlug, state: 'published' });
let n = 0;
const event = (kind: EventFact['kind'], ghostId: string, date: string): EventFact => ({
	id: `s-e${++n}`,
	kind,
	ghostId,
	visitId: null,
	articleId: article.id,
	date,
	state: 'published'
});

export const sampleSnapshot: {
	ghosts: GhostFact[];
	events: EventFact[];
	articles: ArticleFact[];
} = {
	articles: [article],
	ghosts: [
		ghost('s-g1', 'gulu'),
		ghost('s-g2', 'gulu'),
		ghost('s-g3', 'masaka'),
		ghost('s-g4', 'mbale'),
		ghost('s-g5', 'kasese'),
		ghost('s-g6', 'kasese'),
		ghost('s-g7', 'kasese'),
		ghost('s-g8', 'kasese'),
		ghost('s-g9', 'arua')
	],
	events: [
		event('reported', 's-g1', '2026-06-01'),
		event('interdiction_ordered', 's-g1', '2026-06-02'),
		event('reported', 's-g2', '2026-06-02'),
		event('investigation', 's-g3', '2026-06-10'),
		event('reported', 's-g4', '2026-06-14'),
		event('recovered', 's-g4', '2026-07-20'),
		event('interdiction_ordered', 's-g5', '2026-06-20'),
		event('arrest_ordered', 's-g6', '2026-06-21'),
		event('investigation', 's-g7', '2026-06-22'),
		event('reported', 's-g8', '2026-06-22'),
		event('reported', 's-g9', '2026-07-01'),
		event('disputed', 's-g9', '2026-07-25')
	]
};
