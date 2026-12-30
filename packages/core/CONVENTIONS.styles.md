# Zazz CSS Conventions

How the stylesheets in `@zazz-ui/core` (`src/`) are documented and structured: base partials in `src/base/`, one co-located `src/primitives/<name>/<name>.css` per component.

This is the source of truth for two things:

1. **CSSDoc**: a small, JSDoc-shaped comment vocabulary for file headers.
2. **File anatomy**: the cascade-layer structure every file follows, with special
   attention to the per-component **variables layer** that exposes theming "hooks".

---

## 1. Why CSSDoc (and not KSS)

[KSS](https://github.com/kss-node/kss) is the best-known CSS documentation format, but
it predates the platform we build on: `@layer`, `@property`, `light-dark()`, anchor
positioning, container `style()` queries, `@starting-style`, and `:has()`. Rather than
bend a 2010-era format around modern CSS, we use a minimal **JSDoc-shaped** convention.

CSSDoc is intentionally lightweight:

- It documents **files**, not every rule. The cascade layers and token names carry most
  of the structure; comments fill in intent, dependencies, and browser caveats.
- It is **machine-greppable**. `grep -r '@requires' src/ --include='*.css'` builds a dependency
  graph; `grep '@uses' …` inventories which modern CSS features the system relies on.
- It **keeps existing prose**. The tags relabel what the headers already said.

---

## 2. File anatomy

Cascade order is declared once, in [`_layers.css`](./src/base/_layers.css), and must load first:

```css
@layer variables, reset, defaults, vendors, legacy, ui, overrides;

@layer legacy {
  @layer imports, components, utilities, migrations;
}

@layer ui {
  @layer components, plugins, utilities, sr;
}
```

Load order lives in [`index.css`](./src/index.css): it `@import`s `_layers.css` first,
then the base partials, every `primitives/<name>/<name>.css`, the generated utility files
(`_properties*.css`, `_utilities-*.css`, and `_defaults.css`), and `_utilities-sr.css` last.
Everything slots into one of these layers.
Layering (not selector specificity or BEM) is how we control the cascade, so a
plain `[data-ui~="button"]` rule in `components` is overridden by a style utility set in
`style=""` (the `utilities` layer) without `!important`.

The seven top-level layers, lowest priority to highest:

- **`variables`**: design tokens, the `:root` custom properties everything reads. Lowest priority.
- **`reset`**: native-element baselines and re-skinned controls.
- **`defaults`**: generated, never hand-written. The tier-only utility rules (`--px--md: 8` with
  no `--px`), which end in the value a plain element shows with no utility. Above `reset` so they beat its universal
  zeroing; below everything else so a primitive, vendor, or legacy rule that sets the property
  keeps its value at rest (ADR-0017). A primitive that wants a tier alone to reach it reads the
  utility's `--_<utility>-resolved` in its own declaration.
- **`vendors`**: third-party CSS that does not build on Zazz, via `layer(vendors)`. Above `reset`
  (the reset must not clobber a library's widget styling), below `legacy` (your app CSS keeps
  overriding vendor defaults).
- **`legacy`**: your existing (pre-Zazz) CSS, grouped as four sublayers — `imports` (whole files,
  via `layer(legacy.imports)`), `components`, `utilities`, and `migrations` (temporary shims that
  beat all other legacy CSS). Sits below Zazz, so the framework wins where they overlap, and
  finishing a migration means deleting this one layer. **Never import into bare `layer(legacy)`**:
  un-sublayered rules form an implicit final sublayer that would beat the migration shims.
- **`ui`**: everything Zazz ships, as three sublayers: `components`, then `plugins`
  (Zazz-dependent extensions — above components so an added variant can restyle the primitive it
  extends, via `layer(ui.plugins)`), then `utilities`, which beat everything in `ui`.
- **`overrides`**: the app's deliberate overrides — beats every Zazz layer while staying
  structured. Only unlayered CSS outranks it.

For loading, link the single `index.css` bundle: it `@import`s every layer in cascade order,
so there is nothing to keep in sync. For transfer size, enable **brotli or gzip** on the server.
CSS this regular compresses to about 10-15% of its raw size, which beats hand-splitting into parallel
`<link>` tags and adds no maintenance overhead.

```html
<link rel="stylesheet" href="../src/index.css" />
```

(Package consumers import the same bundle as `@zazz-ui/core/index.css`.)

Do not pair it with a `<link rel="preload" as="style">` for the same file: a same-document
stylesheet link is already the highest-priority, render-blocking fetch, so the preload is
redundant (`preload` is for late-discovered resources like web fonts or JS-injected CSS).

`buildHead()` in [`src/head.ts`](./src/head.ts) generates this block, with SRI hashes, for a real page.

A component file is written top-to-bottom in this order:

| #   | Section                  | Layer                  | Required?                     |
| --- | ------------------------ | ---------------------- | ----------------------------- |
| 1   | CSSDoc header            | None                   | always                        |
| 2   | Deprecated css rules     | `@layer legacy`        | when migrating to Zazz        |
| 2   | Component token hooks    | `@layer variables`     | when the component has tokens |
| 3   | Native-element baselines | `@layer reset`         | only if it redraws native UI  |
| 4   | Component rules          | `@layer ui.components` | the component itself          |
| 5   | Generated utilities      | `@layer ui.utilities`  | never in a component file     |

```css
/**
 * button.css: Button ([data-ui~="button"])
 *
 * @layer      variables, components
 * @requires   layers.css, _variables.css, _reset.css
 * @uses       color-mix(), oklch(from ...) (variant hover/active tints)
 * @uses       text-box: vertical trim (patchy browser support)
 * @tokens     --ui-button-* (@layer variables)
 */
@layer variables {
  :root {
    /* the component's override hooks: see §5 */
  }
}

@layer ui.components {
  :where([data-ui~="button"]) {
    /* rules that consume the hooks above through the utility chain (§5) */
  }
}
```

The four layers, by responsibility:

- **`variables`**: token declarations only (`:root { --x: ... }`). Global tokens live in
  [`_variables.css`](./src/base/_variables.css); each component adds its own namespace here.
  Exceptions in `_variables.css`: `color-scheme`, `interpolate-size`, and the one-frame
  `ui-first-style` animation that holds `--default-transition-duration` at `0s` so primitives
  don't transition in from UA styles when the stylesheet arrives after a style pass.
- **`reset`**: native-element baselines and control internals that must _lose_ to
  component rules (e.g. `::details-content` in [`accordion.css`](./src/primitives/accordion/accordion.css),
  the `::picker` chrome in [`select.css`](./src/primitives/select/select.css), the redrawn switch in
  [`switch.css`](./src/primitives/switch/switch.css)). [`_reset.css`](./src/base/_reset.css) owns the global baseline.
- **`components`**: the actual component (`[data-ui~="button"]`, `[data-ui~="dialog"]`, `[data-ui~="field"]`).
- **`legacy.migrations`**: temporary shims that map old class names to Zazz tokens while you rewrite markup. Delete each rule once the corresponding markup is updated. Lives in an optional `migrations.css` you add and import at the commented slot in [`index.css`](./src/index.css) via `layer(legacy.migrations)`.
- **`utilities`**: the utilities layer, generated from [`utilities.ts`](./src/base/utilities.ts) into
  `_utilities-*.css` (`vp run core#generate`): attribute-gated rules that read `--p`, `--w--md`,
  `--bg--hover`, … from `style=""`, written with `:where()` for zero specificity.
- **`sr`**: `--sr` alone (`_utilities-sr.css`), after `utilities`, so `only` wins over them and a
  tier's `none` (`all: revert-layer`) rolls back to exactly what they set.

---

## 3. The CSSDoc header standard

Every `.css` file opens with a JSDoc block comment (`/** … */`). A free-text summary
line comes first, then block tags. Within a block, tag **values align to a common
column** (tag name padded to 11 chars + a space) so headers scan like a table.

### Tag reference

| Tag                   | Required        | Meaning                                                                                              |
| --------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| _(summary)_           | yes             | First line: `<name>.css: Component (.selector)`. Kept verbatim.                                      |
| `@layer`              | yes             | Cascade layers this file contributes to, in order: `variables, components`.                          |
| `@requires`           | yes             | Load-order dependencies: files that must load before this one. `none` for `layers.css`.              |
| `@uses`               | optional        | One modern CSS API/feature per line, with an inline note. Flag support caveats here.                 |
| `@tokens`             | when owned      | The token namespace this file exposes = its override hooks, e.g. `--ui-button-* (@layer variables)`. |
| `@consumedby`         | when applicable | Reverse dependency: files that build on this one.                                                    |
| `@see`                | optional        | External URL or cross-file reference. (Replaces the old block `@link`.)                              |
| `@example`            | optional        | Usage markup. Used where authoring is non-obvious (`reveal.css`).                                    |
| `@version` / `@since` | optional        | Optional, for versioned subsystems (`reveal.css`).                                                   |

### Rules

- **Open with `/**`** (two stars), close with `\*/`. One space-star-space per line.
- **Summary line is verbatim**: do not reword existing component descriptions.
- **`@requires`** is one comma-separated line; wrap long lists and indent the
  continuation to the value column. Always include `layers.css` (every file needs the
  layer order) plus any token/component files it reads.
- **`@uses`** gets one tag per feature. Put the browser-support caveat in the note
  (`Chromium 135+`, `patchy browser support`, `@supports gated`). This tells the
  reader what might need a fallback.
- **`@tokens`** names the namespace, not every token (the tokens self-document via
  naming: see §5). Note tier ownership for shared families:
  `--ui-field-* (Tier 3 owner; @layer variables)`.
- **`@consumedby`** mirrors `@requires` from the other direction. If you add a file that
  `@requires _foo.css`, add it to `_foo.css`'s `@consumedby`.

### Worked example

The header from [`fields.css`](./src/primitives/fields/fields.css), showing every tag in use:

```css
/**
 * fields.css: Shared form field family (Tier 3 owner for --ui-field-*)
 *
 * @layer      variables, components
 * @requires   layers.css, _variables.css
 * @uses       :user-invalid: validation after commit (not while typing)
 * @uses       :has(:user-invalid): label/hint/error crossfade
 * @uses       @starting-style + visibility allow-discrete: hint <-> error swap
 * @uses       color-mix(): destructive field tint on invalid
 * @tokens     --ui-field-*, --ui-field-group-* (Tier 3 owner; @layer variables)
 * @consumedby input.css, textarea.css, select.css, input-group.css,
 *             password-group.css, radio.css ([data-ui~="radio-group"])
 */
```

---

## 4. Comment styles inside a file

Three comment styles, each with a job:

**Section banners** separate major regions inside a layer. Keep the existing
75-column rule style:

```css
/* ===========================================================================
  BUTTON VARIANTS
  =========================================================================== */
```

**Token group labels** are short lowercase tags inside a `@layer variables` block.
They group related hooks; they do **not** document individual tokens (the names do):

```css
:root {
  /* surface */
  --ui-button-bg: var(--color-card);
  --ui-button-bg--hover: var(--color-muted);
  /* metrics */
  --ui-button-min-h: calc(var(--spacing) * 8);
}
```

**Inline rule comments** explain intent (the _why_, not the _what_) above a
declaration or rule. Reserve them for non-obvious choices (a fallback, a calc, a hack):

```css
/* thumb centered on the track via a calc'd negative margin so retuning
     either size keeps it aligned. */
```

---

## 5. The variables layer = theming "hooks"

This is the heart of the system. Components never hard-code values; they read **tokens**,
and tokens are layered so an application can re-skin the system at three different scopes
without editing a single rule.

### Tiered tokens

Global tokens live in [`_variables.css`](./src/base/_variables.css) under `@layer variables`,
organized in tiers (literal scales → semantic roles → component primitives):

| Tier                 | Example                                                                                                                                                                  | Where               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| Brand/literal scales | `--color-primary-600`, `--color-neutral-100`, `--color-shade-50`                                                                                                         | `_variables.css`    |
| Semantic roles       | `--color-background`, `--color-foreground`, `--color-primary`, `--color-border`                                                                                          | `_variables.css`    |
| Metrics & systems    | `--spacing`, `--space-*`, `--radius-*`, `--font-family-*`, `--font-size-*`, `--font-weight-*` (`--shadow-*` in the generated `_shadows.css`, `--icon-*` in `_icons.css`) | `_variables.css`    |
| **Component tokens** | `--ui-button-bg`, `--ui-field-border-color`, `--ui-dialog-radius`                                                                                                        | each component file |

Selected tokens are also **registered as typed `@property`**, inline in
[`_variables.css`](./src/base/_variables.css), so they can be read by container `style()`
queries with typed comparison/range syntax. Theme roles are deliberately **unregistered**:
an unregistered token keeps its `light-dark()` expression live in the token stream, so it
re-resolves against each element's own inherited `color-scheme`. Never register a design
token as `<color>` — that snapshots one resolved arm at the declaring element and kills
re-resolution for every descendant.

### Local component tokens

Every component re-declares a namespace in its own `@layer variables` block, and each
token **defaults to a global token**:

```css
@layer variables {
  :root {
    --ui-button-bg: var(--color-card);
    --ui-button-bg--hover: var(--color-muted);
    --ui-button-min-h: calc(var(--spacing) * 8); /* a length, never a scale number */
    --ui-button-radius: var(--radius-md);
  }
}
```

Naming convention. Every custom property name is one of three kinds, and the namespace says
which to expect:

| Kind                  | Spelling                                                              | Used by                                                                                                                        |
| --------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Utility name**      | Tailwind's short form: `bg`, `text`, `px`, `items`, `radius`          | style utilities; every hook that backs a utility; global scales named after one (`--leading-md`, `--radius-md`, `--shadow-md`) |
| **CSS property name** | full and logical: `background-clip`, `border-width`, `flex-direction` | hooks with no utility behind them                                                                                              |
| **Role name**         | a plain word: `background`, `foreground`, `muted`, `card`             | `--color-<role>` and its `-foreground` pair                                                                                    |

So `--bg` and `--ui-button-bg` are short because `bg` is a utility name, `--ui-button-background-clip`
is long because no `--bg-clip` utility exists, and `--color-background` is spelled out because
`background` there is the role a color plays, not the CSS property. "Is there a utility for
this?" decides between the first two kinds; a role word never appears outside `--color-*`.

- `--ui-{component}-{utility}`: **a hook is named after the utility it backs**:
  `--ui-button-bg`, `--ui-button-text`, `--ui-button-font-size`, `--ui-button-leading`,
  `--ui-button-px`, `--ui-button-min-h`, `--ui-button-radius`, `--ui-field-horizontal-items`,
  `--ui-layout-template-cols`. A hook that backs no utility takes the full property name
  (`--ui-button-background-clip`) or, for a value no property owns, a descriptive one
  (`--ui-button-icon-size`, `--ui-tooltip-arrow-size`, `--ui-carousel-thumbnail-cols`). The name
  follows the utility; the value is whatever the property accepts, so `--ui-mobile-menu-header-px`
  holds a two-value `padding-inline` where the `--px` utility takes one.
- `--ui-{component}-{part}-{utility}`: **parts come before the property**, and the part may be
  several words (`thumb-bg`, `track-h`, `label-text`, `header-py`, `body-px`,
  `group-label-p`). The utility or property name is always the last segment, which is what
  makes `-background-clip` read as the `background-clip` property rather than a `background`
  part with a `clip` property.
- **Opposite pairs**: a surface's text color is `-text`, paired with `-bg`
  (`--ui-card-bg` / `--ui-card-text`); a theme role's text color is `-foreground`, paired with
  the role (`--color-card` / `--color-card-foreground`). Never `-fg`, and never `-foreground`
  on a hook: a part's tint is `-color` (`--ui-checkbox-glyph-color`, `--ui-radio-dot-color`).
- `--ui-{component}-{utility}--{state}`: a **double dash** before one of the ten states
  (`disabled`, `checked-active`, `active`, `focus-visible`, `focus-within`, `checked-hover`,
  `hover`, `checked`, `current`, `open`): `--ui-button-bg--hover`,
  `--ui-field-bg--focus-within`, `--ui-checkbox-bg--checked-hover`, `--ui-button-bg--current`.
- `--ui-{component}-{utility}--{breakpoint}`: a hook can take the utilities' breakpoint tiers
  (`--sm`, `--md`, `--lg`, `--xl`, `--2xl`) when a component default has to change with width:
  `--ui-carousel-slides--md`. Declare every tier `initial` on `:root`, so an unset one falls
  through. Write the tiers as `@container (width >= …rem)` rules at the `BREAKPOINT_REM`
  thresholds in [`utilities.ts`](./src/base/utilities.ts), on the element that reads the hook, so
  they query the same container as a utility there. Each rule reads its own tier, then every
  lower one, then the base hook. Add tiers only where a utility on that one element can't do the
  job, because each hook costs five rules.
- Theme colors are read through the `--color-*` aliases (`var(--color-primary)`), never a
  bare Shadcn role: `--ring` and friends are utility names and registered non-inheriting.
- **A hook with no utility behind it uses the full _logical_ property name, never an
  abbreviation**: `-flex-direction` not `-direction`, `-background-clip` not `-bg-clip`,
  `-inset-inline-start` not `-left`. A truncated fragment of a multi-word property is never a
  name. Exceptions: `-line-height` (there is no logical variant), and a bare `-size` for square
  or single-value dimensions (`--ui-checkbox-size`, `--ui-button-icon-size`). Where a utility
  exists, its short name wins: `-items` because `--items` is the utility, `-h` because `--h` is.
- **Border tokens**: a hook named `-border` always holds a **full CSS shorthand** (it is
  not the `--border` style utility, which takes one color, number, or length)
  (`1px solid var(--color-border)`, or `none`) — fine for decorative, non-varying
  borders (`--ui-table-border`). Interactive controls
  decompose into `-border-width` / `-border-style` / `-border-color`
  (+ `-border-color--{state}`), and the rule composes them:
  `border: var(--ui-x-border-width) var(--ui-x-border-style) var(--ui-x-border-color)`.
  Compose **at the usage site**, never into a `:root` token: a custom property is
  substituted where it is _declared_, so a `:root`-composed shorthand would ignore
  the element-scoped part overrides that variants and states rely on. State rules
  set the `border-color` longhand from the `--{state}` color token.
- **Text color**: `-text` is the text color of a component or part surface (it backs
  the `--text` utility, paired with `-bg`); decoration and glyph tints are `-color` on the
  part (`--ui-otp-caret-color`, `--ui-dialog-backdrop-color`, `--ui-tooltip-arrow-color`,
  `--ui-checkbox-glyph-color`).
- **Cross-component defaults are sanctioned**: a component token may default to
  another component's token (`--ui-button-radius: var(--ui-field-radius)`,
  `--ui-toggle-radius: var(--ui-button-radius)`) so families stay visually
  coupled. Use a bare alias — never the two-arg `var(--x, fallback)` form; the
  owner file always defines the token. The one exception is an owner the consumer does not
  require: `tabs.css` follows the `--ui-segmented-control-*` hooks where that file is loaded,
  and repeats its own default as the fallback, so a page that links `tabs.css` and `fields.css`
  alone keeps its look. When adding one, update the owner's
  `@consumedby`, your `@requires`, and the `index.css` order (owner registers
  first). The `--ui-field-*` family (fields.css) is the shared owner for controls
  that sit on a line together: inputs, selects, textareas, buttons (metrics),
  tabs, checkbox/radio (surface + border), badges (border/ring).

### Public hooks vs. private internals

A component file declares two kinds of custom property, and the distinction is
load-bearing: do not blur them:

| Kind                    | Looks like                                                     | Lives in                                                        | Declared on              | Apps override?                                          |
| ----------------------- | -------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| **Public theming hook** | `--ui-accordion-summary-min-h` (`--ui-` + component namespace) | `@layer variables`                                              | `:root`                  | **yes**: the API                                        |
| **Private internal**    | `--_ring-width`, `--_ring-fill` (leading `--_`)                | the rule that uses it (`components`/`reset`)                    | the element              | **no**: plumbing                                        |
| **Variant private**     | `--_button-bg`, `--_card-bg` (`--_{component}-{utility}`)      | registered `@property … inherits: false` at the top of the file | the element, by a preset | **no**: written by `data-{component}-variant` / `-size` |

**Public hooks** are the override API. They default to a global token, are read by the
component (often on a descendant), and apps re-skin by reassigning them. Two rules keep
them overridable:

- **Declare them on `:root`, never on the element.** A custom property declared _directly
  on_ an element (even via a zero-specificity `:where(details)`) beats a value
  _inherited_ from `:root`, because inheritance only fills in when the element has no
  declared value of its own. So `:where(details) { --ui-accordion-summary-min-h: … }`
  would shadow an app's `:root { --ui-accordion-summary-min-h: … }` and silently kill
  the "component default" override surface (redefine the token on `:root` to re-skin every
  instance: see below). Locality is already covered: each component declares its hooks at
  the top of its own file.
- **Prefix them `--ui-{component}-`.** Component hooks carry the `ui-` brand prefix and
  are derivable from the identity (`data-ui="button"` → `--ui-button-*`); semantic roles,
  metrics, and brand scales stay unprefixed as the Tailwind/shadcn-compatible theming
  surface (see `docs/adr/0001-dual-form-primitives.md`). `--_` still means _private_
  (below), and it is a footgun for hooks: hooks are usually read on a descendant, so a
  hook registered `@property … inherits: false` never reaches its consumer, and the
  `--_` family trends toward non-inheriting registration.

**Private internals** are transient plumbing: the ring widths flipped on `:focus-visible`
(`--_ring-width`, `--_ring-offset-width`, `--_ring-fill`), or a value composed and reused within
one rule (`--_details-content-transition`). They carry the `--_` prefix and are declared
_inside the rule that consumes them_, in `@layer ui.components` or `reset`, **never** in
`@layer variables`. They are not hooks; apps do not touch them. Scoping these to the element
(or `:where(el)`) is correct precisely _because_ they are not meant to be overridden from
`:root`. Two names are off limits: `--_<utility>` (the utilities layer's own private for every utility
in `utilities.ts`, e.g. `--_ring`, `--_gap`) and `--_<utility>-resolved`, which primitives only read.
A static test rejects a hand-written `--_<utility>`.

**Variant privates** are the third kind: `--_{component}-{utility}`, registered at the top of the
file as `@property … { syntax: "*"; inherits: false; }`, written by a preset
(`data-button-variant="primary"` sets `--_button-bg`) and read by the chain ahead of the hook.
Because they never inherit, a variant never leaks into a nested same primitive; an inline hook
does. Every private a file reads must be registered in that file (a static
test checks).

Rule of thumb: if an app should be able to override it, it is a `--ui-{component}-*`
`:root` hook in the variables layer; if it is plumbing the component sets for itself, it is
a `--_` var next to the rule that reads it.

### Rules read one chain; presets write privates

Every utility-backed declaration reads **one chain**, highest precedence first: the utility's
resolver (set by the utilities layer from `style=""`, tiers included), the variant private,
then the hook. Presets then only **write privates**: they never restate the
rule:

```css
@layer ui.components {
  :where([data-ui~="button"]) {
    background-color: var(--_bg-resolved, var(--_button-bg, var(--ui-button-bg)));

    /* dual-mode metrics go through the registered typed pair; the number half reads the
       utility only, because hooks and privates never hold a scale number */
    --_px-len: var(--_px-resolved, var(--_button-px, var(--ui-button-px)));
    --_px-num: var(--_px-resolved, 0);
    padding-inline: calc(var(--_px-len) + var(--_px-num) * var(--spacing));
  }

  /* a preset changes the private, not the rule */
  :where([data-ui~="button"][data-button-variant="primary"]) {
    --_button-bg: var(--color-primary);
    --_button-bg--hover: oklch(from var(--color-primary) l c h / 0.9);
  }

  :where([data-ui~="button"][data-button-variant="ghost"]) {
    --_button-bg: transparent;
    --_button-bg--hover: var(--color-muted);
  }
}
```

Two consequences to keep in mind: a base utility (`--bg`) flattens the primitive's own states,
because the resolver wins in every state; and a hook that is read on a _descendant_
(`--ui-button-icon-size` on the icon, `--ui-table-cell-px` on cells) must stay an inheriting
hook, so presets set the hook there rather than a private. Hover rules sit behind
`@media (hover: hover)`, and every ring-bearing primitive publishes its ring to `--_focus-shadow`
so a `--shadow` or `--ring` utility composes with it instead of replacing it.

### Optional state hooks

A state the kit leaves alone still gets a hook, so a theme can use it: declare the hook
`initial` on `:root`. It is then listed (the docs table and the editor show it as unset) but
guaranteed-invalid, so every `var()` that reads it falls through. Only setting the hook
changes a look.

The state rule writes the state's private from the hook, and the resting rule reads that
private **ahead of the variant's**. A theme that sets the hook therefore reaches every variant,
and an unset one falls through to whatever the element looked like before, whether that is
another state, a variant, or the disabled look:

```css
@layer variables {
  :root {
    --ui-button-bg--current: initial;
    --ui-button-bg--focus-visible: initial;
  }
}

@layer ui.components {
  :where([data-ui~="button"]) {
    background-color: var(
      --_bg-resolved,
      var(
        --_button-bg--focus-visible,
        var(--_button-bg--current, var(--_button-bg, var(--ui-button-bg)))
      )
    );
  }

  :where([data-ui~="button"])[aria-current]:not([aria-current="false"]) {
    --_button-bg--current: var(--ui-button-bg--current);
  }

  :where([data-ui~="button"]):focus-visible:not(:disabled, [aria-disabled="true"]) {
    --_button-bg--focus-visible: var(--ui-button-bg--focus-visible);
  }
}
```

- **Never declare the property in the state rule.** `:focus-visible { background-color: … }` would
  have to repeat every look the element can already have, and it would flatten the one it misses.
- **Order**, highest first: `active`, `hover`, `focus-visible`, `current`, then the variant.
  Hover and active stay ordinary rules, so they beat both.
- **Register the private** like a variant private, so a state never leaks into a nested primitive.
- **Never alias an optional hook to its resting one on `:root`** (`--ui-x-bg--checked-hover:
  var(--ui-x-bg--checked)`): the alias resolves on `:root`, so it would ignore a
  `--ui-x-bg--checked` set on a subtree. Use `initial` and let the rule fall through. An alias to
  another primitive's optional hook (`--ui-toggle-bg--focus-visible` to the button's) is unset
  too until that hook is set.
- When nothing is set below the component layer and there is no resting chain to join
  (`link` has no color of its own), end the chain in `revert-layer`.

### The three override surfaces (the hooks)

Because rules resolve tokens lazily, an app can intervene at any of three scopes:

1. **Global**: redefine a semantic token in `_variables.css` (or on `:root` in app CSS):

   ```css
   :root {
     --radius-md: 0;
   } /* squares every component's medium radius */
   ```

2. **Component default**: redefine a component token on `:root`/a scope to re-skin
   every instance of that component:

   ```css
   :root {
     --ui-button-radius: var(--radius-full);
   } /* all buttons go pill-shaped */
   ```

3. **Instance**: set the token inline or via a variant/size attribute for a one-off:

   ```html
   <button data-ui="button" style="--ui-button-bg: var(--color-secondary)">One-off</button>
   ```

   For one property on one element, a **utility** is usually the right tool instead
   (`style="--bg: var(--color-secondary)"`); it wins over every hook and variant, and it
   flattens that property across the primitive's states.

Authoring an override never requires touching the package `src/`. That is the point of
the variables layer.

### Instance one-offs: the escape-hatch ladder

For a value that applies to one instance only, reach for (in order):

1. **A utility**, set in `style=""` (`style="--w: 100%; --max-w: 96"`), with
   breakpoint and state tiers (`--w--md: fit-content`, `--bg--hover: …`). Utilities are the
   only thing a kit fragment puts in `style`; a static test enforces it.
2. **A public `--ui-*` hook set inline**, when the value lands where a utility cannot reach
   (a pseudo-element, a vendor shadow part, a descendant slot) or when the primitive's
   states must survive (`style="--ui-button-bg: var(--color-secondary)"`).
3. **A CSS file**, the moment the one-off repeats.

Raw inline properties (`style="max-inline-size: 16ch"`) are for consumer pages, never for
kit fragments. A new `--ui-*` hook is added only when all four hold:
**(a)** a utility on the root cannot set the declaration (pseudo/vendor shadow part,
descendant slot, or state-conditional); **(b)** it is a design value, not structural
plumbing; **(c)** no existing token already reaches it via fan-out; **(d)** a concrete
use case exists in an example fragment or docs page.

@see `docs/adr/0012-props-replace-utility-classes.md` (utilities) and
`docs/adr/0008-instance-override-escape-hatch.md` (the 0.4 ladder it supersedes).

### Dark mode is a hook too

- `color-scheme: light dark` on `:root` enables system dark mode; semantic tokens use
  `light-dark(<light>, <dark>)` so they resolve per `color-scheme`.
- `data-theme="dark"` / `"light"` (`[data-theme="dark"]`) is a pure `color-scheme` pin on any element — no
  token re-declaration (ADR-0013 amendment 4: its own attribute, no `.dark` class). Because theme tokens are unregistered, their `light-dark()`
  expressions re-resolve under the pinned scheme, and scopes nest (a light island
  inside a dark section re-lightens its subtree). Each scope re-asserts
  `color: var(--color-foreground)`: built-in inherited `<color>` properties resolve at the
  ancestor and cross a scheme boundary as a single resolved arm.

---

## 6. Naming & selector conventions

- **Identity is `data-ui`**, a space-separated token list matched with `~=`: every root
  selector is `:where([data-ui~="button"])`, or `:where(ui-tooltip, [data-ui~="tooltip"])`
  for the primitives that also have a tag form (`manifest.ts` `tags`). Zazz never reads or
  writes `class`; a static test rejects class selectors in a migrated stylesheet. One element
  may carry two identities (`data-ui="dialog alert-dialog"`). Native controls that need no
  identity (`input[type="checkbox"]`, `input[role="switch"]`, `<kbd>`) are styled bare in
  `@layer reset` (ADR-0013).
- **Parts are scoped slots**: `data-{primitive}-slot="{part}"` (`data-dialog-slot="header"`,
  `data-input-group-slot="addon"`), a token list matched with `~=`, and every slot selector
  is compounded with its owner's identity
  (`:where([data-ui~="dialog"]) [data-dialog-slot~="header"]`). An element that serves two
  primitives carries both attributes (`data-lightbox-slot="target" data-carousel-slot="slide"`).
- **Presets and everything else a primitive owns** are `data-{primitive}-{key}`:
  `data-button-variant="primary"`, `data-button-size="icon"`, `data-tabs-orientation="vertical"`,
  `data-popover-side="top"`; JS config is the same shape (`data-carousel-loop="true"`,
  `data-multiselect-placeholder="…"`). Unscoped `data-variant` / `data-size` / `data-slot` /
  `data-orientation` are 0.4 forms and fail the guard.
- **State written by kit JS is `data-{primitive}-state`**, a token list
  (`data-carousel-state="active"`, `data-otp-state="filled active"`,
  `data-toaster-state="front visible"`); CSS keys on `[data-x-state~="token"]`. Native state
  stays native (`:checked`, `:open`, `:popover-open`, `[aria-expanded]`).
- **Put the choice in the value, not the name**: a data attribute is
  `data-<identity-or-setting>="<value>"`. Never put the value in the name:
  `data-draggable="false"`, not `data-ui-no-drag`; `data-carousel-snap="free"`, not
  `data-carousel-drag-free`. A flag that is on by presence alone breaks this too, since
  `="false"` would still turn it on: `data-otp-submit-behavior="auto"`, not
  `data-otp-auto-submit`.
- **Globals name their own setting**: an attribute no primitive owns is named for what it sets,
  under the same rule: `data-theme="dark"` / `"light"`, `data-draggable="false"`,
  `data-style-guard="off"`, and navigation's `data-navigation="swap"`,
  `data-navigation-persist="<id>"`, and `data-navigation-persist-mode="scroll"`. No authored
  attribute starts with `data-ui-`.
- **A primitive with no `data-ui` identity is named for its setting too**: `data-font="h3"`
  (the `font` primitive's typography roles) and `data-reveal="fade"`. The attribute is
  `data-<primitive>`, so the generators treat it as owned. `font.css` leaves its selectors
  out of `:where()` on purpose (its header says why).
- **`data-ui` holds identities only**: primitives, specializations, and `group`. A typography
  role carries its value in the attribute, `data-font="<role>"`, never in a `text-*` token. A fixed rule set with no identity is a utility with a keyword (`--sr: only`), never a token.
- **Zero-specificity where overridable**: roots and presets sit inside `:where()` so a utility
  (the `utilities` layer) or a consumer rule wins without `!important`. Order matters
  between equal-specificity rules: a disabled block that must beat a variant comes after it.
- **Logical properties**: prefer `inline-size`/`block-size`, `padding-inline`/`margin-block`,
  `inset-inline-start` so components flip in RTL. **Hook names follow the utility names**
  (`--ui-field-h`, `--ui-field-px`, never `-height`; see §5). Physical sides stay only
  where the direction belongs to the screen or to a physical transform (a rotated arrow's
  border sides, a mirrored pair pinned to both top corners); leave a comment saying why.
  `anchor()` takes `start`/`end`, and centering uses `inset-inline: 0` with
  `margin-inline: auto`, so neither needs `left`.
- **Focus**: rings render as box-shadows from the ring tokens (`--ring` is the theme input,
  read through `--color-ring`, `--ring-shadow-color`, `--ring-offset-shadow-color`), composed
  on the element as `--_focus-shadow` and placed first in the `box-shadow` list:
  `box-shadow: var(--_focus-shadow, 0 0 #0000), var(--_shadow-resolved, var(--ui-x-shadow))`.
  The utilities layer's own `box-shadow` emission includes `--_focus-shadow` first too, so a
  `--shadow` utility never removes a ring. Every shadow-ringed element keeps a same-geometry
  transparent outline (`--outline-width/style/offset`) for forced-colors modes. Its width is
  `0` at rest and set on focus, because the mode paints a transparent outline in full. Never
  `outline: none` without a replacement.
- **Forced colors** drop backgrounds and shadows, so a state or a glyph drawn with one alone
  disappears. Give it a `@media (forced-colors: active)` rule with `forced-color-adjust: none`
  and system colors: `Highlight` and `HighlightText` for checked and highlighted, `ButtonText`
  for a masked icon. Cover it in `src/base/forced-colors.browser.test.ts`.
- **Hover behind the media query**: `@media (hover: hover) { … :hover … }`, so a tapped
  control does not stick in its hover color on touch screens.
- **State exclusion**: express intent with `:not()` (`:hover:not(:disabled)`) rather than
  order-dependent overrides.
- **A `[style*=…]` gate is the subject, never an ancestor.** Style recalc cost in Chromium is
  the number of `[style*=` substrings in the sheet times the length of each element's `style`
  attribute (every gated rule is tested on every styled element and each test scans the whole
  attribute; bodies and `@property` registrations cost nothing — SPEC claim 16). A gate in an
  ancestor compound (`[style*="--x:"] [style*="--y:"]`) is worse: any inline style change then
  invalidates every styled descendant. Publish from the container instead (a non-inheriting
  private read by a `style()` container query, or an inherited private the descendants copy),
  as `_utilities-tier-stuck.css` does. Put a pseudo-class before the gate in a compound
  (`:where(:hover[style*="--hover:"])`): the flag test short-circuits the scan.
- **No `:has()` anchored on `:root`, `html`, or `body` with a subject below it.** Any DOM
  insertion can change the anchor's match, so the engine restyles everything the subject can
  be: `body:has(X) *` restyled every element on every insertion (12,307 elements, 103 ms, on a
  12k-element page; 7 without it). A `:has()` whose subject is the anchor itself
  (`:root:has(dialog:modal)`) restyles only the anchor. For a page-wide state, flag the root
  from the script that owns it with a `data-*` attribute and select on that; a static test
  rejects the shape.
- **No `var()` in a universal highlight pseudo-element rule.** `::selection`, `::target-text`,
  `::highlight()`, `::spelling-error`, `::grammar-error` inherit through the highlight chain,
  so style them on `:root` only (`:root::selection { background-color: var(--color-selection) }`).
  A universal `::selection` rule that reads a custom property makes Chromium recompute every
  descendant's highlight style whenever any custom property changes on an ancestor — on a
  Zazz page, every inline utility change (measured at 196 ms per restyle with 1,000 styled
  children; 0.4 ms on `:root`).
- **Utility names track Tailwind**: `--p`, `--w`, `--bg`, `--leading` where Tailwind
  has a short name, the CSS property name otherwise. Token names do **not**
  follow Tailwind; they use the tiered `--font-family-*` / `--font-weight-*` (semantic) over
  `--font-family-body` / `--font-family-heading` / `--font-family-mono` (raw) scheme.

---

## 7. Allowed variations

These deviate from the canonical shape on purpose: document the reason in-file:

- **Split `@layer variables` blocks**: [`dialog.css`](./src/primitives/dialog/dialog.css) declares motion
  tokens up top and sizing tokens in a second block lower down. Label the second block.
- **Component living in `@layer reset`**: [`switch.css`](./src/primitives/switch/switch.css) redraws the
  native `input[role="switch"]`, so it belongs in `reset` (it must lose to component
  overrides). Note it in `@tokens`.
- **`@supports`-gated progressive enhancement**: [`popover.css`](./src/primitives/popover/popover.css),
  [`tabs.css`](./src/primitives/tabs/tabs.css), and [`select.css`](./src/primitives/select/select.css) gate anchor positioning
  / `base-select` behind `@supports` with a documented fallback. Always describe the
  fallback in the `@uses` note.
- **Per-sibling value math**: `sibling-index()` / `sibling-count()` (Chrome 138,
  Firefox 154, Safari 26.2; inside the browser floor, so no `@supports` gate) fit
  calculations that vary by position among siblings: staggered `animation-delay`/
  `transition-delay` (implemented: the [`reveal.css`](./src/primitives/reveal/reveal.css) stagger), equal
  widths (`calc(100% / sibling-count())`), hue spreads. They are
  **value functions only, not selector logic**: they cannot replace enumerated
  `:nth-child()`/`:nth-of-type()` chains that correlate one element's index with
  another's (the [`tabs.css`](./src/primitives/tabs/tabs.css) panel-visibility chain documents
  why that enumeration is irreducible).
- **Attribute-hook components**: [`carousel.css`](./src/primitives/carousel/carousel.css) and
  [`lightbox.css`](./src/primitives/lightbox/lightbox.css) style `[data-*]` hooks whose behaviour comes from
  the co-located `<name>.ts` script (loaded as its emitted `<name>.js`). Declare the JS
  dependency in a `@uses` line.
- **Extended header**: [`reveal.css`](./src/primitives/reveal/reveal.css) keeps `@version`/`@since`/
  `@example` plus a data-attribute table because it is a configurable subsystem, not a
  single component.
- **`--_` coordination var in `@layer variables`**: [`toaster.css`](./src/primitives/toaster/toaster.css)
  declares `--_gap` on `:root` inside its variables block. It is one of two `--_` vars that live
  in a variables layer (`--_motion-off`, below, is the other): an _inheriting_ coordination default (set on a container, read by
  descendants for `gap`), left unregistered so default inheritance applies. The §5 rule
  ("private internals live next to their rule, never in `@layer variables`") governs
  component hooks; the utilities composition/coordination system is system plumbing, not a
  component. Keep the in-file comment explaining the two `--_` kinds.
- **`--_motion-off` in `@layer variables`**: `prefers-reduced-motion: reduce` sets this private on
  `:root` in [`_variables.css`](./src/base/_variables.css), and every `--animation` rule reads it
  first (`animation: var(--_motion-off, …)`), so reduced motion stops any value. Like `--_gap`, it
  has to inherit, so it stays unregistered, and it is set in one place only.
- **`--_touch-min` in `@layer variables`**: the same shape for touch targets. `_variables.css`
  declares it `0px` on `:root` and sets it to `--spacing-touch-min` (44px) under
  `@media (not (hover: hover))`. Visible controls floor their size with it
  (`min-block-size: max(<size>, var(--_touch-min))`) and add half of the growth to each inline
  padding (`max(0px, (var(--_touch-min) - <size>) / 2)`); small indicators keep their box and
  draw an invisible `::after` hit area with `inset: min(0px, calc((100% - var(--_touch-min)) / 2))`.
  The slider thumb can't have an `::after`, so its box grows through a transparent border
  instead, and its border and ring draw as inset shadows. Read it, never set it anywhere else.
  Those small controls also floor at `--spacing-control-min` (1rem) whatever `--spacing` is: a
  plain box takes `min-inline-size` and `min-block-size`; where other parts derive from the size
  (the switch track and thumb, the slider), the hook default takes a `max()` instead.
- **Legacy isolation during migration**: bring an existing codebase along by importing its
  stylesheet into the `legacy.imports` sublayer (`@import "./your-legacy.css" layer(legacy.imports)`
  at the commented slot in [`index.css`](./src/index.css)); because `legacy` sits below `ui`, the
  framework wins where the two overlap. For class-translation shims while you rewrite markup, add a
  `migrations.css` in `layer(legacy.migrations)` — it beats all other legacy CSS; anything that must
  beat Zazz itself goes in `@layer overrides`. For surgical per-region isolation, reach for `@scope`
  donut scoping rather than an attribute opt-out.

---

## 8. Adding a new component

1. Create `src/primitives/<component>/<component>.css` (alongside the component
   example fragments: the primary example is `<component>.html`, secondary
   examples are `<component>-<variant>.html`) and register it in load order
   (after anything it `@requires`); add the `@import` to
   [`index.css`](./src/index.css). An icon in a fragment is a placeholder,
   `<svg data-lucide="check"></svg>`, that `vp run icons` replaces with the drawing
   (see [Icons in fragments](#icons-in-fragments)).
2. **Decide the root form** (ADR-0001): root is a semantic native element
   (`<button>`, `<dialog>`, `<select>`, …) → **class-form only** (`.ui-<component>`);
   root would otherwise be a generic `<div>`/`<span>` → **dual-form**
   (`<ui-<component>>` + `.ui-<component>`).
3. Start with the CSSDoc header skeleton:

   ```css
   /**
    * <component>.css: <Component> (ui-<component> | .ui-<component>)
    *
    * @layer      variables, components
    * @requires   layers.css, _variables.css
    * @uses       <feature>: <note / support caveat>
    * @tokens     --ui-<component>-* (@layer variables)
    */
   ```

4. Declare the token hooks, each defaulting to a global token:

   ```css
   @layer variables {
     :root {
       /* surface */
       --ui-<component>-background: var(--color-card);
       --ui-<component>-background--hover: var(--color-muted);
       /* metrics */
       --ui-<component>-radius: var(--radius-md);
     }
   }
   ```

5. Write the rules in `@layer ui.components`, reading each utility-backed hook through the
   chain `var(--_<utility>-resolved, var(--_<component>-<utility>, var(--ui-<component>-<utility>)))`
   (dual-mode utilities through the `--_<utility>-len` / `--_<utility>-num` pair, §5: the chain goes in `-len`,
   and `-num` reads `var(--_<utility>-resolved, 0)`, never the hook). Spell the root
   `:where([data-ui~="<component>"])`, or `:where(ui-<component>, [data-ui~="<component>"])`
   for a tag-form component, and give the root rule an explicit `display` (an unregistered
   custom tag is `display: inline` by default; skip the declaration only when something
   else governs display, e.g. a `popover` root). Register the file's variant privates
   (`@property --_<component>-<utility> { syntax: "*"; inherits: false; }`) above the layer.
6. Name interior parts `data-<component>-slot="<part>"` and match them with
   `:where([data-ui~="<component>"]) [data-<component>-slot~="<part>"]`, never part classes.
   Roots are never stamped with a slot. One exception: `data-prose-slot="start"` is a scope
   root that carries a slot, because it turns prose back on inside an `end` slot
   (`@scope` in [`prose.css`](./src/primitives/prose/prose.css)).
7. Add presets as `[data-ui~="<component>"][data-<component>-variant="…"]` (or `-size`,
   `-orientation`, …) that **only write privates**; hooks read on a descendant are set as
   hooks instead. JS config and state keep the same prefix (`data-<component>-loop`,
   `data-<component>-state="…"`); never mint bare non-`data` attributes, even on tag-form
   elements.
8. If you read another component's tokens, add this file to that file's `@consumedby`.
9. If you redraw native UI, put those rules in `@layer reset` and say why.

### Icons in fragments

Fragments ship as plain HTML, so their icons are raw SVG, drawn by a script from
[Lucide](https://lucide.dev/icons/). Never paste or edit a drawing by hand.

- **Add:** write `<svg data-lucide="check"></svg>` with whatever else the icon needs (`style`, a
  slot, `role="img"` and an `aria-label`, `fill="currentColor"` for a solid one), then run
  `vp run icons`. It fills every `.html`, `.md`, and `.mdoc` file in the repo, formats them, and
  runs `vp run generate`.
- **Swap:** add `data-lucide="other-name"` to the icon and run it again.
- **Upgrade:** update `lucide-static` and `@lucide/astro` together, then run it. Icons whose drawing
  changed are redrawn; one that Lucide dropped is reported with its file and line.
- `scripts/icons.json` is the record of the icons in use, which the script writes. It is how an
  icon is recognized, since what ships has no name in it.
- `scripts/icons.test.ts` fails on an SVG that isn't a current Lucide icon with this markup. A
  drawing that belongs in a fragment anyway goes in `EXCEPTIONS` in `scripts/icons.ts`.
- `.astro` files import the icon from `@lucide/astro`: `<Check stroke-width={1} nonScalingStroke />`.

### Masked icons

An icon drawn from CSS is a mask over a `background-color`, so it takes the control's color. Its
drawing comes from an `--icon-<role>` token in the generated `_icons.css`; never put a data URI in a
primitive.

- **Swap:** change the Lucide name in `MASK_ICONS` in `scripts/icons.ts`, then run `vp run icons`.
- **Add:** add a role to `MASK_ICONS`, named for its job and not its drawing (`close`, not `x`), and
  run the same command. `solid: true` fills the shape.
- **Use:** give the primitive its own hook, `--ui-<component>-<part>-mask: var(--icon-<role>)`, and
  paint it with `mask: var(--ui-…-mask) center / contain no-repeat`. Add a forced-colors rule.
