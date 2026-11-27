# Seed fixtures: notes and findings that do not fit the ontology

Two fixtures, both written under limits that matter:

| Fixture | Source | How much we could read |
| --- | --- | --- |
| `busia-monitor.ts` | Monitor, "Balaam uncovers ghost pupils, orders arrests in Busia graft crackdown" | **Snippets only.** The syndicated MSN page would not load. Dates unknown. |
| `kisoro-observer.ts` | Observer, "Balaam interdicts 29 Kisoro officials over Shs 900m theft, ghost schools" | **Headline only.** The article could not be found. The URL is a placeholder. |

Both are `draft`, so they never show on the public map. To make them real, paste
each article through the ingester (admin, "paste" mode), review the extraction, and
replace these fixtures with the reviewed output. Dates, the Kisoro link and anything
beyond the headline and snippets are unverified here and have not been invented.

Only our own words are stored. The Busia fixture has one nine-word excerpt taken
from a public search snippet. No article text is stored.

## Findings that do not fit the ontology

Listed so you can decide whether to change the ontology or accept the workaround.

1. **A count of ghosts has nowhere to live.** Articles say things like "7,000 ghost
   pupils" (Isingiro, from other coverage). `ghosts` has `amount_ugx` but no
   quantity, so a count of ghost pupils must go on an event's `count` /
   `count_note`. That works, but then a count belongs to an event, not the ghost.
2. **"Arrest ordered" is not "arrested".** `events.kind` has `arrest_ordered` but no
   event for an arrest being carried out, or a suspect being released or granted
   bail. Busia's order and a later arrest would look the same.
3. **A collective accused is not a role.** Busia names three departments
   (procurement, medical, community services). Stored as role-like strings
   ("District procurement department staff"), which is a convention, not a rule.
4. **A named person is dropped.** The Busia snippet names the deputy town clerk.
   The ontology stores roles only, so the name is not kept. This also means two
   different people with the same role cannot be told apart.
5. **A town role under a district.** "Deputy Town Clerk" is a town council role.
   `ghosts.district` is required, and there is no municipality or town level.
6. **A mixed count, "1 + 11".** The Busia arrest order covers a deputy town clerk
   plus 11 district workers. Stored as `count: 12` with a note. Splitting would
   need two events.
7. **Visit date is required, but the source did not give one.** Both visits have
   no date. The seed uses a placeholder (`UNVERIFIED_DATE`) and stays draft.
   Consider allowing a null `visits.date` or a `date_certainty` field.
8. **A visit spanning places.** Coverage elsewhere describes campaigns across a
   sub-region ("26 officials across Ankole"). `visits.district` holds one
   district, so a regional tally has no honest home.
9. **The outlet's strong word.** The Kisoro headline calls the money "theft". Our
   own text says "alleged loss of funds". The ontology has no field for the
   outlet's characterisation, so it is only recoverable by reading the article.
10. **Headline-only claims.** For Kisoro, "ghost schools" and "Shs 900m" come
    from the headline alone. Framing is `reported_fact` for the outlet's own
    reporting, but with no body text the reviewer cannot see who is alleging
    what. This is the case `quoted_allegation` exists for.
11. **Syndication.** The Monitor article is only reachable through MSN. `url` holds
    the MSN link and `original_url` is empty. `source_type` is `syndicated`.
12. **No event for the campaign itself.** "Expose the Corrupt" is a campaign
    theme, not a visit, ghost or event. It lives in the visit summary text only.
