"use strict";

/**
 * @fileoverview A form split into steps, with a check before each one.
 * @description `<ui-stepper>` moves `aria-current="step"` along a list of steps, and the stylesheet
 * shows the current step's panel and the right buttons from that alone. A step's trigger names its
 * panel with `href="#panel-id"`. The script adds:
 *
 * - **Next and Back**, from the `next` and `previous` slots, or from the `--stepper-next` and
 *   `--stepper-previous` commands with `commandfor` naming the stepper. Next first checks the
 *   panel's fields the way a submit would, on that panel only, and marks the step complete.
 * - **Step links.** A person can always go back. With `data-stepper-linear="false"` they can open
 *   any step; otherwise only the next one, and those after it that are complete. A step out of
 *   reach gets `aria-disabled="true"` and stays focusable. A trigger without an `href` is
 *   disabled, and Next and Back skip it. A trigger that links to a page is left to the browser.
 * - **One form around it all.** Enter in a field goes to the next step until the last one. A submit
 *   with an invalid field in a hidden panel opens that panel, so the browser can show the error.
 * - **Focus.** After a person moves, focus goes to the new panel. After a method call it moves only
 *   if it was in something that is now hidden.
 *
 * It fires `zazz:stepper-change` (`detail: { from, to }`, panel ids) on itself before a move that a
 * person starts, once the fields pass. Cancel it to stay, for a check that needs the server, then
 * call `next()`: the methods don't check, don't ask, and fire no event.
 *
 * @example
 * <form action="/orders" method="post">
 *   <ui-stepper role="group" aria-label="Checkout">
 *     <ol data-stepper-slot="list" role="list">
 *       <li>
 *         <a data-stepper-slot="trigger" href="#address" aria-current="step">
 *           <span data-stepper-slot="marker" aria-hidden="true"></span>
 *           <span data-stepper-slot="title">Address</span>
 *           <span data-stepper-slot="complete-label">, completed</span>
 *         </a>
 *       </li>
 *       <!-- one <li> for each step -->
 *     </ol>
 *     <section id="address" data-stepper-slot="panel" aria-labelledby="address-title">…</section>
 *     <button data-ui="button" type="button" data-stepper-slot="previous">Back</button>
 *     <button data-ui="button" type="button" data-stepper-slot="next">Next</button>
 *     <button data-ui="button" type="submit" data-stepper-slot="submit">Place order</button>
 *   </ui-stepper>
 * </form>
 */

import { defineZazzElement, ZazzElement } from "../../base/zazz-element.ts";

/** What a move is from and to, as panel ids. */
interface StepperChangeDetail {
  from: string;
  to: string;
}

/** What reach depends on. */
interface StepInfo {
  complete: boolean;
  disabled: boolean;
}

interface Step extends StepInfo {
  item: HTMLElement;
  trigger: HTMLElement;
  /** Null for a step that is a page of its own, or that nobody can open. */
  panel: HTMLElement | null;
}

const slot = (name: string) => `[data-stepper-slot~="${name}"]`;
const STATE = "data-stepper-state";
const STATUS = "data-stepper-status";
const FIELDS = "input, select, textarea, button";

const isCurrent = (trigger: Element) => trigger.getAttribute("aria-current") === "step";
const hasCompleteState = (item: Element) => item.matches(`[${STATE}~="complete"]`);

/**
 * @description Whether a person can open one step from another. Back is always open. In order, a step
 * ahead is open when every step in between is complete or disabled, so the next one always is.
 *
 * @param steps - Every step, in order.
 * @param current - The current step's index.
 * @param target - The index of the step to open.
 * @param linear - Whether the steps have an order.
 * @returns True when the step can be opened. The current one can.
 * @example
 * canReach([{ complete: false, disabled: false }, { complete: false, disabled: false }], 0, 1, true);
 * // true
 */
function canReach(
  steps: readonly StepInfo[],
  current: number,
  target: number,
  linear: boolean,
): boolean {
  if (!steps[target] || steps[target].disabled) return false;
  if (!linear || target <= current) return true;
  return steps.slice(current + 1, target).every((step) => step.complete || step.disabled);
}

/** Whether an element's top edge can be seen in everything that scrolls it, clear of sticky headers. */
function topInView(el: Element): boolean {
  const { top } = el.getBoundingClientRect();
  const page = getComputedStyle(document.documentElement);
  const inset =
    (Number.parseFloat(getComputedStyle(el).scrollMarginBlockStart) || 0) +
    (Number.parseFloat(page.scrollPaddingBlockStart) || 0);
  if (top - inset < 0 || top >= window.innerHeight) return false;
  for (let parent = el.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body || parent === document.documentElement) break;
    if (!/auto|scroll|hidden/.test(getComputedStyle(parent).overflowY)) continue;
    const box = parent.getBoundingClientRect();
    if (top < box.top - 1 || top >= box.bottom) return false;
  }
  return true;
}

/**
 * @description Checks one panel's fields as a submit would: the browser focuses the first bad one,
 * shows its message, and `:user-invalid` starts to match. `reportValidity()` never sets
 * `:user-invalid`, and a submit of the page's own form sets it in every panel, so the fields
 * belong to a form of their own for the moment it takes.
 */
function passes(panel: HTMLElement, owner: HTMLFormElement | null): boolean {
  const form = document.createElement("form");
  form.id = "zazz-stepper-check";
  form.hidden = true;
  form.noValidate = owner?.noValidate ?? false;
  let passed = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    passed = true;
  });
  const fields = [...panel.querySelectorAll("*")]
    .filter(
      (el) => el.matches(FIELDS) || (el.constructor as { formAssociated?: boolean }).formAssociated,
    )
    .map((field) => [field, field.getAttribute("form")] as const);
  const root = panel.getRootNode();
  (root instanceof ShadowRoot ? root : document.body).append(form);
  try {
    for (const [field] of fields) field.setAttribute("form", form.id);
    form.requestSubmit();
  } finally {
    for (const [field, authored] of fields) {
      if (authored === null) field.removeAttribute("form");
      else field.setAttribute("form", authored);
    }
    form.remove();
  }
  return passed;
}

class UiStepper extends ZazzElement {
  #handledCommand: { source: Element | null; command: string } | null = null;

  protected setup(signal: AbortSignal): void {
    this.#sync();
    this.addEventListener("click", (event) => this.#onClick(event), { signal });
    this.addEventListener("command", (event) => this.#onCommand(event), { signal });
    // the form's submit button may be outside the stepper
    document.addEventListener("click", (event) => this.#onFormClick(event), { signal });

    // steps that the page adds, or statuses it sets, change what is in reach
    const observer = new MutationObserver(() => this.#sync());
    observer.observe(this, { attributeFilter: ["data-stepper-linear"], childList: true });
    const list = this.#list;
    if (list) {
      observer.observe(list, {
        attributeFilter: ["aria-current", "href", STATUS],
        childList: true,
        subtree: true,
      });
    }
    signal.addEventListener("abort", () => observer.disconnect());
  }

  protected teardown(): void {
    for (const { trigger } of this.#steps()) {
      if (trigger.hasAttribute("href")) trigger.removeAttribute("aria-disabled");
    }
  }

  /** The current panel's id. */
  get current(): string | null {
    const steps = this.#steps();
    return steps[this.#index(steps)]?.panel?.id ?? null;
  }

  /**
   * @description Opens a step. It doesn't check the fields or the order, and fires no event.
   *
   * @param id - The panel's id.
   * @returns False for an id that isn't a panel, a disabled step, or the current one.
   */
  goTo(id: string): boolean {
    const steps = this.#steps();
    const to = steps.findIndex((step) => step.panel?.id === id);
    if (to < 0 || steps[to]!.disabled || to === this.#index(steps)) return false;
    this.#show(steps, to);
    return true;
  }

  /**
   * @description Marks the current step complete and opens the next one that isn't disabled. It
   * doesn't check the fields, and fires no event.
   *
   * @returns False when there is no next step.
   */
  next(): boolean {
    const steps = this.#steps();
    const from = this.#index(steps);
    const to = this.#neighbor(steps, from, 1);
    if (to < 0) return false;
    this.#complete(steps[from]);
    this.#show(steps, to);
    return true;
  }

  /**
   * @description Opens the nearest step before the current one that isn't disabled, with no event.
   *
   * @returns False when there is no earlier step.
   */
  previous(): boolean {
    const steps = this.#steps();
    const to = this.#neighbor(steps, this.#index(steps), -1);
    if (to < 0) return false;
    this.#show(steps, to);
    return true;
  }

  // --- Reading the markup ---

  get #list(): HTMLElement | null {
    return this.querySelector<HTMLElement>(`:scope > ${slot("list")}`);
  }

  get #linear(): boolean {
    return this.getAttribute("data-stepper-linear") !== "false";
  }

  #steps(): Step[] {
    const items = [...(this.#list?.children ?? [])] as HTMLElement[];
    const triggers = items.map((item) =>
      item.querySelector<HTMLElement>(`:scope > ${slot("trigger")}`),
    );
    const current = triggers.findIndex((trigger) => trigger && isCurrent(trigger));
    return items.flatMap((item, index) => {
      const trigger = triggers[index];
      if (!trigger) return [];
      const status = item.getAttribute(STATUS);
      return {
        item,
        trigger,
        panel: this.#panelOf(trigger),
        disabled: !trigger.hasAttribute("href"),
        // what the stylesheet draws as complete
        complete:
          status === "complete" ||
          (status !== "upcoming" &&
            status !== "error" &&
            (hasCompleteState(item) || (this.#linear && index < current))),
      };
    });
  }

  #panelOf(trigger: HTMLElement): HTMLElement | null {
    const href = trigger.getAttribute("href");
    if (!href?.startsWith("#")) return null;
    const panels = [...this.querySelectorAll<HTMLElement>(slot("panel"))];
    return (
      panels.find(({ id }) => id && (href === `#${id}` || href === `#${encodeURI(id)}`)) ?? null
    );
  }

  #index(steps: readonly Step[]): number {
    return steps.findIndex((step) => isCurrent(step.trigger));
  }

  /** The nearest step in one direction that has a panel to open, or -1. */
  #neighbor(steps: readonly Step[], from: number, by: 1 | -1): number {
    if (from < 0) return -1;
    for (let index = from + by; steps[index]; index += by) {
      if (!steps[index]!.disabled && steps[index]!.panel) return index;
    }
    return -1;
  }

  // --- Moving ---

  /** Marks a first step when the page didn't, and says which steps are out of reach. */
  #sync(): void {
    const steps = this.#steps();
    let current = this.#index(steps);
    if (current < 0) {
      current = steps.findIndex((step) => !step.disabled && step.panel);
      steps[current]?.trigger.setAttribute("aria-current", "step");
    }
    for (const [index, { trigger, panel, disabled }] of steps.entries()) {
      // without an href it is the author's
      if (disabled || !panel) continue;
      if (canReach(steps, current, index, this.#linear)) trigger.removeAttribute("aria-disabled");
      else if (trigger.getAttribute("aria-disabled") !== "true") {
        trigger.setAttribute("aria-disabled", "true");
      }
    }
  }

  /** The person has dealt with whatever the server said about this step. */
  #complete(step: Step | undefined): void {
    if (!step) return;
    if (step.item.getAttribute(STATUS) === "error") step.item.removeAttribute(STATUS);
    if (hasCompleteState(step.item)) return;
    step.item.setAttribute(STATE, `${step.item.getAttribute(STATE) ?? ""} complete`.trim());
  }

  #show(steps: readonly Step[], to: number): void {
    const focused = this.contains(document.activeElement) ? document.activeElement : null;
    for (const [index, { trigger }] of steps.entries()) {
      if (index === to) trigger.setAttribute("aria-current", "step");
      else trigger.removeAttribute("aria-current");
    }
    this.#sync();
    // a button or field that just went away would drop focus on the page
    if (focused && !focused.checkVisibility({ visibilityProperty: true })) {
      this.#focus(steps[to]!.panel);
    }
  }

  #focus(panel: HTMLElement | null): void {
    if (!panel) return;
    if (!panel.hasAttribute("tabindex")) panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
    if (!topInView(panel)) panel.scrollIntoView({ block: "start" });
  }

  /** The event, before a move that a person started. */
  #announce(steps: readonly Step[], from: number, to: number, cancelable = true): boolean {
    return this.dispatchEvent(
      new CustomEvent<StepperChangeDetail>("zazz:stepper-change", {
        bubbles: true,
        cancelable,
        detail: { from: steps[from]?.panel?.id ?? "", to: steps[to]!.panel!.id },
      }),
    );
  }

  /** A move a person asked for. Forward in order, the fields have to pass first. */
  #request(to: number, check: boolean): void {
    let steps = this.#steps();
    const from = this.#index(steps);
    const panel = steps[from]?.panel;
    if (!steps[to]?.panel) return;
    if (check && panel && !passes(panel, this.closest("form"))) return;
    if (!this.#announce(steps, from, to)) return;
    // a listener may have moved the stepper, or changed the steps
    steps = this.#steps();
    if (this.#index(steps) !== from || !steps[to]?.panel) return;
    if (check) this.#complete(steps[from]);
    this.#show(steps, to);
    this.#focus(steps[to].panel);
  }

  #requestNext(): void {
    const steps = this.#steps();
    const to = this.#neighbor(steps, this.#index(steps), 1);
    if (to >= 0) this.#request(to, true);
  }

  #requestPrevious(): void {
    const steps = this.#steps();
    const to = this.#neighbor(steps, this.#index(steps), -1);
    if (to >= 0) this.#request(to, false);
  }

  // --- Events ---

  #onClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const part = event.target.closest<HTMLElement>(
      ["trigger", "previous", "next", "submit"].map(slot).join(", "),
    );
    if (!part || part.closest("ui-stepper") !== this) return;
    if (part.matches(slot("trigger"))) {
      this.#onTrigger(event, part);
    } else if (part.matches(slot("submit"))) {
      // Enter in a field clicks the form's submit button, hidden or not
      const steps = this.#steps();
      if (this.#neighbor(steps, this.#index(steps), 1) < 0) return;
      event.preventDefault();
      this.#requestNext();
    } else if (!part.hasAttribute("command")) {
      if (part.matches(slot("next"))) this.#requestNext();
      else this.#requestPrevious();
    }
  }

  #onTrigger(event: MouseEvent, trigger: HTMLElement): void {
    const steps = this.#steps();
    const to = steps.findIndex((step) => step.trigger === trigger);
    // no href does nothing on its own, and a link to a page is the browser's
    if (!steps[to]?.panel) return;
    const from = this.#index(steps);
    if (!canReach(steps, from, to, this.#linear)) {
      event.preventDefault();
      return;
    }
    // a new tab or window
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (to === from) this.#focus(steps[to].panel);
    else this.#request(to, this.#linear && to > from);
  }

  #onCommand(event: CommandEvent): void {
    const { command, source } = event;
    if (event.target !== this) return;
    if (command !== "--stepper-next" && command !== "--stepper-previous") return;
    // the invokers polyfill delivers a command twice where the browser has its own; drop the second
    const handled = this.#handledCommand;
    if (handled && handled.source === source && handled.command === command) return;
    this.#handledCommand = { source, command };
    window.setTimeout(() => (this.#handledCommand = null), 0);
    if (command === "--stepper-next") this.#requestNext();
    else this.#requestPrevious();
  }

  /** A submit fails without a word when the first invalid field is hidden, so open its panel. */
  #onFormClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement | HTMLInputElement>("button, input");
    const form = this.closest("form");
    if (!button || !form || button.form !== form || form.noValidate) return;
    if (!/^(submit|image)$/.test(button.type) || button.formNoValidate) return;
    const invalid = [...form.elements].find(
      (field) =>
        (field as HTMLInputElement).willValidate && !(field as HTMLInputElement).validity.valid,
    );
    const panel = invalid?.closest(slot("panel"));
    const steps = this.#steps();
    const from = this.#index(steps);
    const to = steps.findIndex((step) => step.panel && step.panel === panel);
    if (to < 0 || to === from) return;
    this.#announce(steps, from, to, false);
    // the click goes on, and the browser focuses the field and shows its message
    this.#show(this.#steps(), to);
  }
}

defineZazzElement("ui-stepper", UiStepper);

export { canReach, UiStepper };
export type { StepInfo, StepperChangeDetail };
