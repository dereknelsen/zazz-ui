"use strict";

/**
 * @fileoverview `<ui-color-picker>`: an area, sliders, and swatches around one text field.
 * @description Light-DOM custom element. The text input holds the value: it submits, resets, and
 * validates natively, and without this script it still takes a typed CSS color. Everything else
 * edits it, and `input` and `change` fire from it alone. The value can be any CSS color, a
 * variable, or the name of a swatch in the autocomplete's list, which must set
 * `data-autocomplete-filter="typing"`. The math is in `color.ts`.
 *
 * Attributes on the root, live:
 * - `data-color-picker-space="oklch | hsl | hsv | srgb"`: what the parts edit in (default oklch).
 * - `data-color-picker-format="oklch | hsl | srgb | hex"`: how a color is written (default: the
 *   space, or hex for hsv).
 * - `data-color-picker-gamut="srgb | p3 | none"`: which colors the value can hold (default srgb).
 *   Only OKLCH reaches past sRGB.
 * - `data-color-picker-swatch-value="variable | color"`: whether a swatch stores
 *   `var(--color-primary)` or the color it has now (default variable).
 * - `data-color-picker-label-invalid="Enter a CSS color, such as #0ea5e9."`: the browser's
 *   validation message.
 *
 * Attributes on parts:
 * - `data-color-picker-channel` on `area-x`, `area-y`, `slider`, and `channel-input`: `lightness`,
 *   `chroma`, `hue`, `saturation`, `brightness`, `red`, `green`, `blue`, or `alpha`.
 * - `data-color-picker-value` on an autocomplete item: its color. Without it, an item named
 *   "primary" is `var(--color-primary)`.
 *
 * Parts: `input` (the text input), `area` around a `canvas`, the range inputs `area-x` and
 * `area-y`, and a `thumb`, `slider` (range inputs), `swatch`, `channel-input` (number inputs),
 * `preset` (buttons with a native `value`), and `eye-dropper` (a button that starts `hidden`).
 *
 * The script writes `data-color-picker-state` on the root, a list of `ready`, `dragging`,
 * `out-of-gamut`, and `empty`, and the current color as `--ui-color-picker-color`.
 */

import { defineZazzElement, ZazzElement } from "../../base/zazz-element.ts";
import {
  CHANNEL_MAX,
  convertColor,
  formatColor,
  inGamut,
  paintArea,
  readOklch,
  snapToBytes,
  toGamut,
  type Color,
  type ColorFormat,
  type ColorGamut,
  type ColorSpace,
} from "./color.ts";

/** The root's attributes, checked against each other. */
interface Settings {
  space: ColorSpace;
  format: ColorFormat;
  gamut: ColorGamut;
}

/** What some text means as a value. */
interface Reading {
  /** As the field stores it: in the format, or a variable as it was written. */
  text: string;
  /** In OKLCH. */
  color: Color;
  /** Whether the text can change its color under us, as a variable does. */
  live: boolean;
  /** Whether the text names a hue even for a gray, as `oklch(0.5 0 120)` does. */
  isLiteral: boolean;
}

/** One press on the area. */
interface AreaDrag {
  pointerId: number;
  /** From the pointer to the thumb's center, 0 to 1, so grabbing the thumb never moves it. */
  offset: [number, number];
  controller: AbortController;
}

const slot = (name: string) => `[data-color-picker-slot~="${name}"]`;
const STATE = "data-color-picker-state";
const SPACE = "data-color-picker-space";
const FORMAT = "data-color-picker-format";
const GAMUT = "data-color-picker-gamut";
const SWATCH_VALUE = "data-color-picker-swatch-value";
const LABEL_INVALID = "data-color-picker-label-invalid";
const CHANNEL = "data-color-picker-channel";
const ITEM_VALUE = "data-color-picker-value";
const PUBLISHED = "--ui-color-picker-color";
const PROBE = "--_color-picker-probe";

const RANGES = `${slot("area-x")}, ${slot("area-y")}, ${slot("slider")}`;
const CONTROLS = `${RANGES}, ${slot("channel-input")}`;

const FORMATS: readonly string[] = ["oklch", "hsl", "srgb", "hex"];
const GAMUTS: readonly string[] = ["srgb", "p3", "none"];

/** Each space's channels, in the order `color.ts` keeps them. Alpha is the fourth in all. */
const CHANNELS: Record<ColorSpace, readonly string[]> = {
  oklch: ["lightness", "chroma", "hue"],
  hsl: ["hue", "saturation", "lightness"],
  hsv: ["hue", "saturation", "brightness"],
  srgb: ["red", "green", "blue"],
};
const ALPHA = 3;

/** The channels a part edits by default. */
const DEFAULTS: Record<ColorSpace, { x: number; y: number; slider: number }> = {
  oklch: { x: 1, y: 0, slider: 2 },
  hsl: { x: 1, y: 2, slider: 0 },
  hsv: { x: 1, y: 2, slider: 0 },
  srgb: { x: 0, y: 1, slider: 2 },
};

/** Text that is a plain color in a format already, so it can stay as it was typed. */
const number = String.raw`(?:[\d\s.,+\-/%]|e[-+]?\d|none|deg)*`;
const WRITTEN: Record<ColorFormat, RegExp> = {
  oklch: new RegExp(String.raw`^oklch\(${number}\)$`, "i"),
  hsl: new RegExp(String.raw`^hsla?\(${number}\)$`, "i"),
  srgb: new RegExp(String.raw`^rgba?\(${number}\)$`, "i"),
  hex: /^#[\da-f]+$/i,
};

/** The canvas is this wide at most: WebKit slows down past it. */
const MAX_CANVAS = 640;
/** Colors along a slider's track, less one. */
const STOPS = 12;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number, decimals: number) => Number(value.toFixed(decimals));

/** A channel by index, alpha included. */
const channel = (color: Color, index: number): number =>
  index === ALPHA ? color.alpha : color.channels[index]!;
const limit = (space: ColorSpace, index: number): number =>
  index === ALPHA ? 1 : CHANNEL_MAX[space][index]!;
const nameOf = (space: ColorSpace, index: number): string =>
  index === ALPHA ? "alpha" : CHANNELS[space][index]!;

/** A new color with some channels changed. */
function withChannels(color: Color, changes: ReadonlyArray<readonly [number, number]>): Color {
  const next: Color = { ...color, channels: [...color.channels] };
  for (const [index, value] of changes) {
    if (index === ALPHA) next.alpha = value;
    else next.channels[index] = value;
  }
  return next;
}

/** How far one step goes, in the units of the channel. */
function defaultStep(name: string): number {
  return name === "chroma" ? 0.005 : name === "alpha" ? 0.01 : 1;
}

/** A channel's value for a person: "62%", "0.19", "259°", "14". */
function spoken(space: ColorSpace, index: number, value: number): string {
  const name = nameOf(space, index);
  if (name === "hue") return `${Math.round(value)}°`;
  if (name === "chroma") return String(round(value, 3));
  if (space === "srgb" && index !== ALPHA) return String(Math.round(value));
  return `${Math.round((value / limit(space, index)) * 100)}%`;
}

/** The name an author gave a control. */
function labelOf(control: HTMLInputElement): string {
  return control.getAttribute("aria-label") ?? control.labels?.[0]?.textContent?.trim() ?? "";
}

/** Whether two OKLCH colors look the same. */
function isSame(a: Color, b: Color): boolean {
  const [L, C, h] = a.channels;
  const [L2, C2, h2] = b.channels;
  const turn = Math.abs(((h - h2 + 540) % 360) - 180);
  return (
    Math.abs(L - L2) < 0.001 &&
    Math.abs(C - C2) < 0.001 &&
    Math.abs(a.alpha - b.alpha) < 0.003 &&
    turn * Math.max(C, C2) < 0.05
  );
}

/** Sets an attribute only when it changes, since an observer is watching. */
function setAttribute(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

class UiColorPicker extends ZazzElement {
  /**
   * The color as the user chose it, in the picker's space. Its chroma can be past the gamut, so
   * going round the hue slider and back gives the same color.
   */
  #aim: Color = { space: "oklch", channels: [0, 0, 0], alpha: 1 };
  /** The last valid value: a color, a `var()`, or nothing. */
  #text = "";
  /** The value the field last committed: what Escape goes back to. */
  #committed = "";
  /** Whether `#text` follows a variable. */
  #live = false;
  /** Whether the gesture under way chooses the chroma, so its thumb may pass the edge. */
  #loose = false;
  #settings: Settings = { space: "oklch", format: "oklch", gamut: "srgb" };
  #drag: AreaDrag | null = null;
  /** The number input someone is typing in: it isn't rewritten under them. */
  #typing: HTMLInputElement | null = null;
  /** Our own events pass through our own listeners. */
  #emitting = false;
  /** What a hidden input held at first: a reset skips it. */
  #initial = "";
  #known: HTMLInputElement | null = null;
  #painted = "";
  #frame = 0;
  #warned = new Set<string>();
  /** Preset colors by value, so a drag reads no styles. */
  #presets = new Map<string, Color | null>();
  /** What this script disabled, locked, and gave a step: the rest is the author's. */
  #disabled = new Set<Element>();
  #readOnly = new Set<Element>();
  #stepped = new Set<Element>();
  #revealed = new Set<HTMLElement>();
  #undraggable: Element | null = null;

  protected setup(signal: AbortSignal): void {
    this.#settings = this.#readSettings();
    this.#load();

    // Capture: the page's own listeners read a value that is already in the format
    const capture = { capture: true, signal };
    this.addEventListener("input", (event) => this.#onInput(event), capture);
    this.addEventListener("change", (event) => this.#onChange(event), capture);
    // ahead of the autocomplete, which closes its panel on the same key
    this.addEventListener("keydown", (event) => this.#onEscape(event), capture);
    this.addEventListener("keydown", (event) => this.#onKeydown(event), { signal });
    this.addEventListener("click", (event) => this.#onClick(event), { signal });
    this.addEventListener("pointerdown", (event) => this.#onPress(event), { signal });
    this.addEventListener(
      "mousedown",
      (event) => {
        // the area takes no focus of its own, so a press would blur the input inside it
        if (event.target instanceof Element && event.target.closest(slot("area"))) {
          event.preventDefault();
        }
      },
      { signal },
    );
    this.addEventListener("focusin", (event) => this.#onFocusin(event), { signal });
    this.addEventListener(
      "focusout",
      (event) => {
        if (event.target !== this.#typing) return;
        this.#typing = null;
        this.#draw();
      },
      { signal },
    );

    // The browser fires this when a theme changes the variable the value reads
    this.addEventListener(
      "transitionend",
      (event) => {
        if (event.target !== this || event.propertyName !== PROBE) return;
        this.#follow();
      },
      { signal },
    );

    // On the document, so a field moved to another form is still covered. The
    // reset applies after the event, and after its microtasks.
    document.addEventListener(
      "reset",
      (event) => {
        const field = this.#field;
        if (!field || event.target !== field.form) return;
        setTimeout(() => {
          if (event.defaultPrevented || signal.aborted) return;
          if (field.type === "hidden") field.value = this.#initial;
          this.#load();
        });
      },
      { signal },
    );
    // A page restored from history, or a stylesheet that came after this script
    window.addEventListener(
      "pageshow",
      () => {
        this.#read();
        if (document.activeElement !== this.#field) {
          this.#committed = this.#field?.value ?? "";
        }
      },
      { signal },
    );

    const observer = new MutationObserver((records) => this.#onMutation(records));
    observer.observe(this, {
      childList: true,
      subtree: true,
      attributeFilter: [
        SPACE,
        FORMAT,
        GAMUT,
        SWATCH_VALUE,
        LABEL_INVALID,
        CHANNEL,
        ITEM_VALUE,
        "disabled",
        "readonly",
        "value",
      ],
    });
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });

    const area = this.querySelector(slot("area"));
    if (area) {
      if (!area.hasAttribute("data-draggable")) {
        area.setAttribute("data-draggable", "false");
        this.#undraggable = area;
      }
      // also covers a picker that opens in a popover, where a theme change went unseen
      const sizes = new ResizeObserver(() => {
        this.#follow();
        this.#paint();
      });
      sizes.observe(area);
      signal.addEventListener("abort", () => sizes.disconnect(), { once: true });
    }
  }

  protected teardown(): void {
    this.#release(false);
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#painted = "";
    this.removeAttribute(STATE);
    for (const name of [PUBLISHED, PROBE]) this.style.removeProperty(name);
    for (const element of this.#disabled) (element as HTMLInputElement).disabled = false;
    for (const element of this.#readOnly) (element as HTMLInputElement).readOnly = false;
    for (const button of this.#revealed) button.hidden = true;
    this.#undraggable?.removeAttribute("data-draggable");
    this.#undraggable = null;
    this.#disabled.clear();
    this.#readOnly.clear();
    this.#revealed.clear();
    this.#known = null;
  }

  /** The last valid value: a color, a `var()`, or an empty string. */
  get value(): string {
    return this.#text;
  }

  /**
   * Any CSS color or the name of a swatch, written in the format. Fires no event, like
   * `input.value`, and ignores text that isn't a color.
   */
  set value(value: string) {
    const field = this.#field;
    if (!field) return;
    const reading = this.#resolve(value);
    if (!reading && value.trim()) return;
    field.value = reading?.text ?? "";
    this.#accept(reading);
    this.#committed = field.value;
    this.#draw();
  }

  // --- Reading the markup ---

  get #field(): HTMLInputElement | null {
    return this.querySelector<HTMLInputElement>(`input${slot("input")}`);
  }

  /** Whether nobody can change the value now. */
  #locked(field: HTMLInputElement | null): boolean {
    return !field || field.readOnly || field.matches(":disabled");
  }

  #warn(key: string, message: string): void {
    if (this.#warned.has(key)) return;
    this.#warned.add(key);
    console.warn(`[ui-color-picker] ${message}`, this);
  }

  #readSettings(): Settings {
    const pick = <T extends string>(name: string, allowed: readonly string[], fallback: T): T => {
      const value = this.getAttribute(name);
      if (!value) return fallback;
      if (allowed.includes(value)) return value as T;
      this.#warn(`${name}=${value}`, `${name} can't be "${value}", so it is "${fallback}".`);
      return fallback;
    };
    const space = pick<ColorSpace>(SPACE, Object.keys(CHANNELS), "oklch");
    const format = pick<ColorFormat>(FORMAT, FORMATS, space === "hsv" ? "hex" : space);
    const gamut = pick<ColorGamut>(GAMUT, GAMUTS, "srgb");
    if (gamut !== "srgb" && (space !== "oklch" || format !== "oklch")) {
      const reason = space === "oklch" ? `The ${format} format` : `The ${space} space`;
      this.#warn(`${gamut} ${space} ${format}`, `${reason} ends at sRGB, so the gamut is sRGB.`);
      return { space, format, gamut: "srgb" };
    }
    return { space, format, gamut };
  }

  /** The channel a part names, or null when it names none that fits. */
  #named(control: Element, withAlpha: boolean): number | null {
    const name = control.getAttribute(CHANNEL);
    if (!name) return null;
    const { space } = this.#settings;
    const index = name === "alpha" ? ALPHA : CHANNELS[space].indexOf(name);
    if (index >= 0 && (withAlpha || index !== ALPHA)) return index;
    this.#warn(`${space} ${name}`, `There is no "${name}" channel here for the ${space} space.`);
    return null;
  }

  #axes(): { x: number; y: number } {
    const defaults = DEFAULTS[this.#settings.space];
    const [across, up] = [slot("area-x"), slot("area-y")].map((s) => this.querySelector(s));
    const x = (across && this.#named(across, false)) ?? defaults.x;
    const named = up && this.#named(up, false);
    if (named !== null && named !== x) return { x, y: named };
    if (named !== null) {
      this.#warn(`axes ${x}`, "Both sides of the area edit the same channel, so the second moved.");
    }
    return { x, y: [defaults.y, 0, 1, 2].find((index) => index !== x)! };
  }

  /** The channel a control edits. */
  #channelOf(control: Element): number {
    if (control.matches(slot("area-x"))) return this.#axes().x;
    if (control.matches(slot("area-y"))) return this.#axes().y;
    return this.#named(control, true) ?? DEFAULTS[this.#settings.space].slider;
  }

  #stepOf(control: HTMLInputElement, index: number): number {
    const step = Number(control.step);
    if (step > 0 && !this.#stepped.has(control)) return step;
    const { space } = this.#settings;
    return space === "oklch" && index === 0 ? 0.01 : defaultStep(nameOf(space, index));
  }

  // --- Reading colors ---

  /**
   * @description What any CSS color is in OKLCH, by the browser's own reckoning. An unknown
   * variable, `currentcolor`, and `inherit` all pass `CSS.supports`, and all fail here.
   *
   * @param css - One CSS color.
   * @returns The color, or null when it isn't one.
   * @private
   */
  #measure(css: string): Color | null {
    const literal = readOklch(css);
    if (literal) return literal;
    // WebKit gives the root's own text color for `currentcolor`, which means nothing in a form
    if (/currentcolor/i.test(css) || !CSS.supports("color", css)) return null;
    const standing = this.style.getPropertyValue(PROBE);
    const styles = getComputedStyle(this);
    this.style.transition = "none";
    this.style.setProperty(PROBE, `oklch(from ${css} l c h / alpha)`);
    const color = readOklch(styles.getPropertyValue(PROBE));
    if (standing) this.style.setProperty(PROBE, standing);
    else this.style.removeProperty(PROBE);
    // settle on what stands before transitions are back, or this would look like a theme change
    styles.getPropertyValue(PROBE);
    this.style.removeProperty("transition");
    return color && snapToBytes(color);
  }

  /** The Swatches list's items and the presets' and items' own swatches. */
  #items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('[data-autocomplete-slot~="item"]')];
  }

  #itemName(item: HTMLElement): string {
    return (item.getAttribute("data-autocomplete-value") ?? item.textContent ?? "").trim();
  }

  #itemColor(item: HTMLElement): string {
    return item.getAttribute(ITEM_VALUE) ?? `var(--color-${this.#itemName(item)})`;
  }

  /** The color of the swatch with this name. */
  #swatchNamed(name: string): string | null {
    const wanted = name.toLowerCase();
    const item = this.#items().find((item) => this.#itemName(item).toLowerCase() === wanted);
    return item ? this.#itemColor(item) : null;
  }

  /**
   * @description Reads text as a value: a swatch's name first, then any CSS color.
   *
   * @param text - What the user typed or picked.
   * @returns The value to store and its color, or null when it isn't a color.
   * @private
   */
  #resolve(text: string): Reading | null {
    const typed = text.trim();
    if (!typed) return null;
    const css = this.#swatchNamed(typed) ?? typed;
    const color = this.#measure(css);
    if (!color) return null;
    const { format, gamut } = this.#settings;
    const isLiteral = readOklch(css) !== null;
    if (/var\(/i.test(css) && this.getAttribute(SWATCH_VALUE) !== "color") {
      return { text: css, color, live: true, isLiteral };
    }
    if (WRITTEN[format].test(css) && inGamut(color, gamut)) {
      return { text: css, color, live: false, isLiteral };
    }
    const inside = toGamut(color, gamut);
    return { text: formatColor(inside, format), color: inside, live: false, isLiteral };
  }

  /** Takes in what the field holds now, valid or not, without writing to it. */
  #read(): void {
    const field = this.#field;
    this.#known = field;
    const typed = field?.value.trim() ?? "";
    const reading = this.#resolve(typed);
    if (reading || !typed) this.#accept(reading);
    this.#validate(Boolean(typed) && !reading);
    this.#draw();
  }

  /** A fresh start from the field: at setup, and after a reset. */
  #load(): void {
    const field = this.#field;
    this.#text = "";
    this.#live = false;
    this.#initial = field?.type === "hidden" && !this.#initial ? field.value : this.#initial;
    this.#committed = field?.value ?? "";
    this.#read();
    // a color stays as the page wrote it until an edit, for `value` too
    const color = this.#text && !this.#live && field ? this.#measure(field.value.trim()) : null;
    if (field && color && inGamut(color, this.#settings.gamut)) this.#text = field.value.trim();
  }

  /** Makes a reading the current color. Nothing starts over from black, on the hue it had. */
  #accept(reading: Reading | null): void {
    this.#validate(false);
    this.#text = reading?.text ?? "";
    this.#live = reading?.live ?? false;
    this.#loose = false;
    this.#aim = this.#adopt(
      reading?.color ?? { space: "oklch", channels: [0, 0, 0], alpha: 1 },
      reading?.isLiteral,
    );
    // stays in place for as long as the variable does, so its transition reports a theme change
    if (this.#live) this.style.setProperty(PROBE, `oklch(from ${this.#text} l c h / alpha)`);
    else this.style.removeProperty(PROBE);
  }

  /**
   * @description An OKLCH color in the picker's space. What the color can't say, the picker still
   * knows: the hue of a gray, and the saturation of black.
   *
   * @param color - In OKLCH.
   * @param isLiteral - Whether its text names the hue, even of a gray.
   * @returns The color in the current space.
   * @private
   */
  #adopt(color: Color, isLiteral = false): Color {
    const { space } = this.#settings;
    const next = convertColor(space === "oklch" ? color : toGamut(color, "srgb"), space);
    const last = this.#aim.space === space ? this.#aim.channels : null;
    if (space === "oklch") {
      if (next.channels[1] === 0 && last && !isLiteral) next.channels[2] = last[2];
      return next;
    }
    // the way through OKLCH turns 50 into 50.004
    const near = space === "srgb" ? 0.1 : 0.03;
    next.channels = next.channels.map((value) =>
      Math.abs(value - Math.round(value)) < near ? Math.round(value) : value,
    ) as Color["channels"];
    if (space === "srgb" || !last) return next;
    const [, saturation, top] = next.channels;
    const isEnd = top === 0 || (space === "hsl" && top === 100);
    if (isEnd) next.channels[1] = last[1];
    if (isEnd || saturation === 0) next.channels[0] = last[0];
    return next;
  }

  /** Reads a variable's color again. */
  #follow(): void {
    if (!this.#live || this.#drag) return;
    const color = this.#measure(this.#text);
    if (!color) return;
    this.#aim = this.#adopt(color);
    this.#draw();
  }

  /** The color that counts: the chosen one, inside the gamut. */
  get #shown(): Color {
    return toGamut(this.#aim, this.#settings.gamut);
  }

  #validate(isInvalid: boolean): void {
    const message = isInvalid
      ? this.getAttribute(LABEL_INVALID) || "Enter a CSS color, such as #0ea5e9."
      : "";
    const field = this.#field;
    if (field && (field.validity.customError || message)) field.setCustomValidity(message);
  }

  // --- Changing the value ---

  #emit(field: HTMLInputElement, type: "input" | "change"): void {
    const before = this.#emitting;
    this.#emitting = true;
    field.dispatchEvent(new Event(type, { bubbles: true, composed: type === "input" }));
    this.#emitting = before;
  }

  /**
   * @description Moves channels to new values, writes the field, and fires `input` if the value is
   * new. Commit it with `#settle`.
   *
   * @param changes - Pairs of a channel's index and its value.
   * @param active - The control being dragged, which keeps its own thumb.
   * @private
   */
  #edit(changes: ReadonlyArray<readonly [number, number]>, active?: HTMLInputElement): void {
    const field = this.#field;
    if (!field) return;
    const { space, format } = this.#settings;
    const before = this.#shown;
    const isEmpty = !this.#text;
    this.#aim = withChannels(
      this.#aim,
      changes.map(([index, value]) => [index, clamp(value, 0, limit(space, index))]),
    );
    this.#loose = space === "oklch" && changes.some(([index]) => index === 1);
    const shown = this.#shown;
    const isSameColor =
      shown.alpha === before.alpha &&
      shown.channels.every((value, index) => value === before.channels[index]);
    if (isEmpty || !isSameColor) {
      this.#text = formatColor(shown, format);
      this.#live = false;
      this.style.removeProperty(PROBE);
      this.#validate(false);
    }
    this.#draw(active);
    if (field.value === this.#text || !this.#text) return;
    field.value = this.#text;
    this.#emit(field, "input");
  }

  /** The end of a gesture: the thumb goes to the color it chose, and `change` fires if it is new. */
  #settle(): void {
    if (this.#loose) this.#aim = this.#shown;
    this.#loose = false;
    this.#draw();
    const field = this.#field;
    if (!field || field.value === this.#committed) return;
    this.#committed = field.value;
    this.#emit(field, "change");
  }

  /** Takes a color from a preset or the screen, as one edit. */
  #pick(css: string): void {
    const field = this.#field;
    if (!field || this.#locked(field)) return;
    const reading = this.#resolve(css);
    if (!reading) {
      this.#warn(`preset ${css}`, `"${css}" isn't a CSS color or the name of a swatch.`);
      return;
    }
    const isNew = field.value !== reading.text;
    field.value = reading.text;
    this.#accept(reading);
    if (isNew) this.#emit(field, "input");
    this.#settle();
  }

  // --- Events ---

  /** The control an event is on, one of the four kinds that edit a channel. */
  #controlAt(event: Event): HTMLInputElement | null {
    const { target } = event;
    return target instanceof HTMLInputElement && target.matches(CONTROLS) ? target : null;
  }

  /**
   * Keeps a channel's own events inside: "259" from the hue slider is not a color. Stopped at the
   * root's child, so listeners on the control and around it still hear it, and one on the root
   * never does, whenever it was added.
   */
  #contain(event: Event, control: Element): void {
    let edge = control;
    while (edge.parentElement && edge.parentElement !== this) edge = edge.parentElement;
    edge.addEventListener(
      event.type,
      (seen) => {
        if (seen === event) seen.stopPropagation();
      },
      { once: true },
    );
  }

  #onInput(event: Event): void {
    if (this.#emitting) return;
    if (event.target === this.#field) {
      this.#read();
      return;
    }
    const control = this.#controlAt(event);
    if (!control) return;
    this.#contain(event, control);
    if (this.#locked(this.#field)) {
      this.#draw();
      return;
    }
    if (control.type === "number") {
      // typing waits for `change`; the spin buttons and arrow keys don't
      if (event instanceof InputEvent && event.inputType) {
        this.#typing = control;
        return;
      }
      if (Number.isNaN(control.valueAsNumber)) return;
    }
    this.#edit([[this.#channelOf(control), control.valueAsNumber]], control);
  }

  #onChange(event: Event): void {
    if (this.#emitting) return;
    const field = this.#field;
    if (field && event.target === field) {
      this.#onFieldChange(event, field);
      return;
    }
    const control = this.#controlAt(event);
    if (!control) return;
    this.#contain(event, control);
    this.#typing = null;
    if (control.type === "number" && !this.#locked(field)) {
      const value = control.valueAsNumber;
      const index = this.#channelOf(control);
      // the field shows a rounded number: leaving it alone changes nothing
      if (!Number.isNaN(value) && control.value !== this.#asText(control, index)) {
        this.#edit([[index, value]], control);
      }
    }
    this.#settle();
  }

  /** The typed or picked text becomes the value, in the format, before the page hears of it. */
  #onFieldChange(event: Event, field: HTMLInputElement): void {
    const typed = field.value;
    const reading = this.#resolve(typed);
    if (!reading && typed.trim()) {
      this.#validate(true);
      return;
    }
    const text = reading?.text ?? "";
    if (text !== typed) field.value = text;
    this.#accept(reading);
    this.#committed = text;
    this.#draw();
    // autocomplete fires only `change` when a swatch is picked
    if (text !== typed || !event.isTrusted) this.#emit(field, "input");
  }

  /** Escape puts back the last value, once the list is closed. With nothing to put back, it passes. */
  #onEscape(event: KeyboardEvent): void {
    const field = this.#field;
    if (event.key !== "Escape" || !field || event.target !== field || event.isComposing) return;
    if (field.getAttribute("aria-expanded") === "true" || field.value === this.#committed) return;
    if (this.#locked(field)) return;
    event.preventDefault();
    event.stopPropagation();
    field.value = this.#committed;
    this.#read();
    this.#emit(field, "input");
  }

  #onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const control = this.#controlAt(event);
    if (!control || control.matches(":disabled")) return;
    const { key } = event;
    const isRange = control.type === "range";
    const isStep = key.startsWith("Arrow");
    if (!isStep && !(isRange && /^(?:Page(?:Up|Down)|Home|End)$/.test(key))) return;
    if (this.#locked(this.#field)) {
      if (isRange) event.preventDefault();
      return;
    }
    const isArea = control.matches(`${slot("area-x")}, ${slot("area-y")}`);
    // a plain key on a slider or a number input is the browser's
    if (!isArea && !(isStep && event.shiftKey)) return;
    const isSideways = key === "ArrowLeft" || key === "ArrowRight";
    if (!isRange && isSideways) return;

    event.preventDefault();
    const isRtl = getComputedStyle(this).direction === "rtl";
    const isUp = ["ArrowUp", "PageUp", "End", isRtl ? "ArrowLeft" : "ArrowRight"].includes(key);
    const target =
      (isArea &&
        this.querySelector<HTMLInputElement>(
          slot(isSideways || key === "Home" || key === "End" ? "area-x" : "area-y"),
        )) ||
      control;
    if (target !== control) target.focus({ preventScroll: true });
    const index = this.#channelOf(target);
    const max = limit(this.#settings.space, index);
    let value = target.valueAsNumber || 0;
    if (key === "Home" || key === "End") value = isUp ? max : 0;
    else {
      const step = isStep ? this.#stepOf(target, index) * (event.shiftKey ? 10 : 1) : max / 10;
      value = round(value + (isUp ? step : -step), 6);
    }
    this.#typing = null;
    this.#edit([[index, value]]);
    this.#settle();
  }

  /** The area is one tab stop: the axis last used. */
  #onFocusin(event: FocusEvent): void {
    const area = [slot("area-x"), slot("area-y")].map((s) =>
      this.querySelector<HTMLInputElement>(s),
    );
    if (!area.some((input) => input === event.target)) return;
    for (const input of area) if (input) input.tabIndex = input === event.target ? 0 : -1;
  }

  #onClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const preset = event.target.closest<HTMLButtonElement>(slot("preset"));
    if (preset) this.#pick(preset.value);
    else if (event.target.closest(slot("eye-dropper"))) void this.#dropEye();
  }

  async #dropEye(): Promise<void> {
    const { EyeDropper } = window as {
      EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
    };
    if (!EyeDropper || this.#locked(this.#field)) return;
    try {
      const { sRGBHex } = await new EyeDropper().open();
      if (this.isConnected) this.#pick(sRGBHex);
    } catch {
      // Escape: the color stays
    }
  }

  #onMutation(records: MutationRecord[]): void {
    const field = this.#field;
    const before = this.#settings;
    this.#settings = this.#readSettings();
    const { space, format, gamut } = this.#settings;
    this.#presets.clear();
    if (field !== this.#known) {
      this.#load();
      return;
    }
    if (records.some((record) => record.target === field && record.attributeName === "value")) {
      // a hidden input's value is its attribute, and we wrote it
      if (field && field.value !== this.#text) this.#read();
    }
    if (space !== before.space) {
      const shown = toGamut(this.#aim, before.gamut);
      this.#aim = this.#adopt(convertColor(toGamut(shown, "srgb"), "oklch"));
      if (space === "oklch" || before.space === "oklch") this.#loose = false;
    }
    const isText = Boolean(field && this.#text && !this.#live && !field.validity.customError);
    if (field && isText && (format !== before.format || !inGamut(this.#aim, gamut))) {
      const wasCommitted = field.value === this.#committed;
      this.#aim = this.#shown;
      this.#text = formatColor(this.#aim, format);
      field.value = this.#text;
      if (wasCommitted) this.#committed = this.#text;
    }
    if (field?.validity.customError) this.#validate(true);
    this.#draw();
  }

  // --- The area ---

  /** Where a point is on the area: 0 to 1 from the start, and 0 to 1 from the bottom. */
  #locate(area: HTMLElement, event: PointerEvent): [number, number] {
    const box = area.getBoundingClientRect();
    const scale = box.width / (area.offsetWidth || 1) || 1;
    const x = (event.clientX - box.left) / scale - area.clientLeft;
    const y = (event.clientY - box.top) / scale - area.clientTop;
    const across = x / (area.clientWidth || 1);
    const isRtl = getComputedStyle(area).direction === "rtl";
    return [isRtl ? 1 - across : across, 1 - y / (area.clientHeight || 1)];
  }

  #onPress(event: PointerEvent): void {
    if (!(event.target instanceof Element)) return;
    const area = event.target.closest<HTMLElement>(slot("area"));
    if (!area || !event.isPrimary || event.button !== 0 || event.ctrlKey || this.#drag) return;
    const across = area.querySelector<HTMLInputElement>(slot("area-x"));
    // the text field commits first, as focus leaves it
    across?.focus({ preventScroll: true });
    if (this.#locked(this.#field)) return;

    const { x, y } = this.#axes();
    const { space } = this.#settings;
    const shown = this.#shown;
    const [atX, atY] = this.#locate(area, event);
    const thumb = area.querySelector<HTMLElement>(slot("thumb"));
    const reach = (thumb?.offsetWidth ?? 0) / 2;
    const offX = channel(shown, x) / limit(space, x) - atX;
    const offY = channel(shown, y) / limit(space, y) - atY;
    const isOnThumb =
      Boolean(this.#text) && Math.hypot(offX * area.clientWidth, offY * area.clientHeight) <= reach;

    const controller = new AbortController();
    this.#drag = {
      pointerId: event.pointerId,
      offset: isOnThumb ? [offX, offY] : [0, 0],
      controller,
    };
    const { signal } = controller;
    const isMine = (seen: PointerEvent) => seen.pointerId === event.pointerId;
    document.addEventListener("pointermove", (moved) => isMine(moved) && this.#move(area, moved), {
      signal,
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      document.addEventListener(type, (up) => isMine(up) && this.#release(true), { signal });
    }
    // a long press on a touch screen isn't asking for a menu
    area.addEventListener("contextmenu", (menu) => menu.preventDefault(), { signal });
    try {
      area.setPointerCapture(event.pointerId);
    } catch {
      // the pointer is already gone, or a script made the event
    }
    if (isOnThumb) this.#draw();
    else this.#move(area, event);
  }

  #move(area: HTMLElement, event: PointerEvent): void {
    const drag = this.#drag;
    if (!drag) return;
    if (this.#locked(this.#field)) {
      this.#release(true);
      return;
    }
    const { space } = this.#settings;
    const { x, y } = this.#axes();
    const at = this.#locate(area, event);
    // a tenth of a step: finer than a pixel, and short to read
    const value = (index: number, part: number) => {
      const max = limit(space, index);
      return round(clamp(part, 0, 1) * max, max <= 1 ? (index === 1 ? 4 : 3) : 1);
    };
    this.#edit([
      [x, value(x, at[0] + drag.offset[0])],
      [y, value(y, at[1] + drag.offset[1])],
    ]);
  }

  #release(isCommit: boolean): void {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    drag.controller.abort();
    if (isCommit) this.#settle();
  }

  // --- Drawing ---

  /** Brings every part in line with the color. `active` is being dragged, and is left alone. */
  #draw(active?: HTMLInputElement): void {
    const field = this.#field;
    const { space } = this.#settings;
    const shown = this.#shown;
    const isPast = this.#loose && shown !== this.#aim;

    const states = ["ready"];
    if (this.#drag) states.push("dragging");
    if (isPast) states.push("out-of-gamut");
    if (!this.#text) states.push("empty");
    setAttribute(this, STATE, states.join(" "));
    const published = this.#text || "transparent";
    if (this.style.getPropertyValue(PUBLISHED) !== published) {
      this.style.setProperty(PUBLISHED, published);
    }

    for (const control of this.querySelectorAll<HTMLInputElement>(CONTROLS)) {
      const index = this.#channelOf(control);
      setAttribute(control, "min", "0");
      setAttribute(control, "max", String(limit(space, index)));
      if (!control.hasAttribute("step")) this.#stepped.add(control);
      if (this.#stepped.has(control)) {
        setAttribute(control, "step", String(this.#stepOf(control, index)));
      }
      this.#mirror(control, field);
      if (control === active || control === this.#typing) continue;
      const text = this.#asText(control, index);
      if (control.value !== text) control.value = text;
    }
    this.#describe(shown);
    this.#drawArea(isPast ? this.#aim : shown);
    this.#drawTracks();
    this.#drawSwatches(field);
  }

  /** A channel as its control holds it. A number input takes only whole steps, or it is invalid. */
  #asText(control: HTMLInputElement, index: number): string {
    const value = channel(this.#shown, index);
    if (control.type === "range") return String(round(value, 4));
    const step = Number(control.step);
    if (!(step > 0)) return String(round(value, 4));
    return String(
      round(Math.round(value / step) * step, step.toString().split(".")[1]?.length ?? 0),
    );
  }

  /** The field's own `disabled` and `readonly`, on a part. A fieldset needs no help. */
  #mirror(part: HTMLInputElement | HTMLButtonElement, field: HTMLInputElement | null): void {
    const set = (on: boolean, name: "disabled" | "readOnly", mine: Set<Element>) => {
      const element = part as HTMLInputElement;
      if (on && !element[name]) {
        element[name] = true;
        mine.add(element);
      } else if (!on && mine.delete(element)) element[name] = false;
    };
    const isButton = part instanceof HTMLButtonElement;
    const isReadOnly = field?.readOnly ?? false;
    set((field?.disabled ?? true) || (isButton && isReadOnly), "disabled", this.#disabled);
    if (isButton) return;
    if (part.type === "number") set(isReadOnly, "readOnly", this.#readOnly);
    else if (isReadOnly) setAttribute(part, "aria-readonly", "true");
    else part.removeAttribute("aria-readonly");
  }

  /** What a screen reader says for each range: its own channel, and in the area the other's too. */
  #describe(shown: Color): void {
    const { space } = this.#settings;
    const [across, up] = [slot("area-x"), slot("area-y")].map((s) =>
      this.querySelector<HTMLInputElement>(s),
    );
    for (const range of this.querySelectorAll<HTMLInputElement>(RANGES)) {
      const index = this.#channelOf(range);
      let text = spoken(space, index, channel(shown, index));
      const other = range === across ? up : range === up ? across : null;
      if (other) {
        const second = this.#channelOf(other);
        text += `, ${`${labelOf(other)} ${spoken(space, second, channel(shown, second))}`.trim()}`;
      }
      setAttribute(range, "aria-valuetext", text);
    }
    // one tab stop, until focus says which
    if (up && !up.hasAttribute("tabindex")) up.tabIndex = -1;
  }

  #drawArea(at: Color): void {
    const { space, gamut } = this.#settings;
    const { x, y } = this.#axes();
    const thumb = this.querySelector<HTMLElement>(slot("thumb"));
    thumb?.style.setProperty("--_color-picker-x", String(channel(at, x) / limit(space, x)));
    thumb?.style.setProperty("--_color-picker-y", String(channel(at, y) / limit(space, y)));
    const key = [space, gamut, x, y, channel(this.#aim, 3 - x - y)].join(" ");
    if (this.#painted.startsWith(`${key} `) || this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.#paint();
    });
  }

  /** Paints the canvas, if anything it shows has changed. */
  #paint(): void {
    const canvas = this.querySelector<HTMLCanvasElement>(`canvas${slot("canvas")}`);
    if (!canvas?.clientWidth) return;
    const { space, gamut } = this.#settings;
    const { x, y } = this.#axes();
    const width = Math.min(MAX_CANVAS, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round((width * canvas.clientHeight) / canvas.clientWidth));
    const key = [space, gamut, x, y, channel(this.#aim, 3 - x - y), width, height].join(" ");
    if (key === this.#painted) return;
    // a canvas keeps the color space it starts with, so it starts with the wide one
    const context =
      canvas.getContext("2d", { colorSpace: "display-p3" }) ?? canvas.getContext("2d");
    if (!context) return;
    const isWide = context.getContextAttributes?.().colorSpace === "display-p3";
    const output = gamut !== "srgb" && isWide ? "p3" : "srgb";
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const image = context.createImageData(
      width,
      height,
      output === "p3" ? { colorSpace: "display-p3" } : undefined,
    );
    paintArea(image.data, width, height, { space, x, y, color: this.#aim, gamut, output });
    context.putImageData(image, 0, 0);
    this.#painted = key;
  }

  /** The gradient of a slider that isn't hue or opacity, which the stylesheet draws. */
  #drawTracks(): void {
    const { space, gamut } = this.#settings;
    for (const slider of this.querySelectorAll<HTMLInputElement>(slot("slider"))) {
      const index = this.#channelOf(slider);
      const name = nameOf(space, index);
      const authored = slider.getAttribute(CHANNEL);
      if (index === ALPHA || (name === "hue" && (!authored || authored === "hue"))) {
        slider.style.removeProperty("--_color-picker-stops");
        continue;
      }
      const max = limit(space, index);
      const stops = Array.from({ length: STOPS + 1 }, (_, i) => {
        const color = withChannels({ ...this.#aim, alpha: 1 }, [[index, (i / STOPS) * max]]);
        return formatColor(toGamut(color, gamut), "oklch");
      });
      const text = `in oklab, ${stops[0]} var(--_color-picker-inset), ${stops
        .slice(1, -1)
        .join(", ")}, ${stops.at(-1)} calc(100% - var(--_color-picker-inset))`;
      if (slider.style.getPropertyValue("--_color-picker-stops") !== text) {
        slider.style.setProperty("--_color-picker-stops", text);
      }
    }
  }

  /** The swatches in the list and the presets, and the buttons' states. */
  #drawSwatches(field: HTMLInputElement | null): void {
    const color = (host: Element, css: string) => {
      const swatch = host.querySelector<HTMLElement>(slot("swatch"));
      if (swatch && swatch.style.getPropertyValue("--_color-picker-swatch") !== css) {
        swatch.style.setProperty("--_color-picker-swatch", css);
      }
    };
    for (const item of this.#items()) color(item, this.#itemColor(item));

    const current = this.#text && !this.#live ? convertColor(this.#shown, "oklch") : null;
    for (const preset of this.querySelectorAll<HTMLButtonElement>(slot("preset"))) {
      const css = this.#swatchNamed(preset.value) ?? preset.value;
      color(preset, css);
      const isVariable = /var\(/i.test(css) && this.getAttribute(SWATCH_VALUE) !== "color";
      let isPressed = isVariable && css === this.#text;
      if (!isVariable && current) {
        if (!this.#presets.has(css)) this.#presets.set(css, this.#measure(css));
        const own = this.#presets.get(css);
        isPressed = Boolean(own && isSame(toGamut(own, this.#settings.gamut), current));
      }
      setAttribute(preset, "aria-pressed", String(isPressed));
      this.#mirror(preset, field);
    }

    for (const dropper of this.querySelectorAll<HTMLButtonElement>(slot("eye-dropper"))) {
      this.#mirror(dropper, field);
      if (dropper.hidden && "EyeDropper" in window && !this.#revealed.has(dropper)) {
        dropper.hidden = false;
        this.#revealed.add(dropper);
      }
    }
  }
}

defineZazzElement("ui-color-picker", UiColorPicker);

export { UiColorPicker };
