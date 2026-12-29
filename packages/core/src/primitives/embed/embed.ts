"use strict";

/**
 * @fileoverview `<ui-embed>`: HTML web component that loads an iframe on request.
 * @description Light-DOM custom element around an iframe and its cover. The iframe carries
 * its address in `data-embed-src` and has no `src`, so the browser asks the other site for
 * nothing. Pressing the cover copies the address to `src`, hides the cover, and moves focus
 * to the iframe, where the reader's next key belongs.
 *
 * The cover is a link to the same content. Without JavaScript it opens that page, and with it
 * a press with a modifier key or the middle button still does, as on any link.
 *
 * Only `http:` and `https:` addresses load. With any other scheme the cover stays a link.
 *
 * An iframe with a `src` and no cover needs none of this; the element is then only the frame.
 *
 * Configuration:
 * - `data-embed-src` (on the iframe): The address to load. A provider's own options go in it,
 *   such as `?autoplay=1`: it loads after a press, so a video may start with sound.
 *
 * Slots (`data-embed-slot`): `cover`, a direct child of the element.
 *
 * State (`data-embed-state` on the element): `loaded` once the cover was pressed.
 *
 * @example
 * <ui-embed>
 *   <a data-embed-slot="cover" href="https://example.com/watch/1">Play the tour</a>
 *   <iframe data-embed-src="https://example.com/embed/1" title="A tour of the house"></iframe>
 * </ui-embed>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";

/**
 * @description The address an iframe may load: absolute, over http or https.
 *
 * @param value - The `data-embed-src` as written, relative or absolute.
 * @param base - The page's base URL.
 * @returns The absolute URL, or null when it can't be read or has another scheme
 * (`javascript:`, `data:`, `file:`).
 */
function embedUrl(value: string | null, base: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

class UiEmbed extends ZazzElement {
  protected setup(signal: AbortSignal): void {
    this.addEventListener("click", (event) => this.#load(event), { signal });
  }

  #load(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0) return;
    // a new tab, a new window, a download: the link's own business
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const cover = event.target.closest('[data-embed-slot~="cover"]');
    if (cover?.parentElement !== this) return;
    const frame = this.querySelector<HTMLIFrameElement>(":scope > iframe[data-embed-src]");
    const url = embedUrl(frame?.getAttribute("data-embed-src") ?? null, document.baseURI);
    if (!frame || !url) return;

    event.preventDefault();
    frame.src = url;
    this.setAttribute("data-embed-state", "loaded");
    // the cover had focus and is gone now
    frame.focus({ preventScroll: true });
  }
}

defineZazzElement("ui-embed", UiEmbed);

export { UiEmbed, embedUrl };
