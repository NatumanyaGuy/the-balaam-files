# Implementation plan: Ontology v2

> **Superseded by `simplify-to-stories` (24 Nov 2026).** Do not run task 11's migration step: migration 200 would drop the old tables. It is now a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1`.

- [x] 1. Baseline and test dependency
  - Added `fast-check`. Snapshotted the steering files for the diff.
  - _Requirements: 5_

- [x] 2. Ontology enums, collection schemas and types
  - `src/lib/ontology/enums.ts`, `collections.ts`, and a drift test against `pb-modifications.json`.
  - _Requirements: 1, 3_

- [x] 3. Status derivation with property tests
  - `status.ts` with example tests and five fast-check properties.
  - _Requirements: 4, 5_

- [x] 4. Ingester extraction schema rewrite
  - New wire schema, validator (grouping rule, roles only, orphan events, excerpts), prompt, district-only matching, review payload. People and orgs removed.
  - _Requirements: 2, 3, 6_

- [x] 5. Seed fixtures from the two articles
  - Busia (snippets only) and Kisoro (headline only), with `NOTES.md`.
  - _Requirements: 8_

- [x] 6. Guard script and hooks
  - `scripts/guard.ts`, `.githooks/pre-commit`, Kiro `guard-on-save` hook, `.kiro` not ignored.
  - _Requirements: 7_

- [x] 7. PocketBase migration, integrity hooks, rules check
  - Generated migration, `integrity.pb.js`, `ontology.js`, parity test, rewritten `check-pb-rules.ts`. Run on the throwaway instance only.
  - _Requirements: 1, 3, 4, Migration_

- [x] 8. Wire the map to the new ontology and remove old code
  - `loadSnapshot`, atlas layout and sample data use `deriveOntology`. `src/lib/domain/` removed.
  - _Requirements: 4_

- [x] 9. About page at `/about`
  - `src/routes/about/+page.svelte`, linked from the hero. Replaced the dialog, which grew taller than the viewport.
  - _Requirements: 9_

- [x] 10. Steering, spec and usage log
  - Steering updated, diff in `docs/steering-diff.md`, this spec, `docs/kiro-usage-log.md`.
  - _Requirements: all_

- [ ] 11. Owner actions (not done by the agent)
  - Back up `pb_data`, then run the migration on real data.
  - Run `git init` and `git config core.hooksPath app/.githooks`.
  - Replace the two fixtures with reviewed extractions of the full articles.
  - Decide the open questions in the final report.
