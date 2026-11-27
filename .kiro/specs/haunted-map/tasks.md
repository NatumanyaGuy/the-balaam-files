# Implementation plan: The haunted map

> **Partially superseded by `simplify-to-stories` (status and levels).**

- [x] 1. Render the district map with MapLibre
  - Replace the SVG map with `svelte-maplibre-gl` layers over the generated GeoJSON.
  - Bundle the MapLibre worker with Vite (`?worker&url`) and import its CSS locally.
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Pin maplibre-gl to ~6.16.0
  - svelte-maplibre-gl 2.2.1 crashes on camera moves with maplibre-gl 6.17+.
  - _Requirements: 2.1_

- [x] 3. Black-and-white theme
  - Rewrite the colour tokens in `layout.css`; red only for haunting levels.
  - Regenerate the map's hex palette from the tokens.
  - _Requirements: 5.1, 5.2_

- [x] 4. Home page on phones
  - Stack text above the image under `lg`, normal scrolling, no horizontal scroll.
  - _Requirements: 5.3_

- [x] 5. `districtBounds(slug)` helper, test first
  - Tests in `districts.test.ts`; implementation with a lazily built map.
  - _Requirements: 2.1_

- [x] 6. Camera follows the selected district
  - `fitBounds` to the district or to Uganda; instant with reduced motion.
  - _Requirements: 2.1, 2.4, 5.4_

- [x] 7. Inset sidebar layout (dashboard-01 style)
  - shadcn `sidebar` added by the developer via the CLI.
  - District list grouped by region; dialog removed.
  - _Requirements: 3.2, 3.3, 3.4_

- [x] 8. Case file in the sidebar with shallow routing
  - Shared `case-file.svelte`; focus moves to its heading.
  - Stale-load guard and `replace` when switching districts.
  - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8_

- [x] 9. AnchorPop hover tooltip
  - Hidden anchor at the projected label point; mouse and anchor-positioning browsers only.
  - _Requirements: 4.1, 4.2, 4.3_

- [x] 10. Right-hand muted sidebar, case file replaces the list
  - Sidebar on the right at 26rem with `--muted` background; no top bar; floating toggle.
  - "Back to districts" restores the list's scroll position.
  - _Requirements: 2.3, 2.4, 3.1, 3.3, 3.4_

- [x] 11. Helpers `withSample` and `groupByRegion`, test first
  - `src/lib/atlas/links.ts` with `links.test.ts`.
  - _Requirements: 2.9, 6.1_

- [x] 12. Shared `(atlas)` layout so the map stays mounted
  - `/map` and `/district/[slug]` under one layout; real navigation replaces shallow routing.
  - Camera zooms on click via `navigating.to`; feature state waits for the map's `load` event.
  - `+error.svelte` shows "No such district" in the sidebar.
  - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.9_

- [x] 13. Back to districts with restored list state
  - `history.back()` when the district was opened from `/map`, otherwise a link to `/map`.
  - Search text, open regions and scroll position kept in atlas state.
  - _Requirements: 2.3, 2.4, 2.8_

- [x] 14. Region accordions, bigger buttons, Lucide arrows
  - Hand-written `ui/accordion`; rows and back buttons are shadcn `Button`s.
  - _Requirements: 6.1, 6.2, 6.5_

- [x] 15. Fuzzy district search
  - Hand-written `ui/command` over bits-ui Command; aliases left out (admin-only collection).
  - _Requirements: 6.3, 6.4_

- [x] 16. Screenshot tooling and checks
  - `scripts/shots.ts` uses plain headless Chromium and waits for the map canvas.
  - `bun run check`, `bun run test`, `bun run build` pass.
  - _Requirements: all_
