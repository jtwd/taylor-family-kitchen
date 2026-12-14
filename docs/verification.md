# Redesign review and verification

Reviewed on 14 December 2026. The baseline is commit `dce4103`. Both sets of screenshots use the repository’s example accounts and recipe library. The baseline typecheck, build and existing permission check passed before the changes. Browser checks run against disposable databases. [Design and route guide](design.md)

## Before and after

| Screen | Baseline | Modern Bistro | What to compare |
|---|---|---|---|
| Weekly menu, 1440 × 960 | [Before](screenshots/before/menu-desktop.png) | [After](screenshots/menu-desktop.png) | Seven aligned columns, Today, week navigation and a single main navigation |
| Weekly menu, 390 × 844 | [Before](screenshots/before/home-plan.png) | [After](screenshots/home-plan.png) | A complete first day in the opening viewport, shopping and family notes within reach |
| Library, 1440 × 960 | [Before](screenshots/before/library.png) | [After](screenshots/library.png) | Larger recipe photos, illustrated fallbacks, more dishes visible and a quieter search bar |
| Add recipe, 1440 × 960 | [Before](screenshots/before/add-recipe.png) | [After](screenshots/add-recipe.png) | Three entry methods with clear expectations before import |
| Edit recipe, 320 × 844 | [Before](screenshots/before/edit-recipe.png) | [After](screenshots/edit-recipe.png) | Section links, full-width controls and persistent labels |
| Sign-in, 390 × 844 | [Before](screenshots/before/sign-in.png) | [After](screenshots/sign-in.png) | Product name, full email label and magic-link expiry |

<img src="screenshots/before/home-plan.png" alt="Previous phone view dominated by the weekly cover and two navigation bars" width="300"> <img src="screenshots/home-plan.png" alt="New phone view showing Monday’s full menu with a single bottom navigation" width="300">

Additional captures cover the [tablet menu](screenshots/menu-tablet.png), [short laptop window](screenshots/menu-laptop.png), [dark phone menu](screenshots/menu-dark.png), [shopping progress](screenshots/shopping.png), [dark recipe library](screenshots/library-dark.png), [cookbook](screenshots/recipe.png), [manual entry](screenshots/add-recipe-form.png), [approvals](screenshots/approval-queue.png) and [desktop sign-in](screenshots/sign-in-desktop.png).

## What the audit changed

1. **The week was hard to compare.** A narrow, single-column planner used the same arrangement at desktop and phone widths. Its cover and actions pushed the first meal down the screen. The desktop view now aligns days and meal rows. A day dialog keeps prep, training, nutrition, photo credits and family details close to the food.
2. **The phone page was long.** The baseline at 390px was 11,360 CSS pixels tall. The new meal overview measured 3,446px on the same fixture. Shopping and family notes have their own linked views. The measurement covers the initial meal page in each version.
3. **Two sets of navigation competed.** One responsive landmark now carries the allowed destinations. The fixed bar yields to normal flow in short windows. Keyboard checks found a field partly under the bar, so the shell also reveals obscured focused controls.
4. **Recipe discovery depended on a form with unclear filters.** Member and score now work together, including the zero score. Each applied value is visible and removable. Search and layout survive filter changes. Empty results have a direct route back.
5. **Cooking and entry needed clearer steps.** Numbered instructions and separate ingredient progress support cooking on a phone. The shared editor retains partial numbers and fractional quantities while typing. It focuses the first issue on validation and keeps imported information available for review.
6. **Errors and decisions could lose context.** Purchases update immediately, show saving progress and roll back on failure. Confirmations and queue decisions show the outcome even when the original action disappears. Native dialogs support closing with Escape.
7. **Browser differences mattered.** Enlarged text revealed an overly narrow Firefox dialog. A mobile focus check exposed the bottom bar overlap. WebKit exposed a reload during shopping reconciliation. The tests now exercise the confirmed state and wait for native scrolling to finish before judging focus visibility.

In a separate production WebKit check at 1440px, initial navigation to the menu and library triggered 14 and 12 speculative route fetches, respectively. After disabling automatic route prefetch, each triggered zero. This counts background route requests only. Images, fonts and normal page loads are separate.

## Reproducing the checks

Use Node 22, the locked dependencies, PostgreSQL 16 binaries on `PATH` and a free `127.0.0.1:3000`. Run the database checks as an ordinary user. The production build needs access to the existing Google fonts. Use a local development configuration for the build. Stop `next dev` first because both commands use `.next`.

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run check:permissions:isolated
npm run check:ui
npm run check:views
npm run check:keyboard
npm run screenshots
```

- [`tests/site.ts`](../tests/site.ts) starts a temporary, password-protected, loopback-only cluster, migrates and seeds it, and serves the built app. The helper replaces the database, Chef and sign-in configuration and disables external mail and vision. A second photo-import fixture uses a local HTTP reader with known responses. It cleans up at the end. Run these commands sequentially.
- The default browser is Chromium. Set `CHROMIUM_PATH` for a custom executable. The runner also looks for `/usr/bin/chromium`, `/usr/bin/google-chrome-stable` or a Playwright installation. The repository uses `playwright-core`, so browser binaries are a separate install.
- For the optional engines, install the matching browsers and their platform libraries. Run the same commands with `TEST_BROWSER=firefox` or `TEST_BROWSER=webkit`. The following commands assume a supported Playwright host.

```bash
npx playwright-core install chromium firefox webkit
for engine in firefox webkit
do
  TEST_BROWSER="$engine" npm run check:ui
  TEST_BROWSER="$engine" npm run check:views
  TEST_BROWSER="$engine" npm run check:keyboard
done
```

- `npm run screenshots` replaces the current PNGs and leaves `screenshots/before` untouched. It creates sample queue items and shopping checks only in the disposable database. Today and the week heading reflect the London date on the day of capture.
- `npm run check:permissions:isolated` calls the original permission script against that disposable app. The standalone `npm run check:permissions` writes to the configured running app.

## Test coverage

| Check | Scope |
|---|---|
| Unit tests | London dates, sparse data, filter URLs, score matching, grocery calculation, form data and validation, recipe parsing and permissions |
| Authentication | Anonymous redirect, protected media, unknown email, local magic-link sign-in, skip link, account disclosure, sign-out and invalidated API access |
| Planner and shopping | Adjacent weeks, return to today, consecutive empty weeks, dialog keyboard behaviour, old shopping bookmarks, family decisions, grouping, hiding, focus movement, delayed save, persistence after reload and rollback |
| Recipes | Empty results, tags, status, person and rating filters, grid/list switching, checklists, credits, rating persistence and clearing, manual creation and editing, estimate, URL parser and import review, photo validation, JPEG upload and fallback entry |
| Reviews and family | Chef proposals, acceptance and dropping, blocked approval with pending suggestions, accept/reject, approved and reopened plans, owner management, last-owner safeguard, adult and child navigation and access restrictions |

### Browser matrix

The [view suite](../tests/views.ts) checks 27 screens and states in light and dark themes at **320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels**. For each state it also checks 320 × 240 reflow and 200% root text at 320, 390, 768 and 1280px. The [keyboard suite](../tests/keyboard.ts) compares real Tab stops with visible enabled controls, checks focus styling and hit-tests the focused element. It covers the weekly menu, shopping, library with expanded filters, recipe, editor and family list at 320, 390 and 1280px.

| Browser engine | Workflow suite | Axe scans | Layout checks | Distinct keyboard stops |
|---|---|---:|---:|---:|
| Chromium 155 | Passed | 432 | 567 | 746 |
| Firefox 162 | Passed | 432 | 567 | 746 |
| WebKit 27.2 | Passed | 432 | 567 | 746 |

Across the three browser engines, the suite reported zero automated axe violations and zero failed layout checks. The same view matrix ran in each engine. The keyboard totals count a control once per tested page and width, even when Tab wraps around to the first link.

The production build and TypeScript check passed with Node 22.24, Next.js 15.5.29 and TypeScript 5.9.3. The original permission checks passed against the isolated application. All nine unit tests passed. The fixture used PostgreSQL 16 and Playwright Core 1.66.0.

A separate live URL import of a public BBC Good Food recipe selected from the library returned five ingredients, three steps and a photo. The review form retained the source address and saved to a disposable database. The repeatable test suite uses a local structured-data fixture so the third-party site can change independently.

### Additional zoom and visual checks

A separate Chromium pass used actual tab zoom in a disposable browser profile, starting from 1280 × 960. At 200% the browser reported 640 × 480 CSS pixels, and at 400% it reported 320 × 240. All 31 checks passed without horizontal overflow. These covered the signed-out page at 400%, then 15 signed-in views at both levels. Day details, week details and the family dialog kept focus and the centre of the viewport within the open dialog.

To repeat the manual check, set the browser to those zoom levels on the menu, shopping, family notes, library, filters, list, cookbook, edit, creation choices, manual form, queue and family screens. Tab through the actions, open each dialog and use Escape to return. Check that the navigation leaves room for the focused control at the bottom edge.

### Contrast and keyboard review

The automated scans use axe-core 4.14.1 with the WCAG A and AA tags through 2.2. Axe left some contrast decisions for review, including modal headings, nutrient labels, image captions and navigation. The checks below use relative luminance of the opaque design tokens. Images have adjacent captions and are free of text overlays.

| Foreground and background | Light | Dark |
|---|---:|---:|
| Main text on the page | 15.09 ∶ 1 | 16.83 ∶ 1 |
| Secondary text on the page | 5.74 ∶ 1 | 9.82 ∶ 1 |
| Secondary navigation text on the header | 6.00 ∶ 1 | 8.80 ∶ 1 |
| Primary action text on brand | 8.35 ∶ 1 | 9.04 ∶ 1 |
| Lowest focus-ring contrast across seven surface tokens | 5.12 ∶ 1 | 5.76 ∶ 1 |
| Lowest input-boundary contrast across seven surface tokens | 3.01 ∶ 1 | 3.30 ∶ 1 |

Rendered screens were also inspected in light, dark and forced colours. Keyboard checks included the skip link, opening and closing dialogs, returning focus, hiding a checked shopping item, and recovering from validation errors. The reduced-motion check verifies the navigation transition switches off.

### Limits

- The suite runs desktop browser engines on Linux at representative viewport sizes. WebKit on Linux does not establish iOS Safari compatibility. Physical-device cameras, virtual keyboards, notches, screen readers and user testing remain unverified.
- The local magic-link flow was exercised. Live Resend delivery and remote image transcription were not used. Photo checks cover attachment, review, manual fallback, saving and credit preservation. A local stand-in supplies structured data and an HTTP failure to exercise automatic reading without transmitting the image to an external provider.
- No live family database was used for destructive tests. Automated scans and manual checks support a WCAG 2.2 AA target. A conformance determination would require a fuller assistive-technology and human review.
