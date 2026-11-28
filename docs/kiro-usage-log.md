# Kiro usage log

## 2026-11-24: Ontology v2 (ghosts, visits, events)

### Why
The eight-table ontology (actions, allegations, evidence, outcomes, people, orgs, aliases, status_events) was heavier than the project needs. It stored people and organisations, which risks naming individuals, and it spread one story over many linked records. The owner replaced it with seven collections (`pb-modifications.json`): districts, articles, visits, ghosts, events, ingest_jobs, corrections. Status is now derived from events, and accused parties are roles only.

### What Kiro did
- **Plan first.** Read the repo, reported what depended on the old ontology, asked three questions (validation library, status mapping, cached status and merging), got answers, then wrote and got approval for a task plan.
- **Library decision.** The brief said Zod. The repo uses valibot, and the owner confirmed valibot. Only `fast-check` was added.
- **Schemas and types.** `src/lib/ontology/enums.ts` and `collections.ts` (valibot Record and Input schemas for all seven collections). A test fails if they drift from `pb-modifications.json`.
- **Status derivation.** `src/lib/ontology/status.ts` with the agreed mapping, written test first. Five fast-check properties cover the five invariants. A first run of the "outcome never moves back to reported" property found that adding an acquittal to a conviction gives `disputed`, not `resolved`. The property was corrected to say "never reported", and the design table documents the conflict case.
- **Ingester.** New extraction schema (article, visits, findings, events). The validator enforces the grouping rule by merging repeated `other_graft` themes within a visit, drops orphan events, strips name-like accused roles, and rejects excerpts of 15 words or more. People and organisation matching was removed. Only districts are matched.
- **PocketBase.** A generated migration (`bun run build:migration`) that drops the old collections and keeps districts. Integrity hooks and a JS mirror of the status rules, with a parity test. `bun run check:pb` rewritten and run on a throwaway instance. It passes, including the whole migration chain.
- **Guards.** `bun run guard`, `.githooks/pre-commit`, and a Kiro `guard-on-save` hook. The guard checks UI copy and seed data for guilt wording, that every seeded event cites an article, and that `.kiro` is not gitignored.
- **Fixtures.** Two draft fixtures. The sources could not be read in full (see below), so only verifiable content was stored.
- **About page** at `/about`, linked from the hero. Written in plain language. It was a page section, then a dialog, then a page again because the dialog grew taller than the viewport. Stages show a grey lucide icon plus label (`StageBadge`). The Kiro ghost is recoloured to monochrome (`GhostMark`); `static/kiro-color.svg` is unchanged.
- **Docs.** Steering files updated (diff in `docs/steering-diff.md`), spec in `.kiro/specs/ontology-v2/`.

### What Kiro could not do
- It could not read either article in full. The Monitor piece was only reachable through an MSN copy that would not load, so the Busia fixture uses public search snippets. The Observer piece could not be found, so the Kisoro fixture uses only its headline. Dates were left unknown, and the Kisoro URL is a placeholder.
- It did not run the migration on real data, and did not touch `pb_data`.
- It could not install git hooks. The folder is not a git repository.
- The Svelte MCP `svelte-autofixer` was not available, so Svelte files were checked with `bun run check` and in a headless browser.

### Checks run
`bun run check` (0 errors, 0 warnings), `bun run test`, `bun run guard`, `bun run check:pb` (throwaway instance), `bun run build`.

## 2026-11-24: AnchorPop `position-visibility` deprecation warning
### Why
Chrome logged "The `position-visibility: anchors-visible` value has been deprecated" on `/map`. AnchorPop 1.0.0 declares that value in its popover base rule (`dist/AnchorPop.svelte`, line 548). An `@supports (position-visibility: anchor-visible)` override in `district-tooltip.svelte` changed the computed value but not the warning, because Chrome reports the deprecation when it parses the text.
### What Kiro did
- Patched the library with `bun patch anchorpop` and `bun patch --commit`. The patch (`patches/anchorpop@1.0.0.patch`, listed under `patchedDependencies` in `package.json`) deletes that one line. It adds no comment inside the library file, so the preservation test that hashes every other line still holds.
- `district-tooltip.svelte` supplies `position-visibility: anchor-visible` under `@supports`, with a comment describing the patch.
- Tried the planned `@supports not (...) { position-visibility: anchors-visible }` fallback. Chrome still warned, so it was removed (first option in the design's Open Risk). Engines that know only `anchors-visible` no longer hide the tooltip when its anchor is clipped. It has `pointer-events: none` and is short-lived, so the impact is small. This departs from requirement 2.4 in `bugfix.md`, which still needs updating.
- Checked with `scripts/check-anchorpop-console.ts` (0 deprecation messages, tooltip `position-visibility` is `anchor-visible`) and `scripts/check-anchorpop-preservation.ts` (matches baseline), against a dev server started with `--force`. `bun run test` passes.
### Removing the patch
When AnchorPop ships `anchor-visible`, upgrade it, run `bun patch --remove anchorpop` (or delete the `patchedDependencies` entry and the patch file), and drop the override in `district-tooltip.svelte` if the library covers it.

## 2026-11-24/25: Simplify to stories
### Why
The ontology (ghosts, visits, events, and before that allegations, actions, outcomes and evidence) was too heavy for the deadline (4 Dec 2026). The owner asked for a news-story tracker in the style of Transparency International's Health Atlas: one record per story, tagged and linked to districts, no merging. Spec: `.kiro/specs/simplify-to-stories`.

### What Kiro did
- **Plan first.** Read the repo, produced an inventory (KEEP, CHANGE, REMOVE), and asked questions. The owner answered: real data is on the old eight-table schema; Reject deletes a draft; valibot, not Zod; drop the timeline; guard migration 200; map shows silence only; extraction warnings shown once.
- **Found a data-loss risk.** Migration 200 (ontology v2) deletes the old tables and PocketBase runs pending migrations on start. It is now a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1` (only `check:pb` sets it). Backed up `pb_data` first; the real `pb_data` was never written to.
- **Model.** `stories` collection in `pb-modifications.json`, valibot `Story` schemas, `src/lib/stories/` (tags, rules, legacy mapping, sample). `pb/pb_hooks/stories.js` mirrors the rules; a parity test runs both.
- **Migration 150** (generated, additive): creates `stories`, closes public sign-up on `users`, copies each old article into one story with tags and districts from its evidence rows. Down removes only migrated rows. Run against a copy of the backup: every old row kept, 0 articles to copy.
- **Property tests (fast-check):** URL uniqueness over link variants, publish needs summary, district, URL and tag, silence days equal today minus the latest published date and are never negative, multi-district stories count once in each, the migration keeps one story per article and up then down restores the state, and JS/TS parity.
- **Ingest.** New 7-field extraction schema and prompt, validator (bad dates, sentence count, guilt wording, copied 8-word runs), district matching. A link or pasted text becomes a draft story; the text stays in memory only.
- **Admin.** `/admin/ingest` keeps the link and paste forms and lists drafts. New `/admin/stories/[id]` review page: Extract, editable fields, district picker, tags, live checklist, Approve, Save draft, Reject (deletes), Retract, Move back to draft. The server rechecks the publish rule and wording on every submit; a PocketBase hook repeats it.
- **Public.** Map shaded by silence with a separate grey for no stories, legend with text and counts, tooltip with story count, headline numbers, per-district counts in the list. District case file: summary line, silence meter, story cards, data note. The phone drawer carries only that district's stories in history state. Data note on every page. Home and About rewritten.
- **Guard** also scans story sample summaries and story seed JSON. Checked that it fails on a planted guilt word.

### Bugs found while checking
- `districts ?= id` matches nothing for a PocketBase multi-relation; it must be `districts.id ?= id`. Found by loading a district page against a throwaway PocketBase.
- A property test compared `-0` with `0`; fixed in the test.

### What Kiro could not do
- The Svelte MCP `svelte-autofixer` was not available; Svelte files were checked with `bun run check` and headless screenshots.
- It did not restart the owner's PocketBase (8090) or apply anything to real data.

### Checks run
`bun run check` (0 errors, 0 warnings), `bun run test`, `bun run guard`, `bun run check:pb` (throwaway instances, old-schema and v2 phases), `bun run build`, headless page checks and screenshots against a throwaway PocketBase.

## 2026-11-25: Images and action dates, silence meter discarded
### Why
The owner discarded the silence meter, asked for each story's feature image so district pages are simply a list of stories and tags, and asked for the date of the action (not only the publication date) for a later timeline that follows Balaam's visits. The `/admin` dashboard also returned a 500 ("Missing collection context") because the owner's PocketBase had not applied the stories migration.

### What Kiro did
- **Plan first**, with three questions answered by the owner: link to the outlet's image (never copy it), one action date per story, map shows visited or not.
- **Admin guard.** `storiesReady()` treats a 404 as "not migrated yet". Admin pages show a restart banner; ingest actions and the review page answer 503 with the same message. Checked headless against a throwaway PocketBase without `stories`.
- **Silence removed** from rules, map, case file, About, home and sidebar copy, steering and spec (old requirements marked superseded). `silence-meter.svelte` deleted.
- **Timeline helpers.** `storyDate` (action date, else publication date), `byTimelineDate` and `chronological` total orders, `visitedDistricts`. Property tests: fallback, antisymmetry, transitivity, input-order independence, undated last, drafts never counted.
- **Map** has two states, "Stories reported" (red) and "No stories yet" (grey), with a two-row legend and counts.
- **Migration 160** (generated) adds `image_url` and `action_date` and sets migrated stories' action dates from the old linked actions, outcome actions and events. Migration 150's generated output was kept byte-identical. `check:pb` covers up, down of 160 alone, down of 150, and up again.
- **Ingest.** The feature image is read from `og:image` and similar tags, resolved to an absolute URL, http(s) only. The extraction has eight fields including `action_date`, with warnings for invalid dates and an action date after publication. The review page gained an image preview and Clear button and an action date field.
- **District page** is a list of story cards: hotlinked image (lazy, no referrer, decorative) with a ghost placeholder, action and publication dates, summary, tags, source link.

### Things found while checking
- The image previews in this session were cached from an earlier run, so the first screenshots looked unchanged. Re-reading under new names showed the new UI.
- A long PowerShell string replacement hung the shell twice; file edits were done with the editor tools instead.
- The owner restarted their PocketBase during the work; read-only API checks show the live instance applied 150 and 160.

### Checks run
`bun run check` (0 errors, 0 warnings), `bun run test`, `bun run guard`, `bun run build`, `bun run check:pb`, headless public and admin checks and screenshots against throwaway PocketBase instances.

## 2026-11-26: Compact case file, data note once per view
### Why
The district sidebar was crowded. The owner asked for small previews that open the full story in a dialog (desktop) or drawer (phone), story cards with the image as a grayscale background that turns to colour on hover, and the data note shown only where story data is.

### What Kiro did
- `story-card.svelte` is now a compact button: image background (grayscale, colour on hover or keyboard focus), dark gradient, outlet, date, two-line title, two tags plus "+N more", "View more".
- New `story-details.svelte`. `case-file.svelte` opens it in a `Dialog` on desktop and a `Drawer.NestedRoot` over the phone case-file drawer (`inDrawer`). No history entry, so Back still closes the case file. Focus returns to the preview.
- Data note: map legend (when stories exist and no district is open) and the end of a case file with stories. Removed from the sidebar footer and the root layout.
- Spec (5.6 superseded, 5.9 revised, 5.10), steering and steering diff updated.

### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`, 16 headless checks (cards, placeholders, dialog contents, Escape and focus return, note counts per page, phone nested drawer, no page errors) and screenshots against a throwaway PocketBase.

## 2026-11-25: One main district per story
### Why
The ingester pre-filled every district an article named, so a Kanungu baraza story that also mentioned Kabale, Rukiga, Kisoro and Rukungiri counted in all five. The owner wanted one main district per story, with an explicit roundup for stories that really cover several.
### What Kiro did
- `stories.districts` now means "districts the story counts in": exactly one for an ordinary story, two or more when `is_roundup`. New fields `is_roundup` (bool) and `mentioned_districts` (relation, "Also named", never counted). Map and count code is unchanged.
- Rule in `rules.ts` (`main_district`, `roundup_districts` problems, `needsDistrictReview`), mirrored in `pb/pb_hooks/stories.js` and enforced in `stories.pb.js`. The rule applies only when `is_roundup` is known, so migration 150's output (old article mapping) is byte-identical. Migrated stories (`legacy_id`) keep the old rule until their districts or flag change.
- Extractor: new prompt rule 6, two new schema fields, `settleDistricts` in `validate-story.ts` (keeps the first district, moves the rest to "Also named", warnings `many_districts_not_roundup`, `roundup_with_one_district`, `title_district_mismatch`). The headline never adds a district.
- Review screen: "Main district" picker, "covers several districts" checkbox, separate "Also named" list. Ingest page lists published stories that need a main district.
- Public: "Also named" line and "Covers several districts" label.
- New migration `1763400170_story_main_district.js` (hand-written, additive, reversible). `pb-modifications.json` has the fields; `build-migration.ts` keeps them out of migration 150.
### Real database
Backed up `pb/pb_data` to `pb/pb_data_backup_2026-11-25_pre-main-district`, dry-ran the migration on a copy, then ran `pocketbase migrate up` on the real directory. No story row was changed (every story reads `is_roundup = false`). Two published stories list several districts and show in the "Needs a main district" list. The running `pocketbase serve` must be restarted to load the new schema.
### Checks run
`bun run check` (0/0), `bun run test` (408), `bun run guard`, `bun run check:pb`.

## 2026-11-25: Taller phone drawer, map loading indicator
### Why
On phones the case-file drawer opened at half height and its list could not be scrolled to the end. The map was a blank box until MapLibre mounted.
### What Kiro did
- Drawer snaps are now 0.45 (peek) and 0.85 (opens here), in `src/lib/atlas/drawer.ts`. The header (handle and "Back to the map") drags it; the case file below scrolls at both heights (`data-vaul-no-drag`), with bottom padding for the part of the drawer below the screen edge and the home indicator.
- Root cause of "opens at the first snap": vaul-svelte 1.x sets `--snap-point-height` from `ctx.activeSnapPointIndex`, which the root context doesn't expose, so it always uses snap 0 until the first snap animation. The drawer overrides that variable with its own value (`--district-drawer-offset` on `<html>`).
- The map camera follows the drawer height (`atlas.drawerSnap`) and its padding is clamped (`districtPadding`), so the district stays visible above the drawer and `fitBounds` cannot throw.
- `map-loading.svelte`: the pulsing Kiro mark (`static/kiro-color.svg`, purple, accepted by the owner) over the map until MapLibre's `load`. Server-rendered, `role="status"`, fades out; the pulse stops under reduced motion.
### Checks run
`bun run check` (0/0), `bun run test` (416, including property tests for the drawer helpers), `bun run guard`, `scripts/check-phone-drawer.ts` (16 checks at 390x844 with touch: opening height, touch scroll at both heights, drag to peek, nested story drawer, close and reopen, overlay present before load and gone after, no page errors), and screenshots.

## 2026-11-25: Back closes drawers in order (shallow routing)
### Why
The owner wanted the phone district drawer at 95% and the story drawer at 85%, and every drawer open tracked in history (https://svelte.dev/docs/kit/shallow-routing): Back closes the story, then the district. Desktop story dialogs behave the same.
### What Kiro did
- Heights: `DRAWER_SNAPS` [0.45, 0.95]; story drawer `85svh`.
- `App.PageState.story`. `openStory` pushes a shallow entry on the same URL, keeping the district state; `closeStory` goes back. `case-file.svelte` reads the open story from `page.state.story`, for both the dialog and the stacked drawer. `closeDistrict` goes back two entries when a story is open.
- A drawer reported "closed" twice on a swipe (release, then the open prop), and the second `history.back()` closed the district as well. `closeStory` now goes back at most once per shown story (`storyShown` resets it, including after Forward).
- Direct phone landing on `/district/<slug>`: `adoptLanding` replaces that entry with `/map` and pushes the shallow district entry; the drawer holds the district and the camera holds its frame during the swap. First Back closes the drawer; a reload still opens the district.
- Pure plans with tests in `district-nav-plan.ts`: `planCloseDistrict`, `planOpenStory`, `planCloseStory`, `planLanding`.
### Checks run
`bun run check` (0/0), `bun run test` (425), `bun run guard`, `scripts/check-phone-drawer.ts` (41 checks, phone and desktop: heights, scroll, peek, Back/Forward order, Esc and swipe closing through history, direct landing and reload, focus return, no page errors).

## 2026-11-25: Journey mode
### Why
The owner wanted visitors to follow the campaign district by district, in the order the stories report it (answers 1=a, 2=a, 3=a; 3-day window and 6-second Play accepted).
### What Kiro did
- `src/lib/stories/journey.ts`: `buildJourney` groups published stories into stops (same district set, dates at most 3 days apart; a later visit is a new stop; a roundup is one stop), orders them by first day, gives each a stable id (`2026-11-18-kanungu`), marks `dateBasis` ("date from publication" when no story in the stop gives an action date) and counts undated stories. `trailAt`, `stopIndex`, `firstStopFor`. Property tests.
- `/journey` (in `(atlas)`, so the map stays mounted): `+page.server.ts` builds all stops and reads only `sample`; `+page.ts` picks the stop from `?stop=`, so stepping doesn't refetch. Steps use `goto(..., { replace: true })`: shareable URL, Back leaves the journey.
- `journey-panel.svelte`: stop header, Previous / Play / Next, story previews, undated count, data note. Play every 6 s; any click, key or wheel stops it, so does the last stop or a hidden tab; not offered under reduced motion. Arrow keys step (not while typing or with a story or sheet open). Focus moves to the stop heading after a step; `aria-live` announces stops.
- Desktop: the panel is the sidebar page. Phones: `journey-mobile.svelte`, a non-modal panel over the map, its height passed to the map; the sidebar sheet keeps the district list.
- Map trail mode (`trail` prop): earlier stops red, current stop red and outlined, the rest grey; legend "Current stop / Earlier stops / Not reached yet" with counts; camera fits the stop (`districtsBounds`), clear of the phone panel and the lifted legend. Clicking a district jumps to its first stop.
- `story-overlay.svelte`: the story dialog / stacked drawer / plain drawer, shared by case files and the journey (history-driven, focus back to the preview). `toCaseFileStory` in `case-file.ts`.
- Entry points: home hero, map sidebar, About page section.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`, `scripts/check-journey.ts` (35 checks, desktop, reduced motion and phone), `scripts/check-phone-drawer.ts` (41 checks, unchanged behaviour).

## 2026-11-26: Journey slideshow controls
### Why
The owner found the journey's Previous / Play / Next buttons hard to see inside the panel and wanted slideshow controls on the sides of the screen (answers 1=a Play bar bottom centre with progress, 2=a remove the panel buttons, 3=a swipe on the phone panel header).
### What Kiro did
- `journey-controls.svelte` over the map: Previous / Next arrows at the map edges, each labelled with its target stop ("Next: Mbale · 7 May 2026", also the accessible name) and hidden at the ends; Play bar at the bottom centre with Play / Pause, "Stop n of N" and a progress bar that also fills through the 6 s wait. No Play under reduced motion. On desktop the bar shares the legend's row (raised above it when the row is too narrow); on phones panel → Play bar → legend from the bottom, and the camera keeps the stop clear of all three and of the arrows.
- Stepping, Play and the keys moved from the panel into `JourneyPlayer` (`journey-player.svelte.ts`) with pure helpers in `journey-controls-logic.ts` (property tests). A click on an arrow keeps focus on it; keys and swipes move focus to the stop heading. The panel has a "Go to the journey controls" button for keyboard users, since the controls come earlier in the page.
- Phones: a sideways swipe on the panel header (`touch-action: pan-y`, at least 50 px and 1.5× more sideways than vertical) steps; vertical scrolling and the story row are unaffected.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`, `scripts/check-journey.ts` (59 checks: desktop, reduced motion, phone incl. raw touch swipes and bounding-box overlap checks), `scripts/check-phone-drawer.ts` (41).
Note: in emulated Chrome, Playwright's tap right after this script's raw touch swipes is unreliable even after gestures the app never handles, so the check taps stories before the swipes and clicks after them.

## 2026-11-26: Journey without Play, shaded edges, Exit, transitions
### Why
The owner wanted the journey to feel like a slideshow rather than a set of buttons: no Play, an Exit, progress at the top left, shaded edges instead of buttons on large screens, no how-to text in the sidebar, and Svelte transitions.
### What Kiro did
- Removed Play (timer, stop-on-interaction listeners, `playBarPlacement`, `PLAY_EVERY_MS`); `journeyProgress` is now just the stop's place in the journey.
- `journey-controls.svelte`: top left Exit + "Stop n of N" + progress bar (CSS width transition). On lg screens Previous / Next are full-height dark gradient edges (`bg-linear-to-r/l`, faded at both ends with a mask, darker on hover or focus, chevron nudges outwards), stopping above the legend, the zoom buttons, the progress box and the sidebar button; below lg the round buttons stay. The camera leaves room for the wider edges and the top-left box.
- `JourneyPlayer.exit()`: Back to the page the journey was opened from (`canGoBack`, set by the layout's `afterNavigate`), else `goto('/map')` for a shared link.
- Removed the "Use the arrows..." paragraph from the sidebar panel.
- Transitions: the controls fade in and out with the journey; arrows fade at the ends; arrow labels fade when their target changes; the stop header and each story card fly in from the side of travel (`JourneyPlayer.direction`, staggered, intro only so two stops never share the panel); the phone panel flies up. `#lib/motion.svelte.ts` `motion(ms)` returns 0 under reduced motion, because Svelte transitions (Web Animations) are not shortened by layout.css.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`, `scripts/check-journey.ts` (65 checks incl. Exit from the map and from a shared link, edge geometry on desktop and round arrows on phones, animations when stepping and none under reduced motion), `scripts/check-phone-drawer.ts` (41).

## 2026-11-26: Hierarchy on the journey edges and the home links
### Why
The owner found the journey's side controls ("Next: Mbale · 7 May 2026") flat, and the three home page buttons all alike. Answers: keep the proposed second lines; no red on the journey link hover.
### What Kiro did
- `arrowParts` (replaces `arrowLabel`, tested): kicker "Next stop" / "Previous stop", the district name(s), the date (plus "date from publication"), and the accessible name "Next stop: Mbale, 7 May 2026". The edges and round buttons show three lines: small spaced capitals, the district in Fraunces semibold (the main line), the date in muted text; on lg the chevron sits beside the text on the outer side. The button's `aria-label` carries the same words in order.
- Home page: "Enter the haunted map" is the one solid button (map-pin icon, "Every district, by story", arrow that nudges right on hover/focus); "Follow the journey" is an outline button (route icon, "The campaign, stop by stop", neutral hover); "About this project" is a quiet text link with the info icon. They stack full width on phones.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`, new `scripts/check-home.ts` (20 checks: targets, names incl. second lines, one solid button, About not a box, 4.5:1 contrast on every line, phone stacking, focus ring), `scripts/check-journey.ts` (68, incl. the arrow's accessible name and the district line in the display face, bold, larger than the kicker), `scripts/check-phone-drawer.ts` (41).

## 2026-11-27: Calmer phone journey, one card hover at a time
### Why
The phone journey stacked six layers over a small map, and hovering one story card coloured every card. Answers: peek panel that expands, text rows, no visible next-stop teaser.
### What Kiro did
- Hover: `story-card.svelte` used an unnamed `group`, and `ui/sidebar/sidebar.svelte`'s root is `group peer`, so `group-hover:` matched the whole sidebar. Now `group/card`; the journey arrows use `group/arrow` too.
- Phones: `journey-controls.svelte` renders only the arrow-key handler; the panel header has ‹ / "Stop n of N" + progress / › / Exit (44px, aria-labels from `arrowParts`), the district and one date line (built as one string; Svelte trimmed the space before " · date from publication"). The grip is a button (tap, or a vertical drag with `touch-action: none`) that shows the stories as `story-row.svelte` text rows, the undated count and the one-line data note; `atlas.journeyExpanded` keeps the state across steps; `slide`/`fade` via `motion()`. The legend is one line ("Current / Earlier / Not yet") above the panel. Collapsed panel 149px at 390×844, expanded 274px (cap 60svh).
### Checks run
`bun run check` (0/0), `bun run test` (449), `bun run guard`, `bun run build`, `scripts/check-journey.ts` (92, incl. per-card hover and focus on desktop, the phone header controls, peek/expand by tap and drag, text rows, data note once, no animations under reduced motion), `scripts/check-phone-drawer.ts` (41), `scripts/check-home.ts` (20).
## 2026-11-28: Page navigation progress bar
### Why
Moving between pages gave no feedback while data loaded. Answers: show it only for slow navigations (over 150 ms), full page navigations only, thin near-white bar.
### What Kiro did
- `src/lib/components/nav-progress-logic.ts` (pure, property-tested): `SHOW_DELAY_MS`, `isPageChange` (pathname differs; `?stop=` journey steps and hash changes don't count), `nextProgress` (trickle capped at 90%).
- `src/lib/components/nav-progress.svelte`, mounted once in `src/routes/+layout.svelte`: reads `navigating` from `$app/state`, shows `role="progressbar"` (`aria-label="Loading page"`, `bg-foreground`, 2px, fixed, `pointer-events-none`, `z-50`) after the delay, trickles, jumps to 100% and fades on arrival. Under reduced motion (via `reducedMotion` from `#lib/motion.svelte.ts`) it is a static full-width bar with no interval or transition. Shallow entries never set `navigating`, so they show nothing.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`, `bun run build`. A temporary Playwright script (removed) on a dev server at port 5199 delayed the About page's assets by 1.5 s: the bar appeared, was static at 100% under reduced motion, was gone after arrival, and did not appear with no delay.
## 2026-11-28: Story card transitions in the case file
### Why
Case file cards appeared all at once, and the story dialog's zoom felt slow and unconnected. Answers: stagger the cards with a fade and small rise, shorten the dialog's zoom and fade.
### What Kiro did
- `case-file.svelte`: each story card's `<li>` has `in:fly|global` (y 12px, 280 ms, `cubicOut`), delayed 40 ms per card and capped at the 8th card. `|global` makes it play when the case file opens or the district changes, not only when a single card is added. Durations go through `motion()`, so reduced motion shows the cards at once.
- `story-overlay.svelte`: the desktop dialog uses `duration-150` (was 200) and `motion-reduce:duration-0`.
### Checks run
`bun run check` (0/0), `bun run guard`. A temporary Playwright script (removed) on a client-side navigation to `/district/gulu?sample`: card opacity rose in a staggered way (0.90 and 0.45 on the first sample, both near 1 shortly after), and was 1.00 straight away under reduced motion.
## 2026-11-28: Tag meanings in a tooltip
### Why
`tag-chip.svelte` showed a tag's meaning with the native `title` attribute. The owner asked for the installed shadcn tooltip instead.
### What Kiro did
- `tag-chip.svelte`: the badge is the `Tooltip.Trigger` (through the `child` snippet) and `Tooltip.Content` shows `TAG_INFO[tag].meaning`, with its own `Tooltip.Provider` (300 ms delay) so it works on pages outside the sidebar provider. The `title` attribute is gone. The meaning is also printed as text on the About page and in admin; story cards and story details show it only in the tooltip.
### Checks run
`bun run check` (0/0), `bun run guard`. A temporary Playwright script (removed) hovered a chip on `/about` and on `/district/gulu?sample`: no `title` attribute, tooltip with the meaning shown.
## 2026-11-28: Tag tooltip no longer opens with the story dialog
### Why
Opening a story moved focus to the first focusable element in the dialog, which was a tag chip (a `Tooltip.Trigger`), and bits-ui opens a tooltip on focus.
### What Kiro did
- `tag-chip.svelte`: `ignoreNonKeyboardFocus` on the `Tooltip.Provider`, and `tabindex={-1}` on the `Badge` after the `{...props}` spread, so the dialog never focuses a chip. The tooltip opens on hover only.
- Limitation: chips are not reachable by keyboard or touch, so on story cards and in story details the tag meanings are hover-only. The About page and admin print them as text.
### Checks run
`bun run check` (0/0), `bun run test`, `bun run guard`. A temporary Playwright script (removed) on `/district/gulu?sample`: no tooltip after opening a story by mouse, by keyboard (Enter on the card), or in the phone drawer (390x844); hovering a chip still shows the meaning.
