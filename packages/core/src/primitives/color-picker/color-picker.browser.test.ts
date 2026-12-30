"use strict";

/**
 * @fileoverview The color picker: its field and Swatches list, the area and sliders by pointer and
 * keyboard, formats, gamuts, forms, and where its thumbs, tracks, and swatches sit.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser/context";
import {
  atWidth,
  frame,
  kitCss,
  lengthPx,
  mount,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";
import { drag, pointerUp } from "../../../test/pointer.ts";
import "../autocomplete/autocomplete.ts";
import "../number-input/number-input.ts";
import type { UiColorPicker } from "./color-picker.ts";
import "./color-picker.ts";
import channelsExample from "./color-picker-channels.html?raw";
import popoverExample from "./color-picker-popover.html?raw";
import example from "./color-picker.html?raw";

const held = commands as unknown as {
  emulateTouch(enabled: boolean): Promise<void>;
  emulateForcedColors(enabled: boolean): Promise<void>;
  mouseDown(): Promise<void>;
  mouseUp(): Promise<void>;
};
const chromium = server.browser === "chromium";

interface Options {
  /** Attributes of the root. */
  root?: string;
  /** Attributes of the field. */
  field?: string;
  dir?: string;
  /** Markup before the field. */
  parts?: string;
}

const AREA = `<div data-color-picker-slot="area">
  <canvas data-color-picker-slot="canvas" aria-hidden="true"></canvas>
  <input type="range" id="across" data-color-picker-slot="area-x" aria-label="Across" />
  <input type="range" id="up" data-color-picker-slot="area-y" aria-label="Up" aria-orientation="vertical" />
  <span data-color-picker-slot="thumb" aria-hidden="true"></span>
</div>`;
const SLIDER = `<input type="range" id="third" data-color-picker-slot="slider" aria-label="Third" />`;
const ALPHA = `<input type="range" id="alpha" data-color-picker-slot="slider" data-color-picker-channel="alpha" step="0.01" aria-label="Opacity" />`;
const names = ["primary", "primary-foreground", "background", "tertiary"];
const LIST = `<ui-autocomplete data-autocomplete-filter="typing">
  <input data-ui="input" data-color-picker-slot="input" id="f" name="color" type="text" role="combobox" aria-label="Color" FIELD />
  <div data-autocomplete-slot="panel" popover="manual">
    <ul role="listbox" data-autocomplete-slot="list" aria-label="Swatches">
      ${names.map((name) => `<li role="option" data-ui="button" data-button-variant="ghost" data-autocomplete-slot="item"><span data-color-picker-slot="swatch"></span> ${name}</li>`).join("")}
      <li role="option" data-ui="button" data-autocomplete-slot="item" data-color-picker-value="#0ea5e9"><span data-color-picker-slot="swatch"></span> Brand sky</li>
    </ul>
  </div></ui-autocomplete>`;

/** A picker in a form, 320px wide. Records what the form and the root hear. */
function picker(value: string, { root = "", field = "", dir = "ltr", parts = "" }: Options = {}) {
  mount(`<form dir="${dir}" style="inline-size: 320px; padding: 20px"><fieldset style="border: 0; padding: 0; margin: 0">
    <ui-color-picker role="group" aria-label="Color" ${root}>
      ${AREA}${SLIDER}${ALPHA}${parts}
      ${LIST.replace("FIELD", `value="${value}" ${field}`)}
    </ui-color-picker></fieldset><button>Save</button></form>`);
  const form = document.querySelector("form")!;
  const el = document.querySelector<UiColorPicker>("ui-color-picker")!;
  const input = document.querySelector<HTMLInputElement>("#f")!;
  let log: string[] = [];
  let strays = 0;
  for (const target of [el, form]) {
    for (const type of ["input", "change"]) {
      target.addEventListener(type, (event) => {
        if (event.target !== input) strays += 1;
        else if (target === form) log.push(type[0]!);
      });
    }
  }
  const submitted: (FormDataEntryValue | null)[] = [];
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitted.push(new FormData(form).get("color"));
  });
  return {
    form,
    el,
    input,
    submitted,
    /** What fired since the last call: i for input, c for change. */
    events: () => {
      const seen = log.join("");
      log = [];
      expect(strays, "a channel's own event got out").toBe(0);
      return seen;
    },
    states: () => el.getAttribute("data-color-picker-state")!.split(" "),
  };
}

const at = <T extends HTMLElement = HTMLInputElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const part = (name: string) => at<HTMLElement>(`[data-color-picker-slot~="${name}"]`);
const thumb = () => {
  const own = part("thumb").getBoundingClientRect();
  const box = part("canvas").getBoundingClientRect();
  return {
    x: (own.left + own.width / 2 - box.left) / box.width,
    y: 1 - (own.top + own.height / 2 - box.top) / box.height,
  };
};
/** The point of the area at 0 to 1 across and up, in the viewport. */
const point = (x: number, y: number) => {
  const box = part("canvas").getBoundingClientRect();
  return { x: box.left + x * box.width, y: box.top + (1 - y) * box.height };
};
/** Drags the area's thumb from one point to another. */
const sweep = (from: [number, number], to: [number, number], keepDown = false) => {
  const [a, b] = [point(...from), point(...to)];
  return drag(part("area"), { from: a, dx: b.x - a.x, dy: b.y - a.y, interval: 1, keepDown });
};
const task = () => new Promise((resolve) => setTimeout(resolve, 5));
const numbers = (text: string) => (text.match(/[\d.]+/g) ?? []).map(Number);
const slide = (selector: string, value: number, type = "input") => {
  const slider = at(selector);
  slider.value = String(value);
  slider.dispatchEvent(new Event(type, { bubbles: true }));
};

describe("color picker", () => {
  useKit();
  useCss(`:root { --color-primary: light-dark(oklch(0.3 0.1 259), oklch(0.8 0.1 30)); }
    :root { color-scheme: light; } :root.is-dark { color-scheme: dark; }`);
  afterEach(() => {
    document.documentElement.className = "";
    vi.restoreAllMocks();
  });

  describe("the field", () => {
    it("submits what the markup says, untouched, until someone edits it", () => {
      for (const value of ["#0EA5E9", "rebeccapurple", "var(--color-primary)", ""]) {
        const { form, el, input, events, states } = picker(value);
        expect(input.value).toBe(value);
        expect(new FormData(form).get("color")).toBe(value);
        expect(events()).toBe("");
        expect(states()).toContain("ready");
        expect(states().includes("empty")).toBe(value === "");
        expect(el.value === "").toBe(value === "");
      }
    });

    it("follows typing, and writes the format on Enter with one change", async () => {
      const { input, events, submitted } = picker("#0ea5e9");
      await userEvent.fill(input, "rebeccapurple");
      expect(Number(at("#third").value)).toBe(303);
      expect(events()).toMatch(/^i+$/);
      await userEvent.keyboard("{Enter}");
      expect(submitted).toEqual([input.value]);
      const [L, C, h] = numbers(input.value);
      expect(L).toBeCloseTo(0.4403, 3);
      expect(C).toBeCloseTo(0.1603, 3);
      expect(h).toBeCloseTo(303.37, 1);
      expect(events()).toBe("ic");
      input.blur();
      expect(events()).toBe("");
    });

    it("keeps text that is already in the format, and rewrites the rest", async () => {
      for (const [format, typed, kept] of [
        ["hex", "#0EA5E9", true],
        ["hex", "red", false],
        ["srgb", "rgb(14, 165, 233)", true],
        ["hsl", "hsl(200deg 50% 50%)", true],
        ["oklch", "oklch(62% 0.1 200)", true],
        ["oklch", "oklch(0.7 0.35 150)", false],
        ["oklch", "oklch(from red l c h)", false],
      ] as const) {
        const { input } = picker("black", { root: `data-color-picker-format="${format}"` });
        await userEvent.fill(input, typed);
        await userEvent.keyboard("{Enter}");
        expect(input.value === typed, `${typed} became ${input.value}`).toBe(kept);
      }
    });

    it("turns invalid on text that isn't a color, and keeps the last one", async () => {
      const { form, el, input, events, submitted } = picker("#0ea5e9", {
        root: `data-color-picker-label-invalid="Not a color"`,
      });
      const hue = at("#third").value;
      for (const text of ["primry", "currentcolor", "var(--nope)", "inherit", "#12"]) {
        await userEvent.fill(input, text);
        await userEvent.keyboard("{Enter}");
        expect(input.value, text).toBe(text);
        expect(input.validity.customError, text).toBe(true);
        expect(input.validationMessage).toBe("Not a color");
        expect(form.checkValidity()).toBe(false);
        expect(el.value).toBe("#0ea5e9");
        expect(at("#third").value).toBe(hue);
        expect(events().endsWith("c"), text).toBe(true);
      }
      expect(submitted).toEqual([]);
      expect(input.matches(":user-invalid")).toBe(true);
      await userEvent.fill(input, "red");
      expect(input.validity.valid).toBe(true);
    });

    it("puts the last value back on Escape, and then lets Escape go", async () => {
      const { input, events } = picker("#0ea5e9");
      await userEvent.fill(input, "nonsense");
      await frame();
      expect(input.getAttribute("aria-expanded")).toBe("false");
      events();
      await userEvent.keyboard("{Escape}");
      expect(input.value).toBe("#0ea5e9");
      expect(input.validity.valid).toBe(true);
      expect(events()).toBe("i");
      const seen: boolean[] = [];
      document.addEventListener("keydown", (event) => seen.push(event.defaultPrevented), {
        once: true,
      });
      await userEvent.keyboard("{Escape}");
      expect(seen).toEqual([false]);
      expect(input.value).toBe("#0ea5e9");
      input.blur();
      expect(events()).toBe("");
    });

    it("has a value to read and set, with no events", () => {
      const { el, input, events } = picker("#0ea5e9");
      expect(el.value).toBe("#0ea5e9");
      el.value = "rebeccapurple";
      expect(input.value).toMatch(/^oklch\(0\.440/);
      expect(el.value).toBe(input.value);
      el.value = "Primary";
      expect(input.value).toBe("var(--color-primary)");
      el.value = "nonsense";
      expect(input.value).toBe("var(--color-primary)");
      el.value = "";
      expect(input.value).toBe("");
      expect(events()).toBe("");
      slide("#third", 100);
      slide("#third", 100, "change");
      expect(events()).toBe("ic");
    });
  });

  describe("the Swatches list", () => {
    it("opens with every swatch, and closes on a color", async () => {
      const { input } = picker("#0ea5e9");
      const items = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
      const shown = async () => {
        await frame();
        const open = at<HTMLElement>("[popover]").matches(":popover-open");
        expect(input.getAttribute("aria-expanded")).toBe(String(open));
        return open ? items.filter((item) => !item.hidden).length : 0;
      };
      await userEvent.click(input);
      expect(await shown()).toBe(items.length);
      for (const [text, count] of [
        ["prim", 2],
        ["#0ea", 0],
        ["red", 0],
        ["rebeccapurple", 0],
      ] as const) {
        await userEvent.fill(input, text);
        expect(await shown(), text).toBe(count);
      }
      input.blur();
      slide("#third", 40);
      expect(await shown()).toBe(0);
    });

    it("stores the variable of a picked or typed swatch, and a color once it is dragged", async () => {
      const { form, input, events, submitted } = picker("#0ea5e9");
      await userEvent.click(input);
      await userEvent.fill(input, "prim");
      events();
      await userEvent.keyboard("{ArrowDown}{Enter}");
      expect(input.value).toBe("var(--color-primary)");
      expect(events()).toBe("ic");
      expect(Number(at("#third").value)).toBe(259);

      await userEvent.fill(input, "PRIMARY");
      await userEvent.keyboard("{Enter}");
      expect(submitted).toEqual(["var(--color-primary)"]);

      await userEvent.fill(input, "color-mix(in oklch, var(--color-primary) 80%, white)");
      await userEvent.keyboard("{Enter}");
      expect(input.value).toBe("color-mix(in oklch, var(--color-primary) 80%, white)");

      slide("#third", 100);
      expect(new FormData(form).get("color")).toMatch(/^oklch\(0\.\d+ 0\.\d+ 100\)$/);

      // an item with a color of its own, by click
      await userEvent.click(input);
      await frame();
      await userEvent.click(page.getByRole("option", { name: "Brand sky" }));
      expect(input.value).toMatch(/^oklch\(0\.6847/);
    });

    it("stores the color a swatch has now with swatch-value=color", async () => {
      const { input } = picker("#0ea5e9", { root: `data-color-picker-swatch-value="color"` });
      await userEvent.fill(input, "primary");
      await userEvent.keyboard("{Enter}");
      expect(input.value).toBe("oklch(0.3 0.1 259)");
    });

    it("paints each item's color, and one added later", async () => {
      picker("");
      const list = at<HTMLElement>("ul");
      list.insertAdjacentHTML(
        "beforeend",
        `<li role="option" data-ui="button" data-autocomplete-slot="item" data-color-picker-value="rgb(1 2 3)"><span data-color-picker-slot="swatch"></span> Late</li>`,
      );
      await task();
      const wanted = [...names.map((name) => `var(--color-${name})`), "#0ea5e9", "rgb(1 2 3)"];
      const probe = document.createElement("i");
      list.append(probe);
      const swatches = [...document.querySelectorAll('li [data-color-picker-slot~="swatch"]')];
      expect(swatches).toHaveLength(wanted.length);
      swatches.forEach((swatch, index) => {
        probe.style.backgroundImage = `linear-gradient(${wanted[index]} 0 100%)`;
        expect(style(swatch, "background-image").split(", repeating")[0]).toBe(
          style(probe, "background-image"),
        );
      });
    });
  });

  it("follows a variable when the theme changes, with no event", async () => {
    const { input, events } = picker("var(--color-primary)");
    expect(Number(at("#up").value)).toBeCloseTo(0.3);
    const before = thumb();
    document.documentElement.className = "is-dark";
    await vi.waitFor(() => expect(Number(at("#up").value)).toBeCloseTo(0.8));
    expect(at("#third").value).toBe("30");
    expect(thumb().y).toBeGreaterThan(before.y + 0.3);
    expect(input.value).toBe("var(--color-primary)");
    expect(events()).toBe("");
  });

  describe("the pointer", () => {
    it("drags the area: input for each move, one change, and the thumb under the pointer", async () => {
      const { input, events } = picker("oklch(0.5 0.05 259)");
      const [from, to]: [number, number][] = [
        [0.05, 0.3],
        [0.2, 0.6],
      ];
      await sweep(from!, to!);
      expect(events()).toBe("iiiiic");
      const [L, C, h] = numbers(input.value);
      expect(L).toBeCloseTo(0.6, 2);
      expect(C).toBeCloseTo(0.08, 2);
      expect(h).toBe(259);
      expect(thumb().x).toBeCloseTo(0.2, 1);
      expect(thumb().y).toBeCloseTo(0.6, 1);
      expect(document.activeElement).toBe(at("#across"));
    });

    it("doesn't move or fire when the thumb is pressed and let go", async () => {
      const { input, events } = picker("#0ea5e9");
      const { x, y } = thumb();
      const near = point(x, y);
      await drag(part("area"), { from: { x: near.x + 4, y: near.y - 3 }, steps: 0 });
      expect(events()).toBe("");
      expect(input.value).toBe("#0ea5e9");
      // and a drag from there keeps the distance
      await drag(part("area"), { from: { x: near.x + 4, y: near.y - 3 }, dx: -20, steps: 1 });
      const box = part("canvas").getBoundingClientRect();
      expect(thumb().x * box.width).toBeCloseTo(x * box.width - 20, 0);
      expect(thumb().y * box.height).toBeCloseTo(y * box.height, 0);
    });

    it("follows the pointer past the gamut, keeps the value inside, and snaps on release", async () => {
      const { input, events, states } = picker("oklch(0.6 0.1 259)");
      const end = await sweep([0.25, 0.6], [0.9, 0.6], true);
      expect(states()).toEqual(expect.arrayContaining(["dragging", "out-of-gamut"]));
      expect(thumb().x).toBeCloseTo(0.9, 1);
      const [L, C, h] = numbers(input.value);
      expect([L, h]).toEqual([0.6, 259]);
      expect(C).toBeLessThan(0.22);
      pointerUp(end);
      expect(states()).toEqual(["ready"]);
      expect(thumb().x).toBeCloseTo(C! / 0.4, 2);
      expect(events()).toMatch(/^i+c$/);
      expect(at("#across").value).toBe(String(Math.round(C! / 0.005) * 0.005).slice(0, 5));
    });

    it("mirrors in RTL", async () => {
      const { input } = picker("oklch(0.5 0.05 259)", { dir: "rtl" });
      await sweep([0.9, 0.3], [0.8, 0.6]);
      expect(numbers(input.value)[1]).toBeCloseTo(0.08, 2);
      expect(thumb().x).toBeCloseTo(0.8, 1);
      expect(style(part("canvas"), "scale")).toBe("-1 1");
    });

    it("ends the drag and keeps the color when the pointer is taken away", async () => {
      const { events, states } = picker("oklch(0.5 0.05 259)");
      await sweep([0.1, 0.3], [0.2, 0.5], true);
      document.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
      expect(states()).toEqual(["ready"]);
      expect(events()).toMatch(/^i+c$/);
      document.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: 3 }));
      expect(events()).toBe("");
    });

    it("drags a slider natively, with the field as the only target", async () => {
      const { input, events } = picker("oklch(0.5 0.05 10)");
      const own = vi.fn();
      at("#third").addEventListener("input", own);
      await userEvent.hover(at("#third"));
      await held.mouseDown();
      await held.mouseUp();
      expect(events()).toBe("ic");
      expect(numbers(input.value)[2]).toBeCloseTo(180, -1);
      expect(own).toHaveBeenCalledTimes(1);
      const inside = vi.fn();
      at("#alpha").addEventListener("change", inside);
      slide("#alpha", 0.5);
      slide("#alpha", 0.5, "change");
      expect(input.value).toMatch(/ \/ 0\.5\)$/);
      expect(events()).toBe("ic");
      expect(inside).toHaveBeenCalledTimes(1);
    });

    it("keeps channel events from a listener added before the script ran", () => {
      const { el } = picker("oklch(0.5 0.05 10)");
      const heard: EventTarget[] = [];
      const copy = document.createElement("div");
      copy.innerHTML = el.outerHTML.replaceAll("ui-color-picker", "ui-color-picker");
      const inert = document.implementation.createHTMLDocument().importNode(copy, true);
      const twin = inert.querySelector("ui-color-picker")!;
      twin.addEventListener("input", (event) => heard.push(event.target!));
      document.body.replaceChildren(inert);
      slide("#third", 200);
      expect(heard).toEqual([at("#f")]);
    });
  });

  describe("the keyboard", () => {
    const press = async (keys: string) => {
      await userEvent.keyboard(keys);
      return numbers(at("#f").value);
    };

    it.each(["ltr", "rtl"])("moves the area on both axes (%s)", async (dir) => {
      const { events } = picker("oklch(0.5 0.05 259)", { dir });
      const [more, less] =
        dir === "ltr" ? ["{ArrowRight}", "{ArrowLeft}"] : ["{ArrowLeft}", "{ArrowRight}"];
      at("#across").focus();
      expect(await press(more)).toEqual([0.5, 0.055, 259]);
      expect(events()).toBe("ic");
      expect(await press(less)).toEqual([0.5, 0.05, 259]);
      expect(await press(`{Shift>}${more}{/Shift}`)).toEqual([0.5, 0.1, 259]);
      expect(document.activeElement).toBe(at("#across"));
      expect(await press("{ArrowUp}")).toEqual([0.51, 0.1, 259]);
      expect(document.activeElement).toBe(at("#up"));
      expect([at("#across").tabIndex, at("#up").tabIndex]).toEqual([-1, 0]);
      expect(await press("{ArrowDown}")).toEqual([0.5, 0.1, 259]);
      expect(await press("{Shift>}{ArrowUp}{/Shift}")).toEqual([0.6, 0.1, 259]);
      expect(await press("{PageDown}")).toEqual([0.5, 0.1, 259]);
      expect(await press("{PageUp}")).toEqual([0.6, 0.1, 259]);
      expect(await press("{Home}")).toEqual([0.6, 0, 259]);
      expect(document.activeElement).toBe(at("#across"));
      const [L, C, h] = await press("{End}");
      expect([L, h]).toEqual([0.6, 259]);
      expect(C).toBeGreaterThan(0.15);
      events();
      // at the edge there is nowhere to go
      await press(more);
      expect(events()).toBe("");
    });

    it("leaves a slider's own keys alone, and adds Shift", async () => {
      const { events } = picker("oklch(0.5 0.05 100)");
      at("#third").focus();
      expect(await press("{ArrowRight}")).toEqual([0.5, 0.05, 101]);
      expect(events()).toBe("ic");
      expect(await press("{ArrowDown}")).toEqual([0.5, 0.05, 100]);
      expect(await press("{Shift>}{ArrowRight}{/Shift}")).toEqual([0.5, 0.05, 110]);
      expect(await press("{Shift>}{ArrowDown}{/Shift}")).toEqual([0.5, 0.05, 100]);
      expect(events()).toBe("icicic");
      const [, , hue] = await press("{PageUp}");
      expect(hue).toBeGreaterThan(130);
      expect((await press("{Home}"))[2]).toBe(0);
      await press("{End}");
      expect(at("#third").value).toBe("360");
    });

    it("says both channels in the area, and one on a slider", () => {
      picker("oklch(0.62 0.19 259 / 0.5)");
      const said = (selector: string) => at(selector).getAttribute("aria-valuetext");
      expect(said("#across")).toBe("0.19, Up 62%");
      expect(said("#up")).toBe("62%, Across 0.19");
      expect(said("#third")).toBe("259°");
      expect(said("#alpha")).toBe("50%");
    });

    it("is one tab stop for the area", async () => {
      picker("oklch(0.62 0.19 259)");
      expect([at("#across").tabIndex, at("#up").tabIndex]).toEqual([0, -1]);
    });
  });

  describe("colors stay put", () => {
    it("comes back from around the hue slider, black, white, and gray", async () => {
      const { input } = picker("oklch(0.6 0.2 259)");
      for (const hue of [300, 180, 100, 180, 259]) slide("#third", hue);
      slide("#third", 259, "change");
      expect(input.value).toBe("oklch(0.6 0.2 259)");
      at("#up").focus();
      for (const [there, back] of [
        ["{ArrowDown}", "{ArrowUp}"],
        ["{ArrowUp}", "{ArrowDown}"],
      ]) {
        await userEvent.keyboard(
          `{Shift>}${there!.repeat(7)}${back!.repeat(there === "{ArrowDown}" ? 6 : 4)}{/Shift}`,
        );
        expect(input.value).toBe("oklch(0.6 0.2 259)");
      }
      at("#across").focus();
      await userEvent.keyboard("{Home}");
      expect(input.value).toBe("oklch(0.6 0 259)");
      slide("#third", 120);
      slide("#third", 120, "change");
      expect(input.value).toBe("oklch(0.6 0 120)");
      await userEvent.keyboard("{ArrowRight}");
      expect(input.value).toBe("oklch(0.6 0.005 120)");
    });

    it.each(["hsl", "hsv"])(
      "keeps hue and saturation through black in %s, as hex",
      async (space) => {
        const { input } = picker("#cc3366", {
          root: `data-color-picker-space="${space}" data-color-picker-format="hex"`,
        });
        const hue = at("#third").value;
        const saturation = at("#across").value;
        at("#up").focus();
        const start = Number(at("#up").value);
        await userEvent.keyboard("{Shift>}" + "{ArrowDown}".repeat(10) + "{/Shift}");
        expect(input.value).toBe("#000000");
        expect(at("#third").value).toBe(hue);
        expect(at("#across").value).toBe(saturation);
        for (let i = 0; i < start; i += 1) {
          at("#up").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
        }
        expect(input.value).toBe("#cc3366");
        // gray, then a hue, then color again
        await userEvent.keyboard("{Home}");
        expect(at("#third").value).toBe(hue);
        slide("#third", 120);
        expect(at("#third").value).toBe("120");
      },
    );

    it("keeps a typed gray's hue slider where it was", async () => {
      const { input } = picker("oklch(0.6 0.2 259)");
      await userEvent.fill(input, "#808080");
      expect(at("#third").value).toBe("259");
      expect(thumb().x).toBeCloseTo(0, 3);
    });

    it("rounds a trip through every format back to the same hex", async () => {
      const { el, input } = picker("#0ea5e9", { root: `data-color-picker-format="hex"` });
      for (const format of ["oklch", "hsl", "srgb", "oklch", "hex"]) {
        el.setAttribute("data-color-picker-format", format);
        await task();
      }
      expect(input.value).toBe("#0ea5e9");
    });

    it("keeps whole HSL numbers whole", async () => {
      const { input } = picker("hsl(259 50% 40%)", { root: `data-color-picker-space="hsl"` });
      slide("#third", 200);
      expect(input.value).toBe("hsl(200 50% 40%)");
    });
  });

  describe("attributes", () => {
    it("rewrites a color when the format changes, and leaves a variable", async () => {
      const { el, input, events } = picker("#0ea5e9");
      el.setAttribute("data-color-picker-format", "hsl");
      await task();
      expect(input.value).toBe("hsl(198.63 88.66% 48.43%)");
      el.value = "primary";
      el.setAttribute("data-color-picker-format", "srgb");
      await task();
      expect(input.value).toBe("var(--color-primary)");
      expect(events()).toBe("");
    });

    it("redraws for another space or gamut", async () => {
      const { el, input } = picker("oklch(0.7 0.25 150)", { root: `data-color-picker-gamut="p3"` });
      const wide = thumb();
      el.setAttribute("data-color-picker-gamut", "srgb");
      await task();
      expect(numbers(input.value)[1]).toBeLessThan(0.23);
      expect(thumb().x).toBeLessThan(wide.x);
      el.setAttribute("data-color-picker-space", "hsv");
      await task();
      expect(input.value).toMatch(/^#[\da-f]{6}$/);
      expect(at("#across").max).toBe("100");
      expect(at("#third").step).toBe("1");
      expect(at("#alpha").step).toBe("0.01");
      el.setAttribute("data-color-picker-space", "srgb");
      await task();
      expect(at("#across").max).toBe("255");
      expect(numbers(input.value)[0]).toBe(Number(at("#across").value));
    });

    it("edits the channels a part names", async () => {
      const { input } = picker("hsl(120 50% 50%)", {
        root: `data-color-picker-space="hsl"`,
      });
      at("#across").setAttribute("data-color-picker-channel", "hue");
      at("#third").setAttribute("data-color-picker-channel", "saturation");
      await task();
      await sweep([0.25, 0.25], [0.5, 0.25]);
      expect(input.value).toBe("hsl(180 50% 25%)");
      slide("#third", 80);
      expect(input.value).toBe("hsl(180 80% 25%)");
      expect(at("#third").style.getPropertyValue("--_color-picker-stops")).toContain("oklch(");
    });

    it.each([
      [`data-color-picker-gamut="p3" data-color-picker-format="hex"`, "", "#"],
      [`data-color-picker-gamut="none" data-color-picker-space="hsl"`, "", "hsl"],
      [`data-color-picker-format="hsv"`, "", "oklch"],
      [`data-color-picker-space="cmyk"`, "", "oklch"],
      ["", "saturation", "oklch"],
      ["", "lightness", "oklch"],
    ])("falls back and warns once: %s %s", async (root, channel, start) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { input } = picker("#0ea5e9", { root });
      if (channel === "saturation") {
        at("#across").setAttribute("data-color-picker-channel", channel);
      } else if (channel) {
        for (const id of ["#across", "#up"])
          at(id).setAttribute("data-color-picker-channel", channel);
      }
      await task();
      slide("#third", 200);
      slide("#third", 237);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(input.value.startsWith(start.slice(0, 3)), input.value).toBe(true);
      if (channel === "lightness") expect(at("#up").max).toBe("0.4");
    });
  });

  describe("forms", () => {
    it("resets to the markup, a hidden field too", async () => {
      const { form, input, el } = picker("#0ea5e9");
      const start = thumb();
      slide("#third", 40);
      form.reset();
      await task();
      expect(input.value).toBe("#0ea5e9");
      expect(thumb()).toEqual(start);

      mount(`<form><ui-color-picker>${SLIDER}
        <input type="hidden" name="color" data-color-picker-slot="input" value="oklch(0.5 0.05 20)" /></ui-color-picker></form>`);
      const hidden = at('[type="hidden"]');
      slide("#third", 200);
      expect(hidden.value).toBe("oklch(0.5 0.05 200)");
      hidden.form!.reset();
      await task();
      expect(hidden.value).toBe("oklch(0.5 0.05 20)");
      expect(at("#third").value).toBe("20");
      expect(el.isConnected).toBe(false);
    });

    it("allows an empty field, starts from black, and honors required", () => {
      const { form, input, states } = picker("", { field: "required" });
      expect(states()).toContain("empty");
      expect(form.checkValidity()).toBe(false);
      expect(input.validity.customError).toBe(false);
      slide("#alpha", 0.5);
      expect(input.value).toBe("oklch(0 0 0 / 0.5)");
      expect(form.checkValidity()).toBe(true);
    });

    const EXTRA = `<button type="button" id="preset" data-ui="button" data-button-size="icon" data-color-picker-slot="preset" value="#ef4444" aria-label="Red"><span data-color-picker-slot="swatch"></span></button>
      <input type="number" id="count" data-color-picker-slot="channel-input" data-color-picker-channel="hue" aria-label="Hue" />`;

    it("disables every part with the field, and gives them back", async () => {
      const { form, input } = picker("#0ea5e9", { field: "disabled", parts: EXTRA });
      for (const id of ["#across", "#up", "#third", "#alpha", "#count", "#preset"]) {
        expect(at(id).disabled, id).toBe(true);
      }
      expect(new FormData(form).has("color")).toBe(false);
      await sweep([0.1, 0.1], [0.2, 0.2]);
      expect(input.value).toBe("#0ea5e9");
      input.disabled = false;
      await task();
      for (const id of ["#across", "#third", "#count", "#preset"]) {
        expect(at(id).disabled, id).toBe(false);
      }
      // a fieldset needs no help
      at<HTMLFieldSetElement & HTMLInputElement>("fieldset").disabled = true;
      await sweep([0.1, 0.1], [0.2, 0.2]);
      expect(input.value).toBe("#0ea5e9");
    });

    it("reads but doesn't change with readonly, and still submits", async () => {
      const { form, input, events } = picker("#0ea5e9", { field: "readonly", parts: EXTRA });
      expect(at("#across").disabled).toBe(false);
      expect(at("#third").getAttribute("aria-readonly")).toBe("true");
      expect(at("#preset").disabled).toBe(true);
      expect(at("#count").readOnly).toBe(true);
      expect(style(at("#third"), "pointer-events")).toBe("none");
      const hue = at("#third").value;
      at("#third").focus();
      await userEvent.keyboard("{ArrowRight}{PageUp}{Shift>}{ArrowRight}{/Shift}");
      at("#across").focus();
      await userEvent.keyboard("{ArrowRight}{ArrowUp}{End}");
      // a screen reader's adjust gesture goes past the keys
      slide("#third", 10);
      await sweep([0.1, 0.1], [0.2, 0.2]);
      expect(at("#third").value).toBe(hue);
      await userEvent.click(input);
      await frame();
      expect(at<HTMLElement>("[popover]").matches(":popover-open")).toBe(false);
      expect(input.value).toBe("#0ea5e9");
      expect(events()).toBe("");
      expect(new FormData(form).get("color")).toBe("#0ea5e9");
    });

    it("sets a preset, and marks the one in use", async () => {
      const { input, events } = picker("#0ea5e9", {
        parts: EXTRA,
        root: `data-color-picker-format="hex"`,
      });
      expect(at("#preset").getAttribute("aria-pressed")).toBe("false");
      await userEvent.click(at("#preset"));
      expect(input.value).toBe("#ef4444");
      expect(events()).toBe("ic");
      expect(at("#preset").getAttribute("aria-pressed")).toBe("true");
      await userEvent.click(at("#preset"));
      expect(events()).toBe("");
      slide("#third", 100);
      expect(at("#preset").getAttribute("aria-pressed")).toBe("false");
    });

    it("commits a typed channel, and clamps it", async () => {
      const { form, input, events } = picker("oklch(0.5 0.05 259)", { parts: EXTRA });
      const count = at("#count");
      expect(count.value).toBe("259");
      await userEvent.fill(count, "9");
      expect(events()).toBe("");
      await userEvent.fill(count, "900");
      expect(input.value).toBe("oklch(0.5 0.05 259)");
      count.blur();
      expect(count.value).toBe("360");
      expect(input.value).toBe("oklch(0.5 0.05 0)");
      expect(events()).toBe("ic");
      await userEvent.fill(count, "");
      count.blur();
      expect(count.value).toBe("360");
      expect(events()).toBe("");
      expect(form.checkValidity()).toBe(true);
      count.focus();
      await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
      expect(count.value).toBe("350");
      expect(events()).toBe("ic");
      await userEvent.keyboard("{ArrowDown}");
      expect(count.value).toBe("349");
      expect(input.value).toBe("oklch(0.5 0.05 349)");
    });

    it("shows a channel in whole steps, so the form stays valid, and loses nothing", () => {
      const { form, input } = picker("#0ea5e9", {
        parts: `<input type="number" id="light" data-color-picker-slot="channel-input" data-color-picker-channel="lightness" aria-label="L" />`,
      });
      expect(at("#light").value).toBe("0.68");
      expect(form.checkValidity()).toBe(true);
      at("#light").dispatchEvent(new Event("change", { bubbles: true }));
      expect(input.value).toBe("#0ea5e9");
    });
  });

  describe("the eye dropper", () => {
    const DROPPER = `<button type="button" id="drop" data-ui="button" data-color-picker-slot="eye-dropper" aria-label="Pick" hidden></button>`;
    const real = (window as { EyeDropper?: unknown }).EyeDropper;
    afterEach(() => {
      if (real) (window as { EyeDropper?: unknown }).EyeDropper = real;
      else delete (window as { EyeDropper?: unknown }).EyeDropper;
    });

    it("stays hidden without the API", () => {
      delete (window as { EyeDropper?: unknown }).EyeDropper;
      picker("#0ea5e9", { parts: DROPPER });
      expect(at("#drop").hidden).toBe(true);
    });

    it("commits the picked color, and nothing on Escape", async () => {
      let answer = () => Promise.resolve({ sRGBHex: "#663399" });
      (window as { EyeDropper?: unknown }).EyeDropper = class {
        open = () => answer();
      };
      const { input, events } = picker("#0ea5e9 ", { parts: DROPPER });
      expect(at("#drop").hidden).toBe(false);
      at("#drop").click();
      await task();
      expect(input.value).toMatch(/^oklch\(0\.440/);
      expect(events()).toBe("ic");
      answer = () => Promise.reject(new DOMException("", "AbortError"));
      at("#drop").click();
      await task();
      expect(events()).toBe("");
    });
  });

  describe("in a popover", () => {
    it("paints on first open, keeps it open on a pick, and closes on the last Escape", async () => {
      mount(`<div>${popoverExample}</div>`);
      const panel = at<HTMLElement>("#surface-panel");
      const input = at("#surface");
      await userEvent.click(page.getByRole("button", { name: "Open the color picker" }));
      await vi.waitFor(() => {
        const canvas = part("canvas") as HTMLCanvasElement;
        const context = canvas.getContext("2d", { colorSpace: "display-p3" })!;
        const y = Math.round(canvas.height / 2);
        expect(context.getImageData(2, y, 1, 1).data[3]).toBe(255);
      });
      expect(panel.matches(":popover-open")).toBe(true);
      // no wider than what is in it
      const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(panel);
      const padding = Number.parseFloat(paddingInlineStart) + Number.parseFloat(paddingInlineEnd);
      const content = (panel.firstElementChild as HTMLElement).offsetWidth;
      expect(Math.abs(panel.clientWidth - padding - content)).toBeLessThanOrEqual(1);
      await sweep([0.1, 0.3], [0.2, 0.5]);
      expect(panel.matches(":popover-open")).toBe(true);
      expect(input.value).toMatch(/^#[\da-f]{6}$/);
      await userEvent.keyboard("{Escape}");
      await frame();
      expect(panel.matches(":popover-open")).toBe(false);
    });

    it("closes the list, then restores the text, then closes the popover", async () => {
      mount(`<div><button popovertarget="pop" id="opener">Open</button><div id="pop" popover="auto" style="--w: 80">
        <ui-color-picker>${AREA}${LIST.replace("FIELD", `value="#0ea5e9"`)}</ui-color-picker></div></div>`);
      const outer = at<HTMLElement>("#pop");
      const list = at<HTMLElement>('[data-autocomplete-slot="panel"]');
      const input = at("#f");
      const open = async () => {
        await frame();
        return [outer, list].map((el) => el.matches(":popover-open"));
      };
      await userEvent.click(at("#opener"));
      await userEvent.click(input);
      await userEvent.fill(input, "prim");
      expect(await open()).toEqual([true, true]);
      await userEvent.keyboard("{Escape}");
      expect(await open()).toEqual([true, false]);
      expect(input.value).toBe("prim");
      await userEvent.keyboard("{Escape}");
      expect(await open()).toEqual([true, false]);
      expect(input.value).toBe("#0ea5e9");
      await userEvent.keyboard("{Escape}");
      expect(await open()).toEqual([false, false]);
      await userEvent.click(at("#opener"));
      await userEvent.click(input);
      await frame();
      await userEvent.keyboard("{ArrowDown}{Enter}");
      expect(input.value).toBe("var(--color-primary)");
      expect(await open()).toEqual([true, false]);
    });
  });

  describe("the layout", () => {
    const box = (el: Element) => el.getBoundingClientRect();

    it("lines up its parts at every width, and keeps its height when the script arrives", async () => {
      for (const width of [390, 800, 1440]) {
        await atWidth(width);
        const plain = example
          .replaceAll("ui-color-picker", "x-picker")
          .replace("<x-picker", `<x-picker data-ui="color-picker"`);
        const before = mount(`<div>${plain}</div>`).getBoundingClientRect().height;
        const root = mount(`<div>${example}</div>`);
        expect(box(root).height, `${width}`).toBeCloseTo(before, 1);
        await frame();
        expect(box(root).height, `${width}`).toBeCloseTo(before, 1);
        const own = box(at<HTMLElement>("ui-color-picker"));
        const parts = [
          part("area"),
          at<HTMLElement>("#accent-hue"),
          at<HTMLElement>("#accent-alpha"),
        ];
        for (const el of parts) {
          expect(box(el).left, `${width}`).toBeCloseTo(own.left, 1);
          expect(box(el).right, `${width}`).toBeCloseTo(own.right, 1);
        }
        const input = at("#accent");
        expect(box(part("swatch")).height).toBeCloseTo(box(input).height, 1);
        expect(box(input).right).toBeCloseTo(own.right, 1);
        expect(style(part("swatch"), "border-top-left-radius")).toBe(
          style(input, "border-top-left-radius"),
        );
      }
    });

    it("rings a slider's thumb around exactly its track, at any thumb size", async () => {
      picker("#0ea5e9");
      for (const size of ["var(--ui-slider-thumb-size)", "24px", "40px"]) {
        const el = at<HTMLElement>("ui-color-picker");
        el.style.setProperty("--ui-color-picker-thumb-size", size);
        const third = at("#third");
        const border = lengthOf(third, "var(--ui-slider-thumb-border-width)");
        const track = lengthOf(third, "var(--ui-slider-track-h)");
        const whole = lengthOf(third, "var(--ui-slider-thumb-size)");
        expect(whole - 2 * border).toBeLessThanOrEqual(track + 0.05);
        if (size !== "var(--ui-slider-thumb-size)")
          expect(whole - 2 * border).toBeCloseTo(track, 1);
        expect(style(part("thumb"), "width")).toBe(`${whole}px`);
      }
    });

    it("shares one center for a preset's corner and its swatch's", () => {
      mount(`<div>${channelsExample}</div>`);
      const button = part("preset");
      const swatch = button.firstElementChild!;
      const gap = box(swatch).left - box(button).left;
      const [outer, inner] = [button, swatch].map((el) =>
        Number.parseFloat(style(el, "border-top-left-radius")),
      );
      expect(inner).toBeCloseTo(outer! - gap, 1);
      for (const side of ["left", "top"] as const) {
        expect(box(swatch)[side] - box(button)[side]).toBeCloseTo(gap, 1);
      }
      expect(box(button).right - box(swatch).right).toBeCloseTo(gap, 1);
      expect(box(button).bottom - box(swatch).bottom).toBeCloseTo(gap, 1);
      // and the row of numbers fits
      const row = button.closest("ui-color-picker")!;
      for (const input of row.querySelectorAll('[type="number"]')) {
        expect(box(input).right).toBeLessThanOrEqual(box(row).right + 0.5);
      }
    });

    it("works around a number input with step buttons", async () => {
      const { input, events } = picker("oklch(0.5 0.05 100)", {
        parts: `<ui-number-input data-ui="input-group" data-number-input-format="unit" data-number-input-unit="degree" lang="en">
          <span data-number-input-slot="control"><input data-ui="input" type="number" id="count" data-color-picker-slot="channel-input" data-color-picker-channel="hue" aria-label="Hue" /></span>
          <span data-input-group-slot="addon" data-input-group-align="inline-end">
            <button data-ui="button" type="button" id="more" tabindex="-1" data-number-input-slot="increment" aria-label="More"></button></span></ui-number-input>`,
      });
      await userEvent.click(at("#more"));
      expect(input.value).toBe("oklch(0.5 0.05 101)");
      expect(events()).toBe("ic");
    });

    /** A length as it computes on an element, in px. */
    function lengthOf(el: HTMLElement, value: string): number {
      const probe = document.createElement("i");
      probe.style.cssText = `position: absolute; inline-size: ${value}`;
      for (const name of [
        "--ui-slider-thumb-border-width",
        "--ui-slider-track-h",
        "--ui-slider-thumb-size",
        "--_color-picker-thumb-border",
      ]) {
        probe.style.setProperty(name, style(el, name));
      }
      el.parentElement!.append(probe);
      const px = probe.getBoundingClientRect().width;
      probe.remove();
      return px;
    }
  });

  it("cleans up when it leaves the page, and starts again", async () => {
    const { el, input } = picker("var(--color-primary)", { field: "readonly" });
    const parent = el.parentElement!;
    el.remove();
    expect(el.hasAttribute("data-color-picker-state")).toBe(false);
    expect(part("area")).toBeNull();
    expect(el.style.length).toBe(0);
    input.readOnly = false;
    parent.append(el);
    expect(el.getAttribute("data-color-picker-state")).toBe("ready");
    slide("#third", 100);
    expect(input.value).toMatch(/100\)$/);
  });
});

it("paints its swatches and thumb when a policy blocks style attributes", async () => {
  const outer = document.createElement("iframe");
  outer.srcdoc = `<!doctype html><html><head>
    <meta http-equiv="Content-Security-Policy" content="style-src-attr 'none'">
    <style>${kitCss()}</style></head><body></body></html>`;
  const loaded = new Promise((done) => outer.addEventListener("load", done, { once: true }));
  document.body.append(outer);
  await loaded;
  const doc = outer.contentDocument!;
  // upgraded here, then moved: the script is this page's, and the policy is the frame's
  const host = document.createElement("div");
  host.innerHTML = `<ui-color-picker>${AREA}${LIST.replace("FIELD", `value="oklch(0.5 0.1 259)"`)}</ui-color-picker>`;
  document.body.append(host);
  doc.body.append(host);
  const seen = (selector: string, property: string) =>
    doc.defaultView!.getComputedStyle(doc.querySelector(selector)!).getPropertyValue(property);
  const root = doc.querySelector("ui-color-picker")!;
  expect(root.getAttribute("data-color-picker-state")).toBe("ready");
  expect(seen("li:last-child [data-color-picker-slot]", "background-image")).toContain(
    "rgb(14, 165, 233)",
  );
  expect(Number(seen('[data-color-picker-slot="thumb"]', "--_color-picker-x"))).toBeCloseTo(0.25);
  // the policy is really on
  const late = doc.createElement("p");
  late.setAttribute("style", "color: red");
  doc.body.append(late);
  expect(late.style.length).toBe(0);
  outer.remove();
});

describe.runIf(chromium)("color picker on touch and in forced colors", () => {
  useKit();
  beforeEach(() => page.viewport(400, 800));

  it("grows its sliders to 44px, and leaves the thumbs their size", async () => {
    await held.emulateTouch(true);
    try {
      picker("#0ea5e9");
      await frame();
      expect(at("#third").getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(part("thumb").getBoundingClientRect().width).toBeCloseTo(
        lengthPx("var(--ui-slider-thumb-size)"),
        1,
      );
      expect(style(part("area"), "touch-action")).toBe("none");
    } finally {
      await held.emulateTouch(false);
    }
  });

  it("keeps its colors in forced colors", async () => {
    await held.emulateForcedColors(true);
    try {
      picker("#0ea5e9");
      const plain = document.createElement("i");
      document.body.append(plain);
      for (const name of ["area", "thumb", "swatch"]) {
        expect(style(part(name), "forced-color-adjust"), name).toBe("none");
      }
      expect(style(part("swatch"), "background-image")).toContain("gradient");
      expect(style(at("#third"), "--ui-slider-track-bg")).toContain("longer hue");
      expect(style(at("#third"), "forced-color-adjust")).toBe("none");
      at("#across").focus();
      await userEvent.keyboard("{ArrowRight}");
      expect(style(part("thumb"), "outline-width")).not.toBe("0px");
    } finally {
      await held.emulateForcedColors(false);
    }
  });
});
