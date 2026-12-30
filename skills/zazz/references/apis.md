# Zazz modern APIs & JS behaviors

Zazz is built on modern web platform features. One polyfill is wired into the page head
(Interest Invokers); everything else is native across the support floor. **Preserve that
polyfill**, prefer the native hook, and author behavior in **HTML** — the JS discovers and
enhances markup; you rarely touch it.

> For how any of these APIs actually work, and for browser-support / fallback decisions, use
> the **`modern-web-guidance`** skill (search → retrieve). Don't reimplement an API by hand.

## 1. Platform APIs and their markup hooks

| API                                   | Used by                                                           | Markup hook                                                                                                                                                                                                                                                                                                        | Polyfill                                |
| ------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| Popover API                           | tooltip, menu, navigation-menu, toaster                           | `popover="auto"` / `popover="hint"` / `popover="manual"` (toaster region — no light dismiss), `popovertarget="<id>"`, `:popover-open`                                                                                                                                                                              | — (native; Baseline 2025)               |
| Invoker Commands                      | dialog, lightbox, toaster, tree, resizable, stepper, number input | `command="show-modal"` / `command="close"` / custom `command="--toast[-variant]"`, `"--tree-expand-all"`, `"--tree-collapse-all"`, `"--resizable-toggle"`, `"--stepper-next"`, `"--stepper-previous"`, `"--number-input-increment"`, `"--number-input-decrement"`, `commandfor="<id>"`                             | — (native; Baseline 2026)               |
| Interest Invokers                     | tooltip, menu, menubar, navigation-menu                           | `interestfor="<id>"` (hover/focus/long-press → hint, wires ARIA)                                                                                                                                                                                                                                                   | **`invokers/interest`** (Chromium-only) |
| CSS Anchor Positioning                | popover/tooltip placement                                         | `data-popover-side`, `data-popover-align` on the `[popover]` (drive `position-area`)                                                                                                                                                                                                                               | `@supports`-gated; UA-centered fallback |
| Native `<dialog>`                     | dialog, sheet, drawer, lightbox                                   | `<dialog>`, `::backdrop`, `closedby="any"` (backdrop dismiss; `dialog-lifecycle.ts` fills it in for Safari before 27.3)                                                                                                                                                                                            | —                                       |
| Native `<details>`                    | accordion, tree                                                   | `<details>`/`<summary>`, `::details-content`, `interpolate-size: allow-keywords` (Safari opens through a grid row instead, when one element follows the `<summary>`; closing snaps there)                                                                                                                          | —                                       |
| View Transitions                      | cross-page nav                                                    | `@view-transition { navigation: auto }` (in the site's own CSS; the kit never enables it, and `var()` can't toggle it), `data-transition-layer="global-header"` / `="global-footer"` (`<main>` is automatic), `document.startViewTransition()`                                                                     | —                                       |
| Navigation API                        | SPA-style nav                                                     | `navigation.js`, opt-in: `<html data-navigation="swap">`, `data-navigation-persist="<id>"` to keep an element, `data-navigation-persist-mode="scroll"` beside it to keep only its scroll, `data-navigation="off"` on a region another library drives; the destination's head stylesheets are added before the swap | falls back to full page load            |
| `light-dark()`                        | theming, dark mode                                                | `data-theme="dark"` / `"light"` on any element pins `color-scheme`; `--color-*` tokens re-resolve                                                                                                                                                                                                                  | —                                       |
| IntersectionObserver                  | scroll reveals                                                    | `[data-reveal]` / `[data-reveal-each]` (via `reveal.js`)                                                                                                                                                                                                                                                           | —                                       |
| `sibling-index()` / `sibling-count()` | reveal stagger delays                                             | `[data-reveal-each]` children compute `--ui-reveal-wait` natively                                                                                                                                                                                                                                                  | — (native; Baseline 2026)               |
| `:user-invalid` / `:has()`            | form validation                                                   | surfaces error state after commit, not while typing                                                                                                                                                                                                                                                                | —                                       |

## 2. Zazz JS behaviors (data-attribute driven)

Configure entirely in markup. Don't edit the kit's scripts (vendored `zazz/` or the package)
unless the task is explicitly about framework internals. Every behavior ships in one ES module,
`index.js` (`dist/zazz.js` on the CDN), loaded with a single
`<script type="module" src="…/index.js">`; its `import` graph orders the rest.
The one bare dependency (`signal-polyfill`) resolves through the head's import map (pinned,
SRI-checked); keep the import map above the module.

### Light-DOM web components

These custom elements augment regular child markup; they do not use shadow DOM or templates,
so the `data-ui`, preset, slot, and utility markup inside them keeps working.

| Element              | Script              | Use for                                                 | Notes                                                                                                                                                                                                                                                                              |
| -------------------- | ------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<ui-carousel>`      | `carousel.js`       | Component carousels and carousel roots                  | The element is the carousel root; put `data-carousel-*` options on it                                                                                                                                                                                                              |
| `<ui-lightbox>`      | `lightbox.js`       | Inline gallery + fullscreen dialog lightbox             | Coordinates gallery/dialog slide state; opening/closing still uses Invoker Commands                                                                                                                                                                                                |
| `<ui-password>`      | `password-group.js` | Password show/hide toggle                               | Wrap `data-ui="password-group"`; optional `data-password-group-label-show` / `-label-hide`; icons swap via ARIA                                                                                                                                                                    |
| `<ui-tabs>`          | `tabs.js`           | Radio-driven tabs with richer keyboard nav              | Enhances the CSS-only radio tabs with orientation-aware arrows, Home/End, and wrap-around                                                                                                                                                                                          |
| `<ui-number-input>`  | `number-input.js`   | Step buttons, large steps, and a format                 | A `control` slot around a native number input, with `data-ui="input-group"` on the element; `decrement` and `increment` slots on the buttons; `data-number-input-format`                                                                                                           |
| `<ui-slider>`        | `slider.js`         | A range with two handles                                | Two range inputs, `data-slider-slot="start"` and `"end"`, each with its own `name` and `aria-label`                                                                                                                                                                                |
| `<ui-color-picker>`  | `color-picker.js`   | A color field with an area, sliders, and theme swatches | A text input in the `input` slot holds the value; around it an `area`, `slider` range inputs, and a `<ui-autocomplete data-autocomplete-filter="typing">` named "Swatches"                                                                                                         |
| `<ui-menu>`          | `menu.js`           | A menu from a button                                    | Arrow keys in every menu; `data-menu-pattern="actions"` adds the ARIA menu roles, letters, and close on use                                                                                                                                                                        |
| `<ui-context-menu>`  | `context-menu.js`   | A menu at the pointer                                   | `data-context-menu-slot="trigger"` on each row or area, and one `data-menu-slot="popover"` panel as a direct child                                                                                                                                                                 |
| `<ui-stepper>`       | `stepper.js`        | A form split into steps                                 | One `<form>` around it; `href="#id"` on each trigger names its panel; `previous`, `next`, and `submit` slots                                                                                                                                                                       |
| `<ui-codearea>`      | `codearea.js`       | Code to copy, or a textarea to write it in              | Copies the text of its `pre`, else its textarea's value; `idle` and `copied` slots in the button                                                                                                                                                                                   |
| `<ui-embed>`         | `embed.js`          | An iframe that loads on request, or a video player      | `cover` link plus `data-embed-src` on the iframe                                                                                                                                                                                                                                   |
| `<ui-toaster>`       | `toaster.js`        | Stacked toast notifications (top layer)                 | Needs `popover="manual"`; fire via `command="--toast"` on any button (content from `data-toaster-title`, `-description`, `-variant`, `-duration`, `-close-button`) or `window.Toaster.toast()/success()/…`. Toasts swipe to dismiss (finger or mouse); timers pause during a swipe |
| `<ui-drawer-indent>` | `drawer.js`         | A page wrapper that scales back behind an open drawer   | Not a registered element: the script finds it (or `data-ui="drawer-indent"`) by selector. Wrap the page content, not the drawers. `position: fixed` children move with the page while it is indented                                                                               |

Custom elements are `display: inline` by default, so their component
styles define the needed block/flex display.

Behavior that isn't in the markup:

- `<ui-slider>`: the script draws the fill between the two handles and stops them crossing. Without it both still work with the keyboard and submit.
- `<ui-codearea>`: the copy button stays hidden without the script or off HTTPS. `data-ui="codearea"` has the styles alone.
- `<ui-embed>`: with a `cover` link and `data-embed-src` on the iframe, nothing loads from the other site until the cover is pressed. Around a `<video controls>`, a `controls` slot replaces the browser's controls: icon buttons for `play`, `pip`, and `fullscreen`, icon toggles for `mute` and `captions`, a range input for `seek`, and text for `time` and `remaining`.
- `<ui-combobox>`: `required` on the visible input follows the selection; change it from a script with the element's `required` property.

### Reveal — `reveal.js` (`window.Reveal`)

Put `data-reveal` on a single element, or `data-reveal-each` on a parent to stagger its
**direct children**. The animation plays once when the element enters the viewport (the script
writes `data-reveal-state="in-view"`).

| Attribute                          | Values / unit                                                             | Notes                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `data-reveal` / `data-reveal-each` | `slide-up` `slide-down` `slide-left` `slide-right` `fade` `grow` `shrink` | single vs. stagger-group                                                                |
| `data-reveal-duration`             | ms                                                                        | default: `--ui-reveal-global-duration`, 1000ms                                          |
| `data-reveal-wait`                 | ms or a CSS time (`0.1s`)                                                 | base delay before start (default 0)                                                     |
| `data-reveal-step`                 | ms or a CSS time (`0.1s`)                                                 | stagger between children (group only; default `--ui-reveal-global-stagger-step`, 120ms) |
| `data-reveal-ease`                 | CSS timing function                                                       | default: `--default-transition-timing-function`                                         |
| `data-reveal-distance`             | CSS length                                                                | slide travel (default `2rem`)                                                           |
| `data-reveal-scale`                | number                                                                    | grow/shrink factor (defaults grow 0.97, shrink 1.03)                                    |
| `data-reveal-order`                | `reversed`                                                                | reverse stagger order (group only)                                                      |
| `data-reveal-margin`               | rootMargin                                                                | IntersectionObserver margin (default `0px`)                                             |
| `data-reveal-threshold`            | 0–1                                                                       | visibility to trigger (default 0.2)                                                     |

**Reveal owns `transition-*` on the element it's set on.** It drives the animation through
`transition-duration`, `-delay` (the stagger), `-property`, and `-timing-function`, so don't
put a `--transition` utility on the same element — they'd compete for those properties and break
the stagger. When an element also needs its own transition (a `--border-color--hover` state, for
example), wrap it: put the reveal on an outer `div` and keep `--transition` on the inner element.

```html
<!-- ✅ outer div reveals; inner card keeps its own hover transition -->
<div data-reveal-each="slide-up">
  <div>
    <a
      data-ui="card"
      href="…"
      style="
        --transition: var(--default-transition);
        --border-width: 1px;
        --border-color: var(--color-border);
        --border-color--hover: var(--color-primary);
      "
      >…</a
    >
  </div>
</div>

<!-- ❌ same element does both — `--transition` wipes out reveal's stagger delay -->
<a data-ui="card" data-reveal="slide-up" href="…" style="--transition: var(--default-transition)"
  >…</a
>
```

### Carousel — `carousel.js` (`window.Carousel`)

A native scroll-snap carousel with no dependency: the viewport is a real scroll container, so
touch, trackpad, and wheel scroll it natively and it still scrolls without JavaScript. The
script adds mouse drag, loop, controls, thumbnails, autoplay, and state.

The root is `<ui-carousel>` (or `data-ui="carousel"`); put config on that element. Mark up
child roles as slots: `data-carousel-slot="<role>"`. A lightbox element doubles as a carousel
role by carrying both slot attributes (`data-lightbox-slot="target" data-carousel-slot="slide"`).

**Role slots:** `viewport` (required) · `container` · `slide` · `prev` · `next` · `dots` ·
`dot` (template, cloned per snap) · `pause` (a button for autoplay and auto-scroll, with `playing`
and `paused` child slots; hidden without a plugin).

**Thumbnails:** `data-carousel-dots-variant="thumbnails"` on `dots`: one dot per slide, with the
slide's picture. Write one empty `dot` button to have it cloned, or write them all. Put a `viewport`
and `container` inside `dots` when the strip should scroll. A slide's
`data-carousel-thumbnail-src` sets its picture; else its first image is used.

**Slides in view:** `--ui-carousel-slides: 1.2; --ui-carousel-slides--md: 3` on the root, gap
included. Give every carousel that moves by itself a `pause` button.

**Config on the carousel root:**

| Attribute                                            | Example                               | Purpose                                                            |
| ---------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| `data-carousel-loop`                                 | `"true"`                              | wrap from the last slide to the first (needs three slides)         |
| `data-carousel-align`                                | `"center"`                            | where slides rest: `start` (default), `center`, `end`              |
| `data-carousel-axis`                                 | `"y"`                                 | vertical track; give the viewport a height                         |
| `data-carousel-draggable`                            | `"false"`                             | turn mouse dragging off (touch still scrolls)                      |
| `data-carousel-snap`                                 | `"free"`                              | free scrolling with momentum, no snapping (default `slide`)        |
| `data-carousel-skip-snaps`                           | `"true"`                              | a mouse flick may pass several snaps (default: one)                |
| `data-carousel-start-snap`                           | `"2"`                                 | index to start on                                                  |
| `data-carousel-keyboard`                             | `"false"`                             | leave the arrow keys to native scrolling                           |
| `data-carousel-plugins`                              | `"autoplay"` or `"auto-scroll"`       | timed steps, or continuous scrolling                               |
| `data-carousel-autoplay-*`                           | `data-carousel-autoplay-delay="3000"` | `delay` (ms), `stop-on-last-snap`                                  |
| `data-carousel-auto-scroll-*`                        | `data-carousel-auto-scroll-speed="2"` | `speed` (px per frame), `start-delay` (ms), `direction="backward"` |
| `data-carousel-dots-*` (on scrolling thumbnails)     | `data-carousel-dots-axis="y"`         | the same options for the strip (default: `snap="free"`)            |
| `data-carousel-start` (on a trigger w/ `commandfor`) | `data-carousel-start="2"`             | open a dialog carousel at slide N                                  |

Right to left needs no option: the track follows the inherited `dir`. Arrow keys step the
focused carousel (Left/Right, mirrored in RTL; Up/Down when vertical).

A drag, a scroll, slide focus, Prev/Next, the dots, and the arrow keys stop autoplay and auto-scroll. Add `data-carousel-autoplay-stop-on-interaction="false"` to keep it running: a drag or focus holds it and resumes after, and a manual step restarts its delay. `…-play-on-init="false"` leaves it stopped until `play()`; `…-stop-on-mouse-enter="true"` pauses on hover. Both pause while the carousel is off screen or the tab is hidden, and auto-scroll does not start on its own under reduced motion.

Script-managed (don't set by hand): `data-carousel-init`,
`data-carousel-start-index`, and `data-carousel-state` (`active` on the current dot;
`in-view` and `snapped` on slides; `dragging` on the viewport; `playing` on the root). The root
dispatches `zazz:carousel-select` (`detail.index`). The script stores its API on the root as
`_carousel` (`<ui-carousel>.api`): `goTo(index, instant?)`, `goToSlide(index, instant?)`, `goToNext()`, `goToPrev()`,
`selectedSnap()`, `selectedSlide()`, `play()`, `stop()`, `isPlaying()`. `<ui-carousel>` initializes on connect,
defers while inside a closed `<dialog>`, and tears down on disconnect.

### Lightbox — `lightbox.js`

`<ui-lightbox>` wraps any layout. Every `data-lightbox-slot="trigger"` in it (a
`<button type="button">` or an `<a href>`) opens its target in the stage, a
`<dialog data-ui="dialog" data-lightbox-slot="stage" data-dialog-size="bleed" aria-label="…">` that is
also inside. The script opens it; `command` is not needed.

A trigger's target, first match wins:

1. `data-lightbox-target-id="<id>"`: a `data-lightbox-slot="target"` in the stage
2. `data-lightbox-target-src="<url>"`: an image or a video to load. `data-lightbox-target-type="image"`
   or `"video"` settles a URL with no file extension
3. its own `<img>` or `<picture>`, at full size
4. an inert copy of the trigger

- **Gallery:** put a `<ui-carousel>` with an empty `container` in the stage. Targets become its slides,
  in the triggers' order. Add `prev`, `next`, and thumbnails, each with its lightbox and carousel slot.
- **One item:** leave the carousel out. The stage's `data-dialog-slot="content"` can be empty.
- **Name** each trigger's image with `alt`: it names the target too.
- Don't set `data-lightbox-state`; the script does.

Coming from 0.17 or older: `references/lightbox-upgrade.md`.

### Drawer — `drawer.js`

A drawer is a native modal `<dialog>`, opened and closed like a dialog (`command="show-modal"`,
`command="close"`, Esc, `closedby="any"`). The script binds it when it opens; there is nothing
to initialize. `data-ui="drawer"` is a bottom sheet everywhere, with
`data-drawer-slot="handle | content | header | body | footer | close"`.
`data-ui="dialog drawer"` stays a dialog (with dialog slots) and becomes a drawer below the
`sm` band on a touch screen.

- Dragging down past a quarter of its height, or a quick flick, dismisses it through
  `requestClose()` (`cancel` and `close` fire as for Esc). Scrolling content scrolls first; the
  handle always drags. Form fields, selected text, and anything inside
  `[data-draggable="false"]` never start a drag.
- `data-drawer-snap="12rem 0.5 1"`: resting heights, smallest first (a share of the full
  height up to `1`, or a `px`/`rem` length). It opens at the first; a flick moves one stop, a
  very fast one jumps to the end unless `data-drawer-snap-behavior="sequential"` is set. Make the handle a
  `<button>` so the keyboard can step through stops. Each change fires `zazz:drawer-snap`
  (`detail.index`, `detail.value` in px); `data-drawer-state` carries `expanded` at the top
  stop; `snapDrawer(dialog, index)` (an export of `drawer.js`) moves it from script.
- A drawer opened over another scales the one behind back. The software keyboard is handled:
  nothing to author. On a touch screen a drawer with a text field, a select, or a picker input focuses itself on open, so the
  keyboard stays down; put `autofocus` on a field to focus it anyway.

`data-draggable="false"` works for the other drags too: on `<ui-toaster>` its toasts cannot be swiped away, and inside a carousel slide a mouse press does not drag the track.

### Tree — `tree.js`

Branches open and close without it. It adds the ARIA tree view's keys: Up, Down, Home, and End
between visible rows, without changing a radio; typing a name to reach its row; Right to open, then
reach the row's actions or first child; Left to go back, close, or move to the parent; `*` to open
every branch at the row's level; Enter to select a radio or checkbox row without submitting. Space
is the browser's. In a tree of checkboxes, Shift+Down and Shift+Up toggle the next or previous,
Shift+Space selects a range, Ctrl+Shift+Home and End select to an end, and Ctrl+A (Cmd+A on a Mac)
selects or clears all: visible, enabled checkboxes only, each firing `change`. After an in-page
navigation that keeps the tree, it opens the branches around the new current page.
Expand all skips a `<details>` with a `name`. Module exports: `expandTree(tree)`,
`collapseTree(tree)`, `revealTreeItem(item)`. For lazy children, listen for the native `toggle`
event on the `<details>`.

### Resizable: `resizable.js`

The layout, limits, and collapsed panels are CSS. The script adds dragging, the ARIA window
splitter's keys (arrows 10px, Shift and an arrow 50px, Home, End, Enter to collapse or restore),
Escape during a drag, and a double-click that resets. `command="--resizable-toggle"`,
`"--resizable-collapse"`, and `"--resizable-expand"` with `commandfor="<panel id>"` work from
any button, and it keeps `aria-expanded` right. Every collapsible panel needs such a button, for
people who can't drag.
`data-resizable-persist="<name>"` on the group saves sizes; each panel needs an `id`. To restore
them before first paint, use `buildHead({ resizable: true })` on a static page, or
`data-resizable-persist-storage="cookie"` with `parseLayout()` and `layoutStyle()` from
`resizable-layout.js` on a server.
Events on the group: `zazz:resizable-resize` (each frame) and `zazz:resizable-change` (when it is
over). Methods: `collapse(id)`, `expand(id)`, `resize(id, "20rem")`, `reset()`, `getLayout()`,
`setLayout(layout)`. In CSS, `--ui-resizable-size` is a panel's own size and
`--ui-resizable-<panel id>-size` is readable across the group, both in px and written by the script.
Around a whole app, set `data-resizable-publish="off"` unless something reads the group's.

### Sidebar: `sidebar.js`

The column, the rail, and the sheet are CSS, and the trigger (`commandfor="<sidebar id>"
command="toggle-popover"`) opens the sheet with no script. The script makes the same button
collapse the column, keeps `aria-expanded` right, makes the page `inert` under the sheet, returns
focus, closes the sheet on a link, and adds the rail's tooltips. Saving is resizable's:
`data-resizable-persist` on the layout. Exports: `toggleSidebar(sidebar)` and
`sidebarMode(sidebar)` (`"column"` or `"sheet"`). In CSS, ask
`@container style(--ui-sidebar-mode: sheet)`. Events: `zazz:resizable-change` for the column, and
the native `toggle` on the sidebar for the sheet.

### Stepper: `stepper.js`

Which panel and buttons show is CSS, from `aria-current="step"`, so nothing moves when the script
arrives. The script checks the current panel's fields on Next (red borders and field errors on that
panel only), keeps `aria-disabled` on the steps out of reach, and moves focus to the new panel. Enter
in a field is Next until the last step. A submit with an invalid field in a hidden panel opens it.
`zazz:stepper-change` (`detail: { from, to }`, panel ids) fires before a move a person starts, once
the fields pass. For a check on the server, cancel it, wait, and call `next()`: the methods
(`next()`, `previous()`, `goTo(id)`) check nothing and fire no event. `current` is the open panel's
id. `command="--stepper-next"` and `"--stepper-previous"` with `commandfor="<stepper id>"` work from
any button. Each step that needs its own URL is a page of its own, with the script-free `<nav>`.

### Number input: `number-input.js`

The native input stays the form control. `input` and `change` fire on it for keys, buttons, and
commands; a held button fires `change` once, at the end. Setting `input.value` fires nothing and
leaves the formatted copy stale, so set the element's `value` (a number or `null`), or call
`refresh()`. `increment({ large })` and `decrement({ large })` fire both events.
`command="--number-input-increment"` and `"--number-input-decrement"` need `commandfor="<the
element's id>"`. Exports: `parseNumber(text, locale)` and `formatValue(value, locale, options)`.

### Menu and context menu: `menu.js`, `context-menu.js`

An item is a link, a button, or a checkbox or radio in a `<label data-ui="button">`. Listen for its
native `click`, or `change` on an input: there is no select event. In a menu of actions, using an item
closes the menu, except a checkable one; `data-menu-select-behavior="close"` or `"persist"` on the item
decides otherwise. The script writes `role="menu"` and the rest, so leave them out.
On `<ui-context-menu>`, `trigger` is the row the menu is or was last open for, and it is still set when
an item's click handler runs. `zazz:context-menu-open` (`detail: { trigger, target, source }`) fires on
the trigger before the panel shows: change the items there, or cancel it to keep the menu closed.
`openAt(trigger, { x, y })` and `close()` do it from a script. The browser's own menu stays over fields,
links, and selected text; `data-context-menu-native="none"` takes those over too.

### Color picker: `color-picker.js`

The text input in the `input` slot is the form control, and `input` and `change` fire on it alone: a
drag fires `input` for each move and `change` once at the end. The value is any CSS color or a
`var()`. Setting `input.value` redraws nothing, so set the element's `value` (a color or a swatch's
name; no events), and read the last valid value from it. Text that isn't a color makes the input
invalid, and `change` still fires, so check `event.target.validity.valid` before saving.
A swatch stores `var(--color-primary)`, which follows the theme. To save a color outside the site, set
`data-color-picker-swatch-value="color"`. In CSS, `--ui-color-picker-color` on the picker is the
current color. Load `autocomplete.js` too, for the list. Check the value again on the server.

### Helpers and app glue

- **`utils.js` (`window.Utils`)** — `parseValue` and `parseDataAttributes(node, "data-carousel-")`
  convert kebab-case `data-*` to a typed options object. It runs only on elements carrying the
  identity, so a third-party `data-carousel-*` attribute elsewhere is ignored.
- **`navigation.js`** — opt-in with `<html data-navigation="swap">`: swaps the whole
  `<body>` between opted-in pages, keeps only `data-navigation-persist="<id>"` elements (with their
  scroll offsets; their links take `aria-current` from the new page), carries the scroll offset
  of the ones that add `data-navigation-persist-mode="scroll"` and are rendered fresh (a section sidebar), runs a View
  Transition, and refreshes Reveal and carousels (see `AUTHORING.md`, Navigation). App-level only. Custom elements initialize themselves when connected, so SPA swaps
  do not need a separate init call for them. With htmx or a client router on the page, put `data-navigation="off"`
  on the regions it drives and call `Zazz.refresh(element)` (`window.Zazz`) after it inserts markup.
  Entries the page pushes with `history.pushState()` belong to the page, Back and Forward included.

## 3. The page head's one polyfill (keep it)

`invokers/interest` — Interest Invokers (`interestfor`) only. It is the kit's sole polyfill
because `interestfor` is the sole API below the browser-support floor that a polyfill can
cover (Chromium 142+; no Firefox or Safari). Do **not** swap it for `invokers/compatible`:
that build ships `command`/`commandfor` — native everywhere the kit supports — and contains
no `interestfor` at all.

The Popover API and Invoker Commands were polyfilled through 0.3.x and are not any more; they
are native across the support floor. Anchor positioning is below the floor but `@supports`-gated
rather than polyfilled. Copy the exact tags and SRI hashes from the
CLI's `zazz/head.html` or `https://zazz.sh/docs/install/installation/`; don't write them by hand.
