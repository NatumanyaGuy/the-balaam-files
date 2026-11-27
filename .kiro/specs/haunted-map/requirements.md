# Requirements: The haunted map

> **Partially superseded by `simplify-to-stories` (status and levels).** Districts are now coloured by silence (days since the latest published story), not by ghost status. Navigation, layout and accessibility requirements still apply.

## Introduction
An interactive map of Uganda's districts, coloured by how haunted each one is, with each district's case file one click away. This spec records the requirements agreed while building the `/map` page.

## Requirement 1: District map
**User story:** As a reader, I want to see every district coloured by haunting level, so that I can spot where allegations go unanswered.

### Acceptance criteria
1. WHEN `/map` loads THEN the system SHALL render all 136 districts and the lake with MapLibre, fitted to Uganda.
2. The system SHALL colour each district by haunting level 0 to 3 and show a legend with the label and count for each level.
3. WHEN the pointer hovers a district THEN the system SHALL outline it and name it in the legend.
4. WHEN `?sample` is used on the dev server THEN the system SHALL use sample fixtures and show the sample-data notice.

## Requirement 2: Open a district without leaving the map
**User story:** As a reader, I want a district's case file to open beside the map, so that I keep my place and the map never reloads.

### Acceptance criteria
1. `/map` and `/district/<slug>` SHALL share one layout that holds the map, so the map stays mounted when moving between them.
2. WHEN a district is chosen on the map, in the district list or in search THEN the system SHALL navigate to `/district/<slug>`, start zooming the map to that district immediately, and show its case file in the sidebar.
3. WHEN a case file is open THEN the sidebar SHALL show only a "Back to districts" button and the case file, and SHALL NOT show the district list.
4. WHEN "Back to districts" or the browser Back button is used after opening a district from `/map` THEN the system SHALL return to `/map`, zoom back out to Uganda, and show the list with the same open regions, search text and scroll position.
5. WHEN `/district/<slug>` is loaded directly, reloaded or shared THEN the system SHALL show the map zoomed to that district with its case file in the sidebar, and "Back to districts" SHALL go to `/map`.
6. WHEN one district is open and another is chosen on the map THEN the system SHALL replace the history entry, so one Back returns to `/map`.
7. IF the slug doesn't match a district THEN the sidebar SHALL say "No such district" while the map stays on screen.
8. WHEN a case file opens THEN focus SHALL move to its heading.
9. WHEN `?sample` is on THEN every link inside the atlas SHALL keep it.

## Requirement 3: Sidebar layout
**User story:** As a reader, I want the list and case files in a panel that's clearly separate from the map.

### Acceptance criteria
1. The sidebar SHALL be docked on the right, 26rem wide on desktop, with the muted background so it differs from the black map panel.
2. The map SHALL fill the remaining space in a rounded inset panel, with no top bar.
3. A toggle in the map's top-right corner SHALL collapse and expand the sidebar, and the map SHALL resize to fill the space.
4. WHEN the viewport is under 768px THEN the sidebar SHALL open as a sheet from the right, and tapping a district SHALL open the sheet with its case file.

## Requirement 4: Hover tooltip
**User story:** As a mouse user, I want a small label next to the district I'm pointing at.

### Acceptance criteria
1. WHEN a mouse user hovers a district in a browser that supports CSS anchor positioning THEN the system SHALL show an AnchorPop tooltip next to it with its name and haunting level.
2. The tooltip SHALL hide while the map is dragged, when the pointer leaves the map, and for the district that is already open.
3. IF the device has no hover or the browser lacks anchor positioning THEN the system SHALL show no tooltip, and the legend SHALL still name the hovered district.

## Requirement 5: Theme and home page
**User story:** As a reader on any device, I want a consistent black-and-white look that works on my phone.

### Acceptance criteria
1. The app SHALL use `#050706` as the background, greys and near-white elsewhere, and red only for haunting levels.
2. Body and muted text SHALL have at least 4.5:1 contrast against the background.
3. WHEN the home page is viewed under the `lg` breakpoint THEN the text SHALL sit above the image, the page SHALL scroll normally and SHALL NOT scroll horizontally.
4. WHEN the user prefers reduced motion THEN camera moves SHALL be instant.

## Requirement 6: Finding a district
**User story:** As a reader, I want to find a district quickly without scrolling a long list.

### Acceptance criteria
1. The sidebar SHALL group districts into one accordion per region (Central, Eastern, Northern, Western), all closed at first, each showing its district count, with more than one open at a time allowed.
2. District rows and the back buttons SHALL be shadcn `Button`s at least 40px tall.
3. The sidebar SHALL have a fuzzy search. WHEN it has text THEN matches SHALL replace the accordions, grouped by region; arrow keys SHALL move through matches and Enter SHALL open the highlighted district.
4. WHEN the search is cleared THEN the accordions SHALL return.
5. Arrows in public pages SHALL be Lucide icons, not text characters.
