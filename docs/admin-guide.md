# Admin guide
For the person who adds news stories to The Balaam Files. Admin pages are for the PocketBase superuser only, checked on the server for every request, and are not indexed by search engines. Public sign-up is closed.

## Start the app
1. Copy `.env.example` to `.env` and fill in `PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD` and `GROQ_API_KEY`. `POCKETBASE_URL` defaults to `http://127.0.0.1:8090`.
2. Start PocketBase from the `pb/` folder, then start the app (`bun run dev`).
3. Open `/admin/login` and sign in with the superuser account.

## Add a story
1. Open **Ingest** in the top bar and paste the story's link. Select **Fetch story**.
   - If the same link (after removing tracking parameters, `#` fragments and trailing slashes) is already in the archive, you get a warning naming that story and a link to it. Nothing is created.
   - If the page is paywalled, blocked or too short, nothing is created and **Paste the text instead** opens with the link filled in. Paste the article text and select **Use pasted text**.
2. A draft opens on its review page. Select **Extract with AI**. The AI proposes the title, outlet, date, summary, districts, tags and source type, and writes them into the draft.
3. Read every field and fix what is wrong:
   - **Summary**: 2 to 3 sentences, in your own words, at most 600 characters. Describe allegations as allegations. Never name an accused person; use a role.
   - **Districts**: exact and likely matches are pre-selected. Uncertain matches are offered as buttons, and names that matched nothing are listed. Type in the box to add a district; select × to remove one.
   - **Tags**: what the story reports, not accusations.
   - **Action date**: when the visit or action happened, as the story says. The AI proposes it; leave it empty if the story doesn't say. You get a warning if it is after the publication date. Stories are ordered by this date, falling back to the publication date.
   - **Feature image URL**: filled from the page's `og:image` when the link is fetched. It is only a link: the picture loads from the outlet and is never copied. Check the preview. If it says "Image could not be loaded", the outlet may block outside sites; paste another image URL from the same story or select **Clear**.
4. Choose:
   - **Approve (publish)**: only possible when the story has a summary, at least one district, a source link and at least one tag. The server also blocks definitive-guilt wording (thief, criminal, guilty, corrupt, looted and similar). Court-outcome words (convicted, acquitted, sentenced) are allowed only in a sentence that says who reported them.
   - **Save draft**: keep it for later.
   - **Reject (delete draft)**: deletes the draft. The link can then be added again.

## After publishing
- **Retract** hides a published story from the public site. It stays in admin, and its link stays blocked.
- **Move back to draft** lets you correct a published or retracted story and approve it again.
- Editing a published story keeps it under the publish rule.

## Things to know
- The article text is held in server memory only, for 30 minutes, and a restart clears it. If the review page says **Text expired**, select **Fetch again** or paste the text, then extract.
- Extraction warnings appear once, right after **Extract**. The wording check and the "Missing for publishing" list are recomputed every time the page loads.
- Only the first part of a long article is sent to the AI. The page says so.
- Extraction is limited to 8 requests per minute.
- Two outlets covering the same visit are two stories. Stories are never merged.

## "PocketBase has not applied the stories migration yet"
If admin pages show this banner, PocketBase is running without the stories collection. Restart PocketBase: on start it applies `1763400150_stories.js` (creates stories) and `1763400160_story_media_dates.js` (adds the image and action date fields). Neither deletes anything. Until then the ingest forms refuse to save.

## Story states
| State | Meaning |
| --- | --- |
| draft | Not public. Being reviewed. |
| published | On the map and district pages. |
| retracted | Hidden from the public. Kept for the record. |

The **Dashboard** shows a count per state and the number of open corrections.

## Legacy data
The old collections (articles, allegations, actions, outcomes, evidence, events, people, orgs, aliases, status_events, ingest_jobs) are kept unchanged and read-only. Migration `1763400150_stories.js` copied each old article into one story (`legacy_id` set). Copied stories missing a summary, district or tag are drafts. Removing the old collections is a separate step that needs the owner's approval.
