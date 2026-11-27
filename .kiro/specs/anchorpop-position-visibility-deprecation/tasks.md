# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Deprecated position-visibility value reaches the browser
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior. It validates the fix when it passes after implementation.
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: The bug is deterministic, so scope the property to the concrete failing case: route `/map` in headless Chromium, and the AnchorPop 1.0.0 stylesheet
  - Bug condition (from design): `isBugCondition(input)` where `input.url` starts with `/map`, the browser deprecates `anchors-visible`, and `"position-visibility: anchors-visible"` is in `input.stylesheets`
  - Add a vitest test that reads `node_modules/anchorpop/dist/AnchorPop.svelte` and asserts it does not contain `position-visibility: anchors-visible`
  - Add a Playwright script (plain `chromium.launch()`, no SwiftShader flags) against a dev server started as a background process with `bun run dev --port 5199 --strictPort`. Request `/map` once to warm the optimizer, then load it while collecting `page.on('console')` messages. Assert no message matches `/anchors-visible|position-visibility/`
  - Exploratory checks from the design: (a) override present, (b) temporarily remove the `@supports` block in `district-tooltip.svelte` and compare, (c) temporarily edit the line in `node_modules` and compare, (d) repo-wide grep for `anchors-visible` outside `anchorpop`. Revert every temporary edit afterwards
  - Run on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct, it proves the bug exists)
  - Document counterexamples found (for example: "AnchorPop.svelte:548 contains `position-visibility: anchors-visible`" and "Chrome logs the deprecation on `/map` with the override present"), and record whether Chrome warns on parse or on use (hypotheses 2 and 3)
  - Mark task complete when the test is written, run, and the failure is documented
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Tooltip behavior and unrelated pages unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Non-bug condition: other routes, browsers without anchor positioning, coarse-pointer devices, and all CSS other than the single `position-visibility` declaration
  - Observe on UNFIXED code: in `district-tooltip.svelte`, `tooltipSupported` uses `CSS.supports('anchor-name: --a')`, the `(hover: hover) and (pointer: fine)` gate is present, the anchor moves with `left`/`top` and not `transform`, and the `pointer-events: none` rule on `:popover-open` and the `--popover-*` theming are present
  - Observe on UNFIXED code: in Chromium, hover a district and record the tooltip's computed `top`, `left`, `pointer-events`, `background` and `position-visibility`, and the tooltip rectangle
  - Write vitest tests that read `district-tooltip.svelte` and assert the observed source facts above (requirements 3.1, 3.2, 3.3)
  - Write a fast-check property test: over generated selections of `.svelte` and `.css` files under `src/` and the AnchorPop dist, assert every file other than the permitted fallback location in `district-tooltip.svelte` is free of `anchors-visible`, and that the AnchorPop dist is otherwise unchanged from the 1.0.0 content apart from the one line (store a hash or snapshot of the other lines on the unfixed file)
  - Write a Playwright preservation check that captures the observed computed values for comparison after the fix
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms the baseline behavior to preserve). If the AnchorPop-dist-unchanged assertion needs the fixed line removed, scope it to lines other than line 548
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 3. Fix for AnchorPop `position-visibility: anchors-visible` deprecation warning

  - [x] 3.1 Implement the fix
    - Run `bun patch anchorpop`, delete the line `position-visibility: anchors-visible;` from `dist/AnchorPop.svelte` (line 548), add a one-line comment pointing to `district-tooltip.svelte`, then `bun patch --commit`. Confirm `patches/anchorpop@1.0.0.patch` exists and `package.json` lists it under `patchedDependencies`
    - In `src/lib/components/district-tooltip.svelte`, keep `position-visibility: anchor-visible` inside `@supports (position-visibility: anchor-visible)` on `:global(#district-tooltip)`
    - Add `@supports not (position-visibility: anchor-visible) { :global(#district-tooltip) { position-visibility: anchors-visible; } }`
    - Replace the comment above the `@supports` block with an accurate description of the patch
    - Check in Chrome's console. If the warning still appears because of the fallback block, apply the Open Risk order of preference: first drop the fallback and revisit 2.4 in `bugfix.md`, then, if needed, set the old value from JavaScript only when `CSS.supports('position-visibility: anchor-visible')` is false
    - Add an entry to `docs/kiro-usage-log.md` describing the patch and how to remove it once AnchorPop ships the new name
    - Do not change `tooltipSupported` detection, the hover/fine-pointer gate, anchor `left`/`top` movement, placement, theming, or the `maplibre-gl` pin
    - _Bug_Condition: isBugCondition(input) where input.url starts with "/map" AND input.browser deprecates "position-visibility: anchors-visible" AND that declaration is in input.stylesheets_
    - _Expected_Behavior: no deprecation message on /map, no `position-visibility: anchors-visible` in the AnchorPop stylesheet, `anchor-visible` applied where supported, `anchors-visible` fallback only where `anchor-visible` is unknown (expectedBehavior from design Property 1)_
    - _Preservation: tooltip detection, hover gate, left/top anchor movement, hide-when-anchor-hidden in old engines, and the rest of the AnchorPop 1.0.0 styles (Preservation Requirements from design Property 2)_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - No deprecated position-visibility value reaches the browser
    - **IMPORTANT**: Re-run the SAME tests from task 1. Do NOT write new tests.
    - The tests from task 1 encode the expected behavior
    - Run the vitest dist check, the `district-tooltip.svelte` `anchor-visible` check, and the Playwright console check (hover a district and assert the tooltip shows the district name)
    - Run `bun install` on a clean `node_modules` and confirm the patch is applied
    - **EXPECTED OUTCOME**: Tests PASS (confirms the bug is fixed)
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Tooltip behavior and unrelated pages unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do NOT write new tests.
    - Run the preservation vitest, fast-check and Playwright comparisons
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm tooltip rectangle, `pointer-events` and theming match the values captured before the fix

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `bun run check` (0 errors, 0 warnings), `bun run test`, `bun run guard` and `bun run build`
  - Stop any background dev server started for the Playwright checks
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 2.5_
