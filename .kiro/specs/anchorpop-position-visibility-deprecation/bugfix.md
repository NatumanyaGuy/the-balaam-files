# Bugfix Requirements Document

## Introduction

Chrome logs `[Deprecation] The position-visibility: anchors-visible value has been deprecated. Please use the singular anchor-visible instead.` in the console on `/map`. The value is declared in the AnchorPop library stylesheet (`node_modules/anchorpop/dist/AnchorPop.svelte`, line 548, anchorpop 1.0.0). A `@supports` override already exists in `src/lib/components/district-tooltip.svelte`, but it has not been verified in a browser. It cannot stop Chrome from warning while it parses the library CSS, because the deprecated declaration is still present in that CSS. The warning is noise in the console and hides real problems. The tooltip must keep working: it stays visible while its anchor is visible and hides when the anchor is clipped.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN `/map` is loaded in a Chrome version that deprecates `anchors-visible` THEN the system logs the `[Deprecation] The position-visibility: anchors-visible value has been deprecated` warning in the console.

1.2 WHEN the AnchorPop stylesheet is parsed THEN the system still contains the declaration `position-visibility: anchors-visible`, so the local `@supports` override in `district-tooltip.svelte` cannot remove the warning.

1.3 WHEN the override in `district-tooltip.svelte` is relied on to silence the warning THEN the system has no verified evidence in a browser that it works, and no fallback is declared for engines that support only `anchors-visible`.

### Expected Behavior (Correct)

2.1 WHEN `/map` is loaded in Chrome THEN the system SHALL NOT log any `position-visibility` deprecation warning in the console.

2.2 WHEN the application stylesheet is built THEN the system SHALL NOT contain the deprecated `position-visibility: anchors-visible` declaration from the AnchorPop library. The library CSS SHALL be patched (for example with `bun patch`) so the line is removed, and the patch SHALL be applied on install.

2.3 WHEN the browser supports `position-visibility: anchor-visible` THEN the system SHALL apply `anchor-visible` to the district tooltip, so the tooltip is shown only while its anchor is visible and hidden when the anchor is clipped or scrolled out of view.

2.4 WHEN the application and patched library CSS are built THEN the system SHALL ship no fallback for engines that know only `anchors-visible`, and the text `anchors-visible` SHALL NOT appear in the app CSS (`district-tooltip.svelte`) or the patched library CSS. Chrome warns on that text even inside a non-matching `@supports` block (verified), so any fallback would reintroduce the warning.

2.5 WHEN the fix is complete THEN the system SHALL record the change in `docs/kiro-usage-log.md`, and SHALL satisfy `bun run check` with 0 errors and 0 warnings and `bun run test` with all tests passing.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the tooltip is initialised THEN the system SHALL CONTINUE TO feature-detect anchor positioning with `CSS.supports('anchor-name: --a')` and show no hover tooltip when it is unsupported.

3.2 WHEN the device does not match `(hover: hover) and (pointer: fine)` THEN the system SHALL CONTINUE TO show no hover tooltip.

3.3 WHEN the tooltip anchor moves with the pointer or district THEN the system SHALL CONTINUE TO move the anchor with `left`/`top`, not `transform`.

3.4 WHEN the browser knows only `anchors-visible` THEN the system SHALL ACCEPT that the tooltip is no longer hidden when its anchor is clipped, with no new console errors. This is an accepted trade-off: the tooltip is short-lived and `pointer-events: none`, so the impact is small.

3.5 WHEN other AnchorPop styles (positioning, arrow, fallbacks) are rendered THEN the system SHALL CONTINUE TO behave as in anchorpop 1.0.0, since only the deprecated line is removed.

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type PageLoad { browser, route, libraryCss }
  OUTPUT: boolean

  RETURN X.route = "/map"
     AND X.browser deprecates "anchors-visible"
     AND X.libraryCss CONTAINS "position-visibility: anchors-visible"
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← loadMap'(X)
  ASSERT no_console_deprecation(result, "position-visibility")
     AND tooltip_visible_iff_anchor_visible(result)
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT loadMap(X) = loadMap'(X)
END FOR
```
