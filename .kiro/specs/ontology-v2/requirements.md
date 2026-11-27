# Requirements: Ontology v2 (ghosts, visits, events)

> **Superseded by `simplify-to-stories` (24 Nov 2026).** Kept for history. Its code and collections are legacy, and migration 200 is a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1`.

## Introduction
The eight-table ontology (actions, allegations, evidence, outcomes, people, orgs, aliases, status_events) is replaced by seven collections: districts, articles, visits, ghosts, events, ingest_jobs and corrections. `pb-modifications.json` is the source of truth. Status is derived from events and never typed in.

## Requirement 1: Collections
**User story:** As the archive's owner, I want a small ontology, so that every record is one alleged thing or one reported event with a source.

### Acceptance criteria
1. The system SHALL have exactly the seven collections in `pb-modifications.json`, with `ghosts.merged_into` as the one documented addition.
2. The system SHALL NOT have people, orgs or aliases collections.
3. Accused parties SHALL be stored as roles in `ghosts.accused_roles`, never as names.
4. WHEN the TypeScript schemas and `pb-modifications.json` disagree on a field, a select value, a required flag or a maximum length THEN a test SHALL fail.

## Requirement 2: Ghosts and visits
### Acceptance criteria
1. A literal ghost (worker, pupil, teacher, school, project, payroll) SHALL get its own record.
2. Other allegations SHALL be `other_graft`, grouped by theme per visit, never one record per sentence.
3. IF an extraction has two `other_graft` findings with the same theme in one visit THEN the validator SHALL merge them, keep their events and report the merge.

## Requirement 3: Events
### Acceptance criteria
1. An event SHALL cite exactly one article.
2. An event SHALL belong to a ghost, a visit, or both. An event with neither SHALL be rejected by the schema, the PocketBase hook and the extraction validator.
3. Visit-level counts SHALL be events with `count` and `count_note`. Different counts from different articles SHALL all be kept.
4. Framing SHALL be `reported_fact`, `quoted_allegation` or `official_statement`. Rebuttals SHALL be `disputed` events.
5. Excerpts SHALL be under 15 words. Article text SHALL NOT be stored.
6. A published event SHALL cite a published article.

## Requirement 4: Derived status
### Acceptance criteria
1. Only published events citing a published article SHALL count.
2. Stage SHALL be the highest of reported < action_ordered (directive, interdiction_ordered, arrest_ordered) < investigating < charged, independent of event order.
3. Any counted `convicted`, `acquitted` or `recovered` event SHALL set stage `resolved` and phase `laid_to_rest`. `charged` alone SHALL stay haunting.
4. `convicted` together with `acquitted` SHALL give stage `disputed` and phase haunting.
5. A `disputed` event with no outcome SHALL set stage `disputed`. With an outcome, the outcome SHALL win and `isDisputed` SHALL stay true.
6. A `lifted` event SHALL cancel only earlier orders, by date. It SHALL NOT lay the ghost to rest. `wasLifted` SHALL be true. An undated lifted event cancels every order.
7. `no_update` SHALL NOT change stage or phase. It SHALL only feed the "as of" date.
8. Visit-level events SHALL NOT drive a ghost's status.
9. `ghosts.status` SHALL be a cache written only by the derive function. A typed-in value SHALL be overwritten.

## Requirement 5: Invariants (property tests)
1. Every public event has a published article.
2. Every valid event belongs to a ghost or a visit, and orphans never affect status.
3. Status is a pure function of events and does not depend on insertion order.
4. Adding an outcome event never moves a ghost back to `reported`.
5. Merging duplicate ghosts preserves all events.

## Requirement 6: Ingester
1. The extraction output SHALL be `{ relevant, relevance_note, article, visits, findings, events }`, valid for Groq strict structured output.
2. The validator SHALL remove personal names from accused roles, drop orphan events, clear invalid dates and counts, drop quotes that are not word for word in the article or are 15 words or more, and warn on verdict wording.
3. The prompt SHALL tell the model the grouping rule and to use roles only.

## Requirement 7: Guards
1. `bun run guard` SHALL fail on definitive-guilt wording in UI copy or seed data, on a seeded event with no source article, and when `.kiro` is gitignored.
2. The guard SHALL run in `.githooks/pre-commit` and in a Kiro `PostFileSave` hook.

## Requirement 8: Seed fixtures
1. The Monitor (Busia) and Observer (Kisoro) articles SHALL have draft fixtures that pass the extraction schema, the seed check and the status function.
2. Anything the sources did not give SHALL be left empty. Findings that do not fit the ontology SHALL be listed in `fixtures/NOTES.md`.

## Requirement 9: About page
1. The app SHALL have an About page at `/about`, linked from the hero, with background and how to read the data.
2. The page SHALL move focus to its heading on load.
3. The About copy SHALL pass the guard.

## Migration from the old schema
1. The migration SHALL delete the old collections (children first) and keep `districts` and its data.
2. It SHALL create the new collections from `pb-modifications.json`, then add `ghosts.merged_into` and hide merged ghosts from the public API.
3. Data in the old collections is NOT migrated. A backup of `pb_data` SHALL be taken first, and the migration SHALL NOT run against real data without the owner's approval.
