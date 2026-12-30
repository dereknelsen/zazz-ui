"use strict";

/**
 * @fileoverview Step buttons, large steps, and a formatted display for a native number field.
 * @description `<ui-number-input>` wraps an `<input type="number">`, which stays the only form
 * control: it submits, validates, resets, and steps with the arrow keys as it always does. The
 * script adds:
 *
 * - **Buttons**, from the `increment` and `decrement` slots, or anywhere on the page with
 *   `commandfor` and the commands `--number-input-increment` and `--number-input-decrement`. A
 *   click is one step, Shift makes it a large one, and holding repeats. At its bound a button gets
 *   `aria-disabled="true"`, so it keeps focus. Focus never moves to a button that was pressed.
 * - **Keys.** Shift with an arrow, or Page Up and Page Down, take a large step
 *   (`data-number-input-large-step`, ten steps by default). Home and End go to `min` and `max` when
 *   those are set. With `step="any"`, Alt with an arrow takes `data-number-input-small-step`.
 *   Every other key is the browser's.
 * - **A format.** `data-number-input-format` and the attributes named after the other
 *   `Intl.NumberFormat` options draw a formatted copy over the input, `$1,234.50`. While the input
 *   has focus it shows the plain number. The copy never hides digits unless
 *   `data-number-input-maximum-fraction-digits` says so. `percent` shows 0.25 as 25%; for a field
 *   that holds 25, use the `unit` format with the unit `percent`.
 * - **Typing and pasting** in the locale's own style. Browsers drop a decimal comma without a word
 *   when it isn't theirs, so `1,5` would become 15. The locale is `data-number-input-locale`, then
 *   the nearest `lang`, then the browser's.
 *
 * `input` and `change` fire on the input, as native stepping does. A held button fires `input` for
 * each step and `change` once. A script that sets `input.value` fires nothing, so set the element's
 * `value` or call `refresh()`.
 *
 * Stamped: the `display` and `status` slots, an id for the display in the input's
 * `aria-describedby`, and `data-number-input-state="formatted"`.
 *
 * @example
 * <ui-number-input data-ui="input-group" data-number-input-format="currency"
 *   data-number-input-currency="USD">
 *   <span data-number-input-slot="control">
 *     <input data-ui="input" id="price" name="price" type="number" value="1234.5" step="0.01" />
 *   </span>
 *   <span data-input-group-slot="addon">
 *     <button data-ui="button" data-number-input-slot="decrement" type="button" tabindex="-1"
 *       aria-label="Decrease price">…</button>
 *   </span>
 *   <span data-input-group-slot="addon" data-input-group-align="inline-end">
 *     <button data-ui="button" data-number-input-slot="increment" type="button" tabindex="-1"
 *       aria-label="Increase price">…</button>
 *   </span>
 * </ui-number-input>
 */

import { defineZazzElement, ZazzElement } from "../../base/zazz-element.ts";

type Direction = 1 | -1;
type StepSize = "step" | "large" | "small";

/** A step button being pressed. */
interface Hold {
  button: HTMLElement;
  direction: Direction;
  size: StepSize;
  /** When the press began. */
  start: number;
  /** Whether it has repeated, and so owes a `change` and swallows its click. */
  repeated: boolean;
  timer: number;
  controller: AbortController;
}

const slot = (name: string) => `[data-number-input-slot~="${name}"]`;
const STATE = "data-number-input-state";
const FORMAT = "data-number-input-format";
const LOCALE = "data-number-input-locale";
const LARGE_STEP = "data-number-input-large-step";
const SMALL_STEP = "data-number-input-small-step";

/** Intl's option for each attribute. */
const TEXT_OPTIONS = {
  "data-number-input-currency": "currency",
  "data-number-input-currency-display": "currencyDisplay",
  "data-number-input-unit": "unit",
  "data-number-input-unit-display": "unitDisplay",
  "data-number-input-notation": "notation",
  "data-number-input-sign-display": "signDisplay",
} as const;
const NUMBER_OPTIONS = {
  "data-number-input-minimum-fraction-digits": "minimumFractionDigits",
  "data-number-input-maximum-fraction-digits": "maximumFractionDigits",
} as const;
const GROUPING = "data-number-input-use-grouping";

const HOLD_DELAY = 400;
const HOLD_REPEAT = 80;
const HOLD_FAST_AFTER = 2000;
const HOLD_FAST_REPEAT = 40;

const INTERACTIVE =
  "button, a, input, select, textarea, label, summary, dialog, [popover], [tabindex], [contenteditable]";

// --- Reading and writing numbers ---

/**
 * @description The Intl options that an element's `data-number-input-*` attributes spell out.
 *
 * @param root - The `<ui-number-input>`.
 * @returns The options, or null without `data-number-input-format`.
 * @example
 * // <ui-number-input data-number-input-format="currency" data-number-input-currency="EUR">
 * readFormat(root); // { style: "currency", currency: "EUR" }
 */
function readFormat(root: Element): Intl.NumberFormatOptions | null {
  const style = root.getAttribute(FORMAT);
  if (!style) return null;
  const options: Record<string, unknown> = { style };
  for (const [attribute, option] of Object.entries(TEXT_OPTIONS)) {
    const value = root.getAttribute(attribute);
    if (value) options[option] = value;
  }
  for (const [attribute, option] of Object.entries(NUMBER_OPTIONS)) {
    const value = root.getAttribute(attribute);
    if (value) options[option] = Number(value);
  }
  const grouping = root.getAttribute(GROUPING);
  if (grouping) options.useGrouping = grouping === "false" ? false : grouping;
  return options as Intl.NumberFormatOptions;
}

/**
 * @description How many digits a plain number has after its point.
 *
 * @example
 * fractionDigits("1.50"); // 2
 * fractionDigits("5e-7"); // 7
 */
function fractionDigits(value: string): number {
  const [mantissa = "", exponent] = value.toLowerCase().split("e");
  const digits = mantissa.split(".")[1]?.length ?? 0;
  return Math.max(0, digits - (Number(exponent) || 0));
}

/**
 * @description Formats a plain number. It keeps every digit the value has, unless the options set
 * `maximumFractionDigits` or ask for the compact notation. Throws what Intl throws.
 *
 * @param value - A number as `input.value` gives it.
 * @param locale - A BCP 47 tag, or undefined for the browser's.
 * @param options - Intl's options, from `readFormat`.
 * @example
 * formatValue("19.999", "en", { style: "currency", currency: "USD" }); // "$19.999"
 */
function formatValue(
  value: string,
  locale: string | undefined,
  options: Intl.NumberFormatOptions,
): string {
  let format = new Intl.NumberFormat(locale, options);
  if (options.maximumFractionDigits === undefined && options.notation !== "compact") {
    const digits = Math.min(100, fractionDigits(value) - (options.style === "percent" ? 2 : 0));
    if (digits > (format.resolvedOptions().maximumFractionDigits ?? 0)) {
      format = new Intl.NumberFormat(locale, { ...options, maximumFractionDigits: digits });
    }
  }
  // a string, so a long number never goes through a float
  return format.format(value as unknown as number);
}

const marksOf = new Map<string | undefined, { decimal: string; group: string }>();

/** The locale's decimal and grouping marks. */
function marks(locale: string | undefined): { decimal: string; group: string } {
  let found = marksOf.get(locale);
  if (!found) {
    let format: Intl.NumberFormat;
    try {
      format = new Intl.NumberFormat(locale);
    } catch {
      format = new Intl.NumberFormat();
    }
    const parts = format.formatToParts(12345678.9);
    const mark = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    found = { decimal: mark("decimal") || ".", group: mark("group") };
    marksOf.set(locale, found);
  }
  return found;
}

/** Any script's digit as 0 to 9: Unicode keeps each script's ten together, in order. */
function asciiDigit(char: string): string {
  const code = char.codePointAt(0)!;
  if (code < 128) return char;
  let before = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(code - before - 1))) before += 1;
  return String(before % 10);
}

const asciiDigits = (text: string) => text.replace(/\p{Nd}/gu, asciiDigit);

/** Whether the marks between digits group them the way some locale does: 1,234,567 or 12,34,567. */
const isGrouped = (whole: string, mark: string) => {
  const [first = "", ...rest] = whole.split(mark);
  return (
    /^\d{1,3}$/.test(first) &&
    rest.at(-1)?.length === 3 &&
    rest.slice(0, -1).every((part) => part.length === rest[0]!.length && /^\d{2,3}$/.test(part))
  );
};

/**
 * @description Reads the one number in a piece of text, however it was formatted. With two kinds
 * of separator the last is the decimal. A lone one groups only when it is the locale's own grouping
 * mark with three digits after it.
 *
 * @param text - What was pasted.
 * @param locale - A BCP 47 tag, or undefined for the browser's.
 * @returns A plain number, or null when there isn't exactly one.
 * @example
 * parseNumber("1.234,50 €", "de"); // "1234.50"
 */
function parseNumber(text: string, locale: string | undefined): string | null {
  const plain = asciiDigits(text)
    .replace(/[\u061c\u200e\u200f\u2066-\u2069\ufeff]/g, "")
    .replace(/[\u2212\ufe63\uff0d]/g, "-")
    .replace(/['\u2019]/g, "\u2019")
    .replace(/\s/g, " ")
    .trim();
  const found = [
    ...plain.matchAll(/(?:\d|(?<![\p{L}\d])[.,\u066b](?=\d))\d*(?:[.,\u066b\u066c\u2019 ]\d+)*/gu),
  ];
  if (found.length !== 1) return null;
  const number = found[0]![0];
  const before = plain.slice(0, found[0]!.index);
  // a minus, with at most a currency between: not the hyphen of "SKU-500"
  const negative =
    /(?:^|[^\p{L}\p{N}])-[^\p{N}-]*$/u.test(before) ||
    (/^\([^\p{N}]*$/u.test(before) && plain.endsWith(")"));

  const separators: string[] = number.match(/\D/g) ?? [];
  const kinds = [...new Set(separators)];
  const last = separators.at(-1) ?? "";
  const isDecimal = (mark: string) => /[.,\u066b]/.test(mark);
  let whole = number;
  let fraction = "";
  if (kinds.length > 2) return null;
  const digitsAfter = number.length - number.lastIndexOf(last) - 1;
  const lone =
    separators.length === 1 &&
    isDecimal(last) &&
    !(last === marks(locale).group && digitsAfter === 3 && /^[1-9]\d{0,2}\D/.test(number));
  if (lone || kinds.length === 2) {
    // 1,234.5 has one decimal mark, at the end
    if (!isDecimal(last) || separators.indexOf(last) !== separators.length - 1) return null;
    const at = number.lastIndexOf(last);
    whole = number.slice(0, at);
    fraction = number.slice(at + 1);
  }
  const mark = whole.match(/\D/)?.[0];
  if (mark) {
    if (!isGrouped(whole, mark)) return null;
    whole = whole.replaceAll(mark, "");
  }
  whole = whole.replace(/^0+(?=\d)/, "") || "0";
  return `${negative ? "-" : ""}${whole}${fraction && `.${fraction}`}`;
}

// --- Stepping ---

/** Native stepping, tried out on an input of its own so that the real one changes only once. */
function probe(input: HTMLInputElement): HTMLInputElement {
  const copy = document.createElement("input");
  copy.type = "number";
  // without a min the steps count from the value attribute
  for (const name of ["min", "max", "step", "value"]) {
    const value = input.getAttribute(name);
    if (value !== null) copy.setAttribute(name, value);
  }
  copy.value = input.value;
  return copy;
}

const isAny = (input: HTMLInputElement) => input.step.trim().toLowerCase() === "any";

function numberOr<T>(text: string | null, fallback: T): number | T {
  return text?.trim() && Number.isFinite(Number(text)) ? Number(text) : fallback;
}

/** `stepUp()` throws on `step="any"`, so add in whole units of the last digit. */
function stepAny(input: HTMLInputElement, by: number): string {
  const current = input.value || "0";
  const digits = Math.min(100, Math.max(fractionDigits(current), fractionDigits(String(by))));
  const min = numberOr(input.min, -Infinity);
  const max = numberOr(input.max, Infinity);
  const from = Number(current);
  const to = Math.max(min, Math.min(max, Number((from + by).toFixed(digits))));
  // a value past a bound never moves the wrong way to reach it
  if (input.value && (by > 0 ? to <= from : to >= from)) return input.value;
  return String(to);
}

/** The value one step on, or the same value at a bound. */
function nextValue(
  root: Element,
  input: HTMLInputElement,
  direction: Direction,
  size: StepSize,
): string {
  const positive = (attribute: string, fallback: number) => {
    const value = numberOr(root.getAttribute(attribute), 0);
    return value > 0 ? value : fallback;
  };
  if (isAny(input)) {
    const amount =
      size === "large"
        ? positive(LARGE_STEP, 10)
        : size === "small"
          ? positive(SMALL_STEP, 0.1)
          : 1;
    // an empty field goes to its first value, whatever the size
    return stepAny(input, direction * (input.value ? amount : 1));
  }
  const step = numberOr(input.step, 1) > 0 ? numberOr(input.step, 1) : 1;
  const count =
    size === "large" && input.value
      ? Math.max(1, Math.round(positive(LARGE_STEP, 10 * step) / step))
      : 1;
  const copy = probe(input);
  if (direction > 0) copy.stepUp(count);
  else copy.stepDown(count);
  // WebKit leaves an empty field empty when the step down from 0 is under its min
  if (!copy.value) copy.value = input.min || input.max;
  return copy.value;
}

/** The first or last valid value, or null without that bound. */
function boundValue(input: HTMLInputElement, bound: "min" | "max"): string | null {
  if (numberOr(input[bound], null) === null) return null;
  const copy = probe(input);
  copy.value = input[bound];
  // a max between two steps
  if (copy.validity.stepMismatch) copy.stepDown();
  return copy.value;
}

let count = 0;

class UiNumberInput extends ZazzElement {
  #hold: Hold | null = null;
  #swallowClick = false;
  /** Our own `readOnly`, for the length of a wheel event. */
  #guarding = false;
  /** The format that was last found broken, so it is reported once. */
  #warned = "";
  #handledCommand: { source: Element | null; command: string } | null = null;

  protected setup(signal: AbortSignal): void {
    // a copy of a live element brings what was stamped on it
    this.#unstamp();
    this.#stampStatus();
    this.#sync();

    const sync = () => this.#sync();
    const syncAfterReset = (event: Event) => {
      if (event.target === this.#input?.form) window.setTimeout(sync, 0);
    };
    this.addEventListener("input", sync, { signal });
    this.addEventListener("change", sync, { signal });
    document.addEventListener("reset", syncAfterReset, { signal });
    window.addEventListener("pageshow", sync, { signal });
    this.addEventListener("focusin", (event) => this.#onFocus(event), { signal });
    this.addEventListener("keydown", (event) => this.#onKeydown(event), { signal });
    this.addEventListener("beforeinput", (event) => this.#onBeforeInput(event), { signal });
    this.addEventListener("paste", (event) => this.#onPaste(event), { signal });
    this.addEventListener("wheel", (event) => this.#onWheel(event), { signal, passive: true });
    this.addEventListener("pointerdown", (event) => this.#onPointerdown(event), { signal });
    this.addEventListener("mousedown", (event) => this.#onMousedown(event), { signal });
    this.addEventListener("click", (event) => this.#onClick(event), { signal });
    this.addEventListener("command", (event) => this.#onCommand(event), { signal });

    const observer = new MutationObserver(() => {
      if (!this.#guarding) this.#sync();
    });
    observer.observe(this, {
      attributeFilter: [
        FORMAT,
        LOCALE,
        GROUPING,
        LARGE_STEP,
        ...Object.keys(TEXT_OPTIONS),
        ...Object.keys(NUMBER_OPTIONS),
        "aria-describedby",
        "disabled",
        "lang",
        "max",
        "min",
        "readonly",
        "step",
        "value",
      ],
      childList: true,
      subtree: true,
    });
    signal.addEventListener("abort", () => observer.disconnect());
  }

  protected teardown(): void {
    this.#release(false);
    this.#unstamp();
    for (const button of this.#buttons()) button.removeAttribute("aria-disabled");
  }

  /** The number in the field, or null when it is empty or can't be read. */
  get value(): number | null {
    return numberOr(this.#input?.value ?? null, null);
  }

  /** Redraws, and fires no event, like `input.value`. */
  set value(value: number | null) {
    const input = this.#input;
    if (!input) return;
    input.value = value === null || !Number.isFinite(value) ? "" : String(value);
    this.#sync();
  }

  /**
   * @description One step up, with `input` and `change` when it moves.
   *
   * @param options - `large` for a large step.
   */
  increment({ large = false }: { large?: boolean } = {}): void {
    this.#step(1, large ? "large" : "step");
  }

  /**
   * @description One step down, with `input` and `change` when it moves.
   *
   * @param options - `large` for a large step.
   */
  decrement({ large = false }: { large?: boolean } = {}): void {
    this.#step(-1, large ? "large" : "step");
  }

  /** Redraws after a script set `input.value` itself. */
  refresh(): void {
    this.#sync();
  }

  // --- Reading the markup ---

  get #input(): HTMLInputElement | null {
    return this.querySelector<HTMLInputElement>(`${slot("control")} > input`);
  }

  get #locale(): string | undefined {
    return this.getAttribute(LOCALE) || this.closest("[lang]")?.getAttribute("lang") || undefined;
  }

  #buttons(): HTMLElement[] {
    return [
      ...this.querySelectorAll<HTMLElement>(`${slot("increment")}, ${slot("decrement")}`),
    ].filter((button) => button.closest("ui-number-input") === this);
  }

  /** The step button an event is on. */
  #buttonAt(event: Event): HTMLElement | null {
    if (!(event.target instanceof Element)) return null;
    const button = event.target.closest<HTMLElement>(`${slot("increment")}, ${slot("decrement")}`);
    return button?.closest("ui-number-input") === this ? button : null;
  }

  #directionOf(button: Element): Direction {
    return button.matches(slot("increment")) ? 1 : -1;
  }

  /** Whether nobody can change the value. */
  #locked(input: HTMLInputElement): boolean {
    return input.matches(":disabled") || (input.readOnly && !this.#guarding);
  }

  // --- Drawing ---

  #sync(): void {
    const input = this.#input;
    if (!input) return;
    this.#draw(input);
    const locked = this.#locked(input);
    for (const button of this.#buttons()) {
      const stuck =
        locked || nextValue(this, input, this.#directionOf(button), "step") === input.value;
      if (!stuck) button.removeAttribute("aria-disabled");
      else if (button.getAttribute("aria-disabled") !== "true") {
        button.setAttribute("aria-disabled", "true");
      }
    }
  }

  #draw(input: HTMLInputElement): void {
    const options = readFormat(this);
    if (!options) {
      this.#removeDisplay();
      return;
    }
    const text = input.value && this.#format(input.value, options);
    let display = this.querySelector(slot("display"));
    if (!display) {
      display = document.createElement("span");
      display.id = `ui-number-input-display-${++count}`;
      display.setAttribute("data-number-input-slot", "display");
      // the input's description reads it, and only there
      display.setAttribute("aria-hidden", "true");
      display.append(document.createElement("bdi"));
      input.after(display);
    }
    const copy = display.firstElementChild!;
    if (copy.textContent !== text) copy.textContent = text;
    const described = input.getAttribute("aria-describedby")?.split(/\s+/).filter(Boolean) ?? [];
    if (!described.includes(display.id)) {
      input.setAttribute("aria-describedby", [...described, display.id].join(" "));
    }
    if (!text) this.removeAttribute(STATE);
    else if (this.getAttribute(STATE) !== "formatted") this.setAttribute(STATE, "formatted");
  }

  /** The formatted text, or nothing when the attributes make no sense to Intl. */
  #format(value: string, options: Intl.NumberFormatOptions): string {
    const locale = this.#locale;
    try {
      const text = formatValue(value, locale, options);
      this.#warned = "";
      return text;
    } catch (error) {
      const key = JSON.stringify([locale, options]);
      if (key !== this.#warned) {
        console.warn("[ui-number-input] Can't format this number, so it stays plain:", error, this);
      }
      this.#warned = key;
      return "";
    }
  }

  #removeDisplay(): void {
    this.removeAttribute(STATE);
    const display = this.querySelector(slot("display"));
    if (!display) return;
    const input = this.#input;
    const described = input?.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
    const rest = described.filter((id) => id && id !== display.id);
    if (rest.length) input?.setAttribute("aria-describedby", rest.join(" "));
    else input?.removeAttribute("aria-describedby");
    display.remove();
  }

  #stampStatus(): void {
    const status = document.createElement("span");
    status.setAttribute("data-number-input-slot", "status");
    status.setAttribute("role", "status");
    this.querySelector(slot("control"))?.append(status);
  }

  #unstamp(): void {
    this.#removeDisplay();
    this.querySelector(slot("status"))?.remove();
  }

  /** Says the new value when a button changed it and nothing that has focus would. */
  #announce(): void {
    const input = this.#input;
    const status = this.querySelector(slot("status"));
    if (!input || !status || input.matches(":focus")) return;
    const text = this.querySelector(slot("display"))?.textContent || input.value;
    if (status.textContent !== text) status.textContent = text;
  }

  // --- Changing the value ---

  /** Writes a value a person asked for. Returns whether it is new. */
  #write(input: HTMLInputElement, value: string, commit = true): boolean {
    if (value === input.value) return false;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (commit) this.#commit(input);
    return true;
  }

  #commit(input: HTMLInputElement): void {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #step(direction: Direction, size: StepSize, commit = true): boolean {
    const input = this.#input;
    if (!input || this.#locked(input)) return false;
    return this.#write(input, nextValue(this, input, direction, size), commit);
  }

  // --- The input ---

  #onFocus(event: FocusEvent): void {
    if (event.target !== this.#input) return;
    // what a button said is old news once the field itself is read
    this.querySelector(slot("status"))?.replaceChildren();
  }

  #onKeydown(event: KeyboardEvent): void {
    const input = this.#input;
    if (event.defaultPrevented || event.isComposing || !input || event.target !== input) return;
    if (event.ctrlKey || event.metaKey || this.#locked(input)) return;
    const { key, shiftKey, altKey } = event;
    if (key === "ArrowUp" || key === "ArrowDown") {
      const size = shiftKey ? "large" : altKey && isAny(input) ? "small" : null;
      // a plain arrow is the browser's
      if (!size) return;
      event.preventDefault();
      this.#step(key === "ArrowUp" ? 1 : -1, size);
    } else if (key === "PageUp" || key === "PageDown") {
      event.preventDefault();
      this.#step(key === "PageUp" ? 1 : -1, "large");
    } else if (key === "Home" || key === "End") {
      // with Shift they select
      if (shiftKey || altKey) return;
      const value = boundValue(input, key === "Home" ? "min" : "max");
      if (value === null) return;
      event.preventDefault();
      this.#write(input, value);
    } else {
      this.#translate(event, key);
    }
  }

  /** On-screen keyboards don't say which key it was, so they are met here. */
  #onBeforeInput(event: InputEvent): void {
    const input = this.#input;
    if (event.target !== input || !input || this.#locked(input)) return;
    if (event.isComposing || event.inputType !== "insertText" || !event.data) return;
    this.#translate(event, event.data);
  }

  /** Types the decimal point for the locale's own mark, and 0 to 9 for its digits. */
  #translate(event: Event, typed: string): void {
    if (typed.length > 2 || !event.cancelable) return;
    const plain = typed === marks(this.#locale).decimal ? "." : asciiDigits(typed);
    if (plain === typed) return;
    event.preventDefault();
    this.#insert(plain);
  }

  /** As if typed: it can be undone, and the browser fires `input`. */
  #insert(text: string): void {
    // oxlint-disable-next-line @typescript-eslint/no-deprecated -- nothing else keeps undo
    document.execCommand("insertText", false, text);
  }

  #onPaste(event: ClipboardEvent): void {
    const input = this.#input;
    if (event.defaultPrevented || event.target !== input || !input || this.#locked(input)) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    let number = parseNumber(text, this.#locale);
    if (number === null) return;
    // the field holds 0.25 where the text says 25%
    if (this.getAttribute(FORMAT) === "percent" && /[%\u066a\ufe6a\uff05]/.test(text)) {
      number = String(Number((Number(number) / 100).toFixed(fractionDigits(number) + 2)));
    }
    event.preventDefault();
    this.#insert(number);
  }

  /** Chromium steps the focused field when the page scrolls over it. A read-only one stays put. */
  #onWheel(event: WheelEvent): void {
    const input = this.#input;
    if (!input || event.target !== input || !input.matches(":focus") || input.readOnly) return;
    this.#guarding = true;
    input.readOnly = true;
    window.setTimeout(() => {
      input.readOnly = false;
      // the observer hears of both changes together, after this task
      queueMicrotask(() => (this.#guarding = false));
    }, 0);
  }

  // --- The buttons ---

  #onPointerdown(event: PointerEvent): void {
    this.#release(false);
    this.#swallowClick = false;
    const button = this.#buttonAt(event);
    if (!button || event.button !== 0 || !event.isPrimary || button.matches(":disabled")) return;
    // a finger holds on to what it pressed, and would never leave
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    const controller = new AbortController();
    const { signal } = controller;
    this.#hold = {
      button,
      direction: this.#directionOf(button),
      size: event.shiftKey ? "large" : "step",
      start: performance.now(),
      repeated: false,
      timer: window.setTimeout(() => this.#repeat(), HOLD_DELAY),
      controller,
    };
    const stop = () => this.#release(false);
    document.addEventListener("pointerup", () => this.#release(true), { signal });
    document.addEventListener("pointercancel", stop, { signal });
    document.addEventListener("visibilitychange", stop, { signal });
    document.addEventListener("focusin", stop, { signal });
    window.addEventListener("blur", stop, { signal });
    button.addEventListener("pointerleave", stop, { signal });
    button.addEventListener(
      "contextmenu",
      (menu) => {
        // a long press isn't asking for one
        if (event.pointerType === "mouse") stop();
        else menu.preventDefault();
      },
      { signal },
    );
  }

  #repeat(): void {
    const hold = this.#hold;
    if (!hold) return;
    if (
      !hold.button.isConnected ||
      hold.button.matches(":disabled") ||
      !this.#step(hold.direction, hold.size, false)
    ) {
      this.#finish(hold);
      return;
    }
    // an input listener may have ended it
    if (this.#hold !== hold) return;
    hold.repeated = true;
    const fast = performance.now() - hold.start > HOLD_FAST_AFTER;
    hold.timer = window.setTimeout(() => this.#repeat(), fast ? HOLD_FAST_REPEAT : HOLD_REPEAT);
  }

  /** No more steps: commits what they added up to. */
  #finish(hold: Hold): void {
    window.clearTimeout(hold.timer);
    if (!hold.repeated) return;
    hold.repeated = false;
    this.#swallowClick = true;
    const input = this.#input;
    if (input) this.#commit(input);
    this.#announce();
  }

  /** The button was let go, or the press is over for another reason and no click follows. */
  #release(clicks: boolean): void {
    const hold = this.#hold;
    if (!hold) return;
    this.#hold = null;
    hold.controller.abort();
    this.#finish(hold);
    if (!clicks) this.#swallowClick = false;
    // the click comes right after, or not at all
    else window.setTimeout(() => (this.#swallowClick = false), 100);
  }

  /** Pressing a button leaves focus where it is; pressing the shell around the field moves it in. */
  #onMousedown(event: MouseEvent): void {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    if (this.#buttonAt(event)) {
      event.preventDefault();
      return;
    }
    const interactive = event.target.closest(INTERACTIVE);
    if (interactive && this.contains(interactive)) return;
    event.preventDefault();
    this.#input?.focus();
  }

  #onClick(event: MouseEvent): void {
    const button = this.#buttonAt(event);
    if (!button || event.defaultPrevented || button.hasAttribute("command")) return;
    // the end of a hold; a click from a keyboard or a screen reader has no detail
    if (this.#swallowClick && event.detail) {
      this.#swallowClick = false;
      return;
    }
    if (this.#step(this.#directionOf(button), event.shiftKey ? "large" : "step")) this.#announce();
  }

  #onCommand(event: CommandEvent): void {
    const { command, source } = event;
    if (event.target !== this) return;
    if (command !== "--number-input-increment" && command !== "--number-input-decrement") return;
    // the invokers polyfill delivers a command twice where the browser has its own; drop the second
    const handled = this.#handledCommand;
    if (handled && handled.source === source && handled.command === command) return;
    this.#handledCommand = { source, command };
    window.setTimeout(() => (this.#handledCommand = null), 0);
    if (this.#step(command === "--number-input-increment" ? 1 : -1, "step")) this.#announce();
  }
}

defineZazzElement("ui-number-input", UiNumberInput);

export { formatValue, fractionDigits, parseNumber, readFormat, UiNumberInput };
