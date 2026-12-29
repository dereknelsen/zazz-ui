"use strict";

/**
 * @fileoverview `<ui-codearea>`: HTML web component for the codearea's copy button.
 * @description Light-DOM custom element around the author's own `<pre>`, or around a
 * `<textarea>` in the `textarea` variant. A press of the `copy` slot copies the text of the
 * block's first `pre` (else its textarea's value), without the header and without a trailing
 * line break (a terminal would run the pasted line at once).
 *
 * After a copy the block carries the `copied` state for two seconds. The button shows its
 * `copied` slot instead of `idle`, and the script reads the `copied` slot's words into a live
 * region it adds to the block, so the words are yours to translate: its text, or the
 * `aria-label` of an icon in it. A second press starts the two seconds again. When the browser
 * refuses the copy, nothing changes.
 *
 * The button is hidden until the script runs, and where there is no clipboard API (a page not
 * served over HTTPS). The copy button needs the tag form; `data-ui="codearea"` on another
 * element has the styles alone.
 *
 * A `pre` whose lines scroll gets `tabindex="0"`, so the arrow keys can reach the rest of
 * them in every browser. One that carries its own `tabindex` is left alone. A highlighter may
 * replace the `pre` or its contents at any time.
 *
 * Slots (`data-codearea-slot`): `header`, `filename`, `copy`, `idle`, `copied`.
 *
 * State (`data-codearea-state` on the element): `ready` when copying works, `copied` after
 * a copy.
 *
 * @example
 * <ui-codearea>
 *   <pre><code>console.log("Hello");</code></pre>
 *   <button type="button" data-ui="button" data-codearea-slot="copy">
 *     <span data-codearea-slot="idle">Copy</span>
 *     <span data-codearea-slot="copied">Copied</span>
 *   </button>
 * </ui-codearea>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";

/** How long the `copied` state lasts, in ms. */
const COPIED_MS = 2000;

/**
 * @description The text a copy takes: the code, less one trailing line break.
 *
 * @param text - The `textContent` of the `pre`, or the textarea's `value`.
 * @returns The text for the clipboard.
 */
function copyText(text: string): string {
  return text.replace(/\r?\n$/, "");
}

class UiCodearea extends ZazzElement {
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
      this.#status.setAttribute("data-codearea-slot", "status");
      this.append(this.#status);
      this.#setState("ready");
      this.addEventListener("click", (event) => void this.#copy(event, signal), { signal });
    }

    const resize = new ResizeObserver(() => this.#syncTabStop());
    let observed: Element[] = [];
    const sync = () => {
      // read out by the live region, so out of the button's name
      for (const copied of this.querySelectorAll('[data-codearea-slot~="copied"]')) {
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
    this.removeAttribute("data-codearea-state");
  }

  /** Writes the state only when it differs, so a repeat copy restyles nothing. */
  #setState(state: string): void {
    if (this.getAttribute("data-codearea-state") !== state)
      this.setAttribute("data-codearea-state", state);
  }

  async #copy(event: Event, signal: AbortSignal): Promise<void> {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('[data-codearea-slot~="copy"]');
    if (button?.closest("ui-codearea") !== this) return;
    const code = this.querySelector("pre")?.textContent ?? this.querySelector("textarea")?.value;
    if (code === undefined) return;
    try {
      await navigator.clipboard.writeText(copyText(code));
    } catch {
      return;
    }
    // removed from the page while the browser was writing
    if (signal.aborted) return;

    clearTimeout(this.#timer);
    const copied = button.querySelector('[data-codearea-slot~="copied"]');
    const words =
      copied?.textContent.trim() ||
      copied?.querySelector("[aria-label]")?.getAttribute("aria-label");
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

defineZazzElement("ui-codearea", UiCodearea);

export { UiCodearea, copyText };
