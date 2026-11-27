# Design: Ontology v2

> **Superseded by `simplify-to-stories` (24 Nov 2026).** Kept for history. Its code and collections are legacy, and migration 200 is a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1`.

## Pipeline
```mermaid
flowchart LR
  A[Article text] --> B[LLM extraction: article, visits, findings, events]
  B --> C[validateExtraction: grouping rule, refs, roles, excerpts]
  C --> D[Reviewer payload]
  D --> E[(PocketBase: articles, visits, ghosts, events)]
  E --> F[publicEvents: published + published article]
  F --> G[deriveGhostStatus: pure]
  G --> H[ghosts.status cache via pb_hook]
  G --> I[District haunt level for the map]
```

## Modules
- `src/lib/ontology/enums.ts`: valibot picklists, outcome and order kinds, labels.
- `src/lib/ontology/collections.ts`: Record and Input schemas for the seven collections. The ghost Input is a strict object with no `status`. The event schemas have a ghost-or-visit check. `Excerpt` is at most 150 characters and 14 words.
- `src/lib/ontology/status.ts`: `publicEvents`, `deriveGhostStatus`, `deriveOntology`, `mergeGhosts`.
- `src/lib/ontology/seed.ts`: `checkSeed`, `seedFacts`.
- `src/lib/server/ingest/extraction-schema.ts` and `validate-extraction.ts`: the wire schema and the semantic checks.
- `src/lib/server/matching/`: district matching only.
- `pb/pb_hooks/integrity.pb.js` and `ontology.js`: rules PocketBase cannot express.

## Status derivation
Input: events for one ghost, plus articles. Output: `{ phase, stage, isDisputed, wasLifted, asOf, counted }`.

| Counted events | Stage | Phase |
| --- | --- | --- |
| none, or only `reported` | reported | haunting |
| a standing directive, interdiction_ordered or arrest_ordered | action_ordered | haunting |
| `investigation` | investigating | haunting |
| `charged` | charged | haunting |
| `disputed`, no outcome | disputed | haunting |
| `convicted` and `acquitted` both | disputed | haunting |
| any one of convicted, acquitted, recovered | resolved | laid_to_rest |

An order is standing unless a `lifted` event cancels it. `no_update` changes only `asOf`. Visit-level events are not part of any ghost's input.

Order independence: the result depends only on the set of kinds and dates. There is no use of array position.

## Merging
`mergeGhosts(survivor, duplicate, events)` repoints the duplicate's events to the survivor and deletes nothing. In PocketBase the duplicate gets `merged_into` and leaves the public API.

## Ingester wire schema
`{ relevant, relevance_note, article, visits[], findings[], events[] }`. Every field is required and nullable where optional (Groq strict mode). Refs (`v1`, `f1`, `e1`) are local labels.

Grouping rule in `validateExtraction`: `other_graft` findings with the same visit (or district) and normalised theme are merged into the first, and their events move with them. Literal kinds are never merged.

## PocketBase
- Public rules come from `pb-modifications.json`. Merged ghosts are hidden by `merged_into = ""`.
- Hooks: validate events and ghosts before save, then refresh `ghosts.status` when events or articles change.

## Seed fixtures
Two draft fixtures. Busia is from public search snippets only. Kisoro is from its headline only. Unknowns are empty. See `src/lib/ontology/fixtures/NOTES.md`.

## About page
`src/routes/about/+page.svelte`, linked from the hero on `/`. Card sections, definition lists, existing tokens. Stages use `StageBadge` (grey lucide icon plus label). Red only on the Haunted ghost mark. Focus moves to the heading on load.

## Testing
- Example tests for every row of the status table.
- fast-check properties for the five invariants.
- A drift test against `pb-modifications.json`.
- A parity test between `ontology.js` and `status.ts`.
- `bun run check:pb` on a throwaway PocketBase.
- Guard tests with passing and failing samples.
