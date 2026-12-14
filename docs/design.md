# Modern Bistro design guide

The kitchen should answer three questions quickly. What is on the menu today? What do we need to buy? How do I cook it? The week, shared shopping list and recipe are the three main working surfaces. The [visual comparison](verification.md) records the baseline and test results.

## Screens and responsibilities

| Route | Main task | Decisions |
|---|---|---|
| `/` | Find the current or nearest planned week | The original server lookup tries this Monday, the next available plan and then the latest recorded plan. Today always points to the current London week. |
| `/week/[week]` | Browse a Monday to Sunday menu | Dates use ISO Mondays. The seven-day view includes days without recipes and Chef meals without a separate day record. Invalid Mondays lead to the missing-page screen. |
| `?view=shopping` | Shop from the selected week | Toggle between recipe groups and alphabetical order. The shared check state comes from the server. Hiding bought items moves keyboard focus to the next available item. |
| `?view=edward` | Review family-specific notes | Decisions, nutrition notes and figures stay together. Old `#shopping` and `#edward` bookmarks open the corresponding views. |
| `?view=changes` | Suggest or review changes | The plan status and unresolved count determine the available actions. Week details keeps occasional actions such as reopening and creating a draft out of the everyday meal view. |
| `/recipes` | Search, filter and compare | A GET form stores the query, tag, status, member, rating and layout in the URL. Clearing filters retains the chosen layout. A score of zero is distinct from a missing rating. |
| `/recipes/[id]` | Read, cook and rate | The source, image credits, family variation and notes stay with the recipe. Two independent, resettable checklists track the current cooking session. Ratings persist on the server. |
| `/recipes/new` and `/recipes/[id]/edit` | Add or edit | Manual entry, a URL and a cookbook photograph all lead to one editor. Each import has a review step. The editor links to its sections and focuses the first invalid field. |
| `/queue` | Review proposed recipes, weeks and suggestions | Owners can decide suggestions. Adults can review recipes and open a menu. The child view links back to the menu. |
| `/family` | Manage access | Owner-only list with labelled add, edit and remove dialogs. Removal requires confirmation. The server protects the last owner. |
| `/sign-in` | Request a magic link | The local link appears only when preview is explicitly enabled. A failed link and a failed request have separate recovery messages. |
| Missing page or route error | Recover | A single heading and a way back to the menu. Recoverable rendering errors also offer a retry. |

## Design tokens

[`tokens.css`](../src/styles/tokens.css) is the source of truth. The primitive palettes describe colours. Semantic roles describe the job a colour does. Components use the roles so both themes respond immediately to the operating system without a client-side theme store.

| Role | Light | Dark | Use |
|---|---|---|---|
| `--canvas` / `--surface` | Ivory 100 / 50 | Stone 950 / 900 | Page and raised surfaces |
| `--ink` / `--muted` | Stone 900 / 600 | Ivory 100 / light stone | Text and secondary information |
| `--brand` / `--on-brand` | Olive 700 / ivory 50 | Sage 300 / olive 900 | Actions and selected values |
| `--selected` / `--selected-strong` | Sage tints | Deep olive tones | Today, checked controls and press states |
| `--accent` / `--accent-soft` | Clay 600 / 100 | Clay 300 / 950 | Meal and status labels, current section and notices |
| `--danger` / `--danger-soft` | Red 700 / 100 | Red 300 / 950 | Destructive actions and validation |
| `--control` / `--line` / `--divider` | Darker control edges and light rules | Light control edges and darker rules | Use `--control` on input boundaries. Faint rules only separate content. |
| `--focus` | Blue `#105ea2` | Blue `#8dcaff` | 3px focus ring, generally offset by 3px |

- **Type.** Fraunces gives titles and food names weight. Italics emphasise a word in the main heading. Outfit carries labels, quantities, controls and longer passages. `next/font` serves both locally after the build. The scale runs from `--text-xs` for short labels through `--text-base` for body copy to the fluid `--text-display`. Keep measurements and form fields in the sans serif.
- **Space.** The `--space-*` scale starts at 0.25rem. `--gutter` and `--section-gap` scale with available width. Use `--page-width` (88rem) for collections, `--form-width` (54rem) for focused tasks and `--reading-width` (68ch) for prose.
- **Shape and depth.** Three radii cover photos, cards and dialogs. Use rules to separate rows. The account menu and modal sheet use `--shadow`. A modal has a separate `--scrim`.
- **Motion.** `--speed` and `--ease` drive colour transitions. Reduced motion disables those transitions and the spinning progress treatment. Text still conveys state. Forced colours add outlines and system control boundaries.

## Reusable patterns

[Global CSS](../src/app/globals.css) imports Tailwind, tokens, shared base and shell rules, then feature styles. Feature files own their layout. Keep shared controls in [`base.css`](../src/styles/base.css). Use a new semantic token when a role is shared across screens.

| Pattern | Implementation | Behaviour |
|---|---|---|
| Page title, actions and notices | [`ui.tsx`](../src/components/ui.tsx), [`link.tsx`](../src/components/link.tsx) | Use links for navigation and buttons for changes. Pending buttons block repeat submissions. Status and alert regions distinguish progress, success and failure. Empty states describe a useful next step. |
| Form fields | [`field.tsx`](../src/components/field.tsx), [`ingredient-rows.tsx`](../src/components/ingredient-rows.tsx) | Persistent labels, native selects and checkboxes, associated hints and errors. Ingredient rows use stable identifiers so editing or removing a row preserves its neighbours. |
| Dialogs and decisions | [`dialog.tsx`](../src/components/dialog.tsx), [`action-group.tsx`](../src/components/action-group.tsx), [`use-action.ts`](../src/components/use-action.ts) | Native modal focus containment, visible close control and Escape. An outcome can remain available when its original action disappears after a server refresh. |
| Weekly menu | [`plan-board.tsx`](../src/components/plan-board.tsx), [`day.tsx`](../src/components/menu/day.tsx) | Each article has a date, dinner photo, labelled meals and a details control where applicable. A menu with missing dish names or dinner photos can use a single batched recipe lookup. A supplied meal name or photo takes precedence. |
| Recipe cards and photos | [Library](../src/app/recipes/page.tsx), [`recipe-art.tsx`](../src/components/recipe-art.tsx), [`food-photo.tsx`](../src/components/food-photo.tsx) | The recipe heading is the single card link. Its target and focus ring cover the card. Reserved image space prevents the text moving as photos load. Full photos and credits are available on the recipe. |
| Cooking and ratings | [`cook-along.tsx`](../src/components/cook-along.tsx), [`recipe-actions.tsx`](../src/components/recipe-actions.tsx) | Checklists use native checkboxes with text progress. Ratings use named toggle buttons with a check mark and `aria-pressed`. The member can clear a score. |

## Reflow and keyboard access

The root inline-size container lets rem-based layout thresholds follow enlarged text. The small-screen menu starts with daily cards. At tablet widths the cards share rows using CSS subgrid. Four columns fit from 60rem and all seven days align from 76rem. Short laptop windows use a shallower image crop and tighter vertical spacing. Keep the day sequence in DOM order at every size.

One role-aware navigation landmark moves between the bottom bar and the header. The bottom bar reserves space for safe areas. With very little height or very large text it moves into the page flow. Skip navigation leads to the one main landmark. A focused field that the browser leaves under the bar scrolls into view. Common controls target at least 44 CSS pixels. Text links in sentences retain normal line spacing.

## Rendering and data boundaries

- Next.js server components load the session, permission-filtered records, weekly menu, library and cookbook. Only interactions that need browser state or mutation handling use client components.
- `Link` uses `useLinkStatus` to show navigation progress while keeping the current page mounted. Automatic route prefetch is off by default for these session-specific destinations. A screen full of recipe cards would otherwise request many routes before a selection.
- The server remains authoritative for permissions, approval state, grocery totals and family ratings. The shopping list updates optimistically, then reconciles against the shared list. Failed requests restore the previous value and announce the error.
- Query and form transformations are in [`src/lib`](../src/lib). The app parser accepts the existing optional `servingsLabel` field. Editing preserves zeroes, attribution, nutrition origin and unmodified image associations. No migration is required. The Chef endpoints, authentication rules and grocery calculations are unchanged.
- Protected photos use the existing browser-session media route. A shared image optimiser would lack the viewer’s session. Only the public sign-in still life goes through `next/image`. Day and library images next to the same dish name are decorative. The cookbook uses the supplied alternative text where available.

## Artwork and attribution

The menu and recipe photos remain the original family library media. Their stored credits appear in day details, week details or the recipe gallery. The illustrated fallback is decorative and makes no claims about the dish’s ingredients. Icons come from `lucide-react`. The small wheat favicon is drawn in SVG.

Two original assets were generated with OpenAI’s built-in `image_gen` tool and encoded as WebP. The sign-in illustration is independent of private family media. The four kitchen engravings share one transparent image, cropped in CSS.

<details>
<summary>Generation prompts and final asset paths</summary>

[`src/app/sign-in/supper.webp`](../src/app/sign-in/supper.webp)

```text
Vertical 4:5 photorealistic editorial food photograph, full bleed, for the sign-in page of an independent British family kitchen. A beautiful simple supper caught in late afternoon window light. Overhead at a slight angle, a large shallow handmade ivory ceramic bowl of fresh pappardelle with roasted cherry tomatoes on the vine, torn basil, olive oil and delicate parmesan shavings is the unmistakable central subject. Natural, delicious, imperfect, abundant. A worn oak table, rumpled muted dark olive linen, antique silver fork, a torn piece of sourdough on a small side plate just inside the top edge, a cut glass tumbler of water catching the light. Considered asymmetric still life, rich true browns, vibrant restrained tomato reds and deep natural leafy greens. Directional soft side light, luminous highlights and deep shadows, subtle film grain. Quality of a contemporary British bistro cookbook, intimate and unpretentious. Keep the bowl and pasta in the middle so the photo can also crop to a wide landscape strip. No people, no writing or logos, no graphic elements, no border. One photograph only.
```

[`src/styles/ingredients.webp`](../src/styles/ingredients.webp)

```text
Create a square transparent PNG asset sheet of four separate traditional culinary engraving illustrations for a refined British restaurant recipe book. Precise grid 2 columns by 2 rows, equal 50% cells with transparent central gutters. Top left: a small vine of two ripe heirloom tomatoes with leaves. Top right: a leafy sprig of fresh sage with exquisite veining, arranged diagonally. Bottom left: crossed curved chilli peppers with a small leaf. Bottom right: a garlic bulb with two separate cloves. Each single self-contained illustration perfectly centered in its own quadrant, equal in prominence and occupying about 74 percent of that quadrant's width, with comfortable fully transparent padding on every side. Beautiful tactile monochrome finely engraved copperplate pen-and-ink, elegant old botanical natural history cookbook etching, accurate shapes, confident thin dark olive contours with expressive sparse hatch lines for shadows. Only single-colour dark opaque ink lines against alpha transparency, including transparent internal uninked spaces. Absolutely no background, no white fill, no lettering, no labels, no frames, no panels or grid lines, no other elements.
```

</details>
