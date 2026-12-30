# Upgrading a lightbox to 0.18

For an agent moving a project from `@zazz-ui/core` 0.17 or older. The lightbox became a wrapper:
triggers in any layout open targets in one `stage` dialog. The carousel's `thumbs` slot became a
variant of its dots. Old slots have no alias and do nothing in 0.18.

## 1. Find old markup

```sh
grep -rnE 'data-lightbox-slot=.?["'"'"'](dialog|gallery|slide|thumb)|data-carousel-slot=.?["'"'"']thumbs|data-carousel-thumbs-|--ui-lightbox-(thumb|slide|aspect|object-fit)' . \
  --exclude-dir=node_modules --exclude-dir=dist
```

`data-lightbox-slot="thumbnails"` also matches and is new. No other match means nothing to do.

## 2. Run the codemod

```sh
npx zazz-ui codemod lightbox --dry-run   # list the changes, write nothing
npx zazz-ui codemod lightbox             # updates a vendored kit first, then rewrites
```

- Exit 0: done. Do step 4.
- Exit 2: some places were left as written. Each is printed as `file:line  reason`. A lightbox is
  never half converted, so convert the listed ones whole (step 3).

## 3. Convert the rest by hand

Choose each trigger's target source, first that fits:

| The dialog's slide holds                         | Write on the trigger                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| the same image as the page, or one with `srcset` | nothing: the trigger's own image is used                                                        |
| a larger file or a video, and nothing else       | `data-lightbox-target-src="<url>"` (`data-lightbox-target-type="video"` if it has no extension) |
| a caption, or any other content                  | `data-lightbox-target-id="<id>"`, and keep the slide in the stage as a `target` with that `id`  |

Then, in order:

1. Page slide: `data-lightbox-slot="slide"` → `trigger`. It must be a `<button type="button">` or an
   `<a href>`. Remove `command` and `commandfor`. Inside a carousel, keep `data-carousel-slot="slide"`.
2. Page wrappers: remove the slots `gallery`, `stage` (on the page's carousel), `content`, `thumbs`,
   `thumb`, `thumb-content`, `thumbs-prev`, and `thumbs-next`. Keep the elements, unless one existed only
   to hold the slot.
3. Dialog: `data-lightbox-slot="dialog"` → `stage`, and add an `aria-label` that says what it shows.
4. Dialog slides: delete the ones a trigger can supply. On the rest, `slide` → `target` and add the `id`.
5. Thumbnails, in the page and in the stage: `data-carousel-slot="thumbs"` →
   `data-carousel-slot="dots" data-carousel-dots-variant="thumbnails"`, and each
   `data-carousel-slot="slide"` in it → `dot`. In the stage add `data-lightbox-slot="thumbnails"`. One
   empty `<button type="button" data-carousel-slot="dot" aria-label="Show item"></button>` is enough: it is
   cloned per slide and filled with the slide's image.
6. Options `data-carousel-thumbs-*` → `data-carousel-dots-*`.
7. Hooks: `--ui-lightbox-thumb-*` → `--ui-carousel-thumbnail-*` (`-opacity--active` →
   `-opacity--current`), `--ui-lightbox-slide-*` → `--ui-lightbox-target-*`.
8. `--ui-lightbox-aspect` and `--ui-lightbox-object-fit` are gone. The page's images were cropped to
   3:2 by default: add `--aspect: 3 / 2; --object-fit: cover` to each trigger's image to keep the look, and
   `--mt: 3` to the page's thumbnails.

One image that zooms on its own needs no carousel: `stage` > `data-dialog-slot="content"`, left empty.

## Never

- Keep an old slot beside the new one. The audit reports it, and it does nothing.
- Write a fixed `id` inside a loop. Use the item's id or index in both the `id` and
  `data-lightbox-target-id`, or use `data-lightbox-target-src` and need neither.
- Put `inert` or `aria-hidden` on a target. The script already keeps the closed stage out of reach.
- Add a click handler that opens the stage. The script does it, for triggers added later too.
- Make an `<img>` or a `<div>` the trigger. Wrap it in a button.
- Edit the vendored `lightbox.css` or `carousel.css` to bring the old slots back.

## 4. Verify

1. Repeat the search from step 1.
2. Lint with `@zazz-ui/eslint-plugin` if the project has it, or load a page with `<ui-debug>`. The
   `lightbox` rule must report nothing.
3. In a browser: open the first and the last trigger and check each shows its own target. Move with the
   arrow keys. Press Escape and check focus is on a trigger.
4. Compare the page with a screenshot from before. A changed crop or a missing gap is step 3.8.
