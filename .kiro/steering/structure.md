# Project structure

- `src/routes/+page.svelte`: home page (stacks on phones, side by side from `lg`). The hero links to `src/routes/about/+page.svelte`, the About page (background and how to read the data).
- `src/routes/(atlas)/`: route group for the haunted map. Its layout keeps the map mounted across `/map`, `/district/<slug>` and `/journey`.
  - `+layout.server.ts` / `+layout.svelte`: data (districts, levels, sample) and the shadcn `Sidebar.Provider` with the map in `Sidebar.Inset`, sidebar on the right.
  - `atlas-state.svelte.ts`: context state kept across child pages (search, open regions, list scroll, `canGoBack`).
  - `atlas-sidebar.svelte`, `back-to-districts.svelte`, `+error.svelte`.
  - `map/`: `district-browser.svelte` (headline numbers, Command search + region accordions with story counts).
  - `district/[slug]/`: case file in the sidebar; `case-file.svelte` holds its body (summary line, story cards with image, action and publication dates, data note).
  - `story-overlay.svelte`: the full story over a case file or the journey (`dialog` desktop, `nested` on the phone district drawer, `drawer` on its own), driven by `page.state.story`.
  - `journey/`: `/journey`. `+page.server.ts` builds all stops (reads only `sample`), `+page.ts` picks the stop from `?stop=` and the map trail, `journey-panel.svelte` (stop header, swipe on the phone header, "Go to the journey controls", stories, data note), `journey-controls.svelte` (slideshow controls over the map, rendered by the layout: shaded side edges on lg or round arrows below it, Exit and progress at the top left, arrow keys), `journey-player.svelte.ts` (`JourneyPlayer`, one per layout in context: `step`, `exit`, step `direction` for the slide-in, prev/next targets), `journey-controls-logic.ts` (pure: `targetIndex`, `journeyProgress`, `swipeStep`, `arrowParts`), `journey-nav.ts` (`goToStop`: replaces the entry). On phones `(atlas)/journey-mobile.svelte` shows the panel over the map and reports its height (`atlas.journeyInset`); the sheet keeps the district list. `scripts/check-journey.ts` checks it in headless Chromium.
- `src/lib/stories/`: the stories model. `tags.ts` (11 tags, labels, icons), `rules.ts` (`publishProblem`, `storyDate`, `byTimelineDate`, `chronological`, `districtStats`, `visitedDistricts`, `countByDistrict`), `journey.ts` (`buildJourney` stops, `trailAt`, `stopIndex`, `firstStopFor`, journey legend labels), `case-file.ts` (`CaseFileStory`, `toCaseFileStory`), `legacy.ts` (old article to story mapping), `sample.ts` (dev-only `?sample` stories). Property tests next to them.
- `src/lib/components/story-row.svelte` (one-line text row for a story, used by the phone journey panel). Inside the sidebar, always use named Tailwind groups (`group/card`, `group/arrow`): the shadcn sidebar root has an unnamed `group`, so plain `group-hover:` would react to the whole sidebar.
- `src/lib/components/story-card.svelte` (compact preview button: hotlinked grayscale image background, placeholder), `story-details.svelte` (full story; shown by `case-file.svelte` in a dialog, or a nested drawer when `inDrawer`), `data-note.svelte`, `tag-chip.svelte`.
- `src/routes/admin/stories/[id]/`: review screen (extract, edit, approve, save draft, reject, retract).
- `src/lib/atlas/links.ts`: `withSample`, `groupByRegion`.
- `src/lib/atlas/drawer.ts`: phone case-file drawer heights (`DRAWER_SNAPS` 0.45 peek and 0.95 open, `OPEN_SNAP`), `drawerCover`/`drawerOffset`, and `districtPadding` (camera padding above the drawer, clamped so `fitBounds` never throws). `(atlas)/district-drawer.svelte` opens at 0.95 (the story drawer stacked on it is 85svh); its case file scrolls (`data-vaul-no-drag`) at both heights and the header drags it. vaul-svelte 1.x always positions a drawer at its first snap before the first animation (its `--snap-point-height` reads a context getter that doesn't exist), so the drawer overrides that variable from `--district-drawer-offset` on `<html>`. `atlas.drawerSnap` lets the map reframe when the height changes. `scripts/check-phone-drawer.ts` checks it in headless Chromium (needs a dev server, uses `?sample`).
- `src/routes/admin/`: ingest and moderation (superuser only, via `hooks.server.ts`).
- `src/lib/components/haunted-map.svelte`: MapLibre choropleth. Props `visited`, `stats`, `selected` (camera zooms to it), `onselect`, `bottomInset` (phone drawer or journey panel cover; the camera reframes when it changes), `trail` (journey mode: passed and current districts, journey legend, camera fits the current stop with `districtsBounds`). Until MapLibre's `load` it shows `map-loading.svelte` (pulsing `static/kiro-color.svg`, `role="status"`, server-rendered, fades out).
- `src/lib/components/stage-badge.svelte`: stage as lucide icon plus text label (labels in `src/lib/ontology/stage-display.ts`). `ghost-mark.svelte`: the Kiro ghost, monochrome, colour set with `text-*`.
- `src/lib/components/district-tooltip.svelte`: AnchorPop hover tooltip over the map.
- `src/lib/components/ui/`: shadcn-svelte components. `dialog/`, `accordion/` and `command/` were hand-written over bits-ui.
- `src/lib/data/districts.ts`: district GeoJSON, `UGANDA_BOUNDS`, `districtBounds(slug)`, `districtsBounds(slugs)`, `HAUNT_LABELS`. Data is generated by `bun run build:map` from `scripts/build-map.ts`.
- `src/lib/ontology/`: collection schemas (now including `Story`) and the LEGACY ontology v2 code (superseded by stories; kept until removal is approved).
  - `enums.ts`: picklists mirroring the PocketBase selects, outcome and order kinds, display labels.
  - `collections.ts`: valibot Record and Input schemas and types for the seven collections, the 15-word `Excerpt`, `nameLikeRoles`.
  - `status.ts`: `publicEvents`, `deriveGhostStatus`, `deriveOntology` (map levels), `mergeGhosts`. Pure functions, with property tests in `status.test.ts`.
  - `seed.ts`: `SeedRecords` and `checkSeed`, used by the guard and the tests.
  - `sample.ts`: development-only sample snapshot for `/map?sample`.
  - `fixtures/`: two seed fixtures (Busia, Kisoro), `convert.ts`, and `NOTES.md` listing the findings that do not fit the ontology.
  - `pb-parity.test.ts`: checks that `pb/pb_hooks/ontology.js` agrees with the TypeScript rules.
- `src/lib/guard/`: `copy.ts` (wording scan of Svelte copy) and `gitignore.ts` (`.kiro` must not be ignored). Run by `scripts/guard.ts`.
- `src/lib/server/`: PocketBase access, ingest pipeline (`ingest/story-*.ts` for stories; the older article/visits/findings/events files are legacy), district matching (`matching/`, no people or organisations), `stories.ts` (public story loading), rate limiting.
- `pb/` (sibling of `app/`): `pb_migrations/` (`1763400150_stories.js`; the ontology v2 migration is generated and guarded), `pb_hooks/integrity.pb.js`, `ontology.js` (legacy), `stories.pb.js` and `stories.js`.
- `.githooks/pre-commit` runs the guard. `.kiro/hooks/guard-on-save.json` runs it on save.
- `scripts/`: data build, `build-migration.ts`, seeding, `check-pb-rules.ts`, `guard.ts`, screenshots.
- `docs/`: `kiro-usage-log.md` (what changed and why) and `steering-diff.md`.

Tests live next to the code as `*.test.ts` and run with vitest in the node environment.
