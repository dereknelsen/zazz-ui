---
version: alpha
name: zazz-design
description: Zazz combines editorial typography with emotive imagery to create web applications and B2B, wholesale, and retail experiences that feel trustworthy, brand-authentic, and premium without pretension.
colorMode: light dark

colors:
  # No defaults ship — author every value from the brand (see Brand Customization below).
  # Values are OKLCH — the authoritative token format (HEX is imprecise for our scales).
  # Each name is a theme role: set it on :root as --color-<name>; markup reads var(--color-<name>).
  # Theme (author light-mode values; dark mode swaps automatically)
  background:
  foreground:
  border:
  border-foreground:
  card:
  card-foreground:
  popover:
  popover-foreground:
  input:
  input-foreground:

  # Text selection (defaults to the primary pair)
  selection:
  selection-foreground:

  # Overlay
  muted:
  muted-foreground:
  faded:
  faded-foreground:

  # Brand
  primary:
  primary-foreground:
  secondary:
  secondary-foreground:
  tertiary:
  tertiary-foreground:

  # Status — conventional hues (blue / green / amber / red) are fine when the brand has no equivalent
  info:
  info-foreground:
  success:
  success-foreground:
  warning:
  warning-foreground:
  destructive:
  destructive-foreground:

typography:
  # Font families are intentionally unspecified — set them in `fonts` below from the brand.
  # The size / weight / leading / tracking scale is structural — keep it.
  display:
    fontSize: 5.96rem
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: -0.05em
  h1:
    fontSize: 4.77rem
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: -0.05em
  h2:
    fontSize: 3.81rem
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: -0.025em
  h3:
    fontSize: 3.05rem
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.025em
  h4:
    fontSize: 2.44rem
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.015em
  h5:
    fontSize: 1.95rem
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.01em
  h6:
    fontSize: 1.56rem
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.005em
  body-xl:
    fontSize: 1.56rem
    fontWeight: 400
    lineHeight: 1.5
  body-lg:
    fontSize: 1.25rem
    fontWeight: 400
    lineHeight: 1.5
  body-md:
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontSize: 0.8rem
    fontWeight: 400
    lineHeight: 1.5
  body-xs:
    fontSize: 0.64rem
    fontWeight: 400
    lineHeight: 1.5
  eyebrow:
    fontSize: 0.58rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.05em
  mono:
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6

spacing:
  # --space-2xs … --space-2xl (multiples of --spacing; desktop maximums). No numeric step scale.
  2xs: 4px
  xs: 8px
  sm: 16px
  md: 24px
  lg: 44px
  xl: 96px
  2xl: 160px

rounded:
  # Roundness is unspecified — author the scale from the brand (full stays pill).
  2xs:
  xs:
  sm:
  md:
  lg:
  xl:
  2xl:
  full: 9999px

components:
  # Variants below are shipped presets: data-button-variant / data-badge-variant / data-card-variant
  # (no attribute = default). The secondary and tertiary button and badge presets follow the
  # primary pattern with their own role and -foreground. The info, success, warning, and
  # destructive presets do too. Each role is a pale surface, and its -foreground is the same hue
  # at 4.5:1 or better. Solid fills change lightness on hover and press. The muted and faded
  # fills are translucent and get more opaque.
  button-default:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-muted:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-outline:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-destructive:
    backgroundColor: "{colors.destructive}"
    textColor: "{colors.destructive-foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  button-link:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: 0px
    padding: 0px
  card:
    backgroundColor: transparent
    textColor: "{colors.card-foreground}"
    rounded: 0px
    padding: 0px
  card-outline: # plus a 1px {colors.border} border
    backgroundColor: transparent
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-muted:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: 24px
  card-floating: # plus {shadow.sm} and a 1px {colors.border} border
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.lg}"
    padding: 24px
  input:
    backgroundColor: "{colors.input}"
    textColor: "{colors.input-foreground}"
    rounded: "{rounded.md}"
    padding: 10px
  badge:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: 8px
  badge-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.sm}"
    padding: 8px
  badge-muted:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: 8px
  badge-ghost:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: 8px
  badge-link:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: 0px
    padding: 0px

fonts:
  # Unspecified — author from the brand's real typefaces (never default to generic system fonts).
  body:
  heading:
  mono:
roundness:
---

> **🎨 CRITICAL: Brand Customization**
>
> The token frontmatter above ships **intentionally blank** — no default colors, fonts, or roundness.
> Fill it from the brand before generating anything. (The semantic spacing scale and the type
> size/weight/leading/tracking scale are structural — leave them as-is.)
>
> When a URL or brand instructions are provided alongside this file:
>
> 1. **Fetch the website** — extract the brand's color palette, logo, imagery style, and visual identity
> 2. **Fill the YAML frontmatter** — author `colors`, `fonts`, `rounded`, and `roundness` to match the brand as precisely as reasonable
> 3. **Include the logo** in the header and footer of generated designs
> 4. **Adapt the archetype** — choose the site archetype (below) that best fits the brand's market position
>
> Generate OKLCH color scales using [Tints.dev](https://www.tints.dev) from extracted brand hex values. The kit's placeholder scales are neutral and bind the brand roles at 950 (light) / 50 (dark); for a real brand, rebind on `:root` (`--color-primary: light-dark(var(--color-primary-600), var(--color-primary-500))`): primary/secondary at step 600 (light) / 500 (dark), tertiary at 500 / 400.

# Design System: Zazz Design System

## 1. Visual Theme & Atmosphere

A conversion-focused eCommerce system for B2B, wholesale, and retail frontends. The aesthetic balances clean commerce mechanics with emotive brand storytelling — editorial serif-italic accents in typography elevate product narratives while surfaces stay clean and product-forward.

Light mode feels like a premium catalog: crisp surfaces with photographic warmth. Dark mode maintains trustworthy character with deeper tones. Typography mixes clean sans-serif body copy with italic serif display words for emphasis ("_quality_", "_value_", "_trusted_") — an editorial cadence that elevates products into brand storytelling.

### Site Archetypes

| Archetype                  | Character                                                                                                       | Typical Clients                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Industrial Distributor** | Function-first, catalog-dense, account-gated. Prominent search, minimal atmosphere. Speed and clarity dominate. | Packaging, safety, industrial supplies, janitorial, electrical |
| **Lifestyle Brand**        | Balanced — product-forward with brand storytelling. Carousels, seasonal collections, aspirational photography.  | Lighting, furniture, home goods, apparel, building materials   |
| **Editorial Studio**       | Gallery-like, story-driven, generous whitespace. Video heroes, craft narratives, asymmetric layouts.            | Artisan goods, luxury, design-forward manufacturers            |

Default to **Lifestyle Brand** when unclear — it balances conversion with brand investment. Most B2B clients fall between Distributor and Lifestyle.

### Design with Intention

The token contract in the frontmatter is what lets you be bold without the result turning to mush. Before generating a screen, commit to a clear aesthetic direction and execute it precisely — **intentionality, not intensity, is the bar.** Refined minimalism and expressive maximalism both win when they're deliberate. First decide: who uses this and to do what, which archetype fits, and the one thing a visitor will remember. Let those answers set density, imagery, and rhythm before placing a single section. Every generation should feel designed for _this_ brand — never converge on the same template, font, or palette twice.

### Design Guidelines

**Creative ambition** — bring a point of view:

- **Commit to a direction** — one cohesive, opinionated aesthetic true to the brand, not a safe average. Vary between light and dark, different type pairings, different atmospheres across generations.
- **Distinctive typography** — pair the brand's sans with a classic serif italic (Playfair Display Italic, Cormorant Garamond Italic) on emphasis words ("_quality_", "_trusted_") for editorial cadence, and use the full scale for real hierarchy: a genuine `display`/`h1` moment against calm body copy, not five near-identical sizes. Always adopt the brand's real typefaces — never default to generic system fonts.
- **Commit to the palette** — a dominant surface with sharp brand accents reads as _designed_; timid, evenly-distributed grays read as slop. The frontmatter ships no default palette — fill it from the brand and make its colors the point.
- **Compose with tension** — break the centered stack. Play full-bleed imagery against capped text columns, use the left-label layout, overlap layers, and let section rhythm (`--py: 24`, 96px) open real negative space. Asymmetry and generous whitespace are choices, not accidents.
- **Build atmosphere, not flat fills** — layer depth from tokens: gradient washes across a brand scale (`--color-primary-600` → `--color-primary-900`), `shade`/`tint` transparencies, subtle noise/grain, decorative `--color-border` rules, and emotive photography. (Keep surfaces flat and reserve `--shadow-*` for genuine elevation — atmosphere lives in the background, not on every card.)
- **Spend motion where it counts** — one orchestrated page-load with staggered reveals delights more than scattered micro-interactions. Use `--spring-easing` / `--spring-duration` for confident, unhurried movement and scroll reveals for narrative pacing.
- **Balance conversion mechanics with brand storytelling** — clear CTAs and product grids alongside testimonials, messaging, and premium photography.

**Discipline** — keeps it consistent:

- **Never use generic AI aesthetics** — no cold tech minimalism, cliched startup palettes, sterile layouts, or the lazy violet-gradient-on-white centered hero. Designs must feel unique to the brand.
- **Use Zazz tokens exclusively** — never hardcode colors, spacing, radii, shadows, or typography. Use `var(--token-name)` in style utilities (`style="--bg: var(--color-card)"`); markup rules are in `AUTHORING.md`.
- **Typography via roles** — native `h1`–`h6` or `data-font="<role>"`; override one property with a utility, never rebuild a role from utilities.
- **Spacing via the `--space-*` semantic scale** — never use arbitrary px/rem values.
- **Dark mode for free** — `--color-*` roles auto-swap; pin a scheme with `data-theme="dark"` or `"light"`; never write separate dark-mode overrides for token-handled values.

---

## 2. Color Palette & Roles

### Theme (Mode-Aware Role Tokens)

Markup reads `--color-<role>`, and a theme sets the same `--color-<role>` on `:root` (there are no bare `--<role>` inputs).

| Token                          | Role                                          | Light Character              | Dark Character               |
| ------------------------------ | --------------------------------------------- | ---------------------------- | ---------------------------- |
| `--color-background`           | Page surface                                  | White / warm off-white       | Near-black (brand-cast)      |
| `--color-foreground`           | Default text                                  | Rich charcoal (neutral-900)  | Pure white                   |
| `--color-border`               | 1px lines and dividers                        | Translucent dim (shade-50)   | Translucent light (tint-200) |
| `--color-border-foreground`    | Text on outlined/bordered elements            | Near-opaque white (tint-950) | Half black (shade-500)       |
| `--color-card`                 | Card surface, elevated from background        | Pure white                   | Dark charcoal                |
| `--color-card-foreground`      | Text on cards                                 | Rich charcoal                | Pure white                   |
| `--color-popover`              | Popover / menu surface                        | Pure white                   | Near-black (neutral-950)     |
| `--color-popover-foreground`   | Text on popovers and menus                    | Rich charcoal                | Pure white                   |
| `--color-input`                | Input field background                        | Near-white (neutral-50)      | Near-black (neutral-950)     |
| `--color-input-foreground`     | Input text                                    | Rich charcoal                | Pure white                   |
| `--color-selection`            | Text-selection highlight (`:root` only)       | Primary                      | Primary                      |
| `--color-selection-foreground` | Selected text                                 | Primary foreground           | Primary foreground           |
| `--color-muted`                | Subtle dim — always darker than its surface   | shade-50                     | tint-100                     |
| `--color-muted-foreground`     | De-emphasized text, helper copy               | shade-600                    | tint-700                     |
| `--color-faded`                | Subtle fade — always lighter than its surface | tint-400                     | shade-100                    |
| `--color-faded-foreground`     | Text on faded surfaces                        | tint-700                     | shade-700                    |
| `--color-sidebar`              | A sidebar's surface                           | neutral-50                   | neutral-950                  |
| `--color-sidebar-foreground`   | Its text and icons                            | neutral-900                  | white                        |
| `--color-sidebar-accent`       | Its current and hovered rows                  | Muted                        | Muted                        |

### Brand Colors

| Token               | Role                  | Character                                   |
| ------------------- | --------------------- | ------------------------------------------- |
| `--color-primary`   | Dominant brand anchor | Author from the brand's primary color       |
| `--color-secondary` | Complementary accent  | Author from a supporting brand color        |
| `--color-tertiary`  | Third accent          | Author from a third brand color (or derive) |

No brand colors ship by default — author all three from the brand (see the Brand Customization
callout). Brand foregrounds are typically white. Bind step **600** (light) / **500** (dark) for a brand
(the kit's neutral placeholders bind 950 / 50), brand steps **lighter** in dark mode, and generate a full 50–950 OKLCH scale per color via
[Tints.dev](https://www.tints.dev).

Key scale steps for context:

- **-100**: Subtle background tint for sections
- **-500**: Vivid mid-tone (typical dark-mode binding)
- **-600**: Deep saturated (typical light-mode binding)
- **-900**: Near-black for deep accent panels

### Grayscale (Neutrals)

A full `--color-neutral-50` through `--color-neutral-950` scale — author it from the brand, ideally carrying a
subtle cast of the brand hue rather than pure gray. Generate the scale via [Tints.dev](https://www.tints.dev).

### Overlays

- **Shade** (`--color-shade-50` through `--color-shade-950`): Alpha-based dim derived from neutral-950. Use for backdrops and darkening. `--color-shade-900` for modal backdrops (not `--color-muted`).
- **Tint** (`--color-tint-50` through `--color-tint-950`): Alpha-based fade derived from neutral-50, so it carries the neutral's hue. Use for lightening over dark surfaces.

### Status Colors

| Token                 | Character                           |
| --------------------- | ----------------------------------- |
| `--color-info`        | Blue — informational notices        |
| `--color-success`     | Teal green — positive confirmations |
| `--color-warning`     | Amber — cautionary alerts           |
| `--color-destructive` | Red-orange — errors, danger actions |

Each role is a pale surface (a dark surface in dark mode), and its `-foreground` is the same hue at 4.5:1 or better on that surface. Use `-foreground` for status text, borders, rings, and accents on any other surface; the role itself is too faint to read there.

---

## 3. Typography Rules

### Font Families

No font families ship by default — author all three from the brand's real typefaces (with a
sensible web-safe fallback stack). Never default to generic system fonts.

| Token                   | Role               |
| ----------------------- | ------------------ |
| `--font-family-body`    | Body copy, UI text |
| `--font-family-heading` | Headings, display  |
| `--font-family-mono`    | Code, tabular data |

### Weights

| Token                   | Value | Usage                       |
| ----------------------- | ----- | --------------------------- |
| `--font-weight-body`    | 400   | All body text               |
| `--font-weight-heading` | 600   | All headings, display       |
| `--font-weight-strong`  | 500   | Bold/strong inline emphasis |
| `--font-weight-eyebrow` | 600   | Eyebrow labels              |

### Type Scale

The scale is fluid between mobile and desktop viewports (`sm`, `xs`, and `2xs` hold one size unless you lower their `-min`). `md` is `--typeset-base` and each step above it multiplies by `--typeset-scale` (`lg` one step, `display` eight); both grow from their `-min` to their `-max` value across `--fluid-min` to `--fluid-max`. Retune with those controls in `:root`, never by redeclaring a single `--font-size-*`. (0.9 and later; earlier releases compute each size with a fixed `clamp()`.)

| Role (`data-font`) | Size (desktop) | Leading | Tracking | Character                     |
| ------------------ | -------------- | ------- | -------- | ----------------------------- |
| `display`          | 5.96rem        | 0.95    | -0.05em  | Massive hero statement        |
| `h1`               | 4.77rem        | 0.95    | -0.05em  | Primary page heading          |
| `h2`               | 3.81rem        | 0.95    | -0.025em | Section heading               |
| `h3`               | 3.05rem        | 1       | -0.025em | Subsection heading            |
| `h4`               | 2.44rem        | 1       | -0.015em | Component heading             |
| `h5`               | 1.95rem        | 1       | -0.01em  | Small heading                 |
| `h6`               | 1.56rem        | 1       | -0.005em | Minor heading                 |
| `xl`               | 1.56rem        | 1.5     | 0        | Large body / intro paragraph  |
| `lg`               | 1.25rem        | 1.5     | 0        | Lead text                     |
| `md`               | 1rem           | 1.6     | 0        | Default body text             |
| `sm`               | 0.8rem         | 1.5     | 0        | Small UI labels               |
| `xs`               | 0.64rem        | 1.5     | 0        | Captions, fine print          |
| `eyebrow`          | 0.58rem        | 1.2     | 0.05em   | Uppercase label, wide-tracked |

Display and `h1`–`h3` headings use `text-wrap: balance`; `h4`–`h6` and body use `text-wrap: pretty`. Tight-leading on large text, generous-leading on body.

Native `h1`–`h6` carry their heading role without an attribute. Any other element takes one with `data-font` (`<p data-font="h4">`), one role per element, and a role beats the font of the primitive it sits on.

### Text Link

Links inside `data-ui="prose"` are underlined for you. Anywhere else, give an inline link the
`link` identity (`<a href data-ui="link">`): an underline in the text's own color, at the
`--decoration-thickness` and `--decoration-offset` tokens, that fades on hover. A standalone link
that acts like a control is `data-ui="button" data-button-variant="link"`.

---

## 4. Component Stylings

**Two conventions:**

- **Variants are presets:** `data-ui="button" data-button-variant="primary"` — never a class. Copy anatomy from the fragment (`https://zazz.sh/api/primitives/{name}/index.md`).
- **Theming via hooks:** primitives read `--ui-<name>-<utility>` hooks named after the utilities they back (`--ui-button-bg`, `--ui-button-radius`, `--ui-button-px`), defaulting to theme roles or to another family (button metrics default to `--ui-field-*`). Set a hook on a subtree to retheme and keep hover/active states; a utility on the element flattens them.

### Buttons

Subtly rounded (`--radius-md`, ~10px). Height from `--ui-button-min-h` (= `--ui-field-h`). Variants (`data-button-variant`): **default** (no attribute — bordered, `--color-background`), **primary** (solid `--color-primary`), **secondary** / **tertiary** (solid brand roles), **neutral** (a raised solid surface), **muted** (`--color-muted` fill), **faded** (translucent, for a button over an image), **ghost** (transparent, hover reveals `--color-muted`), **outline** (transparent, bordered), **link** (inline text, muted on hover, no underline), and the status variants **info**, **success**, **warning**, **destructive** (the role as the surface, its `-foreground` as text). Sizes (`data-button-size`): `icon` only (no small size; an input group sizes the buttons inside it).

### Badges

Gently rounded chips (`--radius-sm`, ~6px). Height `--ui-badge-h`. Variants (`data-badge-variant`): default, `primary`, `secondary`, `tertiary`, `neutral`, `muted`, `faded`, `ghost`, `outline`, `link`, and the status variants `info`, `success`, `warning`, `destructive` (as on buttons). Size (`data-badge-size`): `icon`. `--font-size-xs`, `--font-weight-strong`.

### Dialog

Native `<dialog data-ui="dialog">` via Invoker Commands API. `--color-card` surface, `--shadow-md`, `--radius-lg`. Backdrop: `--color-shade-900`. Sizes (`data-dialog-size`) follow the layout bands: `sm` (default), `md`, `lg`, `xl`, `2xl`, `full` (viewport inside the gutters), `bleed` (edge to edge, no radius or shadow).

### Drawer

A bottom sheet on the same `<dialog>`, rising from the bottom edge with only its top corners rounded and a short grab handle. It follows the finger 1:1 and settles with the dialog's easing. Snap points (`data-drawer-snap`) give it a peek height and a full height. A drawer stacked over another scales the one behind back, and wrapping the page in `<ui-drawer-indent>` gives the iOS sheet look where the page recedes. Use it for mobile filters, pickers, and short forms. On desktop, keep a dialog (`data-ui="dialog drawer"` does both).

### Sheet

A dialog against one side of the screen (`data-ui="dialog sheet"`, `data-sheet-side`, right by default), for filters, settings, or a cart beside the page. `--shadow-lg`, with square corners (`--ui-sheet-radius`). It keeps its side on a phone and leaves a strip of the page in view unless `data-sheet-size="full"`. It isn't dragged; that's the drawer.

### Menu & Navigation Menu

Popover API + CSS anchor positioning. Native light-dismiss. Menu items are `data-ui="button" data-button-variant="ghost"`. Navigation menu supports mega-panels with a `data-navigation-menu-slot="viewport"` grid and rich `data-navigation-menu-slot="link"` rows (title + description); featured panels are built from utilities (`--bg: var(--color-muted); --radius: 1.5; --p: 4`) plus a `data-font="eyebrow"` label.

### Tabs

CSS-first grouped radio inputs wrapped in `<ui-tabs>`, on a track with a sliding muted pill indicator. The track hooks follow `<ui-segmented-control>`, the same look for a value with no panels, so `--ui-segmented-control-*` restyles both. Panel order must match radio order. The element adds orientation-aware arrow keys, Home/End, and wrap-around; radios still work without JS.

### Cards

`<ui-card>` or `data-ui="card"`, hooks `--ui-card-*`. The default card is bare (no padding, radius, surface, or shadow; it keeps a transparent 1px border) for edge-to-edge media; pad its parts with utilities. `data-card-variant` adds `--space-md` padding and `--radius-lg` plus one treatment: `outline` (a `--color-border` border, no fill), `muted` (`--color-muted` background), or `floating` (`--color-card` background, border, and `--shadow-sm`). Mark the parts with `data-card-slot="header"`, `"body"`, and `"footer"`. A header that is an `img`, `picture`, or `video`, a `<figure>` without a `figcaption`, or an element holding only one of those bleeds over the padding to the card's edges, so a padded card can still lead with full-width media. The bleed tracks `--p` / `--ui-card-p`, not `--pt` or `--px`. Card figures take `--aspect: 3 / 2`.

`data-card-orientation="horizontal"` puts the header in a start column, with the body above the footer beside it: use it for list rows, search results, and profile or media cards in a wide column. It needs a `header` slot, applies once the card's nearest container is at least 40rem (`sm`) wide, and stacks below that, so the same markup works on a phone. `"vertical"` names the default. Size the column with `--ui-card-header-w` (default `40%`; `auto` fits an avatar or icon). A media header fills the column's height and crops to it, so any image ratio works. Copy the fragment at `https://zazz.sh/api/primitives/card/index.md`.

### Forms

Shared `--ui-field-*` hooks unify `input`, `textarea`, `select`, `input-group`, and `password-group` — and feed the defaults for button/toggle/tabs metrics, checkbox/radio surface+border, and badge border/ring, so grouped controls read as one family. Tracks share `--ui-field-track-*` (height, background, border, radius, corner shape, `-fill-bg`): the slider, progress, and meter read it, and `--track-h-coefficient` scales every track's height. Validation via `:user-invalid` (surfaces after blur/submit, never while typing). `data-ui="field"` wrapper (`data-field-slot`: label, value, description, hint, error). Password visibility uses `<ui-password>` around `data-ui="password-group"`; checkbox, switch, and radio are restyled native inputs.

---

## 5. Layout Principles

### Layout bands

| Markup                                                       | Result                                               | Purpose                    |
| ------------------------------------------------------------ | ---------------------------------------------------- | -------------------------- |
| `data-ui="layout"` / `<ui-layout>`                           | Band grid; children land in the `xl` band by default | Full-width content wrapper |
| `data-ui="prose"` + `--max-w: var(--article-lg); --mx: auto` | Centered reading width (70ch)                        | Reading-width content      |

Bands `sm … 2xl` cap and center at that `--layout-*` width, `full` = minus `--gutters`, `bleed` =
edge to edge. Change the default with `data-layout-size`; place one child with
`--band: layout-<band>` (responsive: `--band--md: layout-sm`). See `references/tokens.md` §7.

### Spacing

| Token        | Utility value | Computed | Use For                                |
| ------------ | ------------- | -------- | -------------------------------------- |
| `--space-xs` | `2`           | 8px      | Tight grouping, button rows            |
| `--space-sm` | `4`           | 16px     | Default component gap, gutters         |
| `--space-md` | `6`           | 24px     | Card padding, section internal spacing |
| `--space-lg` | `11`          | 44px     | Large component separation             |
| `--space-xl` | `24`          | 96px     | Section-level vertical rhythm          |

Write the utility value in `style` on `--gap`, `--p`, `--px`, `--py`, `--m`, `--mx`, `--my` (`style="--py: 24"`).

_Values shown throughout (spacing, radius, type sizes) are **desktop maximums**. Spacing and radius derive from `--spacing` (0.225rem to 0.25rem, from `--spacing-min`/`-max`) and type from the fluid type scale, so all three scale down fluidly on narrower viewports._

### Radius

| Token           | Computed    | Use For                   |
| --------------- | ----------- | ------------------------- |
| `--radius-none` | 0           | Sharp edges               |
| `--radius-2xs`  | ~2px        | Hairline softening        |
| `--radius-xs`   | ~4px        | Subtle softening          |
| `--radius-sm`   | ~6px        | Badges                    |
| `--radius-md`   | ~10px       | Buttons, inputs, popovers |
| `--radius-lg`   | ~18px       | Dialogs                   |
| `--radius-xl`   | ~28px       | Statement surfaces        |
| `--radius-2xl`  | ~40px       | Oversized surfaces        |
| `--radius-full` | Pill-shaped | Circular/capsular         |

Utility: `--radius` takes a step on the spacing scale (`--radius: 4.5` is `lg`) or `full`; `--radius-t` / `-b` / `-l` / `-r` round two corners.

### Shadows & Elevation

Whisper-soft, multi-layered diffused shadows. Surfaces are flat by default, and shadow is applied on purpose: a `floating` card takes a resting `--shadow-sm`.

| Token         | Character                          |
| ------------- | ---------------------------------- |
| `none`        | Flat                               |
| `--shadow-xs` | Barely perceptible resting shadow  |
| `--shadow-sm` | Gentle lift                        |
| `--shadow-md` | Clear elevation (modals, popovers) |
| `--shadow-lg` | Strong floating presence           |
| `--shadow-xl` | Maximum drama (overlay-level)      |

`--shadow-2xs` and `--shadow-2xl` sit at either end. Each token is four layers drawn for an overhead light: every layer pulls in by a negative spread, so a shadow never shows above an element or past its sides. `--elevation: n` draws the same shadow from a number (`--elevation: 4` matches `--shadow-md`) and takes states and breakpoints (`--elevation: 1.5; --elevation--hover: 4`). `--shadow` is the explicit form, a token or any box-shadow, and it wins over `--elevation`. `--shadow-tint` and `--shadow-angle` change the shadow's color and direction for a subtree; `--color-shadow` and `--default-shadow-angle` set them for the page. To make every shadow darker, softer, or longer for a theme, set `--default-shadow-intensity`, `--default-shadow-blur`, or `--default-shadow-distance` on `:root` (multipliers, all `1`); `--shadow-intensity`, `--shadow-blur`, and `--shadow-distance` do it for one element and its subtree.

### Focus Ring

Box-shadow-based, Tailwind/shadcn-compatible: set `--color-ring` on `:root` (base color, defaults to `--color-primary`, mixed at `--ring-opacity` into `--ring-shadow-color`), `--ring-width` (2px), `--ring-offset-width` (1px), offset color `--ring-offset-shadow-color`, composed via `--ring-offset-shadow` + `--ring-shadow` (`--shadow-ring`). Components keep a same-geometry transparent outline (`--outline-*`) so forced-colors/high-contrast modes still show focus.

### Animation

Spring easing (`--spring-easing`, no bounce) with 0.25s duration. Fallback: `cubic-bezier(0.32, 0.66, 0.1, 1)`.

### Section Layout Patterns

- **Left-Label Layout**: Thin left column (eyebrow label, `--color-muted-foreground`) + right content column, separated by `--color-border`. Collapses to stacked on mobile.
- **Horizontal Rule Dividers**: `<hr data-ui="separator">` or `--border-b: 1` (1px in `--color-border`) as lightweight section separators.
- **Tabbed Content Areas**: Tab bar revealing different content panes. Good for 3-7 product families.

### Breakpoints

Breakpoint tiers and layout widths share one rem scale: `sm` 40rem · `md` 48rem · `lg` 64rem · `xl` 80rem · `2xl` 96rem (`--layout-sm` … `--layout-2xl`). Tiers are measured against the nearest container, and rem means siblings in different fonts flip together.

---

## 6. Design Patterns

See [`PATTERNS.md`](PATTERNS.md) for page-level structure and house style. It currently covers:

- **Sentence case everywhere** — the default for all UI text unless the user asks otherwise
- **Page structure** — header (logo + desktop/mobile nav), `<main>` sections, footer
- **Heading group with CTAs** — eyebrow + heading + subheading + action buttons

Most other patterns fall out of the primitives and components directly (listed in
`references/components.md`). A broader section library (hero variants, product grids, trust signals)
and whole **page-type outlines** (eCommerce landing, PLP, PDP, cart, checkout, account, B2B
quote) keyed to the archetypes are a planned future addition.
