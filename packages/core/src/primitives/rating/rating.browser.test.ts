"use strict";

/**
 * @fileoverview The rating: a fieldset of native radios that fills up to the checked or hovered
 * star, in whole or half steps, and a meter that draws the same icons for any fraction.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, server, userEvent } from "vite-plus/test/browser/context";
import {
  frame,
  lengthPx,
  mount,
  parkPointer,
  scale,
  style,
  tabTo,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const held = commands as unknown as { emulateTouch(enabled: boolean): Promise<void> };

/** A radio per value, `checked` on one, and whatever follows each. */
const radios = (
  values: readonly string[],
  checked?: string,
  extra = "",
  after: (value: string) => string = () => "",
) =>
  values
    .map(
      (value) =>
        `<input type="radio" name="score" value="${value}" aria-label="${value} stars" ${extra} ${value === checked ? "checked" : ""} />${after(value)}`,
    )
    .join("");
const WHOLE = ["1", "2", "3", "4", "5"];
const HALVES = ["0.5", "1", "1.5", "2", "2.5", "3", "3.5", "4", "4.5", "5"];
const CLEAR = `<input type="radio" name="score" value="" aria-label="No rating" data-rating-slot="clear" />`;

const stars = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLInputElement>("input")].filter(
    (input) => input.dataset.ratingSlot !== "clear",
  );
/** One digit per radio: 1 where its fill shows. */
const filled = (root: ParentNode) =>
  stars(root)
    .map((star) => style(star, "opacity", "::after"))
    .join("");
const captions = (root: ParentNode) =>
  [...root.querySelectorAll('[data-rating-slot="caption"]')]
    .filter((caption) => style(caption, "display") !== "none")
    .map((caption) => caption.textContent);
const box = (el: Element) => el.getBoundingClientRect();

describe("rating", () => {
  useKit();
  useCss(`*, ::before, ::after { transition: none !important; }`);
  beforeEach(parkPointer);

  it("fills the checked star and every one before it", () => {
    expect(filled(mount(`<fieldset data-ui="rating">${radios(WHOLE, "3")}</fieldset>`))).toBe(
      "11100",
    );
    expect(filled(mount(`<fieldset data-ui="rating">${radios(WHOLE)}</fieldset>`))).toBe("00000");
  });

  it("previews the hovered star, below the score and above it, and then shows the score again", async () => {
    const root = mount(`<fieldset data-ui="rating">${radios(WHOLE, "3")}</fieldset>`);
    await userEvent.hover(stars(root)[0]);
    expect(filled(root)).toBe("10000");
    await userEvent.hover(stars(root)[4]);
    expect(filled(root)).toBe("11111");
    await parkPointer();
    expect(filled(root)).toBe("11100");
  });

  it("leaves no gap between stars, where the preview would drop out", () => {
    const row = stars(mount(`<fieldset data-ui="rating">${radios(WHOLE)}</fieldset>`)).map(box);
    for (let i = 1; i < row.length; i++) expect(row[i].left).toBeCloseTo(row[i - 1].right, 1);
  });

  it("previews nothing while disabled", async () => {
    const root = mount(
      `<fieldset data-ui="rating" disabled>${radios(WHOLE, "3", "", (v) => `<span data-rating-slot="caption">${v}</span>`)}</fieldset>`,
    );
    await userEvent.hover(stars(root)[4]);
    expect(stars(root)[4].matches(":hover")).toBe(true);
    expect(filled(root)).toBe("11100");
    expect(captions(root)).toEqual(["3"]);
    expect(style(stars(root)[4], "opacity")).toBe("0.5");
  });

  it("checks the next star on Right arrow, with one bubbling change event", async () => {
    const root = mount(`<fieldset data-ui="rating">${radios(WHOLE, "3")}</fieldset>`);
    const values: string[] = [];
    root.addEventListener("change", (event) =>
      values.push((event.target as HTMLInputElement).value),
    );
    stars(root)[2].focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(values).toEqual(["4"]);
    expect(filled(root)).toBe("11110");
  });

  it("blocks an empty required rating, shows the field's error, and clears it on a choice", async () => {
    const form = mount(
      `<form><div data-ui="field"><fieldset data-ui="rating">` +
        `<legend data-field-slot="label">Overall</legend>${radios(WHOLE, undefined, "required")}</fieldset>` +
        `<div data-field-slot="description"><span data-field-slot="hint">h</span><span data-field-slot="error">e</span></div>` +
        `</div><button>Send</button></form>`,
    ) as HTMLFormElement;
    let submits = 0;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submits++;
    });
    const error = form.querySelector('[data-field-slot="error"]')!;
    const outline = () => style(stars(form)[4], "background-color", "::before");
    const resting = outline();
    expect(style(error, "visibility")).toBe("hidden");

    await userEvent.click(form.querySelector("button")!);
    await frame();
    expect(submits).toBe(0);
    expect(style(error, "visibility")).toBe("visible");
    expect(outline()).not.toBe(resting);
    expect(outline()).toBe(style(form.querySelector("legend")!, "color"));

    await userEvent.click(stars(form)[3]);
    await frame();
    expect(style(error, "visibility")).toBe("hidden");
    expect(outline()).toBe(resting);
    form.requestSubmit();
    expect(submits).toBe(1);
  });

  it("returns to the authored score on reset, and submits nothing until there is one", async () => {
    const form = mount(
      `<form><fieldset data-ui="rating">${radios(WHOLE, "2")}</fieldset></form>`,
    ) as HTMLFormElement;
    await userEvent.click(stars(form)[4]);
    expect(new FormData(form).get("score")).toBe("5");
    form.reset();
    await parkPointer();
    expect(new FormData(form).get("score")).toBe("2");
    expect(filled(form)).toBe("11000");
    stars(form)[1].checked = false;
    expect(new FormData(form).has("score")).toBe(false);
  });

  it("keeps its star's half of the icon in half steps, mirrored in RTL", async () => {
    const root = mount(
      `<fieldset data-ui="rating" data-rating-step="0.5">${radios(HALVES)}</fieldset>`,
    );
    await userEvent.click(stars(root)[4]);
    await parkPointer();
    expect(new Set(stars(root).map((star) => star.checked && star.value))).toContain("2.5");
    expect(filled(root)).toBe("1111100000");
    const side = (i: number) => style(stars(root)[i], "mask-position", "::after").split(" ")[0];
    const width = () => style(stars(root)[4], "mask-size", "::after").split(" ")[0];
    expect(width()).toContain("200%");
    expect([side(4), side(5)]).toEqual(["0%", "100%"]);
    root.dir = "rtl";
    expect([side(4), side(5)]).toEqual(["100%", "0%"]);
    // the first half is on the right, so the filled half of the third star is its right one
    expect(box(stars(root)[4]).left).toBeGreaterThan(box(stars(root)[5]).left);
  });

  it("clears with an empty radio, which fills nothing and does not shift the halves", async () => {
    const form = mount(
      `<form><fieldset data-ui="rating" data-rating-step="0.5">${CLEAR}${radios(HALVES, "2.5")}</fieldset></form>`,
    ) as HTMLFormElement;
    const side = (i: number) => style(stars(form)[i], "mask-position", "::after").split(" ")[0];
    expect([side(0), side(1)]).toEqual(["0%", "100%"]);
    const clear = form.querySelector<HTMLInputElement>('[data-rating-slot="clear"]')!;
    expect(style(clear, "content", "::after")).toBe("none");
    await userEvent.hover(clear);
    expect(filled(form)).toBe("0000000000");
    await userEvent.click(clear);
    await parkPointer();
    expect(filled(form)).toBe("0000000000");
    expect(new FormData(form).getAll("score")).toEqual([""]);
  });

  it("does not fill the stars before a trailing clear radio", () => {
    const root = mount(
      `<fieldset data-ui="rating">${radios(WHOLE)}${CLEAR.replace("/>", "checked />")}</fieldset>`,
    );
    expect(filled(root)).toBe("00000");
  });

  it("shows one caption, for the hovered star or else the checked one", async () => {
    const root = mount(
      `<fieldset data-ui="rating">${radios(WHOLE, "4", "", (v) => `<span data-rating-slot="caption">c${v}</span>`)}</fieldset>`,
    );
    expect(captions(root)).toEqual(["c4"]);
    await userEvent.hover(stars(root)[1]);
    expect(captions(root)).toEqual(["c2"]);
    await parkPointer();
    expect(captions(root)).toEqual(["c4"]);
    // it follows the last star, so showing another never moves one
    expect(box(root.querySelectorAll("span")[3]).left).toBeGreaterThan(box(stars(root)[4]).right);
  });

  it("keeps every radio 24px square with a mouse, however small its icon or its container", () => {
    for (const attributes of [
      "",
      `data-rating-step="0.5"`,
      `style="--ui-rating-size: calc(var(--spacing) * 3)"`,
      `data-rating-step="0.5" style="--ui-rating-size: calc(var(--spacing) * 3)"`,
    ]) {
      const root = mount(
        `<fieldset data-ui="rating" ${attributes}>${CLEAR}${radios(HALVES)}</fieldset>`,
      );
      for (const input of root.querySelectorAll("input")) {
        expect(box(input).width, attributes).toBeGreaterThanOrEqual(23.99);
        expect(box(input).height, attributes).toBeGreaterThanOrEqual(23.99);
      }
    }
    const narrow = mount(
      `<div style="inline-size: 100px"><fieldset data-ui="rating">${radios(WHOLE)}</fieldset></div>`,
    );
    for (const star of stars(narrow)) expect(box(star).width).toBeCloseTo(24, 1);
  });

  it("takes a length for its size", () => {
    const height = (size: string) =>
      box(
        stars(
          mount(
            `<fieldset data-ui="rating" style="--ui-rating-size: ${size}">${radios(WHOLE)}</fieldset>`,
          ),
        )[0],
      ).height;
    expect(height("calc(var(--spacing) * 10)")).toBeCloseTo(scale(10), 1);
    expect(height("50px")).toBeCloseTo(50, 1);
  });

  it("rings the focused star", async () => {
    const root = mount(`<fieldset data-ui="rating">${radios(WHOLE, "3")}</fieldset>`);
    const star = stars(root)[2];
    const resting = style(star, "box-shadow");
    expect(style(star, "outline-width")).toBe("0px");
    await tabTo(star);
    expect(style(star, "box-shadow")).not.toBe(resting);
    expect(Number.parseFloat(style(star, "outline-width"))).toBeGreaterThan(0);
  });

  it("takes one pair of masks for whole, half, and shown ratings", () => {
    const solid = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='solid'/%3E")`;
    const outlined = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='outlined'/%3E")`;
    const root = mount(`<div>
      <fieldset data-ui="rating">${radios(WHOLE)}</fieldset>
      <fieldset data-ui="rating" data-rating-step="0.5">${radios(HALVES)}</fieldset>
      <meter data-ui="rating" max="5" value="4.2"></meter>
    </div>`);
    root.style.setProperty("--ui-rating-fill-mask", solid);
    root.style.setProperty("--ui-rating-outline-mask", outlined);
    for (const star of stars(root)) {
      expect(style(star, "mask-image", "::before")).toContain("outlined");
      expect(style(star, "mask-image", "::after")).toContain("solid");
    }
    const meter = style(root.querySelector("meter")!, "mask-image");
    expect(meter).toContain("solid");
    expect(meter).toContain("outlined");
  });

  it("keeps the default star's line the same width at every size", () => {
    const star = stars(mount(`<fieldset data-ui="rating">${radios(WHOLE)}</fieldset>`))[0];
    for (const pseudo of ["::before", "::after"] as const) {
      const mask = style(star, "mask-image", pseudo);
      expect(mask).toContain("stroke-width='1'");
      expect(mask).toContain("vector-effect='non-scaling-stroke'");
    }
  });

  it("gives way to a utility on a caption and a hook on the root", () => {
    const root = mount(
      `<fieldset data-ui="rating" data-rating-step="0.5" style="--ui-rating-size: calc(var(--spacing) * 12); --ui-rating-fill-color: rgb(1, 2, 3)">` +
        `<input type="radio" name="s" checked /><span data-rating-slot="caption" style="--text: rgb(4, 5, 6); --font-size: 30px">a</span></fieldset>`,
    );
    const star = stars(root)[0];
    expect(style(star, "background-color", "::after")).toBe("rgb(1, 2, 3)");
    expect(box(star).height).toBeCloseTo(scale(12), 1);
    const caption = root.querySelector("span")!;
    expect(style(caption, "color")).toBe("rgb(4, 5, 6)");
    expect(style(caption, "font-size")).toBe("30px");
  });
});

describe("rating meter", () => {
  useKit();

  /** Where the fill ends, in px, and which way it runs. */
  const fill = (meter: Element) => {
    const image = style(meter, "background-image");
    const stop = /([\d.]+)px/.exec(image);
    return { stop: Number(stop?.[1]), image };
  };
  // Safari before 27.3 has no typed attr(): the native bar draws the fill there
  const typed = CSS.supports("inline-size: calc(attr(value type(<number>), 0) * 1px)");

  it("draws one icon per point of max", () => {
    const root = mount(
      `<div><meter data-ui="rating" max="5" value="1"></meter><meter data-ui="rating" max="10" value="1"></meter></div>`,
    );
    const [five, ten] = [...root.children].map((meter) => box(meter).width);
    expect(five).toBeCloseTo(scale(7) * 5, 0);
    expect(ten).toBeCloseTo(scale(7) * 10, 0);
  });

  it.runIf(typed)("ends its fill at the value, counting a fraction across the icon alone", () => {
    const at = (value: string, max = 5) =>
      fill(mount(`<meter data-ui="rating" max="${max}" value="${value}"></meter>`)).stop;
    const [tile, icon, gap] = [scale(7), scale(6), scale(1)];
    expect(at("4.2")).toBeCloseTo(4 * tile + 0.2 * icon + gap / 2, 0);
    expect(at("2.5")).toBeCloseTo(2 * tile + 0.5 * icon + gap / 2, 0);
    expect(at("7.3", 10)).toBeCloseTo(7 * tile + 0.3 * icon + gap / 2, 0);
    expect(at("0")).toBeCloseTo(gap / 2, 0);
    // over max is full, not wider
    expect(at("9")).toBeCloseTo(lengthPx(`${5 * tile + gap / 2}px`), 0);
  });

  it.runIf(typed)("fills from the inline start", () => {
    const meter = mount(`<meter data-ui="rating" max="5" value="4.2"></meter>`);
    const ltr = fill(meter);
    meter.dir = "rtl";
    const rtl = fill(meter);
    expect(rtl.stop).toBeCloseTo(ltr.stop, 1);
    expect(ltr.image).not.toContain("to left");
    expect(rtl.image).toContain("to left");
  });
});

// Chromium only: the touch emulation is CDP's
describe.runIf(server.browser === "chromium")("rating on a touch screen", () => {
  useKit();
  beforeEach(() => held.emulateTouch(true));
  afterEach(() => held.emulateTouch(false));

  it("grows whole stars to 44px and half stars to 44px tall, 24px wide", async () => {
    const root = mount(`<div style="inline-size: 600px">
      <fieldset data-ui="rating">${CLEAR}${radios(WHOLE)}</fieldset>
      <fieldset data-ui="rating" data-rating-step="0.5">${radios(HALVES)}</fieldset>
    </div>`);
    await frame();
    expect(matchMedia("(hover: hover)").matches).toBe(false);
    const [whole, half] = [...root.children].map((row) => [...row.querySelectorAll("input")]);
    for (const input of whole) {
      expect(box(input).width).toBeGreaterThanOrEqual(43.99);
      expect(box(input).height).toBeGreaterThanOrEqual(43.99);
    }
    for (const input of half) {
      expect(box(input).width).toBeGreaterThanOrEqual(23.99);
      expect(box(input).height).toBeGreaterThanOrEqual(43.99);
    }
  });
});
