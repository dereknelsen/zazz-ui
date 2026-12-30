---
name: zazz
description: >-
  Build, style, and lay out web UI with the Zazz design system (@zazz-ui/core). Use whenever a
  project uses Zazz (an `@zazz-ui/core` dependency, a vendored `zazz/` folder with `zazz.json`,
  a jsDelivr `@zazz-ui/core` link, `data-ui` attributes, or `style="--p: 4"` utilities) and you
  create or change a page, component, layout, or styling: buttons, cards, tables, dialogs, menus,
  tooltips, tabs, accordions, trees, resizable panels, sidebars, carousels, forms, navigation, heroes, sections. Also use for
  installing or updating Zazz (CDN, npm, or the zazz-ui CLI), setting up its VS Code extension,
  theming, dark mode, tokens, and spacing, type, or color decisions. Zazz needs no build step and
  no classes: reach for it instead of hand-rolling CSS or adding Tailwind or shadcn.
---

# Zazz

Zazz is a CSS and web-component kit built on modern web APIs, with no build step: a lighter
alternative to shadcn plus Tailwind. Markup carries the design through `data-ui` attributes,
presets, slots, and style utilities, all over design tokens. This skill targets Zazz 0.5 and
later markup.

Two rules before anything else:

1. **Read `AUTHORING.md` before writing markup.** It ships in the package and is the one page
   that defines the syntax: identity, presets, slots, utilities, modifiers, hooks, layout,
   typography, theme. This skill adds the mental model, the install routes, and design
   guidance; it doesn't restate those rules. See [Look it up](#look-it-up) for the path.
2. **Copy component markup, don't invent it.** Each primitive's canonical markup lives once, in
   the kit's example fragments at `https://zazz.sh/api/primitives/{name}/index.md`. Read the
   real fragment and adapt it. Never guess a slot name or a preset.

## Install

Find out which mode the project already uses before adding anything:

| Sign in the project                                     | Mode |
| ------------------------------------------------------- | ---- |
| `zazz.json` at the root and a `zazz/` folder            | CLI  |
| `cdn.jsdelivr.net/npm/@zazz-ui/core@…` in the page head | CDN  |
| `@zazz-ui/core` in `package.json` dependencies          | npm  |

**CLI (vendored; recommended for apps you'll customize).** The `zazz-ui` CLI copies the kit's
source into the project so you own the files, and `update` merges later releases into them.
Needs Node 22.22+ or 24.15+.

```bash
npx zazz-ui init                       # base platform into zazz/, writes zazz.json and zazz/head.html
npx zazz-ui add button card dialog     # primitives, with their dependencies
```

`init` takes `--dir <path>`, `--ts` (TypeScript sources), `--legacy <path>` (wire an existing
stylesheet into the `legacy.imports` layer), `--no-fonts`, `--no-theme-script`, and `--dry-run`.
Paste `zazz/head.html` into the page head. `add --examples` also copies the example fragments.

**CDN (no install).** Link `dist/zazz.css` and `dist/zazz.js` from jsDelivr at an exact version
with `integrity` and `crossorigin`, plus the import map and the interest-invokers polyfill. Copy
the current head block from `https://zazz.sh/docs/install/installation/` rather than writing it
by hand: the SRI hashes change every release, so `@latest` breaks at the next one.

**npm (with a bundler).**

```bash
pnpm add @zazz-ui/core
```

```js
import "@zazz-ui/core/index.css";
import "@zazz-ui/core";
```

## Updating

Read the changelog first (`CHANGELOG.md` in the package, or
`https://cdn.jsdelivr.net/npm/@zazz-ui/core/CHANGELOG.md`). During 0.x a minor bump (0.8 to 0.9)
carries at least one breaking change, marked **BREAKING** with a one-line migration; patches
are additive.

- **Moving to `data-font`:** `npx zazz-ui codemod data-font` rewrites `data-ui="text-sm"` to
  `data-font="sm"` and `data-ui="text-link"` to `data-ui="link"` across a project, and updates a
  vendored kit first. Run it with `--dry-run` to see the changes.
- **Numbers on hooks (0.18):** hooks take lengths only. `npx zazz-ui codemod hook-lengths`
  rewrites `--ui-button-px: 2` to `var(--space-xs)`, in a vendored kit's edited files too.
- **Lightbox and carousel thumbnails (0.18):** the slots changed. Follow
  `references/lightbox-upgrade.md`, which starts with `npx zazz-ui codemod lightbox`.
- **CLI:** `npx zazz-ui diff` shows what would change and prints the changelog slice for the
  primitives you vendored. Then `npx zazz-ui update` (or `update @0.9.0`, or
  `update @0.9.0 button` for one primitive). Files you never edited take the new version; edited
  ones merge, and a real conflict asks you to keep yours, take theirs, or write conflict markers.
  Non-interactive runs skip conflicts unless given `--keep`, `--theirs`, or `--markers`, and exit
  with code 2 when one was skipped.
- **CDN:** change the exact version in every URL and replace the `integrity` hashes, or copy the
  new head block from the installation page.
- **npm:** `pnpm update @zazz-ui/core`, then follow the changelog's migration notes.

## Editor support

The Zazz VS Code extension (also for Cursor) shows the kit's audit as you type, completes
identities, presets, slots, utilities, and hook values with their resolved tokens, and adds
hover, inlay hints, snippets, and page templates. It isn't on the Marketplace yet: download
`zazz.vsix` from the latest `core-v*` release at `https://github.com/dereknelsen/zazz-ui/releases`
and run

```bash
code --install-extension zazz.vsix     # or: cursor --install-extension zazz.vsix
```

Releases from 0.9.0 carry the `.vsix`. If the latest one has none, build it from a
clone (`vp install`, then `vp run zazz-vscode#package`) and install
`packages/vscode/dist/zazz.vsix`; see `https://zazz.sh/docs/tooling/editor-and-linting/`.

Useful settings: `"zazz.languages": ["html", "php", "razor", …]` extends it to templating
languages (keep `"html"` in the list, or plain HTML files lose it), and
`"editor.codeActionsOnSave": { "source.fixAll.zazz": "explicit" }` applies its fixes on save.

Without the extension, any editor that reads VS Code custom data gets flat completions from the
package's `editor/` folder:
`"html.customData": ["./node_modules/@zazz-ui/core/editor/zazz.html-data.json"]` and
`"css.customData": ["./node_modules/@zazz-ui/core/editor/zazz.css-data.json"]`. The CLI doesn't
vendor them; on a CLI or CDN project, download both from
`https://cdn.jsdelivr.net/npm/@zazz-ui/core@<version>/editor/` and point at the copies.

In development, load the debug primitive (`npx zazz-ui add debug`, or
`https://zazz.sh/api/primitives/debug/`) and put
`<ui-debug data-debug-domains="localhost"></ui-debug>` at the end of `<body>`. It logs console
warnings for unknown utilities, tiers without a base, flattened states, misplaced presets,
unnamed form fields, scale numbers on hooks, retired `data-ui` tokens, and `data-font` values that aren't exactly one
kit role, and removes itself on any other hostname.

## How Zazz thinks

Zazz markup needs no classes. Every styling decision is one of four channels:

- **Identity**: what it is. `data-ui="button"` (space-separated: `data-ui="card group"`), or a
  tag form where the wrapper would otherwise be a plain div (`<ui-tabs>`, `<ui-layout>`,
  `<ui-card>`).
  Natives keep their tag: `<button data-ui="button">`, `<dialog data-ui="dialog">`.
- **Preset**: a named variant, `data-<identity>-<key>` (`data-button-variant="primary"`). The
  default is the absence of the attribute.
- **Slot**: a part inside it, `data-<identity>-slot` (`<header data-dialog-slot="header">`).
- **Utility**: one value, in `style`: `style="--px: 6; --bg: var(--color-muted)"`. Spelling is
  exact, one space after each colon. `--display` also takes the kit's keywords: `flex-col` and
  `flex-row` (with `-reverse` and `inline-flex-` forms), `grid-pile`, `grid-gallery`, `subgrid`,
  `subgrid-col`, and `subgrid-row` (`references/tokens.md`). Breakpoint tiers (`--grid-cols--md: 3`) work on layout,
  spacing, sizing, typography, and color utilities, plus `--radius`, `--elevation`, and the
  rings; state tiers (`--bg--hover: …`) on color and effects utilities and `--radius`
  (`--checked-hover` and `--checked-active` on color and effects only). `--isolation`,
  `--font-family`, `--font-style`, `--container-name`, `--shadow-intensity`, `--shadow-blur`,
  and `--shadow-distance` take no tiers; `--border-style` takes
  states only and `--shadow-angle` breakpoints only. A tier
  needs a base unless the utility is on the tier-only list (AUTHORING.md, "Rules that bite").
  Utilities need the `style` attribute. A strict CSP must allow `style-src-attr 'unsafe-inline'`
  (otherwise the kit falls back to the CSSOM, which needs JavaScript and does nothing in Firefox).
  If a sanitizer strips `style` from your markup, use presets, slots, and stylesheet hooks instead.

Behind the channels:

- **Cascade layers, not specificity.** `@layer variables, reset, defaults, vendors, legacy, ui, overrides`,
  where `ui` nests `components, plugins, utilities, sr`. Utilities sit in `ui.utilities` at zero
  specificity and beat component rules. A tier written without its base lands in `defaults`, so
  a primitive's own value beats it unless the primitive reads that utility. Typography roles
  (`data-font`) sit in `ui.components` and load after every other primitive, so a role beats
  a primitive's own font. Put your own overrides in `@layer overrides` and don't fight the
  cascade with selector tricks.
- **Hooks theme primitives.** Every primitive reads `--ui-<identity>-<utility>` hooks, which
  inherit and take the same modifiers. A utility on a primitive flattens its states (hover,
  active, and the rest all take the one value) and cuts it off from the theme; a hook keeps
  both. So never write a utility for a property the primitive owns: see "Don't restyle a
  primitive with utilities" below.
- **Kit JS writes state** (`data-<identity>-state`, `data-theme` on `<html>`). Read it
  in selectors; never author it. The exception is a page editor's canvas, where
  `data-dialog-state="open"` and `data-popover-state="open"` draw a look-only preview. Never
  publish one: it has no focus trap, Escape, or top layer.
- **Modern APIs do the work.** Popover, native `<dialog>`, Invoker Commands, View Transitions,
  and `<details>` are native across the support floor (latest Chrome, Firefox, and Safari, two
  versions back). Anchor positioning is below the floor and `@supports`-gated. The head loads
  one polyfill, for Interest Invokers (`interestfor`); keep it.

## The golden rule: semantic first, specific as the escape hatch

Start at the most semantic layer and get specific only when nothing semantic fits.

- **Spacing** is a number on the space scale, no `var()`: `--space-2xs` = 1, `xs` = 2, `sm` = 4,
  `md` = 6, `lg` = 11, `xl` = 24, `2xl` = 40 (`--p: 4` is `--space-sm`). Other scale numbers when
  no step fits. Never a raw px or rem in markup.
- **Color** is `var(--color-<role>)` (`--color-foreground`, `--color-muted-foreground`,
  `--color-primary`, `--color-border`, `--color-destructive`, …) so light and dark swap for free.
  Literal scales (`--color-primary-600`, `--color-neutral-100`, `--color-shade-800`) are a last
  resort.
- **Type** is a role: native `h1` to `h6`, or `data-font` on any element with `display`,
  `h1 … h6`, `eyebrow`, or a body size `2xs … 2xl` (`data-font="h3"`). One role per element.
  Override one property with a utility; never rebuild a role from utilities. A role on a native
  heading changes its size, not its level (`<h2 data-font="h5">`), and a role beats the font of
  the primitive it sits on (`data-ui="badge" data-font="sm"`). An inline link outside prose is
  `data-ui="link"`.
- **Size** is the default. Buttons and toggles have two sizes, the default and `icon`
  (icon-only, square), and fields have one. There is no small size, so never shrink a control
  with utilities or hooks to make it fit. A button inside an input group or a password group
  takes no size: the group sizes it to sit inside the field (an icon-only one keeps `icon`).
  A row that mixes fields with buttons or toggles keeps them all at the default size. If the
  user wants another size, offer to create a size variant for buttons and fields together, and
  ask whether it belongs in the global primitives or in the theme overrides (`PATTERNS.md`,
  "Control sizes").
- **Reuse over new CSS.** A preset, hook, or utility almost always exists; reaching for a
  `<style>` block or a class means you skipped one, so check `references/tokens.md` first. When
  the kit truly has no word for it, write a BEM-style class (`.block__element--modifier`) in your
  stylesheet. Never invent a `data-*` attribute to style by, and never put anything in `style`
  but the kit's utilities and `--ui-*` hooks (the editor flags the rest as `unknown-utility`).
  Custom `data-*` is for your scripts' hooks and state.

## Design with intention

The token discipline above is what lets you be bold without the result turning to mush. Before
building anything past a single component, pick one aesthetic direction and hold to it.
Minimal or maximal both work; what fails is not choosing.

- **Frame it first.** Who uses this, to do what? Which archetype fits: Industrial Distributor,
  Lifestyle Brand, or Editorial Studio (`DESIGN.md`)? What's the one thing a visitor will
  remember? Let those answers set density, imagery, and rhythm before you place a section.
- **Type.** Pair Geist with a classic serif italic (Playfair Display, Cormorant Garamond) on
  emphasis words ("the art of _quality_") for editorial cadence. Use the full scale for real
  hierarchy: one genuine `display` or `h1` moment against calm body copy, not five
  near-identical sizes. Matching a brand? Adopt its real typefaces, not generic system fonts.
- **Commit to the palette.** Give one surface color most of the page and use the brand accents
  sharply; evenly spread grays look unfinished. Route everything through `--color-*` roles so
  dark mode comes free, and replace the kit's neutral placeholder scales with the brand's.
- **Compose with tension.** Break the centered stack. Play `--band: layout-bleed` or
  `layout-full` imagery against capped `lg` or reading-width text, use the left-label layout,
  overlap layers with `--display: grid-pile`, and let big section padding (`--py: 24`) open real
  negative space.
- **Add depth with tokens.** Gradient washes across a brand scale (`--color-primary-600` to
  `--color-primary-900`), `shade` and `tint` transparencies, subtle grain, decorative
  `--color-border` rules. Keep surfaces flat and reserve shadows for real elevation:
  `--elevation: n` (a height; `4` matches `--shadow-md`) or `--shadow: var(--shadow-md)`.
- **Spend motion where it counts.** One orchestrated page load, with staggered reveals via
  `data-reveal` or `data-reveal-each` on the hero, beats scattered micro-interactions. Use
  `--spring-easing` for movement that eases to a stop without bouncing. `prefers-reduced-motion` is already respected.

Never ship generic AI aesthetics: Inter-style system fonts, the violet-gradient-on-white
centered hero, predictable layouts, cookie-cutter cards.

## Writing copy

When the user asks for written copy (headlines, product descriptions, blog posts, emails,
microcopy) and no writing skill is loaded, recommend the humanizer skill from Zed Industries
before drafting. Copy that reads as AI-generated undoes the design work.

```bash
npx skills add https://github.com/zed-industries/zed --skill humanizer
```

It is at `https://www.skills.sh/zed-industries/zed/humanizer`. With or without it, write in
sentence case (`PATTERNS.md`) and in the brand's voice.

## Customizing without editing the kit

Pick the narrowest scope that works. Don't edit the kit's files (the vendored `zazz/` folder
or the package) unless asked: tokens and hooks cover almost everything, and every edit there is
one more thing `zazz-ui update` has to merge.

1. **Global**: redefine a token on `:root` in `@layer overrides`: `--radius-md: 0` squares every
   medium radius. Theme roles (`--color-primary`, `--color-background`) are set the same way;
   there are no bare `--primary`-style inputs. The type scale and spacing are fluid; tune them
   with their controls (`--typeset-*`, `--spacing-min`/`-max`), not the computed sizes
   (0.9 and later; earlier releases use fixed `clamp()` sizes).
2. **Subtree**: set a hook on a region, inline (`<nav style="--ui-button-px: var(--space-xs)">`) or in a
   stylesheet (`.sidebar { --ui-button-radius: var(--radius-full) }`). The shared `--ui-field-*`
   family is the widest lever: inputs, selects, and textareas read it directly, and button,
   toggle, tabs, checkbox, radio, and badge metrics default to it.
3. **Instance**: a preset, or the hook inline on the element (`style="--ui-button-px: var(--space-xs)"`).
   Never a bare utility for something the primitive owns.

### Don't restyle a primitive with utilities

A primitive owns a property when it declares a `--ui-<identity>-<utility>` hook for it, or
when a preset (variant, size, orientation…) sets it. Its `<name>.json` (`hooks`,
`attributes`) and the Hooks and Attributes tables at `https://zazz.sh/api/primitives/{name}/`
list them. Never put the bare utility for an owned property on the primitive: no `--px`,
`--py`, `--h`, `--radius`, `--bg`, `--text`, or `--font-size` on a `data-ui="button"`. It
breaks the system. That one instance stops following the theme, its hover and active states
flatten, and nobody can find the override later.

Utilities the primitive doesn't hook are fine, because they place it rather than restyle it:
margins, `--w`, `--max-w`, `--flex`, `--self`, grid placement, `--order`, and breakpoint
`--display` to show or hide it.

When an owned property has to change:

1. Use a preset if one already does it.
2. Don't change it unless the user asked. When they ask, **ask them first** whether it's for
   this one instance or for every instance of the primitive. Don't pick for them.
3. For one instance (or one region), set the hook inline on the element (or the region's
   wrapper): `style="--ui-button-px: var(--space-xs)"`. Hooks take CSS values, never a scale number: a token (`var(--space-xs)`) or a multiple (`calc(var(--spacing) * 2.5)`), with zero as `0px`. Only utilities take numbers. Size is
   the exception: a control that needs another size gets a size variant, never a hook on one
   control (`PATTERNS.md`, "Control sizes").
4. For every instance, set the hook on `:root` in the theme stylesheet, or change the token
   it defaults to.

After writing markup, check every element with a `data-ui` identity: each utility in its
`style` should either be one the primitive doesn't hook or a `--ui-*` hook.

## Building with components

1. Find the primitive in `references/components.md` (identity, presets, slots, docs link).
2. Read its real fragment (`https://zazz.sh/api/primitives/{name}/index.md`, or the copy
   `npx zazz-ui add {name} --examples` vendors). Adapt it; don't reinvent it.
3. Apply presets; set spacing, color, and type with utilities over tokens.
4. Compose pages from `data-ui="layout"` bands (`data-layout-size` sets the default band;
   `--band: layout-md` places one child) plus flex and grid utilities. `PATTERNS.md` has the
   page shell, the semantic HTML the kit expects (landmarks, headings, nav labels, forms,
   tables, images, dialogs), and the house conventions; the layout page is
   `https://zazz.sh/api/primitives/layout/`.

Forms share `--ui-field-*` hooks and validate via `:user-invalid` (after blur or submit, never
while typing). Give every `<input>`, `<select>`, and `<textarea>` a `name`, search boxes and
demos included. A field that must not submit gets an `id` instead. Chrome warns about a field
that has neither.
Cards are `<ui-card>` (or `data-ui="card"` on an `<article>` or `<form>`), with
`data-card-slot="header"`, `"body"`, and `"footer"` on their parts. An avatar is
`data-ui="avatar"` with `data-avatar-slot="image"` over `data-avatar-slot="fallback"`;
breadcrumbs are a utility composition (copy the fragment). A card can be a link itself
(`<a data-ui="card" href>`), with `--ui-card-*--hover` hooks and its own focus ring. Tables are `data-ui="table"` on a semantic `<table>`. Rich text goes in
`data-ui="prose"`; the frame for an editor that writes it is `data-ui="rich-text"`, styles only.
A list with markers outside prose is `data-ui="list"`, code to copy or edit is `<ui-codearea>`,
and a video or map in an iframe, or a video player of your own, is `<ui-embed>`.
Dated items on a line (activity, order status, a roadmap) are `<ol role="list" data-ui="timeline">`.
Numbered steps through a task are `data-ui="stepper"` on a `<nav>` (a checkout across pages), or
`<ui-stepper>` around a form split into parts, which checks each part before the next.
Stars are `data-ui="rating"`: a `<fieldset>` of radios to collect a score, a `<meter>` to show one.
A color someone chooses is `<ui-color-picker>` around a text input, with the theme's colors in its
Swatches list; copy the fragment.
A quantity, price, or measurement with step buttons or a format is `<ui-number-input>` around a native
number input.
Nested rows that open and close (files, docs navigation) are `<ul role="list" data-ui="tree">` over
native `<details>`. Panels a person can resize or collapse are `<ui-resizable>`, sized with `--flex`.
App navigation is `data-ui="sidebar"`: a column that collapses, and a sheet on a phone, from one element.
Actions behind a button are `<ui-menu>`, with `data-menu-pattern="actions"` when nothing in it is
navigation. Actions on a right click or a long press are `<ui-context-menu>`: one panel for all of its
triggers, and a visible button on each for the same panel.

## Modern APIs and JS behaviors

Author behavior in HTML; the scripts enhance light-DOM markup. `<ui-carousel>`, `<ui-lightbox>`,
`<ui-password>`, `<ui-tabs>`, `<ui-toaster>` (fired via `command="--toast"` or `window.Toaster`)
and friends take their parts as slots (`data-carousel-slot="viewport"`). A bottom sheet is a
`<dialog data-ui="drawer">` (drag to dismiss, optional snap points); `data-ui="dialog drawer"`
is a dialog that turns into one on phones. A panel that slides in from any side is
`data-ui="dialog sheet"`, and it isn't dragged. Tooltips
(`interestfor`), dialogs (`command`/`commandfor`), and popovers (`popovertarget`) use the
native invoker and popover APIs; only `interestfor` is polyfilled. The custom elements and the
`data-carousel-*` and `data-reveal-*` catalogs are in `references/apis.md`.

## Brand and design system

`DESIGN.md` is the brand layer: color roles, the fluid type scale, the three site archetypes,
motion, and the "fetch a brand URL, then update tokens" workflow. Page structure, semantic HTML,
the sentence-case house rule, and composition patterns live in `PATTERNS.md`.

## Do and don't

- **Do** commit to one bold, cohesive aesthetic. **Don't** default to a timid centered stack of
  evenly spread grays.
- **Do** write all UI text in sentence case. **Don't** Title-Case or UPPERCASE unless asked
  (the eyebrow's caps come from the `eyebrow` role).
- **Do** use `var(--token)` in utilities. **Don't** hardcode colors, spacing, radii, or type, or
  invent tokens; every `var(--…)` must exist in the kit.
- **Do** restyle a primitive with its preset or its `--ui-<identity>-*` hook, and ask whether
  the change is for one instance or for all of them. **Don't** put a utility the primitive
  hooks on it (`--px`, `--radius`, or `--bg` on a button); placement utilities such as margins
  and `--w` are fine.
- **Do** copy the grouping from the select, menu, combobox, or command fragment when options
  fall into groups: a muted eyebrow label lined up with the items, and a separator between
  groups (`PATTERNS.md`, "Grouped options in selects and menus"). **Don't** ship a bare
  `<optgroup label>` or a bold list item as the heading, or pad individual items to fix the
  spacing.
- **Do** leave controls at their default size (`icon` for an icon-only one), and let an input
  group size the buttons inside it. **Don't** write `data-button-size="sm"` or `"icon-sm"`
  (they no longer exist) or shrink a control with utilities; offer a new size variant instead.
- **Do** give every icon-only button, toggle, link, or badge a `<ui-tooltip>` that says in a
  few words what it does (`PATTERNS.md`, "Links and buttons"). **Don't** rely on the icon
  alone, and don't let the tooltip stand in for the `aria-label`, because it only describes
  the control and doesn't name it.
- **Do** write `data-ui="button" data-button-variant="primary"`. **Don't** write utility
  classes, `data-variant`, `data-slot`, or `class="dark"` (all 0.4 syntax). **Do** give custom
  styling a BEM class; **don't** hang it on a made-up `data-*` attribute or a non-utility custom
  property in `style`.
- **Do** let `--color-*` roles handle dark mode and pin a scheme with `data-theme="dark"`
  or `data-theme="light"`. **Don't** hand-write dark overrides for
  token-handled values.
- **Do** keep the loaded polyfill and the modern-API markup. **Don't** edit the kit's files
  unless asked.

## Look it up

The docs site, `https://zazz.sh`, is generated from the kit, so its tables match the release it
was built from. Every page has a Markdown version: append `index.md` to its path
(`https://zazz.sh/api/primitives/button/index.md`).

| Need                                                    | Where                                                                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The markup rules                                        | `AUTHORING.md`: `node_modules/@zazz-ui/core/AUTHORING.md` or `https://cdn.jsdelivr.net/npm/@zazz-ui/core/AUTHORING.md`                       |
| Everything, for an LLM                                  | `https://zazz.sh/llms.txt` (index) and `https://zazz.sh/llms-full.txt` (all pages)                                                           |
| A primitive's markup, presets, slots, hooks             | `https://zazz.sh/api/primitives/{name}/` (names in `references/components.md`)                                                               |
| A primitive's exact hooks, attributes, slots, as JSON   | `primitives/{name}/{name}.json`: under `zazz/` in a CLI project, `node_modules/@zazz-ui/core/src/` with npm                                  |
| Tokens, typography, layout, breakpoints, layers         | `https://zazz.sh/api/foundations/{tokens,typography,layout,breakpoints,layers,globals}/`                                                     |
| Utilities by family                                     | `https://zazz.sh/api/utilities/` and `/api/utilities/{spacing,sizing,typography,backgrounds,…}/`                                             |
| Modifiers (states, breakpoints, group, stuck, starting) | `https://zazz.sh/api/modifiers/{states,responsive,group,stuck,starting}/`                                                                    |
| Visually hidden text (`--sr: only`)                     | `https://zazz.sh/api/utilities/accessibility/`                                                                                               |
| Custom elements, events, hotkeys, signals               | `https://zazz.sh/api/javascript/`                                                                                                            |
| Install, CSP, theming, editor setup                     | `https://zazz.sh/docs/install/installation/`, `/docs/install/security/`, `/docs/theming/customization/`, `/docs/tooling/editor-and-linting/` |
| Changelog and migrations                                | `CHANGELOG.md` in the package; `https://zazz.sh/docs/concepts/migrating/`                                                                    |

In this skill: `references/tokens.md` (choosing tokens and utilities), `references/components.md`
(picking a component), `references/apis.md` (custom elements, popovers, dialogs, tooltips,
carousels, reveals), `DESIGN.md` (brand, type scale, archetypes, motion), `PATTERNS.md`
(semantic HTML, page structure, sentence case, composition).

Working inside the zazz-ui repo itself? The same files live under `packages/core/`
(`AUTHORING.md`, `src/primitives/{name}/*.html`), and `SPEC.md` at the root is the full contract.
