# Design: The haunted map

> **Partially superseded by `simplify-to-stories` (status and levels).** Districts are now coloured by silence (days since the latest published story), not by ghost status. Navigation, layout and accessibility design still apply.

## Overview
`/map` and `/district/<slug>` live in the `src/routes/(atlas)/` route group. Its layout holds a shadcn-svelte inset sidebar (modelled on the `dashboard-01` block): the map in `Sidebar.Inset`, the sidebar docked on the right. Layouts stay mounted while you move between their child pages, so the MapLibre map is created once and the camera can animate between districts. Only the sidebar content (the child page) changes.

```mermaid
flowchart TB
  subgraph G["src/routes/(atlas)/"]
    L["+layout.server.ts: districts, levels, sample"]
    LS["+layout.svelte: Provider · map · AtlasSidebar<br/>selected = navigating district ?? current district"]
    M["map/+page.svelte → district-browser.svelte<br/>Command search + region accordions"]
    D["district/[slug]/+page.svelte<br/>Back to districts + case file"]
    E["+error.svelte: No such district"]
  end
  L --> LS
  LS -- children --> M
  LS -- children --> D
  click["Map click / list row / search Enter"] --> goto["goto('/district/slug', { replace: on a district, reset: false })"]
  back["Back to districts"] --> q{"came from /map?"}
  q -- yes --> hist["history.back()"]
  q -- no --> link["link to /map"]
```

## Components
- **`(atlas)/+layout.server.ts`**: loads districts, haunting levels and the `sample` flag. It reads only the `sample` search param, so it doesn't run again between districts.
- **`(atlas)/+layout.svelte`**: Provider, map, floating `Sidebar.Trigger`, visually hidden `<h1>`. `selected` comes from `navigating.to` while a navigation is in flight, so the camera starts moving on click, and from `page.params.slug` otherwise. `afterNavigate` records whether the current district was reached from `/map` (`canGoBack`). Map clicks call `goto` with `replace` when already on a district and `reset: false`.
- **`(atlas)/atlas-state.svelte.ts`**: context class kept across child pages: search `query`, `openRegions`, `listScroll`, the sidebar `scroller` element, and `canGoBack`.
- **`(atlas)/atlas-sidebar.svelte`**: `Sidebar.Root side="right"`, renders the child page, saves the list's scroll position on scroll, opens the phone sheet when a district opens, footer sample notice.
- **`(atlas)/map/district-browser.svelte`**: header (home `Button`, title, intro); `Command.Root` wrapping only the input and results, so its arrow-key and Enter handling never reaches the accordions; `Accordion.Root type="multiple"` bound to `openRegions`, rows as `Button variant="ghost" size="lg"` links. Restores the scroll position on mount.
- **`(atlas)/back-to-districts.svelte`**: a real link to `/map` that calls `history.back()` instead when `canGoBack`, so Forward still works and the list returns as it was.
- **`(atlas)/district/[slug]/`**: server load (slug validation, 404), page (back button, shared `case-file.svelte`, heading focus, scroll to top).
- **`src/lib/atlas/links.ts`**: `withSample(href, sample)` and `groupByRegion(districts)`, unit tested.
- **`src/lib/components/haunted-map.svelte`**: MapLibre via `svelte-maplibre-gl`. Feature state for the selected district is applied only after the map's `load` event (it throws "Style is not done loading" before that, which matters on a direct load of `/district/<slug>`).
- **`src/lib/components/ui/accordion`, `ui/command`**: hand-written shadcn-style wrappers over bits-ui (the CLI stalls when run by an agent). The command input overrides `@tailwindcss/forms` input styles.

## Layout decisions
- The inset's built-in margin classes target a left sidebar via `peer-data-*`. With the sidebar on the right, the sidebar comes after the inset and the inset sets `md:m-2 md:mr-0` itself, plus `mr-2` when collapsed.
- `--sidebar: var(--muted)` is set on the Provider, scoping it to the atlas. The phone sheet is portalled outside the Provider, so it also gets `data-[mobile=true]:bg-muted`.
- `--sidebar-width: 26rem`; the phone width stays at the component default (18rem).
- Closed accordion panels stay in the DOM (hidden), so the browser's find-in-page can still reach them.

## Search
bits-ui Command's built-in scorer (subsequence matching), so "kampla" finds Kampala. District aliases were considered as `keywords`, but the PocketBase `aliases` collection is admin-only (`listRule: null`) and also holds person aliases, so search uses names only.

## Theme
Tokens in `src/routes/layout.css`: `--background #050706`, greys for surfaces, `--haunt-0` grey and `--haunt-1..3` a red ramp. The map's `COLORS` constant holds hex copies (MapLibre can't read CSS variables): haunt `#222222 #742e2b #b02a2d #e62b34`, ground `#030403`, outline `#050706`, highlight `#f2f2f2`, lake `#0f0f0f`.

## Error handling
- The district load validates the slug (`^[a-z0-9-]+$`) and returns 404 for unknown districts; `(atlas)/+error.svelte` shows it in the sidebar and the map stays.

## Testing
- Unit: `districts.test.ts` (data set, `districtBounds`) and `links.test.ts` (`withSample`, `groupByRegion`).
- Behaviour: headless Chromium against a dev server on port 5199 at 1280×800 (mouse) and 390×844 (touch). Checks that the map canvas is the same element after every navigation, URL changes, scroll and open-region restore, search results and keyboard selection, direct loads, the 404 state, `?sample` persistence, and console errors.
