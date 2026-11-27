# Steering diff: ontology v2

Changes to `.kiro/steering` made for the ontology v2 work. Generated with `git diff --no-index` against the files as they were before.

```diff
diff --git a/before/product.md b/after/product.md
index bd112fa..3608330 100644
--- a/before/product.md
+++ b/after/product.md
@@ -1,20 +1,43 @@
 # Product: The Balaam Files
 
-An interactive journey through allegations and announced actions at Uganda's Ministry of Local Government. Allegations of corruption appear as ghosts. When an action is announced, does an outcome ever follow? Actions with no reported outcome stay haunted; the rest are laid to rest.
+An interactive journey through allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign. Allegations of corruption appear as ghosts. When an action is announced, does an outcome ever follow? A ghost with no reported outcome stays haunted. When an outlet reports a conviction, an acquittal or recovered funds, it is laid to rest.
+
+## Ontology
+Seven collections: `districts`, `articles`, `visits`, `ghosts`, `events`, `ingest_jobs`, `corrections`. The schema source of truth is `pb-modifications.json`. There are no people, organisations or aliases tables, and none may be reintroduced.
+- A **visit** is one occasion in one district.
+- A **ghost** is one alleged thing, of kind worker, pupil, teacher, school, project, payroll or other_graft. Literal ghosts get their own record. Other allegations are grouped by theme per visit (for example jobs for bribes, land sales, misused funds), never one record per sentence.
+- An **event** is something that happened or was said. It cites exactly one article. It belongs to a ghost, a visit, or both, never neither.
+- Visit-level counts (for example 29 interdicted) are events with `count` and `count_note`. The same visit can have different counts from different articles. Keep all of them.
+- Framing on each event is `reported_fact`, `quoted_allegation` or `official_statement`. Rebuttals are `disputed` events.
+- Accused people are stored as roles in `ghosts.accused_roles` (for example "District Education Officer"), never as names, unless the owner explicitly decides otherwise.
+- Our own summaries and excerpts are short. Excerpts are under 15 words. Never store article text.
+
+## Status is derived, never typed in
+Only events that are published and cite a published article count. Visit-level events do not drive a ghost's status.
+- **Stage**, highest rank wins and independent of order: reported < action_ordered (directive, interdiction_ordered, arrest_ordered) < investigating < charged.
+- **Laid to rest** (stage `resolved`): at least one counted `convicted`, `acquitted` or `recovered` event. `charged` alone stays haunting. Laid to rest is not a verdict. An acquittal also lays a ghost to rest.
+- **Conflict:** `convicted` together with `acquitted` gives stage `disputed`, and the ghost stays haunting.
+- **disputed events (rebuttals):** they never lay a ghost to rest. With no outcome they set stage `disputed`. With an outcome, the outcome wins and an `isDisputed` flag remains.
+- **lifted:** it cancels only earlier orders, by event date. An undated lifted event cancels every order, and an undated order is cancelled by any lifted event. The ghost does not rest, and a `wasLifted` flag is set.
+- **no_update:** no effect on status. It only moves the "as of" date.
+- `ghosts.status` is a cache written by the derive function through a PocketBase hook. Whatever is typed in is overwritten.
 
 ## Content rules
-- Allegations are allegations. Name people only as "alleged" or "concerning", never as findings of fact.
+- Allegations are allegations. Name people only as "alleged" or "concerning", never as findings of fact. Do not use definitive-guilt wording (thief, criminal, guilty, looted, corrupt as a description of a person, and similar). `bun run guard` blocks it in UI copy and seed data.
+- Court-outcome words (convicted, acquitted, sentenced) appear only in a sentence that attributes them ("an outlet reported", "alleged", "said").
 - Sample fixtures (`/map?sample`, dev server only) must always show the "SAMPLE DATA (development only). These are not real allegations." notice.
+- Seed fixtures are drafts and never public. Anything we could not read in the source is left empty, not invented.
 - Cities are counted with the district that contains them. The district list is the canonical 136 (135 districts plus Kampala), with corrected spellings (Kalangala, Kitagwenda, Rubirizi, Sembabule).
+- The home page has an About section: what the project is, where the information comes from, how to read ghosts, haunted and laid to rest, stages, framing, counts and roles, and what the archive cannot tell you.
 
 ## Visual language
 - Black and white. Background `#050706`, near-white text, greys in between (tokens in `src/routes/layout.css`).
 - Red is the only accent and is reserved for haunting: `--haunt-1..3` and `--status-haunted`.
 - Other status colours are greys and always carry a text label. Never convey meaning by colour alone.
 - Display type is Fraunces (`font-display`), body is Inter.
-- Respect `prefers-reduced-motion`: no camera animation, no drifting fog.
+- Respect `prefers-reduced-motion`: no camera animation, no drifting fog, no smooth scrolling.
 
 ## Accessibility
 - Text contrast at least 4.5:1 against the background.
 - Everything on the map is also reachable without it: the district list in the sidebar has the same links.
-- When a case file opens, move focus to its heading.
+- When a case file opens, move focus to its heading. The same applies when the About link jumps to its heading.
diff --git a/before/structure.md b/after/structure.md
index 3b6e1bf..d065e7e 100644
--- a/before/structure.md
+++ b/after/structure.md
@@ -1,6 +1,6 @@
 # Project structure
 
-- `src/routes/+page.svelte`: home page (stacks on phones, side by side from `lg`).
+- `src/routes/+page.svelte`: home page (stacks on phones, side by side from `lg`). `about-section.svelte` is the About section below the hero (background and how to read the data). The hero links to it and focus moves to its heading.
 - `src/routes/(atlas)/`: route group for the haunted map. Its layout keeps the map mounted across `/map` and `/district/<slug>`.
   - `+layout.server.ts` / `+layout.svelte`: data (districts, levels, sample) and the shadcn `Sidebar.Provider` with the map in `Sidebar.Inset`, sidebar on the right.
   - `atlas-state.svelte.ts`: context state kept across child pages (search, open regions, list scroll, `canGoBack`).
@@ -13,8 +13,19 @@
 - `src/lib/components/district-tooltip.svelte`: AnchorPop hover tooltip over the map.
 - `src/lib/components/ui/`: shadcn-svelte components. `dialog/`, `accordion/` and `command/` were hand-written over bits-ui.
 - `src/lib/data/districts.ts`: district GeoJSON, `UGANDA_BOUNDS`, `districtBounds(slug)`, `HAUNT_LABELS`. Data is generated by `bun run build:map` from `scripts/build-map.ts`.
-- `src/lib/domain/`: status derivation (`deriveDomain`) and sample fixtures.
-- `src/lib/server/`: PocketBase access, ingest pipeline, entity matching, rate limiting.
-- `scripts/`: data build, seeding, PocketBase rule checks, screenshots.
+- `src/lib/ontology/`: the ontology (seven collections: districts, articles, visits, ghosts, events, ingest_jobs, corrections).
+  - `enums.ts`: picklists mirroring the PocketBase selects, outcome and order kinds, display labels.
+  - `collections.ts`: valibot Record and Input schemas and types for the seven collections, the 15-word `Excerpt`, `nameLikeRoles`.
+  - `status.ts`: `publicEvents`, `deriveGhostStatus`, `deriveOntology` (map levels), `mergeGhosts`. Pure functions, with property tests in `status.test.ts`.
+  - `seed.ts`: `SeedRecords` and `checkSeed`, used by the guard and the tests.
+  - `sample.ts`: development-only sample snapshot for `/map?sample`.
+  - `fixtures/`: two seed fixtures (Busia, Kisoro), `convert.ts`, and `NOTES.md` listing the findings that do not fit the ontology.
+  - `pb-parity.test.ts`: checks that `pb/pb_hooks/ontology.js` agrees with the TypeScript rules.
+- `src/lib/guard/`: `copy.ts` (wording scan of Svelte copy) and `gitignore.ts` (`.kiro` must not be ignored). Run by `scripts/guard.ts`.
+- `src/lib/server/`: PocketBase access, ingest pipeline (extraction schema: article, visits, findings, events), district matching (`matching/`, no people or organisations), review payload, rate limiting.
+- `pb/` (sibling of `app/`): `pb_migrations/` (the ontology v2 migration is generated), `pb_hooks/integrity.pb.js` and `pb_hooks/ontology.js`.
+- `.githooks/pre-commit` runs the guard. `.kiro/hooks/guard-on-save.json` runs it on save.
+- `scripts/`: data build, `build-migration.ts`, seeding, `check-pb-rules.ts`, `guard.ts`, screenshots.
+- `docs/`: `kiro-usage-log.md` (what changed and why) and `steering-diff.md`.
 
 Tests live next to the code as `*.test.ts` and run with vitest in the node environment.
diff --git a/before/tech.md b/after/tech.md
index e59e2c8..189b194 100644
--- a/before/tech.md
+++ b/after/tech.md
@@ -4,6 +4,8 @@
 - SvelteKit 3.4 with Svelte 5 runes (`runes: true` forced for project files, async and remote functions enabled in `vite.config.ts`).
 - TypeScript, Tailwind CSS 4, shadcn-svelte components (bits-ui) under `src/lib/components/ui`.
 - PocketBase is the data store, accessed through `src/lib/server/pb.ts`. The app is deployed with `@sveltejs/adapter-node`.
+- Validation and types use **valibot** (not Zod). Schemas for the seven collections are in `src/lib/ontology/collections.ts`. The ingester's extraction schema converts to JSON Schema for Groq with `@valibot/to-json-schema`.
+- Property-based tests use `fast-check` with vitest.
 - Maps use `maplibre-gl` with `svelte-maplibre-gl`. Hover tooltips use `anchorpop` (CSS anchor positioning).
 
 ## Package manager and commands
@@ -11,6 +13,9 @@ Use **bun** for everything.
 - `bun run check`: svelte-check (must report 0 errors and 0 warnings).
 - `bun run test`: vitest, single run.
 - `bun run build`: production build.
+- `bun run guard`: commit guard. It fails on definitive-guilt wording in UI copy or seed data, on a seeded event with no source article, and when `.kiro` is gitignored. It is run by `.githooks/pre-commit` and by the `guard-on-save` Kiro hook.
+- `bun run check:pb`: starts a throwaway PocketBase (port 8091, temp data dir), applies every migration, and checks API rules and integrity hooks. It never touches real `pb_data`.
+- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` from `pb-modifications.json`, the schema source of truth.
 - `bun run shots [paths]`: Playwright screenshots into `scripts/.shots`. Needs a dev server; set `SHOT_BASE` if it isn't on 5173.
 - Never run `bun run dev` in the foreground from an agent. Start it as a background process.
 
@@ -19,6 +24,12 @@ The developer usually has their own dev server on port 5173. Agents should start
 `bun run dev --port 5199 --strictPort` (add `--force` after dependency changes). The first load after dependency optimisation can return 504 "Outdated Optimize Dep", so request the page once to warm up before testing.
 Headless Chromium renders MapLibre with a plain `chromium.launch()`. Do not add SwiftShader flags; they make map screenshots time out.
 
+## Ontology rules enforced in code
+- `pb-modifications.json` is the schema source of truth. `src/lib/ontology/collections.test.ts` fails if the valibot schemas drift from it. The only deliberate addition is `ghosts.merged_into`.
+- PocketBase can't express some rules, so `pb/pb_hooks/integrity.pb.js` enforces them for every writer. An event belongs to a ghost or a visit. An excerpt is under 15 words. A published event needs a published article. `accused_roles` holds roles, not names. `ghosts.status` is always recomputed from events, and a typed-in value is overwritten.
+- `pb/pb_hooks/ontology.js` mirrors `src/lib/ontology/status.ts`. `pb-parity.test.ts` runs both on the same inputs. Change one, change the other.
+- Never run a migration against real `pb_data` without a backup and the developer's approval. The ontology v2 migration drops the old collections.
+
 ## Imports and SvelteKit APIs
 - Use the `#lib` alias (`#lib/components/...`, `#lib/server/...`), not `$lib`.
 - Use `$app/env` for `browser`/`dev`. `$app/environment` is deprecated in this version.
``````


# Steering diff: simplify to stories (24 Nov 2026)

Minimal changes to `.kiro/steering` for the stories model. The legacy ontology sections are kept and marked superseded. Generated with `git diff --no-index` against the files as they were before.

```diff
diff --git a/before/product.md b/after/product.md
index 00021a2..6d4ea4a 100644
--- a/before/product.md
+++ b/after/product.md
@@ -1,8 +1,19 @@
 # Product: The Balaam Files
 
-An interactive journey through allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign. Allegations of corruption appear as ghosts. When an action is announced, does an outcome ever follow? A ghost with no reported outcome stays haunted. When an outlet reports a conviction, an acquittal or recovered funds, it is laid to rest.
+A news-story tracker for allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign, in the style of Transparency International's Health Atlas. One record per news story, tagged by type and linked to districts. The map asks what happens after an announcement: a district grows more haunted the longer it goes without a published story (the silence meter).
+
+## Stories (current model)
+Spec: `.kiro/specs/simplify-to-stories`. Collection `stories`: url (unique, canonical), outlet, title, published_at, summary (own words, 2 to 3 sentences, max 600 characters), districts (several allowed), tags, source_type (independent_news, ministry, syndicated, opinion_analysis), original_url, state (draft, published, retracted), legacy_id. Plus `districts` (unchanged) and `corrections`.
+- Fixed tags: ghost_workers, ghost_pupils, ghost_projects, ghost_schools, bribery_jobs, misused_funds, interdiction, arrest, investigation, court, pushback. Tags describe what a story reports. They are not accusations.
+- No merging. Only an identical canonical URL is blocked; two outlets covering one visit are two stories.
+- Publish needs a summary, at least one district, a source URL and at least one tag, and no definitive-guilt wording in the summary.
+- **Silence days** for a district = today minus the latest published story date, never negative. A story with several districts counts once in each.
+- Every page shows the data note: story counts do not measure how much corruption exists, tags are not accusations, everything comes from news reports.
+- Never delete legacy collections or records. Their removal is a separate step the owner approves.
+
+## Legacy ontology (superseded, kept read-only)
+The sections below describe the ontology v2 code that is still in the repo but no longer drives the public site. The real `pb_data` is still in the older eight-table schema (allegations, actions, outcomes, evidence and others); migration 200 is a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1`.
 
-## Ontology
 Seven collections: `districts`, `articles`, `visits`, `ghosts`, `events`, `ingest_jobs`, `corrections`. The schema source of truth is `pb-modifications.json`. There are no people, organisations or aliases tables, and none may be reintroduced.
 - A **visit** is one occasion in one district.
 - A **ghost** is one alleged thing, of kind worker, pupil, teacher, school, project, payroll or other_graft. Literal ghosts get their own record. Other allegations are grouped by theme per visit (for example jobs for bribes, land sales, misused funds), never one record per sentence.
@@ -12,7 +23,7 @@ Seven collections: `districts`, `articles`, `visits`, `ghosts`, `events`, `inges
 - Accused people are stored as roles in `ghosts.accused_roles` (for example "District Education Officer"), never as names, unless the owner explicitly decides otherwise.
 - Our own summaries and excerpts are short. Excerpts are under 15 words. Never store article text.
 
-## Status is derived, never typed in
+### Legacy status rules (derived, never typed in)
 Only events that are published and cite a published article count. Visit-level events do not drive a ghost's status.
 - **Stage**, highest rank wins and independent of order: reported < action_ordered (directive, interdiction_ordered, arrest_ordered) < investigating < charged.
 - **Laid to rest** (stage `resolved`): at least one counted `convicted`, `acquitted` or `recovered` event. `charged` alone stays haunting. Laid to rest is not a verdict. An acquittal also lays a ghost to rest.
@@ -28,11 +39,12 @@ Only events that are published and cite a published article count. Visit-level e
 - Sample fixtures (`/map?sample`, dev server only) must always show the "SAMPLE DATA (development only). These are not real allegations." notice.
 - Seed fixtures are drafts and never public. Anything we could not read in the source is left empty, not invented.
 - Cities are counted with the district that contains them. The district list is the canonical 136 (135 districts plus Kampala), with corrected spellings (Kalangala, Kitagwenda, Rubirizi, Sembabule).
-- The About page (`/about`, linked from the hero) covers: what the project is, where the information comes from, how to read ghosts, haunted and laid to rest, stages, framing, counts and roles, and what the archive cannot tell you.
+- The About page (`/about`, linked from the hero) covers: what the project is, where the information comes from, how to read stories, tags and the silence meter, and what the archive cannot tell you.
+- Summaries never name accused individuals; use roles ("a district official").
 
 ## Visual language
 - Black and white. Background `#050706`, near-white text, greys in between (tokens in `src/routes/layout.css`).
-- Red is the only accent and is reserved for haunting: `--haunt-1..3` and `--status-haunted`.
+- Red is the only accent and is reserved for haunting (silence): `--haunt-1..3` and `--status-haunted`. Districts with no stories use the grey `--haunt-none`.
 - Other status colours are greys and always carry a text label. Never convey meaning by colour alone.
 - Display type is Fraunces (`font-display`), body is Inter.
 - Respect `prefers-reduced-motion`: no camera animation, no drifting fog, no smooth scrolling.
diff --git a/before/tech.md b/after/tech.md
index 189b194..4c36cc9 100644
--- a/before/tech.md
+++ b/after/tech.md
@@ -4,7 +4,7 @@
 - SvelteKit 3.4 with Svelte 5 runes (`runes: true` forced for project files, async and remote functions enabled in `vite.config.ts`).
 - TypeScript, Tailwind CSS 4, shadcn-svelte components (bits-ui) under `src/lib/components/ui`.
 - PocketBase is the data store, accessed through `src/lib/server/pb.ts`. The app is deployed with `@sveltejs/adapter-node`.
-- Validation and types use **valibot** (not Zod). Schemas for the seven collections are in `src/lib/ontology/collections.ts`. The ingester's extraction schema converts to JSON Schema for Groq with `@valibot/to-json-schema`.
+- Validation and types use **valibot** (not Zod). Collection schemas (including `Story`) are in `src/lib/ontology/collections.ts`. The ingester's extraction schema (`story-extraction-schema.ts`, seven fields) converts to JSON Schema for Groq with `@valibot/to-json-schema`.
 - Property-based tests use `fast-check` with vitest.
 - Maps use `maplibre-gl` with `svelte-maplibre-gl`. Hover tooltips use `anchorpop` (CSS anchor positioning).
 
@@ -15,7 +15,8 @@ Use **bun** for everything.
 - `bun run build`: production build.
 - `bun run guard`: commit guard. It fails on definitive-guilt wording in UI copy or seed data, on a seeded event with no source article, and when `.kiro` is gitignored. It is run by `.githooks/pre-commit` and by the `guard-on-save` Kiro hook.
 - `bun run check:pb`: starts a throwaway PocketBase (port 8091, temp data dir), applies every migration, and checks API rules and integrity hooks. It never touches real `pb_data`.
-- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` from `pb-modifications.json`, the schema source of truth.
+- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` (legacy, guarded) from `pb-modifications.json`, the schema source of truth. `stories` is excluded from it; `1763400150_stories.js` creates it and copies old articles.
+- `bun run inspect:pb <data dir>`: read-only list of collections and row counts. Point it at a COPY of `pb_data`.
 - `bun run shots [paths]`: Playwright screenshots into `scripts/.shots`. Needs a dev server; set `SHOT_BASE` if it isn't on 5173.
 - Never run `bun run dev` in the foreground from an agent. Start it as a background process.
 
@@ -24,11 +25,12 @@ The developer usually has their own dev server on port 5173. Agents should start
 `bun run dev --port 5199 --strictPort` (add `--force` after dependency changes). The first load after dependency optimisation can return 504 "Outdated Optimize Dep", so request the page once to warm up before testing.
 Headless Chromium renders MapLibre with a plain `chromium.launch()`. Do not add SwiftShader flags; they make map screenshots time out.
 
-## Ontology rules enforced in code
+## Ontology rules enforced in code (legacy ontology v2 rules are kept until removal is approved)
 - `pb-modifications.json` is the schema source of truth. `src/lib/ontology/collections.test.ts` fails if the valibot schemas drift from it. The only deliberate addition is `ghosts.merged_into`.
 - PocketBase can't express some rules, so `pb/pb_hooks/integrity.pb.js` enforces them for every writer. An event belongs to a ghost or a visit. An excerpt is under 15 words. A published event needs a published article. `accused_roles` holds roles, not names. `ghosts.status` is always recomputed from events, and a typed-in value is overwritten.
 - `pb/pb_hooks/ontology.js` mirrors `src/lib/ontology/status.ts`. `pb-parity.test.ts` runs both on the same inputs. Change one, change the other.
-- Never run a migration against real `pb_data` without a backup and the developer's approval. The ontology v2 migration drops the old collections.
+- Never run a migration against real `pb_data` without a backup and the developer's approval. The ontology v2 migration drops the old collections, so it returns early unless `BALAAM_APPLY_ONTOLOGY_V2=1` (only `check:pb` sets it). The real instance is still on the old eight-table schema.
+- Stories: `pb/pb_hooks/stories.js` mirrors `src/lib/stories/rules.ts` and `legacy.ts` (publish rule, canonical URL, legacy mapping); `stories-parity.test.ts` runs both. `stories.pb.js` canonicalises URLs and blocks publishing incomplete stories or guilt wording. The `users` collection is closed (all rules superuser only).
 
 ## Imports and SvelteKit APIs
 - Use the `#lib` alias (`#lib/components/...`, `#lib/server/...`), not `$lib`.
diff --git a/before/structure.md b/after/structure.md
index c593a3f..1db012e 100644
--- a/before/structure.md
+++ b/after/structure.md
@@ -5,8 +5,11 @@
   - `+layout.server.ts` / `+layout.svelte`: data (districts, levels, sample) and the shadcn `Sidebar.Provider` with the map in `Sidebar.Inset`, sidebar on the right.
   - `atlas-state.svelte.ts`: context state kept across child pages (search, open regions, list scroll, `canGoBack`).
   - `atlas-sidebar.svelte`, `back-to-districts.svelte`, `+error.svelte`.
-  - `map/`: `district-browser.svelte` (Command search + region accordions).
-  - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body.
+  - `map/`: `district-browser.svelte` (headline numbers, Command search + region accordions with story counts).
+  - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body (summary line, silence meter, story cards, data note).
+- `src/lib/stories/`: the stories model. `tags.ts` (11 tags, labels, icons), `rules.ts` (`publishProblem`, `silenceDays`, `districtStats`, `countByDistrict`), `legacy.ts` (old article to story mapping), `sample.ts` (dev-only `?sample` stories). Property tests next to them.
+- `src/lib/components/story-card.svelte`, `silence-meter.svelte`, `data-note.svelte`, `tag-chip.svelte`.
+- `src/routes/admin/stories/[id]/`: review screen (extract, edit, approve, save draft, reject, retract).
 - `src/lib/atlas/links.ts`: `withSample`, `groupByRegion`.
 - `src/routes/admin/`: ingest and moderation (superuser only, via `hooks.server.ts`).
 - `src/lib/components/haunted-map.svelte`: MapLibre choropleth. Props `levels`, `selected` (camera zooms to it), `onselect`.
@@ -14,7 +17,7 @@
 - `src/lib/components/district-tooltip.svelte`: AnchorPop hover tooltip over the map.
 - `src/lib/components/ui/`: shadcn-svelte components. `dialog/`, `accordion/` and `command/` were hand-written over bits-ui.
 - `src/lib/data/districts.ts`: district GeoJSON, `UGANDA_BOUNDS`, `districtBounds(slug)`, `HAUNT_LABELS`. Data is generated by `bun run build:map` from `scripts/build-map.ts`.
-- `src/lib/ontology/`: the ontology (seven collections: districts, articles, visits, ghosts, events, ingest_jobs, corrections).
+- `src/lib/ontology/`: collection schemas (now including `Story`) and the LEGACY ontology v2 code (superseded by stories; kept until removal is approved).
   - `enums.ts`: picklists mirroring the PocketBase selects, outcome and order kinds, display labels.
   - `collections.ts`: valibot Record and Input schemas and types for the seven collections, the 15-word `Excerpt`, `nameLikeRoles`.
   - `status.ts`: `publicEvents`, `deriveGhostStatus`, `deriveOntology` (map levels), `mergeGhosts`. Pure functions, with property tests in `status.test.ts`.
@@ -23,8 +26,8 @@
   - `fixtures/`: two seed fixtures (Busia, Kisoro), `convert.ts`, and `NOTES.md` listing the findings that do not fit the ontology.
   - `pb-parity.test.ts`: checks that `pb/pb_hooks/ontology.js` agrees with the TypeScript rules.
 - `src/lib/guard/`: `copy.ts` (wording scan of Svelte copy) and `gitignore.ts` (`.kiro` must not be ignored). Run by `scripts/guard.ts`.
-- `src/lib/server/`: PocketBase access, ingest pipeline (extraction schema: article, visits, findings, events), district matching (`matching/`, no people or organisations), review payload, rate limiting.
-- `pb/` (sibling of `app/`): `pb_migrations/` (the ontology v2 migration is generated), `pb_hooks/integrity.pb.js` and `pb_hooks/ontology.js`.
+- `src/lib/server/`: PocketBase access, ingest pipeline (`ingest/story-*.ts` for stories; the older article/visits/findings/events files are legacy), district matching (`matching/`, no people or organisations), `stories.ts` (public story loading), rate limiting.
+- `pb/` (sibling of `app/`): `pb_migrations/` (`1763400150_stories.js`; the ontology v2 migration is generated and guarded), `pb_hooks/integrity.pb.js`, `ontology.js` (legacy), `stories.pb.js` and `stories.js`.
 - `.githooks/pre-commit` runs the guard. `.kiro/hooks/guard-on-save.json` runs it on save.
 - `scripts/`: data build, `build-migration.ts`, seeding, `check-pb-rules.ts`, `guard.ts`, screenshots.
 - `docs/`: `kiro-usage-log.md` (what changed and why) and `steering-diff.md`.
```


# Steering diff: images, action dates, silence meter discarded (25 Nov 2026)

Generated with `git diff --no-index` against the files as they were before this change.

```diff
diff --git a/before/product.md b/after/product.md
index 6d4ea4a..da8809f 100644
--- a/before/product.md
+++ b/after/product.md
@@ -1,13 +1,15 @@
 # Product: The Balaam Files
 
-A news-story tracker for allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign, in the style of Transparency International's Health Atlas. One record per news story, tagged by type and linked to districts. The map asks what happens after an announcement: a district grows more haunted the longer it goes without a published story (the silence meter).
+A news-story tracker for allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign, in the style of Transparency International's Health Atlas. One record per news story, tagged by type and linked to districts. The map marks the districts with published stories, and each district lists its stories with their images and tags. Stories carry the date the action happened, for a later timeline that follows Balaam's visits over time.
 
 ## Stories (current model)
 Spec: `.kiro/specs/simplify-to-stories`. Collection `stories`: url (unique, canonical), outlet, title, published_at, summary (own words, 2 to 3 sentences, max 600 characters), districts (several allowed), tags, source_type (independent_news, ministry, syndicated, opinion_analysis), original_url, state (draft, published, retracted), legacy_id. Plus `districts` (unchanged) and `corrections`.
 - Fixed tags: ghost_workers, ghost_pupils, ghost_projects, ghost_schools, bribery_jobs, misused_funds, interdiction, arrest, investigation, court, pushback. Tags describe what a story reports. They are not accusations.
 - No merging. Only an identical canonical URL is blocked; two outlets covering one visit are two stories.
 - Publish needs a summary, at least one district, a source URL and at least one tag, and no definitive-guilt wording in the summary.
-- **Silence days** for a district = today minus the latest published story date, never negative. A story with several districts counts once in each.
+- A district is "Stories reported" with at least one published story, otherwise "No stories yet". A story with several districts counts once in each. (The silence meter was discarded on 25 Nov.)
+- `image_url` is the outlet's feature image URL (og:image). Store the link only; never download or copy the file. Cards load it with no referrer and show a placeholder if it fails.
+- `action_date` is when the visit or action happened, as the story reports it (often empty). `published_at` is when the outlet published. The timeline date is `action_date`, falling back to `published_at`.
 - Every page shows the data note: story counts do not measure how much corruption exists, tags are not accusations, everything comes from news reports.
 - Never delete legacy collections or records. Their removal is a separate step the owner approves.
 
@@ -39,12 +41,12 @@ Only events that are published and cite a published article count. Visit-level e
 - Sample fixtures (`/map?sample`, dev server only) must always show the "SAMPLE DATA (development only). These are not real allegations." notice.
 - Seed fixtures are drafts and never public. Anything we could not read in the source is left empty, not invented.
 - Cities are counted with the district that contains them. The district list is the canonical 136 (135 districts plus Kampala), with corrected spellings (Kalangala, Kitagwenda, Rubirizi, Sembabule).
-- The About page (`/about`, linked from the hero) covers: what the project is, where the information comes from, how to read stories, tags and the silence meter, and what the archive cannot tell you.
+- The About page (`/about`, linked from the hero) covers: what the project is, where the information comes from, how to read stories, tags, the map and the two dates, and what the archive cannot tell you.
 - Summaries never name accused individuals; use roles ("a district official").
 
 ## Visual language
 - Black and white. Background `#050706`, near-white text, greys in between (tokens in `src/routes/layout.css`).
-- Red is the only accent and is reserved for haunting (silence): `--haunt-1..3` and `--status-haunted`. Districts with no stories use the grey `--haunt-none`.
+- Red is the only accent: `--haunt-visited` (districts with stories) and `--status-haunted`. Districts with no stories use the grey `--haunt-none`.
 - Other status colours are greys and always carry a text label. Never convey meaning by colour alone.
 - Display type is Fraunces (`font-display`), body is Inter.
 - Respect `prefers-reduced-motion`: no camera animation, no drifting fog, no smooth scrolling.
diff --git a/before/tech.md b/after/tech.md
index 4c36cc9..c58e481 100644
--- a/before/tech.md
+++ b/after/tech.md
@@ -15,7 +15,7 @@ Use **bun** for everything.
 - `bun run build`: production build.
 - `bun run guard`: commit guard. It fails on definitive-guilt wording in UI copy or seed data, on a seeded event with no source article, and when `.kiro` is gitignored. It is run by `.githooks/pre-commit` and by the `guard-on-save` Kiro hook.
 - `bun run check:pb`: starts a throwaway PocketBase (port 8091, temp data dir), applies every migration, and checks API rules and integrity hooks. It never touches real `pb_data`.
-- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` (legacy, guarded) from `pb-modifications.json`, the schema source of truth. `stories` is excluded from it; `1763400150_stories.js` creates it and copies old articles.
+- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` (legacy, guarded) from `pb-modifications.json`, the schema source of truth. `stories` is excluded from it; `1763400150_stories.js` creates it and copies old articles; `1763400160_story_media_dates.js` adds `image_url` and `action_date` (150's output must stay byte-identical, so new story fields go in new migrations).
 - `bun run inspect:pb <data dir>`: read-only list of collections and row counts. Point it at a COPY of `pb_data`.
 - `bun run shots [paths]`: Playwright screenshots into `scripts/.shots`. Needs a dev server; set `SHOT_BASE` if it isn't on 5173.
 - Never run `bun run dev` in the foreground from an agent. Start it as a background process.
diff --git a/before/structure.md b/after/structure.md
index 1db012e..73f34a3 100644
--- a/before/structure.md
+++ b/after/structure.md
@@ -6,9 +6,9 @@
   - `atlas-state.svelte.ts`: context state kept across child pages (search, open regions, list scroll, `canGoBack`).
   - `atlas-sidebar.svelte`, `back-to-districts.svelte`, `+error.svelte`.
   - `map/`: `district-browser.svelte` (headline numbers, Command search + region accordions with story counts).
-  - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body (summary line, silence meter, story cards, data note).
-- `src/lib/stories/`: the stories model. `tags.ts` (11 tags, labels, icons), `rules.ts` (`publishProblem`, `silenceDays`, `districtStats`, `countByDistrict`), `legacy.ts` (old article to story mapping), `sample.ts` (dev-only `?sample` stories). Property tests next to them.
-- `src/lib/components/story-card.svelte`, `silence-meter.svelte`, `data-note.svelte`, `tag-chip.svelte`.
+  - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body (summary line, story cards with image, action and publication dates, data note).
+- `src/lib/stories/`: the stories model. `tags.ts` (11 tags, labels, icons), `rules.ts` (`publishProblem`, `storyDate`, `byTimelineDate`, `chronological`, `districtStats`, `visitedDistricts`, `countByDistrict`), `legacy.ts` (old article to story mapping), `sample.ts` (dev-only `?sample` stories). Property tests next to them.
+- `src/lib/components/story-card.svelte` (hotlinked feature image with placeholder), `data-note.svelte`, `tag-chip.svelte`.
 - `src/routes/admin/stories/[id]/`: review screen (extract, edit, approve, save draft, reject, retract).
 - `src/lib/atlas/links.ts`: `withSample`, `groupByRegion`.
 - `src/routes/admin/`: ingest and moderation (superuser only, via `hooks.server.ts`).
```


# Steering diff: compact case file, data note once per view (26 Nov 2026)

Generated with `git diff --no-index` against the files as they were before this change.

```diff
diff --git a/before/product.md b/after/product.md
index da8809f..50d3b38 100644
--- a/before/product.md
+++ b/after/product.md
@@ -10,7 +10,8 @@ Spec: `.kiro/specs/simplify-to-stories`. Collection `stories`: url (unique, cano
 - A district is "Stories reported" with at least one published story, otherwise "No stories yet". A story with several districts counts once in each. (The silence meter was discarded on 25 Nov.)
 - `image_url` is the outlet's feature image URL (og:image). Store the link only; never download or copy the file. Cards load it with no referrer and show a placeholder if it fails.
 - `action_date` is when the visit or action happened, as the story reports it (often empty). `published_at` is when the outlet published. The timeline date is `action_date`, falling back to `published_at`.
-- Every page shows the data note: story counts do not measure how much corruption exists, tags are not accusations, everything comes from news reports.
+- The data note (story counts do not measure how much corruption exists, tags are not accusations, everything comes from news reports) shows once per view, only where story data is shown: the map legend (when any district has stories and none is open) and a case file with stories.
+- District case files list compact story previews (grayscale image background, colour on hover or focus); a preview opens the full story in a dialog (desktop) or a stacked drawer (phone), with no history entry.
 - Never delete legacy collections or records. Their removal is a separate step the owner approves.
 
 ## Legacy ontology (superseded, kept read-only)
diff --git a/before/structure.md b/after/structure.md
index 73f34a3..fc17470 100644
--- a/before/structure.md
+++ b/after/structure.md
@@ -8,7 +8,7 @@
   - `map/`: `district-browser.svelte` (headline numbers, Command search + region accordions with story counts).
   - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body (summary line, story cards with image, action and publication dates, data note).
 - `src/lib/stories/`: the stories model. `tags.ts` (11 tags, labels, icons), `rules.ts` (`publishProblem`, `storyDate`, `byTimelineDate`, `chronological`, `districtStats`, `visitedDistricts`, `countByDistrict`), `legacy.ts` (old article to story mapping), `sample.ts` (dev-only `?sample` stories). Property tests next to them.
-- `src/lib/components/story-card.svelte` (hotlinked feature image with placeholder), `data-note.svelte`, `tag-chip.svelte`.
+- `src/lib/components/story-card.svelte` (compact preview button: hotlinked grayscale image background, placeholder), `story-details.svelte` (full story; shown by `case-file.svelte` in a dialog, or a nested drawer when `inDrawer`), `data-note.svelte`, `tag-chip.svelte`.
 - `src/routes/admin/stories/[id]/`: review screen (extract, edit, approve, save draft, reject, retract).
 - `src/lib/atlas/links.ts`: `withSample`, `groupByRegion`.
 - `src/routes/admin/`: ingest and moderation (superuser only, via `hooks.server.ts`).
```
