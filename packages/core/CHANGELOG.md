Notable changes to `@zazz-ui/core`, grouped by primitive or base scope under each version. The grouping is load-bearing: the `zazz-ui` CLI's `update` and `diff` print only the slice that touches the files you've vendored. Breaking entries are flagged **BREAKING** with a one-line migration note. During 0.x, a minor bump means at least one breaking entry (ADR-0010 has the full definition of "breaking").

## 0.18.0 (2026-12-30)

### accordion

- Opening animates in Safari too, for any `<details>` whose content after the `<summary>` is one element, inside an accordion or not. It jumped open there. Closing still jumps.
- `will-change` is gone from `::details-content`, so open content is no longer its own stacking context or the containing block of `position: fixed` children.

### autocomplete

- New `data-autocomplete-filter="typing"`, for a field that holds a value and isn't a search. The list opens with every item on focus, a click, or an arrow key, and only what the user types filters it. The list closes when nothing matches and there is no `empty` slot, and Escape never empties the field.
- Fix: a `readonly` field opened its list and took a pick.

### base

- **BREAKING**: hooks no longer take scale numbers; only style utilities do. A number on a hook that holds a length (`--ui-button-px: 2`, `--ui-card-radius: 2.5`) is now dropped. Some hooks already dropped it: `--ui-table-cell-py: 4` removed the padding. Migration: run `npx zazz-ui codemod hook-lengths`, or write `var(--space-xs)` or `calc(var(--spacing) * 3)` by hand. Hooks that are plain numbers, such as `--ui-carousel-slides`, are unchanged.
- New `--icon-*` tokens, in the new `base/_icons.css`, for the icons primitives draw from CSS: `--icon-check`, `--icon-indeterminate`, `--icon-close`, `--icon-picker`, `--icon-calendar`, `--icon-star`, and `--icon-star-filled`. Set one on `:root` to swap that icon in every primitive. The `--ui-*-mask` hooks still work and default to these. If you link the base files one by one, add `_icons.css` after `_shadows.css`; without it these icons are solid squares.
- These icons are Lucide's, with a 1px stroke at every size. The select, multiselect, and combobox arrows, the option checkmark, the tag remove and search clear buttons, and the date picker's calendar change slightly. The checkbox's check and dash, and the check on a finished step, are thinner: they were about 2px with square ends.
- New `--shadow-intensity`, `--shadow-blur`, and `--shadow-distance` utilities: multipliers on the alpha, blur, and offset of every `--shadow-*` token and `--elevation`, for an element and its subtree (`--shadow: var(--shadow-lg); --shadow-intensity: 2`). Each replaces the page's `--default-shadow-*` value there, and none takes tiers. A box-shadow you write out in `--shadow` is not scaled.
- The fallback for a policy that blocks `style` attributes does nothing in Firefox, which empties a blocked attribute. It always did; the [security page](https://zazz.sh/docs/install/security/) now says so. Allow the attribute with `style-src-attr 'unsafe-inline'`.

### base/colors

- New roles for sidebars: `--color-sidebar`, `--color-sidebar-foreground`, `--color-sidebar-primary`, `--color-sidebar-primary-foreground`, `--color-sidebar-accent`, `--color-sidebar-accent-foreground`, `--color-sidebar-border`, and `--color-sidebar-ring`.

### carousel

- **BREAKING** The `thumbs` slot is gone. Thumbnails are a variant of the dots: `data-carousel-slot="thumbs"` is now `data-carousel-slot="dots" data-carousel-dots-variant="thumbnails"`, each `slide` in it is a `dot`, and `data-carousel-thumbs-*` is `data-carousel-dots-*`. Run `npx zazz-ui codemod lightbox`.
- **BREAKING** Slides have space between them by default: `--ui-carousel-gap` is `var(--space-sm)`, not `0px`. A slide at rest still fills the viewport, also when the gap is set on `:root`, which used to shrink it. If your slides carry their own spacing, or a `--basis` that adds up to 100% (`50%`), set `--ui-carousel-gap: 0px`, or replace the basis with `--ui-carousel-slides`.
- Thumbnails need no lightbox. Write each `dot`, or one empty `dot` that is cloned per slide and filled with the slide's image (or its `data-carousel-thumbnail-src`). A `viewport` and `container` inside make the strip scroll; without them it is a row.
- New `--ui-carousel-thumbnail-*` hooks set their columns, size, gap, aspect ratio, corners, border, and opacity.
- Each cloned dot has its own name: the template's `aria-label` and a number ("Go to slide 3"). They all had the same one. The current dot has `aria-current="true"`.
- New in the API: `goToSlide(index, instant?)` and `selectedSlide()`, which count slides where `goTo()` and `selectedSnap()` count snaps, and `Carousel.destroyRoot(root)`.
- Fix: a dialog's carousel that had been opened before could open at the first slide instead of the one asked for.
- Fix: a looped carousel whose images have no `width` and `height` could start at the wrong slide, because it had no height until they loaded.
- Fix: a mouse drag past the last slide could leave the carousel resting between slides, where the next drags did nothing. The pull past the end now shows, and springs back.
- Fix: a looped carousel could jump to another slide after a drag, and quick drags in a row ran out of slides. A looped track now has no end to drag into.
- Fix: a drag that caught the track on its way to a slide counted from the slide it had left, so quick drags could get lost. Each flick now moves on from the slide the track was going to.
- Fix: a resize could select the neighbor of the current slide, or leave a looped carousel on another slide without a `zazz:carousel-select`. A resize now keeps the current slide.
- Fix: in Firefox, a dialog's carousel or a lightbox that reopened at its first slide moved to the slide it last showed.

### color-picker

- New primitive. `<ui-color-picker>` puts a two-way area, sliders, and a list of your theme's colors around one text input, which holds the value and submits, resets, and validates natively. It takes any CSS color, `rebeccapurple` included, and without JavaScript it is a plain text field.
- The Swatches list is an autocomplete. An item named `primary` paints and stores `var(--color-primary)`, or its current color with `data-color-picker-swatch-value="color"`. A stored variable follows dark mode.
- `data-color-picker-space` is `oklch`, `hsl`, `hsv`, or `srgb`, `data-color-picker-format` is `oklch`, `hsl`, `srgb`, or `hex`, and `data-color-picker-gamut="p3"` allows wider colors. `data-color-picker-channel` puts any channel on any part.
- Hue stays when a color turns gray or black, and chroma comes back after a trip around the hue slider.
- Optional parts: number inputs for channels, `preset` buttons, and an `eye-dropper` button that shows where the browser has one. `value` is on the element, and `--ui-color-picker-color` is the current color for your CSS.

### combobox

- Fix: a `readonly` field opened its list, took a pick, and let go of its tags.

### command

- Fix: a `readonly` input took a pick.

### context-menu

- New primitive. `<ui-context-menu>` opens a menu at the pointer on a right click or a long press, and at the focused element from the Menu key or Shift+F10. One panel serves every `data-context-menu-slot="trigger"` in it, so a table needs one menu, and a visible button opens the same panel with `popovertarget`.
- `zazz:context-menu-open` fires before it shows, with the trigger, the target, and what opened it, so you can change the items first. The element's `trigger` says which row an action is for, and `openAt()` and `close()` run it from a script.
- The browser keeps its own menu over fields, links, and selected text. `data-context-menu-native` changes that.

### debug

- New `menu` rule in `<ui-debug>`, the ESLint plugin, and the editor. It finds a context menu with no panel or no name, and a field in a menu of actions, where the arrow keys skip it.
- New `lightbox` rule in `<ui-debug>`, the ESLint plugin, and the editor. It names what replaces each old lightbox slot and the carousel's `thumbs`, and finds a target id that isn't in the stage, a trigger a keyboard can't press, a trigger with no lightbox or no stage, and a stage with no name.
- New `hook-number` rule in `<ui-debug>`, the ESLint plugin, and the editor. It finds a scale number on a hook that holds a length and names the length to write. `<ui-debug>` checks the page's stylesheets too, and ESLint and the editor can fix it.
- New `sidebar` rule in `<ui-debug>`, the ESLint plugin, and the editor. It finds a sidebar with no `popover`, no name, no layout, or no close button, and a row with no icon in a sidebar that collapses to icons.
- New `resizable` rule in `<ui-debug>`, the ESLint plugin, and the editor. It finds a handle with no name or with a button in it, a saved panel with no `id`, a saved name used twice, and a group where no panel takes the space left over.

### drawer

- A drag that starts with a small sideways wobble, up to 6px, is no longer dropped. The carousel's mouse drag has the same fix.

### embed

- New `data-embed-slot="controls"` around a `<video controls>`: a bar of icon buttons, icon toggles, and a range input that play, mute, seek, show captions, and open picture in picture and fullscreen. Without JavaScript the browser's controls stay.
- New `icon` and `caption` slots in the cover, for a play badge and a title over the image.
- `--ui-embed-overlay-*`, `--ui-embed-icon-size`, `--ui-embed-caption-*`, and `--ui-embed-controls-*` set their look.
- The example shows a poster, and one press starts the video.

### input-group

- Fix: in the examples, a screen reader read the buttons and addon text as part of the field's name ("Search Submit search"). The input now takes its name from the field's label with `aria-labelledby`. Do the same in your own markup where a `<label data-ui="input-group">` sits under a field label.
- The shell publishes which edges the input pads itself, so the number input's display can line up with it. Nothing looks different.

### layout

- The example spaces its children with `--gap-y`. Its `--gap` also opened gaps between the band columns, so it overflowed.

### lightbox

- **BREAKING** `<ui-lightbox>` wraps any layout: a grid, an article, a carousel. Each `data-lightbox-slot="trigger"` inside opens its target in the `stage`, the `<dialog>`. The slots `dialog`, `gallery`, `slide`, `thumbs`, `thumb`, `thumb-content`, `thumbs-prev`, and `thumbs-next` are gone, and `stage` is the dialog instead of the page's carousel. Run `npx zazz-ui codemod lightbox`, then see [Upgrading a lightbox](https://zazz.sh/docs/concepts/upgrading-lightbox/).
- **BREAKING** The page's images are no longer cropped to 3:2, and `--ui-lightbox-aspect` and `--ui-lightbox-object-fit` are gone. Put `--aspect: 3 / 2; --object-fit: cover` on the images.
- **BREAKING** `--ui-lightbox-thumb-*` is now `--ui-carousel-thumbnail-*` (`-opacity--active` is `-opacity--current`), and `--ui-lightbox-slide-*` is `--ui-lightbox-target-*`.
- A trigger needs no second copy of its image. It names a target in the stage (`data-lightbox-target-id`) or a file to load (`data-lightbox-target-src`, an image or a video), or its own image is shown. With no image, the stage shows a copy of the trigger with nothing in it to press.
- The script opens the stage, so `command` and `commandfor` are optional, and a trigger can be a link. Triggers added later work.
- With one target the stage hides its arrows and thumbnails. For a single picture it needs no carousel at all.
- On close, only a carousel that holds the triggers moves. Focus returns to a trigger without scrolling the page. Videos pause when you leave them.

### menu

- New `data-menu-pattern="actions"` on `<ui-menu>`, for a menu where every item is an action or a choice. It has the ARIA menu roles, letter keys, and Tab to leave, and using an item closes it. `data-menu-select-behavior` (`close` or `persist`) on an item changes that. Without the attribute a menu works as it did.
- New item types: checkboxes and radios in a `<label data-ui="button">`, shortcuts in a `<kbd>`, and `group` and `label` slots for labeled sets. Text lines up in every row, whether it starts with an icon, a checkbox, or a radio. `--ui-menu-label-p` pads the label.
- New submenus: a `<ui-menu>` in an item opens beside it, or below it on a phone. ArrowRight opens one and ArrowLeft goes back. In a menu of actions the mouse opens it too, and can cross other items on its way there. The button of a `<ui-menu>` that was already nested is now one of the outer menu's arrow-key items.
- Fix: Escape in a nested menu, or in a menu inside another popover, left focus on an item nobody could see. It goes back to the menu's button.
- Fix: the examples had an `<hr>` directly in `<menu>`, which only allows `<li>`. If you copied one, wrap it: `<li><hr data-ui="separator" /></li>`. The menubar's had the same mistake.

### mobile-menu

- **BREAKING** The mobile menu is a sidebar that is always a sheet and fills the screen. It is a popover, not a `<dialog>`, and its rows are a tree. The old markup still opens and closes full-screen, but its layout is broken: the header stacks and the footer leaves the bottom. `<ui-debug>`, the lint rule, and the editor name what to change:
  - `<dialog data-ui="dialog mobile-menu" data-dialog-size="bleed" closedby="any">` is `<div data-ui="sidebar mobile-menu" popover="auto" role="dialog" aria-modal="true" aria-label="Menu">`.
  - `command="show-modal"` is `command="toggle-popover"`, and `command="close"` is `data-sidebar-slot="close" command="hide-popover"`. In a script, `showModal()` is `showPopover()` and `close()` is `hidePopover()`.
  - Remove the `viewport` element. `data-mobile-menu-slot="header"`, `"body"`, and `"footer"` are `data-sidebar-slot="header"`, `"content"`, and `"footer"`, as direct children of the menu.
  - Write the rows as `<ul data-ui="tree" role="list">`. There is no codemod, because accordion rows can't be converted reliably.
- **BREAKING** `--ui-mobile-menu-nested-accordion-pl` is gone. Set `--ui-tree-group-pl` on the tree. The other hooks keep their names, and `--ui-dialog-*` hooks set on a menu are now `--ui-sidebar-*` and `--ui-sheet-transition-*`.
- The menu always slides in from the start edge; it used to fade unless you asked for `slide-right`. With `data-mobile-menu-animation="slide-right"` what is in it follows it in. `data-sidebar-side="right"` brings it from the other side.
- A press on a link closes it. This, the inert page, and moving focus need `sidebar.js`. Without a script it opens and closes, but Tab can reach the page behind it.
- The header's title is in line with the rows: `--ui-mobile-menu-header-px` starts `--ui-tree-row-px` further in than `--ui-mobile-menu-body-px`.

### number-input

- New primitive. `<ui-number-input data-ui="input-group">` adds decrement and increment buttons to a native `<input type="number">`: one on each side, both at the end, or stacked with `data-number-input-variant="stacked"`. Hold one to repeat.
- `data-number-input-format` shows the number as a currency, a percent, a unit, or a grouped decimal at rest, and the plain number while editing. Attributes named after the other `Intl.NumberFormat` options set the rest. The form always sends the plain number.
- Shift with an arrow and Page Up or Down take a large step, Home and End go to `min` and `max`, and Alt takes a small step with `step="any"`.
- Typing and pasting follow the locale: with `lang="de"`, `12,75` is 12.75 and `1.234,50 €` pastes as 1234.50.
- `value`, `increment()`, `decrement()`, and `refresh()` are on the element, and `command="--number-input-increment"` and `"--number-input-decrement"` work from any button. Without JavaScript it is a plain number field.

### popover

- Fix: a popover without its own width could be wider than a phone. It was cut off at the edge of the screen, and in Firefox it could open entirely off it. `--ui-popover-min-w` now stops at the width of the viewport.
- A popover that fits on neither side of its trigger now opens centered below or above it. `--ui-popover-position-try-fallbacks` has two more positions, `block-end span-all` and `block-start span-all`.

### resizable

- New primitive. `<ui-resizable>` puts panels side by side or stacked, with a handle between them to drag. A panel's size and limits are the utilities `--flex`, `--min-w`, and `--max-w`, so the layout is right before the script runs, and without it.
- Panels collapse (`data-resizable-collapsible`, with an optional rail), snap (`data-resizable-snap`), lock (`data-resizable-disabled`), hide with `hidden`, and nest. `command="--resizable-toggle"`, `"--resizable-collapse"`, and `"--resizable-expand"` work from any button.
- The keys are the ARIA window splitter's: arrows, Home, End, and Enter, and Shift with an arrow for a larger step.
- `data-resizable-persist` saves the sizes in local storage or a cookie. `buildHead({ resizable: true })` adds an inline script that restores them before first paint, and `resizable-layout.js` has `parseLayout()` and `layoutStyle()` for a server.
- Each panel's size is in `--ui-resizable-size`, and in `--ui-resizable-<panel id>-size` on the group. `zazz:resizable-resize` and `zazz:resizable-change` report it to a script.

### primitives

- The icons in the example fragments are [Lucide](https://lucide.dev)'s, replacing three other sets. Each is plain SVG with a 1px stroke at every size (`stroke-width="1"`, and `vector-effect="non-scaling-stroke"` on each shape), and is hidden from assistive technology unless it has a name. Your own icons look as they did.
- `src/LICENSE-lucide.txt` is Lucide's license.

### rating

- New primitive. `<fieldset data-ui="rating">` around native radios collects a score: each radio is a star, the stars fill up to the checked or hovered one, and it submits, resets, and validates with no script. `data-rating-step="0.5"` makes half stars from two radios each, `data-rating-slot="clear"` is a "No rating" radio, and `data-rating-slot="caption"` shows a word for the score.
- `<meter data-ui="rating" max="5" value="4.2">` shows a score, at any fraction. Safari before 27.3 draws unfilled stars solid instead of outlined.
- `--ui-rating-fill-mask` and `--ui-rating-outline-mask` swap the star for another icon in both; `--ui-rating-size`, `--ui-rating-gap`, `--ui-rating-fill-color`, `--ui-rating-outline-color`, and `--ui-rating-clear-mask` set the rest.

### reveal

- Stagger delays come from `sibling-index()` alone, now that every supported browser has it (Chrome 138, Firefox 154, Safari 26.2). `reveal.js` no longer writes a `--ui-reveal-wait` on each child for older ones; there, a group's children reveal together.

### sidebar

- New primitive. `<aside data-ui="sidebar" popover="auto">` in `<ui-resizable data-ui="sidebar-layout">` is app navigation you write once: a column beside the page where there is room, and a sheet over it on a small screen. One button does both, and it works without a script.
- The column drags, collapses, and saves as any resizable panel does. `data-sidebar-collapse="icon"` leaves a rail of icons with a tooltip for each.
- `data-sidebar-variant` is `floating` or `inset`, `data-sidebar-side="right"` puts it on the other side, and `data-sidebar-breakpoint` sets where the sheet begins.
- Its rows are a `data-ui="tree"`. It has slots for a header, content, a footer, groups with a label and a button, and a close button.
- Outside a layout a sidebar is always a sheet. The mobile menu is one.
- `sidebar.js` keeps `aria-expanded` right in both, makes the page `inert` under the sheet, returns focus, and adds a shortcut if you ask with `data-sidebar-hotkey="mod+b"`. It exports `toggleSidebar` and `sidebarMode`.

### slider

- Fix: `--ui-slider-fill-side: end` filled the wrong side in Firefox.

### stepper

- New primitive. `<nav data-ui="stepper">` shows numbered progress across pages, with no script. `aria-current="step"` on one link marks the current step, and the steps before it look complete. `data-stepper-status` (`complete`, `upcoming`, `error`) overrides one step.
- `<ui-stepper>` splits a form into steps, one panel at a time. Next checks only that step's fields with the browser's validation, Enter goes to the next step, and submit opens the panel that holds an invalid field. Without JavaScript the whole form shows.
- Steps go in order, or in any order with `data-stepper-linear="false"`. A finished step keeps its check on the way back.
- `data-stepper-orientation="vertical"` stacks the steps, with panels in them if you like, and `data-stepper-label-side="end"` puts the labels beside the markers. A horizontal stepper narrower than `sm` shows the markers, the current title, and "Step 2 of 4"; `data-stepper-compact` moves that point.
- `zazz:stepper-change` fires before a person changes steps and can be canceled. `next()`, `previous()`, `goTo(id)`, and `current` are on the element, and `command="--stepper-next"` and `"--stepper-previous"` work from any button.

### timeline

- New primitive. `<ol data-ui="timeline">` draws dated items on a line, with no script. Each `<li>` has a `marker`, an optional `time`, and a `content` slot. An empty marker is a dot; it also takes an icon, a number, or an avatar.
- `aria-current="step"` marks the current item, and the items around it look complete or upcoming. `reversed` flips them, and `data-timeline-status` overrides one item.
- `data-timeline-align="split"` and `"alternate"`, and `data-timeline-orientation="horizontal"`, apply from `sm` up. `data-timeline-variant` on a marker takes the four status colors.

### toaster

- The status icons are Lucide outlines with a 1px stroke, like the callout's. They were solid.

### tree

- New primitive. `<ul data-ui="tree">` shows files, pages, or choices as nested rows. Each `<li data-tree-slot="item">` is a native `<details>` branch or a leaf (a link, a button, or a label around a checkbox or radio), so it opens and closes with no script.
- `data-tree-slot="actions"` puts buttons at the end of a row. They show on hover and focus, and always on touch. `"marker"` is the arrow and `"label"` truncates. A badge in the row follows the label, or goes to the end with `--ml: auto`. Buttons and badges take their corners from the row's.
- `data-tree-variant="selectable"` makes rows selectable: a `<label>` around a hidden radio or checkbox, with the marker as the only thing that opens the branch. A selected item highlights its row and everything under it.
- `tree.js` adds the ARIA tree view's keys. Up, Down, Home, End, and typing a name move between rows. Right and Left open and close a branch, and reach the row's actions. `*` opens every branch at one level. Enter selects a row without submitting the form. In a tree of checkboxes, Shift+Down, Shift+Up, Shift+Space, Ctrl+Shift+Home, Ctrl+Shift+End, and Ctrl+A (Cmd+A on a Mac) select several rows. It also adds `command="--tree-expand-all"` and `"--tree-collapse-all"`, and it opens the branches around the current page after an in-page navigation. It exports `expandTree`, `collapseTree`, and `revealTreeItem`.
- `--ui-tree-group-border-color` draws guide lines, and `--ui-tree-row-*` sets the rows.

## 0.17.3 (2026-12-29)

### base

- New `--checked-hover` and `--checked-active` tiers on the color and effects utilities, for an element that is hovered or pressed while checked. They have no `--group-*` form.
- `--space-*` and `--divide-*` skip dialog and popover previews, as they skip the real ones.
- Forced colors: the clear button of a search input shows.

### debug

- The audit and the lint rules report `--group-<utility>--checked-hover` and `--checked-active` as having no group form.
- Editor hover and completion say "unset" for a hook that ships unset.

### button

- New `--ui-button-bg--current`, `--ui-button-text--current`, and `--ui-button-border-color--current` theme a button link to the page being viewed (`aria-current`), menu links included. Unset by default.
- New `--focus-visible` hooks for the background, text, and border color. Unset by default.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### badge

- New `--focus-visible` hooks for the background, text, and border color of a badge that is a link or a button. Unset by default.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### toggle

- New `data-toggle-slot="checked"` and `"unchecked"` show their content in that state only, with no script.
- New `--focus-visible` hooks for the background, text, and border color. They follow the button's, and a checked toggle keeps its checked look.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: a checked toggle takes the system's selected colors. It looked the same as an unchecked one.

### link

- New `--ui-link-text--current` colors a link to the page being viewed. Unset by default.

### checkbox

- New `--checked-hover` and `--checked-active` hooks for the background and border color. While they are unset, the checked look holds.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: a checked or indeterminate checkbox takes the system's selected colors, with its mark. It looked empty.

### radio

- New `--checked-hover` and `--checked-active` hooks for the background and border color. While they are unset, the checked look holds.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: a checked radio takes the system's selected colors, with its dot. It looked empty.

### card

- A card that is a link or a button takes `--hover`, `--active`, and `--focus-visible` hooks for the background, border color, and shadow. Unset by default.
- A link or button card draws the kit's focus ring, and a `--shadow` or `--ring` utility no longer replaces it.
- `--ui-card-shadow` ships unset instead of `none`. The card looks the same. To remove a shadow, set `0 0 transparent`, because `none` would break the list that also holds the focus ring.

### sheet

- New primitive: a dialog that slides in from one side, `data-ui="dialog sheet"`. `data-sheet-side` is `top`, `right` (default), `bottom`, or `left`, and left and right mirror in RTL. `data-sheet-size` is `sm`, `md`, `lg`, or `full`: the width of a side sheet, the height of a top or bottom one. It keeps its side on a phone and leaves some of the page in view unless it is `full`. Its corners are square (`--ui-sheet-radius`).

### dialog

- New look-only preview form for page editors, which can't open a real dialog on a canvas. On a plain element, `data-ui="dialog" data-dialog-state="open"` draws the open dialog and any other state value hides it. `data-ui="dialog-backdrop"` draws the backdrop. A real `<dialog>` ignores the state, and a plain element without `data-dialog-state` renders as before.
- A long dialog scrolls its body in Chromium, so the header and footer stay in view. The whole dialog used to scroll.

### popover

- New `data-ui="popover"` identity for the same kind of preview, shown with `data-popover-state="open"` and hidden otherwise. A real popover is still any `[popover]` element.

### menu

- For a preview, a panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.

### command

- For a preview, a panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.
- Forced colors: the option the arrow keys are on takes the system's selected colors. Nothing marked it.

### tooltip

- For a preview, a content slot with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.

### autocomplete

- For a preview, a panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.
- Forced colors: the option the arrow keys are on takes the system's selected colors. Nothing marked it.

### select

- For a preview, a multiselect panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Resetting the form updates the label and the checked options of a `<ui-multiselect>`. They kept the old selection.
- Forced colors: the chevron and the checkmark show.

### navigation-menu

- For a preview, a panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.

### mobile-menu

- The `slide-right` viewport motion follows a preview's open state.
- A dialog nested in a `slide-right` menu keeps its own motion. It used to slide in from the side like the menu. A `--ui-dialog-*` motion hook set on a `slide-right` menu itself no longer changes the menu's motion.

### input-group

- Buttons inside a previewed dialog or popover keep the size the group gives them.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### password-group

- Buttons inside a previewed dialog or popover keep the size the group gives them.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### combobox

- `required` on the visible input now follows the selection, in both variants. Typed text that was never picked no longer submits, and a multiselect passes once something is selected (it never could before). The message is the browser's own.
- New `required` property on `<ui-combobox>`. While a multiselect has a selection its `required` attribute is off, so use the property to change the rule then.
- Clicking a reset button restores the label along with the selection. It used to come back empty.
- For a preview, a panel with `data-ui="popover" data-popover-state="open"` in place of its `popover` attribute draws open.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- The control's border turns to the invalid color with the rest of the field.
- Forced colors: the option the arrow keys are on takes the system's selected colors, and the chevron, checkmark, and tag remove icons show.
- The multiselect example's text input is no longer `hidden`, so the keyboard and screen readers can reach it. If you copied the example, remove `hidden` and `aria-hidden` from yours.

### fields

- New `data-field-slot="value"`: a small, muted reading at the end of the label's row, inside the label or as its own child of the field. Hooks: `--ui-field-value-text`, `-font-size`, `-font-weight`, and `-gap`.
- A field's error text also shows for a `rich-text` whose content has `aria-invalid="true"`.

### meter

- The example shows its reading in the field's `value` slot.
- Forced colors: the track and the fill show. The meter was invisible.

### progress

- The example shows its reading in the field's `value` slot.
- Forced colors: the track and the bar show. The progress bar was invisible.

### segmented-control

- New primitive: `<ui-segmented-control>`, one choice from a few on a single track, with an indicator that slides to the checked option. It is real radios and has no script. Slots: `indicator` and `label`.

### tabs

- The track, indicator, and label hooks follow the matching `--ui-segmented-control-*` hooks where `segmented-control.css` is loaded, so one override restyles both. The indicator and label radii still come from the tabs' own track. Nothing changes by default.
- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: the checked tab takes the system's selected colors. Nothing marked it, except in the `underline` variant.

### slider

- New `<ui-slider>`: two range inputs, `data-slider-slot="start"` and `"end"`, on one track with the fill between them. The handles can't cross, and a press on the track moves the nearest one. A single range input is unchanged.
- Forced colors: a single slider shows its track, fill, and handle. It was invisible.

### carousel

- New `--ui-carousel-slides` sets how many slides show at once, with `--sm` to `--2xl` tiers. The gap is subtracted for you, and `1.2` shows part of the next slide.
- `--ui-carousel-slide-basis` is unset by default, and slides are the same size as before. If your own CSS reads the variable, give it a fallback.
- A breakpoint gap on the container (`--gap-x--md`) works without a base gap.
- New `pause` slot with `playing` and `paused` child slots, for autoplay and auto-scroll. It is hidden when the carousel has neither plugin.
- The example's previous and next buttons have names and scroll the carousel again.
- A carousel with another one inside it uses its own buttons, dots, thumbs, and viewport, and the one inside starts too.

### list

- New primitive: `data-ui="list"` on a `ul`, `ol`, or `menu` brings back the markers the reset removes. `data-list-marker` is `disc`, `dash`, `check`, `decimal`, `letters`, `roman`, or `none`.

### breadcrumbs

- The example names its `nav`, links every crumb, hides the separators from screen readers, and marks the last link with `aria-current="page"`.

### codearea

- New primitive, in two variants. `static`, the default, frames a `pre`, with a copy button at the top right and an optional `header` with a `filename`. `data-codearea-variant="textarea"` holds a textarea to write code in, with the textarea's field styles, in monospace.
- Optional highlighting with Geist Mono Highlight, a font that colors code without a script. It is 857 KB, so nothing loads it by default: run `zazz-ui add codearea --font` (needs `zazz-ui` 0.3.5), or load `fonts/mono/geist-mono-highlight.css`. `data-codearea-theme` picks `mono` (the default), `vercel`, `dracula`, `one-dark`, `monokai`, `tokyo-night`, or `off`.
- The `--ui-codearea-font-*` hooks take another highlight font. With `off`, colors from Shiki, Prism, or a server show as they are. No highlighting library is included.

### embed

- New primitive: `<ui-embed>` holds an iframe at a set ratio (`--ui-embed-aspect`, 16 / 9). With a `cover` link and `data-embed-src` on the iframe, nothing loads from the other site until the visitor presses the cover.

### rich-text

- New primitive: the field frame, focus ring, and invalid and disabled looks around an editor you supply, with `toolbar` and `content` slots. Buttons, toggles, and selects in the toolbar round to match the frame (`--ui-rich-text-toolbar-control-radius`).

### switch

- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: the thumb shows, and a switch that is on takes the system's selected colors. On and off looked the same.

### input

- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.
- Forced colors: the date and time picker icon shows.

### textarea

- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### accordion

- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### lightbox

- Forced colors (Windows High Contrast): the focus outline shows on focus only. It showed all the time.

### drawer

- A dialog nested in a drawer keeps its own motion. It used to slide up like the drawer. A `--ui-dialog-*` motion hook set on the drawer itself no longer changes the drawer's motion, so use the `--ui-drawer-transition-*` hooks.

## 0.17.2 (2026-12-04)

### tooltip

- Closed tooltip content keeps the UA's `display: none`. The content rule forced it to `flex`, so a closed tooltip stayed in layout, hidden only by its opacity. It is now `flex` only while open.

## 0.17.1 (2026-12-03)

### base

- New `--scroll-p` and `--scroll-m` utilities set `scroll-padding` and `scroll-margin`: a scale number or a length, with breakpoint tiers. Put `--scroll-p` on a scroller to keep snap points and anchor targets clear of a sticky header. Put `--scroll-m` on the target. They are shorthands only, with no sides and no `auto`.
- New `--state-l-hover` and `--state-l-active`: lightness steps for an opaque fill with near-white or near-black text, read inside a CIE LCH relative color (`lch(from var(--color-primary) var(--state-l-hover) c h)`). A fill steps toward the AA line between white and dark text (about `l` 52) and stops 5 short of it. A fill too close to that line moves away from it instead. Every state stays visible and keeps 4.5:1 with its text, whatever the hue. Not for the status roles.

### button

- The primary, secondary, and tertiary variants take their hover and active fills from `--state-l-hover` / `--state-l-active` in both color schemes. Each scheme used to have its own `light-dark()` step toward the page. Tertiary now darkens on hover, which raises its contrast with white text.

### badge

- The primary, secondary, and tertiary variants use the same state steps as the button.

### toggle

- The primary, secondary, and tertiary variants use the same state steps as the button. `--ui-toggle-bg--checked-hover` and `--ui-toggle-bg--checked-active` follow them too; they were primary at 90% and 80% opacity.

### switch

- `--ui-switch-track-bg--checked-hover` is `lch(from var(--color-primary) var(--state-l-hover) c h)`. It was plain primary.

### slider

- New `--ui-slider-thumb-border-color--hover` and `--ui-slider-thumb-border-color--active` (default: primary). Hover used to overwrite `--ui-slider-thumb-border-color` itself, so a custom thumb border was lost on hover; it now holds, and active has its own color.
- The thumb defaults to a `--color-background` fill with a `--color-foreground` border. It was the card color with the track fill's color as its border.

### navigation-menu

- The megamenu example pads its link grid on all sides (`--p`), not just top and bottom.

### utilities

- New example fragment for the mask utilities: a list that fades out through `--mask-linear` and `--mask-stops`.

## 0.17.0 (2026-12-02)

### fields

- New `--ui-field-track-*` family for every control with a track: `--ui-field-track-h`, `-bg`, `-border-width`, `-border-style`, `-border-color`, `-radius`, `-corner-shape`, and `--ui-field-track-fill-bg` for the filled part. The slider, progress, and meter read it, so one override retunes all three.
- New `--ui-field-kbd-px`: the inline padding on the side of a button or toggle that ends in a `<kbd>` or kbd group. It was a fixed `1.5` spacing steps. A touch screen adds half of what the control's height grew, as it does for the other side.

### base

- New `--track-h-coefficient` (default `1`) multiplies `--ui-field-track-h`, floor included, so `2` doubles every track.

### slider

- The track and fill hooks default to the `--ui-field-track-*` family. The defaults resolve as before, except the track has no border (`--ui-field-track-border-width` is `0px`).
- The thumb is a card-colored disc with a border in the fill color (`--ui-slider-thumb-bg` is `--color-card`, `--ui-slider-thumb-border-color` is `--ui-field-track-fill-bg`). It was a solid primary disc.

### progress

- The track and bar take the slider's settings through the `--ui-field-track-*` family. The height is floored at `--spacing-control-min * 0.375`, the border is `0px`, and the corner shape follows the field shape (`--radius-corner-shape`, a superellipse by default) where it was always `round`. Set `--ui-progress-corner-shape: round` to keep the old ends.

### meter

- **BREAKING** The meter no longer follows the progress hooks: `--ui-meter-h`, `-radius`, `-corner-shape`, `-bg`, and `-track-border` default to the `--ui-field-track-*` family, and `--ui-meter-w` is `100%`. A theme that set `--ui-progress-*` to restyle both bars sets the matching `--ui-meter-*` hooks too, or sets `--ui-field-track-*` to restyle both with the slider.
- The track takes the slider's settings as the progress bar does (height floor, no border, field corner shape). Set `--ui-meter-corner-shape: round` to keep the old ends.

### switch

- New per-state thumb scale hooks: `--ui-switch-thumb-scale--hover`, `--active`, `--checked`, `--checked-hover`, and `--checked-active`. `--ui-switch-thumb-scale` is now the unchecked resting scale only; the states no longer overwrite it, so a value you set on it no longer leaks into hover or press. A checked switch pressed while hovered takes `--checked-active`.

### input-group

- On a touch screen, a button or toggle in an addon grows with the addon, so it keeps its `--ui-field-inset-p` inset from the shell instead of floating in the taller addon. Its inline padding, and the padding at a kbd end, gain half of what the addon grew. Its inline padding is `--ui-field-px` (it was `2` spacing steps).

### password-group

- The toggle in an addon behaves as in the input group on a touch screen: it keeps its inset and gains touch padding. Its inline padding is `--ui-field-px` (it was `2` spacing steps).

### button

- The padding at a kbd end reads `--ui-field-kbd-px`.

### toggle

- The padding at a kbd end reads `--ui-field-kbd-px`.

## 0.16.0 (2026-11-27)

### button

- **BREAKING** The small sizes are gone: `data-button-size="sm"` and `"icon-sm"` no longer exist, so a button keeps the default size or `icon`. Remove `data-button-size="sm"` and change `"icon-sm"` to `"icon"`; `npx zazz-ui codemod small-sizes` does it for a whole project, or, if you'd rather keep the small sizes, adds their rules back (`--restore`). A button inside an input group or a password group needs no size: the group sizes it (below). A button that was `sm` in a table, toolbar, or row now takes the default height, so check those layouts. Nothing at runtime flags a leftover `"sm"`: the attribute is ignored and the button renders at the default size. For another size, add a size preset (a new `data-button-size` value); the zazz skill's "Control sizes" covers where it can live.
- New variants: `data-button-variant="neutral"` is a solid surface (white in light mode, `--color-neutral-950` in dark) raised by `--shadow-xs`, and steps one neutral shade at hover and again at active. `"faded"` is the translucent `--color-faded` overlay, for a button over an image or a colored surface; over the page itself it barely shows.
- `muted` deepens at hover and active (its alpha is multiplied by 1.66 at hover and 2 at active), where it used to fade toward the surface beneath. `faded` does the same.
- `secondary` steps darker at hover and active in light mode and lighter in dark, the reverse of `primary`, because the default palette now makes it a light fill in light mode (see base). A light secondary used to lighten by a step too small to see. A theme whose light-mode secondary is dark gets almost no hover step now, so it should set `--ui-button-bg--hover` and `--ui-button-bg--active` (and the badge's) itself.

### badge

- New `neutral` and `faded` variants, matching the button's. Badge and button resolve the same in every variant, these two included, so the badge's `muted` and `secondary` states change as the button's do (above).

### toggle

- **BREAKING** `data-toggle-size="sm"` and `"icon-sm"` are gone, as on the button. Remove `"sm"` and change `"icon-sm"` to `"icon"`. A toggle in an input-group addon is sized by the group.

### button-group

- Removed the unused `--_button-group-radius` private (only the button's `sm` size wrote it). The group's outer corners still follow `--ui-button-group-radius`.

### input-group

- A button or toggle in an addon takes its size from the shell. It sits `--ui-field-inset-p` inside the border, so it no longer makes the group taller, and it needs no size preset. An icon-only one keeps `data-button-size="icon"` (or `data-toggle-size="icon"`) and comes out square. On a touch screen it keeps its box and an invisible hit area takes the touch floor. The group sets the `--ui-button-*` and `--ui-toggle-*` metric hooks on the control itself, so an inline hook or utility on it still wins, and a popover or dialog opened from the addon (a menu's items) keeps its own sizes.

### password-group

- The toggle takes its size from the shell, as in the input group. Change `data-button-size="icon-sm"` on it to `"icon"`.

### font

- **BREAKING** Typography roles moved from `data-ui` tokens to the value of `data-font`: `data-ui="text-h3"` is now `data-font="h3"`, and the same for `display`, `h1`–`h6`, `2xl`–`2xs`, and `eyebrow`. Replace each `text-<role>` token with `data-font="<role>"`; an element that also has an identity keeps it (`data-ui="badge text-xs"` becomes `data-ui="badge" data-font="xs"`). One role per element. `npx zazz-ui codemod data-font` rewrites a project's markup and selectors and vendors the new primitives. The `retired-token` rule in `<ui-debug>` and the ESLint plugin names the replacement for each, and `eslint --fix` applies it where the element has one role, plain tokens, and no `data-font` yet.
- **BREAKING** The roles are a primitive, `font`, with its own stylesheet (`primitives/font/font.css`) in `ui.components`, where they were in the reset. A page that loads the kit per primitive adds it; `npx zazz-ui add font` vendors it.
- A role now beats the font of the primitive it sits on, where the primitive used to win: `data-font="sm"` on a badge, button, tooltip, or dialog takes effect. It also beats the font a primitive gives a slot (a tooltip's content, a field label). A `--font-size` utility still beats both. A role on a native heading wins whether it is larger or smaller than the heading (`<h5 data-font="h2">`). A larger role lost before.

### link

- **BREAKING** `data-ui="text-link"` is now the `link` identity, with its own stylesheet (`primitives/link/link.css`). Replace the token with `link`; with a size, `data-ui="text-sm text-link"` becomes `data-ui="link" data-font="sm"`.

### prose

- **BREAKING** Prose has its own stylesheet (`primitives/prose/prose.css`), where its rules were in `base/_typography.css`. A page that loads the kit per primitive adds `prose`, and `npx zazz-ui add prose` vendors it (with `font`, which it needs).
- A paragraph with a role takes the role's spacing (`<p data-font="h3">` is spaced as a heading). It took a paragraph's spacing before.
- A `data-font` role on a figure caption, a blockquote's `cite`, or an `hgroup` replaces the font prose gives it. Prose kept its own font before.
- `data-prose-size="sm"` reads its leading from `--leading-sm`, so `--leading-body-coefficient` reaches it. The default is still 1.5.

### navigation-menu

- The panel's links and submenu triggers take their padding and gap from new hooks: `--ui-navigation-menu-popover-child-px` and `--ui-navigation-menu-popover-child-py` (both `--space-xs`) and `--ui-navigation-menu-popover-child-gap` (one `--spacing` step: between a link's title and description, and between a submenu trigger's label and chevron). They used to be padded by `--ui-navigation-menu-popover-gap`.
- `--ui-navigation-menu-popover-gap` and `--ui-navigation-menu-popover-viewport-gap` default to `--space-xs`, where they were one and a half `--spacing` steps.

### tabs

- In a right-to-left page the horizontal arrow keys follow the writing direction: ArrowLeft moves to the next tab and ArrowRight to the previous one. They were not mirrored, so the keys moved against the visual order.
- The keys the script handles (the arrows along the list, Home, End) skip a tab marked `aria-disabled="true"`. The browser's own radio keys and a click still reach it, so use `disabled` to take a tab out.
- A vendored tabs script needs `behaviors/list-navigation.js`. `npx zazz-ui update` adds it.
- The indicator covers the checked label, one track padding in from the border: `--ui-tabs-indicator-inset` defaults to `0px`, where it was half the track padding. Its corners are concentric with the track's: `--ui-tabs-indicator-radius` is the track radius less the track border, the track padding, and the inset. It used to be the track radius less the padding alone, so its corners were rounder than the track's. The label has its own hook, `--ui-tabs-label-radius` (the track radius less the border and the padding), where it used to share the indicator's. It rounds the focus ring, and the checked tab where anchor positioning is missing.

### lightbox

- The thumbnail strip's previous and next buttons are `data-button-size="icon"`; they were `icon-sm`, so they are larger.
- The counter centers with logical insets and auto margins, where it used `left: 50%` and a translate. It sits in the same place, and a long count may now use the full width of the stage before it wraps, where it was held to half.

### menu

- The arrow keys skip a button disabled by an ancestor `<fieldset disabled>`. They stopped on it before, and it could not take focus.
- A vendored menu script needs `behaviors/list-navigation.js`. `npx zazz-ui update` adds it.

### drawer

- **BREAKING** `data-drawer-snap-sequential` is now `data-drawer-snap-behavior="sequential"`. Replace the attribute; any other value, or none, keeps the default, where a very fast flick goes all the way.
- On a touch screen, opening a drawer no longer focuses a field. A dialog focuses its first control when it opens; when that was a text field, iOS scrolled the page up to show it while the drawer was still below the screen, so the page jumped before the drawer rose. A drawer that holds a text field, a select, or a date, time, or color input now takes focus itself, so the keyboard stays down until a field is tapped. Put `autofocus` on a field to focus it on open anyway. With a mouse, and in a drawer without fields, the first control is focused as before.

### command

- **BREAKING** `data-command-stay-open` on an item is now `data-command-select-behavior="persist"`. Replace the attribute; without it, activating the item closes the panel as before.

### otp

- **BREAKING** `data-otp-auto-submit` is now `data-otp-submit-behavior="auto"`. Replace the attribute; without it, the form is submitted by its own button as before.
- **BREAKING** `data-otp-mask` needs a value: `data-otp-mask="true"` masks the cells. A bare `data-otp-mask` no longer does; add `="true"`.

### style-guard

- **BREAKING** `data-ui-guard="off"` is now `data-style-guard="off"`. Rename the attribute; it opts an element out of the style guard and of the CSP fallback (`base/csp.js`) as before.

### carousel

- **BREAKING** `data-carousel-drag-free="true"` is now `data-carousel-snap="free"`, and the default is `slide`. A thumb strip is still free by default; `data-carousel-thumbs-snap="slide"` makes it snap, where `data-carousel-thumbs-drag-free="false"` did.
- The drag opt-out (`data-draggable="false"`, formerly `data-ui-no-drag`; see base) applies inside a slide: a mouse press there does not drag the track. It did before, and is now documented and tested.

### toaster

- A toast's action button is the default size and its close button is `icon`; they were `sm` and `icon-sm`, so a toast is a little taller.
- The drag opt-out (`data-draggable="false"`, formerly `data-ui-no-drag`; see base) on `<ui-toaster>` keeps its toasts from being swiped away. It did before, and is now documented and tested.

### combobox

- A selection tag's label clips only along its length (`overflow-x: clip`), so its ellipsis still works and tall glyphs and descenders are no longer cut off at the top and bottom.

### debug

- New rule, `font-role`: a `data-font` value that is not exactly one role the kit styles. It reports an unknown role (`data-font="huge"`), two roles (`data-font="sm lg"`), an old token spelling (`data-font="text-sm"`), and a page that sets `data-font` without `primitives/font/font.css` loaded. `<ui-debug>` reads the roles from the page's stylesheets, and skips the rule when it finds no role and could not read every sheet (`font.css` may be the one it could not read, loaded cross-origin without `crossorigin`).
- `<ui-debug>` follows `@import` when it reads the page's stylesheets, so a page that loads `index.css` unbundled gets its identities, hooks, and roles. It found none there before, which silenced `attribute-outside-identity` and `flattens-state`.
- `auditNode` in `audit-core.js` takes the roles in its context (`roles`), and `audit()` in `debug.js` takes them as an option. `roles` is `null` when the roles are unknown. A finding can carry `attributes`, the attribute values that resolve it; the first `retired-token` finding for an element's `text-*` tokens does, when the rewrite is safe.
- The persistence checks read the renamed navigation attributes (see base). `auditPersistence` in `audit-core.js` takes a mode, `"element"` or `"scroll"`, in place of the attribute name, and its owner callback returns the carrying element's id.

### avatar

- Avatar is a primitive with its own stylesheet (`primitives/avatar/avatar.css`), where it was a utility composition. Put `data-ui="avatar"` on the root, `data-avatar-slot="image"` on the `<img>`, and `data-avatar-slot="fallback"` on the initials. The image covers the fallback, so the initials show when the markup has no image. A page that loads the kit per primitive adds it; `npx zazz-ui add avatar` vendors it. The old utility composition still renders, so existing markup keeps working until you move it over.
- Hooks: `--ui-avatar-size` (a scale number or a length), `--ui-avatar-radius`, `--ui-avatar-corner-shape`, `--ui-avatar-bg`, `--ui-avatar-border-width`, `--ui-avatar-border-style`, `--ui-avatar-border-color`, `--ui-avatar-font-size`, `--ui-avatar-font-weight`, `--ui-avatar-fallback-bg`, and `--ui-avatar-fallback-text`. The `--size`, `--radius`, `--bg`, border, and font utilities work on the root.
- The primitive defaults to 10 spacing steps (`--ui-avatar-size`) and `--font-size-sm`, where the old composition's examples used `--size: 11` and the inherited font size. Add `style="--size: 11"` to keep the old size.

### fields

- `--ui-field-inset-radius` (the radius of a part inset in a field, such as a tabs label or an input-group button) stops at `0px`. With a small field radius it used to go negative, so a part that subtracts from it, such as the tabs indicator's corners, came out wrong.

### slider

- The track has no visible border and a `--color-muted` fill: `--ui-slider-track-border-color` defaults to `transparent` and `--ui-slider-track-bg` to `--color-muted`, where both followed the field (`--ui-field-border-color`, `--ui-field-bg`). The border keeps its width, so the track's size doesn't change. Set the two hooks back to the `--ui-field-*` values for the old look.
- The track and thumb follow the field shape (`--ui-field-corner-shape`, which defaults to `--radius-corner-shape`). They were round before.
- A concave corner shape can no longer hide the thumb. `notch` or `superellipse(-2)` at a full radius cut a circle down to nothing. CSS can't read the number in `superellipse()`, so the track and thumb keep only the convex shapes they can name (`round`, `squircle`, `square`, `superellipse(1)`, `superellipse(1.3)`, `superellipse(2)`, `superellipse(infinity)`) and draw anything else round, including a convex value like `superellipse(2.5)` or a theme builder value between the listed steps. Matching is exact, so `superellipse(1.30)` draws round too. Only Chromium and Safari draw `corner-shape`, and both support the `if()` the check uses. A `--corner-shape` utility on the input now sets any shape on the track; it didn't reach the track before.

### switch

- The track and thumb follow the field shape: `--ui-switch-corner-shape` defaults to `--ui-field-corner-shape` instead of `round`. Set it back to `round` for the old look.
- The track and thumb keep a convex shape from the slider's list, so a concave theme shape can't hide the thumb.
- **BREAKING** `--ui-switch-thumb-size` is gone, split into `--ui-switch-thumb-w` and `--ui-switch-thumb-h`. Set both where you set the one; the thumb height used to follow the width.
- New `--ui-switch-w-coefficient` and `--ui-switch-h-coefficient` (both `1`) stretch the track and thumb together, so the gap around the thumb holds. A `--w` or `--h` utility on the switch still sets the size outright.
- The checked thumb has no border color: `--ui-switch-thumb-border-color--checked` and `--checked-hover` default to `transparent`, where they were the field's hover border color.

### progress

- The bar keeps a convex shape from the slider's list and draws any other shape round. The fill follows the bar. A `--corner-shape` utility still takes any shape.

### meter

- The bar keeps a convex shape from the slider's list and draws any other shape round. The fill follows the bar. A `--corner-shape` utility still takes any shape.

### base

- The default `secondary` and `tertiary` palettes change. `--color-secondary-*` is a neutral gray scale, and `--color-secondary` is `secondary-100` in light mode and `secondary-800` in dark, so it is a light fill in light mode. `--color-secondary-foreground` is `secondary-950` (near black) in light mode and white in dark. `--color-tertiary-*` is a violet scale, and `--color-tertiary` is `tertiary-500` in light mode and `tertiary-600` in dark, with white text in both. A theme that sets its own palettes is unaffected.
- The `--color-tint-*` overlays are white at each alpha, where they were `--color-neutral-50`, so a tinted neutral no longer reaches the dark-mode muted, faded, and input overlays.
- **BREAKING** The `*-multiplier` tokens are now `*-coefficient`: `--radius-multiplier` is `--radius-coefficient`, `--leading-heading-multiplier` is `--leading-heading-coefficient`, `--leading-body-multiplier` is `--leading-body-coefficient`, and `--paragraph-spacing-multiplier` is `--paragraph-spacing-coefficient`. The defaults and what they scale are unchanged. **Migration:** rename each token where your theme sets it. An old name still parses but does nothing.
- **BREAKING** `base/_typography.css` holds only the native `h1`–`h6` baselines. The fluid type scale (`--fluid`, `--typeset-base`, `--typeset-scale`, and every `--font-size-*`) is computed in `base/_variables.css`, so `_variables.css` no longer needs `_typography.css` loaded for `--spacing`. The values are unchanged.
- **BREAKING** The navigation attributes drop the `data-ui-` prefix: `data-ui-navigation="swap"` and `"off"` are now `data-navigation="swap"` and `"off"`, and `data-ui-persist="<id>"` is now `data-navigation-persist="<id>"`. Rename them on every page; a page left on the old names navigates with full loads.
- **BREAKING** `data-ui-persist-scroll="<id>"` is now `data-navigation-persist="<id>"` with `data-navigation-persist-mode="scroll"` on the same element. An element in scroll mode still comes from the new page and keeps only its scroll offset.
- **BREAKING** `data-ui-no-drag` is now `data-draggable="false"`. It still keeps a press inside the element from dragging a drawer, swiping a toast, or dragging a carousel. Replace it with `data-draggable="false"`; a bare `data-draggable` does nothing.
- Every primitive has a data file beside its stylesheet, `primitives/<name>/<name>.json`: its `data-ui` identities, tag forms, `--ui-*` hooks with their defaults (grouped by CSS property category), `data-*` attributes with their values, slots, states, the primitives it requires, and its files. The typography roles are the `data-font` values in `primitives/font/font.json`. The files are generated from the stylesheets, scripts, and examples. `npx zazz-ui add` and `update` vendor them from `zazz-ui` 0.3.4 on.
- The manifest lists the data files: `data` on each `PRIMITIVES` entry, and a new `BASE_DATA` export for data files no primitive owns (empty today).
- New `src/css-properties.json`: every standard CSS property that is not deprecated, grouped by category. The data files take their hook categories from it.
- `editor/zazz.language-data.json` gives a hook the default from the primitive it is named for. A hook another primitive overrides (for example `--ui-dialog-shadow` in the alert dialog, nine `--ui-popover-*` hooks in the navigation menu, three `--ui-kbd-*` hooks in the button) reported the override and that primitive's stylesheet.
- **BREAKING** Shared interaction scripts move from `base/` to a new `behaviors/` folder: `base/gesture.js`, `base/hotkeys.js`, `base/typeahead.js`, and `base/command-score.js` are now `behaviors/gesture.js`, `behaviors/hotkeys.js`, `behaviors/typeahead.js`, and `behaviors/command-score.js`. Their exports are unchanged. Change `base/` to `behaviors/` in any import of them (`import { bindHotkey } from "@zazz-ui/core/behaviors/hotkeys.js"`) and in any `<script>` tag or `modulepreload` that names one. In a vendored project, `npx zazz-ui update` vendors the new files, rewrites the entry script, and deletes the old ones. A file you edited is kept where it is (unless you pass `--theirs`) and no longer loaded, so copy your edits to its new path. Update the CLI first: a narrowed update (`update toaster`) needs `zazz-ui` 0.3.4 or later to vendor the new files.
- New `behaviors/list-navigation.js`: `listStep` maps a key to a step through a list (by orientation and writing direction), `stepIndex` gives the index a step lands on, and `isDisabledItem` tests an item the keys skip. The tabs, the menu, and `behaviors/typeahead.js` use it; `nextActiveIndex` is unchanged. Vendored autocomplete, combobox, and command scripts need the file too, and `npx zazz-ui update` adds it.
- New package export `@zazz-ui/core/behaviors/*`.

## 0.15.1 (2026-11-23)

### tooltip

- On a touch screen the tooltip hides only its content, not the whole `ui-tooltip`. Since 0.11.0 the trigger inside it was hidden too, so an icon button with a tooltip disappeared on phones.

## 0.15.0 (2026-11-18)

### base

- **BREAKING** With `data-ui-navigation="swap"`, Back and Forward swap only between entries the swap made. An entry the page pushed with `history.pushState()` (htmx's `hx-push-url` and `hx-boost`, a client router) is left to the page, going into it and coming out of it, and so is any entry a script gave `history.state` (htmx stamps the first entry it swaps on with `{ htmx: true }`). Swapping those raced the library's own restore. A page that pushes URLs without restoring them on `popstate` must now restore them itself.
- `data-ui-navigation="off"` on an ancestor of a link or form leaves its navigation to the browser (a full load, unless another library handles the click first). The nearest `data-ui-navigation` ancestor decides, so `swap` inside an opted-out region opts back in. It needs `NavigateEvent.sourceElement`; without it the attribute has no effect.
- New `Zazz.refresh(element)`, also `window.Zazz` and a named export of the entry module: runs the refresh hooks (reveal, attribute-form carousels, select-all checkboxes, sticky states, the drawer page indent) over markup another library inserted, the element itself included. With no argument it refreshes the whole body. For htmx: `htmx.onLoad((el) => Zazz.refresh(el))`.
- The swap remembers its history entries in `sessionStorage` (`zazz:navigation-entries`), so Back and Forward between swapped pages still swap after a reload.

## 0.14.3 (2026-11-18)

### base

- `findHeadBlock` and the head-block comparison in `head.ts` (behind the language server's head-block fixes and the CLI) no longer use regexes that CodeQL flags as polynomial on long whitespace runs. Results are unchanged.

## 0.14.2 (2026-11-17)

### drawer

- A drawer removed from the page while open lets go of the page. With `data-ui-navigation="swap"`, following a link inside an open drawer replaces the body without closing it, and the drawer kept holding the page at its old scroll position: the next page could not be scrolled, and jittered on iOS, until a reload. The drawer now unbinds as soon as it is gone.

## 0.14.1 (2026-11-16)

### base

- `data-ui-navigation="swap"` brings the destination page's stylesheets along. A `<link rel="stylesheet">` or `<style>` in its `<head>` that the current page lacks is added before the swap, and the swap waits for new links to load (up to three seconds). Per-page CSS, such as a framework's scoped component styles, used to be missing after in-page navigation until a reload. Stylesheets are never removed, so keep page-specific CSS scoped to that page's markup.

## 0.14.0 (2026-11-16)

### base

- Letter spacing has one global knob. `--tracking-modifier` (default `0em`) shifts every `--tracking-*` token by that length; `--tracking-heading-modifier` (display, h1–h6) and `--tracking-body-modifier` (2xl–2xs, eyebrow) default to it and override just their group. Give each a length with a unit.
- New `base/gesture.ts`, the drag tracking behind toast swipes and the drawer: `trackDrag` follows one pointer on a locked axis and reports its offset and velocity, and `shouldDismiss`, `pickSnap`, `rubberBand`, and `flickDuration` decide and time the release. It ships with the primitives that use it, not in the core runtime. `data-ui-no-drag` on any element keeps a press inside it from starting a drag.
- Line height has the same kind of knob. `--leading-heading-multiplier` and `--leading-body-multiplier` (default `1`) scale every `--leading-*` token in their group.
- `body` applies every `--font-*-body` role token (feature settings, kerning, optical sizing, the `font-variant-*` group, variation settings, weight), so setting one on `:root` reaches all body text.

### carousel

- **BREAKING** The carousel no longer uses Embla. It is a native scroll-snap container: touch, trackpad, and wheel scroll it on the compositor, and it scrolls without JavaScript. The script (`base/carousel.js` and `base/carousel-scroll.js`, on `base/gesture.js`) adds mouse drag, loop, controls, thumbs, autoplay, auto-scroll, and state. Remove the four `embla-carousel*` entries from a hand-written import map; `signal-polyfill` is the only one left. See ADR-0019.
- **BREAKING** `window.EmblaInit` is now `window.Carousel` (`init`, `initRoot`). The API on a root moved from `_emblaApi` to `_carousel`, also returned by `<ui-carousel>.api`: `goTo(index, instant?)`, `goToNext()`, `goToPrev()`, `selectedSnap()`, `snapList()`, `play()`, `stop()`, `isPlaying()`. Listen for `zazz:carousel-select` (`detail.index`) on the root in place of Embla's `select` event.
- **BREAKING** Supported options: `data-carousel-loop`, `-align`, `-axis`, `-draggable`, `-drag-free`, `-skip-snaps`, `-start-snap`, `-keyboard`, and the `autoplay` and `auto-scroll` plugins with their `delay`, `speed`, `start-delay`, `direction`, `play-on-init`, `stop-on-interaction`, `stop-on-mouse-enter`, and `stop-on-last-snap` options. Other Embla options are ignored, among them `slides-to-scroll`, `contain-scroll`, `duration`, `breakpoints`, `active`, and `watch-*`. The `class-names` plugin is gone: style the `snapped` and `in-view` state tokens.
- **BREAKING** `--ui-carousel-touch-action` and the `data-ui-dragging` flag on `:root` are removed. The pointer is captured during a mouse drag, so the grabbing cursor comes from the viewport's `dragging` state alone. Slides no longer force `transition: none`.
- Right to left needs no option: the track follows the inherited `dir` (drop `data-carousel-direction`). `data-carousel-axis="y"` now lays the track out vertically by itself; give the viewport a height. `data-carousel-thumbs-axis="y"` does the same for a thumb strip.
- The arrow keys follow the track: Left and Right mirror in RTL, and Up and Down step a vertical carousel.
- Autoplay and auto-scroll pause while the carousel is off screen or the tab is hidden. Auto-scroll does not start on its own under `prefers-reduced-motion: reduce`. A root that is playing carries the `playing` state token.
- New hooks: `--ui-carousel-snap-align`, `--ui-carousel-settle-duration`, `--ui-carousel-settle-ease`.
- A slide that only touches the viewport's edge is no longer marked `in-view`.
- The viewport hides its scrollbar, scrolls smoothly unless `prefers-reduced-motion: reduce` is set, and sets `user-select: none` while it can be dragged.

### drawer

- New primitive: a bottom sheet on the native `<dialog>` that is dragged down, or flicked, to dismiss. `data-ui="drawer"` is a drawer on every device, with `data-drawer-slot="handle | content | header | body | footer | close"`. `data-ui="dialog drawer"` is a dialog that becomes a drawer below the `sm` band on a touch screen and keeps its dialog slots. Scrolling content scrolls before the drawer moves, and the backdrop fades with the drag. Hooks: `--ui-drawer-*`.
- Snap points: `data-drawer-snap="12rem 0.5 1"` gives a drawer resting heights (a share of its height, or a `px`/`rem` length). It opens at the first, settles on the nearest, and a flick moves one stop; `data-drawer-snap-sequential` stops a fast flick from skipping. The handle steps through them on click, `zazz:drawer-snap` reports each change, `data-drawer-state` carries `expanded` or `partial`, and `snapDrawer(dialog, index)` moves it from script.
- Stacked drawers: a drawer opened over another scales the one behind back and lifts it, and that one follows the front drawer's drag. Hooks: `--ui-drawer-stack-scale`, `--ui-drawer-stack-lift`, `--ui-drawer-nested-backdrop-color`.
- Page indent: wrap the page in `<ui-drawer-indent>` (or `data-ui="drawer-indent"`) and it scales back behind an open drawer with rounded top corners, following the last drawer's drag. Only `scale` and `translate` animate. Hooks: `--ui-drawer-indent-inset`, `-offset`, `-radius`, `-bg`, `-backing`. While indented, `position: fixed` elements inside the wrapper move with the page.
- The software keyboard: on a phone the keyboard covers the bottom of the screen without shrinking the layout a drawer is placed against. While a field in the front drawer has the keyboard up, the drawer's content ends at the keyboard's top edge (its surface runs on underneath, so no page shows below it), the focused field scrolls into the part still visible, and the page behind holds its scroll position. Nothing to author.

### toaster

- Toasts swipe to dismiss, with a finger or the mouse: toward the edge they entered from, or sideways toward the nearest inline edge (either way when centered). A swipe of 45px or a quick flick dismisses; less returns the toast to rest. Timers pause during a swipe.
- Toast text is no longer selectable (`user-select: none`), so a mouse drag swipes the toast and does not start a selection.
- The toaster now loads `base/gesture.js`. `zazz-ui update` vendors it; a hand-written page that lists scripts one by one needs it too.

### dialog

- `translate` and `scale` join the `<dialog>` transition list, so a dialog moved with them (the drawer's drag, a drawer stacked behind another) eases back.
- The phone size (`--ui-dialog-mobile-size`) skips a dialog that is also a drawer.
- `--ui-dialog-transition-delay--end` defaults to `0ms` (was `150ms`), so a dialog starts closing as soon as it is dismissed.

### radio

- The checked dot is centered exactly. It used to sit up to a pixel off at fractional sizes, because its own box and mask tile snapped to the pixel grid separately from the circle. The dot is now a `radial-gradient` drawn over the whole circle, at the same size as before.
- **BREAKING** `--ui-radio-dot-mask` now covers the circle's whole padding box, not a `--ui-radio-dot-size` box. Migration: give a custom mask its own position and size, e.g. `url(star.svg) center / 50% no-repeat`.
- `--ui-radio-border-color--checked` defaults to `--ui-field-border-color--hover` (was `--color-primary`), and `--ui-radio-dot-size` follows `--ui-radio-size` (`calc(var(--ui-radio-size) * 0.85)`).

### fields

- **BREAKING** `--ui-field-inset-child-radius` is now `--ui-field-inset-radius`. It is computed from the field it sits in (`--ui-field-radius` minus `--ui-field-inset-p` and the border width) instead of `--radius-sm`, so inset parts stay concentric at any radius. Migration: rename the hook.
- **BREAKING** `--ui-field-addon-p` is now `--ui-field-inset-p`, and its default drops from `var(--spacing)` to `calc(var(--spacing) * 0.85)`. Input groups, password groups, the date picker button, and the tabs track all read it. Migration: rename the hook.

### input-group

- Addons, the password toggle, and the calendar picker button use `--ui-field-inset-p` and `--ui-field-inset-radius`.

### password-group

- The toggle uses `--ui-field-inset-p` and `--ui-field-inset-radius`.

### input

- `--ui-input-calendar-picker-radius` defaults to `--ui-field-inset-radius`.

### tabs

- The track takes the field family's metrics: `--ui-tabs-track-p` is `--ui-field-inset-p`, `--ui-tabs-track-gap` is `--ui-field-gap`, `--ui-tabs-gap` is `--ui-field-option-gap`, and the track and indicator borders read `--ui-field-border-*`. The indicator radius is the track radius minus the track padding, and `--ui-tabs-indicator-inset` defaults to half the track padding, so the indicator sits just inside the checked label.

### switch

- The thumb has a border in the field colors (it was transparent), and the checked track's border uses the field border colors instead of the track fill.

### slider

- The thumb is filled with `--color-primary` (was `--color-card`), with a `--ui-field-border-color` border.

### button

- `--ui-button-background-clip` defaults to `border-box` (was `padding-box`), so a translucent border sits over the fill instead of the page.

### tooltip

- The tooltip is outlined instead of shadowed: new `--ui-tooltip-border-width` (`1px`) and `--ui-tooltip-border-style` (`solid`), `--ui-tooltip-border-color` defaults to `--color-background`, and `--ui-tooltip-shadow` to `none`. Border utilities on the content apply to the arrow too.
- The arrow is hidden by default. Set `--ui-tooltip-display: block` to show it. It is square with only its tip rounded (`--ui-tooltip-arrow-radius`, default `0`), it continues the content's border, and it points the right way in RTL.
- The text uses the mono family (`--ui-tooltip-font-family`), and the new `--ui-tooltip-font-settings` hook sets its variation settings.

## 0.13.1 (2026-11-14)

### input

- A full-width date, time, `datetime-local`, month, or week input no longer overflows its container in iOS Safari. The iOS correction for WebKit's sizing bug subtracted the field's padding and border but not the extra inline padding a touch screen adds to reach the touch-target height.

## 0.13.0 (2026-11-13)

### base

- **BREAKING** Tiers with no use are gone, which takes about 10 KB off the built CSS (1 KB gzipped). The editor and `<ui-debug>` report each one as a tier the utility does not take. Migrate as follows:
  - `--isolation`, `--font-family`, and `--font-style` take no breakpoints. Set the base value.
  - `--border-style` takes no breakpoints. A border that changes with width changes its width: `--border--md: 0` or `--border-width--md`.
  - `--container-name` takes no breakpoints. Name the container at the base and switch it on with `--container-type--md`, or put the name in the shorthand (`--container--md: panel / inline-size`).
  - `--shadow-angle` takes no states. `--shadow--hover` or `--elevation--hover` changes one element's shadow; `--shadow-angle--md` still works.
  - No `--starting` tier where it had no practical use: on `--transition`, `--transition-duration`, `--transition-delay`, `--animation`, `--anchor-name`, `--position-anchor`, `--position-area`, `--text-wrap`, `--text-decoration`, `--border-style`, `--mix-blend`, and `--z`. Delete the declaration.
- **BREAKING** `--grid-cols: subgrid` and `--grid-rows: subgrid` are gone: subgrid is a display. `--display: subgrid` takes both axes' tracks from the parent grid, `--display: subgrid-col` the columns, and `--display: subgrid-row` the rows; each takes breakpoints, and the axis it does not take keeps its own `--grid-cols` or `--grid-rows`. Across breakpoints the highest tier that names a display or a count decides. Migrate `--display: grid; --grid-cols: subgrid` to `--display: subgrid-col`, both axes to `--display: subgrid`, and a tier (`--grid-cols--md: subgrid`) to `--display--md: subgrid-col`; the editor and `vp run lint:html` suggest the rewrite. `--template-cols: subgrid` and `--template-rows: subgrid` work as before.
- `--display: grid-gallery` is a grid that picks its column count from its child count: as many as fit in a row, up to six, each at least `--ui-gallery-min-w` wide (`20ch` by default), skipping a count that would leave one child alone in the last row. It takes breakpoints (`--display: flex-col; --display--md: grid-gallery`).

### carousel

- **BREAKING** The carousel runs on Embla v9 (`9.0.0-rc04`, pinned in the import map with new SRI hashes; update a hand-written import map to match). Core options pass straight through, so rename any v8 option attribute: the `startIndex` option is `data-carousel-start-snap`, `-watch-drag` → `-draggable`, `-watch-resize` → `-resize`, `-watch-slides` → `-slide-changes`, `-watch-focus` → `-focus`. `data-carousel-start-index` stays the kit's own dialog attribute (don't set it by hand). `data-carousel-drag-free="snap"` and `data-carousel-in-view-margin` are new. On Autoplay, `data-carousel-autoplay-jump` is now `-instant`; on Class Names, `data-carousel-class-names-dragging` is now `-pointer-down`. Code that calls `_emblaApi` / `<ui-carousel>.api` uses the v9 names: `goTo`, `goToNext`, `goToPrev`, `canGoToNext`, `canGoToPrev`, `selectedSnap`, `snapList`, and lowercase events (`reinit`, `pointerdown`, `slidesinview`); `init` is gone.
- Autoplay and Auto Scroll keep the kit's documented behavior, which the kit now implements itself because Embla v9 dropped the options. They play on init, and a drag or slide focus stops them. With `data-carousel-autoplay-stop-on-interaction="false"` (or `-auto-scroll-`), a drag or focus holds them and they resume after. `-play-on-init="false"` still leaves the plugin stopped. `-stop-on-mouse-enter` and `-stop-on-focus-in` are gone. A playing plugin keeps playing after a resize or breakpoint change, which re-creates it; on its own, v9 would leave it stopped. One change from v8: once an interaction has stopped a plugin, a resize no longer restarts it.

### tabs

- `data-tabs-variant="underline"` draws tabs without a track: the indicator is a 2px line under the checked label, or at its start edge with `data-tabs-orientation="vertical"`, and the labels use `--font-size-md`. `--ui-tabs-underline-width` and `--ui-tabs-underline-color` set the line.
- Tabs nested in a panel no longer hide the outer tabs' panels. The panel rules matched any tab list inside the root; they now match only the root's own list.

### toggle

- A disabled toggle with a variant keeps that variant's color, at 60% opacity as on the button. Every disabled toggle used to take the muted surface at 50%; now only the default one does.
- The `primary`, `secondary`, and `tertiary` variants hover and press with the button's lightness steps. They used to fade the fill to 90% and 80% alpha. `muted` fades toward the surface beneath, and `ghost` deepens its hover fill on press.
- The checked border is `--color-border` (was `--color-primary`), and the fill paints under it: `--ui-toggle-background-clip` defaults to `border-box`, and `--bg-clip` overrides it per element.
- A `<kbd>` in a toggle takes the compact key size, and one at either end of the content (a kbd group too) tightens that side's padding, as on the button.
- `data-toggle-size="sm"` uses `--font-size-xs`, and the cursor is `default` to match the button.

### utilities

- New example fragments for the display keywords: `gallery`, `subgrid`, `subgrid-col`, `subgrid-row`, `flex-reverse`, and `inline-flex`.

### debug

- `--grid-cols: subgrid` and `--grid-rows: subgrid` are reported under `not-integer`, with a suggestion that folds the keyword into the element's `--display`.
- The `tier-unsupported` warning names the utility, where it named the family: "`--z--md` uses a tier `--z` does not take".

## 0.12.3 (2026-11-12)

### slider

- The track fill moves again in Chromium and Safari. In 0.12.2's built `dist/zazz.css` the minifier folded the fill's named timeline into the `animation` shorthand, which browsers reject, so the fill stayed at the start. Only the built file was affected (CDN links and the package's `style` entry); `@zazz-ui/core/index.css` imports and `zazz-ui` vendored copies use the source and were fine.

### switch

- The thumb takes a border: `--ui-switch-thumb-border-width` and `--ui-switch-thumb-border-style` default to the field's, and `--ui-switch-thumb-border-color`, `--ui-switch-thumb-border-color--hover`, `--ui-switch-thumb-border-color--checked`, and `--ui-switch-thumb-border-color--checked-hover` default to `transparent`.
- The track is one border width taller, so the gap around the thumb is the same on every side, on and off. The thumb casts `--shadow-xs` (was `--shadow-sm`).

## 0.12.2 (2026-11-12)

### base

- `--color-input` in dark mode is the solid `--color-neutral-950`, where it was the `--color-tint-100` overlay.
- A padding tier written without its base (`--px--md: 4` with no `--px`) no longer applies to a slider, so it can't override the inline padding the slider's fill depends on.

### fields

- A field's hover border mixes 10% of `--color-foreground` into the border, where it mixed `--color-primary`.

### slider

- The track takes the field look: `--ui-slider-track-bg`, `--ui-slider-track-border-width`, and `--ui-slider-track-border-color` default to the matching `--ui-field-*` hooks, where they were `--color-muted` with a 1px muted border. The thumb is `--color-card` (was `--color-background`).
- The track fills from the start to the thumb in `--color-primary`. Set the color with `--ui-slider-fill-bg`, and fill from the thumb to the end instead with `--ui-slider-fill-side: end`.
- In Chromium and Safari, the fill needs the input to clip its overflow. A slider used with a mouse is now about 30px tall, and its track ends sit 3px in from each side to leave room for the focus ring. A thumb shadow larger than the default gets clipped, and padding utilities on the slider move the fill off the thumb.
- Right-to-left sliders have no fill in Chromium or Safari, because the two engines disagree on which way it should run. Firefox fills them.

### tabs

- The indicator is `--color-muted` with no shadow (`--ui-tabs-indicator-bg`, `--ui-tabs-indicator-shadow`), where it was `--color-card` with `--shadow-xs`.
- The track is tighter: `--ui-tabs-track-p` and `--ui-tabs-track-gap` are `0.35 * --spacing` (were `0.5`), and `--ui-tabs-gap`, between the tab list and the panels, is `0` (was `--space-xs`).

### tooltip

- An opening tooltip no longer flashes far from its trigger in Chromium when the page or a container around it is scrolled. Chromium misplaces one of the first two frames, so the opening fade now starts 34ms late and that frame is transparent. Closing is unchanged. A custom `--ui-tooltip-transition` gets the delay on its first entry.

## 0.12.1 (2026-11-12)

### base

- `--color-border` is an overlay now: `--color-shade-50` in light mode and `--color-tint-200` in dark, where it was the solid `--color-neutral-100` / `--color-neutral-800`. A border takes on the surface under it and the theme's neutral; on white it looks as before.
- `--color-shade-50` is a step darker (alpha 0.065, was 0.055), so `--color-muted` and the light-mode border read a little stronger.
- The tints (`--color-tint-*`) derive from `--color-neutral-50` instead of white, so a tinted neutral reaches the dark-mode overlays (`--color-muted`, `--color-muted-foreground`, `--color-faded`, `--color-input`, the border) the way the shades carry it in light mode. With the stock neutral, dark-mode overlays are a touch dimmer.
- New `--bg-clip` sets `background-clip` (`border-box`, `padding-box`, `content-box`, or `text`); `--bg-clip: text; --text: transparent` shows a background, such as a gradient, through the text. No tiers or states.
- Swap navigation leaves `history.pushState()` and `history.replaceState()` to the page. A script updating its own URL (a filter, a share code) no longer refetches and swaps the page and moves focus to its heading. Back and Forward still swap.
- The utilities layer is a little lighter: a utility without tiers resolves in its base rule, 31 fewer attribute selectors in all. Nothing renders differently.

### button

- `--bg-clip` on a button now beats its own `--ui-button-background-clip`.

### badge

- `--bg-clip` on a badge now beats its own `--ui-badge-background-clip`.

### card

- A card sets `background-clip: border-box`, so its background fills under a translucent border; `--bg-clip` overrides it.

### tabs

- The track's background is the field background (`--ui-tabs-track-bg: var(--ui-field-bg)`), so the tab list matches the inputs beside it.

## 0.12.0 (2026-11-11)

### base

- `--radius: var(--radius-full)` now switches the corner shape to `round`, like `--radius: full`; an explicit `--corner-shape` still wins. A radius hook (`--ui-button-radius: var(--radius-full)`) doesn't, so pair it with `--ui-button-corner-shape: round`.
- New shadow knobs on `:root`: `--default-shadow-intensity`, `--default-shadow-blur`, and `--default-shadow-distance` multiply every `--shadow-*` token and `--elevation` layer's alpha, blur, and offset. All three are `1`, so nothing changes until a theme sets them. `--elevation` follows a knob set on any subtree; like `--default-shadow-angle`, the `--shadow-*` tokens follow it on a subtree only where `--shadow-tint` or `--shadow-angle` is also set.
- `--corner-shape` now works in Safari, which ignored it and drew round corners.
- The CSP fallback (`Csp.start`), started on another document such as an iframe's, now also applies the root element's own style and elements added or changed later. Before, it applied only the elements already inside the root.
- `--pointer-events` takes breakpoint tiers (`--pointer-events: none; --pointer-events--md: auto`).
- New `--mask-linear` and `--mask-stops`: the mask twin of `--bg-linear` / `--bg-stops`, composed into an unrepeated `mask-image: linear-gradient(…)` that replaces any other mask on the element. No tiers or states. `<ui-debug>` and the lint rules flag one without the other.
- **BREAKING** `--display: grid` and `--display: inline-grid` default to `place-content: start stretch`, so a grid taller than its content keeps its rows at the top at their content height, where the browser's `normal` stretched them to fill. `--place-content` at any tier still wins. The default stays off on an element with `--place-items` or `--items`, on a `grid-pile` at any tier, and on primitives (`data-ui` or a tag form such as `<ui-accordion>`), so centering through item alignment works as before. The default follows the base `--display` only: a grid named only at a breakpoint (`--display--md: grid`) keeps `normal`, and `--display: grid; --display--md: flex-row` keeps `start` on its wrapped flex lines at `md`. Migrate a child's `--self: center` or `--self: end` in a sized grid by adding `--place-content: normal` to the grid.
- Touch screens: `--spacing-min` no longer grows by a tenth of `--spacing-touch-min`, so the spacing scale on a phone is the same as on a mouse (a step is 3.6px again, not 4.15px). Each control grows its own padding instead; its entry has the details.
- New `--spacing-control-min` (1rem): the smallest a checkbox, radio, switch, slider thumb, or combobox tag remove button gets, however small `--spacing` is.

### card

- New tag form, `<ui-card>`, for a card whose wrapper would otherwise be a `div`. `data-ui="card"` still works, and stays the form for `<article>` and `<form>` cards.
- New slots: `data-card-slot="header"`, `"body"`, and `"footer"` on a card's direct children. A header bleeds over the card's padding to its rounded edge when it is an `img`, `picture`, or `video`, a `figure` without a `figcaption`, or an element holding only an `img`, `picture`, or `video`. The bleed follows `--p` / `--ui-card-p`, not the per-side padding utilities.
- New `data-card-orientation="horizontal"`: the header takes a start column (`--ui-card-header-w`, default `40%`) spanning the rows, with the body above the footer in the end column. It needs a `header` slot, applies once the card's nearest container is at least 40rem (`sm`) wide, and stacks below that width. `"vertical"` names the default. A media header fills the column's height and crops to it (`object-fit: cover`), whether it is a bare `img` or `video` or one inside a `figure` or wrapper.
- New hooks `--ui-card-display` (`grid`) and `--ui-card-place-content` (`start stretch`). A card taller than its content, such as one stretched by its grid row, keeps its rows at the top instead of stretching them to fill. Set `--ui-card-place-content: normal` for the old behavior.
- A card's grid column is now `minmax(0, 1fr)`, so wide content no longer stretches it past its width.

### fields

- New `--ui-field-py` (`calc(var(--spacing) * 1.75)`, a length) keeps text off the border when `--spacing` is small. Buttons, toggles, tab labels, inputs, selects, the combobox, and OTP cells pad top and bottom by it or by a share of it.

### button

- New `--ui-button-py` (`var(--ui-field-py)`) pads the top and bottom. The `sm` sizes use `calc(var(--spacing) * 0.75)`, so a 16px icon still fits 24px.
- On a touch screen, a button that grows to the 44px floor adds half of that growth to each inline side, so the label sits evenly in the taller box (a default button gains about 6px a side). Nothing changes on a mouse, or on `sm`, `icon`, `icon-sm`, and link buttons.
- A link button's hover and pressed text are `--color-muted-foreground`. They were lighter and darker steps of `--color-primary`.

### toggle

- New `--ui-toggle-py` (`var(--ui-button-py)`) pads the top and bottom; the `sm` size uses `calc(var(--spacing) * 0.75)`.
- On a touch screen, a toggle that grows to the 44px floor adds half of that growth to each inline side. Nothing changes on a mouse or on the `sm` sizes.

### badge

- New `--ui-badge-py` (`calc(var(--spacing) * 0.75)`) pads the top and bottom, small enough to fit the default height in a browser without `text-box` trim.
- A badge's `--h` is now a minimum (`block-size: fit-content` over `min-block-size`), so the label and its padding can outgrow it. A flex row still doesn't stretch it.
- A link badge's hover and pressed text are `--color-muted-foreground`. They were lighter and darker steps of `--color-primary`.

### tabs

- New `--ui-tabs-label-py` (half of `--ui-field-py`) pads a label's top and bottom.
- On a touch screen, a label that grows to the 44px floor adds half of that growth to each inline side.

### input

- An input keeps its fixed height but never gets shorter than one line plus `--ui-input-py` (`var(--ui-field-py)`) and the border above and below. At the default spacing the floor sits below the height, so inputs look the same.
- On a touch screen, an input that grows to the 44px floor adds half of that growth to each inline side.

### select

- A select keeps its fixed height but never gets shorter than one line plus `--ui-select-py` (`var(--ui-field-py)`) and the border above and below. Options pad top and bottom by the new `--ui-option-py` (`var(--ui-button-py)`).
- On a touch screen, a select that grows to the 44px floor adds half of that growth to each inline side.

### combobox

- The control keeps its fixed height but never gets shorter than one line plus `--ui-field-py` and the border above and below.
- On a touch screen, the control adds half of its growth to the 44px floor to each inline side.
- A tag's remove button is at least `--spacing-control-min` square, and its glyph keeps `--ui-combobox-tag-remove-size` inside it. The button's added height overlaps the tag's padding, so the tag keeps its height.

### input-group

- On a touch screen, a group that grows to the 44px floor adds half of that growth to each inline side of its input. A group with its own `--ui-input-group-min-h` pads by the growth past that height.

### password-group

- On a touch screen, a group that grows to the 44px floor adds half of that growth to each inline side of its input.
- The group never gets shorter than one line plus its input's top and bottom padding.

### otp

- A cell keeps its size but never gets smaller than one digit plus `--ui-otp-cell-py` (half of `--ui-field-py`) and its border on each side, so it stays square at a small `--spacing`.

### textarea

- **BREAKING** `--ui-textarea-p` is split into `--ui-textarea-px` (`var(--ui-field-px)`, as before) and `--ui-textarea-py` (`var(--ui-field-py)`); the old hook matches nothing, and top and bottom padding drop from 10px to 7px at the default spacing. Migrate `--ui-textarea-p: X` to `--ui-textarea-px: X; --ui-textarea-py: X`.

### callout

- **BREAKING** A callout taller than its content, such as one stretched by its row, keeps its rows at the top (`align-content: start`) instead of stretching them to fill. A tier-only `--place-content--md` on a callout now needs a base value. Set `--place-content: normal` for the old behavior.

### dialog

- **BREAKING** A dialog's body keeps its rows at the top (`align-content: start`) when it is taller than its content, as in the full-screen phone dialog. A tier-only `--place-content--md` on the body now needs a base value. Set `--place-content: normal` for the old behavior.

### layout

- **BREAKING** A layout taller than its content, such as one with `--min-h`, keeps its rows at the top (`align-content: start`) instead of stretching them to fill. A tier-only `--place-content--md` on a layout now needs a base value. Set `--place-content: normal` for the old behavior.

### accordion

- New layout hooks, each read behind the utility of the same name: `--ui-accordion-display`, `--ui-accordion-flex-direction`, `--ui-accordion-flex`, and `--ui-accordion-w` on the root; `--ui-accordion-item-display`, `--ui-accordion-item-flex-direction`, and `--ui-accordion-item-flex` on each `<details>`; `--ui-accordion-summary-display`, `--ui-accordion-summary-items`, `--ui-accordion-summary-justify`, and `--ui-accordion-summary-min-h` on the summary. Redefine one on `:root` to re-skin every accordion; a utility on the element (`style="--justify: start"`) still wins. The summary's touch floor sits under `--ui-accordion-summary-min-h` rather than replacing it.
- A `<summary data-ui="button">` keeps the button's own min height and touch padding; the accordion's summary floor applies only to a plain summary.
- **BREAKING** The root and each item are a flex column (they were a grid). Grid utilities on them (`--template-cols`, `--place-items`, `--auto-rows`) no longer apply, wide content can no longer stretch the column, and spare height in a fixed-height flex parent lands below each item's content instead of stretching its summary row. A bare `--display: flex` keeps the column; use `--display: flex-row` to lay the items out in a row. Migrate a grid layout on the root by moving it to a wrapper, or set `--display: grid` with the grid utilities on the root.
- The reset-layer private `--details-content-transition` is now `--_details-content-transition`, the prefix every private carries. It was never a hook.

### slider

- On a touch screen the thumb takes a 44px hit area, as checkbox, radio, and switch already do. The visible thumb keeps its size inside a transparent border that fills out the rest. On touch, the thumb's border and focus ring draw inside it, it loses its drop shadow, and at either end of its range it stops as far short of the track end as that border is wide (14px at the default size). Nothing changes on a mouse.
- The thumb now sits centered on the track at any size. It used to sit centered only at the default `--spacing`.
- The thumb (`--ui-slider-thumb-size`) and track (`--ui-slider-track-h`) floor at `--spacing-control-min`, so at the default spacing they stay 16px and 6px instead of shrinking with the fluid scale.
- **BREAKING** `--ui-slider-thumb-border` is split into `--ui-slider-thumb-border-width` and `--ui-slider-thumb-border-color`, and `--ui-slider-track-border` into `--ui-slider-track-border-width` and `--ui-slider-track-border-color`; the old hooks match nothing. Migrate `--ui-slider-thumb-border: 2px solid red` to `--ui-slider-thumb-border-width: 2px; --ui-slider-thumb-border-color: red`.
- **BREAKING** `--ui-slider-thumb-shadow` must be a shadow, never `none`: it now shares a `box-shadow` list with the thumb's border and ring, and `none` drops all three. Use `0 0 transparent`.

### checkbox

- A checkbox is never smaller than `--spacing-control-min`, even with a `--size` utility.

### radio

- A radio is never smaller than `--spacing-control-min`, even with a `--size` utility.

### switch

- The track is never shorter than `--spacing-control-min` (`--ui-switch-track-w` and `--ui-switch-track-p` floor with `max()`), so at the default spacing on a narrow screen the switch is 16px tall, up from about 14.4px.

## 0.11.0 (2026-11-09)

### base

- Touch targets: `--spacing-touch-min` (44px, the WCAG 2.5.5 AAA size and Apple's minimum; 2.5.8 AA asks for 24px) is the smallest tappable box on a touch screen. Under `@media (not (hover: hover))` it feeds `--_touch-min`, which every interactive primitive reads, and `--spacing-min` grows by a tenth of it (a phone step goes 3.6px to 4.15px) so padding loosens with the floor; on a mouse it is `0px`, so desktop layouts are unchanged. Buttons and toggles (default and `icon` sizes), inputs, selects and their option rows, the combobox control, OTP cells, input-group and password-group shells and addons, tabs labels, accordion summaries and the range input grow to the floor. Checkboxes, radios, switches, clickable badges, `sm` / `icon-sm` buttons and toggles and the combobox tag-remove keep their size and extend an invisible `::after` hit area to it instead (a `--after-*` utility on one of these replaces that hit area). Hit areas of tightly packed small controls overlap on touch; the later sibling wins. `variant="link"` buttons stay text-sized. Set `--spacing-touch-min: 0px` to opt out.
- `--gutters` defaults to `--space-sm` (was `--space-md`), so layout bands and `full` dialogs sit closer to the screen edge. Set `:root { --gutters: var(--space-md) }` to keep the old width.

### dialog

- The phone model is reworked. Below the `sm` band the full-screen size now applies on touch screens only (`(not (hover: hover))`), so a narrow desktop window keeps its preset. The dialog is `100dvi × 100dvb` with no margin; the content slot stretches to the full height and clears the home indicator (`env(safe-area-inset-bottom)`); the body slot fills the middle row, so a footer sits at the bottom of the screen and only the body scrolls. These two slot rules outrank a consumer's own cap on the same element (they are not wrapped in `:where()`), so a palette's list limit gives way to the screen; utilities still win through the layer order.
- The backdrop is clipped and contains overscroll.
- **BREAKING** `--ui-dialog-border` is split into `--ui-dialog-border-width`, `--ui-dialog-border-style`, and `--ui-dialog-border-color`; the old hook matches nothing. Migrate `--ui-dialog-border: none` to `--ui-dialog-border-width: 0`, and a full shorthand to the three hooks.

### command

- The dialog form rides the dialog: in `command-dialog.html` the panel's parts carry `data-dialog-slot="content | header | body | footer"` beside their `data-command-slot`, so the dialog owns the grid, the body scroller (the list, which also gets the scroll-fade mask), and the phone's full-height model: the footer sits at the bottom of the screen and the list grows to fill it, where before it stopped at `--ui-command-max-h` with empty space below. The list contains overscroll in both forms. Add the dialog slots to an existing palette dialog to get the same.

### mobile-menu

- **BREAKING** The slots carry `data-dialog-slot` beside `data-mobile-menu-slot` (viewport = `content`, then `header`, `body`, `footer`), so the dialog owns the grid, the body scroller, and the safe-area padding. A menu without them loses its layout: the footer no longer sits at the bottom and a long menu doesn't scroll. Add the four `data-dialog-slot` attributes to your menu's slots. Fix: the viewport capped itself at `100svh` inside a `100dvb` dialog, which left a gap under the footer when the browser bars collapsed. Dead `position: sticky` on the header and footer, a duplicate `overflow: clip`, and a redundant `inline-size` are gone.
- The `slide-right` animation enters from the inline-start edge in RTL.

### lightbox

- Fix: the content and carousel sized themselves with `100svh` inside a `100dvb` dialog; they take `100%` now. The dialog form sets `--ui-dialog-border-width: 0` instead of the retired `--ui-dialog-border`.

### alert-dialog

- The example's footer moves inside the content slot, as in the dialog's own example, so it takes the content grid's last row.

### popover

- Transform origins on the inline sides mirror in RTL. `transform-origin` has no logical keywords, so the placement matrix names the inline edge through two private properties that `:dir(rtl)` swaps. Origins follow the declared side, not an active position-try fallback.

### tooltip

- Hidden on touch screens (`not (hover: hover)`): there is no hover to show one, and a tap would open it on top of the control's own action. Keep anything a phone user needs in visible text.
- RTL: `data-popover-side="left | right"` origins, slide-in, and the arrow mirror; the arrow is placed with logical insets.

### navigation-menu

- Submenu transform origins mirror in RTL, as in popover.

### select

- Picker transform origins mirror in RTL, as in popover.

### scroll-fade

- The RTL fade direction reads `:dir(rtl)`, so it follows an inherited or auto direction, not only a `dir="rtl"` attribute.

### radio

- The dot is `1.125em` (was `1em`), and the indicator paints to the border box.

## 0.10.0 (2026-11-06)

### base

- **BREAKING** Switches are gone: `data-ui` holds identities only, and `base/_switches.css` is deleted (ADR-0013 amendment 4). The old tokens match no rule, so migrate each one:

  | Old `data-ui` token               | Replacement                                                                |
  | --------------------------------- | -------------------------------------------------------------------------- |
  | `sr-only`                         | `--sr: only`                                                               |
  | `pile`                            | `--display: grid-pile`                                                     |
  | `isolate`                         | `--isolation: isolate`                                                     |
  | `not-prose`                       | `data-prose-slot="end"`                                                    |
  | `truncate`                        | `--text-wrap: truncate`                                                    |
  | `spin`, `ping`, `pulse`, `bounce` | `--animation: var(--spin)`, `var(--ping)`, `var(--pulse)`, `var(--bounce)` |
  | `divide-x`, `divide-y`            | `--divide-x: 1`, `--divide-y: 1`                                           |
  | `container`                       | `--container-type: inline-size`                                            |
  | `theme-dark`, `theme-light`       | `data-theme="dark"`, `data-theme="light"`                                  |

- **BREAKING** The color scheme pin is `data-theme="dark" | "light"` on any element, and scopes nest. The head's theme script sets `document.documentElement.dataset.theme`; a toggle that edited `data-ui` must do the same.
- **BREAKING** Content that loses its `style` attribute to a sanitizer loses these too: switches survived that, and utilities don't. Text marked `--sr: only` is visible on such a page, and nothing in the kit puts it back. Under a Content Security Policy that blocks the attribute, `--sr` and `--display: grid-pile` still apply, because their rules match the attribute text; the others wait for `base/csp.js` (ADR-0016 amendment).
- The cascade gains a sublayer after `ui.utilities`: `@layer components, plugins, utilities, sr`. It holds `--sr` alone.
- New `--sr`: `only` hides an element visually and keeps it in the accessibility tree, and a tier's `none` gives the element back its own styles (`--sr: only; --sr--md: none`). Breakpoints, no states.
- New `grid-pile` keyword on `--display`: a grid with every direct child in one cell, centered. It beats a primitive's own alignment while active; a child's own placement, `--place-items`, and `--items` win over it.
- New `--isolation`: `isolate` or `auto`, with breakpoints.
- `--text-wrap` takes `truncate` (one line, ending in an ellipsis) and `none` (plain wrapping), at breakpoints and states. It beats a primitive's own overflow while active, and `--overflow` wins over it. It also applies under a CSP that blocks `style`, with no JavaScript, as `--sr` and `grid-pile` do. A flex item also needs `--min-w: 0`. A multi-word value like `wrap balance` isn't supported.
- New `--animation`, with breakpoints and states, takes any animation value. New tokens `--spin`, `--ping`, `--pulse`, `--bounce`, and `--default-animation` (`1s`, the default easing, `infinite`, so `spin var(--default-animation)` works). The keyframes `spin`, `ping`, `pulse`, and `bounce` sit in the lowest layer, so a page's own keyframes of the same name win. Reduced motion stops every `--animation` value.
- **BREAKING** `--divide` no longer sizes a token; on its own it now draws both axes. `data-ui="divide-y" style="--divide: 2"` is `--divide-y: 2`.
- New `--divide-x` and `--divide-y`. With `--divide`, all three take the `--border` grammar plus `none`, with breakpoints, and an axis beats `--divide`. A child's border utilities override the divider. `--divide: 1` on a single flex row draws a bottom border too, so use `--divide-x` there.
- New `--container` (the `name / type` shorthand, or `none`), `--container-name`, and `--container-type`, with breakpoints. `--container: inline-size` sets a name, not a type. On a sticky element use the longhands: the shorthand drops the scroll-state type, and the audit warns.
- `--space-x` and `--space-y` in Safari: sibling containers all took the first gap. The slots now inherit, so a gap change restyles the subtree.
- **BREAKING** The status roles are surfaces now. `--color-info`, `--color-success`, `--color-warning`, and `--color-destructive` were solid inks with white `-foreground`; each is now a pale surface (dark in dark mode), and its `-foreground` is the same hue at 4.5:1 or better on it. Status text, borders, rings, and accents read `-foreground`. A solid status fill was `--bg: var(--color-destructive); --text: var(--color-destructive-foreground)`; for the same look now, use `--bg: var(--color-destructive-foreground); --text: var(--color-background)`.
- The muted and faded foregrounds step one stop darker in dark mode (`--color-tint-700`, `--color-shade-700`), and the shade and tint alphas are solved for even perceived lightness steps, so a `--color-shade-500` backdrop is a touch lighter than before.
- New `--radius-corner-shape` token (`superellipse(1.3)`), the curve every radius utility and primitive corner takes, and a `--corner-shape` utility for one element. `--radius: full` and the round controls (radio, switch, slider, progress, meter) stay `round`. Browsers without `corner-shape` keep plain rounded corners.
- The spring easing is retuned to settle within 0.1% of its end, with `--spring-duration` at `0.25s` (was `0.333s`) and a closer `--bezier-easing` fallback; the fallback now applies through `@supports not (transition-timing-function: linear(0, 1))`, so the token holds one value per engine. Reduced motion eases out instead of in and out.
- `h4` to `h6` take `text-wrap: pretty` only where the engine supports it (`@supports`), so Firefox keeps `wrap` instead of resetting the property.
- The reset's inline `code` border is three hooks, `--code-border-width`, `--code-border-style`, and `--code-border-color`, in place of `--code-border`, and the chip has a hair of block padding.

### prose

- **BREAKING** `data-ui="not-prose"` is `data-prose-slot="end"`, which ends prose for a subtree. `data-prose-slot="start"` inside one turns prose back on. Both work only inside `data-ui="prose"`, and `data-prose-size` on a start slot does nothing.

### group

- New primitive folder with a tag form, `<ui-group>`: a block by default, while `data-ui="group"` keeps its host's display. A custom element never matches `:disabled`, so `<ui-group>` takes `aria-disabled="true"` with a role that allows it.

### button

- Hooks `--ui-button-corner-shape` (defaults to the field's) and a `--_button-corner-shape` private a group can set. The disabled opacity is `0.6` (was `0.5`), and the default variant's hover is `--color-muted`, deepened on press, as the ghost variant's already was.

### badge

- Hook `--ui-badge-corner-shape`. A disabled badge (`disabled` or `aria-disabled="true"`) mutes like a disabled button, and the `outline` variant draws no shadow.

### callout

- Status variants use the role's surface and `-foreground` directly, like badge and button, instead of a tint mixed from the old solid ink. Hook `--ui-callout-corner-shape`.

### switch

- **BREAKING** `--ui-switch-thumb-bg--hover` is gone; the thumb no longer changes on hover. New `--ui-switch-thumb-bg--checked` colors it on. The thumb sits on `--color-card` with `--shadow-sm`, and the track's border and hover come from the `--ui-field-*` family, with hooks `--ui-switch-track-border-*`, `--ui-switch-track-radius`, `--ui-switch-thumb-radius`, `--ui-switch-corner-shape` (`round`), and `--ui-switch-cursor`.

### tabs

- The track and the indicator take a border: hooks `--ui-tabs-track-border-width` / `-style` / `-color` (1px solid `--color-border`) and `--ui-tabs-indicator-border-*` (transparent by default), with corner-shape hooks for both.

### meter

- The bar colors read the status `-foreground` roles, so they stay legible on the pale surfaces. Hook `--ui-meter-corner-shape` (round).

### dialog

- `--ui-dialog-h` keeps a keyword default while `--h` and its tiers take a scale number or a length; a keyword tier needs a base `--h`. Hook `--ui-dialog-corner-shape`.

### textarea

- `--ui-textarea-min-h` and `-max-h` take a scale number or a length, not a keyword. Hook `--ui-textarea-corner-shape`.

### fields

- Invalid fields show the destructive surface with `-foreground` text, border, and ring. New `--ui-field-corner-shape` and `--ui-field-group-corner-shape`, which input, select, textarea, otp, the input and password groups, tabs, and the switch default to.

### card

- Every other primitive with a radius gains a `--ui-<primitive>-corner-shape` hook too: card, kbd, tooltip, popover, menu, select, option, input, checkbox, otp, button group, toggle group, navigation menu, lightbox, toaster, slider, radio, and progress. Each defaults to `--radius-corner-shape` or to the family it follows.

### debug

- New `retired-token` audit rule flags each old `data-ui` token and names the replacement, in `<ui-debug>`, the ESLint plugin, and the language server.

## 0.9.1 (2026-11-03)

### base

- Fix: the `zazz:dialog-open` and `zazz:dialog-close` events stopped firing after the first swap navigation (`data-ui-navigation="swap"`), which replaces the whole `<body>` the dialog observer was watching. The observer now watches the document root, which stays put for the page's lifetime.

### debug

- Fix: a `<ui-debug>` kept across a swap navigation went on watching the old `<body>`, so it never re-audited the new page. It now watches the document root and audits the current page on every run.

### button

- Fix: the `ghost` variant's hover surface is `--color-muted` again, and its active state deepens that same tint (one and a half times its alpha) instead of an opaque mix of foreground into background. A ghost button over a card or an image now shows what is beneath it, and the tint follows a retheme of `--color-muted`.

### badge

- Fix: the `ghost` variant's hover and active surfaces match the button's: `--color-muted`, deepened on press, translucent over whatever is beneath.

### combobox

- New `value` property on `<ui-combobox>`, mirroring `<select>.value`: reading it gives the selected row's form value (the empty string when nothing is selected); setting it moves the selection, the label, and the hidden input without focusing the input or dispatching `change`. A value no row carries clears the selection; in the multiselect variant the value becomes the whole selection.

## 0.9.0 (2026-10-30)

### base

- The type scale is computed from a few controls instead of Utopia-generated `clamp()`s. `--typeset-base-min`/`-max` set the md size and `--typeset-scale-min`/`-max` the ratio between steps (`lg` is one step, `display` eight), both growing across the new fluid range `--fluid-min` to `--fluid-max` (25rem to 80rem). `sm`, `xs`, and `2xs` take their own `-min`/`-max` multiples of the base. The defaults reproduce the old sizes at both ends of the range; between them, headings sit slightly smaller because the ratio interpolates, not each size. Retune by changing the controls. Redeclaring one `--font-size-*` on `:root` still works, except inside a `data-prose-size` article, which recomputes the scale.
- `--fluid` is a plain 0-to-1 number across the fluid range, built with `tan(atan2())` (a stand-in for `progress()` that every engine supports), for use in any `calc()`.
- `--spacing` is computed from `--spacing-min` and `--spacing-max` (0.225rem and 0.25rem, as before) on the same range. Pinning `--spacing` still works.
- Fix: `--font-size-sm`, `-xs`, and `-2xs` were meant to grow with the viewport, but their clamps always resolved to the max (0.8, 0.64, and 0.5787rem). Those are now the defaults at both ends, so nothing changes on screen; set the `-min` controls to make them fluid.
- `--_paragraph-spacing-multiplier` is now public as `--paragraph-spacing-multiplier`.
- **BREAKING** Prose hook `--ui-prose-figcaption-margin` (a four-value shorthand) is `--ui-prose-figcaption-mt`, one length applied as `margin-block-start`. The default is unchanged. (Prose styles ship in `base/_typography.css`.)

### prose

- New presets `data-prose-size="sm"` (compact: 0.875 times the base, leading 1.5, three quarters of the spacing) and `"lg"` (reading: 1.125 times the base, leading 1.8, a quarter more spacing). A preset recomputes the type scale for that article and composes with the `:root` controls.
- New hook `--ui-prose-flow` (default 1) multiplies the space between prose blocks.

### fields

- **BREAKING** Hooks renamed after the utilities they back: `--ui-field-horizontal-align-items→-horizontal-items`, `--ui-field-horizontal-justify-content→-horizontal-justify`, `--ui-field-addon-padding→-addon-p` (read by input-group and password-group).

### checkbox

- **BREAKING** Hook `--ui-checkbox-foreground` is `--ui-checkbox-glyph-color`: a role word belongs to `--color-*`; a part's tint is `-color`.

### radio

- **BREAKING** Hook `--ui-radio-dot-foreground` is `--ui-radio-dot-color`.

### switch

- **BREAKING** Hook `--ui-switch-track-padding` is `--ui-switch-track-p`.

### tabs

- **BREAKING** Hook `--ui-tabs-track-padding` is `--ui-tabs-track-p`.

### command

- **BREAKING** Hook `--ui-command-group-label-padding` is `--ui-command-group-label-p`.

### mobile-menu

- **BREAKING** Hook `--ui-mobile-menu-header-padding-inline` is `--ui-mobile-menu-header-px`, matching `-header-py` beside it.

### layout

- **BREAKING** Hook `--ui-layout-template-columns` is `--ui-layout-template-cols`, matching `--ui-field-template-cols` and the `--template-cols` utility.

### lightbox

- **BREAKING** Hook `--ui-lightbox-thumb-columns` is `--ui-lightbox-thumb-cols`.

## 0.8.4 (2026-10-28)

### button

- Hover and press change lightness instead of opacity, so a button floating over an image or another surface stays solid. `primary`, `secondary`, and `tertiary` move their lightness 20% (hover) and 30% (active) of the way toward the page: lighter in light mode, darker in dark. The `link` variant's text does the same at 40% and 50%.
- The `muted`, `ghost`, and status (`info`, `success`, `warning`, `destructive`) surfaces are opaque: the old tint mixed into `--color-background`, so they look the same on the page and no longer show what is behind them. On a card they keep the page's tint instead of the card's. Hover and active step lightness down by 0.025 and 0.05, like the default variant. `muted` is built from `--color-foreground` (5%, 10% in dark), so it no longer follows a retheme of `--color-muted`. Status text still holds 4.5:1 in every state.
- New hook `--ui-button-background-clip` (default `padding-box`, as before).

### badge

- Same state and surface changes as the button: lightness instead of opacity on hover and press, and opaque `muted`, `ghost`, and status surfaces.
- An interactive badge with no variant hovers and presses like the default button: `--ui-badge-bg--hover` and `--ui-badge-bg--active` step `--color-background` down by 0.025 and 0.05 in lightness, where they were `--color-muted` and a lighter muted. Set the two hooks back to `var(--color-muted)` to keep the old look.
- New hook `--ui-badge-background-clip`. Its default is `border-box`, so a badge's background now runs under its border; set it to `padding-box` for the old look.

### callout

- The status variants' surfaces are opaque, matching badges and buttons: the status color mixed 10% (20% in dark) into `--color-background`. The faint status border is unchanged.

## 0.8.3 (2026-10-23)

### carousel

- Fix: with the `autoplay` plugin, Next could move two slides. Prev/Next, the dots, the thumbs, and the arrow keys didn't count as interaction for Autoplay or Auto Scroll (the plugins only count a pointer-down on the viewport), so a timer tick landing just after a click moved a second slide. A manual step now stops the plugin, or restarts its delay with `data-carousel-autoplay-stop-on-interaction="false"`, as Embla's own examples do. Embla stays on 8.6.0, its latest stable release.
- Fix: every DOM insertion on a page with the carousel stylesheet restyled the whole page. The page-wide grabbing cursor came from a `body:has(<dragging viewport>) *` rule, and a `:has()` anchored on `body` with a subject below it makes the engine re-evaluate every element on any insertion (12,307 elements, 103 ms, on a 12k-element test page; 7 elements without the rule). `embla.js` now writes `data-ui-dragging` on the root for the drag, and the rule reads that. A static test keeps the shape out of the kit.

### popover

- Fix: the shared surface chrome (border, padding, min and max width) matched `[popover]` at full specificity, so a primitive that is itself a popover lost its own overrides to it, whatever the import order. The toaster region showed a popover border and padding. The rule is now `:where([popover])`, like the rest of the kit's roots, so a later stylesheet's rule wins.

### switch

- The unchecked track is `--color-input` instead of `--color-muted`, so it matches the inputs beside it; set `--ui-switch-track-bg` to keep the old color.

### base

- `--color-shade-50` and `--color-tint-50` are 5% opacity instead of 4%.
- New utilities `--space-x` and `--space-y`, Tailwind's `space-x` / `space-y`: on a container, a margin after each direct child but the last (inline end for `x`, block end for `y`). They take a scale number or a length, state and breakpoint tiers on the container (`--space-y: 2; --space-y--md: 4`, `--group-space-x--hover`), and need a base. A child's own margin utility wins, and a container nested on the same axis takes its parent's gap for its own margin. They read the container through a style query, so engines without style queries on custom properties (before Chrome 111, Safari 18, Firefox 151) show no space. With `--z` states, the generated layer is 24.7 KB with Brotli; the ratchet moves to 25 KB.
- The small shadow tokens are visible now. `--shadow-2xs` and `--shadow-xs` were a single layer at 1–2% opacity, close to invisible. The heights are respread to 1 (`2xs`), 1.5 (`xs`), 2.5 (`sm`), 4 (`md`, unchanged), 7 (`lg`), 11 (`xl`), and 16 (`2xl`, unchanged). Everything below `md` is darker, including a `floating` card's resting `sm`; `lg` and `xl` are a little shallower. `--elevation` is unchanged, so `--elevation: 1.5` now matches `--shadow-xs`.
- `--z` takes state tiers: `--z--hover`, `--z--focus-visible`, `--group-z--hover`, and the rest. A tier works without a base value (`--z--hover: 1` alone leaves `z-index` at `auto` at rest), and a primitive that sets its own `z-index` keeps it.

## 0.8.2 (2026-10-20)

### dialog

- The page holds still under a modal. Chromium 144 and Firefox 150 already contained wheel and touch scrolling through `overscroll-behavior: contain` on the dialog and its backdrop; WebKit only honours it on a box that overflows, which the backdrop and a short dialog never do. While a modal is open the root now also gets `overflow: hidden` with `scrollbar-gutter: stable`. The gutter is the width of the scrollbar it replaces, so nothing shifts on open or on close and the scroll position survives; where scrollbars take space, a strip the colour of the page background sits where the track did until the dialog closes. On a phone with the keyboard open, iOS can still scroll the page to reveal the focused control; the dialog is pinned to the viewport, so the page only shows through the backdrop.
- Fix: the open dialog is `display: grid` again (it went missing with the `--ui-dialog-display` token in 0.2.0), so the content slot is capped by the dialog's height instead of sizing it, and each slot owns its row whatever the order it comes in. A tall body scrolls on its own inside the cap while the header, the footer, and the close button hold still. Before, a tall dialog scrolled as a whole and carried the close button away, and a dialog with a body and nothing else never got a cap at all.
- New hook `--ui-dialog-mobile-size`: below the `sm` band every dialog takes its size over `data-dialog-size`. The default is `layout-bleed`, edge to edge with no page behind it, so **a dialog on a phone now opens full-screen unless you say otherwise**; `layout-full` keeps the gutters and `none` keeps the preset. It is read through a style query on the dialog's parent: set it on `:root` for the site, or on one dialog's parent for that dialog alone. Style queries are Chrome 111, Safari 18, and Firefox 151; an older engine keeps the preset.

### input

- Fix: on iOS, `date`, `time`, `datetime-local`, `month`, and `week` inputs drew their padding and border outside `width: 100%` (webkit.org/b/301648), so a full-width field overflowed its column by the padding and border. An iOS-only rule takes both back out of the inline size, and they line up with the text inputs beside them.

## 0.8.1 (2026-10-19)

### scroll-fade

- Fix: the fades never ran from the single-file bundle (`dist/zazz.css`, which the CDN snippets load). The minifier folded `animation-timeline` into the `animation` shorthand (parcel-bundler/lightningcss#1369), browsers drop a shorthand that names a `scroll()` timeline, and the registered fade depths stayed at 0, so a scroller showed a hard edge. The timeline longhands now sit in a block of their own, and a bundle test guards the output. Vendored and `index.css` consumers were never affected.

## 0.8.0 (2026-10-19)

### base

- New utilities `--filter`, `--backdrop-filter`, and `--mix-blend` set `filter`, `backdrop-filter`, and `mix-blend-mode`. They take state tiers (`--filter--hover`, `--group-mix-blend--hover`), work tier-only (`--filter--hover: blur(2px)` alone leaves the element unfiltered at rest), and have pseudo-element forms (`--before-filter`, `--after-mix-blend`). With everything below, the generated utility layer is 23.4 KB with Brotli.
- **BREAKING:** `--rounded` is now `--radius`. A number is a step on the spacing scale times `--radius-multiplier`, so `--radius: 2.5` is `--radius-md` (0.5 `2xs`, 1 `xs`, 1.5 `sm`, 4.5 `lg`, 7 `xl`, 10 `2xl`); a length passes through, and `full` is the pill. It takes states and breakpoints and works tier-only. A value with several corners no longer works: round two corners with the new `--radius-t`, `--radius-b`, `--radius-l`, and `--radius-r` (logical, breakpoint tiers), as in `--radius-t: 2.5` for a card's media. A primitive's main radius hook takes one number or length the same way, so a hook value with several corners (`8px 8px 0 0`) now renders square. **Migration:** rename `--rounded` to `--radius` (`--before-rounded` to `--before-radius`), and the `--ui-<primitive>-rounded` hooks to `--ui-<primitive>-radius` (listed under each primitive below).
- **BREAKING:** `--shadow` takes a token or any box-shadow; the size words are gone. **Migration:** `--shadow: md` → `--shadow: var(--shadow-md)`, at every tier.
- **BREAKING:** `--shadow-hue` is now `--shadow-tint`. **Migration:** rename it.
- The `--shadow-2xs` … `2xl` tokens are redrawn as four layers from the same formula as `--elevation`, at heights 0.25 to 16, and generated into the new `base/_shadows.css`. Every layer blurs by at most its distance and pulls in by a negative spread, so a shadow never shows above the element or past its sides: the light is overhead, and the higher the layer the more its sides draw in. Shadows across the kit change; `xs` and `2xs` are lighter than before.
- New utility `--elevation`: a height (a number) drawn as a four-layer `box-shadow` with the elevation formula. `--elevation: 4` uses the same layers as `--shadow-md`; the far layers fade in and darken as the number rises. It shares one `box-shadow` with the `--ring*` utilities and `--shadow` (the rings first, behind a primitive's focus ring; an explicit `--shadow` wins), takes states and breakpoints, works tier-only on a plain element, and replaces a primitive's resting shadow where set. A negative height draws like its absolute value, and a word draws nothing. It doesn't touch `filter`, so `--filter` and `--elevation` never interfere.
- New token `--default-shadow-angle` (`0deg`, down) sets the direction of every shadow on the page; `--shadow-angle` still turns it for an element and its subtree.
- `--top`, `--right`, `--bottom`, and `--left` take `auto`, at any breakpoint, so a side can be released where it was set: `--bottom: 0; --bottom--lg: auto` sticks to the bottom below `lg` only. `--inset`, `--inset-x`, and `--inset-y` stay length-only (each keyword costs about 16 `[style*=]` substrings).
- `--tracking-display` and `--tracking-h1` are looser: `-0.025em`, from `-0.05em`.

### badge

- The `primary`, `secondary`, and `tertiary` variants show hover and press more clearly: the background drops to 80% opacity on hover (from 90%) and 70% when active (from 80%).
- **BREAKING:** renamed with `--radius`: `--ui-badge-rounded` → `--ui-badge-radius`. `--ui-badge-radius` also takes a number (`2.5`).

### button

- The `primary`, `secondary`, and `tertiary` variants show hover and press more clearly: the background drops to 80% opacity on hover (from 90%) and 70% when active (from 80%).
- **BREAKING:** renamed with `--radius`: `--ui-button-rounded` → `--ui-button-radius`. `--ui-button-radius` also takes a number (`2.5`).

### button-group

- **BREAKING:** renamed with `--radius`: `--ui-button-group-rounded` → `--ui-button-group-radius`. `--ui-button-group-radius` also takes a number (`2.5`).

### callout

- **BREAKING:** renamed with `--radius`: `--ui-callout-rounded` → `--ui-callout-radius`. `--ui-callout-radius` also takes a number (`2.5`).

### card

- **BREAKING:** renamed with `--radius`: `--ui-card-rounded` → `--ui-card-radius`. `--ui-card-radius` also takes a number (`2.5`).

### checkbox

- **BREAKING:** renamed with `--radius`: `--ui-checkbox-rounded` → `--ui-checkbox-radius`. `--ui-checkbox-radius` also takes a number (`2.5`).

### combobox

- **BREAKING:** renamed with `--radius`: `--ui-combobox-rounded` → `--ui-combobox-radius`, `--ui-combobox-tag-remove-rounded` → `--ui-combobox-tag-remove-radius`. `--ui-combobox-radius` also takes a number (`2.5`).

### debug

- `dual-value` accepts a dual utility's aliases (`--radius: full`).
- `tier-without-base` checks `--elevation` like the ring and shadow tiers: on its own it does nothing where a primitive sets `box-shadow` without reading it.

### dialog

- **BREAKING:** sizes follow the layout bands: `data-dialog-size="sm | md | lg | xl | 2xl | full | bleed"`. `sm` … `2xl` cap the width at that `--layout-*` width (and at the viewport, inside the gutters). `full` spans the viewport inside the gutters, and `bleed` fills it edge to edge with no radius or shadow. With no size a dialog is `sm`: `--ui-dialog-w` is now `min(var(--layout-sm), 100% - var(--gutters) * 2)`, 40rem, where it was `min(50ch, 100% - var(--space-md) * 2)`, so default dialogs get wider. **Migration:** `article` → `sm` or no size, `container` → `md`, `screen` → `bleed`.
- **BREAKING:** renamed with `--radius`: `--ui-dialog-rounded` → `--ui-dialog-radius`. `--ui-dialog-radius` also takes a number (`2.5`).

### fields

- **BREAKING:** renamed with `--radius`: `--ui-field-rounded` → `--ui-field-radius`, `--ui-field-group-rounded` → `--ui-field-group-radius`. `--ui-field-radius` also takes a number (`2.5`).

### input

- **BREAKING:** renamed with `--radius`: `--ui-input-rounded` → `--ui-input-radius`. `--ui-input-radius` also takes a number (`2.5`).

### kbd

- **BREAKING:** renamed with `--radius`: `--ui-kbd-rounded` → `--ui-kbd-radius`. `--ui-kbd-radius` also takes a number (`2.5`).

### lightbox

- **BREAKING:** a hovered or pressed stage image no longer darkens. The `--ui-lightbox-img-filter--hover` and `--ui-lightbox-img-filter--active` hooks are removed, and `filter` is gone from `--ui-lightbox-img-transition-property`, so the primitive never sets `filter` and the new `--filter` utility applies. Migration: to keep the dimming, put `data-ui="group"` on the slide and `--group-filter--hover: brightness(0.8); --group-filter--active: brightness(0.5)` on its image (the image takes no pointer events, so its own `--filter--hover` never matches).
- The example's fullscreen dialog uses `data-dialog-size="bleed"` (was `screen`; see dialog).
- **BREAKING:** renamed with `--radius`: `--ui-lightbox-slide-rounded` → `--ui-lightbox-slide-radius`, `--ui-lightbox-thumb-rounded` → `--ui-lightbox-thumb-radius`.

### menu

- **BREAKING:** renamed with `--radius`: `--ui-menu-button-rounded` → `--ui-menu-button-radius`.

### mobile-menu

- **BREAKING:** the mobile menu composes `data-dialog-size="bleed"` (was `screen`). **Migration:** on `<dialog data-ui="dialog mobile-menu">`, change `data-dialog-size="screen"` to `"bleed"`.

### meter

- **BREAKING:** renamed with `--radius`: `--ui-meter-rounded` → `--ui-meter-radius`. `--ui-meter-radius` also takes a number (`2.5`).

### navigation-menu

- **BREAKING:** renamed with `--radius`: `--ui-navigation-menu-popover-child-rounded` → `--ui-navigation-menu-popover-child-radius`.

### otp

- **BREAKING:** renamed with `--radius`: `--ui-otp-cell-rounded` → `--ui-otp-cell-radius`. `--ui-otp-cell-radius` also takes a number (`2.5`).

### popover

- **BREAKING:** renamed with `--radius`: `--ui-popover-rounded` → `--ui-popover-radius`, `--ui-popover-button-rounded` → `--ui-popover-button-radius`. `--ui-popover-radius` also takes a number (`2.5`).

### progress

- **BREAKING:** renamed with `--radius`: `--ui-progress-rounded` → `--ui-progress-radius`. `--ui-progress-radius` also takes a number (`2.5`).

### radio

- **BREAKING:** renamed with `--radius`: `--ui-radio-rounded` → `--ui-radio-radius`. `--ui-radio-radius` also takes a number (`2.5`).

### reveal

- New token `--ui-reveal-global-stagger-step` (`120ms`, was a fixed 80ms) sets the delay between a stagger group's children. Override it on any ancestor to retime every group inside, or set `--ui-reveal-stagger-step` on one group; `data-reveal-step` still wins. `data-reveal-step` and `data-reveal-wait` on a group now also take CSS times (`0.1s`), and `new Reveal({ config: { step } })` writes the global token.
- Reveals run longer and travel farther by default: `--ui-reveal-global-duration` is `1000ms` (was `var(--default-transition-duration)`) and `--ui-reveal-global-distance` is `2rem` (was `1rem`).

### select

- **BREAKING:** renamed with `--radius`: `--ui-select-rounded` → `--ui-select-radius`, `--ui-option-rounded` → `--ui-option-radius`. `--ui-select-radius` also takes a number (`2.5`).

### slider

- **BREAKING:** renamed with `--radius`: `--ui-slider-track-rounded` → `--ui-slider-track-radius`, `--ui-slider-thumb-rounded` → `--ui-slider-thumb-radius`.

### switch

- **BREAKING:** renamed with `--radius`: `--ui-switch-rounded` → `--ui-switch-radius`. `--ui-switch-radius` also takes a number (`2.5`).

### tabs

- **BREAKING:** renamed with `--radius`: `--ui-tabs-track-rounded` → `--ui-tabs-track-radius`, `--ui-tabs-indicator-rounded` → `--ui-tabs-indicator-radius`. `--ui-tabs-track-radius` also takes a number (`2.5`).

### textarea

- **BREAKING:** renamed with `--radius`: `--ui-textarea-rounded` → `--ui-textarea-radius`. `--ui-textarea-radius` also takes a number (`2.5`).

### toaster

- **BREAKING:** renamed with `--radius`: `--ui-toaster-rounded` → `--ui-toaster-radius`.

### toggle

- **BREAKING:** renamed with `--radius`: `--ui-toggle-rounded` → `--ui-toggle-radius`. `--ui-toggle-radius` also takes a number (`2.5`).

### toggle-group

- **BREAKING:** renamed with `--radius`: `--ui-toggle-group-rounded` → `--ui-toggle-group-radius`. `--ui-toggle-group-radius` also takes a number (`2.5`).

### tooltip

- **BREAKING:** renamed with `--radius`: `--ui-tooltip-rounded` → `--ui-tooltip-radius`. `--ui-tooltip-radius` also takes a number (`2.5`).

## 0.7.0 (2026-10-13)

### base

- **BREAKING:** the cascade order gains a `defaults` layer between `reset` and `vendors`: `@layer variables, reset, defaults, vendors, legacy, ui, overrides` (ADR-0017). It holds every utility rule gated on a tier alone (`--px--md: 8` with no `--px`), generated into the new `base/_defaults.css`. A primitive, vendor, or legacy rule that sets the property now beats a tier alone, so the element keeps its own value at rest; before, tier-only padding or paint wiped it on popovers, menu popovers, tooltip content, `kbd`, checkboxes, switches, and the combobox control. A tier alone still applies where the primitive reads the utility itself (a button's `--px` and `--bg`), and now also works on a primitive root that does not set the property (`--opacity--hover` on a card). On an element a primitive styles without reading the utility, write the base (`--bg--md` alone on a popover keeps the popover's paint). A longhand tier beside its shorthand's base (`--p: 4; --px--md: 1`) applies from the tier and keeps the shorthand's value below it; before, the longhand's rest value dropped to its literal (0 for padding). The utility table's `noBaseExclude` field is gone, and `--rounded`, `--overflow*`, and `--z`, which take no tiers, no longer list a no-base value. The generated layer is 21.6 KB with Brotli.
- **Migration** for the `defaults` layer: if your project declares its own `@layer` order, add `defaults` after `reset`. `zazz-ui update` brings the new `_layers.css` and `_defaults.css`.
- Fix: `--shrink` beside `--flex` (`--flex: 1; --shrink: 0`) did nothing, because `--flex`'s base came later in source. `--shrink` now follows it.
- New utilities `--anchor-name` and `--position-anchor` set the anchor positioning properties, with state and breakpoint tiers (`--anchor-name--hover`, `--group-anchor-name--hover`, `--position-anchor--md`) for editor chrome that follows the hovered, focused, or current block. `--position-area` places the tethered element on its anchor's grid (`--position-area: block-start span-inline-end`), with the same tiers. All three work tier-only.

### debug

- The `tier-without-base` finding now reports where a tier alone does nothing: a no-base utility on an element whose primitive or base sets the property without reading it (`--bg--md` on a popover, `--p--md` on a button, which reads `--px`), a ring or shadow tier on an element whose primitive draws its own `box-shadow` (`--ring--md` on a card), and any other utility on an element no kit rule reads it on. A shorthand's base counts as the base for its longhand's tier (`--p: 4; --px--md: 1`). A tier the kit reads is not reported, outside the no-base allowlist too (`--text--hover` on a button, `--band--md` on a layout child). The editor and the ESLint plugin report the same findings. The data is generated from the kit's stylesheets into the new `base/kit-styling.js`, which `<ui-debug>` imports (the CLI vendors it with debug), and into the new `selectors`, `reads`, and `blocks` fields of `editor/zazz.lint-data.json`.

## 0.6.3 (2026-10-13)

### base

- Under a Content Security Policy that blocks inline style attributes, utilities now apply: `index.js` finds a styled element whose declaration block is empty (the shape of a blocked attribute) and loads the new `base/csp.js`, which copies each `style` attribute into the CSSOM with `setProperty` and watches later writes. Utilities then need JavaScript and apply after the module runs; a policy that allows the attribute (`style-src-attr 'unsafe-inline'`, the documented one) never fetches it. `data-ui-guard="off"` opts an element out. New `base/declarations.js` holds the `style` attribute parser the formatter and the fallback share.
- `buildHead({ nonce })` puts the response's nonce on the import map and the theme script, the head's two inline scripts, for a strict `script-src`.

- Padding (`--p`, `--px`, `--py`, `--pt`, `--pb`, `--pl`, `--pr`) and `--bg` join the no-base allowlist: on a plain element a tier alone works, so `--px--md: 8` pads from md and `--bg--hover: var(--color-muted)` paints on hover, without `--px: 0` or `--bg: transparent` beside it. As with the rest of the allowlist, a primitive still needs the base, and so do the elements the base pads or paints (for padding: lists, definition details, and quotes inside `prose`, `code`, and form controls; for `--bg`: `code` and `hr`). The audit no longer reports a tier-only padding or `--bg` on a plain element.

### prose

- The example's figure caption no longer names the 0.4 `.ui-prose` class, and its image is a real photograph instead of a placeholder service.

### table

- The `size="sm"` example lists the table's own attributes (`data-table-variant`, `data-table-size`, `data-table-state`) instead of 0.4 names.

### utilities

- The position, overflow, aspect-ratio, margin-auto, and width examples lay out as described: the positioned box and the scroll regions have a height, the second overflow region clips instead of repeating the first, the aspect boxes keep their ratios, the centered box fits its content, and the full-width bar is labelled `--w: 100%`.

### debug

- New audit finding, `whitespace-after-colon`: a value the kit matches as text (a keyword such as `auto` or `subgrid`, a token by name such as `md` or `strong`, a `--display` shorthand, `--bg: none`, `--position: sticky`, a stuck side) written without exactly one space after the colon. `--w:auto` is 0 wide and `--shadow:md` draws nothing, and that is how React and Vue serialize an object `style`. The editor and the ESLint plugin offer the fix. A tier gate (`--p:4`) is not affected and is not reported.

## 0.6.2 (2026-10-12)

### base

- **BREAKING** The text-selection highlight is the `--color-selection` / `--color-selection-foreground` role pair (default: `--color-primary` / `--color-primary-foreground`), an opaque fill with its own text color. It replaces the `--selection-bg` hook on `html` (a 30% primary tint) and the `contrast-color()` text that went with it. Migration: rename `--selection-bg` to `--color-selection`, give it an opaque color, and set `--color-selection-foreground` to a text color with enough contrast on it; set both on `:root`. Shipped in a patch on purpose, as an exception to the 0.x contract (ADR-0010 makes a custom-property removal a minor): the alpha has few installs, and the selection highlight is the only thing it changes.

### button

- The info, success, warning, and destructive variants are soft: the status color at 10% alpha (20% in dark mode) as the surface, and the status hue as the text with its lightness clamped (at most 0.45 in light, at least 0.82 in dark) so it holds WCAG AA, 4.5:1, on the tint over the page or a card. A deeper tint on hover and press, no border, and the status color as the focus ring. The solid fills they replace fell below 4.5:1 with white text in light mode (info 4.1:1, success 3.8:1, warning 3.2:1). To keep a solid destructive button (white on `--color-destructive` holds 4.8:1), drop the variant and set the hooks on the button: `--ui-button-bg`, `--ui-button-bg--hover`, `--ui-button-text`, `--ui-button-text--hover`, and `--ui-button-border-color: transparent`. A variant's colors take precedence over the hooks, so the hooks do nothing alongside `data-button-variant`.
- `--ui-button-leading` defaults to `1` instead of `--leading-sm`. Set the hook to `var(--leading-sm)` to keep the old line height.

### badge

- The info, success, warning, and destructive variants match the buttons: the same soft status colors, no border. Destructive was solid; it now matches the other three.
- Badges are a little smaller: `--ui-badge-h` is `calc(var(--spacing) * 5)` (was `5.5`) and `--ui-badge-px` is `calc(var(--spacing) * 1.25)` (was `1.5`). Set the hooks back to keep the old size.
- The `link` variant matches the link button: plain text that turns primary on hover, with no underline and no hover offset.

### callout

- The status variants use the same soft status colors and keep their faint status border. Destructive was solid; it now matches the other three.

## 0.6.1 (2026-10-12)

### base

- The bundled build (`dist/zazz.js`, the CDN file) targets ES2022 like the per-file output. It used to ship the toaster's `using` declaration as written, which stable Safari cannot parse, so in Safari none of the kit's JavaScript ran from the bundle: reveal content stayed hidden, dialogs lost their backdrop-tap fallback, and the scripted primitives did nothing. Pages that load the per-file `index.js` were not affected. If you load the kit from the CDN, update the pinned version.

## 0.6.0 (2026-10-12)

### base

- **BREAKING** The color scheme pin is a switch: `data-ui-theme="dark"` / `"light"` becomes `data-ui="theme-dark"` / `"theme-light"` (add the token to the element's `data-ui` list, e.g. `<html data-ui="theme-dark">`). Migration: replace the attribute; a script that pins the scheme edits that token in `data-ui` and keeps the others. The head snippet's theme script and the command palette's `--theme-toggle` already do.
- **BREAKING** Breakpoint tiers query the nearest container in `rem` instead of `ch`, at the `--layout-*` widths: `sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem (640 to 1536px at 16px). Siblings set in different fonts now flip at the same width. `sm` moves from about 404px to 640px, so check layouts that relied on an `sm` tier in narrow containers; use a lower tier or an intrinsic grid where one flips too late.
- `--ring` and `--ring-offset` take a number as pixels (`--ring: 2` used to void the whole box-shadow), and a negative ring draws inset (`--ring: -2`). The four `--ring*` utilities now take breakpoint tiers as well as states.
- New `--focus-ring` utility (breakpoint tiers): a signed width for a primitive's focus ring and its forced-colors outline, and for a plain element's focus outline; negative keeps it inside the box. Unset, it is `--ring-width`. The private layer primitives publish their ring into is renamed `--_focus-ring` → `--_focus-shadow`; a custom primitive that set it should rename it.
- New `--shadow-angle` utility (states and breakpoints): turns the direction the `--shadow-*` tokens are cast in, on the element and its subtree (`0deg` down, `90deg` left, `180deg` up).
- New `--transition-duration` and `--transition-delay` utilities (states and breakpoints): longhands that win over `--transition` and over a primitive's own transition, so one element can be retimed without restating its property list.
- Dialogs with `closedby="any"` close on a backdrop tap in browsers that don't support `any` yet (Safari 26), with the native rule that the press and the release both land on the backdrop.
- Swap navigation (`data-ui-navigation="swap"`) leaves non-page links (`/llms.txt`, `.md`, `.pdf`) and non-HTML responses to the browser, and its full-load fallback replaces the history entry instead of adding one, so Back works.
- `text-eyebrow` no longer sets `display: inline-flex`; it is inline text like the other roles. Add `--display: inline-flex` where an eyebrow relied on it.

### accordion

- **BREAKING** The open/close chevron is the `data-accordion-slot="marker"` slot instead of any `summary > svg`. Migration: add `data-accordion-slot="marker"` to the summary's icon (other icons in the summary no longer rotate).

### navigation-menu

- **BREAKING** The trigger's chevron is the `data-navigation-menu-slot="marker"` slot instead of any `svg` child. Migration: add `data-navigation-menu-slot="marker"` to the trigger's chevron icon.

### dialog

- **BREAKING** `--ui-dialog-backdrop-blur` is renamed `--ui-dialog-backdrop-filter` and defaults to `none` (was `blur(5px)`). Migration: set `--ui-dialog-backdrop-filter: blur(5px)` to keep the blur.

### command

- The dialog form opens at once instead of waiting for the backdrop, and styles a close button placed beside the input (the way out on touch, where there is no Esc).

### fields

- On iOS, field text is at least 16px, so focusing a control no longer zooms the page. Desktop and Android keep `--font-size-sm`.

### debug

- New `field-id-or-name` audit: an `<input>`, `<select>`, or `<textarea>` with neither `id` nor `name` (Chrome reports these) is flagged by `<ui-debug>`, the editor, and the html lint.
- A tier-only `--ring*`, `--shadow`, or `--focus-ring` no longer reports `tier-without-base`; the composite already gives them a default.

### primitives

- Every form field in the primitive examples has a `name`; multiselect gives its mirrored checkboxes an `id`.
- The examples pin dark mode with the `theme-dark` switch (lightbox) and mark accordion chevrons with the `marker` slot (mobile-menu).

## 0.5.4 (2026-10-08)

### base

- Cross-document view transitions are opt-in. The kit no longer declares `@view-transition { navigation: auto }`, which animated every same-origin navigation on any page that loaded it and couldn't be turned off for some pages. It ships in a patch because nothing breaks without it: pages that relied on it load without the crossfade. To keep page-load transitions, add `@view-transition { navigation: auto; }` to your own CSS; the kit's `::view-transition-*` styling still applies. Swap navigation (`data-ui-navigation="swap"`) is unchanged.
- `h4`, `h5`, `h6` and the `text-h4`, `text-h5`, `text-h6` roles default to `text-wrap: pretty` instead of `balance`; display and `h1`–`h3` stay balanced. `--text-wrap-heading` still sets every heading at once.

## 0.5.3 (2026-10-08)

### base

- **BREAKING** `body`, `main`, `header`, `footer`, `section`, and `article` are no longer inline-size query containers, and their container names (`body`, `main`, `section`, …) are gone; `html` is the only page-level container. Breakpoint tiers inside a narrow `section` that sits outside a layout now follow the page: add `data-ui="container"` to that section to keep them on its width. A named query such as `@container section (…)` matches nothing now; drop the name. A sticky sectioning element is no longer an inline-size container either: the stuck state makes it a scroll-state container only.
- New `--object-position` utility (box family, no tiers): any `object-position` value, such as `--object-position: top` or `--object-position: 25% 75%`. Pair it with `--object-fit: cover` to choose which part of an image stays in frame.

### lightbox

- The thumb strip drops to four columns in the nearest container 40rem or narrower, not only inside a `section`. A lightbox in a narrow `section` outside a layout now follows the page, so mark that section `data-ui="container"` to keep four columns there.

## 0.5.2 (2026-10-08)

### base

- New `text-link` typography role for an inline link outside `prose`: an underline in the text's own color at `--decoration-thickness` and `--decoration-offset`, fading on hover. It stacks with a size role (`data-ui="text-sm text-link"`).
- A link inside a plain `<p>` is no longer styled automatically; only `prose` styles its links without a token. That rule reached into markup the kit doesn't own, so it's removed in a patch, along with its `--ui-prose-link-text` hook, which nothing else read. To keep the underline on such a link, add `data-ui="text-link"`.

### prose

- The example sets `--w: 100%`, so the article fills its container up to its reading width instead of shrinking to its content.

## 0.5.1 (2026-10-07)

### card

- Fix: a card without a variant is bare again while still honoring `--ui-card-bg`. 0.5.0 set a private transparent background that blocked the hook, so an inline `--ui-card-bg` on a card no longer reached cards nested in it (SPEC claim 26). The hook's default is now `transparent`; the outline and floating variants still paint `--color-card`.

### button-group

- Fix: grouped controls no longer overlap by 1px, which let hover borders spill onto neighbors and nudged the layout. Each later control drops its leading border instead (`border-inline-start-width` in a row, `border-block-start-width` in a vertical group), so neighbors share one border and right-to-left rows work too.

### toggle-group

- Fix: grouped controls no longer overlap by 1px, which let hover borders spill onto neighbors and nudged the layout. Each later control drops its leading border instead (`border-inline-start-width` in a row, `border-block-start-width` in a vertical group), so neighbors share one border and right-to-left rows work too.

## 0.5.0 (2026-10-07)

Style utilities (custom properties in `style`, called "props" in earlier 0.5 previews) replace utility classes and `data-ui` replaces class identity (SPEC.md, ADR-0012, ADR-0013). 0.5 is an alpha with breaking changes throughout and is not compatible with 0.4.x: migrate markup and themes in one step, using the migration notes below.

### base

- In-page navigation keeps chrome current: a `data-ui-persist` element keeps its scroll offsets in every engine (WebKit reset them, having no `moveBefore()`), and its links take `aria-current` from their twins in the destination's copy, paired by `href`. New `data-ui-persist-scroll="<id>"` renders an element from the destination but keeps its scroll offset, for a region whose content changes per page (a section sidebar). `<ui-debug>` and the lint rule check it like `data-ui-persist` (ADR-0014 amendment).
- New `current` state tier: `--bg--current`, `--text--current`, the group form, and every other state-taking utility match `[aria-current]` with any value but `"false"`, between `checked` and `open` in precedence. Style a current-page link with it so a persisted header updates with `aria-current`.
- Fix: an in-page navigation scrolled the window with the reset's `scroll-behavior: smooth`, so the new page visibly scrolled to the top inside the view transition. The jump is now instant.

- Typeahead engine (autocomplete, combobox, command): `data-<prefix>-filter="none"` leaves filtering to another source, and the list is observed, so items added or removed after the query are ranked (and, in a palette, the new best match highlighted) like typed input.
- Editor support: `editor/zazz.language-data.json` (identity → primitive owners, CSSDoc header summaries, `--ui-*` hook defaults, and design tokens resolved through `var()` / `light-dark()` / `clamp()`) for the Zazz language server. `buildHead({ base, primitives })` loads a page's primitives file by file from a local copy (the granular grain, as `cdn.primitives` does from jsDelivr), and `findHeadBlock` / `headBlockEdit` / `replaceHeadBlock` / `headMarker` read and rewrite a page's `<!-- zazz:head -->` block, whose opening marker may record the `buildHead` options as JSON. The package exports `./manifest.ts` and `./head.ts` sources. `style-format.ts` exports `scanDeclarations` (declarations with name, colon, and value offsets).

- New **utilities layer**, generated from `src/base/utilities.ts` into `_breakpoints.css`, `_properties*.css`, and `_utilities-*.css`: values are custom properties in `style=""` (`--p: 4`, `--w--md: fit-content`, `--bg--hover: var(--color-muted)`), read by attribute-gated rules with breakpoint and state tiers. Registrations are non-inheriting, so a utility never leaks into a child. `html` gains `container-type: inline-size`, the outermost query container for breakpoint tiers.
- **BREAKING** The cascade layer is renamed `zazz` → `ui`: the top-level order is `variables, reset, vendors, legacy, ui, overrides`, with `ui.components`, `ui.plugins`, and `ui.utilities` inside it (were `zazz.components`, `zazz.plugins`, `zazz.utilities`). Migration: rename `@layer zazz.*` and `layer(zazz.plugins)` to `@layer ui.*` and `layer(ui.plugins)` in your own CSS.
- **BREAKING** The focus ring's theme color is the `--color-ring` role (set it on `:root`; default `var(--color-primary)`). The `--ring` token is gone: `--ring`, `--ring-color`, and `--ring-offset-color` are utility names, registered non-inheriting, and the kit reads the ring through `--ring-shadow-color` (the opacity-mixed band color, previously `--ring`) and `--ring-offset-shadow-color` (previously `--ring-offset-color`). Migration: `--ring: …` or `--ring-color: …` on `:root` → `--color-ring: …`; `var(--ring)` / `var(--ring-offset-color)` in your CSS → `--ring-shadow-color` / `--ring-offset-shadow-color`.
- In dark mode the brand roles are light: `--color-primary`, `--color-secondary`, and `--color-tertiary` resolve to their scale's 50 step (0.4: 800), and their `-foreground` roles to the 950 step (0.4: white). Light mode and the status roles (`info`, `success`, `warning`, `destructive`, white foregrounds) are unchanged.
- **BREAKING** Theme roles are `--color-*` (`--color-background`, `--color-primary`, `--color-muted-foreground`, …), declared once as `light-dark()` pairs on `:root`. The bare Shadcn names (`--background`, `--primary`, `--card`, …) are removed, not aliased, so a utility name never collides with an inheriting token; a static test keeps every kit stylesheet on `--color-*`. Migration: prefix every role you set or read with `color-` (`--primary: …` → `--color-primary: …`, `var(--border)` → `var(--color-border)`).
- **BREAKING** The palette scales are `--color-*` too: `--color-primary-50…950` (secondary, tertiary, neutral alike), `--color-white` / `--color-black`, and the alpha overlays `--color-shade-*` / `--color-tint-*`. Migration: prefix every scale you read with `color-` (`var(--primary-600)` → `var(--color-primary-600)`, `var(--shade-900)` → `var(--color-shade-900)`).
- **BREAKING** Directional style utilities name the physical side, `l`/`t`/`r`/`b`, and still set logical properties (so `l` is the right side in RTL): `--ps`/`--pe` → `--pl`/`--pr`, `--ms`/`--me` → `--ml`/`--mr`, `--start`/`--end` → `--left`/`--right`, `--border-s-*`/`--border-e-*` → `--border-l-*`/`--border-r-*`, with their tier, group, and pseudo forms. Hooks named after them follow: `--ui-input-ps`/`-pe` → `-pl`/`-pr` (select, combobox, and the mobile menu's nested accordion alike). Migration: rename `s` → `l` and `e` → `r` in every directional utility and hook.
- New border shorthand utilities: `--border`, `--border-x`, `--border-y`, `--border-l`, `--border-t`, `--border-r`, `--border-b`. A color is a 1px solid border in that color, a number is that many px (`abs()`, so `-2` is 2px) in `--color-border`, and a length is the width in `--color-border`; `--border-style` overrides the solid default. Per side, the side longhand beats `--border-width` / `--border-color`, which beat the side, axis, and all-sides shorthands in that order. The shorthands take state and group tiers, and on a primitive they flatten its border states like any base utility (`<ui-debug>` warns); it also warns on a value that is not one color, number, or length, such as CSS's `1px solid red`, which draws a 1px transparent border.
- Terminology: the inline custom properties are **style utilities** ("style utils"); "props", "style props", "style variables", and "style tokens" are retired in docs, warnings, and code. `src/base/props.ts` is `src/base/utilities.ts` (`Prop` → `Utility`, `PROPS` → `UTILITIES`), and the manifest ships `base/utilities.js`.
- **BREAKING** Text color is the `--text` utility and font size is `--font-size` (0.5 previews had `--color` and `--text`), so a utility never reads like a `--color-*` token: `--text: var(--color-muted-foreground); --text--hover: var(--color-foreground)`, `--font-size: var(--font-size-lg)`; the group and pseudo forms follow (`--group-text--hover`, `--before-text`). Hooks are named after the utilities they back: a text-color hook ends in `-text` (0.4 `-foreground`) and a font-size hook in `-font-size` (as in 0.4); each primitive's section below lists its renames from 0.4. From a 0.5 preview, `--ui-<x>-color` → `--ui-<x>-text` (button, badge, card, dialog, kbd, mobile-menu, option, table, table-head, table-caption, tabs-label, toaster, toaster-description, toggle, tooltip, field, field-label, input-group, password-group, otp-separator, prose-link) and `--ui-<x>-text` → `--ui-<x>-font-size` (field, button, badge, input, kbd, otp-cell, option, select, table, tabs-label, textarea, toaster-description, toaster-title, toggle, tooltip, password-group, input-group). Part hooks that fill a shape (`--ui-otp-caret-color`, `--ui-dialog-backdrop-color`, `--ui-tooltip-arrow-color`, …) keep their names. Migration from a 0.5 preview: rename sizes first (`--text:` → `--font-size:`, `-text` hooks → `-font-size`), then colors (`--color:` → `--text:`, `-color` text hooks → `-text`).
- Pseudo-element forms (`--before-*` / `--after-*`) now cover position, display, z, the inset utilities (`--before-inset-y`, `--before-left`, …), padding, opacity, the transforms, transition, aspect, visibility, pointer-events, outline, and font size/weight, besides sizing, color, and `--rounded`: enough to draw an accent bar or a badge dot without a stylesheet. `--before-display` takes CSS values (`block`), not the `flex-col` shorthands.
- **BREAKING** `--place` is `--place-items`, and `--place-content` joins it: both take the CSS alignment keywords (`center`, `start`, `end`, `stretch`, `space-between`, `safe end`, …) and work tier-only like `--items` and `--justify`. Migration: rename `--place:` to `--place-items:`.
- Tier-only utilities work on any element that is not a primitive: the no-base rules exclude primitives by tag form and `data-ui` identity (generated from `src/primitives/`) instead of any `data-ui`, so typography roles, switches, and `prose` count as plain. `--opacity--hover: .8` alone now works on `data-ui="text-2xl"` or `data-ui="group"`; a button or card still needs the base, because it sets those properties itself.
- Tier-only utilities: `--opacity`, `--scale`, `--translate`, `--rotate`, `--shrink`, `--flex-wrap`, `--position`, `--overflow` / `-x` / `-y`, `--rounded`, `--aspect`, and `--z` join the SPEC §3 no-base allowlist, so `--opacity--hover: .4` or `--rounded--md: var(--radius-lg)` works alone on a plain element (a primitive still needs the base, since it carries its own chain). `--shadow` and the `--ring*` utilities work tier-only the same way through their shared `box-shadow` composite. The no-base rules also fire on the `--group-<utility>--<state>` form.
- Removed tokens nothing read: `--default-transition-property` and `--font-weight-mono`. **BREAKING** The per-state decoration tokens (`--decoration-color--hover` / `--active`, `--decoration-offset--hover` / `--active`) are removed; a link's `:hover` rule sets `--decoration-offset: calc(var(--decoration-thickness) * 2)` itself and `:active` resets it with `inherit` (button and badge link variants, prose links, links inside `<p>`). Link buttons also read `--decoration-thickness--hover` / `--active`, which never existed, so their underline lost its thickness on hover; the reads are gone. Migration: override the base `--decoration-*` tokens on `:root`, or set them in your own `:hover` rule. Fix: a prose `h1` spaced itself with `--paragraph-spacing-display`; it reads `--paragraph-spacing-h1`.
- **BREAKING** The focus-ring recipe's element private is renamed `--_ring` → `--_ring-fill` in every primitive: `--_<utility>` names are the utilities layer's own privates (a `--ring` utility would have overwritten the ring color). A static test rejects any hand-written use of a generated private name. Migration: if you copied the ring recipe from `_variables.css` into your own component, rename its `--_ring`.
- Carousel: slides are `transition: none`. Embla loops by moving slides with `transform`, so a transition on a slide (an `<a>` slide picked up the link transition) swept the looped slide across the viewport between the last and first slide. Put hover transitions on a slide's child, as the fragments do.
- Carousel: the slide gap is a hook, `--ui-carousel-gap` (default `0px`); set it on `:root` so the slide basis follows. A dual-mode `--gap` utility on the slide container changes the gap only (the basis token is computed on `:root`, as in 0.4). 0.4 read the gap from the `.gap-*` utility class on the host, which no longer exists.
- **BREAKING** The theme is pinned with one attribute, `data-ui-theme="dark" | "light"` on any element (ADR-0013); the `.dark` / `.light` classes and `data-theme` no longer scope a theme. The head's theme script sets `data-ui-theme` on `<html>` from the stored choice and otherwise leaves the page on the system scheme; the command palette's `--theme-toggle` flips the attribute. Migration: replace `class="dark"` with `data-ui-theme="dark"`; if your own script toggled the class, set the attribute instead.
- **BREAKING** The layout primitive replaces the `.container` system (SPEC §12): `<ui-layout>` or `data-ui="layout"` is itself the band grid for its children (0.4 turned the _parent_ region into the grid); children default to the `xl` band, `data-layout-size` changes that default (was `data-container` on the container), and a child is placed with `--band: layout-md`, `--band: layout-bleed`, `--band--lg: layout-xl` (was `data-container` on the child). Band lines are `layout-<breakpoint>-start/-end` plus `layout-full` and `layout-bleed`; a layout that is a direct child of a layout is a subgrid that keeps the parent's line names. `base/_layout.css` (the `.container`, `@md:container`, `@max-md:container`, and article-width variants) is removed; an article reading width is a utility (`--max-w: var(--article-lg); --mx: auto`). The `--band` no-base rule excludes layout children so a tier-only `--band--lg` keeps the band below lg.
- **BREAKING** The 0.4 class layer `base/_utilities.css` is deleted; the generated utilities layer (`base/_properties*.css`, `base/_utilities-*.css`) is the whole utilities surface. `MANIFEST_VERSION` is 2 (the CLI's supported range is 1–2). The 0.4 `.container[data-variant="article"]` reading measure is a `data-ui="prose"` block with `--max-w: var(--article-*)` and `--mx: auto`; the responsive `@md:container` / `@max-md:container` variants are breakpoint tiers on a child's band (`--band: layout-full; --band--md: layout-sm`). Fractional basis classes subtracted the gap; write it out: `--basis: calc((100% - var(--space-md)) / 2)`. The utilities examples (`primitives/utilities/*.html`) are rewritten to utilities.
- **BREAKING** In-page navigation is opt-in and persistence is explicit (SPEC §17, ADR-0014). `navigation.js` swaps only between pages whose `<html>` carries `data-ui-navigation="swap"`, and swaps the whole `<body>` rather than `<main>`; an element survives only with `data-ui-persist="<id>"` on both pages (moved with `moveBefore()` where supported, so it keeps its state). Without the opt-in, navigation is native. `data-layout` on `<main>` is no longer read. Reloads are never intercepted (before, `location.reload()`, including a dev server's live reload, swapped only `<main>` and left the header stale). `ZazzElement` gains a no-op `connectedMoveCallback`, so a moved element keeps its setup. `<ui-debug>` lists the persisted elements and warns on misuse. Migration: add `data-ui-navigation="swap"` to `<html>` on pages that relied on the swap, and `data-ui-persist="toaster"` to a `<ui-toaster>` that should survive navigations.
- New `starting` state (`@starting-style`, generated into `_utilities-tier-starting.css` and `_properties-starting.css`): `--<utility>--starting` on any color or effects utility is the value the element starts from when it first renders or leaves `display: none`, so a `--transition` animates in from it (`--opacity--starting: 0; --opacity: 1; --transition: opacity 0.3s`). It outranks every other state and has no `--group-*` form (`<ui-debug>` flags one). The html formatter writes it first in its utility's lines.
- **BREAKING** Breakpoint tiers query the **nearest inline-size container** (`@container (width >= 65ch)`) instead of page flags: the `--cqi-*` flags, the body setter, and the style queries behind every breakpoint setter and keyword rule are removed. The reset's `html`, `body`, `main`, `header`, `footer`, `section`, and `article` stay inline-size containers, so page-level markup responds as before; new `data-ui="container"` switch (`container-type: inline-size`) makes any element one, so tiers inside a card, sidebar, or slot follow its width. An element never queries itself (a container's own tiers read the container above), and `body` can now use responsive utilities. Breakpoints no longer depend on container style queries (Baseline only since 2026). Migration: a subtree that pinned `--cqi-*` to force a mobile layout becomes a narrow `data-ui="container"`.
- **BREAKING** Breakpoints are Tailwind's five names (`sm`–`2xl`) with thresholds in `ch`, chosen for legibility: `sm` 40ch (the narrowest comfortable line), `md` 65ch (one reading measure, `--article-md`), `lg` 90ch (two 45ch columns), `xl` 120ch (three 40ch columns), `2xl` 150ch (two 75ch measures); ≈ 404/656/909/1210/1515px with the system font. `ch` resolves against the nearest container's font, so a narrower face or a smaller-font container reaches each breakpoint earlier. Layout widths are a separate rem scale, renamed `--breakpoint-*` → `--layout-sm` … `--layout-2xl` (40/48/64/80/96rem): the layout bands and the dialog and command widths read them. The `2xs` and `xs` breakpoints are removed with their tiers (`--*--2xs`, `--*--xs`), bands (`layout-2xs`, `layout-xs`), and `data-layout-size` presets; the navigation-menu popover and the lightbox example size to `--article-sm` instead of `--breakpoint-xs`. Migration: `var(--breakpoint-*)` → `var(--layout-*)`; `--*--xs` → `--*--sm` (shift a progression up one step, as the carousel and responsive-grid examples do); `layout-2xs` / `layout-xs` → `layout-sm` or `--max-w: var(--article-*)`.
- Each child of a layout is an inline-size query container (`--ui-layout-child-container`, default `inline-size`; `normal` opts a layout's children out), so breakpoint tiers inside a band follow the band's width instead of the full-width section around it. Nested layouts, children that subgrid, and children sized by `fit-content` / `min-content` / `max-content` stay uncontained (containment would break a subgrid or collapse a content-sized box); every primitive fragment renders identically either way.
- New `--inset-x` and `--inset-y` utilities (spacing family, dual mode, breakpoint tiers): `inset-inline` (left and right) and `inset-block` (top and bottom), logical like the side utilities: `--inset-x: 0; --inset-y: var(--space-sm)`.
- New experimental `stuck` state (container scroll-state queries natively in Chromium, behind `@supports (container-type: scroll-state)`; elsewhere the new `base/scroll-state.js` polyfill, which `index.js` imports only where the query is unsupported; generated into `_utilities-tier-stuck.css` and `_properties-stuck.css`): every sticky element (`--position: sticky`, its tiers, or raw `position: sticky`) or `--stuck-state` element is a scroll-state container, and `--<utility>--stuck` on its **descendants** (a container query never matches the container) applies while it is stuck to the side `--stuck-state` names: `top` (default), `right`, `bottom`, `left`, `block-start`, `block-end`, `inline-start`, or `inline-end`. It ranks below every own and group state, has no `--group-*` form, and `--stuck-state` takes no tiers (switch `--position` per breakpoint instead). The polyfill measures each container on scroll and resize (once per frame) and writes its stuck sides to `data-ui-stuck`. `<ui-debug>`'s `scroll-state` rule flags an unknown side, a tiered `--stuck-state`, a `--*--stuck` on the sticky element itself, and a group form.
- `--position` takes breakpoint tiers (it moves from the box family to flow): `--position: sticky; --position--lg: static`.
- Color utilities take breakpoint tiers too (`--bg--md`, `--text--lg`, `--border-color--md`, the border utilities, …), so paint can change per breakpoint; a state still beats a breakpoint (`--bg--md: black; --bg--hover: gray` is gray on hover at any width), and `--bg--md: none` clears a gradient from md up. Effects stay state-only.
- New keyword shorthands (SPEC §3a), each working at every tier of its utility: `--shadow: md` (`2xs … 2xl`) reads as `var(--shadow-md)`, and `--font-weight: strong` (also `heading`, `body`) as `var(--font-weight-strong)`; any other value still passes through. `<ui-debug>`'s new `font-weight-name` rule turns a standard weight name (`medium`, `semibold`, …), which is not CSS, into a fix to the number (`500`). Spacing has no keywords: the space tokens are scale steps, so write the number (`--p: 4` is `var(--space-sm)`; 2xs 1, xs 2, sm 4, md 6, lg 11, xl 24, 2xl 40).
- New shadow color controls: the `--color-shadow` theme input tints every `--shadow-*` token (default `--color-black`), and the `--shadow-hue` utility re-declares the shadow tokens on its element, so that element and its subtree (keyword, `var(--shadow-*)`, and primitive shadows) take that hue.
- **BREAKING** `--flex-direction` is removed: `--display` takes flex shorthands that set the direction with the display, at every breakpoint: `flex-row`, `flex-col`, `flex-row-reverse`, `flex-col-reverse`, and `inline-flex-…` (`--display: flex-col; --display--md: flex-row`). A tier with any other display resets the direction to row. Migration: `--display: flex; --flex-direction: column` → `--display: flex-col`; `--flex-direction--md: row` → `--display--md: flex-row`; `<ui-debug>` points a leftover `--flex-direction` at the shorthand. The kit's fragments are migrated.
- Reset hooks: native-element rules that used a token directly now declare a hook in the same rule, so one override retunes them: `--strong-font-weight` (`b`, `strong`), `--hr-bg`, `--code-font-family`, `--optgroup-font-weight`, `--optgroup-option-pl`, and `--selection-bg` (on `html`).
- New gradient utilities: `--bg-linear`, `--bg-radial`, and `--bg-conic` take the gradient's prelude (a direction or angle, shape, size, `at <position>`, and/or `in <color-space> [<hue> hue]`) and compose `background-image: <type>-gradient(<prelude>, <--bg-stops>)` with the shared `--bg-stops` (normal color-stop syntax): `--bg-linear: to bottom in oklch; --bg-stops: var(--color-shade-600), transparent 20%`. `--bg` stays the color underneath. One gradient per element (conic wins over radial over linear); `<ui-debug>`'s new `gradient-incomplete` rule flags a type without stops, stops without a type, and two types.
- `--bg: none` clears the background: the color is transparent (on a primitive too) and `background-image` is `none`, at the base and at each state and group tier (`--bg--hover: none` drops a gradient on hover). The editor offers `none` for `--bg`.
- Raw track lists are `--template-cols` / `--template-rows` (Tailwind's `grid-cols-[…]`), with breakpoint and state tiers, the group form, and no base needed for a tier: `--template-rows: 0fr; --template-rows--open: 1fr` animates an expand.
- Grid lines are placed only with the span, start, and end utilities: there is no raw `--row` (write `--row-span: 3` for `span 3`), and `--band` is the layout child's band.
- New grid placement utilities matching Tailwind's: `--col-span` / `--row-span` (a count → `span n / span n`), `--col-start`, `--col-end`, `--row-start`, `--row-end` (line numbers), all with breakpoint tiers and on the no-base allowlist (span ends in `1`, start and end in `auto`); start and end follow span in source, so `--col-start: 2; --col-span: 3` combines. A layout's children are excluded from their no-base rules, as for `--band`. Span every track with `--col-start: 1; --col-end: -1` (Tailwind's `col-span-full`); `<ui-debug>` suggests it for `--col-span: full`.
- `--grid-cols` / `--grid-rows` also take `subgrid` (Tailwind's `grid-cols-subgrid`; `grid-cols-none` is `--template-cols: none`); a track list stays in `--template-cols` / `--template-rows`.
- Keywords mix with numbers (SPEC §6, ADR-0012 amendment): `--w: 4; --w--md: auto`, `--w: auto; --w--md: 4`, `--w: fit-content; --h: 4`, `--mx: auto; --max-w: 56`, and `--grid-cols: 2; --grid-cols--md: subgrid` all work. Each keyword-bearing utility gets explicit keyword rules (a base keyword rule, then per breakpoint a typed restore rule and a raw keyword rule) instead of switching its family to raw emission, which made sizing numbers dead on any element with a sizing keyword. `if()` will replace these rules once it is across the support floor. `<ui-debug>` drops its "number read raw next to a sizing keyword" warning.
- **BREAKING** `html` is the page's scrolling element again: `body` is `min-block-size: 100svh` (footer still pinned on short pages) instead of a fixed-height `overflow-y: auto` scroller, `scroll-behavior: smooth` moves to `html`, and `scrollbar-gutter: stable` is removed. `body` keeps `overflow-x: clip`. Migration: scroll code that targeted `document.body` (`body.scrollTo()`, `body.scrollTop`, a `scroll` listener on body) should use `window` / `document.scrollingElement`.
- `<ui-debug>` no longer warns that a utility flattens a primitive's state when the element carries a variant preset (`data-button-variant="ghost" style="--text: var(--color-white)"`): a variant plus a utility override is the intended pattern, as in Tailwind.
- New `AUTHORING.md` (shipped): the markup rules for 0.5 in one page, for people, editor rules, and AI assistants.
- Editor custom data now completes values after the colon (design tokens per utility, CSS keywords for keyword utilities, layout bands for `--band`) and lists the `--group-<utility>--<state>` forms; `<ui-debug>` accepts group utilities.
- New role tokens behind the typography roles: `--font-{feature,kerning,language,size-adjust,alternates,caps,east-asian,emoji,ligatures,numeric,position,settings,optical-sizing}-{heading,body}` (the font-feature, kerning, and font-variant controls), declared on `:root` at their CSS initial values (the heading optical-sizing token was `--font-optical-heading`; it is `--font-optical-sizing-heading`, matching the body token); redeclare one to turn a feature on (`--font-numeric-body: tabular-nums`).
- Fix: card and carousel fragments read an undeclared `--aspect-landscape` token after the class migration; they use `3 / 2` again, as 0.4 did.
- New `./index.ts` export: the TypeScript entry, for bundlers that transpile the sources (the playground imports it so core edits hot-reload without `tsc`).
- New editor custom data (SPEC §13, claim 21): `editor/zazz.html-data.json` (every `data-ui` token, every `data-<name>-<key>` attribute with its values, the tag forms) and `editor/zazz.css-data.json` (every utility, tier and pseudo form, every `--ui-*` hook), generated by `vp run generate` and pinned by a freshness test; the workspace `.vscode/settings.json` wires them into VS Code.
- New `<ui-debug data-debug-domains="localhost">` (`primitives/debug/debug.js`, SPEC §13, development only): audits every `style` attribute for unknown utilities, wrong modes, tiers without a base, tiers a family lacks, a base utility that flattens a state a primitive hook covers (claim 27), raw properties shadowing a utility, whitespace the gates cannot match, and `data-<name>-*` presets outside their identity (tag form, token, or an ancestor; slots and states are exempt). Identities and hooks are read from the page's stylesheets, so it ships with only `base/utilities.js`; on an unlisted domain it removes itself and warns once (`data-debug-warnings="false"` silences it). `audit(root)` is exported for tooling. Not loaded by `index.js`; `zazz-ui add debug`.
- New optional `primitives/style-guard/style-guard.js` (SPEC §13): a `MutationObserver` that restores an element's utilities when a legacy `style` rewrite (`el.style.cssText = …`, jQuery `.attr("style", …)`) drops them all at once; a single `removeProperty` stays removed (even when it was the only utility: the other declarations surviving the write tells a removal from a rewrite); a rewrite that sets new utilities becomes the new snapshot; `start(root)` re-roots; `data-ui-guard="off"` opts out. Not loaded by `index.js`; add it per page or via `zazz-ui add style-guard`.
- Tests: the browser suite runs green in Chromium and WebKit (`ZAZZ_BROWSERS=webkit`); the harness gained `tabTo(el)` and `settled(el)` so focus-ring assertions wait for the ring transition and reach buttons where WebKit skips them on Tab.
- Fix (performance): a parent's inline utility change no longer restyles its whole subtree. Two causes, measured on a container with 1,000 styled children at 196 ms per restyle (0.4 ms now): the reset's universal `::selection { background-color: var(--selection-bg) }` made Chromium recompute every descendant's highlight style on any custom property change, so both selection rules sit on `:root::selection` and reach every selection through highlight inheritance (Chrome 134+, Firefox, WebKit; other engines fall back to the UA selection color); and the stuck readers named their container in an ancestor compound (`[style*="--stuck-state: top"] [style*="--stuck:"]`), which made any inline style change invalidate every styled descendant, so the container now publishes its side as a typed `--_stuck-side` and each side query is `scroll-state(stuck: <side>) and style(--_stuck-side: <side>)` on a plain `[style*="--stuck:"]` reader (the polyfill half compares `data-ui-stuck` on the container and publishes an inherited `--_stuck-polyfill`). `--stuck-state` is registered non-inheriting like a utility.
- **BREAKING** The per-side border longhands (`--border-{l,t,r,b}-width`, `--border-{l,t,r,b}-color`, eight utilities with every color tier) are removed: a side takes only its shorthand. Migration: `--border-b-width: 1px; --border-b-color: var(--color-border)` → `--border-b: 1`; a colored side → `--border-t: var(--color-primary)` (1px); a wide colored side → `--border-width: 2px; --border-t: var(--color-primary)` or `--border-t: 2; --border-color: …`.
- `--text-decoration` takes the state tiers and the group form besides breakpoints, and works tier-only: `--text-decoration--hover: underline` on a link, `--group-text-decoration--hover: underline` on a card's title.
- New animation switches from Tailwind: `data-ui="spin"` (a turn every 1s), `"ping"` (scale 2× and fade every 1s), `"pulse"` (half opacity and back every 2s), and `"bounce"` (drop and rise every 1s). They use `--default-transition-timing-function`, animate `transform` (so the transform utilities still compose), and only run under `prefers-reduced-motion: no-preference`.
- New `data-ui="not-prose"`: prose stops styling that element's subtree (Tailwind Typography's `not-prose`), for a form or widget embedded in an article.
- New `truncate` switch: `data-ui="truncate"` keeps text on one line and ends the overflow with an ellipsis (`overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`). A flex item also needs `--min-w: 0`; `--line-clamp` clamps to more lines.
- New `divide-x` / `divide-y` switches: `data-ui="divide-y"` draws a border on the trailing logical edge of every direct child but the last (1px `--color-border`), and `--divide` on the container sizes or colors it with the border shorthand's grammar (`--divide: 2`, `--divide: var(--color-primary)`); its width and color channels are the layer's only inheriting privates. A switch rather than a `--divide-x` utility because a `[style*=…] > *` rule would make every inline style change invalidate the changed element's subtree.
- **BREAKING** Fewer keyword utilities: `--size`, `--min-h`, and `--max-h` no longer take `auto` / `fit-content` / `min-content` / `max-content` (`--w`, `--h`, `--min-w`, `--max-w` still do), and `--grid-cols` / `--grid-rows` no longer take `none`. Migration: `--size: fit-content` → `--w: fit-content; --h: fit-content`; the hero that must not squish, `--h: 100svh; --min-h: fit-content` → `--min-h: 100svh` (Tailwind's `min-h-svh`: height stays auto, clamped to the viewport); `--grid-cols: none` → `--template-cols: none`.
- The gradient utilities (`--bg-linear`, `--bg-radial`, `--bg-conic`, `--bg-stops`) take no tiers (`tiers: "none"` in `utilities.ts`, a per-utility override of the family's tier kind): `--bg--hover: none` still clears a gradient in a state.
- State setters, keyword aliases, and `--bg--<state>: none` put the pseudo-class before the attribute gate (`:where(:hover[style*="--hover:"])`): the flag test short-circuits before the substring scan, which cuts initial style time on a utility-heavy page. The generated files' comments are a few words each (`src/index.css` ships them raw).
- **BREAKING** `scroll-fade` is a small primitive (SPEC §11): `data-ui="scroll-fade"` with `data-scroll-fade-axis="x"` for the inline axis, hooks `--ui-scroll-fade-size`, `--ui-scroll-fade-reveal`, and `--ui-scroll-fade-mask`. The `.scroll-fade*` utility classes (per-edge, per-size variants) are gone; a per-edge depth is not carried over (set `--ui-scroll-fade-size`).
- **BREAKING** Typography roles are `data-ui` tokens (SPEC §10): `data-ui="text-display"`, `text-h1`…`text-h6`, `text-2xl`…`text-2xs`, and `text-eyebrow` replace the `.text-*` classes, and native `h1`–`h6` wear their role without a token. Weight, family, style, and decoration are utilities (`--font-weight`, `--font-family`, `--font-style`, and the new `--text-decoration`), so the `.font-*`, `.italic`, `.underline`, `.overline`, `.line-through`, and `.no-underline` classes are gone. `.text-link` is gone too: a link inside `<p>` is styled as one automatically; elsewhere use `data-ui="button" data-button-variant="link"`. A role followed by `--font-size` / `--font-weight` keeps its family and leading (claim 12). Migration: `class="text-lg font-strong"` → `data-ui="text-lg" style="--font-weight: var(--font-weight-strong)"`. Roles sit in the `reset` layer, so a component rule now beats a role and utilities override both (0.4 role classes were utilities and beat component rules; use `--font-size`, `--leading`, `--font-weight` where a role must win).
- **BREAKING** The rich-text switch is `data-ui="prose"` (was `class="ui-prose"`). Hook: `--ui-prose-link-color→--ui-prose-link-text`; the other `--ui-prose-*` hooks are unchanged.
- New `base/_switches.css` (SPEC §11): `data-ui="sr-only"` (was `.sr-only`), `data-ui="pile"` (was `.grid-area-pile`), and `data-ui="isolate"` (was `.z-isolate`; `isolation: isolate`, replacing the 0.5-preview `--isolation` utility). It loads after the generated utilities.
- **BREAKING** One spacing scale and one font-family layer. `--spacing` is the fluid unit (the dual-mode utility scale, `clamp(0.225rem, …, 0.25rem)`), and `--space-2xs … --space-2xl` are its named multiples (1, 2, 4, 6, 11, 24, 40). Removed: the numeric `--step-*` scale (write a utility number, `--max-w: 96`, or `calc(var(--spacing) * N)` in CSS; `--step-px` and `--step-full` are just `1px` and `100%`), `--gap-xs…xl` (now `--space-xs…xl`), `--_spacing-interval`, and `--font-body` / `--font-heading` / `--font-mono` (set `--font-family-body` / `-heading` / `-mono` directly).
- Sized token families run 2xs to 2xl: `--space-*`, `--font-size-*`, `--leading-*`, `--tracking-*`, `--paragraph-spacing-*`, `--radius-*`, `--shadow-*`, `--article-*`, plus the `data-ui="text-2xs"` and `"text-2xl"` roles. The new end values extend each curve (`--font-size-2xs` matches the eyebrow size and `--font-size-2xl` the h5 size; `--article-2xs` / `-2xl` are 40ch / 80ch).
- The full-page example pages that shipped under `examples/` in 0.4 (`index.html`, `components.html`, `forms.html`, …) are removed from the package pending a rewrite (the docs Templates section with them). The containment test (claim 8) now runs against every primitive fragment.
- Removed the unused `--is-breakpoint-*` flags.
- The manifest exports `CORE_RUNTIME` (`base/utils.js`, `signals.js`, `zazz-element.js`, `dialog-lifecycle.js`, `navigation.js`) and `CORE_POLYFILLS` (`base/scroll-state.js`, loaded only where `CSS.supports("container-type", "scroll-state")` fails), so the CLI vendors the navigation runtime and the scroll-state polyfill. Both exports are optional, so `MANIFEST_VERSION` stays 2.
- Fix: prose paragraph spacing read `--paragraph-spacing-multiplier` instead of `--_paragraph-spacing-multiplier`, so its margins were invalid; scroll-fade read an undeclared `--spacing-interval`; the lightbox image base scale and opacity hooks were never declared; the select picker read an undeclared `--ui-popover-backdrop-filter` (removed). A new guard test fails on any variable a kit stylesheet reads without a fallback and nothing declares.

### layout

- Fix: only a layout that is a direct child of a layout becomes a subgrid. One nested deeper (inside a card or section in a band) has no parent grid to share and used to collapse; it is now its own band grid.

### button

- **BREAKING** Identity is `data-ui="button"` (a space-separated token list matched with `~=`); `.ui-button` no longer matches. Presets are scoped: `data-button-variant="primary|secondary|tertiary|muted|ghost|outline|info|success|warning|destructive|link"` (`secondary`, `tertiary`, and `outline` are new; `outline` is a transparent surface with hook-colored text and border) and `data-button-size="sm|icon|icon-sm"` replace `data-variant` / `data-size`. Migration: `class="ui-button" data-variant="primary"` → `data-ui="button" data-button-variant="primary"`.
- **BREAKING** Hooks are named after the utilities they back (SPEC §9) and may take a scale number or a length where the utility is dual-mode:

  | 0.4                                                                                                          | 0.5                           |
  | ------------------------------------------------------------------------------------------------------------ | ----------------------------- |
  | `--ui-button-background(--hover/…)`                                                                          | `--ui-button-bg(--hover/…)`   |
  | `--ui-button-foreground(--hover/…)`                                                                          | `--ui-button-text(--hover/…)` |
  | `--ui-button-line-height`                                                                                    | `--ui-button-leading`         |
  | `--ui-button-padding`                                                                                        | `--ui-button-px` (dual)       |
  | `--ui-button-block-size`                                                                                     | `--ui-button-min-h` (dual)    |
  | `--ui-button-radius`                                                                                         | `--ui-button-rounded`         |
  | `--ui-button-gap`                                                                                            | unchanged (dual)              |
  | `--ui-button-font-size`, `-ring-color`, `-font-family`, `-font-weight`, `-border-*`, `-icon-size`, `-shadow` | unchanged                     |

  Every consumer inside the kit (toggle, select, autocomplete, combobox, command, lightbox, menu, navigation-menu, popover) reads the new names.

- Utilities work on a button: `--px: 4` beats a variant, which beats an inline or subtree hook, which beats the `:root` hook; `--px--md: 6` alone applies at md with the hook below; a stylesheet `--px` does nothing. Variants write non-inheriting privates, so a variant never cascades into a nested button while an inline hook does. An inline `--bg` flattens hover (use the hook or `--bg--hover` to keep it). The focus ring is published to `--_focus-ring` and survives `--shadow` and `--ring` utilities.
- The link variant's minimum block size is now `0` (was `fit-content`, which dual mode cannot carry); rendered size is unchanged.
- Hover styles sit behind `@media (hover: hover)`, so a tapped button no longer sticks in its hover color on touch screens.
- New `data-button-variant` values `info`, `success`, and `warning` fill the button with the `--color-info` / `--color-success` / `--color-warning` role and its `-foreground`, like `destructive`.
- Toaster's action and close buttons are created with `data-ui="button"` and `data-button-*` presets.
- The dual-mode hooks (`--ui-button-px`, `-min-h`, `-gap`) take scale numbers on the button itself; the select's option hooks (`--ui-option-px`, `-min-h`, `-gap`) alias them as raw lengths, so keep those hooks as lengths if you theme select options.

### separator

- **BREAKING** Identity is `data-ui="separator"`; `.ui-separator` no longer matches. The vertical form is `data-separator-orientation="vertical"` (was `data-orientation`). Migration: `<hr class="ui-separator" data-orientation="vertical">` → `<hr data-ui="separator" data-separator-orientation="vertical">`.
- **BREAKING** `--ui-separator-color` is renamed `--ui-separator-bg` (it backs the `--bg` utility); `--ui-separator-thickness` is unchanged. A `--bg` utility on the separator wins over the hook.

### fields

- The hover border (`--ui-field-border-color--hover`) is `--color-border` mixed with 10% `--color-primary` (was the full primary color).
- New example fragment `fields.html`: a field with hint and error, and a checkbox field group.
- **BREAKING** Identities are `data-ui="field"` (wrapper) and `data-ui="field-group"` (fieldset; `data-ui="radio-group"` shares its rules). Slots are `data-field-slot="label | description | hint | error"` (was `data-slot="field-*"`); the inline layout is `data-field-orientation="horizontal"` (was `data-orientation`). Migration: `<div class="ui-field"><label data-slot="field-label">` → `<div data-ui="field"><label data-field-slot="label">`.
- **BREAKING** The shared `--ui-field-*` family is renamed to utility names; every control in the kit reads the new names:

  | 0.4                                                                                                                                                                         | 0.5                                           |
  | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
  | `--ui-field-background(--hover)`                                                                                                                                            | `--ui-field-bg(--hover)`                      |
  | `--ui-field-background--focus`                                                                                                                                              | `--ui-field-bg--focus-within`                 |
  | `--ui-field-border-color--focus`                                                                                                                                            | `--ui-field-border-color--focus-within`       |
  | `--ui-field-foreground`                                                                                                                                                     | `--ui-field-text`                             |
  | `--ui-field-radius`                                                                                                                                                         | `--ui-field-rounded`                          |
  | `--ui-field-block-size`                                                                                                                                                     | `--ui-field-h`                                |
  | `--ui-field-font-size` / `-line-height`                                                                                                                                     | `--ui-field-font-size` / `--ui-field-leading` |
  | `--ui-field-padding`                                                                                                                                                        | `--ui-field-px`                               |
  | `--ui-field-template-columns`                                                                                                                                               | `--ui-field-template-cols`                    |
  | `--ui-field-align-self` / `-inline-size`                                                                                                                                    | `--ui-field-self` / `--ui-field-w`            |
  | `--ui-field-group-background`                                                                                                                                               | `--ui-field-group-bg`                         |
  | `--ui-field-group-padding` / `-margin`                                                                                                                                      | `--ui-field-group-p` / `--ui-field-group-m`   |
  | `--ui-field-label-color`                                                                                                                                                    | `--ui-field-label-text`                       |
  | `--ui-field-group-radius`                                                                                                                                                   | `--ui-field-group-rounded`                    |
  | `-border-width/style/color`, `-ring-color`, `-inset-child-radius`, `-addon-padding`, `-gap`, `-option-gap`, `-icon-size`, `-hint-translate--*`, `-group-display/border/gap` | unchanged                                     |

- **BREAKING** Slot styling is scoped to the wrapper: `data-field-slot="label"` and friends style only inside `data-ui="field"` (0.4 styled `data-slot="field-label"` anywhere). Migration: give the wrapping element `data-ui="field"`.
- The dual-mode hooks (`--ui-field-px`, `-h`, `-gap`) take scale numbers on the field wrapper and group; the controls still alias them as raw lengths until their own cycles, so keep those hooks as lengths if you theme inputs, selects, or textareas. Textarea and select read the `--focus-within` hooks under `:focus-visible` / `:open` respectively, as before.
- Each control now owns its disabled and `:user-invalid` rules in its own file (input, textarea, select, input-group, password-group, radio, checkbox) instead of `fields.css` listing them by class; rendering is unchanged. The dead `.ui-input-file` / `.ui-input-color` entries are dropped.
- Utilities work on the wrapper and the group: `--display`, `--template-cols`, `--gap`, `--self`, `--w` on a field; `--display`, `--bg`, `--gap`, `--rounded`, `--p`, `--m` on a group.

### badge

- **BREAKING** Identity is `data-ui="badge"`; presets are `data-badge-variant="primary|secondary|tertiary|muted|ghost|info|success|warning|destructive|link"` and `data-badge-size="icon"`. Hooks follow the button's rename (`background→bg`, `foreground→text`, `line-height→leading`, `padding→px`, `block-size→h`, `radius→rounded`; `-font-size` unchanged); the combobox tag template and `--ui-combobox-*` defaults read the new names. Migration: `class="ui-badge" data-variant="muted"` → `data-ui="badge" data-badge-variant="muted"`.
- Fix: the focus ring shows on keyboard focus alone; 0.4 required the pointer to be hovering as well. Hover styles sit behind `@media (hover: hover)`. A disabled badge still goes muted whatever its variant, as in 0.4.
- New `data-badge-variant` values `secondary` and `tertiary` (the brand roles) and `info`, `success`, `warning`, and `destructive` (the `--color-*` status roles with their `-foreground`); 0.4 badges had only `primary`, `muted`, `ghost`, and `link`.
- The link variant's block size is `auto` (was `fit-content`); rendered size is unchanged. Icon badges in the fragments name themselves with `aria-label` instead of a visually hidden span.

### kbd

- **BREAKING** The group's attribute form is `data-ui="kbd-group"` (the `<ui-kbd-group>` tag form is unchanged); `.ui-kbd-group` no longer matches. Hooks are renamed to utility names: `--ui-kbd-line-height→leading`, `-background→bg`, `-foreground→text`, `-radius→rounded`, `-padding-inline→px`, `-padding-block→py`, `-min-inline-size→min-w`, `-min-block-size→min-h` (`-font-size`, `-font-family`, `-border`, `-icon-size`, `-gap`, `-group-gap` unchanged); button, tooltip, and command read the new names. The bare `<kbd>` needs no identity and takes utilities (`--min-w: 8`) and subtree hooks as before.

### button-group

- **BREAKING** The attribute form is `data-ui="button-group"` (the `<ui-button-group>` tag form is unchanged); the vertical preset is `data-button-group-orientation="vertical"` (was `data-orientation`). Hooks: `--ui-button-group-radius→rounded`, `-background→bg`; `--rounded` and `--bg` utilities apply to the group.

### toggle

- **BREAKING** Identity is `data-ui="toggle"` on the `<label>`; presets are `data-toggle-variant="primary|muted|ghost|destructive"` and `data-toggle-size="sm|icon|icon-sm"`. Hooks follow the button's rename (`background→bg`, `foreground→text`, `line-height→leading`, `padding→px`, `block-size→min-h`, `radius→rounded`; `-font-size` unchanged); the `--checked`, `--checked-hover`, and `--checked-active` suffixes are unchanged. Migration: `class="ui-toggle" data-size="icon"` → `data-ui="toggle" data-toggle-size="icon"`.
- A disabled toggle still goes muted whatever its variant, as in 0.4. Utilities apply to the label (`--px: 4` beats the `sm` size); because the checked state lives on the nested input, the label's own state tiers (`--bg--checked`) do not fire: theme the checked look through the `--ui-toggle-*--checked` hooks. Hover styles sit behind `@media (hover: hover)`.

### toggle-group

- **BREAKING** The attribute form is `data-ui="toggle-group"` (the `<ui-toggle-group>` tag form is unchanged); the vertical preset is `data-toggle-group-orientation="vertical"` (was `data-orientation`). The checked, focused, or hovered toggle now floats above its neighbours so its border and ring paint over the shared edge, as in the button group. New hooks `--ui-toggle-group-rounded` and `--ui-toggle-group-bg` back the `--rounded` and `--bg` utilities on the group.

### accordion

- **BREAKING** The attribute form is `data-ui="accordion"` (the `<ui-accordion>` tag form is unchanged); `.ui-accordion` no longer matches. Hooks are unchanged (none backs a utility). The summary publishes its focus ring to `--_focus-ring`, so a `--shadow` utility on a summary keeps the ring.

### table

- **BREAKING** Identity is `data-ui="table"`; presets are `data-table-variant="alternating|grid"`, `data-table-size="sm"`, `data-table-layout="fixed"`, `data-table-state="selected"` on a row (was `data-state`), and `data-table-caption="top"` on the caption (was `data-side`). Hooks: `--ui-table-foreground→text`, `-background→bg`, `-cell-padding-block/inline→cell-py/cell-px`, `-head-block-size→head-h`, `-head-foreground→head-text`, `-foot-background→foot-bg`, `-row-background--hover/--selected→row-bg--hover/--selected`, `-alternating-background→alternating-bg`, `-caption-foreground→caption-text`, `-caption-padding-block/inline→caption-py/caption-px`; `-font-size`, `-font-family`, `-border`, `-head-border`, `-row-border`, `-column-border`, `-head-font-weight`, `-foot-font-weight` unchanged. Part hooks are read on cells, so the presets set the inheriting hooks (a preset on an outer table reaches a nested table, as in 0.4). Row hover sits behind `@media (hover: hover)`.

### progress

- **BREAKING** Identity is `data-ui="progress"`. Hooks: `--ui-progress-inline-size→w`, `-block-size→h` (both dual-mode), `-radius→rounded`, `-track-background→bg` (the element box is the track), `-bar-background→bar-bg`; `-track-border` and `-indeterminate-duration` unchanged. The meter reads the new names.

### meter

- **BREAKING** Identity is `data-ui="meter"`. Hooks: `--ui-meter-inline-size→w`, `-block-size→h` (dual-mode), `-radius→rounded`, `-track-background→bg`, `-bar-background(--suboptimum/--even-less-good)→bar-bg(…)`; `-track-border` unchanged.

### popover

- New example fragment `popover.html`: a button-anchored `[popover]` placed with `data-popover-side` / `data-popover-align`.
- **BREAKING** The placement presets on a `[popover]` element are `data-popover-side="top|bottom|left|right"` and `data-popover-align="start|center|end"` (were `data-side` / `data-align`); every kit fragment and the multiselect's forwarded panel attributes follow. The native `<select>` takes `data-select-side` / `data-select-align` instead (its rows of the placement matrix live in `select.css`). Addon alignment on input-group and password-group (`data-align="inline-end"`) is a different attribute and is unchanged.
- Fix: tooltip declared its popover overrides (`--ui-popover-position-area: block-start span-all`, shadow, origin, min width) on `:root`, which retinted and repositioned every popover loaded after it; they now sit on the tooltip content. A popover with no `data-popover-side` drops below its anchor again.
- **BREAKING** Hooks: `--ui-popover-radius→rounded`, `-button-radius→button-rounded`, `-padding→p`, `-min-inline-size→min-w`, `-max-inline-size→max-w`, `-margin-block→my`, `-margin-inline→mx` (the last five dual-mode: numbers or lengths only, so tooltip and navigation-menu set `--ui-popover-min-w: 0` where they had `fit-content` / `auto`); `-border-color`, `-shadow`, `-origin`, `-position-area`, `-position-try-fallbacks`, and the `--start`/`--end` motion tokens unchanged. The tokens navigation-menu published into the namespace (`--ui-popover-inline-size`, `-gap`, `-child-radius`, `-viewport-*`) are gone; set the `--ui-navigation-menu-popover-*` hooks instead.

### tooltip

- **BREAKING** The attribute form is `data-ui="tooltip"` (the `<ui-tooltip>` tag form is unchanged); slots are `data-tooltip-slot="trigger | content | arrow"` (were `data-slot="tooltip-*"`), styled only inside the tooltip. The content's placement uses the popover presets (`data-popover-side`, `data-popover-align`). Hooks: `--ui-tooltip-background→bg`, `-foreground→text`, `-radius→rounded`, `-padding-inline/block→px/py`, `-line-height→leading`, `-max-inline-size→max-w`, `-margin-block/inline→my/mx` (`px`, `py`, `max-w`, `my`, `mx`, and the unrenamed `gap` are dual-mode); `-border-color`, `-shadow`, `-gap`, `-font-size`, `-font-family`, `-font-weight`, `-arrow-*`, `-transition-*`, and the `--start`/`--end` motion tokens unchanged. Utilities on the content (`--bg`, `--px`, …) win over the hooks.
- New utility `--flex-wrap` (keyword, flow family; requires a base like every flow utility outside the no-base list).

### dialog

- **BREAKING** Identity is `data-ui="dialog"` on the `<dialog>`; slots are `data-dialog-slot="content | header | body | footer | close"` (were `data-slot="dialog-*"`), styled only inside the dialog; sizes are `data-dialog-size="article | container | screen"` (was `data-size`). Hooks: `--ui-dialog-inline-size→w` (dual-mode), `-block-size→h` (read raw: a length, or a tier carrying a length, applies; a scale number applies only as a base utility), `-background→bg`, `-foreground→text`, `-radius→rounded`; `-border`, `-shadow`, `-backdrop-*`, `-transition-*`, and the `--start`/`--end` motion tokens unchanged. Alert-dialog, command, mobile-menu, and lightbox read the new names. A `--bg` utility on the dialog retints the root only; the header fade and footer read the `--ui-dialog-bg` hook, so retheme the surface through the hook.

### alert-dialog

- **BREAKING** Identity is the token list `data-ui="dialog alert-dialog"` on the `<dialog>` (was `class="ui-dialog ui-alert-dialog"`). Hook: `--ui-alert-dialog-inline-size→w`; `-accent` and `-shadow` unchanged.

### menu

- **BREAKING** The attribute form is `data-ui="menu"` (the `<ui-menu>` tag form is unchanged); the panel slot is `data-menu-slot="popover"` (was `data-slot="menu-popover"`), styled only inside the menu; `menu.ts` looks for the new slot and accepts both forms. Hooks: `--ui-menu-button-radius→button-rounded`, `-min-inline-size→min-w` (dual-mode), `-option-gap→gap` (dual-mode); `-shadow` unchanged. Select reads the new radius name.

### navigation-menu

- **BREAKING** Identity is `data-ui="navigation-menu"`; slots are `data-navigation-menu-slot="list | item | trigger | popover | viewport | link | submenu | submenu-trigger"` (were `data-slot="navigation-menu-*"`), styled only inside the menu; presets on the popover slot are `data-navigation-menu-variant="submenu"`, `data-navigation-menu-size="container | root | screen"`, and `data-navigation-menu-animation="slide-down"` (were `data-variant` / `data-size` / `data-animation`); placement alignment stays `data-popover-align`. Hooks: `--ui-navigation-menu-popover-child-radius→popover-child-rounded`, `-popover-inline-size→popover-w`, `-popover-viewport-align-items→popover-viewport-items`, `-popover-viewport-template-columns→popover-viewport-template-cols`, `-popover-viewport-min-inline-size→popover-viewport-min-w`; the rest unchanged. The stylesheet reads its own hooks directly instead of republishing them as `--ui-popover-child-radius`, `-gap`, `-inline-size`, and `-viewport-*`.
- New utility `--shrink` (`flex-shrink`, raw, flow family).

### mobile-menu

- **BREAKING** Identity is the token list `data-ui="dialog mobile-menu"` on the `<dialog>` (was `class="ui-mobile-menu"` beside `ui-dialog`); slots are `data-mobile-menu-slot="viewport | header | body | footer"`; the animation preset is `data-mobile-menu-animation="slide-right"` (was `data-animation`). Hooks: `--ui-mobile-menu-background→bg`, `-foreground→text`, `-header-padding-block→header-py` (`-header-padding-inline` keeps its two-value name), `-body-padding-inline/block→body-px/body-py`, `-footer-padding→footer-p`, `-nested-accordion-padding-inline-start→nested-accordion-pl`; `-backdrop-color`, `-footer-gap`, and the `-viewport-*` motion tokens unchanged.

### input

- **BREAKING** Identity is `data-ui="input"`. Hooks: `--ui-input-inline-size→w`, `-min-inline-size→min-w`, `-padding-inline-start/end→pl/pr` (all dual-mode), `-line-height→leading`, `-radius→rounded`; `-font-size`, `-border-*`, and `-calendar-picker-*` unchanged. Height and surface colors still come from the `--ui-field-*` family. The focus ring is published to `--_focus-ring` and survives a `--shadow` utility; hover sits behind `@media (hover: hover)`. Input-group and password-group select the new identity.

### textarea

- **BREAKING** Identity is `data-ui="textarea"`. Hooks: `--ui-textarea-inline-size→w`, `-min-inline-size→min-w`, `-padding→p` (dual-mode), `-min-block-size→min-h`, `-max-block-size→max-h` (read raw: their defaults are `lh` lengths, so lengths and tiers apply and a scale number applies only as a base utility), `-line-height→leading`, `-radius→rounded`; `-font-size`, `-border-*`, and `-resize` unchanged. The focus ring is published to `--_focus-ring`; hover sits behind `@media (hover: hover)`.

### select

- **BREAKING** Identity is `data-ui="select"` on the `<select>`; picker placement presets are `data-select-side` / `data-select-align` (were `data-side` / `data-align`). The multiselect's attribute form is `data-ui="multiselect"` (the `<ui-multiselect>` tag form is unchanged); its config attributes are `data-multiselect-placeholder`, `data-multiselect-label-more`, `data-multiselect-side`, and `data-multiselect-align` (were unprefixed; the unprefixed names are no longer read); its stamped parts carry `data-multiselect-slot="trigger | label | icon | panel | option"`, the trigger carries `data-ui="select"`, and the enhanced native select is marked `data-multiselect-state="enhanced"` (was `data-multiselect-enhanced`). Hooks: `--ui-select-inline-size→w`, `-min-inline-size→min-w`, `-padding-inline-start/end→pl/pr` (dual-mode), `-line-height→leading`, `-radius→rounded` (`-font-size` unchanged); options: `--ui-option-line-height→leading`, `-padding→px`, `-block-size→min-h`, `-radius→rounded`, `-background→bg`, `-foreground→text` (`-font-size` unchanged); autocomplete and combobox read the new option names. The focus ring is published to `--_focus-ring`; hover sits behind `@media (hover: hover)`.
- Fix: the focus-ring rule is `:is(:focus-visible, :open)`, a forgiving list, so an engine without `:open` keeps the ring (0.4's selector list dropped the whole rule there).

### autocomplete

- **BREAKING** The attribute form is `data-ui="autocomplete"` (the `<ui-autocomplete>` tag form is unchanged); parts are `data-autocomplete-slot="panel | list | item | group | group-label | empty"` (were `data-slot="autocomplete-*"`), styled only inside the autocomplete; item facts are `data-autocomplete-value` / `data-autocomplete-keywords` and root config is `data-autocomplete-sort` / `data-autocomplete-min-length`; only the prefixed names are read (`data-value`, `data-keywords`, `data-sort`, `data-filter`, `data-min-length`, and `data-slot="autocomplete-*"` are not); the keyboard highlight is `data-autocomplete-state="highlighted"` (the legacy `data-highlighted` flag is no longer written). Hook: `--ui-autocomplete-panel-max-block-size→panel-max-h` (read raw); `-shadow` unchanged.
- Fix: the highlighted row in autocomplete, combobox, and command panels showed no highlight since the button started reading variant privates ahead of hooks; the highlight now writes the button's privates.

### combobox

- **BREAKING** The attribute form is `data-ui="combobox"` (the `<ui-combobox>` tag form is unchanged); parts are `data-combobox-slot="value | control | trigger | panel | list | item | group | group-label | empty | tag | tag-label | tag-remove | tag-template"` (were `data-slot="combobox-*"`); the variant is `data-combobox-variant="multiselect"`, item and tag facts are `data-combobox-value` / `data-combobox-keywords`, and root config is `data-combobox-label-remove` / `-sort` / `-min-length`; only the prefixed names are read (`data-value`, also as an item's form value, `data-keywords`, `data-variant`, `data-label-remove`, `data-sort`, `data-filter`, `data-min-length`, and `data-slot="combobox-*"` are not); the keyboard highlight is `data-combobox-state="highlighted"`; stamped hidden inputs are marked `data-combobox-state="stamped"` (was `data-combobox-stamped`). The control reads the resolver chain and publishes its focus ring to `--_focus-ring`, so a `--shadow` utility keeps the ring. Hooks: `--ui-combobox-inline-size→w`, `-min-inline-size→min-w`, `-padding-inline-start/end→pl/pr`, `-radius→rounded`, `-panel-max-block-size→panel-max-h`, `-control-align-items→control-items`, `-control-block-size→control-h`, `-control-min-block-size→control-min-h`, `-control-padding-block→control-py`, `-input-min-inline-size→input-min-w`, `-input-min-block-size→input-min-h`, `-tag-padding-block→tag-py`, `-tag-max-inline-size→tag-max-w`, `-tag-remove-radius→tag-remove-rounded`; the rest unchanged.
- Fix: the combobox read the select's `--ui-select-padding-inline-*` and `-radius` hooks under their 0.4 names after the select rename, so its control had lost its padding and radius.

### command

- **BREAKING** The attribute form is `data-ui="command"` (the `<ui-command>` tag form is unchanged); parts are `data-command-slot="panel | header | input | list | item | group | group-label | footer | empty"` (were `data-slot="command-*"`); item facts are `data-command-value` / `data-command-keywords` / `data-command-hotkey` and root config is `data-command-sort` / `data-command-min-length`; the keyboard highlight is `data-command-state="highlighted"`, the item's stay-open flag is `data-command-stay-open` (was `data-stay-open`); only the prefixed names are read (`data-value`, `data-keywords`, `data-hotkey`, `data-stay-open`, `data-sort`, `data-filter`, `data-min-length`, and `data-slot="command-*"` are not), and the typeahead family no longer writes the legacy `data-highlighted` flag. Hooks: `--ui-command-min-inline-size→min-w` (dual-mode), `-max-block-size→max-h`, `-input-padding→input-p`, `-footer-padding→footer-p`; the rest unchanged.
- New root option `data-command-filter="none"` for a list another source already filtered (a search index, a server): every item stays visible in document order while keyboard navigation, highlight, and ARIA still run. Fix: Enter on a highlighted item dispatched `zazz:command-select` twice (the synthetic click re-entered the commit); it fires once.

### checkbox

- **BREAKING** Hooks: `--ui-checkbox-background(--checked)→bg(--checked)`, `-radius→rounded`, `-checkmark-size` / `-indeterminate-size→glyph-size`; `-size` (dual-mode, backs `--size`) and `-border-*` unchanged. The glyph is a masked `::before` painted in the new `--ui-checkbox-foreground`, so `-checkmark-mask` / `-indeterminate-mask` take a `mask` value (were `background-image` URLs). The native control needs no identity; the focus ring is published to `--_focus-ring` and hover sits behind `@media (hover: hover)`.
- Fix: select-all groups mark table rows with `data-table-state="selected"` (was `data-state`), which the migrated table reads; the row highlight had been lost since the table cycle.

### slider

- **BREAKING** Hooks: `--ui-slider-track-block-size→track-h`, `-track-background→track-bg`, `-track-radius→track-rounded`, `-thumb-background→thumb-bg`, `-thumb-radius→thumb-rounded`; the rest unchanged. The hooks now live on `:root` in the variables layer (0.4 declared them on the element, which silently shadowed any `:root` or subtree override); hover sits behind `@media (hover: hover)`.

### switch

- **BREAKING** Hooks: `--ui-switch-track-inline-size→track-w`, `-track-block-size→track-h` (both dual-mode), `-track-background(--hover/--checked/--checked-hover)→track-bg(…)`, `-thumb-background→thumb-bg` (new `-thumb-bg--hover`), `-radius→rounded`; `-track-padding`, `-thumb-size`, `-thumb-shadow`, `-thumb-translate`, `-thumb-scale` unchanged. The native control needs no identity; the focus ring is published to `--_focus-ring` and hover sits behind `@media (hover: hover)`.

### input-group

- **BREAKING** Identity is `data-ui="input-group"` on the `<label>` shell; slots are `data-input-group-slot="addon | text"` (were `data-slot="input-group-*"`); addon alignment is `data-input-group-align="inline-start | inline-end | block-start | block-end"` (was `data-align`). Hooks: `--ui-input-group-align-items→items`, `-inline-size→w`, `-min-block-size→min-h`, `-padding→p` (the last three dual-mode, as is `-gap`), `-foreground→text`, `-textarea-min-block-size→textarea-min-h`, `-textarea-padding-inline/block→textarea-px/textarea-py`; `-font-size`, `-display`, `-flex-wrap`, `-cursor`, `-font-weight`, `-shadow` unchanged. The focus ring is published to `--_focus-ring`; hover sits behind `@media (hover: hover)`.

### password-group

- **BREAKING** Identity is `data-ui="password-group"` on the `<label>` shell (the `<ui-password>` tag form is unchanged); slots are `data-password-group-slot="addon | text | toggle | icon-show | icon-hide"`; addon alignment is `data-password-group-align`; the toggle labels are `data-password-group-label-show` / `-label-hide` on `<ui-password>` (`data-label-show` / `data-label-hide` are no longer read). Hooks follow the input group's rename (`align-items→items`, `inline-size→w`, `min-block-size→min-h`, `padding→p`, `foreground→text`, `textarea-*` sizes; `-font-size` unchanged). The focus ring is published to `--_focus-ring`; hover sits behind `@media (hover: hover)`.

### otp

- **BREAKING** The attribute form is `data-ui="otp"` (the `<ui-otp>` tag form is unchanged); the code field carries `data-otp-slot="input"` beside `data-ui="input"` (was `class="ui-otp-input"`); stamped parts are `data-otp-slot="rail | cell | separator"` (were `data-slot="otp-*"`, the cell was `otp-slot`), and cell state is the token list `data-otp-state="filled active"` (were `data-filled` / `data-active`). Hooks: `--ui-otp-slot-*` → `--ui-otp-cell-*` with `inline-size→w`, `block-size→h`, `background→bg`, `radius→rounded` (`-font-size` and `-border-*` keep their suffix); `--ui-otp-separator-color→separator-text`; `-gap` and `-caret-color` unchanged.

### radio

- **BREAKING** Identity is `data-ui="radio"` on the input. Hooks: `--ui-radio-background(--checked)→bg(--checked)`, `-radius→rounded`, `-background-size→dot-size`, `-dot-gradient` / `-dot-inner-stop` / `-dot-outer-stop→dot-mask` (the dot is a masked `::before` painted in `-dot-foreground`); `-size` (dual-mode, backs `--size`), `-border-*`, and `-dot-foreground` unchanged. The focus ring is published to `--_focus-ring`; hover sits behind `@media (hover: hover)`.

### tabs

- **BREAKING** The attribute form is `data-ui="tabs"` (the `<ui-tabs>` tag form is unchanged); parts are `data-tabs-slot="list | indicator | label | label-text | panel"` (were `data-slot="tabs-*"`); the vertical preset is `data-tabs-orientation="vertical"` (was `data-orientation`, no longer read). Hooks: `--ui-tabs-track-radius→track-rounded`, `-track-background→track-bg`, `-indicator-background→indicator-bg`, `-indicator-radius→indicator-rounded`, `-label-line-height→label-leading`, `-label-background(--hover/--active)→label-bg(…)`, `-label-foreground(--hover/--active)→label-text(…)`, `-label-padding→label-px`, `-label-min-block-size→label-min-h`; `-label-font-size` and the rest unchanged. Label hover sits behind `@media (hover: hover)`.

### carousel

- **BREAKING** The attribute form is `data-ui="carousel"` (the `<ui-carousel>` tag form is unchanged); parts are `data-carousel-slot="viewport | container | slide | prev | next | dots | dot | thumbs"` (were `data-slot="carousel-*"`; an element that serves two primitives now carries both attributes, e.g. `data-slot="lightbox-slide" data-carousel-slot="slide"`). JS state is `data-carousel-state`: `active` on the current dot or thumb (was the `is-active` class) and `dragging` on the viewport while a pointer drags it (the kit no longer reads the Embla ClassNames plugin's `is-dragging` class; the plugin remains available for your own CSS). Hook: `--ui-carousel-slide-min-inline-size→slide-min-w`; `-slide-basis`, `-touch-action`, `-cursor--grabbing` unchanged; new `--ui-carousel-gap` (see base). The container takes a dual-mode `--gap` utility. Fix: the script discovered class-form roots after the identity moved; it now discovers `[data-ui~="carousel"]`.

### lightbox

- **BREAKING** The attribute form is `data-ui="lightbox"` (the `<ui-lightbox>` tag form is unchanged); parts are `data-lightbox-slot="gallery | stage | slide | content | thumbs | thumb | thumb-content | thumbs-prev | thumbs-next | dialog | prev | next | close | counter"` (were `data-slot="lightbox-*"`), carried beside `data-carousel-slot` where an element serves both primitives. The active thumb and the in-view, snapped dialog slide key on `data-carousel-state` tokens that the carousel script now writes itself (`active`, `in-view`, `snapped`), so the Embla ClassNames plugin is no longer required and the fragments drop `data-carousel-plugins="class-names"`. Hooks: `--ui-lightbox-aspect-ratio→aspect`, `-slide-radius→slide-rounded`, `-thumb-radius→thumb-rounded`; the rest unchanged. Hover effects sit behind `@media (hover: hover)`.

### toaster

- **BREAKING** The attribute form is `data-ui="toaster"` (the `<ui-toaster>` tag form is unchanged); the position preset is `data-toaster-position` (was `data-position`); stamped parts carry `data-toaster-slot="list | toast | icon | content | title | description | action | close"` (were `data-slot="toaster-*"`); a toast's variant is `data-toaster-variant` and its id `data-toaster-id`; JS state is the token list `data-toaster-state`: `expanded` on the region (was `data-expanded="true"`) and `front`, `visible`, `removed` on a toast (were `data-front` / `data-visible` / `data-removed` booleans; a hidden toast now simply lacks `visible`). Hooks: `--ui-toaster-background→bg`, `-foreground→text`, `-radius→rounded`, `-inline-size→w`, `-padding→p`, `-description-foreground→description-text`; `-title-font-size`, `-description-font-size`, and the rest unchanged.
- **BREAKING** The declarative trigger's attributes are prefixed: `data-title`, `data-description`, `data-variant`, `data-duration`, `data-close-button` → `data-toaster-title`, `data-toaster-description`, `data-toaster-variant`, `data-toaster-duration`, `data-toaster-close-button`; the unprefixed names are no longer read. Migration: add the `toaster-` prefix on buttons with `command="--toast*"`.

### reveal

- New example fragment `reveal.html`: a staggered `data-reveal-each` group.
- **BREAKING** A revealed target is marked `data-reveal-state="in-view"` by the script (was the `in-viewport` class); the identity stays `data-reveal` / `data-reveal-each` and the `data-reveal-*` config attributes are unchanged. Migration: if your CSS keyed on `.in-viewport`, switch to `[data-reveal-state~="in-view"]`.
- **BREAKING** `--ui-reveal-global-ease` is `--ui-reveal-global-timing-function` (the script writes and reads the new name; a per-element `--ui-reveal-ease` is unchanged). Migration: rename the hook where you set it.

### card

- New `card.css`: `data-ui="card"` is a grid surface with `--ui-card-bg`, `-text`, `-rounded`, `-shadow`, `-border-width`, `-border-style`, `-border-color`, and dual-mode `-gap` and `-p` hooks. The default card is bare (no padding, radius, or shadow) so media can run edge to edge. Every card has a 1px border, transparent unless a variant colors it, so cards line up whatever their variant. `data-card-variant="outline"` colors the border `--color-border`, `"muted"` sets a `--color-muted` background, and `"floating"` colors the border and adds a `--shadow-sm`; each variant also adds `--space-md` padding and the `--radius-lg` radius. A variant never cascades into a nested card; an inline hook does (SPEC claim 26). The card fragments compose the surface with utilities instead of utility classes.

### callout

- New `callout.css`: `data-ui="callout"` is a padded grid with a 1px border, for asides and alerts. Hooks: `--ui-callout-bg`, `-text`, `-rounded`, `-shadow`, `-border-width`, `-border-style`, `-border-color`, and dual-mode `-gap` and `-p`. The default is a card surface with a `--color-border` border. `data-callout-variant="muted"` is a muted card surface (its border goes transparent, so every variant is the same size). `"info"`, `"success"`, and `"warning"` take the matching badge's tint and border, with the role mixed toward `--color-foreground` for text; `"destructive"` is the destructive badge's solid fill.

### avatar

- This markup-only primitive's fragments carry utilities and `data-ui` tokens instead of utility classes; nothing changes in the kit's CSS.

### breadcrumbs

- This markup-only primitive's fragments carry utilities and `data-ui` tokens instead of utility classes; nothing changes in the kit's CSS.

### menubar

- This markup-only primitive's fragments carry utilities and `data-ui` tokens instead of utility classes; nothing changes in the kit's CSS.

### toolbar

- This markup-only primitive's fragments carry utilities and `data-ui` tokens instead of utility classes; nothing changes in the kit's CSS.

### debug

- `<ui-debug>`'s `attribute-outside-identity` check (and the lint rule sharing it) accepts the attributes of the identity a custom command names on its invoker: `<button commandfor="t" command="--toast" data-toaster-title="Saved">` passes because `--toast` names the toaster, whose script reads them off the button. Another identity's attributes on the same button are still flagged.

## 0.4.1 (2026-09-04)

Housekeeping on top of 0.4.0: the vestigial `anchor-size()` `@supports` gates come out, and the anchor-positioning support notes in the CSS headers and ADR-0011 are corrected. No rendered output changes in any browser — see the reasoning on the gate entry below.

### base

- The four `@supports (inline-size: anchor-size(width))` gates are removed (autocomplete panel, combobox panel, select `::picker(select)`, multiselect panel); `min-inline-size: anchor-size(width)` now applies unconditionally. **Not a browser-floor raise, and not breaking:** in a browser without `anchor-size()` the function is unknown, so the declaration is dropped at parse time and the `inline-size: max-content` above it still stands — exactly what the gate produced. `anchor-size()` is also Baseline 2026 (Chrome 125, Firefox 147, Safari 26.0), inside the support floor either way. Migration: none.
- The `anchor-name` gates in popover, tooltip, select, and tabs are deliberately **kept**. Unlike `anchor-size()`, dropping those would change rendering: full `anchor-name` support starts at Safari 27, and on Safari 26.x the gate is what keeps a popover UA-centered instead of an unpositioned top-left box. `tabs.css` also keeps its `@supports not` branch, which is a real designed fallback (indicator hidden, filled label instead). `popover.css` records when to retire them.
- Corrected support notes in `popover.css`, `autocomplete.css`, `combobox.css`, and `select.css`: anchor positioning reached Baseline in January 2026 (Chrome 151, Firefox 147, Safari 27), so the headers no longer claim Firefox lacks it. ADR-0011's support matrix is corrected the same way, and it now records why no anchor-positioning polyfill is adopted (`@oddbird/css-anchor-positioning` implements no `anchor-size()`, no dynamic anchors, and wraps the target in a way that disturbs custom-element lifecycles).

## 0.4.0 (2026-09-03)

One theme: the **polyfill set is corrected and cut to one**. The Popover API and Invoker Commands are native across the kit's browser floor and are no longer polyfilled; `interestfor` — which is Chromium-only and drives every tooltip — was never actually polyfilled despite appearing to be, and now is. Net effect: tooltips and hover-open menus start working in Firefox and Safari, and the head's polyfill payload drops from ~228 KB to 15 KB. See ADR-0011.

### base

- **BREAKING** The head contract ships one polyfill instead of two: `invokers@2.2.2/dist/esm/production/interest.js` (Interest Invokers). `@oddbird/popover-polyfill` is removed — the Popover API is native in Chrome 114+, Firefox 125+, Safari 17+, iOS Safari 18.3+, all below the support floor — and the `invokers` `compatible` build (Invoker Commands: Chrome 135+, Firefox 144+, Safari 26.2+) is replaced by the `interest` build from the same package. Migration: re-run `zazz-ui update` (vendored) or re-render `buildHead` / regenerate your `head.html`; if you hand-maintain your head, replace both old script tags with the single `interest.js` tag and its `sha384-hR2BVNtsS7fIIMwOm+f7MY0JZfuByGhQQfevCBB6evFATKzBsTw0JzH/RxD94z2T` hash.
- **BREAKING** Browser floor raised to match: the Popover API and Invoker Commands are now assumed native rather than polyfilled. Browsers below the floor no longer get popover behavior at all (a closed `[popover]` keeps the UA's `display: none`) instead of degrading through the polyfill. Migration: none if you were already on the documented floor (latest Chrome/Firefox/Safari, two versions back).
- **BREAKING** The `.\:popover-open` class hack is gone from every selector and `matches()` guard — 18 sites across popover, tooltip, menu, navigation-menu, command, select, combobox, autocomplete, toaster, and `base/typeahead`. Selectors are plain `:popover-open` now. `command.css` keeps `:where(:popover-open, [open])`; that branch is the dialog form of the panel, not the polyfill. Migration: if your own CSS matched `.\:popover-open` to hook Zazz popovers, switch to `:popover-open`.

### tooltip

- Fix: tooltips now work in Firefox and Safari. The trigger is `interestfor`, and the previously loaded polyfill (`invokers/compatible`) contained no `interestfor` implementation at all, so tooltips were silently Chromium-only. The `invokers/interest` build supplies it.
- Header comment corrected: the Popover API is native across the floor, and `interestfor`'s implicit anchors still are not polyfilled (explicit `anchor-name` is why the styling holds).

### menu

- Fix: the optional hover/focus-open path on menu, menubar, and navigation-menu triggers (`interestfor` alongside `popovertarget`) now works outside Chromium, for the same reason as tooltip.

## 0.3.0 (2026-09-02)

Three themes: (1) **theming is single-source** — every theme role is declared once as a `light-dark()` pair, and `.dark`/`.light`/`[data-theme]` are pure `color-scheme` pins that re-resolve the same tokens (the inverted-popover feature is removed); (2) **utility classes go fully logical** — every physical-side declaration becomes its logical equivalent, every side-named class gains a logical-name alias, and border widths and dividers arrive; (3) the **cascade layer contract is reworked** around `vendors`, a grouped `legacy`, `zazz.plugins`, and `overrides`. In LTR horizontal writing with system theming, default rendering is unchanged except where flagged below.

### base

- Theme roles are now **declared exactly once** as `light-dark()` pairs on `:root`; `.dark`/`.light` and `[data-theme="dark"|"light"]` are pure `color-scheme` pins that also re-assert `color`. Scopes nest — a `.light` island inside a `.dark` section re-lightens its subtree. Override a role once (`--primary: light-dark(…, …)`) and every mode picks it up. **Visible change:** the manual/toggled dark palette had drifted from the system-dark arms and is now reconciled to them — `--border` (tint-100), `--popover` (neutral-950), `--primary`/`--secondary` (800), `--tertiary` (800) replace the stale tint-200/shade-950/500/400 copies, so toggled dark now matches system dark exactly.
- **BREAKING** The inverted-popover feature is removed: the `--use-inverted-popovers` property and the `data-use-inverted-menu` attribute no longer exist. Popovers follow the page's color scheme. Migration: delete both from your markup/CSS; to force a dark popover, set `color-scheme: dark` on it (tokens re-resolve automatically).
- New **text-decoration utilities**: `underline`, `overline`, `line-through`, `no-underline`.
- New **border width utilities**: `border-1` to `border-4` (all sides), per-side `border-{t|b}-{1-4}`, `border-{l|s}-{1-4}`, `border-{r|e}-{1-4}`. Compose with border color classes. Not responsive.
- New **divider utilities**: `divide-x` / `divide-y` draw a 1px border on the trailing logical edge of every direct child except the last. Children inherit `--_border-color`, so border color classes on the container recolor the dividers.
- New **logical-name aliases** (identical values to their physical-name twins): `inline-*`/`block-*` for `w-*`/`h-*` (plus `min-`/`max-` variants), `start-*`/`end-*` for `left-*`/`right-*`, `ps-*`/`pe-*` for `pl-*`/`pr-*`, `ms-*`/`me-*` for `ml-*`/`mr-*` (negative margins included), `border-s`/`border-e` for `border-l`/`border-r`, `rounded-s/e/ss/se/ee/es-*` for `rounded-l/r/tl/tr/br/bl-*`, and `text-start`/`text-end` for `text-left`/`text-right` (responsive variants included).
- Positioning, border, radius, and text-align utilities converted from physical to logical properties/values: `left:` → `inset-inline-start:`, `border-right:` → `border-inline-end:`, physical corner radii → `border-start-start-radius` etc., `text-align: left|right` → `start|end`. Rendering only changes in RTL/vertical writing modes, where utilities now mirror with the text direction.
- **BREAKING** Internal radius composition variables renamed to logical corners: `--_radius-top-left|top-right|bottom-right|bottom-left` → `--_radius-start-start|start-end|end-end|end-start`. Migration: rename in any custom CSS that reads or sets the `--_radius-*` vars (they are internal, so most consumers are unaffected).
- Fix: `z-isolate` declared invalid `z-index: isolate` (a no-op); now `isolation: isolate` as documented.
- Fix: `--ui-prose-figcaption-gap` was consumed by `.ui-prose figure` but never declared; now declared (`0px`, preserving current spacing) so the hook works.
- Fix: the `global-view-transition--old` keyframes read `--view-transition-opacity--new`; they now read `--view-transition-opacity--old`, making that documented hook functional (defaults are identical, so default rendering is unchanged).
- Fix: article containers' `data-container="full"|"bleed"` referenced undeclared `--article-full`/`--article-bleed` tokens (the rules were invalid and fell back to auto width); they now implement band-container semantics — `full` spans the available width keeping gutters, `bleed` runs edge to edge.
- **BREAKING** Cascade layer contract reworked: top-level order is now `variables, reset, vendors, legacy, zazz, overrides`. New `vendors` layer for third-party CSS that does not build on Zazz (above `reset` so the reset can't clobber library widgets, below `legacy`). The `migrations` top-level layer moved to a `legacy.migrations` sublayer — `legacy` now nests `imports, components, utilities, migrations`, so deleting a finished migration is dropping one layer; shims still beat all other legacy CSS but no longer beat Zazz (use `overrides` for that). New `zazz.plugins` sublayer between `components` and `utilities` for Zazz-dependent extensions (added variants can restyle the primitives they extend; utilities still win). New `overrides` top-level layer as the structured app-override slot — only unlayered CSS outranks it. Migration: import whole legacy files with `layer(legacy.imports)` (never bare `layer(legacy)` — un-sublayered rules form an implicit final sublayer that beats the shims), move `migrations.css` to `layer(legacy.migrations)`, and move any shim that had to override Zazz into `@layer overrides`.

### button

- Buttons paint with `background-clip: padding-box`, and filled variants (`primary`, `secondary`, `muted`, …) now default their border color to the variant background (`--ui-button-border-color: var(--ui-button-background)` and the `--hover`/`--active` pairs) instead of `transparent`. Same rendered look with cleaner edges on translucent backgrounds; if you overrode a variant background, its border now follows automatically.

### badge

- Same treatment as buttons: `background-clip: padding-box`, and variant border colors default to the variant background instead of `transparent`.

### carousel

- Example markup: dropped a redundant `font-heading` class from the example heading (`text-h5` already applies the heading weight).

### tooltip

- Example markup no longer carries `data-use-inverted-menu="false"` — the attribute was removed with the inverted-popover feature (see base).

## 0.2.0 (2026-08-31)

Token naming consistency pass + shared field-family inheritance. Two themes: (1) every token is now named after the **logical** CSS property it feeds (`-block-size`, never `-height`), and interactive controls decompose borders into `-border-width` / `-border-style` / `-border-color` parts; (2) buttons, toggles, tabs, checkboxes, radios, and badge borders now **default to the shared `--ui-field-*` family**, so one `--ui-field-radius` or `--ui-field-block-size` override retunes every control that sits on a line together. Default rendering is unchanged — the new aliases resolve to the same values.

### base

- **BREAKING** `fields.css` now registers first among primitives in `index.css` (it owns the shared `--ui-field-*` family); `CSS_CASCADE_ORDER` and the `button`/`badge`/`tabs`/`checkbox` manifest entries gained a `fields` dependency. Migration: re-run `zazz-ui update` (vendored) or re-emit your import order from the manifest; hand-maintained subsets must load `fields.css` before its consumers.
- CONVENTIONS.styles.md §5/§6 now document the token-naming rules: logical property names, full property names (no abbreviations), the border width/style/color decomposition (composed at the usage site, never into a `:root` token), `-foreground` vs `-{part}-color`, and sanctioned cross-component token defaults.
- Physical `top`/`left`/`width`/`height` declarations converted to logical equivalents in dialog, lightbox, mobile-menu, tooltip, carousel, and badge; remaining physical uses are commented exceptions (`anchor()` side keywords, centering idioms).
- **BREAKING** `group-hover:scale-*` now matches the regular `scale-*` set (`0`, `25`, `50`, `75`, `90`, `98`, `99`, `100`, `101`, `102`, `110`, `125`, `150`). Dropped `95`/`105`. Migration: `group-hover:scale-95` → `group-hover:scale-98` (or `90`); `group-hover:scale-105` → `group-hover:scale-102` (or `110`).

### fields

- **BREAKING** `--ui-field-height` → `--ui-field-block-size`. Migration: rename the token in your overrides.
- **BREAKING** `--ui-field-border` (color-valued) → `--ui-field-border-color`; `--ui-field-border--hover/--focus` → `--ui-field-border-color--hover/--focus`. New `--ui-field-border-width` (1px) and `--ui-field-border-style` (solid) parts. Migration: rename color overrides; width/style are now their own hooks.

### input

- **BREAKING** `--ui-input-border-radius` → `--ui-input-radius`; `--ui-input-border` (shorthand) replaced by `--ui-input-border-width/-style/-color` aliases of the field parts. Migration: rename, or override the `--ui-field-border-*` parts to move the whole family.
- `--ui-input-calendar-picker-radius` now defaults to `--ui-field-inset-child-radius` (same value).

### textarea

- **BREAKING** `--ui-textarea-border-radius` → `--ui-textarea-radius`; `--ui-textarea-border` replaced by `--ui-textarea-border-width/-style/-color`. `--ui-textarea-font-size` now defaults to `--ui-field-font-size` (same value).

### select

- **BREAKING** `--ui-select-border-radius` → `--ui-select-radius`; `--ui-select-border` replaced by `--ui-select-border-width/-style/-color`; `--ui-option-height` → `--ui-option-block-size`; `--ui-option-border(--hover/--active)` replaced by `--ui-option-border-width/-style/-color` (+ `-color--hover/--active`).

### otp

- **BREAKING** `--ui-otp-slot-border` replaced by `--ui-otp-slot-border-width/-style/-color`.

### combobox

- **BREAKING** `--ui-combobox-border-radius` → `--ui-combobox-radius`; `--ui-combobox-border` replaced by `--ui-combobox-border-width/-style/-color` (aliasing the select parts); `--ui-combobox-control-align` → `--ui-combobox-control-align-items`; `--ui-combobox-control-wrap` → `--ui-combobox-control-flex-wrap`; removed the dead `--ui-combobox-display` token (nothing consumed it).

### input-group

- **BREAKING** `--ui-input-group-text-size/-text-weight/-text-color` → `--ui-input-group-font-size/-font-weight/-foreground`; `--ui-input-group-align` → `-align-items`; `--ui-input-group-wrap` → `-flex-wrap`.

### password-group

- **BREAKING** same renames as input-group (`-text-*` → `-font-*`/`-foreground`, `-align` → `-align-items`, `-wrap` → `-flex-wrap`).

### button

- Button metrics now default to the shared field family: `--ui-button-block-size/-font-size/-line-height/-padding/-radius/-icon-size/-ring-color` alias `--ui-field-*`, and `--ui-button-border-width/-style` alias the field border parts (same values as before; retune `--ui-field-*` and buttons follow, remap `--ui-button-*` to diverge).
- **BREAKING** `--ui-button-height` → `--ui-button-block-size`; `--ui-button-border(--hover/--active)` (shorthands) replaced by `--ui-button-border-color(--hover/--active)` color parts. Migration: rename; to restyle the whole border override the width/style/color parts.

### toggle

- **BREAKING** `--ui-toggle-height` → `--ui-toggle-block-size`; `--ui-toggle-border*` shorthands replaced by `--ui-toggle-border-width/-style/-color` (+ `-color--hover/--active/--checked/--checked-hover/--checked-active`), defaulting to the button parts.

### badge

- **BREAKING** `--ui-badge-height` → `--ui-badge-block-size`; `--ui-badge-border(--hover/--active)` replaced by `--ui-badge-border-width/-style/-color` parts. Border + ring now default to `--ui-field-*` (same values); metrics stay an independent smaller scale.

### tabs

- **BREAKING** `--ui-tabs-label-min-height` → `--ui-tabs-label-min-block-size`.
- Track/label metrics now default to the field family: `--ui-tabs-track-radius` (`--ui-field-radius`), `--ui-tabs-indicator-radius` (`--ui-field-inset-child-radius`), label font-size/line-height/padding/ring-color (same values as before).

### checkbox

- **BREAKING** `--ui-checkbox-border(--hover/--checked)` → `--ui-checkbox-border-color(--hover/--checked)`, plus new width/style parts. Tokens moved from the element onto `:root` in `@layer variables` (they are now overridable from `:root` like every other hook); surface + border default to `--ui-field-*`.

### radio

- **BREAKING** `--ui-radio-border(--hover/--checked)` → `--ui-radio-border-color(--hover/--checked)`, plus new width/style parts; surface + border default to `--ui-field-*`.

### switch

- **BREAKING** `--ui-switch-track-width/-track-height` → `--ui-switch-track-inline-size/-track-block-size`; `--ui-switch-thumb` → `--ui-switch-thumb-background`.

### dialog

- **BREAKING** `--ui-dialog-width/-height` → `--ui-dialog-inline-size/-block-size`; removed the dead `--ui-dialog-display` token (nothing consumed it).

### alert-dialog

- **BREAKING** `--ui-alert-dialog-width` → `--ui-alert-dialog-inline-size`.

### progress

- **BREAKING** `--ui-progress-height` → `--ui-progress-block-size`.

### meter

- **BREAKING** `--ui-meter-height` → `--ui-meter-block-size`.

### slider

- **BREAKING** `--ui-slider-track-height` → `--ui-slider-track-block-size`.

### table

- **BREAKING** `--ui-table-head-height` → `--ui-table-head-block-size`.

### toaster

- **BREAKING** `--ui-toaster-width` → `--ui-toaster-inline-size`; `--ui-toaster-description-color` → `--ui-toaster-description-foreground`; `--ui-toaster-border` → `--ui-toaster-border-color` (it held a color).

### carousel

- **BREAKING** `--ui-carousel-slide-min-width` → `--ui-carousel-slide-min-inline-size`.

### kbd

- **BREAKING** `--ui-kbd-color` → `--ui-kbd-foreground`.

### mobile-menu

- **BREAKING** `--ui-mobile-menu-backdrop` → `--ui-mobile-menu-backdrop-color`.

### accordion

- **BREAKING** `--ui-accordion-icon-transform-open` → `--ui-accordion-icon-transform--open` (double-dash state convention).

### popover

- **BREAKING** `--ui-popover-border` → `--ui-popover-border-color` (it held a color).

### tooltip

- **BREAKING** `--ui-tooltip-border` → `--ui-tooltip-border-color` (it held a color).

### lightbox

- **BREAKING** Removed dead tokens nothing consumed: `--ui-lightbox-thumb-border(--active)` (the thumb border comes from `--ui-lightbox-img-border`; active/focus feedback is the inset ring + opacity), `--ui-lightbox-radius` (slides/thumbs use `--ui-lightbox-slide-radius` / `--ui-lightbox-thumb-radius`), and `--ui-lightbox-thumb-aspect-ratio`. Migration: delete overrides of these; retune the named replacements instead.

## 0.1.0 (2026-08-28)

First public release. One package, consumed three ways: the `dist/zazz.css` + `dist/zazz.js` bundles for a two-tag CDN drop-in, per-file CDN URLs into the readable `src/` tree, or copying the code into your project and owning it.

### base

- Cascade-layer architecture: `_layers`, `_variables`, `_reset`, `_typography`, `_view-transitions`, then primitives, then `_utilities` and `_layout`. A `layer(legacy)` slot lets a migrating stylesheet ride below the kit.
- Core runtime (`utils`, `signals`, `zazz-element`, `dialog-lifecycle`), opt-in page behaviors (`reveal`, `navigation`), and the shared engines behind the typeahead family (`typeahead`, `command-score`, `hotkeys`) and the Embla carousel adapter.
- `head.ts`: the canonical `<head>` contract (fonts, stylesheet, pinned and SRI-checked import map, polyfills, theme persistence), in a local mode for vendored copies and a CDN mode (`cdn: { version, primitives?, sri? }`).
- `manifest.ts`: the distribution manifest. `PRIMITIVES` (files, dependencies, and examples for every primitive), `CSS_CASCADE_ORDER`, `resolveClosure()`, and `MANIFEST_VERSION`.
- `dist/sri.json`: sha384 hashes of every published css/js file, regenerated each release.

### primitives

- 43 primitives: accordion, alert-dialog, autocomplete, avatar, badge, breadcrumbs, button, button-group, card, carousel, checkbox, combobox, command, dialog, fields, input, input-group, kbd, lightbox, menu, menubar, meter, mobile-menu, navigation-menu, otp, password-group, popover, progress, prose, radio, reveal, select, separator, slider, switch, table, tabs, textarea, toaster, toggle, toggle-group, toolbar, tooltip, utilities.
