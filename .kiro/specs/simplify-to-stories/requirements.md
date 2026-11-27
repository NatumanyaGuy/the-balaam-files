# Requirements: Simplify to stories

## Introduction
The detailed ontology (ghosts, visits, events and, before that, allegations, actions, outcomes, evidence, people, orgs and aliases) is too heavy for the time left (deadline Fri 4 Dec 2026, 2:00 PM PST). The product becomes a news-story tracker in the style of Transparency International's Health Atlas: one record per news story, tagged by type and linked to districts. Duplicates are not merged. The real `pb_data` is in the OLD eight-table schema; ontology v2 (migration 200) has never been applied to it.

Supersedes: `ontology-v2` (all), `haunted-map` (status and levels only).

## Requirement 1: Stories collection
**User story:** As the archive's owner, I want one record per news story, so that I can keep up with coverage before the deadline.

### Acceptance criteria
1. The system SHALL have a `stories` collection with: `url` (unique, stored canonical), `outlet`, `title`, `published_at`, `summary` (max 600 characters), `districts` (multi-relation to `districts`), `tags` (multi-select), `source_type` (`independent_news`, `ministry`, `syndicated`, `opinion_analysis`), `original_url` (optional), `state` (`draft`, `published`, `retracted`) and `legacy_id` (old article id for migrated rows).
2. Tags SHALL come from the fixed list: `ghost_workers`, `ghost_pupils`, `ghost_projects`, `ghost_schools`, `bribery_jobs`, `misused_funds`, `interdiction`, `arrest`, `investigation`, `court`, `pushback`.
3. The public API SHALL list and view only `state = "published"` stories. Create, update and delete SHALL be superuser only.
4. WHEN a second story has the same canonical URL as an existing one THEN the system SHALL reject it. Two outlets covering the same visit SHALL produce two stories.
5. `pb-modifications.json` SHALL include `stories`, and a test SHALL fail if the valibot schemas drift from it.
6. Public sign-up SHALL be closed: the default `users` collection SHALL have every API rule set to superuser only.

## Requirement 2: Publishing rules
### Acceptance criteria
1. A story SHALL NOT be published without a summary, at least one district, a source URL and at least one tag. The SvelteKit server and a PocketBase hook SHALL both enforce this.
2. WHEN a summary contains definitive-guilt wording THEN publishing SHALL be blocked (the same linter as `bun run guard`).
3. Article text SHALL NOT be stored. Summaries are in the owner's words (the LLM proposes, a person approves).

## Requirement 3: Data migration
### Acceptance criteria
1. No existing collection or record SHALL be deleted. `stories` is created alongside the old collections.
2. The migration SHALL create exactly one story per existing article, with `legacy_id` set to the article's id.
3. Tags and districts SHALL be inferred through the `evidence` rows that cite the article (allegation, action, outcome, event). A story missing a summary, district or tag SHALL stay `draft`.
4. The down migration SHALL remove only rows with `legacy_id`, and drop `stories` only if it is then empty.
5. Migration 200 (ontology v2) SHALL do nothing unless `BALAAM_APPLY_ONTOLOGY_V2=1` is set, so it never drops the old tables on the real instance.
6. The migration SHALL be run first on a backup copy and the counts compared, before the owner applies it to real data.

## Requirement 4: Admin approval flow (SvelteKit, not the PocketBase dashboard)
### Acceptance criteria
1. WHEN the admin pastes a URL THEN the server SHALL fetch it (SSRF-safe), create a draft story and open its review page.
2. IF the URL already exists THEN the admin SHALL see a warning naming the existing story and its state, and no record is created.
3. IF a page cannot be fetched or is too short THEN the admin SHALL be offered a paste-text fallback with the URL prefilled.
4. The extraction SHALL return exactly `title`, `outlet`, `published_at`, `summary`, `districts[]`, `tags[]`, `source_type`, validated with valibot.
5. The review screen SHALL show every proposed field as editable, plus warnings, and the buttons Approve (publish), Save draft and Reject. Reject deletes the draft. A published story can be retracted.
6. Admin routes SHALL require a valid PocketBase superuser token, checked on the server. Writes SHALL happen only from server code.

## Requirement 5: Public views
### Acceptance criteria
1. The map SHALL shade each district by silence (days since its most recent published story), with a separate grey for districts with no stories, and a legend with text labels and counts.
2. The map sidebar SHALL show headline numbers: districts visited (out of 136), stories collected, last updated.
3. The district page SHALL show a one-line summary, a silence meter, and story cards (outlet, date, summary, tags, source link).
4. Silence days SHALL equal today minus the latest published story date, never negative, ignoring drafts and retracted stories.
5. A story with several districts SHALL count once in each.
6. Every page SHALL show a note: story counts do not measure how much corruption exists, tags are not accusations, and everything comes from news reports.
7. The district page SHALL say that silence reflects what outlets published, not whether anyone acted.

### Revision (25 Nov): silence meter discarded
- 5.1 **Superseded (silence meter discarded, 25 Nov).** Replaced by 5.8.
- 5.4 **Superseded (silence meter discarded, 25 Nov).**
- 5.7 **Superseded (silence meter discarded, 25 Nov).**
8. The map SHALL show each district as "Stories reported" (at least one published story, red) or "No stories yet" (grey), with a two-row legend giving a text label and a count for each.
9. The district page SHALL show a summary line, then story cards (feature image, outlet, action date, publication date, summary, tags, source link), newest timeline date first.

### Revision (26 Nov): compact case file, data note once per view
- 5.6 **Superseded (26 Nov): the data note shows once per view, only where story data is shown.** Replaced by 5.10.
- 5.9 is revised: the district page SHALL show a summary line, then a compact preview for every story (image background, grayscale by default and colour on hover or keyboard focus, dark overlay, outlet, date, title of at most two lines, at most two tags plus "+N more", "View more"). Activating a preview SHALL open the full story (image, title, action date, publication date, summary, all tags, source link) in a dialog on desktop and in a drawer stacked on the case file on phones. Closing SHALL return focus to the preview. Opening a story SHALL NOT add a history entry.
10. The data note SHALL appear in the map legend when at least one district has stories and no district is open, and at the end of a case file that has stories. It SHALL NOT appear on the home page, the About page, the sidebar footer, or a case file with no stories.

## Requirement 7: Feature image
### Acceptance criteria
1. WHEN a link is fetched THEN the system SHALL store the page's feature image URL (`og:image`, then `og:image:secure_url`, `twitter:image`, `twitter:image:src`, `link[rel=image_src]`) in `stories.image_url`, resolved to an absolute URL.
2. Only http and https URLs of at most 2000 characters SHALL be stored. Pasted text has no image.
3. The image file SHALL NOT be downloaded or stored. Cards load it from the outlet, lazily, with `referrerpolicy="no-referrer"` and an empty `alt` (decorative).
4. IF the image is missing or fails to load THEN the card SHALL show a placeholder.
5. The admin SHALL be able to edit or clear the image URL on the review page, with a preview.

## Requirement 8: Action date
### Acceptance criteria
1. `stories.action_date` (optional) SHALL hold the date the visit or announced action happened, as the story reports it.
2. The extraction SHALL propose `action_date` (eight fields in total). It SHALL be null when the story does not say, and SHALL NOT default to the publication date.
3. An invalid action date SHALL be cleared with a warning. An action date after the publication date SHALL produce a warning.
4. The timeline date of a story SHALL be `action_date`, falling back to `published_at`. Stories with neither sort last.
5. Migration 160 SHALL set the action date of migrated stories to the earliest date among the old article's linked actions, outcome actions and events.

## Requirement 9: Admin before the migration is applied
### Acceptance criteria
1. IF the `stories` collection does not exist THEN admin pages SHALL load and show a banner asking the owner to restart PocketBase, instead of returning a 500.
2. Ingest actions SHALL refuse with that message (HTTP 503), and the review page SHALL return a 503 with it.

## Requirement 6: Regression (must still work after the change)
1. Admin routes redirect to `/admin/login` without a valid superuser token; `/admin` responses carry `cache-control: no-store` and `x-robots-tag: noindex, nofollow`.
2. URL fetching stays SSRF-safe, and article text is held in memory only.
3. District matching uses the canonical 136 districts with the corrected spellings (Kalangala, Kitagwenda, Rubirizi, Sembabule) and city-in-district rules.
4. On phones, opening a district uses the shallow route and the drawer; the district list sheet is a shallow entry; Back closes both.
5. `?sample` stays on internal atlas links and the "SAMPLE DATA (development only). These are not real allegations." notice is shown.
6. The sidebar district list reaches every district without the map.
7. Focus moves to the case-file heading when a district opens, and to the About heading on load.
8. `prefers-reduced-motion` is respected (no camera animation).
9. Text contrast is at least 4.5:1. Red is used only for haunting, and meaning always carries a text label.
10. `bun run guard` blocks definitive-guilt wording in UI copy and seed data, and fails if `.kiro` is ignored.
11. The AnchorPop patch and the `maplibre-gl` pin stay; their tests pass.
12. The home-page archive health badge still works.
13. Legacy tests (status derivation, parity, fixtures) keep passing until the owner approves their removal.

## Out of scope
- The timeline page.
- Removing legacy collections or code (a later step the owner must approve).
