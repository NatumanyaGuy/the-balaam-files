import * as v from 'valibot';
import { lintWording } from '#lib/server/review/wording.ts';
import {
	ArticleInput,
	DistrictInput,
	EventInput,
	GhostInput,
	VisitInput,
	nameLikeRoles
} from './collections.ts';
import type { ArticleFact, EventFact, GhostFact } from './status.ts';

/**
 * Seed data in the shape of the Input schemas, with local ids so records can
 * point at each other before PocketBase assigns real ids.
 */
export interface SeedRecords {
	districts: { id: string; data: DistrictInput }[];
	articles: { id: string; data: ArticleInput }[];
	visits: { id: string; data: VisitInput }[];
	ghosts: { id: string; data: GhostInput }[];
	events: { id: string; data: EventInput }[];
}

export interface SeedProblem {
	path: string;
	message: string;
}

/**
 * Integrity checks for seed data. Used by the guard script (commit hook) and
 * the tests, so a seed that breaks the ontology cannot be committed.
 *
 *  - every record passes its Input schema
 *  - every event cites exactly one article that exists in the seed
 *  - every event belongs to a ghost or a visit that exists in the seed
 *  - accused_roles hold roles, not names
 *  - our own text states no verdict
 */
export function checkSeed(seed: SeedRecords): SeedProblem[] {
	const problems: SeedProblem[] = [];
	const add = (path: string, message: string) => problems.push({ path, message });

	const ids = {
		district: new Set(seed.districts.map((x) => x.id)),
		article: new Set(seed.articles.map((x) => x.id)),
		visit: new Set(seed.visits.map((x) => x.id)),
		ghost: new Set(seed.ghosts.map((x) => x.id))
	};

	const parse = (name: string, schema: v.GenericSchema, list: { id: string; data: unknown }[]) => {
		for (const item of list) {
			const r = v.safeParse(schema, item.data);
			if (!r.success) {
				for (const issue of r.issues) {
					const where = issue.path?.map((p) => String(p.key)).join('.') || '(record)';
					add(`${name}[${item.id}].${where}`, issue.message);
				}
			}
		}
	};
	parse('districts', DistrictInput, seed.districts);
	parse('articles', ArticleInput, seed.articles);
	parse('visits', VisitInput, seed.visits);
	parse('ghosts', GhostInput, seed.ghosts);
	parse('events', EventInput, seed.events);

	for (const x of seed.visits) {
		if (!ids.district.has(x.data.district)) add(`visits[${x.id}].district`, `Unknown district "${x.data.district}".`);
	}
	for (const x of seed.ghosts) {
		if (!ids.district.has(x.data.district)) add(`ghosts[${x.id}].district`, `Unknown district "${x.data.district}".`);
		if (x.data.visit && !ids.visit.has(x.data.visit)) add(`ghosts[${x.id}].visit`, `Unknown visit "${x.data.visit}".`);
		const names = nameLikeRoles(x.data.accused_roles ?? []);
		if (names.length) add(`ghosts[${x.id}].accused_roles`, `Looks like a personal name: ${names.join(', ')}. Store roles only.`);
	}
	for (const x of seed.events) {
		const e = x.data;
		if (!e.article || !ids.article.has(e.article)) add(`events[${x.id}].article`, `Event has no source article in the seed ("${e.article ?? ''}").`);
		if (!e.ghost && !e.visit) add(`events[${x.id}]`, 'Event belongs to neither a ghost nor a visit.');
		if (e.ghost && !ids.ghost.has(e.ghost)) add(`events[${x.id}].ghost`, `Unknown ghost "${e.ghost}".`);
		if (e.visit && !ids.visit.has(e.visit)) add(`events[${x.id}].visit`, `Unknown visit "${e.visit}".`);
	}

	// Our own words must not state guilt.
	const lint = (path: string, text: string | undefined, outcome = false) => {
		if (!text) return;
		for (const issue of lintWording(text, { allowCourtOutcomeWords: outcome }).filter((i) => i.severity === 'error')) {
			add(path, issue.message);
		}
	};
	for (const x of seed.articles) lint(`articles[${x.id}].own_summary`, x.data.own_summary);
	for (const x of seed.visits) lint(`visits[${x.id}].summary`, x.data.summary);
	for (const x of seed.ghosts) {
		lint(`ghosts[${x.id}].summary`, x.data.summary);
		lint(`ghosts[${x.id}].location`, x.data.location);
		lint(`ghosts[${x.id}].amount_note`, x.data.amount_note);
	}
	for (const x of seed.events) {
		const outcome = ['convicted', 'acquitted', 'recovered', 'charged'].includes(x.data.kind);
		lint(`events[${x.id}].detail`, x.data.detail, outcome);
		lint(`events[${x.id}].count_note`, x.data.count_note);
	}
	return problems;
}

/** Map seed records to the plain facts the status functions take. */
export function seedFacts(seed: SeedRecords, state: 'draft' | 'published' | 'seed' = 'seed') {
	const stateOf = (s: string) => (state === 'seed' ? s : state);
	const articles: ArticleFact[] = seed.articles.map((a) => ({ id: a.id, state: stateOf(a.data.state) as ArticleFact['state'] }));
	const events: EventFact[] = seed.events.map((e) => ({
		id: e.id,
		kind: e.data.kind,
		ghostId: e.data.ghost ?? null,
		visitId: e.data.visit ?? null,
		articleId: e.data.article,
		date: e.data.date ?? null,
		state: stateOf(e.data.state) as EventFact['state']
	}));
	const slugOf = new Map(seed.districts.map((d) => [d.id, d.data.slug]));
	const ghosts: GhostFact[] = seed.ghosts.map((g) => ({
		id: g.id,
		districtSlug: slugOf.get(g.data.district) ?? '',
		state: stateOf(g.data.state) as GhostFact['state'],
		mergedInto: g.data.merged_into ?? null
	}));
	return { articles, events, ghosts };
}
