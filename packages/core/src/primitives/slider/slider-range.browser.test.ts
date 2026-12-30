"use strict";

/**
 * @fileoverview `<ui-slider>`: two range inputs on one track. The handles never cross (by
 * pointer, keyboard, script, or reset), a pair at one value parts either way, a press on the
 * track moves the nearest handle, and the fill runs between them, in both directions.
 */

import { describe, expect, it } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser/context";
import { frame, mount, style, useCss, useKit } from "../../../test/browser.ts";
import { drag, type DragSpec } from "../../../test/pointer.ts";
import "./slider.ts";

const held = commands as unknown as {
  emulateTouch(enabled: boolean): Promise<void>;
  mouseDown(): Promise<void>;
  mouseUp(): Promise<void>;
};

interface Options {
  start?: number;
  end?: number;
  /** Attributes for both inputs. */
  both?: string;
  startAttrs?: string;
  endAttrs?: string;
  dir?: string;
  tag?: string;
}

/** A 400px slider from 0 to 100, in a form. */
function range(options: Options = {}) {
  const { start = 20, end = 80, both = "", startAttrs = "", endAttrs = "" } = options;
  const { dir = "ltr", tag = "ui-slider" } = options;
  const form =
    mount(`<form dir="${dir}" style="box-sizing: content-box; inline-size: 400px; padding: 40px">
    <${tag} data-ui="slider" role="group" aria-label="Price" style="--ui-slider-track-h: 12px;
        --ui-slider-fill-bg: rgb(255 0 0); --ui-slider-track-bg: rgb(0 0 255)">
      <input type="range" data-slider-slot="start" name="min" value="${start}" aria-label="Lowest" ${both} ${startAttrs} />
      <input type="range" data-slider-slot="end" name="max" value="${end}" aria-label="Highest" ${both} ${endAttrs} />
    </${tag}>
  </form>`) as HTMLFormElement;
  const slider = form.firstElementChild as HTMLElement;
  const [low, high] = slider.querySelectorAll("input") as unknown as HTMLInputElement[];
  const events: string[] = [];
  for (const type of ["input", "change"]) {
    slider.addEventListener(type, (event) => {
      const input = event.target as HTMLInputElement;
      events.push(`${type} ${input.name} ${input.value}`);
    });
  }
  /** The viewport x of a value, at a handle's center. */
  const x = (value: number) => {
    const box = slider.getBoundingClientRect();
    const half = Number.parseFloat(getComputedStyle(slider, "::before").paddingInlineStart);
    const at = half + ((box.width - 2 * half) * value) / 100;
    return dir === "rtl" ? box.right - at : box.left + at;
  };
  const y = slider.getBoundingClientRect().top + slider.offsetHeight / 2;
  return {
    form,
    slider,
    low: low!,
    high: high!,
    events,
    values: () => [low!.value, high!.value],
    x,
    y,
    /** Presses at one value and drags to another. */
    drag: (from: number, to: number, spec: DragSpec = {}) =>
      drag(slider, { from: { x: x(from), y }, dx: x(to) - x(from), interval: 1, ...spec }),
  };
}

describe("two handles", () => {
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);

  it("lays both inputs on one full-width track, and submits both values", () => {
    const { form, slider, low, high } = range();
    const box = slider.getBoundingClientRect();
    expect(box.width).toBeCloseTo(400, 0);
    for (const input of [low, high]) {
      const own = input.getBoundingClientRect();
      expect([own.left, own.top, own.width]).toEqual([box.left, box.top, box.width]);
    }
    expect([...new FormData(form)]).toEqual([
      ["min", "20"],
      ["max", "80"],
    ]);
  });

  it("keeps the authored min and max on both inputs", async () => {
    const { low, high, drag } = range({ both: `min="0" max="100"` });
    await drag(20, 60);
    expect([low.min, low.max, high.min, high.max]).toEqual(["0", "100", "0", "100"]);
  });

  it("drags each handle, with input on the way and one change at the end", async () => {
    const { values, events, drag } = range();
    await drag(20, 40, { steps: 2 });
    expect(values()).toEqual(["40", "80"]);
    expect(events).toEqual(["input min 30", "input min 40", "change min 40"]);
    await drag(80, 60, { pointerType: "touch" });
    expect(values()).toEqual(["40", "60"]);
  });

  it("stops the dragged handle at the other one, in both directions", async () => {
    const { values, drag } = range();
    await drag(20, 95);
    expect(values()).toEqual(["80", "80"]);
    const other = range();
    await other.drag(80, 5);
    expect(other.values()).toEqual(["20", "20"]);
  });

  it.each(["mouse", "touch"] as const)(
    "parts a pair at one value in the direction of the drag, by %s",
    async (pointerType) => {
      for (const at of [50, 0, 100]) {
        if (at > 0) {
          const left = range({ start: at, end: at });
          await left.drag(at, at - 30, { pointerType });
          expect(left.values(), `left from ${at}`).toEqual([`${at - 30}`, `${at}`]);
        }
        if (at < 100) {
          const right = range({ start: at, end: at });
          await right.drag(at, at + 30, { pointerType });
          expect(right.values(), `right from ${at}`).toEqual([`${at}`, `${at + 30}`]);
        }
      }
    },
  );

  it("frees a pair at the end even when the drag first heads out of the track", async () => {
    const { slider, values, x, y } = range({ start: 100, end: 100 });
    await drag(slider, { from: { x: x(100), y }, dx: 40, keepDown: true });
    const move = new PointerEvent("pointermove", {
      pointerId: 1,
      clientX: x(60),
      clientY: y,
      bubbles: true,
    });
    document.dispatchEvent(move);
    document.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, clientX: x(60) }));
    expect(values()).toEqual(["60", "100"]);
  });

  it("moves the nearest handle to a press on the bare track, and focuses it", async () => {
    const { low, high, values, events, drag } = range();
    await drag(35, 35);
    expect(values()).toEqual(["35", "80"]);
    expect(document.activeElement).toBe(low);
    await drag(60, 60);
    expect(values()).toEqual(["35", "60"]);
    expect(document.activeElement).toBe(high);
    expect(events).toEqual(["input min 35", "change min 35", "input max 60", "change max 60"]);
  });

  it("does not move a handle that is only pressed, even off its center", async () => {
    const { slider, values, events, x, y } = range();
    await drag(slider, { from: { x: x(20) + 5, y } });
    expect(values()).toEqual(["20", "80"]);
    expect(events).toEqual([]);
  });

  it("leaves the values alone when a touch on the track turns into a scroll", () => {
    const { slider, values, x, y } = range();
    const touch = { pointerId: 1, isPrimary: true, pointerType: "touch", bubbles: true };
    slider.dispatchEvent(new PointerEvent("pointerdown", { ...touch, clientX: x(50), clientY: y }));
    document.dispatchEvent(new PointerEvent("pointercancel", touch));
    expect(values()).toEqual(["20", "80"]);
    expect(style(slider, "touch-action")).toBe("pan-y");
  });

  // The browser's own mouse, not made-up events: hit testing, focus, and pointer capture
  it("follows a real mouse", async () => {
    const { slider, low, values, x } = range();
    const at = (value: number) => ({
      position: { x: x(value) - slider.getBoundingClientRect().left, y: slider.offsetHeight / 2 },
    });
    await userEvent.hover(page.elementLocator(slider), at(20));
    await held.mouseDown();
    expect(low.getAttribute("data-slider-state")).toBe("active");
    await userEvent.hover(page.elementLocator(slider), at(45));
    await held.mouseUp();
    expect(values()).toEqual(["45", "80"]);
    expect(document.activeElement).toBe(low);
    expect(low.hasAttribute("data-slider-state")).toBe(false);
  });

  it("stops the keyboard at the other handle, before the page's listeners read the value", async () => {
    const { low, high, values } = range({ start: 49, end: 50 });
    const seen: string[] = [];
    low.addEventListener("input", () => seen.push(low.value));
    low.focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{End}");
    expect(values()).toEqual(["50", "50"]);
    expect(new Set(seen)).toEqual(new Set(["50"]));
    high.focus();
    await userEvent.keyboard("{Home}");
    expect(values()).toEqual(["50", "50"]);
  });

  it("clamps a value a script sets once it dispatches input", () => {
    const { low, high, values } = range();
    low.value = "90";
    low.dispatchEvent(new Event("input", { bubbles: true }));
    expect(values()).toEqual(["80", "80"]);
    high.value = "10";
    high.dispatchEvent(new Event("input", { bubbles: true }));
    expect(values()).toEqual(["80", "80"]);
    // both first, then the events
    low.value = "5";
    high.value = "15";
    low.dispatchEvent(new Event("input", { bubbles: true }));
    high.dispatchEvent(new Event("input", { bubbles: true }));
    expect(values()).toEqual(["5", "15"]);
  });

  it("uncrosses handles the markup crossed, and never rounds one past the other", () => {
    expect(range({ start: 90, end: 30 }).values()).toEqual(["30", "30"]);
    const steps = range({ start: 0, end: 55, startAttrs: `step="10"` });
    steps.low.value = "80";
    steps.low.dispatchEvent(new Event("input", { bubbles: true }));
    expect(steps.values()).toEqual(["50", "55"]);
  });

  it("follows its step", async () => {
    const { values, drag } = range({ both: `step="25"`, start: 0, end: 100 });
    await drag(0, 30);
    expect(values()).toEqual(["25", "100"]);
  });

  it("goes back to the markup's values and redraws on a form reset", async () => {
    const { form, slider, values, drag } = range();
    await drag(20, 60);
    expect(style(slider, "--_slider-start")).toBe("0.6");
    const reset = document.createElement("button");
    reset.type = "reset";
    reset.textContent = "Reset";
    form.append(reset);
    await userEvent.click(reset);
    await frame();
    expect(values()).toEqual(["20", "80"]);
    expect(style(slider, "--_slider-start")).toBe("0.2");
  });

  it("ignores a disabled handle, and everything in a disabled fieldset", async () => {
    const one = range({ startAttrs: "disabled" });
    await one.drag(20, 40);
    expect(one.values()).toEqual(["20", "80"]);
    await one.drag(80, 60);
    expect(one.values()).toEqual(["20", "60"]);
    const pair = range({ start: 50, end: 50, startAttrs: "disabled" });
    await pair.drag(50, 70);
    expect(pair.values()).toEqual(["50", "70"]);
    const all = range({ both: "disabled" });
    await all.drag(20, 40);
    expect(all.values()).toEqual(["20", "80"]);
    expect(getComputedStyle(all.slider, "::before").opacity).toBe("0.5");
  });

  it("runs right to left", async () => {
    const { slider, values, x, drag } = range({ dir: "rtl" });
    expect(x(0)).toBeGreaterThan(x(100));
    await drag(20, 45);
    expect(values()).toEqual(["45", "80"]);
    expect(getComputedStyle(slider, "::before").backgroundImage).toContain("to left");
  });

  it("survives markup inserted later and removal in the middle of a drag", async () => {
    const { slider, drag, events, low, high } = range();
    const inputs = [low, high];
    slider.replaceChildren();
    slider.append(...inputs);
    await frame();
    low.setAttribute("max", "50");
    await frame();
    expect(style(slider, "--_slider-start")).toBe("0.4");
    low.setAttribute("max", "100");
    await drag(20, 40, { keepDown: true });
    slider.remove();
    const before = events.length;
    document.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: 0 }));
    document.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    expect(events.length).toBe(before);
    expect(slider.hasAttribute("data-slider-state")).toBe(false);
    expect(low.hasAttribute("data-slider-state")).toBe(false);
    expect(slider.hasAttribute("data-draggable")).toBe(false);
  });

  /** RGB of the screenshot pixel over a value, on the slider's middle row. */
  async function pixels(slider: HTMLElement, xs: number[]): Promise<string[]> {
    await frame();
    const base64 = await page.screenshot({ element: slider, save: false });
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const ctx = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const box = slider.getBoundingClientRect();
    return xs.map((x) => {
      const px = Math.round(((x - box.left) / box.width) * img.width);
      return ctx
        .getImageData(px, img.height >> 1, 1, 1)
        .data.slice(0, 3)
        .join(" ");
    });
  }

  it.each(["ltr", "rtl"])("fills between the handles only, %s", async (dir) => {
    const { slider, x } = range({ start: 30, end: 60, dir });
    expect(await pixels(slider, [x(10), x(45), x(80)])).toEqual(["0 0 255", "255 0 0", "0 0 255"]);
  });

  it("draws the fill's ends under the centers of the handles", async () => {
    const { slider, x } = range({ start: 30, end: 60 });
    // the handles out of the way: the fill starts and stops where their centers are
    for (const input of slider.children) (input as HTMLElement).style.opacity = "0";
    expect(await pixels(slider, [x(30) - 3, x(30) + 3, x(60) - 3, x(60) + 3])).toEqual([
      "0 0 255",
      "255 0 0",
      "255 0 0",
      "0 0 255",
    ]);
  });

  it("without the script, both handles still drag natively and submit", async () => {
    const { form, slider, x } = range({ tag: "div" });
    const at = (value: number) => ({
      position: { x: x(value) - slider.getBoundingClientRect().left, y: slider.offsetHeight / 2 },
      force: true,
    });
    for (const [from, to] of [
      [20, 40],
      [80, 60],
    ] as const) {
      await userEvent.hover(page.elementLocator(slider), at(from));
      await held.mouseDown();
      await userEvent.hover(page.elementLocator(slider), at(to));
      await held.mouseUp();
    }
    expect(Number(new FormData(form).get("min"))).toBeCloseTo(40, -1);
    expect(Number(new FormData(form).get("max"))).toBeCloseTo(60, -1);
  });

  it.runIf(server.browser === "chromium")("reaches the touch floor", async () => {
    await held.emulateTouch(true);
    try {
      const { slider, values, drag } = range({ start: 50, end: 50 });
      await frame();
      expect(slider.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await drag(50, 30, { pointerType: "touch" });
      expect(values()).toEqual(["30", "50"]);
    } finally {
      await held.emulateTouch(false);
    }
  });

  it("leaves a bare range input as it was", () => {
    const root = mount(`<div><input type="range" /></div>`);
    const input = root.firstElementChild!;
    // the fill clips the input only where it runs on a view timeline
    expect(style(input, "overflow-x")).toBe(
      CSS.supports("animation-timeline: view()") ? "hidden" : "visible",
    );
    expect(style(input, "pointer-events")).toBe("auto");
    expect(style(input, "grid-row-start")).toBe("auto");
  });
});
