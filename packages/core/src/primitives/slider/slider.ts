"use strict";

/**
 * @fileoverview `<ui-slider>`: two range inputs on one track.
 * @description Light-DOM custom element around two native
 * `<input type="range">`, `data-slider-slot="start"` and `"end"`. Each is a real
 * form control with its own `name`, label, and keyboard, so both values submit
 * and a screen reader meets two sliders. Give both the same `min`, `max`, and
 * `step`: they share one track.
 *
 * What the script adds:
 * - **The handles never cross.** The one being moved stops at the other, for
 *   the pointer, the keyboard, and a script that sets `value` and dispatches
 *   `input`. The clamp runs before any `input` listener on the inputs, so a
 *   page only reads clamped values. A script that moves both sets both values
 *   first, then dispatches.
 * - **The fill** between the handles, redrawn on `input`, a form reset, and a
 *   change to an input's attributes.
 * - **Pointer input for the whole track.** Two stacked inputs hide each other's
 *   handles, so the element takes the pointer itself: a press moves the nearest
 *   handle, and two handles at the same value part in the direction of the
 *   drag, at either end too. It dispatches `input` while the value changes and
 *   `change` once at the end, as a native slider does.
 *
 * Each input keeps its authored `min` and `max`, so assistive technology reports
 * the range the page meant and not the other handle's position.
 *
 * Without JavaScript both handles still drag and submit; there is no fill, a
 * press on the bare track does nothing, and nothing stops them crossing.
 *
 * Stamped state: the root carries `data-slider-state="ready"`, and the input
 * being dragged `data-slider-state="active"`. The root also gets
 * `data-draggable="false"`, so a drawer or a carousel around it stays still.
 * The track runs left to right, or right to left in RTL; a vertical writing
 * mode isn't handled.
 *
 * @example
 * <ui-slider role="group" aria-label="Price">
 *   <input type="range" data-slider-slot="start" name="min" value="20" aria-label="Lowest" />
 *   <input type="range" data-slider-slot="end" name="max" value="80" aria-label="Highest" />
 * </ui-slider>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";

/** One end of the range. */
type SliderHandle = "start" | "end";

/** The two inputs. */
type SliderInputs = Record<SliderHandle, HTMLInputElement>;

/** A press in progress. Positions run from 0 at the start of the track to 1 at its end. */
interface SliderDrag {
  /** The pointer that pressed. */
  pointerId: number;
  /** The handle being moved, or null while two handles at one value have yet to part. */
  handle: SliderHandle | null;
  /** Where the press landed. */
  origin: number;
  /** From the pointer to the center of the grabbed handle, so grabbing never moves it. */
  offset: number;
  /** A touch on the bare track that has not moved yet: it may turn out to be a scroll. */
  waiting: boolean;
  /** Both values at the press, to tell whether `change` is due. */
  before: Record<SliderHandle, string>;
  /** Ends the press's listeners. */
  controller: AbortController;
}

/**
 * @description Picks the handle a press belongs to: the nearest one. Two
 * handles at the same value split by side, and a press on the pair itself picks
 * neither, because only the direction of the drag can tell.
 *
 * @param at - The press, from 0 to 1 along the track.
 * @param start - The start handle's position.
 * @param end - The end handle's position.
 * @param grab - Half a handle's width, on the same scale.
 * @returns The handle, or null for a press on two handles at one value.
 */
function pickHandle(at: number, start: number, end: number, grab: number): SliderHandle | null {
  if (start === end) {
    if (Math.abs(at - start) <= grab) return null;
    return at < start ? "start" : "end";
  }
  return Math.abs(at - start) <= Math.abs(at - end) ? "start" : "end";
}

/**
 * @description An input's bounds, with the browser's defaults for missing ones.
 *
 * @param input - A range input.
 * @returns The lowest value and the distance to the highest.
 * @private
 */
function bounds(input: HTMLInputElement): { min: number; span: number } {
  const min = Number.parseFloat(input.min) || 0;
  const max = Number.parseFloat(input.max);
  return { min, span: Math.max(0, (Number.isNaN(max) ? 100 : max) - min) };
}

/**
 * @description Where an input's handle sits.
 *
 * @param input - A range input.
 * @returns Its position, from 0 to 1 along the track.
 * @private
 */
function position(input: HTMLInputElement): number {
  const { min, span } = bounds(input);
  return span === 0 ? 0 : (input.valueAsNumber - min) / span;
}

class UiSlider extends ZazzElement {
  #drag: SliderDrag | null = null;
  #stampedDraggable = false;

  protected setup(signal: AbortSignal): void {
    this.setAttribute("data-slider-state", "ready");
    this.#stampedDraggable = !this.hasAttribute("data-draggable");
    if (this.#stampedDraggable) this.setAttribute("data-draggable", "false");

    // Capture: the page's own listeners on the inputs must read clamped values
    this.addEventListener(
      "input",
      (event) => {
        const inputs = this.#inputs();
        if (!inputs) return;
        if (event.target === inputs.start) this.#clamp(inputs, "start");
        else if (event.target === inputs.end) this.#clamp(inputs, "end");
        this.#sync();
      },
      { capture: true, signal },
    );

    // On the document, so an input moved to another form is still covered. The
    // reset applies after the event, and after its microtasks.
    document.addEventListener(
      "reset",
      (event) => {
        const inputs = this.#inputs();
        if (!inputs || (event.target !== inputs.start.form && event.target !== inputs.end.form)) {
          return;
        }
        setTimeout(() => {
          if (!signal.aborted) this.#sync();
        });
      },
      { signal },
    );

    // Inputs that arrive late or are replaced, and bounds a script changes
    const observer = new MutationObserver(() => this.#sync());
    observer.observe(this, {
      childList: true,
      subtree: true,
      attributeFilter: ["min", "max", "step", "value"],
    });
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });

    this.addEventListener("pointerdown", (event) => this.#onPress(event), { signal });
    // The element itself takes no focus, so a mouse press would blur the handle
    this.addEventListener("mousedown", (event) => event.preventDefault(), { signal });

    this.#sync();
  }

  protected teardown(): void {
    this.#release();
    this.removeAttribute("data-slider-state");
    if (this.#stampedDraggable) this.removeAttribute("data-draggable");
    this.style.removeProperty("--_slider-start");
    this.style.removeProperty("--_slider-end");
  }

  /**
   * @description The two inputs, looked up each time because markup can change.
   *
   * @returns Both inputs, or null while either is missing.
   * @private
   */
  #inputs(): SliderInputs | null {
    const start = this.querySelector('input[data-slider-slot~="start"]');
    const end = this.querySelector('input[data-slider-slot~="end"]');
    return start instanceof HTMLInputElement && end instanceof HTMLInputElement
      ? { start, end }
      : null;
  }

  /**
   * @description Stops the moved handle at the other one. Where the two inputs
   * have different steps, the other's value may not be one this input can hold,
   * and the browser may round past it: one step back clears that.
   *
   * @param inputs - Both inputs.
   * @param moved - The handle that moved.
   * @private
   */
  #clamp({ start, end }: SliderInputs, moved: SliderHandle): void {
    const crossed = () => start.valueAsNumber > end.valueAsNumber;
    if (!crossed()) return;
    if (moved === "start") {
      start.value = end.value;
      if (crossed()) start.stepDown();
    } else {
      end.value = start.value;
      if (crossed()) end.stepUp();
    }
  }

  /**
   * @description Draws the fill from the inputs' values, after stopping the
   * start handle at the end one: markup or a reset can leave them crossed.
   * @private
   */
  #sync(): void {
    const inputs = this.#inputs();
    if (!inputs) return;
    this.#clamp(inputs, "start");
    this.style.setProperty("--_slider-start", String(position(inputs.start)));
    this.style.setProperty("--_slider-end", String(position(inputs.end)));
  }

  /**
   * @description Reads the track: where a point falls on it, and how wide a
   * handle is on the same scale. A handle's center stops half a handle short of
   * each end: the track's own inline padding, inside its border.
   *
   * @param input - Either input: both cover the track.
   * @param x - A viewport x.
   * @returns The point, 0 to 1 but not limited to it, and half a handle's width.
   * @private
   */
  #measure(input: HTMLInputElement, x: number): { at: number; grab: number } {
    const box = input.getBoundingClientRect();
    const track = getComputedStyle(this, "::before");
    const grab = Number.parseFloat(track.paddingInlineStart) || 0;
    const inset = grab + (Number.parseFloat(track.borderInlineStartWidth) || 0);
    const travel = Math.max(1, box.width - 2 * inset);
    const rtl = getComputedStyle(this).direction === "rtl";
    const distance = rtl ? box.right - inset - x : x - box.left - inset;
    return { at: distance / travel, grab: grab / travel };
  }

  /**
   * @description Starts a press: finds its handle, focuses it, and moves it
   * there if the press was on the bare track.
   *
   * @param event - The pointerdown event.
   * @private
   */
  #onPress(event: PointerEvent): void {
    const inputs = this.#inputs();
    if (!inputs || this.#drag || !event.isPrimary || event.button !== 0) return;
    const { at, grab } = this.#measure(inputs.start, event.clientX);
    const start = position(inputs.start);
    const end = position(inputs.end);

    const enabled = (name: SliderHandle) => !inputs[name].matches(":disabled");
    let handle = pickHandle(at, start, end, grab);
    // One of a pair at the same value is disabled: the press is the other's
    if (handle === null && !enabled("start")) handle = "end";
    else if (handle === null && !enabled("end")) handle = "start";
    if (handle !== null && !enabled(handle)) return;

    const grabbed = handle === "end" ? end : start;
    const onHandle = Math.abs(at - grabbed) <= grab;
    const controller = new AbortController();
    this.#drag = {
      pointerId: event.pointerId,
      handle,
      origin: at,
      offset: onHandle ? grabbed - at : 0,
      waiting: event.pointerType === "touch" && !onHandle,
      before: { start: inputs.start.value, end: inputs.end.value },
      controller,
    };

    // The pair shows its ring at once, on the handle with more room to move
    this.#activate(inputs, handle ?? (start > 0.5 ? "start" : "end"));
    if (handle && !onHandle && !this.#drag.waiting) this.#moveTo(inputs, handle, at);

    const { signal } = controller;
    const mine = (moved: PointerEvent) => moved.pointerId === event.pointerId;
    document.addEventListener("pointermove", (moved) => mine(moved) && this.#onMove(moved), {
      signal,
    });
    document.addEventListener("pointerup", (up) => mine(up) && this.#onLift(up), { signal });
    document.addEventListener("pointercancel", (off) => mine(off) && this.#release(), { signal });
    try {
      // Moves keep arriving over an iframe or outside the window
      this.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone, or a script made the event
    }
  }

  /**
   * @description Follows the pointer. A pair at one value parts here, toward
   * whichever side the pointer goes and has room.
   *
   * @param event - The pointermove event.
   * @private
   */
  #onMove(event: PointerEvent): void {
    const inputs = this.#inputs();
    const drag = this.#drag;
    if (!inputs || !drag) return;
    const { at } = this.#measure(inputs.start, event.clientX);
    if (drag.handle === null) {
      if (at < drag.origin && position(inputs.start) > 0) drag.handle = "start";
      else if (at > drag.origin && position(inputs.end) < 1) drag.handle = "end";
      else return;
      this.#activate(inputs, drag.handle);
    }
    drag.waiting = false;
    this.#moveTo(inputs, drag.handle, at + drag.offset);
  }

  /**
   * @description Ends the press. A touch that never moved was a tap, so its
   * handle jumps now.
   *
   * @param event - The pointerup event.
   * @private
   */
  #onLift(event: PointerEvent): void {
    const inputs = this.#inputs();
    if (inputs && this.#drag?.waiting && this.#drag.handle) {
      this.#moveTo(inputs, this.#drag.handle, this.#measure(inputs.start, event.clientX).at);
    }
    this.#release();
  }

  /**
   * @description Focuses a handle and marks it as the one being dragged.
   *
   * @param inputs - Both inputs.
   * @param handle - The handle.
   * @private
   */
  #activate(inputs: SliderInputs, handle: SliderHandle): void {
    for (const input of [inputs.start, inputs.end]) input.removeAttribute("data-slider-state");
    inputs[handle].setAttribute("data-slider-state", "active");
    inputs[handle].focus({ preventScroll: true });
  }

  /**
   * @description Gives a handle the value at a position. The browser rounds it
   * to the input's step; the element's own `input` listener clamps the rest.
   *
   * @param inputs - Both inputs.
   * @param handle - The handle.
   * @param at - The position, limited here to the track.
   * @private
   */
  #moveTo(inputs: SliderInputs, handle: SliderHandle, at: number): void {
    const input = inputs[handle];
    const { min, span } = bounds(input);
    const before = input.value;
    input.value = String(min + Math.min(1, Math.max(0, at)) * span);
    this.#clamp(inputs, handle);
    if (input.value !== before) input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /**
   * @description Lets go of the press and dispatches `change` on a handle whose
   * value it changed.
   * @private
   */
  #release(): void {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    drag.controller.abort();
    const inputs = this.#inputs();
    if (!inputs) return;
    for (const handle of ["start", "end"] as const) {
      const input = inputs[handle];
      input.removeAttribute("data-slider-state");
      if (this.isConnected && input.value !== drag.before[handle]) {
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
  }
}

defineZazzElement("ui-slider", UiSlider);

export { UiSlider, pickHandle };
export type { SliderHandle };
