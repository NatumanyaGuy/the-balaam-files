# Product: The Balaam Files

A news-story tracker for allegations and announced actions at Uganda's Ministry of Local Government, drawn only from news articles about Minister Balaam Barugahara's Expose the Corrupt campaign, in the style of Transparency International's Health Atlas. One record per news story, tagged by type and linked to districts. The map marks the districts with published stories, and each district lists its stories with their images and tags. Stories carry the date the action happened, for a later timeline that follows Balaam's visits over time.

## Stories (current model)
Spec: `.kiro/specs/simplify-to-stories`. Collection `stories`: url (unique, canonical), outlet, title, published_at, summary (own words, 2 to 3 sentences, max 600 characters), districts (several allowed), tags, source_type (independent_news, ministry, syndicated, opinion_analysis), original_url, state (draft, published, retracted), legacy_id. Plus `districts` (unchanged) and `corrections`.
- Fixed tags: ghost_workers, ghost_pupils, ghost_projects, ghost_schools, bribery_jobs, misused_funds, interdiction, arrest, investigation, court, pushback. Tags describe what a story reports. They are not accusations.
- No merging. Only an identical canonical URL is blocked; two outlets covering one visit are two stories.
- Publish needs a summary, a source URL, at least one tag, one main district (or, for a roundup, at least two districts), and no definitive-guilt wording in the summary.
- Main district: `stories.districts` is the list of districts a story counts in. An ordinary story has exactly one (where the visit or action happened). `is_roundup` is an explicit flag for a story that reports something specific in each of several districts; it counts once in each. Districts an article only names go in `mentioned_districts` ("Also named"), are shown as text and are never counted. The extractor proposes all three and the reviewer confirms; the headline never adds a district. Published stories that list several districts without the flag (older ones) stay as they are, are listed under "Needs a main district" in admin ingest, and get the rule when their districts or flag change.
- A district is "Stories reported" with at least one published story, otherwise "No stories yet". (The silence meter was discarded on 25 Nov.)
- Journey mode (`/journey`): the campaign stop by stop, oldest first. A stop is one district set over a visit: published stories about the same districts at most 3 days apart (by timeline date) are one stop; a later visit is a new stop; a roundup is one stop. A stop with no action date is labelled "date from publication". Undated stories are left out and counted. Slideshow controls over the map: Previous at the left edge and Next at the right edge, each naming the stop it goes to and hidden at the ends. On large screens (lg) they are full-height dark gradient edges, not buttons; on smaller screens round buttons. Top left: Exit (back to the page the journey was opened from, or the map for a shared link), "Stop n of N" and a progress bar. No autoplay. Arrow keys step; on phones a sideways swipe on the panel header steps. On desktop the panel has no buttons or how-to text of its own. Phones (< 768px): nothing journey-related floats over the map except a one-line legend ("Current / Earlier / Not yet"); the panel header holds the controls (‹, "Stop n of N" with a progress bar, ›, Exit; 44px targets; ‹/› are named "Previous stop: …" / "Next stop: …"), then the district and a date line. The panel peeks (header only) and its grip (tap, or drag up/down) shows the stories as text rows (`story-row.svelte`) with the one-line data note; the state is kept across steps (`atlas.journeyExpanded`). New stops slide in from the side they were reached from; every Svelte transition goes through `motion()` (`#lib/motion.svelte.ts`) so none run under reduced motion. Map trail: current stop outlined, earlier stops red, the rest grey, each with a legend label. Steps replace the history entry (shareable `?stop=<id>`, Back leaves the journey).
- `image_url` is the outlet's feature image URL (og:image). Store the link only; never download or copy the file. Cards load it with no referrer and show a placeholder if it fails.
- `action_date` is when the visit or action happened, as the story reports it (often empty). `published_at` is when the outlet published. The timeline date is `action_date`, falling back to `published_at`.
- The data note (story counts do not measure how much corruption exists, tags are not accusations, everything comes from news reports) shows once per view, only where story data is shown: the map legend (when any district has stories and none is open) and a case file with stories.
- District case files list compact story previews (grayscale image background, colour on hover or focus of that card only: it is a named Tailwind group, `group/card`, because the sidebar root is an unnamed `group`); a preview opens the full story in a dialog (desktop) or a stacked drawer (phone, 85% of the screen). Opening a story is a shallow history entry, so Back closes the story first and then the case file. On phones the case-file drawer opens at 95% and can be dragged to a 45% peek.
- Never delete legacy collections or records. Their removal is a separate step the owner approves.

## Legacy ontology (superseded, kept read-only)
The sections below describe the ontology v2 code that is still in the repo but no longer drives the public site. The real `pb_data` is still in the older eight-table schema (allegations, actions, outcomes, evidence and others); migration 200 is a no-op unless `BALAAM_APPLY_ONTOLOGY_V2=1`.

Seven collections: `districts`, `articles`, `visits`, `ghosts`, `events`, `ingest_jobs`, `corrections`. The schema source of truth is `pb-modifications.json`. There are no people, organisations or aliases tables, and none may be reintroduced.
- A **visit** is one occasion in one district.
- A **ghost** is one alleged thing, of kind worker, pupil, teacher, school, project, payroll or other_graft. Literal ghosts get their own record. Other allegations are grouped by theme per visit (for example jobs for bribes, land sales, misused funds), never one record per sentence.
- An **event** is something that happened or was said. It cites exactly one article. It belongs to a ghost, a visit, or both, never neither.
- Visit-level counts (for example 29 interdicted) are events with `count` and `count_note`. The same visit can have different counts from different articles. Keep all of them.
- Framing on each event is `reported_fact`, `quoted_allegation` or `official_statement`. Rebuttals are `disputed` events.
- Accused people are stored as roles in `ghosts.accused_roles` (for example "District Education Officer"), never as names, unless the owner explicitly decides otherwise.
- Our own summaries and excerpts are short. Excerpts are under 15 words. Never store article text.

### Legacy status rules (derived, never typed in)
Only events that are published and cite a published article count. Visit-level events do not drive a ghost's status.
- **Stage**, highest rank wins and independent of order: reported < action_ordered (directive, interdiction_ordered, arrest_ordered) < investigating < charged.
- **Laid to rest** (stage `resolved`): at least one counted `convicted`, `acquitted` or `recovered` event. `charged` alone stays haunting. Laid to rest is not a verdict. An acquittal also lays a ghost to rest.
- **Conflict:** `convicted` together with `acquitted` gives stage `disputed`, and the ghost stays haunting.
- **disputed events (rebuttals):** they never lay a ghost to rest. With no outcome they set stage `disputed`. With an outcome, the outcome wins and an `isDisputed` flag remains.
- **lifted:** it cancels only earlier orders, by event date. An undated lifted event cancels every order, and an undated order is cancelled by any lifted event. The ghost does not rest, and a `wasLifted` flag is set.
- **no_update:** no effect on status. It only moves the "as of" date.
- `ghosts.status` is a cache written by the derive function through a PocketBase hook. Whatever is typed in is overwritten.

## Content rules
- Allegations are allegations. Name people only as "alleged" or "concerning", never as findings of fact. Do not use definitive-guilt wording (thief, criminal, guilty, looted, corrupt as a description of a person, and similar). `bun run guard` blocks it in UI copy and seed data.
- Court-outcome words (convicted, acquitted, sentenced) appear only in a sentence that attributes them ("an outlet reported", "alleged", "said").
- Sample fixtures (`/map?sample`, dev server only) must always show the "SAMPLE DATA (development only). These are not real allegations." notice.
- Seed fixtures are drafts and never public. Anything we could not read in the source is left empty, not invented.
- Cities are counted with the district that contains them. The district list is the canonical 136 (135 districts plus Kampala), with corrected spellings (Kalangala, Kitagwenda, Rubirizi, Sembabule).
- The About page (`/about`, linked from the hero) covers: what the project is, where the information comes from, how to read stories, tags, the map and the two dates, and what the archive cannot tell you.
- Summaries never name accused individuals; use roles ("a district official").

## Visual language
- Black and white. Background `#050706`, near-white text, greys in between (tokens in `src/routes/layout.css`).
- Red is the only accent: `--haunt-visited` (districts with stories) and `--status-haunted`. Districts with no stories use the grey `--haunt-none`.
- Other status colours are greys and always carry a text label. Never convey meaning by colour alone.
- Display type is Fraunces (`font-display`), body is Inter.
- Respect `prefers-reduced-motion`: no camera animation, no drifting fog, no smooth scrolling.

## Accessibility
- Text contrast at least 4.5:1 against the background.
- Everything on the map is also reachable without it: the district list in the sidebar has the same links.
- When a case file opens, move focus to its heading. On the About page, focus moves to the page heading on load.
