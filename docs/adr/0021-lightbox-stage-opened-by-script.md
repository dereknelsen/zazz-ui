# The lightbox's script opens the stage and may create its targets

Status: accepted (2026-12-29).

## Context

- `<ui-lightbox>` had one layout: a carousel over a strip of thumbnails, with every image written a second time in a dialog. It could not wrap a gallery grid or the figures in an article.
- The strip's look lived in the lightbox, though a carousel on its own needs it too.
- Slides opened the dialog with `command="show-modal"`, so opening needed no script. The slideshow inside it always did.

## Decision

- **The lightbox is a wrapper with no layout.** Each `data-lightbox-slot="trigger"` inside it, at any depth, opens a target in the `stage`: one `<dialog>`, also inside.
- **The script opens the stage.** One delegated click listener finds every trigger at press time, so markup added later works. `command` and `commandfor` are optional, for a button that must also open the stage before the script loads.
- **A trigger names its target, or the script creates it.** In order: `data-lightbox-target-id`, `data-lightbox-target-src`, the trigger's own image, an inert copy of the trigger. Nothing is created before the first press, and created targets are removed on disconnect.
- **An inert copy is built from DOM nodes, never from a string of HTML.** It drops everything that acts or names: links, buttons, handlers, ids, scripts, frames. It does not use the `inert` attribute, which would hide it from screen readers.
- **Thumbnails belong to the carousel,** as `data-carousel-dots-variant="thumbnails"` on its `dots` slot: one dot per slide, written out or cloned from a template, optionally in a strip that scrolls on its own. The `thumbs` slot is gone, with no alias.
- **On close, only a carousel that holds the triggers moves.** In a grid or an article the page stays where it is, and focus returns to the trigger that was pressed.

## An exception to the web component rule

`CONTEXT.md` says a web component never renders its own content. The lightbox may, because a target is a larger view of something already on the page: without the script the page is complete, and a link trigger still opens its file. The stage, its controls, and its name are always written by the author.

## Considered options

- **Keep `command` as the only way in:** every trigger needs the dialog's id, and a link can't use it.
- **Require every target in the markup:** clearest to read, but it is the duplication this change removes.
- **Create the stage as well:** its label, controls, and icons are content, and would need a second way to be themed and translated.
- **Keep `thumbs` as an alias:** two spellings to test, and the audit could not tell old markup from new.

## Consequences

- **Breaking** for the lightbox and for carousels with a `thumbs` slot. `zazz-ui codemod lightbox` converts what it can pair and lists the rest, and the `lightbox` audit rule names what replaces each old slot.
- A trigger with no `href` does nothing before the script loads, unless it has `command`.
- The page's images are no longer cropped to 3:2. Layout is the page's own: use `--aspect` and `--object-fit`.
- `Carousel.destroyRoot(root)` is public, so a component that adds slides can start the carousel again.
