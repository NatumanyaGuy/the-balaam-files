# Design: Simplify to stories

## Data
`stories` (see requirements 1). `url` is stored as `canonicalizeUrl(url)` (lower-case host, no fragment, tracking parameters removed). Its unique index enforces requirement 1.4. The PocketBase hook in `pb/pb_hooks/stories.pb.js` re-canonicalises on every write with the JS mirror in `pb/pb_hooks/stories.js`, so a direct API write cannot store a variant.

Old collections stay. They are legacy and are listed for later removal in `tasks.md`.

### Migrations
| File | Effect on the real (old-schema) instance |
|---|---|
| `1763400000_init_schema.js` | already applied |
| `1763400100_review_publish.js` | already applied |
| `1763400150_stories.js` | creates `stories` and copies articles into it |
| `1763400200_ontology_v2.js` | no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1` |

`bun run check:pb` sets the flag for the legacy v2 checks, and also runs a separate throwaway instance without the flag, seeded with old-schema rows, to test the stories migration.

### Legacy mapping (one story per article)
`legacy_id` = article id; `url`, `outlet`, `title`, `published_at`, `state` copied; `summary` = `own_summary` trimmed to 600 characters; `source_type` = `independent_news`. Districts and tags come from the evidence rows that cite the article:

| Old record | Tag |
|---|---|
| allegation `employee`, `teacher`, `payroll` | `ghost_workers` |
| allegation `student` | `ghost_pupils` |
| allegation `project` | `ghost_projects` |
| allegation `other` | `bribery_jobs` (bribe, job, recruit) or `misused_funds` (fund, money, misus, divert, embezzl) by keyword, else none |
| action `interdiction`, `suspension` | `interdiction` |
| action `arrest_order` | `arrest` |
| action `investigation`, `audit` | `investigation` |
| outcome `charged`, `convicted`, `acquitted` | `court` |

Districts: allegation and action `district`; outcome via its action's district; event `district` through `evidence.event`. A published article whose story would fail the publish rule is copied as `draft`.

The mapping is written once in `pb/pb_hooks/stories.js` (used by the migration) and mirrored in `src/lib/stories/legacy.ts`. `stories-parity.test.ts` runs both on the same inputs.

## Pure rules (`src/lib/stories/rules.ts`)
- `publishProblem(story)`: first missing field, or null.
- `isDuplicateUrl(url, existing)`: compares canonical URLs.
- `storyDate(s)`: `action_date` if valid, else `published_at`, else null. `byTimelineDate` (newest first) and `chronological` (oldest first, for the future journey) are total orders: ties by `updated` then id; undated last.
- `countByDistrict(stories)`: each story once per distinct district.
- `districtStats(stories)`: per slug `{ count, lastPublished }` (latest timeline date). `visitedDistricts(stories)`: slugs with at least one published story.
- The silence meter (`silenceDays`, levels) was removed on 25 Nov.

## Media and dates (25 Nov)
- `stories.image_url` (url) and `stories.action_date` (date) are added by `1763400160_story_media_dates.js`, generated from `pb-modifications.json`. Migration 150's embedded definition excludes them, so its output is byte-identical.
- The image is read at fetch time (`extract.ts`, `safeImageUrl`) and hotlinked on cards; files are never copied.
- `action_date` is proposed by the extraction (8 fields) and confirmed on the review page.

## Ingest
New files beside the legacy ones (`story-*.ts`). The URL is fetched with the existing SSRF-safe fetcher and Readability. The text goes into `textCache` under the story id. Extraction uses Groq structured output with the valibot `StoryExtraction` schema (7 fields). `validateStory` returns warnings only. District names are matched with the existing matcher: exact and likely matches are pre-selected, others are suggestions, unmatched names are reported. The proposal is written into the draft story; warnings are returned once and the wording and checklist checks are recomputed on page load.

## Admin
- `/admin/ingest`: URL form and paste form, list of drafts. Success redirects to the review page.
- `/admin/stories/[id]`: Extract, editable fields, district picker, tags, checklist. Actions: `extract`, `save`, `approve`, `reject` (deletes draft), `retract`, `restore` (retracted to draft).
- `/admin`: counts per story state.

## Public
The `(atlas)` layout loads published stories and districts and returns `visited`, `stats` and `headline`. The map colours visited districts `--haunt-visited` and the rest `--haunt-none`. The district page loads that district's published stories. On phones the shallow state carries only that district's case-file data.

## Case file (26 Nov)
Compact `story-card.svelte` previews open `story-details.svelte`: `Dialog` on desktop, `Drawer.NestedRoot` when the case file is inside the phone drawer (`inDrawer`). The open story is local state, not a route, so Back still closes the case file. Focus returns to the preview via `onCloseAutoFocus`.

## Data note
`src/lib/components/data-note.svelte`, once per view: the map legend's short form (stories exist and no district open) and the end of a case file with stories.
