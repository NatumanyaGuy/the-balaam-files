# Implementation plan: Simplify to stories

Each task ends with `bun run check` (0 errors, 0 warnings), `bun run test` and `bun run guard` passing.

- [x] 1. Safety and repo hygiene: dated `pb_data` backup (`pb/pb_data_backup_2026-11-24`), `git init`, hooks path, MIT licence, `.kiro` tracked.
  - _Requirements: 3.6, 6.10_
- [x] 2. Spec, steering, superseded banners, steering diff (`docs/steering-diff.md`).
  - _Requirements: all_
- [x] 3. Migration safety: env guard on migration 200, `check:pb` sets the flag, read-only `bun run inspect:pb`.
  - _Requirements: 3.5_
- [x] 4. Pure logic with property tests: `stories/tags.ts`, `rules.ts`, `legacy.ts`, `pb_hooks/stories.js` mirror and `stories-parity.test.ts`.
  - _Requirements: 1.4, 2.1, 3.2, 3.3, 5.4, 5.5_
- [x] 5. Schema, hooks (`stories.pb.js`), generated migration 150, `check:pb` coverage (old-schema copy, rules, down and up), run on a backup copy.
  - _Requirements: 1, 2, 3_
- [x] 6. Ingest backend (`story-*` files, `validate-story.ts`, `matchNames`), tests with a fake chat function.
  - _Requirements: 4.1 to 4.4_
- [x] 7. Admin pages: ingest list, review page `/admin/stories/[id]`, dashboard by story state.
  - _Requirements: 4.5, 4.6, 2_
- [x] 8. Map data and display: silence shading, "No stories yet" grey, legend, tooltip, headline numbers.
  - _Requirements: 5.1, 5.2_
- [x] 9. District page (summary line, silence meter, story cards) and phone drawer.
  - _Requirements: 5.3, 5.7, 6.4, 6.7_
- [x] 10. Data note on every page, home and About copy.
  - _Requirements: 5.6, 6.7_
- [x] 11. Guard covers story samples and story seed JSON; on-save hook matcher updated.
  - _Requirements: 2.2, 6.10_
- [x] 12. Usage log, admin guide, final checks, list of legacy code proposed for removal.
  - _Requirements: all_

## Revision, 25 Nov: images, action dates, silence meter discarded

- [x] 13. Spec and steering amendment (Requirements 5 revised, 7, 8, 9).
  - _Requirements: 5, 7, 8, 9_
- [x] 14. Admin guard when `stories` is missing: `storiesReady`, banner, 503s; unit test.
  - _Requirements: 9_
- [x] 15. Silence removed from `rules.ts`; `storyDate`, `byTimelineDate`, `chronological`, `visitedDistricts`; property tests.
  - _Requirements: 5.8, 8.4_
- [x] 16. Map shows visited or not, two-row legend (`--haunt-visited`, `--haunt-none`).
  - _Requirements: 5.8_
- [x] 17. Schema and migration 160 (`image_url`, `action_date`, legacy action dates), parity and `check:pb` coverage; 150 output unchanged.
  - _Requirements: 7, 8.1, 8.5_
- [x] 18. Image read at fetch time; action date in the extraction and validator; review page fields and preview.
  - _Requirements: 7.1–7.5, 8.2, 8.3_
- [x] 19. District page as image story cards; `silence-meter.svelte` deleted; About, home and sidebar copy; headless checks and screenshots.
  - _Requirements: 5.9, 7.3, 7.4, 8.4_

## Revision, 26 Nov: compact case file

- [x] 20. Spec and steering: 5.6 superseded, 5.9 revised, 5.10 added.
  - _Requirements: 5.9, 5.10_
- [x] 21. Compact preview card (`story-card.svelte`): image background, grayscale to colour, overlay, two tags.
  - _Requirements: 5.9, 7.3, 7.4_
- [x] 22. `story-details.svelte` and the case file's dialog (desktop) or nested drawer (phone), focus return, no history entry.
  - _Requirements: 5.9_
- [x] 23. Data note once per view (map legend, case file with stories); removed from the sidebar footer and the root layout.
  - _Requirements: 5.10_
- [x] 24. Headless checks (16, desktop and phone) and screenshots.
  - _Requirements: 5.9, 5.10, 6.4, 6.7_

## Owner actions (not done by the agent)
- ~~Restart PocketBase~~ Done by the owner on 25 Nov: the live instance has applied 150 and 160 (checked read-only over the API). The backup is in `pb/pb_data_backup_2026-11-24`.
- Make the first commit (`git add -A && git commit`). `pb_data`, backups, `.env` and the PocketBase binary are ignored.

## Proposed later removal (owner must approve; nothing is removed now)
Collections in the real instance (all currently empty except as noted):
- `allegations`, `actions`, `outcomes`, `evidence`, `events`, `people`, `orgs`, `status_events`, `articles`
- `aliases` (5 rows)
- `ingest_jobs` (2 rows)

Code that no longer drives the public site:
- `src/lib/ontology/status.ts`, `seed.ts`, `sample.ts`, `stage-display.ts`, `fixtures/` and their tests
- `src/lib/ontology/pb-parity.test.ts`
- `pb/pb_hooks/ontology.js` and the ghost/event hooks in `integrity.pb.js`
- `src/lib/server/domain.ts`
- `src/lib/server/review/payload.ts`
- `src/routes/admin/ingest/extraction-summary.svelte`
- `HauntLevel` and `HAUNT_LABELS` in `src/lib/data/districts.ts` (used only by legacy `status.ts` now)
- `src/lib/components/stage-badge.svelte`
- `src/lib/server/ingest/extraction-schema.ts`, `prompt.ts` (the story code reuses `truncateForModel`, move it first), `validate-extraction.ts` (`fold` is reused, move it first), `llm-extract.ts` (`ExtractionError` is reused, move it first), `extract-job.ts`, `service.ts` (limits are reused, move them first)
- `matchExtraction` in `matching/service.ts`
- migration 200 and `scripts/build-migration.ts`'s v2 half
- the guard's fixture checks
