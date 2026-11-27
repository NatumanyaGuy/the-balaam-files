# Tech stack and conventions

## Stack
- SvelteKit 3.4 with Svelte 5 runes (`runes: true` forced for project files, async and remote functions enabled in `vite.config.ts`).
- TypeScript, Tailwind CSS 4, shadcn-svelte components (bits-ui) under `src/lib/components/ui`.
- PocketBase is the data store, accessed through `src/lib/server/pb.ts`. The app is deployed with `@sveltejs/adapter-node`.
- Validation and types use **valibot** (not Zod). Collection schemas (including `Story`) are in `src/lib/ontology/collections.ts`. The ingester's extraction schema (`story-extraction-schema.ts`, seven fields) converts to JSON Schema for Groq with `@valibot/to-json-schema`.
- Property-based tests use `fast-check` with vitest.
- Maps use `maplibre-gl` with `svelte-maplibre-gl`. Hover tooltips use `anchorpop` (CSS anchor positioning).

## Package manager and commands
Use **bun** for everything.
- `bun run check`: svelte-check (must report 0 errors and 0 warnings).
- `bun run test`: vitest, single run.
- `bun run build`: production build.
- `bun run guard`: commit guard. It fails on definitive-guilt wording in UI copy or seed data, on a seeded event with no source article, and when `.kiro` is gitignored. It is run by `.githooks/pre-commit` and by the `guard-on-save` Kiro hook.
- `bun run check:pb`: starts a throwaway PocketBase (port 8091, temp data dir), applies every migration, and checks API rules and integrity hooks. It never touches real `pb_data`.
- `bun run build:migration`: regenerates `pb/pb_migrations/1763400200_ontology_v2.js` (legacy, guarded) from `pb-modifications.json`, the schema source of truth. `stories` is excluded from it; `1763400150_stories.js` creates it and copies old articles; `1763400160_story_media_dates.js` adds `image_url` and `action_date` (150's output must stay byte-identical, so new story fields go in new migrations).
- `bun run inspect:pb <data dir>`: read-only list of collections and row counts. Point it at a COPY of `pb_data`.
- `bun run shots [paths]`: Playwright screenshots into `scripts/.shots`. Needs a dev server; set `SHOT_BASE` if it isn't on 5173.
- Never run `bun run dev` in the foreground from an agent. Start it as a background process.

## Dev server for headless checks
The developer usually has their own dev server on port 5173. Agents should start their own:
`bun run dev --port 5199 --strictPort` (add `--force` after dependency changes). The first load after dependency optimisation can return 504 "Outdated Optimize Dep", so request the page once to warm up before testing.
Headless Chromium renders MapLibre with a plain `chromium.launch()`. Do not add SwiftShader flags; they make map screenshots time out.

## Ontology rules enforced in code (legacy ontology v2 rules are kept until removal is approved)
- `pb-modifications.json` is the schema source of truth. `src/lib/ontology/collections.test.ts` fails if the valibot schemas drift from it. The only deliberate addition is `ghosts.merged_into`.
- PocketBase can't express some rules, so `pb/pb_hooks/integrity.pb.js` enforces them for every writer. An event belongs to a ghost or a visit. An excerpt is under 15 words. A published event needs a published article. `accused_roles` holds roles, not names. `ghosts.status` is always recomputed from events, and a typed-in value is overwritten.
- `pb/pb_hooks/ontology.js` mirrors `src/lib/ontology/status.ts`. `pb-parity.test.ts` runs both on the same inputs. Change one, change the other.
- Never run a migration against real `pb_data` without a backup and the developer's approval. The ontology v2 migration drops the old collections, so it returns early unless `BALAAM_APPLY_ONTOLOGY_V2=1` (only `check:pb` sets it). The real instance is still on the old eight-table schema.
- Stories: `pb/pb_hooks/stories.js` mirrors `src/lib/stories/rules.ts` and `legacy.ts` (publish rule, canonical URL, legacy mapping); `stories-parity.test.ts` runs both. `stories.pb.js` canonicalises URLs and blocks publishing incomplete stories or guilt wording. The `users` collection is closed (all rules superuser only).

## Imports and SvelteKit APIs
- Use the `#lib` alias (`#lib/components/...`, `#lib/server/...`), not `$lib`.
- Use `$app/env` for `browser`/`dev`. `$app/environment` is deprecated in this version.
- The map and district pages share the `(atlas)` layout, so navigate between them with normal links and `goto`. The one exception is phones: opening a district goes through `openDistrict`/`closeDistrict` in `(atlas)/district-nav.ts`, which uses a shallow route (`page.state.district`) to show the case file in `district-drawer.svelte` over `/map`. The phone's district list sheet is also a shallow entry (`page.state.sheet`, via `openSheet`/`closeSheet`, wired through `Sidebar.Provider`'s `openMobile`/`onOpenMobileChange`); picking a district from it replaces that entry. An open story (desktop dialog and phone stacked drawer) is a shallow entry too (`page.state.story`, via `openStory`/`closeStory`, keeping the rest of `page.state`), so Back closes it before the case file; `closeStory` goes back at most once per opened story because a drawer can report "closed" twice, and `closeDistrict` goes back two entries when a story is open. A phone that lands directly on `/district/<slug>` is swapped by `adoptLanding` to `/map` plus a shallow district entry, so the first Back closes the drawer. Journey steps are not shallow: `goToStop` uses `goto('/journey?stop=<id>', { replace: true, reset: false })`; the journey reuses `page.state.story` for its stories. Don't add other shallow routes there. If shallow routing is needed elsewhere, use `goto(url, { shallow: true, state })` (`pushState`/`replaceState` are deprecated). `goto`'s `noScroll`/`keepFocus` are replaced by `reset: false`.
- Keep `?sample` on internal atlas links with `withSample` from `#lib/atlas/links.ts`.

## Pinned dependency: maplibre-gl
`maplibre-gl` is pinned to `~6.16.0`. `svelte-maplibre-gl` 2.2.1 (latest) reads an internal camera property that maplibre-gl removed in 6.17, which throws `Cannot read properties of undefined (reading 'center')` on every camera move. Remove the pin only after a fixed `svelte-maplibre-gl` release.

## MapLibre gotchas
- Set the worker URL with Vite: `import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'` and `setWorkerUrl(workerUrl)`. Without it the map renders as an empty box.
- Import `maplibre-gl/dist/maplibre-gl.css` locally and pass `autoloadGlobalCss={false}` (no CDN).
- MapLibre can't read CSS variables or `oklch()`. Map colours are hex copies of the theme tokens in `layout.css`; update both together.

## AnchorPop gotchas
- `AnchorPopConfig` fields are `$state` accessors, so `{...config}` spreads nothing. Pass props explicitly.
- Move anchors with `left`/`top`, never `transform` (Safari doesn't track transformed anchors).
- Feature-detect with `CSS.supports('anchor-name: --a')` and only show hover tooltips for `(hover: hover) and (pointer: fine)`.

## shadcn-svelte
- The CLI can stop at interactive prompts when run by an agent. Ask the developer to run `bun x shadcn-svelte@latest add <component>` if it hangs. `ui/dialog`, `ui/accordion` and `ui/command` were written by hand over bits-ui for that reason.
- `@tailwindcss/forms` styles bare inputs; components with their own input box (e.g. `command-input`) reset `border-0 p-0 focus:ring-0`.
- The installed separator uses `data-vertical` / `data-horizontal` variants, not `data-orientation`.
- AGENTS.md asks for the Svelte MCP `svelte-autofixer` on every Svelte file written. Use it when available; otherwise rely on `bun run check`.
