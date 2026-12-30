# Zazz Design System

Shared language for the Zazz monorepo: the `@zazz-ui/core` package (`packages/core`), its CLI and editor tooling, and the documentation site (`apps/docs`, Astro + Markdoc, which generates its API reference from the kit's own data).

## Language

### Markup

Three channels carry everything Zazz puts in markup. A tag or `data-ui` token says what an element _is_, a `data-<primitive>-*` attribute picks a preset, a style utility carries a _value_. The `class` attribute belongs to the consumer; Zazz never reads or writes it.

**Primitive**:
One folder under `packages/core/src/primitives/`: a reusable, atomic UI element (styles + optional behavior + example fragments) used to compose layouts and UIs. A primitive is not a layout, template, or full-page pattern.
_Avoid_: component, widget

**Tag form**:
The custom-tag spelling of a primitive (`<ui-tooltip>`). Exists only where the root element would otherwise be a meaningless `<div>`/`<span>`; styleable without registration, registered only when it carries behavior. A semantic native element is never replaced by a tag.
_Avoid_: element version, web component form, `<ui-button>`

**Attribute form**:
The `data-ui` spelling of a primitive (`<div data-ui="tooltip">`, `<button data-ui="button">`). Every primitive has an attribute form; primitives rooted on semantic native elements have only this form. `data-ui` is a space-separated token list: a specialization rides on its base (`data-ui="dialog alert-dialog"`), and `group` stacks on anything. It holds identities only: a value goes in a utility, a color scheme goes in `data-theme`, and a typography role goes in `data-font`.
_Avoid_: class form, `.ui-button`, expanded version, raw form

**Drawer**:
A modal `<dialog>` that rises from the bottom edge and is dragged down to dismiss. `data-ui="drawer"` is one everywhere; `data-ui="dialog drawer"` is a dialog that becomes one on a touch phone ("drawer mode"). Attribute form only: its root is a `<dialog>`.
_Avoid_: sheet, bottom sheet (as the primitive's name), `<ui-drawer>`

**Snap point**:
One of the heights a drawer rests at, listed in `data-drawer-snap`, smallest first. In code a snap point is a "stop": the px the drawer is pushed down to rest there.
_Avoid_: detent, breakpoint

**Stacked drawer**:
A drawer with another drawer open in front of it; it is scaled back and lifted. The one in front is "nested". The script counts open drawers, so neither is authored.

**Drawer indent**:
The page wrapper (`<ui-drawer-indent>`, `data-ui="drawer-indent"`) that scales back behind an open drawer, and the effect itself. Its rounded corners are "corner pieces": two scaled elements, not a `border-radius`.
_Avoid_: scale background, background scaling

**Slot**:
An interior part of a primitive, identified by `data-<primitive>-slot="<part>"` (`data-dialog-slot="header"`). A part that serves two primitives carries two attributes (`data-lightbox-slot="target" data-carousel-slot="slide"`). Slots replace BEM element classes.
_Avoid_: part, fragment, segment, sub-component, BEM element, `data-slot`, `data-ui-slot`

**Trigger, target, stage**:
The lightbox's three parts. A trigger is a button or a link anywhere inside `<ui-lightbox>`; its target is what it opens; the stage is the dialog that shows the targets, one at a time.
_Avoid_: gallery, lightbox slide, lightbox dialog, thumb

**Thumbnails**:
A variant of the carousel's dots (`data-carousel-dots-variant="thumbnails"`): one dot per slide with a picture in it, optionally in a strip that scrolls on its own.
_Avoid_: thumbs, thumb strip

**Variant**:
An enumerated preset on a primitive, chosen with `data-<primitive>-variant` or `data-<primitive>-size` (`data-button-variant="primary"`, `data-button-size="icon"`). A variant is a named bundle of values private to that element: it never cascades into a nested primitive of the same kind, never adds behavior, and never applies outside its primitive.
_Avoid_: modifier, flavor, theme, BEM modifier, `data-variant`, `data-ui-variant`

**Typography role**:
A named text preset (`display`, `h1`–`h6`, `2xl`–`2xs`, `eyebrow`) that bundles size, leading, tracking, and case; the heading roles also set family and weight. Native headings carry their role by default; any element takes one role as the value of `data-font` (`data-font="h4"`), which the `font` primitive styles. A role beats the font of the primitive it sits on, and utilities override a role one property at a time. An inline link is the `link` identity (`data-ui="link"`), separate from the roles.
_Avoid_: text class, heading style, type scale entry, `text-h1` (as a class or a `data-ui` token), `data-ui-text`, `text-link`

**Group**:
An ancestor marked `data-ui="group"` or written `<ui-group>` whose interaction state drives group-context utilities on its descendants (`--group-opacity--hover`). Any marked ancestor counts, nearest or not; named groups (`data-group-name`) are reserved and not yet implemented.
_Avoid_: parent hover, container state

### Values

**Style utility** (short: utility, "style util"):
A value carried by one element through a custom property in its `style` attribute (`--p: 4`, `--w--md: fit-content`, `--bg--hover: var(--color-muted)`). A utility may hold a scale number, a raw CSS value, or a token. Utilities belong to the element that sets them and never inherit; a utility written in a stylesheet is not a utility. On a primitive, a utility overrides that property flat, across states, unless a state tier is given.
_Avoid_: prop, style prop, style variable, style token, inline token, utility class (the 0.4 class layer), hook variable

**Modifier**:
The suffixes and leading words that scope a utility: `--[group-][before-|after-]<utility>[--<breakpoint>][--<state>]`. A leading word names a context (`group`) or a pseudo-element (`before`, `after`) and joins with one hyphen; a breakpoint or state joins with a double hyphen (`--w--md`, `--opacity--hover`, `--group-before-bg--hover`). A single hyphen inside a utility name is a sub-property (`--bg-alpha`), never a modifier. Leading words, states, and breakpoints are reserved and never used as utility names.
_Avoid_: variant, prefix, breakpoint class, state class

**Hook**:
A public, inheritable theming token for one primitive, `--ui-{primitive}-{utility}` with the utility's modifier grammar (`--ui-button-bg--hover`), declared in the primitive's own file on `:root`. Set on `:root`, on a subtree, or inline on a primitive, a hook themes that subtree, nested primitives included. A primitive reads its hook last, after utilities and its variant. A hook holds a CSS value or a token, never a scale number.
_Avoid_: component token, private variable, `--_*`, `--ui-button-background`

### Layout

**Layout**:
The primitive (`<section data-ui="layout">`, `<ui-layout>`) that turns an element into the band grid for its own children. Children sit in the layout's default band (`xl`, changed with `data-layout-size`) unless a `--band` utility places them elsewhere. A layout never styles its parent.
_Avoid_: container, `.container`, wrapper, page grid

**Band**:
One of the named column spans of a layout: `layout-sm`–`layout-2xl` cap and center content at the matching `--layout-*` width (rem), `layout-full` fills the layout minus the gutters, `layout-bleed` runs edge to edge. A band is a width cap; it shares a name and a number with a breakpoint but is not one.
_Avoid_: column, container size, breakpoint

**Breakpoint**:
One of five named inline-size thresholds (`sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem) at or above which a responsive modifier applies. They are the same widths as the `--layout-*` bands, so `md` means "an md band fits here". Tiers read the nearest inline-size container (`html`, a layout band's child, or any element with `--container-type: inline-size`), in `rem`, so siblings set in different fonts flip at the same width.
_Avoid_: media query, screen size, band, `--is-breakpoint-*`, `--bp-*`

### Distribution

**Vendor**:
The CLI's distribution model: copying kit files into a consumer's project so the consumer owns and edits them; updates are diffs against recorded provenance, not package bumps.
_Avoid_: eject, copy-paste install, scaffold

**HTML web component**:
A light-DOM custom element that augments existing, already-styled markup with behavior. The JS-carrying subset of primitives (today: carousel, lightbox, password-group, tabs, toaster; planned: debug). It never uses shadow DOM and never renders its own content, except the lightbox, whose stage may show a larger view of what is already on the page (ADR-0021); without JS its markup must still render sensibly.
_Avoid_: shadow-DOM component, "web component" as a catch-all for every primitive
