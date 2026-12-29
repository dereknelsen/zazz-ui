# Dialogs and popovers have a look-only preview form

Status: accepted (2026-12-29).

## Context

- A page editor draws a page's dialogs, menus, and tooltips on a canvas, where a real one cannot open: a modal goes to the top layer, makes the editor inert, and takes its focus. So the editor draws each one as a `<div>`.
- The kit's rules for these surfaces were keyed on the platform: `dialog`, `[open]`, `::backdrop`, `[popover]`, and `:popover-open`. A `<div>` matched none of them, and the editor kept a copy of the styles.
- The kit relies on the native elements for behavior (ADR-0011). A `<div>` that looks like an open dialog has none of it.

## Decision

- **A state attribute turns the identity into a preview.** On a plain element, `data-ui="dialog"` already drew the surface and the parts. With `data-dialog-state` it takes the motion, border, and shadow too. `popover` becomes an identity, for this only: a real popover is still any `[popover]` element and needs no `data-ui`.
- **An open state stands in for the platform's:** `data-dialog-state="open"` and `data-popover-state="open"`, written by whoever draws the preview. Any other value (`closed`, say) hides it, as a closed dialog is hidden.
- **Native elements ignore that state.** Every preview selector excludes `dialog` and `[popover]`, so the state can never show a closed native element, and native specificity is unchanged.
- **`data-ui="dialog-backdrop"` draws the backdrop,** from the same `--ui-dialog-backdrop-*` hooks and with the same open state. It is absolute and fills its containing block. It goes before the dialog in the markup, so the dialog paints over it.
- **The kit does not position a preview.** A dialog keeps `margin: auto`, so a flex canvas centers it (`--display: grid` packs its rows at the top), and a sheet its side. A popover keeps its side's gap as a margin. Neither gets `position: fixed` or a `position-area`.
- **Panels take the popover identity.** The panel of a menu, command, tooltip, combobox, autocomplete, multiselect, or navigation menu swaps its `popover` attribute for `data-ui="popover" data-popover-state="open"`. A combobox or autocomplete panel with neither is still the inline variant.

```html
<div style="--position: relative; --display: flex; --overflow: clip">
  <div data-ui="dialog-backdrop" data-dialog-state="open"></div>
  <div data-ui="dialog" data-dialog-state="open">…</div>
</div>

<div data-ui="menu">
  <button data-ui="button" type="button">Actions</button>
  <div data-ui="popover" data-popover-state="open" data-menu-slot="popover">…</div>
</div>
```

## This is not an accessible dialog

The preview form has no focus trap, no Escape, no top layer, no light dismiss, no inert page behind it, and no dialog role. The kit ships no script to add them. Publish `<dialog>` and `[popover]`. The CSS headers of both primitives carry the same warning.

## Considered options

- **Support a `<div>` as a working dialog:** it would mean rebuilding in script what the platform does better, against the kit's direction.
- **Key the preview on the state alone:** a stray state on a closed `<dialog>` would show it.
- **Position the preview like the real thing:** `position: fixed` covers the editor rather than the canvas, and `position-area` needs an anchor the canvas may not have.

## Consequences

- Existing markup does not change. A plain element with `data-ui="dialog"` and no `data-dialog-state` renders as it did before: visible, with the surface and none of the motion. So an editor hides a dialog preview with `data-dialog-state="closed"`, not by removing the attribute.
- `data-ui="popover"` and `data-ui="dialog-backdrop"` are new, so nothing depends on them, and both are hidden until their state says open, with or without the attribute.
- The `--open` utility tier does not read the preview state, so `--opacity--open` has no effect on a preview.
- On a touch screen below the `sm` band a preview dialog fills its canvas, as a real one fills the screen. An editor on a desktop can show that with `data-dialog-size="bleed"`.
- A preview sized in percentages (a side sheet, the `bleed` size) needs a canvas with a height of its own.
- A standalone drawer (`data-ui="drawer"` without `dialog`) has no preview form.
