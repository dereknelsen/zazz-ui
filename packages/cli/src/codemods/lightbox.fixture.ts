"use strict";

/**
 * @fileoverview The lightbox example as the kit shipped it before the stage
 * (0.17), for the codemod's tests and for the browser test in
 * `packages/core/src/primitives/lightbox` that mounts the converted result.
 */

const each = (count: number, item: (n: number) => string) =>
  Array.from({ length: count }, (_, i) => item(i + 1)).join("");

const thumbs = (count: number) => `
        <div data-carousel-slot="viewport">
          <div data-carousel-slot="container">${each(
            count,
            (n) => `
            <button
              type="button"
              data-lightbox-slot="thumb"
              data-carousel-slot="slide"
              aria-label="Show image ${n}"
            >
              <figure data-lightbox-slot="thumb-content">
                <img loading="lazy" width="228" height="171" src="thumb-${n}.jpg" alt="Photo ${n}" />
              </figure>
            </button>`,
          )}
          </div>
        </div>`;

const step = (to: string, slot: string) => `
        <button
          data-ui="button"
          data-lightbox-slot="${slot}"
          data-carousel-slot="${to}"
          data-button-size="icon"
          type="button"
          aria-label="${to} image"
          style="
            --text: var(--color-muted-foreground);
            --text--hover: var(--color-foreground);
          "
        >
          <svg viewBox="0 0 256 256" aria-hidden="true"><path d="M160 48 80 128l80 80" /></svg>
        </button>`;

/** The old gallery and dialog, with this many slides in each. */
export const oldLightbox = (
  count: number,
  inDialog = count,
  id = ' id="photos"',
) => `<ui-lightbox style="--mx: auto; --max-w: var(--article-sm)">
  <div data-lightbox-slot="gallery">
    <ui-carousel data-lightbox-slot="stage" data-carousel-loop="true">
      <div data-carousel-slot="viewport">
        <div data-carousel-slot="container">${each(
          count,
          (n) => `
          <button
            data-lightbox-slot="slide"
            data-carousel-slot="slide"
            type="button"
            command="show-modal"
            commandfor="photos"
          >
            <figure data-lightbox-slot="content">
              <img src="photo-${n}.jpg" alt="Photo ${n}" />
            </figure>
          </button>`,
        )}
        </div>
      </div>
      <div data-lightbox-slot="thumbs" data-carousel-slot="thumbs">${step("prev", "thumbs-prev")}${thumbs(count)}${step("next", "thumbs-next")}
      </div>
    </ui-carousel>
  </div>

  <dialog${id} data-ui="dialog" data-theme="dark" data-lightbox-slot="dialog" data-dialog-size="bleed" closedby="any">
    <div data-dialog-slot="content">
      <ui-carousel data-carousel-loop="true">
        <div data-carousel-slot="viewport">
          <div data-carousel-slot="container">${each(
            inDialog,
            (n) => `
            <div data-lightbox-slot="slide" data-carousel-slot="slide">
              <figure data-lightbox-slot="content"><img src="large-${n}.jpg" alt="Photo ${n}" /></figure>
            </div>`,
          )}
          </div>
        </div>${step("prev", "prev")}${step("next", "next")}
        <div data-lightbox-slot="thumbs" data-carousel-slot="thumbs">${thumbs(count)}
        </div>
      </ui-carousel>
    </div>
    <button data-ui="button" data-lightbox-slot="close" type="button" command="close" commandfor="photos" aria-label="Close"></button>
  </dialog>
</ui-lightbox>
`;
