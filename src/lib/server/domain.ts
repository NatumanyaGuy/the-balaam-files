import PocketBase, { ClientResponseError } from 'pocketbase';
import type { ArticleFact, EventFact, GhostFact } from '#lib/ontology/status.ts';

export interface OntologySnapshot {
	ghosts: GhostFact[];
	events: EventFact[];
	articles: ArticleFact[];
}

/**
 * Load the public snapshot through PocketBase's public API rules, so anything
 * unpublished or retracted is invisible here by construction: ghosts and
 * articles are listed only when published, and events only when they and their
 * article are published. Status is then derived from this snapshot.
 */
export async function loadSnapshot(pb: PocketBase): Promise<OntologySnapshot> {
	try {
		return await loadSnapshotUnsafe(pb);
	} catch (e) {
		// The ontology v2 migration has not been applied to this PocketBase yet (restart it
		// to apply pending migrations). Show a quiet map instead of a 500.
		if (e instanceof ClientResponseError && e.status === 404) {
			console.warn(
				'PocketBase has no ghosts/events/articles collections yet. Apply the ontology v2 migration.'
			);
			return { ghosts: [], events: [], articles: [] };
		}
		throw e;
	}
}

async function loadSnapshotUnsafe(pb: PocketBase): Promise<OntologySnapshot> {
	const [districts, ghosts, events, articles] = await Promise.all([
		pb.collection('districts').getFullList({ fields: 'id,slug' }),
		pb.collection('ghosts').getFullList({ fields: 'id,district,state,merged_into' }),
		pb.collection('events').getFullList({ fields: 'id,kind,ghost,visit,article,date,state' }),
		pb.collection('articles').getFullList({ fields: 'id,state' })
	]);

	const slugById = new Map(districts.map((d) => [d.id, d.slug as string]));

	return {
		ghosts: ghosts
			.filter((g) => slugById.has(g.district))
			.map((g) => ({
				id: g.id,
				districtSlug: slugById.get(g.district)!,
				state: g.state,
				mergedInto: g.merged_into || null
			})),
		events: events.map((e) => ({
			id: e.id,
			kind: e.kind,
			ghostId: e.ghost || null,
			visitId: e.visit || null,
			articleId: e.article,
			date: e.date || null,
			state: e.state
		})),
		articles: articles.map((a) => ({ id: a.id, state: a.state }))
	};
}
