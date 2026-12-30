# Authoring markup with Zazz (0.5 and later)

How to write HTML for the Zazz kit: identities, presets, slots, and style utilities. This is the single source for humans, editor rules, and AI assistants. The contract behind it is `SPEC.md`; the vocabulary is `CONTEXT.md`.

Zazz markup needs no classes. Every styling decision is one of four things:

| What                        | Where                          | Example                                                  |
| --------------------------- | ------------------------------ | -------------------------------------------------------- |
| **Identity**: what it is    | `data-ui` (space-separated)    | `data-ui="button"`, `data-ui="card group"`               |
| **Preset**: a named variant | `data-<identity>-<key>`        | `data-button-variant="primary"`, `data-layout-size="xl"` |
| **Slot**: a part inside it  | `data-<identity>-slot`         | `<header data-dialog-slot="header">`                     |
| **Utility**: one value      | `style="--<utility>: <value>"` | `style="--px: 6; --bg: var(--color-muted)"`              |

State tokens (`data-<identity>-state="active open"`) are written by the kit's scripts. Read them in selectors; never author them. The one exception is the look-only [preview form](#previews-in-a-page-editor) of a dialog or popover.

## Identity

- One element, one or more tokens: `data-ui="card group"`. Every primitive (`button`, `card`, `dialog`, `layout`, `link`…) is a token. `data-ui` says what an element is and holds identities only; anything that sets a value is a utility, and a typography role goes in `data-font`.
- `group` marks an ancestor for the `--group-*` utilities, and stacks on anything (`data-ui="card group"`). Its tag form is `<ui-group>`, a block; the attribute form keeps its host's display. A custom element never matches `:disabled`, so `<ui-group>` takes `aria-disabled="true"` with a role that allows it.
- Interactive primitives also have a tag form (`<ui-carousel>`, `<ui-tabs>`, `<ui-layout>`), and so does the card (`<ui-card>`). Use the tag where the wrapper would otherwise be a plain `div`; a card that is an article or a form stays `<article data-ui="card">` or `<form data-ui="card">`.
- Native elements keep their meaning: a button is a `<button data-ui="button">`, a dialog is a `<dialog data-ui="dialog">`, an input is `<input data-ui="input">`. Never put `data-ui="button"` on a `div`.
- Default variant = no preset attribute. Write `data-button-variant="primary"`, never a combined token.
- Every `<input>`, `<select>`, and `<textarea>` gets a `name` (the key it submits under; autofill reads it too), even in a search box or a demo. A field that must not submit, like a select-all checkbox or a control mirrored by script, can take an `id` instead. Chrome reports a field with neither, and the `field-id-or-name` lint rule flags it.

## Presets and slots

- A preset attribute only works on an element whose `data-ui` carries that identity (or the matching `ui-*` tag). `data-button-variant` on a bare `<button>` does nothing.
- Four primitives are native or attribute-based instead of a `data-ui` token: popovers are any `[popover]` element (`data-popover-side`, `data-popover-align`; `data-ui="popover"` is only for [previews](#previews-in-a-page-editor)), typography roles are the values of `data-font`, reveal animations are the attributes `data-reveal` / `data-reveal-each` themselves, and `data-transition-layer` names view-transition groups.
- Slots sit on children, inside the identity: `<div data-ui="dialog"><header data-dialog-slot="header">`.
- One exception: a button that fires a primitive's custom command carries that primitive's attributes. `<button commandfor="toasts" command="--toast" data-toaster-title="Saved">` works because the toaster reads them off the button.
- Copy the real fragment for a primitive from `src/primitives/<name>/<name>.html` and adapt it. Do not reconstruct a primitive's anatomy from memory.

### Choosing between similar primitives

- **Sheet, drawer, or mobile menu.** `data-ui="dialog sheet"` is a dialog on one side of the screen (`data-sheet-side`), for filters, settings, or a cart. `data-ui="drawer"` rises from the bottom and is dragged away. `data-ui="sidebar mobile-menu"` is a site's navigation on a phone: a sidebar that is always a full-screen sheet, so it is a popover, not a `<dialog>`, and never sits in a `sidebar-layout`.
- **Segmented control, toggle group, or tabs.** `<ui-segmented-control>` holds one value from a few radios, and one is always on. `<ui-toggle-group>` joins separate toggles, and any number can be on. `<ui-tabs>` shows and hides panels.
- **Stepper, tabs, or timeline.** `data-ui="stepper"` is numbered steps through one task: a checkout across pages, or, as `<ui-stepper>`, one form split into parts. Tabs open in any order and check nothing. A timeline is what happened and when; nobody clicks through it.
- **Menu, context menu, or select.** `<ui-menu>` opens from its button. `<ui-context-menu>` opens at the pointer on a right click or a long press, for a row, a card, or a canvas, and one panel serves every trigger in it. It is never the only way to an action, because nothing shows that it is there: give each trigger a visible button for the same panel. To pick a value for a form, use a select.

### Details that are easy to miss

- **Icon toggle:** one fixed `aria-label` on the input. The checked state already says on or off, so the name must not change with it, even when `data-toggle-slot="checked"` and `"unchecked"` swap the icon.
- **Two-handle `<ui-slider>`:** an `aria-label` and a `name` on each input, and a name on the group. Keyboard and forms work without the script; the fill and the rule that stops the handles crossing need it.
- **`<ui-number-input data-ui="input-group">`:** around `<span data-number-input-slot="control">` with the native `<input type="number">` in it, and the `decrement` and `increment` buttons in addons, each `type="button"`, `tabindex="-1"`, and named after the field ("Increase quantity"). The shell is never a `<label>`; use `<label for>`. `min`, `max`, and `step` go on the input. `data-number-input-format="percent"` shows 0.25 as 25%, so for a value of 25 write `format="unit"` with `unit="percent"`. `inputmode="numeric"` or `"decimal"` only when `min` is 0 or more. From a script, set the element's `value`, not the input's.
- **`<ui-color-picker>`:** `role="group"` and an `aria-label` on it. The one control with a `name` is the text input in the `input` slot, and everything else edits it. Give the range and number inputs an `id` and an `aria-label`, and no `name`. The `area` holds, in this order, a `canvas` (`aria-hidden="true"`), the `area-x` and `area-y` range inputs, and a `thumb`. The field goes in a `<ui-autocomplete data-autocomplete-filter="typing">` whose list is named "Swatches", with no `empty` slot. An item named `primary` is `var(--color-primary)`; for another color write `data-color-picker-value` on the item. The script paints every swatch, so never write a color on one. A swatch is `aria-hidden="true"`, a `preset` button has a `value` and an `aria-label`, and the `eye-dropper` button starts `hidden`. In a popover, keep the field outside it, and put the popover inside the picker. From a script, set the element's `value`, not the input's.
- **Autocomplete on a field that holds a value and isn't a search:** `data-autocomplete-filter="typing"` opens the list with every item, whatever the field holds, and filters only what the user types.
- **Input group with a button or text in it:** its `<label>` shell adds that text to the input's name. With a field label outside, give that label an `id` and the input `aria-labelledby`.
- **`<ui-embed>`:** a `title` on the `iframe`. The `cover` is a real link to the same content. Around a `<video>` with a `controls` slot, keep the `controls` attribute and name the `seek` input and every control. `mute` and `captions` are icon toggles; `play`, `pip`, and `fullscreen` are icon buttons.
- **`data-ui="rich-text"`:** `aria-labelledby` on the content slot, since a `<label>` can't point at a `contenteditable`. Invalid is `aria-invalid="true"` there, which also shows the field's error text. It is styles only, so bring an editor.
- **`<ui-codearea>`:** code to read (a `pre` and a `copy` button) or, with `data-codearea-variant="textarea"`, a `<textarea data-ui="textarea" spellcheck="false">` to write it in. The `idle` slot names the copy button, which works only in the tag form and over HTTPS. `data-codearea-theme` colors code only where the optional highlight font is loaded; use `off` around Shiki or Prism markup.
- **`data-ui="list"`** with `data-list-marker="none"`: add `role="list"`, or Safari stops announcing a list.
- **`data-ui="timeline"`:** `role="list"` on the `<ol>`, and `aria-hidden="true"` on every marker. Put `aria-current="step"` on the current `<li>` and leave the others alone; they take their look from it. The look isn't announced, so say the status in the text. An empty marker holds no whitespace. Use one font size for the titles.
- **`<ui-stepper>`, or `<nav data-ui="stepper">`:** `role="list"` on the `<ol>`, `aria-hidden="true"` on every marker, and `aria-current="step"` on one trigger, which you always write. A trigger is a link, a `<span>` when nobody can open it yet, or `<a role="link" aria-disabled="true">` with no `href` when it is disabled. Put a `complete-label` in each trigger that can complete, and an `error-label` where you set `data-stepper-status="error"`. In `<ui-stepper>`, `href="#id"` names the panel, the panels come in the steps' order (12 at most), and one `<form>` goes around it all: the `previous` and `next` buttons are `type="button"`, and `submit` is `type="submit"`. Next checks that step's fields, so write `required` and field errors as usual, and no `novalidate`. Add the `summary` slot, which shows when the stepper is compact.
- **`<ui-menu>` and `<ui-context-menu>`:** a `<menu>` holds only `<li>`, so a separator is `<li><hr data-ui="separator" /></li>`. Items are `data-ui="button"` with the ghost variant and `--justify: start; --w: 100%`; a checkable one is a `<label data-ui="button">` around a checkbox or a `data-ui="radio"`. A shortcut is a `<kbd>` at the end. A labeled set is `<li data-menu-slot="group">` with a `data-menu-slot="label"` and a `<menu>` of its own, and a submenu is a `<ui-menu>` in an `<li>`, whose button ends in a `chevron-right` icon. When every item is an action or a choice, add `data-menu-pattern="actions"` to the `<ui-menu>`; a context menu always has it, and its `<menu>` needs an `aria-label`. Never write `role="menu"` yourself: the script does.
- **`<ui-resizable>`:** direct children only: `data-resizable-slot="panel"` elements with a `<div data-resizable-slot="handle" role="separator">` between each pair. Size a panel with `--flex` (`0 1 16rem`, `0 1 30%`, or leave it off to share what is left; one panel must) and limit it with `--min-w` and `--max-w`, in rem or px. Give each handle an `aria-label` that names its panel, and no button. Put padding on the panel's child. Give a `data-resizable-collapsible="true"` panel a minimum and a `command="--resizable-toggle"` button. To save sizes, `data-resizable-persist="<name>"` on the group and an `id` on each panel, and restore them before paint with `buildHead({ resizable: true })` or a cookie.
- **`data-ui="sidebar"`:** an `<aside popover="auto" data-resizable-slot="panel" data-resizable-collapsible="true">` with an `id` and an `aria-label`, directly in `<ui-resizable data-ui="sidebar-layout" data-resizable-publish="off">`, before the page (after it for `data-sidebar-side="right"`). The one trigger is `command="toggle-popover"`; the script makes it collapse the column. Always write the `data-sidebar-slot="close"` button. Rows are a `data-ui="tree"`; header and footer buttons are an icon, then a `data-sidebar-slot="label"`, with no `--justify` or `--px`. With `data-sidebar-collapse="icon"`, every top-level row needs an icon. Set `--color-sidebar-*` for its colors, and never a second copy of the navigation for small screens.
- **`data-ui="tree"`:** nested `<ul role="list">`, one row per `<li data-tree-slot="item">`. A branch is a `<details>` whose nested `<ul>` comes right after the `<summary>`; a leaf is one `<a>`, `<button>`, `<label>`, or `<span>`. Buttons go in `data-tree-slot="actions"` after the `<details>`, never in the `<summary>`, each named after its row ("Rename src"). A branch that is also a page puts its link before the `<details>` and an `aria-label` on the `<summary>`. Write `open` on the branches around `aria-current="page"`. A badge follows the label; `--ml: auto` sends it to the row's end. To select rows, set `data-tree-variant="selectable"` and make each row a `<label>` around a radio (one) or checkbox (many), before the `<details>`, whose `<summary>` holds only the marker and has an `aria-label`. `tree.js` adds the ARIA tree view's keys, so don't write your own, and don't add `role="tree"`. For one level of questions or panels, use the accordion.
- **`<ui-combobox>`:** `required` goes on the visible input and follows the selection.
- **`data-ui="rating"`:** a `<fieldset>` of radios to collect a score, a `<meter>` to show one. Every radio needs an `aria-label` ("3 stars"), and `required` goes on all of them. Don't combine `required` with a `data-rating-slot="clear"` radio: its empty value counts as a choice. Half stars are two radios each, starting at `0.5`, with `data-rating-step="0.5"`. On the meter, always write `max`, and print the score as text beside it with `aria-hidden="true"` on the meter, or give it an `aria-label` and an `aria-valuetext`.

### Previews in a page editor

A page editor can't open a real dialog or popover on its canvas, so both have a look-only form on a plain element (ADR-0020). `data-ui="dialog" data-dialog-state="open"` draws the dialog, `data-ui="dialog-backdrop" data-dialog-state="open"` before it draws the backdrop, and `data-ui="popover" data-popover-state="open"` stands in for the `popover` attribute on a popover or a panel slot. Any other state hides it.

Never publish one. It has no focus trap, Escape, or top layer. The kit doesn't position it, so give the canvas `--position: relative; --display: flex; --overflow: clip` and a height. `--open` tiers don't react to it.

## Style utilities

```html
<div style="--display: grid; --grid-cols: 1; --grid-cols--md: 3; --gap: 6">…</div>
```

- **Tailwind's names, CSS values.** A utility is named after the Tailwind class it stands in for (`--justify`, `--items`, `--w`; `border-radius` is `--radius`) and takes the value its CSS property takes (`--justify: space-between`, `--w: 100%`, `--shadow: 0 1px 2px black`). Three exceptions: a bare number on spacing, margin, sizing, and radius utilities is a step on the spacing scale (next); `--font-weight` and `--radius` also take a token by name (`strong`, `full`); and `--display` takes `flex-col` and its siblings. The `var()` form of a token (`--shadow: var(--shadow-md)`) always works too. Coming from CSS rather than Tailwind? The docs have a [property-to-utility table](https://zazz.sh/docs/concepts/utilities-reference/).
- **Spelling is exact**: `--<utility>: value`, one space after the colon, declarations separated by `; `. The kit matches the attribute text, so `--px : 6` silently does nothing. A tier gate (`--p:`, `--md:`) reads the property itself and takes `--p:4`, but a keyword, a token by name, a `--display` shorthand, `--bg: none`, and `--position: sticky` match as text and need the one space: `--w:auto` is 0 wide and `--radius:full` stays square. React and Vue serialize an object `style` without the space, so in JSX or a Vue object write those values as a string `style` or as `var()` (`"--shadow": "var(--shadow-md)"`).
- **Numbers are scale steps** on spacing, margin, sizing, and radius utilities: `--px: 6` is `6 × --spacing`. The space tokens sit on that scale, so write their number and skip the `var()`: `--space-2xs` = 1, `xs` = 2, `sm` = 4, `md` = 6, `lg` = 11, `xl` = 24, `2xl` = 40 (`--gap: 4` is `--space-sm`). Radius steps also scale with `--radius-coefficient`, and its tokens sit on the scale too: `--radius: 2.5` is `--radius-md` (0.5 2xs, 1 xs, 1.5 sm, 4.5 lg, 7 xl, 10 2xl). Any length works too: `--px: 1.5rem`, `--w: 100%`.
- **Prefer tokens and their shorthands**: scale numbers for spacing (above), `var(--color-<role>)` for color, radius numbers, `var(--font-size-*)`. Shadows: `--elevation: 4` is a height drawn as a four-layer box-shadow, and `--shadow: var(--shadow-md)` (or any box-shadow) is the explicit form (it wins over `--elevation`); `--shadow-tint: var(--color-primary)` tints an element's and its subtree's shadows, and `--color-shadow` on `:root` tints them all. `--shadow-intensity`, `--shadow-blur`, and `--shadow-distance` multiply those shadows' alpha, blur, and offset (`1` is unchanged; a box-shadow written out in `--shadow` is not scaled). `--font-weight` takes a token by name, at every tier: `--font-weight: strong` (also `heading`, `body`; standard names such as `medium` are not CSS, so write `500`). `--display` takes flex shorthands that set the direction too: `flex-row`, `flex-col`, their `-reverse` forms, and `inline-flex-…` (`--display: flex-col; --display--md: flex-row`); there is no `--flex-direction` utility. Raw values are the escape hatch.
- **Utilities need the `style` attribute to apply.** Under a strict Content Security Policy, allow it with `style-src-attr 'unsafe-inline'` and keep stylesheets locked with `style-src-elem`; where a policy blocks it anyway, `index.js` loads a fallback that copies each attribute into the CSSOM, at the cost of needing JavaScript. Markup that passes through a sanitizer which strips `style` should use presets, slots, and hooks set in a stylesheet instead. Every utility goes with the attribute, so `--sr: only` text shows on the page.
- **Names are short**, Tailwind-style where Tailwind has one: `--p --px --py --pt --pb --pl --pr`, `--m …`, `--w --h --size --min-w --max-w`, `--bg --text --border --border-color`, `--bg-linear --bg-radial --bg-conic --bg-stops`, `--mask-linear --mask-stops`, `--radius`, `--inset --inset-x --inset-y --top --right --bottom --left`, `--scroll-m --scroll-p`, `--font-size --leading --tracking --font-weight`, `--items --justify --self`, `--place-items --place-content` (alignment keywords only, `safe end` included), `--grid-cols --grid-rows --col-span --col-start --col-end --row-span --row-start --row-end`, `--flex --basis --shrink`. Sides are `l`/`t`/`r`/`b` (`--pl`, `--mr`, `--border-l`); they set logical properties, so `l` is the right side in RTL. `--border: <color | number | length>` is a solid border: a color is 1px wide, a number is that many px in `--color-border`, a length is the width in `--color-border`; `--border-width` and `--border-color` win over it. A side takes only the shorthand: `--border-b: 1` is a one-line divider, `--border-l: var(--color-primary)` an accent edge (there is no `--border-b-width`). Borders between direct children go on the container: `--divide-y: 1`, `--divide-x: 2`, or `--divide: var(--color-muted)` for both axes. They take the `--border` grammar plus `none`, and an axis beats `--divide`. There are no width or color longhands. A child's border utilities override the divider (`--border-b: 0` clears one). `--divide: 1` on a single flex row draws a bottom border too, so use `--divide-x` there. Grids follow Tailwind: `--grid-cols` / `--grid-rows` take a count (`3` is three equal tracks; `none` is `--template-cols: none`); a track list goes in `--template-cols: 2fr 1fr` / `--template-rows`. A grid that takes its tracks from its parent grid is a display: `--display: subgrid` (both axes), `--display: subgrid-col` (columns), or `--display: subgrid-row` (rows). Span the parent's tracks with `--col-span` / `--row-span`. The axis it does not take keeps its own `--grid-cols` or `--grid-rows`. Across breakpoints the highest tier that names a display or a count decides: `--display: grid; --grid-cols: 2; --display--md: subgrid-col` is two columns below `md` and the parent's columns from there up, and `--display: subgrid-col; --grid-cols--lg: 3` is three columns from `lg`. At the same tier the display wins, so `--display: subgrid-col; --grid-cols: 3` ignores the count. Place items with `--col-span: 2` (`span 2 / span 2`), `--col-start: 2`, `--col-end: -1`, and the `--row-*` twins; span every track with `--col-start: 1; --col-end: -1` (Tailwind's `col-span-full`). `--display: grid` packs its rows at the top (`place-content: start stretch`), so don't add that pair yourself; write `--place-content` only for another alignment. The default stays off with `--place-items` or `--items`, so `--display: grid; --place-items: center` still centers a child in a sized box. A child's `--self: center` or `--self: end` needs `--place-content: normal` on its grid. Inside a layout, `--band: layout-md` puts a child in a band. Gradients pair a type with its stops: `--bg-linear: to bottom in oklch; --bg-stops: var(--color-shade-600), transparent 20%` (also `--bg-radial: circle at top`, `--bg-conic: from 45deg`); the type takes the gradient's prelude (direction, shape, position, `in <color-space> [<hue> hue]`), any of it optional but not all of it, and `--bg` stays the color underneath. `--bg: none` clears both the color and any gradient, at the base or a state (`--bg--hover: none`). Masks pair the same way: `--mask-linear: to bottom; --mask-stops: black 70%, transparent` fades the element out (no tiers). `--bg-clip` sets `background-clip` (no tiers): `--bg-clip: text; --text: transparent` shows the background, a gradient, through the text. The editor completes the full list (`editor/zazz.css-data.json`).
- **Some utilities take a fixed word.** `--sr: only` hides an element visually and keeps it for screen readers; it takes breakpoints and no states, and a tier's `none` gives the element back its own styles (`--sr: only; --sr--md: none`). `--display: grid-pile` is a grid with every direct child in one centered cell; it beats a primitive's alignment, and a child's own placement, `--place-items`, and `--items` win over it. `--display: grid-gallery` is a grid that picks its column count from its child count: as many as fit in a row, up to six, each at least `--ui-gallery-min-w` wide (`20ch` by default). It skips a count that would leave one child alone in the last row, so six children go 6, then 4 + 2, then 3 + 3 as the space narrows, and not 5 + 1. At two columns an odd count still leaves one child in the last row. So do a few larger counts (13, 21, 25, 31), where the next count down leaves one alone too. Hidden children and `<template>`, `<script>`, and `<style>` are not counted. The math reads the gap from `--gap` / `--gap-x`; a gap set in a stylesheet or by a primitive is not seen, and can leave one child alone near a width where the count changes. A child that spans columns (`--col-span`) is counted as one, so keep gallery children to one cell. A `--grid-cols` at a higher tier takes over from there (`--display: grid-gallery; --grid-cols--lg: 4`). `--isolation: isolate` starts a stacking context. `--text-wrap: truncate` cuts text to one line with an ellipsis, beating a primitive's overflow (`--overflow` wins over it), `none` goes back to plain wrapping, and a flex item also needs `--min-w: 0`; a multi-word value like `wrap balance` isn't supported. `--animation` takes any animation value or a token: `var(--spin)`, `var(--ping)`, `var(--pulse)`, `var(--bounce)`. `--default-animation` is `1s`, the default easing, and `infinite`, so `spin var(--default-animation)` works. Reduced motion stops every `--animation` value.

### Modifiers

`--<utility>--<breakpoint>` or `--<utility>--<state>`, joined with a double hyphen.

| Modifier    | Values                                                                                                                                 | Families                                                                                                                                                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Breakpoint  | `sm md lg xl 2xl` (nearest container's width in `rem`, mobile first)                                                                   | flow, grid, spacing, margin, sizing, typography, color, plus `--transition-duration`, `--transition-delay`, `--animation`, `--sr`, the `--container` utilities, the `--ring*` utilities, `--focus-ring`, `--shadow-angle`, `--elevation`, `--radius`, and `--radius-t/-b/-l/-r` |
| State       | `hover active focus-visible focus-within disabled open checked current`, plus `checked-hover checked-active` on color and effects only | color, effects (`--bg`, `--text`, `--opacity`, `--shadow`, `--elevation`, `--filter`, `--animation`…), `--radius`, and `--text-wrap`                                                                                                                                            |
| Group state | `--group-<utility>--hover` reacts to a `data-ui="group"` or `<ui-group>` ancestor                                                      | color, effects                                                                                                                                                                                                                                                                  |
| Starting    | `--<utility>--starting`: the value a `--transition` animates from                                                                      | color, effects                                                                                                                                                                                                                                                                  |
| Stuck       | `--<utility>--stuck` inside a sticky element (experimental)                                                                            | color, effects                                                                                                                                                                                                                                                                  |
| Pseudo      | `--before-<utility>`, `--after-<utility>`, plus `--before-content: ''`                                                                 | sizing, spacing (padding, inset), position, display, z, color, `--radius`, opacity, `--filter`, `--backdrop-filter`, `--mix-blend`, transforms, transition (and its duration and delay), font-size/weight                                                                       |

`--checked-hover` and `--checked-active` apply while the element itself is checked and hovered or pressed. They have no `--group-*` form and don't fire on a toggle, whose state is on its input; use the toggle's hooks (`--ui-toggle-bg--checked-hover`).

A few utilities break the family rule. `--divide`, `--divide-x`, and `--divide-y` sit in the color family but take breakpoints only, so `--divide-y--hover` does nothing. `--text-wrap` sits in typography but takes states as well. These utilities take no tiers at all: `--isolation`, `--font-family`, `--font-style`, `--container-name`, `--shadow-intensity`, `--shadow-blur`, and `--shadow-distance`. `--border-style` takes states but no breakpoints (a border that comes and goes by width changes its width: `--border--md: 0`), and `--shadow-angle` takes breakpoints but no states (`--shadow--hover` or `--elevation--hover` changes one element's shadow). There is no `--starting` tier where an entry value has no use: on a property that is discrete or not animatable (`--transition`, `--transition-duration`, `--transition-delay`, `--animation`, `--anchor-name`, `--position-anchor`, `--position-area`, `--text-wrap`, `--text-decoration`, `--border-style`, `--mix-blend`), and on `--z`.

```html
<article data-ui="card group">
  <img
    src="…"
    alt="…"
    style="--aspect: 3 / 2; --object-fit: cover; --opacity: 1; --group-opacity--hover: 0.85"
  />
  <a
    href="/p/1"
    style="--text: var(--color-muted-foreground); --group-text--hover: var(--color-foreground)"
    >Read more</a
  >
</article>
```

**Starting.** `--<utility>--starting` is the element's `@starting-style` value: when it first renders, or leaves `display: none` (a popover opening, `hidden` removed), it starts there and a `--transition` animates it to its usual value. Without a transition it does nothing visible. It outranks every other state, has no `--group-*` form, and works without a base where the utility has a default (`--opacity`, `--filter`, `--backdrop-filter`, `--scale`, `--translate`, `--rotate`). The formatter writes it first in its utility's lines.

```html
<div
  style="
    --opacity--starting: 0;
    --opacity: 1;
    --translate--starting: 0 1rem;
    --translate: 0;
    --transition: opacity 0.3s, translate 0.3s;
  "
>
  …
</div>
```

The start applies whenever something around the element opens, too. A child with `--opacity--starting: 0` animates in each time its group, popover, or dialog leaves `display: none`, and a longer `--transition-delay` on each child staggers them.

**Stuck (experimental).** `--<utility>--stuck` applies while the nearest sticky ancestor is stuck: the sticky element (`--position: sticky`, or raw `position: sticky`) is the container, and `--stuck-state` on it names the side to track (`top right bottom left block-start block-end inline-start inline-end`; default `top`). A container query never matches the container itself, so put the `--*--stuck` utilities on a **child** of the sticky element. It ranks below every other state (`--bg--hover` beats `--bg--stuck`), has no `--group-*` form, and `--stuck-state` takes no tiers: switch `--position` at a breakpoint to drop the state there. Chromium evaluates it natively (container scroll-state queries); elsewhere `index.js` loads a small polyfill (`base/scroll-state.js`) that writes the stuck sides to the container's `data-ui-stuck`, so markup does not change.

```html
<header style="--position: sticky; --position--lg: static; --top: 0; --z: 10">
  <div
    style="--bg: transparent; --bg--stuck: var(--color-background); --shadow--stuck: var(--shadow-md)"
  >
    …
  </div>
</header>
```

Rules that bite:

1. **A tier needs a base.** `--text--hover: red` alone does nothing; write `--text: currentColor; --text--hover: red`. These utilities have a natural default on a plain element and work tier-only: `--p --px --py --pt --pb --pl --pr --bg --flex-wrap --shrink --grid-flow --auto-cols --auto-rows --items --justify --place-items --place-content --self --flex --basis --order --band --col-span --col-start --col-end --row-span --row-start --row-end --grid-cols --grid-rows --template-cols --template-rows --gap --gap-x --gap-y --text-align --text-wrap --text-decoration --opacity --filter --backdrop-filter --mix-blend --scale --translate --rotate --shadow --shadow-angle --ring --ring-color --ring-offset --ring-offset-color --focus-ring --elevation --radius --radius-t --radius-b --radius-l --radius-r --aspect --position --anchor-name --position-anchor --position-area --animation --divide --divide-x --divide-y --container --container-type --sr` (on any element where the kit does not set that property itself: `data-font="2xl" style="--opacity--hover: .8"` works, and so does `--opacity--hover` on a card). Where a primitive or the base does set it, its value wins over a tier alone: the tier then applies only if that rule reads the utility, as a button reads `--px` and `--bg`; otherwise write the base (`--bg--md` alone on a popover keeps the popover's paint). The tier-only rules sit in `@layer defaults`, below every component, vendor, and legacy layer (ADR-0017); the editor and `<ui-debug>` report a tier alone that has no effect. Margin, `--text`, and `--font-size` stay out: the base sets a heading's size, a link's color, and the margins between text blocks, and a tier-only value would reset those at rest.
2. **Breakpoints reach layout and color; states reach color and effects.** `--bg--md`, `--text--lg`, and `--px--md` exist; `--px--hover` and `--shadow--md` do not. The rings, the shadow's angle, `--elevation`, and `--radius` take breakpoints too: `--ring--md`, `--focus-ring--md`, `--shadow-angle--md`, `--elevation--md`, `--radius--md` (the corner utilities `--radius-t`, `-b`, `-l`, `-r` take breakpoints only). The anchor utilities take states too (`--anchor-name--hover`, `--position-area--open`), so editor chrome can follow the hovered block. On a color utility a state beats a breakpoint: `--bg--md: black; --bg--hover: gray` is gray on hover at any width.
3. **Keywords mix with numbers.** `--w: 4; --w--md: auto`, `--w: fit-content; --h: 4`, and `--bottom: 0; --bottom--lg: auto` all work: each keyword-bearing utility has explicit keyword rules per tier until CSS `if()` can branch on the value. Keywords must be spelled exactly (`--w--md: auto`). The side insets (`--top`, `--right`, `--bottom`, `--left`) take `auto`; `--inset`, `--inset-x`, and `--inset-y` take lengths only.
4. **A utility on a primitive flattens its states.** `--bg: red` on a button is red on hover too, and it cuts that one button off from the theme. Don't write a utility for anything the primitive owns; set its hook (below).
5. **Breakpoints read the nearest container, not the window.** A tier answers to the closest inline-size container: the page's `html`, a layout band's child (so tiers inside a `layout-md` band follow the band), or any element with `--container-type: inline-size`. Thresholds are the `--layout-*` widths in rem, the same in any font: `sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem. Give a card, sidebar, or slot `--container-type: inline-size` and the tiers inside it follow its width. `--container` is the `name / type` shorthand, so `--container: inline-size` sets a name, not a type; on a sticky element use `--container-name` and `--container-type`, because the shorthand drops the scroll-state type. An element never queries itself: a container's own tiers read the container above it. A container cannot size itself from its content, so give it a definite or stretched width.

6. **Ring widths are signed pixels.** `--ring: 2` is a 2px ring and `--ring: -2` draws it inset; a length works too. A primitive's focus ring takes the same signed width from `--focus-ring` (`--focus-ring: -2` keeps it inside a clipping container), defaulting to the `--ring-width` token. `--shadow-angle` turns the direction shadows are cast in (`0deg` down, `90deg` left, `180deg` up) for the element's `--shadow` and `--elevation` and for the shadows in its subtree, primitives included. `--default-shadow-angle` on `:root` sets it for the whole page, and `--default-shadow-intensity`, `--default-shadow-blur`, and `--default-shadow-distance` (all `1`) scale every shadow's alpha, blur, and offset.

## Theming primitives: hooks

Every primitive reads `--ui-<identity>-<utility>` hooks that inherit and keep the primitive's own states. Where a primitive has a state, it also reads a state hook such as `--ui-button-bg--hover`; the editor lists exactly which hooks each primitive declares. Some state hooks ship unset (`--ui-button-bg--current`, the `--focus-visible` ones, a link card's `--hover`), and the element keeps its usual look until you set one.

```html
<nav style="--ui-button-px: var(--space-xs); --ui-button-bg--hover: var(--color-muted)">
  …every button inside…
</nav>
```

Hooks take CSS values, never a scale number: a token (`var(--space-xs)`) or a multiple (`calc(var(--spacing) * 2.5)`), with zero as `0px`. Only utilities take numbers. A number on a hook that holds a length is dropped (`--ui-table-cell-py: 4` removes the padding); the audit and the lint rule `hook-number` name the length to write.

### Don't restyle a primitive with utilities

A primitive owns a property when it declares a `--ui-<identity>-<utility>` hook for it, or when one of its presets (variant, size, orientation…) sets it. Never write the bare utility for an owned property on the primitive's element: no `--px`, `--py`, `--h`, `--radius`, `--bg`, `--text`, `--border-width`, or `--font-size` on a `data-ui="button"`. The utility bypasses the theme and flattens the states, so that one instance quietly drifts from every other button. The primitive's `<name>.json` (`hooks`, `attributes`) and the Hooks and Attributes tables on its docs page list what it owns.

Utilities the primitive doesn't hook are fine on it, because they place it rather than restyle it: margins, `--w` and `--max-w`, `--flex`, `--self`, grid placement, `--order`, and `--display` tiers that show or hide it at a breakpoint.

To change an owned property, in order:

1. **A preset**, if one already does it (`data-button-variant="outline"`).
2. **Ask the scope** when the change came from a request rather than from a preset. Should it apply to this one instance or to every instance of the primitive? Don't guess.
3. **One instance, or one region:** set the hook inline on the element or on the region's wrapper. The states keep working: `style="--ui-button-px: var(--space-xs)"`.
4. **Every instance:** set the hook on `:root` in the theme stylesheet (`--ui-button-px: var(--space-xs)`), or change the token it defaults to.

Size is not an instance change. Buttons and toggles have the default size and `icon`, and fields have one size. There is no small size, and a control in a row of others keeps the default. Never shrink or grow one control with hooks or utilities. A control that needs another size gets a size variant: a new `data-button-size` (and `data-toggle-size`) value. Ask the user where it lives: in the kit's stylesheets (the global primitives) or in the project's theme overrides. That value is the one `data-*` value you may add, and only once the user has named it and picked its scope.

## Layout and typography

- `data-ui="layout"` (or `<ui-layout>`) makes the element a band grid. Children default to the `xl` band. Space the children with `--gap-y`: `--gap` also opens gaps between the band columns, and the page overflows. Change the default with `data-layout-size="md"`; place one child with `--band: layout-bleed | layout-full | layout-2xl … layout-sm`, responsive with `--band--md: layout-sm`. A layout nested in a layout aligns to the parent's bands.
- Native `h1`–`h6` carry their role automatically. Give any other element a role with `data-font`: `display`, `h1 … h6`, `eyebrow`, or a body size `2xs … 2xl` (`data-font="h3"`). One role per element. A role beats the font of the primitive it sits on (`data-ui="badge" data-font="sm"`). An inline link outside `prose` is `data-ui="link"` (`data-ui="link" data-font="sm"` adds a size). Override one property with a utility (`--font-size`, `--leading`, `--font-weight`); never rebuild a role from utilities.
- `data-ui="prose"` styles rich text inside it. Give a reading column `--max-w: var(--article-lg); --mx: auto`. `data-prose-slot="end"` on a wrapper ends prose for that subtree (a form or widget inside an article), and `data-prose-slot="start"` inside it turns prose back on. Both work only inside `data-ui="prose"`. `data-prose-size="sm"` (compact) or `"lg"` (reading) resizes one article's type and spacing; `--ui-prose-flow` scales only its spacing.

## Navigation

Pages navigate normally by default, with no transition. To animate full loads, add `@view-transition { navigation: auto; }` to the site's own CSS; `_view-transitions.css` styles it. To keep state across pages (a toast stack, a playing video, an open mini-cart), opt in with `<html data-navigation="swap">` on every page that should swap. A navigation between two opted-in pages replaces the whole `<body>` in place, except elements marked `data-navigation-persist="<id>"` that both pages contain: those keep their live DOM, state, and scroll offsets, and their links take `aria-current` from the new page. Nothing else persists, so headers and footers come from the new page unless marked. The window scrolls to the top (or the target) instantly; back and forward restore it.

A region whose content depends on the page, such as a section sidebar, should not persist: add `data-navigation-persist-mode="scroll"` beside its `data-navigation-persist="<id>"`. It renders from the new page and keeps only its scroll offset. Style current-page links with the `current` state (`aria-current="page"`), so a persisted header updates too. On anything that is a button, menu links included, set `--ui-button-bg--current` on the `nav`; an inline `link` takes `--ui-link-text--current`. The `link` slots in a navigation menu's panel aren't buttons, so give those `--bg--current: var(--color-muted)`, without a `--bg` base, which would cover their hover color.

```html
<html data-navigation="swap">
  …
  <body>
    <header>…current-page links render fresh on every page…</header>
    <main>…</main>
    <ui-toaster data-navigation-persist="toaster"></ui-toaster>
  </body>
</html>
```

If the page also runs htmx or a client router, put `data-navigation="off"` on the regions that library drives (the nearest `data-navigation` ancestor wins), and call `Zazz.refresh(element)` after it inserts markup (`htmx.onLoad((el) => Zazz.refresh(el))`). Back and Forward into or out of an entry the page pushed with `history.pushState()`, or to one a script gave `history.state` (htmx's `{ htmx: true }`), are left to the page.

`<ui-debug>` lists the persisted elements on each page and warns about a missing or duplicate id, nested persisted elements, and `data-navigation-persist` on a page without the opt-in. It checks scroll mode the same way, and flags one that sits inside a persisted element, which already keeps its scroll.

## Icons

Icons are [Lucide](https://lucide.dev/icons/)'s, pasted as plain SVG with a 1px stroke at every size:

```html
<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path vector-effect="non-scaling-stroke" d="M20 6 9 17l-5-5" />
</svg>
```

- `vector-effect` goes on every shape, because it doesn't inherit from the `<svg>`.
- An icon next to text, or in a control with an `aria-label`, is `aria-hidden="true"`. One that carries meaning on its own takes `role="img"` and an `aria-label` instead.
- `fill="currentColor"` makes an icon solid (a play button, a saved bookmark). Icons made of dots (`ellipsis`, `grip`) always take it, with no `stroke`, or the dots come out as rings.
- Buttons, toggles, badges, addons, and tree rows size the icon in them. Elsewhere use `--size`.
- One icon per meaning across a site: the same chevron, the same close, the same plus.

Icons that a primitive draws from its CSS (a select's arrow, a checkmark) need no markup. They are `--icon-*` tokens, Lucide with the same 1px stroke. To swap one everywhere it appears, set it on `:root` in your stylesheet:

```css
:root {
  --icon-close: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1' stroke-linecap='round'%3E%3Cpath vector-effect='non-scaling-stroke' d='M6 6l12 12M18 6L6 18'/%3E%3C/svg%3E");
}
```

| Token                  | Lucide icon        | Used for                                             |
| ---------------------- | ------------------ | ---------------------------------------------------- |
| `--icon-check`         | `check`            | checked options and checkboxes, a finished step      |
| `--icon-indeterminate` | `minus`            | an indeterminate checkbox                            |
| `--icon-close`         | `x`                | removing a combobox tag, clearing a search or rating |
| `--icon-picker`        | `chevrons-up-down` | the select, multiselect, and combobox arrows         |
| `--icon-calendar`      | `calendar`         | the date and time picker button (Chrome and Safari)  |
| `--icon-star`          | `star`             | an empty rating star                                 |
| `--icon-star-filled`   | `star`, filled     | a filled rating star                                 |

- Write the SVG with a `viewBox` and no `width` or `height`, and encode `<`, `>`, and `#` as `%3C`, `%3E`, and `%23`.
- Its colors don't matter. It is a mask, so the icon takes the control's own color.
- Set `--icon-star` and `--icon-star-filled` together, to the same shape.
- To change the icon in one primitive, or in one part of a page, set its hook instead, such as `--ui-select-picker-icon-mask`. An `--icon-*` token only takes effect on `:root`.

## Theme

`data-theme="dark"` or `data-theme="light"` on any element (usually `<html>`) forces that scheme for the subtree, and scopes nest; without one, the system setting applies. Color utilities and tokens follow automatically when they use `var(--color-<role>)`.

## Do not

- Write a `class` for styling, or a `<style>` block, to get something the utilities can express.
- Set a utility for a property the primitive owns (a hook or preset covers it), such as `--px` or `--radius` on a button. Use the preset or the hook, and ask whether the change is for one instance or for all of them.
- Invent a `data-*` attribute or a custom property in `style` to style by. A `style` attribute holds only the kit's utilities and `--ui-<identity>-*` hooks; anything else (a token like `--code-border`, a property no utility covers) goes in a BEM-style class (`.block__element--modifier`) with plain CSS in your own stylesheet. `data-*` outside the kit's vocabulary is for your scripts' hooks and state, and the kit never reads `class`.
- Invent tokens: every `var(--…)` must exist in the kit (`src/base/_variables.css`, plus the generated `--shadow-*` tokens in `src/base/_shadows.css` and `--icon-*` tokens in `src/base/_icons.css`).
- Use a retired `data-ui` token: `sr-only`, `pile`, `isolate`, `not-prose`, `truncate`, `spin`, `ping`, `pulse`, `bounce`, `divide-x`, `divide-y`, `container`, `theme-dark`, `theme-light`, or a `text-*` role (`text-sm` is `data-font="sm"`, `text-link` is `data-ui="link"`). The `retired-token` audit rule names each replacement, and `eslint --fix` rewrites a `text-*` one where the element has a single role and no `data-font` yet.
- Give `data-font` anything but one role: `data-font="sm lg"` and `data-font="huge"` style nothing. The `font-role` audit rule lists the roles.
- Use 0.4 syntax: `class="ui-button"`, `data-variant`, `data-slot`, utility classes like `p-md` / `@md:grid-cols-3`, `.container`, `class="dark"`.

## Tools

- **`<ui-debug data-debug-domains="localhost">`** in development warns in the console about unknown utilities, wrong values, tiers without a base, flattened states, scale numbers on hooks, misplaced presets, retired `data-ui` tokens, and form fields with neither `id` nor `name`.
- **Editor**: the Zazz VS Code extension (`packages/vscode`, also for Cursor) shows the `<ui-debug>` audit as you type, completes utilities (only the tiers each takes), values with resolved tokens, identities, presets, and hooks, and adds hover, inlay hints, highlighting, snippets, and page templates. Without it, `editor/zazz.html-data.json` and `editor/zazz.css-data.json` give flat completions (`"html.customData"`, `"css.customData"` in settings).
- **Formatting**: the `zazz/style-format` ESLint rule puts each utility of a multi-utility `style` on its own line, in cascade order (family, then shorthands first, tiers after their base), and normalizes `--px:6` to `--px: 6`. VS Code applies it on save (`source.fixAll.zazz`, from the extension), the commit hook on staged HTML, and `vp run fmt:html` (repo root) on every file; `vp run ready` checks it.
- **`StyleGuard`** (`primitives/style-guard`) restores utilities when legacy scripts overwrite `style`.
