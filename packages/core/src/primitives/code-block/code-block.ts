"use strict";

/**
 * @fileoverview `<ui-code-block>`: HTML web component for the code block's copy button.
 * @description Light-DOM custom element around a header and the author's own `<pre>`. A press
 * of the `copy` slot copies the text of the block's first `pre`, without the header and
 * without a trailing line break (a terminal would run the pasted line at once).
 *
 * After a copy the block carries the `copied` state for two seconds. The button shows its
 * `copied` slot instead of `idle`, and the script reads the `copied` slot's text into a live
 * region it adds to the block, so the words are yours to translate. A second press starts the
 * two seconds again. When the browser refuses the copy, nothing changes.
 *
 * The button is hidden until the script runs, and where there is no clipboard API (a page not
 * served over HTTPS). The copy button needs the tag form; `data-ui="code-block"` on another
 * element is the frame alone.
 *
 * A `pre` whose lines scroll gets `tabindex="0"`, so the arrow keys can reach the rest of
 * them in every browser. One that carries its own `tabindex` is left alone.
 *
 * Slots (`data-code-block-slot`): `header`, `filename`, `copy`, `idle`, `copied`.
 *
 * State (`data-code-block-state` on the element): `ready` when copying works, `copied` after
 * a copy.
 *
 * @example
 * <ui-code-block>
 *   <div data-code-block-slot="header">
 *     <span data-code-block-slot="filename">hello.js</span>
 *     <button type="button" data-ui="button" data-code-block-slot="copy">
 *       <span data-code-block-slot="idle">Copy</span>
 *       <span data-code-block-slot="copied">Copied</span>
 *     </button>
 *   </div>
 *   <pre><code>console.log("Hello");</code></pre>
 * </ui-code-block>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";

/** How long the `copied` state lasts, in ms. */
const COPIED_MS = 2000;

/**
 * @description The text a copy takes from a `pre`: its own, less one trailing line break.
 *
 * @param text - The `textContent` of the `pre`.
 * @returns The text for the clipboard.
 */
function copyText(text: string): string {
  return text.replace(/\r?\n$/, "");
}

class UiCodeBlock extends ZazzElement {
  #timer = 0;
  #status: HTMLElement | null = null;
  /** The last words announced: VoiceOver skips a message identical to the one before it. */
  #announced = "";
  /** The `pre` this script gave a tab stop. */
  #tabbable: HTMLElement | null = null;

  protected setup(signal: AbortSignal): void {
    const canCopy = typeof navigator.clipboard?.writeText === "function";
    if (canCopy) {
      // the live region has to be in the page before its text changes
      this.#status = document.createElement("span");
      this.#status.setAttribute("role", "status");
      this.#status.setAttribute("data-code-block-slot", "status");
      this.append(this.#status);
      this.#setState("ready");
      this.addEventListener("click", (event) => void this.#copy(event, signal), { signal });
    }

    const resize = new ResizeObserver(() => this.#syncTabStop());
    let observed: Element[] = [];
    const sync = () => {
      // read out by the live region, so out of the button's name
      for (const copied of this.querySelectorAll('[data-code-block-slot~="copied"]')) {
        if (copied.getAttribute("aria-hidden") !== "true")
          copied.setAttribute("aria-hidden", "true");
      }
      // the code can outgrow the pre without the pre changing size
      const pre = this.querySelector("pre");
      const next = pre ? [pre, ...pre.children] : [];
      if (next.length !== observed.length || next.some((node, i) => node !== observed[i])) {
        resize.disconnect();
        for (const node of next) resize.observe(node);
        observed = next;
      }
      this.#syncTabStop();
    };
    // a highlighter that runs later, or a framework, can replace the code or the button
    const mutations = new MutationObserver(sync);
    mutations.observe(this, { childList: true, subtree: true });
    signal.addEventListener(
      "abort",
      () => {
        resize.disconnect();
        mutations.disconnect();
      },
      { once: true },
    );
    sync();
  }

  protected teardown(): void {
    clearTimeout(this.#timer);
    this.#status?.remove();
    this.#status = null;
    this.#tabbable?.removeAttribute("tabindex");
    this.#tabbable = null;
    this.removeAttribute("data-code-block-state");
  }

  /** Writes the state only when it differs, so a repeat copy restyles nothing. */
  #setState(state: string): void {
    if (this.getAttribute("data-code-block-state") !== state)
      this.setAttribute("data-code-block-state", state);
  }

  async #copy(event: Event, signal: AbortSignal): Promise<void> {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('[data-code-block-slot~="copy"]');
    if (button?.closest("ui-code-block") !== this) return;
    const pre = this.querySelector("pre");
    if (!pre) return;
    try {
      await navigator.clipboard.writeText(copyText(pre.textContent));
    } catch {
      return;
    }
    // removed from the page while the browser was writing
    if (signal.aborted) return;

    clearTimeout(this.#timer);
    const words = button.querySelector('[data-code-block-slot~="copied"]')?.textContent.trim();
    // a second press while "copied" shows has been announced already
    if (this.#status && words && !this.#status.textContent) {
      this.#announced = this.#announced === words ? `${words}\u00A0` : words;
      this.#status.textContent = this.#announced;
    }
    this.#setState("ready copied");
    this.#timer = window.setTimeout(() => {
      this.#setState("ready");
      if (this.#status) this.#status.textContent = "";
    }, COPIED_MS);
  }

  /** Gives a scrolling `pre` a tab stop, and takes it back when the code fits. */
  #syncTabStop(): void {
    const pre = this.querySelector("pre");
    if (this.#tabbable && this.#tabbable !== pre) this.#tabbable = null;
    if (!pre || (pre.hasAttribute("tabindex") && this.#tabbable !== pre)) return;
    const scrolls = pre.scrollWidth > pre.clientWidth || pre.scrollHeight > pre.clientHeight;
    if (scrolls === (this.#tabbable === pre)) return;
    // never take the tab stop from under the reader
    if (!scrolls && document.activeElement === pre) return;
    if (scrolls) pre.setAttribute("tabindex", "0");
    else pre.removeAttribute("tabindex");
    this.#tabbable = scrolls ? pre : null;
  }
}

defineZazzElement("ui-code-block", UiCodeBlock);

export { UiCodeBlock, copyText };
