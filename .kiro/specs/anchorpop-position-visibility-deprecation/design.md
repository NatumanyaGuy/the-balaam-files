# AnchorPop position-visibility Deprecation Bugfix Design

## Overview

Chrome logs `[Deprecation] The position-visibility: anchors-visible value has been deprecated. Please use the singular anchor-visible instead.` on `/map`. The value comes from the scoped CSS of `node_modules/anchorpop/dist/AnchorPop.svelte` (line 548, `position-visibility: anchors-visible;`, in the popover base rule). `src/lib/components/district-tooltip.svelte` already adds an `@supports (position-visibility: anchor-visible)` override on `#district-tooltip`. The override changes the computed value but does not remove the library's declaration, so Chrome can still warn when it parses or applies that declaration.

The fix removes the deprecated declaration at its source, so the browser never sees it, and supplies the visibility behaviour from the app. The app supplies `anchor-visible` where supported. No fallback for `anchors-visible` is shipped, because Chrome warns on that text even inside a non-matching `@supports` block (verified).

**Resolved risk:** Chrome warns while parsing CSS text containing the old value, not only when it is applied. The design therefore removes every occurrence of the text from app and patched library CSS and verifies the fix in Chrome's console.

## Glossary

- **Bug_Condition (C)**: Chrome loads a stylesheet containing `position-visibility: anchors-visible` while `/map` renders the district tooltip. The only source in the app is AnchorPop's scoped CSS.
- **Property (P)**: No `position-visibility: anchors-visible` deprecation message appears in the console on `/map`, and the tooltip still hides when its anchor is not visible.
- **Preservation**: Tooltip placement, flip fallbacks, theming, hover-only/`pointer-events: none` behaviour, and support detection stay as they are.
- **AnchorPop**: `anchorpop@1.0.0` Svelte component library (CSS anchor positioning).
- **`position-visibility`**: CSS property that hides a positioned element when its anchor is clipped or scrolled out of view. `anchors-visible` is the old value and `anchor-visible` the new one, with the same meaning.
- **`#district-tooltip`**: The id given to the AnchorPop instance in `district-tooltip.svelte`. The id selector outranks the library's class selectors.

## Bug Details

### Bug Condition

The bug appears whenever a browser that flags `anchors-visible` as deprecated (current Chrome) parses the AnchorPop stylesheet. That happens when the `/map` page loads, because the atlas layout mounts `district-tooltip.svelte` (Requirement 1.1). The component's `@supports` override only adds a later declaration to `#district-tooltip`. It leaves the library declaration in the stylesheet (1.2), and it has not been verified in a browser (1.3). The fix ships no `anchors-visible` fallback (2.4).

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type PageLoad { url, browser, stylesheets }
  OUTPUT: boolean

  RETURN input.url STARTS WITH "/map"
         AND input.browser.deprecates("position-visibility: anchors-visible")
         AND "position-visibility: anchors-visible" IN input.stylesheets
END FUNCTION
```

### Examples

- Chrome (current stable), open `/map` with devtools open. Actual: the deprecation message is logged. Expected: no message.
- Chrome, `/map` after the `@supports` override was added. Actual: the message is still reported (this is the bug being fixed). Expected: no message.
- Older Chrome or another browser that knows only `anchors-visible`. Expected: the tooltip works, but is not hidden when its anchor is clipped (accepted trade-off), with no errors.
- Safari or Firefox without anchor positioning. Expected: no tooltip (`tooltipSupported` is false) and no change from today.
- Edge case, pointer is coarse (phones). Expected: component is not rendered, nothing changes.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- `tooltipSupported` feature detection with `CSS.supports('anchor-name: --a')` (3.1).
- The `(hover: hover) and (pointer: fine)` gate (3.2).
- The 1x1 anchor moved with `left`/`top`, not `transform` (3.3). Placement (`tooltip_top`, offset 10, flip fallbacks) and theming through `--popover-*` variables on `#district-tooltip` and the `pointer-events: none` rule on `:popover-open` also stay.
- Accepted trade-off: engines that know only `anchors-visible` no longer hide the tooltip when its anchor is clipped, with no new console errors (3.4). The tooltip is short-lived and `pointer-events: none`.
- The library's other CSS (positioning, arrow, fallbacks) behaves as in anchorpop 1.0.0 (3.5).

**Scope:**
Everything except the single `position-visibility` declaration is out of scope. This includes:
- Map rendering, district navigation, shallow routes, and the sidebar.
- The `maplibre-gl` pin and any other dependency.
- AnchorPop's JavaScript behaviour.

## Hypothesized Root Cause

1. **Library ships the deprecated value (confirmed by grep)**: `AnchorPop.svelte:548` declares `position-visibility: anchors-visible;`, and `anchorpop@1.0.0` is the version installed. Nothing in the library's `dist` mentions `anchor-visible`.
2. **Override does not remove the declaration (likely)**: A cascade override changes which value wins. If Chrome reports the deprecation on parse (use-counter style), the losing declaration still triggers it. This matches the report that the console message remains after the override was added.
3. **Warning fires only when applied (possible)**: If Chrome warns only for the winning value, the override would work, which contradicts the report. This hypothesis is cheap to refute in the exploratory step.
4. **Different stylesheet source (unlikely)**: Another dependency such as shadcn or bits-ui could contain the same value. The grep over `anchorpop` found one occurrence. A repo-wide grep in the exploratory step confirms there is no other source.

## Correctness Properties

Property 1: Bug Condition - No deprecated position-visibility value reaches the browser

_For any_ page load where the bug condition holds (isBugCondition returns true on the unfixed build), the fixed build SHALL NOT log the deprecation message in Chrome on `/map` (2.1), SHALL NOT contain the library's `position-visibility: anchors-visible` declaration, with the patch applied on install (2.2), SHALL apply `anchor-visible` where supported so the tooltip hides when its anchor is not visible (2.3), SHALL ship no `anchors-visible` fallback, with no such text in app or patched library CSS (2.4), and SHALL be recorded in `docs/kiro-usage-log.md` with `bun run check` and `bun run test` passing (2.5).

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

Property 2: Preservation - Tooltip behaviour and unrelated pages unchanged

_For any_ input where the bug condition does NOT hold (other routes, unsupported or coarse-pointer browsers, other CSS), the fixed build SHALL produce the same result as the original build, preserving feature detection with `CSS.supports('anchor-name: --a')` (3.1), the hover/fine-pointer gate (3.2), anchor movement with `left`/`top` (3.3), the accepted trade-off that engines knowing only `anchors-visible` no longer hide the tooltip when its anchor is clipped, with no new console errors (3.4), and the rest of the AnchorPop 1.0.0 styles (3.5).

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

## Fix Implementation

### Changes Required

Assuming the root cause (hypothesis 1 and 2) is correct.

**Files**: `package.json` and `patches/anchorpop@1.0.0.patch` (new, created with `bun patch anchorpop` and `bun patch --commit`), `src/lib/components/district-tooltip.svelte`.

**Specific Changes**:
1. **Patch the library declaration (2.2)**: In the patch, delete the line `position-visibility: anchors-visible;` from `dist/AnchorPop.svelte` (line 548). Keep a one-line comment pointing to the component. Bun records the patch under `patchedDependencies`, so installs reapply it. The patch is pinned to `1.0.0`, so a version bump fails loudly and prompts removal of the patch.
2. **Supply the value from the app (2.3, 2.4, 3.4)**: In `district-tooltip.svelte`, keep `position-visibility: anchor-visible` inside `@supports (position-visibility: anchor-visible)`. Do not add an `@supports not` fallback, and do not write the text `anchors-visible` anywhere in app CSS or comments that Chrome would parse as CSS. Engines that know only `anchors-visible` show the tooltip without the hide-when-clipped behaviour. The tooltip is `pointer-events: none` and short-lived, so the impact is small (accepted, 3.4).
3. **Update the comment (1.3)**: Replace the comment above the `@supports` block, which says the library's value is kept for other browsers, with an accurate description of the patch.
4. **Log the change (2.5)**: Add an entry to `docs/kiro-usage-log.md` describing the patch and how to remove it once AnchorPop ships the new name.

**Alternatives considered:**
- *Vite `transform` plugin that rewrites the string in the library file*: no patch file, but the rewrite hides in build config, and it does not apply to other tooling. The patch is more visible and uses bun's supported mechanism.
- *Keep the override only*: smallest change but is the state that still warns.
- *Wait for an upstream release or open an upstream issue*: do this in addition (upstream issue), not instead.
- *Replace AnchorPop with hand-written CSS*: larger than the bug warrants.

### Open Risk (Resolved)

Chrome emits the deprecation when parsing any CSS text containing the old value, including a declaration inside a non-matching `@supports` block (verified). Resolution: no fallback is shipped (2.4) and the trade-off for engines that know only `anchors-visible` is accepted (3.4). A JavaScript fallback using `style.setProperty` was considered and rejected as more code than the small impact warrants.

## Testing Strategy

### Validation Approach

First reproduce the warning on the unfixed build and test hypotheses 2 and 3, then verify the fix and check preservation.

### Exploratory Bug Condition Checking

**Goal**: Show the warning with the override in place and learn whether Chrome warns on parse or on use.

**Test Plan**: Use headless Chromium (plain `chromium.launch()`, per project notes) against a dev server started on port 5199 with `bun run dev --port 5199 --strictPort`. Request `/map` once to warm the optimizer, then load it while collecting `page.on('console')` messages.

**Test Cases**:
1. **Override present**: Load `/map` and assert the deprecation message appears (will fail the "no warning" assertion on unfixed code).
2. **Override removed**: Temporarily delete the `@supports` block and compare. Same message means the override has no effect on the warning.
3. **Library declaration removed**: Temporarily edit the line in `node_modules`. No message means the library line is the only source.
4. **Repo-wide grep** for `anchors-visible` outside `anchorpop` to rule out other sources.

**Expected Counterexamples**:
- The message is logged on `/map` with the override present.
- Possible causes: parse-time reporting, a second declaration source, or the dev server serving a stale optimized copy of AnchorPop (use `--force`).

### Fix Checking

**Goal**: Verify that for all page loads where the bug condition held, the fixed build behaves correctly.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := loadPage_fixed(input)
  ASSERT "position-visibility: anchors-visible" NOT IN result.deprecationMessages
  AND tooltipHidesWhenAnchorHidden(result)
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does not hold, behaviour is unchanged.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT loadPage_original(input) = loadPage_fixed(input)
END FOR
```

**Testing Approach**: The change is one CSS declaration, so most preservation checks are example-based. A property-based test is applicable to a source scan: for generated route paths from the route list, no page's built CSS contains `anchors-visible`. The `fast-check` dependency is already available.

**Test Plan**: Capture the tooltip's computed `top`, `left`, `pointer-events`, and `position-visibility` on the unfixed build, then compare after the fix.

**Test Cases**:
1. **Tooltip placement**: Hover a district, compare the tooltip rectangle before and after.
2. **Theming and pointer-events**: Computed `background`, `pointer-events` on `:popover-open` are unchanged.
3. **Unsupported browsers**: With `CSS.supports('anchor-name: --a')` false, the component is not rendered.

### Unit Tests

- A vitest test reads `node_modules/anchorpop/dist/AnchorPop.svelte` and asserts it does not contain `position-visibility: anchors-visible` (fails if the patch is lost or reverted, and when upgrading AnchorPop).
- A vitest test reads `district-tooltip.svelte` and asserts it declares `anchor-visible` under `@supports`.

### Property-Based Tests

- Over the set of `.svelte` and `.css` files under `src/` and the patched `anchorpop` dist, generate file selections with `fast-check` and assert the text `anchors-visible` appears in none of them.

### Integration Tests

- Playwright (headless Chromium): load `/map`, hover a district, assert no console message matching `/anchors-visible|position-visibility/`, assert the tooltip shows the district name.
- Run `bun install` on a clean `node_modules` and confirm the patch applies (the unit test above catches a missing patch).
- Run `bun run check`, `bun run test`, `bun run guard`, and `bun run build` and confirm 0 errors and 0 warnings.
