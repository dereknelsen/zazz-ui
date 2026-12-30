"use strict";

/**
 * @fileoverview The number input: its display, keys, buttons, events, forms, typing and pasting in
 * another locale, bounds, and layout.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser/context";
import {
  atWidth,
  lengthPx,
  mount,
  roundPx,
  scale,
  settled,
  style,
  tabTo,
  useKit,
} from "../../../test/browser.ts";
import type { UiNumberInput } from "./number-input.ts";
import "./number-input.ts";

const held = commands as unknown as {
  emulateTouch(enabled: boolean): Promise<void>;
  emulateForcedColors(enabled: boolean): Promise<void>;
  mouseDown(): Promise<void>;
  mouseUp(): Promise<void>;
};
const chromium = server.browser === "chromium";

const button = (name: string, attrs = "") =>
  `<button data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button"
    tabindex="-1" data-number-input-slot="${name}" aria-label="${name}" ${attrs}>
    <svg viewBox="0 0 24 24"><path d="M5 12h14" /></svg></button>`;

interface Options {
  input?: string;
  root?: string;
  /** Where the buttons go. */
  layout?: "split" | "end" | "none";
  up?: string;
  down?: string;
}

function field({ input = "", root = "", layout = "split", up = "", down = "" }: Options): string {
  const addon = (html: string, end = true) =>
    `<span data-input-group-slot="addon" ${end ? `data-input-group-align="inline-end"` : ""}>${html}</span>`;
  const buttons = {
    split: addon(button("decrement", down), false) + addon(button("increment", up)),
    end: addon(button("decrement", down) + button("increment", up)),
    none: "",
  };
  return `<ui-number-input data-ui="input-group" id="root" ${root}><span data-number-input-slot="control">
    <input data-ui="input" id="n" name="n" type="number" aria-label="Amount" ${input} /></span>${buttons[layout]}</ui-number-input>`;
}

const USD = `data-number-input-format="currency" data-number-input-currency="USD" lang="en"`;

const root = () => document.querySelector<UiNumberInput>("#root")!;
const input = () => document.querySelector<HTMLInputElement>("#n")!;
const slot = (name: string) =>
  document.querySelector<HTMLElement>(`[data-number-input-slot="${name}"]`)!;
const copy = () => slot("display")?.textContent;
const mounted = (options: Options, wrap = (html: string) => `<div>${html}</div>`) =>
  mount(wrap(field(options)));

/** The next task, after a reset or an observer. */
const task = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Records what fires on the input: i for input, c for change. */
function events(): () => string {
  let log = "";
  input().addEventListener("input", () => (log += "i"));
  input().addEventListener("change", () => (log += "c"));
  return () => {
    const seen = log;
    log = "";
    return seen;
  };
}

const press = (el: Element, type: string, init: PointerEventInit = {}) =>
  el.dispatchEvent(
    new PointerEvent(type, { isPrimary: true, bubbles: true, cancelable: true, ...init }),
  );

function paste(text: string): void {
  input().focus();
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", text);
  const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
  // Firefox empties a DataTransfer passed to the constructor
  Object.defineProperty(event, "clipboardData", { value: clipboardData });
  input().dispatchEvent(event);
}

describe("number input", () => {
  useKit();
  afterEach(() => vi.useRealTimers());

  describe("the display", () => {
    it("shows the format at rest and the number while editing, and submits the number", async () => {
      const form = mounted(
        { input: `value="1234.5" step="0.01"`, root: USD },
        (html) => `<form>${html}</form>`,
      ) as HTMLFormElement;
      expect(copy()).toBe("$1,234.50");
      expect(style(input(), "opacity")).toBe("0");
      expect(style(slot("display"), "opacity")).toBe("1");
      await tabTo(input());
      expect(style(input(), "opacity")).toBe("1");
      expect(style(slot("display"), "opacity")).toBe("0");
      expect(input().value).toBe("1234.5");
      expect(new FormData(form).get("n")).toBe("1234.5");
    });

    it("lies exactly over the input's own text, in every layout and direction", () => {
      for (const dir of ["ltr", "rtl"]) {
        for (const layout of ["split", "end", "none"] as const) {
          mounted(
            { input: `value="5"`, root: USD, layout },
            (html) => `<div dir="${dir}">${html}</div>`,
          );
          const [a, b] = [input(), slot("display")];
          const [boxA, boxB] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
          for (const side of ["left", "right", "top", "bottom"] as const) {
            expect(boxB[side], `${dir} ${layout} ${side}`).toBeCloseTo(boxA[side], 1);
          }
          for (const property of [
            "padding-left",
            "padding-right",
            "font-size",
            "font-family",
            "font-weight",
            "font-variant-numeric",
            "letter-spacing",
            "text-align",
            "color",
          ]) {
            expect(roundPx(style(b, property)), `${dir} ${layout} ${property}`).toBe(
              roundPx(style(a, property)),
            );
          }
          // a browser never sets an input's line tighter than this
          expect(style(b, "line-height")).toBe("normal");
          expect(style(a, "transition-duration")).toBe("0s");
          document.querySelector("#root")!.remove();
        }
      }
    });

    it("centers between two buttons and starts at the start anywhere else", () => {
      mounted({});
      expect(style(input(), "text-align")).toBe("center");
      root().remove();
      mounted({ layout: "end" });
      expect(style(input(), "text-align")).toBe("start");
      root().remove();
      mounted({ root: `style="--text-align: end"` });
      expect(style(input(), "text-align")).toBe("end");
    });

    it("keeps the field's size when the script starts, and on focus", () => {
      const el = mount(`<div>${field({ input: `value="5"` }).replaceAll("ui-number-input", "x-n")}
        ${field({ input: `value="5"`, root: USD })}</div>`);
      const before = el.querySelector("x-n")!.getBoundingClientRect();
      const size = () => {
        const { width, height } = root().getBoundingClientRect();
        return [width, height];
      };
      const [width, height] = [...el.querySelectorAll<HTMLElement>("#root")]
        .at(-1)!
        .getBoundingClientRect()
        .toJSON().height
        ? [before.width, before.height]
        : [0, 0];
      const live = el.querySelector("ui-number-input")!.getBoundingClientRect();
      expect(live.width).toBeCloseTo(width, 1);
      expect(live.height).toBeCloseTo(height, 1);
      const atRest = size();
      el.querySelector<HTMLInputElement>("ui-number-input input")!.focus();
      expect(size()).toEqual(atRest);
    });

    it("redraws after a reset, a value from a script, and a changed attribute", async () => {
      mounted({ input: `value="5"`, root: USD }, (html) => `<form>${html}</form>`);
      root().value = 1000;
      expect(input().value).toBe("1000");
      expect(copy()).toBe("$1,000.00");
      input().form!.reset();
      await task();
      expect(copy()).toBe("$5.00");
      root().setAttribute("data-number-input-currency", "EUR");
      await task();
      expect(copy()).toBe("€5.00");
      input().value = "7";
      root().refresh();
      expect(copy()).toBe("€7.00");
      root().value = null;
      expect(root().value).toBeNull();
      expect(root().hasAttribute("data-number-input-state")).toBe(false);
      root().removeAttribute("data-number-input-format");
      await task();
      expect(slot("display")).toBeNull();
      expect(input().hasAttribute("aria-describedby")).toBe(false);
    });

    it("shows the plain number, and warns once, when Intl can't use the attributes", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      mounted({ input: `value="5"`, root: `data-number-input-format="currency"` });
      root().value = 6;
      root().value = 7;
      expect(warn).toHaveBeenCalledTimes(1);
      expect(style(input(), "opacity")).toBe("1");
      warn.mockRestore();
    });

    it("describes the input beside the author's own ids, and leaves nothing behind", () => {
      mounted({ input: `value="5" max="5" aria-describedby="hint error"`, root: USD });
      const el = root();
      expect(input().getAttribute("aria-describedby")).toBe(`hint error ${slot("display").id}`);
      expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
      // a copy of a live one doesn't keep its ids
      const twin = el.cloneNode(true) as UiNumberInput;
      el.after(twin);
      expect(twin.querySelectorAll('[data-number-input-slot="display"]')).toHaveLength(1);
      expect(twin.querySelector('[data-number-input-slot="display"]')!.id).not.toBe(
        slot("display").id,
      );
      el.remove();
      expect(
        el.querySelectorAll('[data-number-input-slot~="display"], [role="status"]'),
      ).toHaveLength(0);
      expect(el.querySelector("input")!.getAttribute("aria-describedby")).toBe("hint error");
      expect(el.querySelector("[aria-disabled]")).toBeNull();
      expect(el.hasAttribute("data-number-input-state")).toBe(false);
    });

    it("keeps a German amount in order on a right-to-left page", () => {
      mounted(
        {
          input: `value="1234.5"`,
          root: `data-number-input-format="currency" data-number-input-currency="EUR" data-number-input-locale="de-DE"`,
        },
        (html) => `<div dir="rtl">${html}</div>`,
      );
      const text = slot("display").querySelector("bdi")!.firstChild!;
      const at = (index: number) => {
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + 1);
        return range.getBoundingClientRect().left;
      };
      expect(copy()).toBe("1.234,50\u00a0€");
      expect(at(0)).toBeLessThan(at(copy()!.length - 1));
    });

    it.runIf(chromium)("shows in forced colors", async () => {
      mounted({ input: `value="5"`, root: USD });
      await held.emulateForcedColors(true);
      try {
        expect(style(slot("display"), "opacity")).toBe("1");
        expect(style(slot("display"), "color")).toBe(style(input(), "color"));
        expect(style(input(), "opacity")).toBe("0");
      } finally {
        await held.emulateForcedColors(false);
      }
    });
  });

  describe("keys", () => {
    it.each([
      ["{ArrowUp}", "51"],
      ["{ArrowDown}", "49"],
      ["{Shift>}{ArrowUp}{/Shift}", "60"],
      ["{Shift>}{ArrowDown}{/Shift}", "40"],
      ["{PageUp}", "60"],
      ["{PageDown}", "40"],
      ["{Home}", "0"],
      ["{End}", "100"],
      ["{Alt>}{ArrowUp}{/Alt}", "51"],
    ])("%s goes from 50 to %s, with one input and one change", async (keys, value) => {
      mounted({ input: `value="50" min="0" max="100"` });
      await tabTo(input());
      const seen = events();
      await userEvent.keyboard(keys);
      expect(input().value).toBe(value);
      expect(seen()).toBe("ic");
      expect(document.activeElement).toBe(input());
    });

    it("leaves Home and End to the caret without a bound, or with Shift", async () => {
      mounted({ input: `value="50"` });
      await tabTo(input());
      await userEvent.keyboard("{End}{Home}");
      expect(input().value).toBe("50");
      // on a Mac, WebKit scrolls the page with these
      if (chromium) {
        await userEvent.keyboard("{End}{Backspace}{Home}7");
        expect(input().value).toBe("75");
      }
      root().remove();
      mounted({ input: `value="50" min="0" max="100"` });
      await tabTo(input());
      await userEvent.keyboard("{Shift>}{Home}{End}{/Shift}");
      expect(input().value).toBe("50");
    });

    it("stops End on the last valid step, and takes the author's large step", async () => {
      mounted({
        input: `value="0" min="0" max="10" step="4"`,
        root: `data-number-input-large-step="5"`,
      });
      await tabTo(input());
      await userEvent.keyboard("{End}");
      expect(input().value).toBe("8");
      expect(input().validity.valid).toBe(true);
      await userEvent.keyboard("{PageDown}");
      expect(input().value).toBe("4");
    });

    it("steps by tenths with Alt, exactly, when any number is valid", async () => {
      mounted({ input: `value="0.7" step="any" max="12"` });
      await tabTo(input());
      const seen = events();
      await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
      expect(input().value).toBe("0.8");
      expect(seen()).toBe("ic");
      await userEvent.keyboard("{Alt>}{ArrowDown}{ArrowDown}{/Alt}");
      expect(input().value).toBe("0.6");
      await userEvent.keyboard("{PageUp}");
      expect(input().value).toBe("10.6");
      await userEvent.keyboard("{PageUp}");
      expect(input().value).toBe("12");
      root().decrement();
      expect(input().value).toBe("11");
    });

    it("does nothing in a read-only field", async () => {
      mounted({ input: `value="5" min="0" max="9" readonly` });
      await tabTo(input());
      const seen = events();
      await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}{PageUp}{End}");
      paste("7");
      root().increment();
      slot("increment").click();
      expect(input().value).toBe("5");
      expect(seen()).toBe("");
      expect(slot("increment").getAttribute("aria-disabled")).toBe("true");
    });

    it.runIf(chromium)("a wheel scrolls the page and not the number", async () => {
      mounted(
        { input: `value="5"` },
        (html) => `<div>${html}<div style="--h: 3000px"></div></div>`,
      );
      await tabTo(input());
      const seen = events();
      // the native step is a default action, so only a trusted wheel shows it: the guard is up
      // while the browser decides, and down in the next task
      let guarded = false;
      document.addEventListener("wheel", () => (guarded = input().readOnly), { once: true });
      input().dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true }));
      expect(guarded).toBe(true);
      await task();
      expect(input().readOnly).toBe(false);
      expect(slot("increment").hasAttribute("aria-disabled")).toBe(false);
      expect(seen()).toBe("");
    });
  });

  describe("the buttons", () => {
    it("step once for a click, and leave focus where it was", async () => {
      mounted(
        { input: `value="5"`, root: USD },
        (html) => `<div><a href="#x" id="a">a</a>${html}</div>`,
      );
      const seen = events();
      await userEvent.click(slot("increment"));
      expect(input().value).toBe("6");
      expect(seen()).toBe("ic");
      expect(document.activeElement).toBe(document.body);
      const link = document.querySelector<HTMLElement>("#a")!;
      link.focus();
      await userEvent.click(slot("decrement"), { modifiers: ["Shift"] });
      expect(input().value).toBe("-4");
      expect(document.activeElement).toBe(link);
      expect(slot("status").textContent).toBe("-$4.00");
      await tabTo(input());
      expect(slot("status").textContent).toBe("");
      await userEvent.click(slot("increment"));
      expect(document.activeElement).toBe(input());
      expect(slot("status").textContent).toBe("");
    });

    it("repeat while held, faster after two seconds, and commit once", () => {
      vi.useFakeTimers();
      mounted({ input: `value="0"` });
      const seen = events();
      press(slot("increment"), "pointerdown");
      vi.advanceTimersByTime(399);
      expect(input().value).toBe("0");
      vi.advanceTimersByTime(1 + 80 * 4);
      expect(input().value).toBe("5");
      expect(seen()).toBe("iiiii");
      vi.advanceTimersByTime(1400);
      const before = Number(input().value);
      vi.advanceTimersByTime(400);
      expect(Number(input().value) - before).toBe(10);
      seen();
      press(slot("increment"), "pointerup");
      expect(seen()).toBe("c");
      // the click that ends a hold isn't another step
      const value = input().value;
      slot("increment").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      expect(input().value).toBe(value);
      vi.advanceTimersByTime(1000);
      expect(input().value).toBe(value);
      slot("increment").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      expect(Number(input().value)).toBe(Number(value) + 1);
    });

    it.each([
      ["leaving the button", () => press(slot("increment"), "pointerleave")],
      ["a canceled press", () => press(document.body, "pointercancel")],
      ["the window losing focus", () => window.dispatchEvent(new Event("blur"))],
      ["focus moving", () => input().focus()],
      ["the field turning read-only", () => (input().readOnly = true)],
      ["removal", () => root().remove()],
    ])("a hold stops at %s, with one change", (_, stop) => {
      vi.useFakeTimers();
      mounted({ input: `value="0"` });
      const seen = events();
      const el = input();
      press(slot("increment"), "pointerdown");
      vi.advanceTimersByTime(480);
      expect(el.value).toBe("2");
      stop();
      vi.advanceTimersByTime(1000);
      expect(el.value).toBe("2");
      expect(seen()).toBe("iic");
    });

    it("a hold stops at the bound", () => {
      vi.useFakeTimers();
      mounted({ input: `value="7" max="9"` });
      const seen = events();
      press(slot("increment"), "pointerdown");
      vi.advanceTimersByTime(3000);
      expect(input().value).toBe("9");
      expect(seen()).toBe("iic");
      expect(slot("increment").getAttribute("aria-disabled")).toBe("true");
      press(slot("increment"), "pointerup");
      expect(seen()).toBe("");
    });

    it("a real mouse can hold one", async () => {
      mounted({ input: `value="0" max="4"` });
      const seen = events();
      await userEvent.hover(slot("increment"));
      await held.mouseDown();
      await expect.poll(() => input().value, { timeout: 5000 }).toBe("4");
      await held.mouseUp();
      expect(seen()).toBe("iiiic");
      expect(document.activeElement).toBe(document.body);
    });

    it("at a bound, look disabled, stay focusable, and leave the field alone", async () => {
      mounted({ input: `value="98" min="0" max="99"` });
      expect(slot("increment").hasAttribute("aria-disabled")).toBe(false);
      slot("increment").focus();
      slot("increment").click();
      expect(slot("increment").getAttribute("aria-disabled")).toBe("true");
      expect(document.activeElement).toBe(slot("increment"));
      expect(style(root(), "opacity")).toBe("1");
      slot("increment").click();
      expect(input().value).toBe("99");
      slot("decrement").click();
      expect(slot("increment").hasAttribute("aria-disabled")).toBe(false);
      input().max = "98";
      await task();
      expect(slot("increment").getAttribute("aria-disabled")).toBe("true");
    });

    it("one the author disabled fades alone; a disabled field fades once", async () => {
      mounted({ input: `value="5"`, up: "disabled" });
      expect(style(root(), "opacity")).toBe("1");
      input().disabled = true;
      await task();
      await settled(root());
      expect(style(root(), "opacity")).toBe("0.5");
      for (const part of [input(), slot("increment"), slot("decrement")]) {
        expect(style(part, "opacity")).toBe("1");
      }
      root().increment();
      expect(input().value).toBe("5");
    });

    it.each(["increment", "decrement"])(
      "an empty field with a min of 1 goes to 1 by %s",
      (name) => {
        mounted({ input: `min="1" max="9"` });
        slot(name).click();
        expect(input().value).toBe("1");
      },
    );

    it("pressing the shell or an addon's text focuses the input", async () => {
      const el = mounted({ layout: "none", input: `value="5"` });
      const text = document.createElement("span");
      text.setAttribute("data-input-group-slot", "addon");
      text.textContent = "kg";
      root().append(text);
      await userEvent.click(text);
      expect(document.activeElement).toBe(input());
      el.remove();
    });

    it("work from anywhere with commandfor, once each", async () => {
      mounted(
        { input: `value="5"`, root: USD },
        (html) => `<div>${html}
        <button type="button" id="more" commandfor="root" command="--number-input-increment">More</button></div>`,
      );
      const seen = events();
      const event = () =>
        Object.assign(new Event("command"), {
          command: "--number-input-increment",
          source: document.querySelector("#more"),
        });
      // a polyfill's copy in the same task is dropped
      root().dispatchEvent(event());
      root().dispatchEvent(event());
      expect(input().value).toBe("6");
      await task();
      if ("CommandEvent" in window) {
        await userEvent.click(document.querySelector("#more")!);
        expect(input().value).toBe("7");
        expect(seen()).toBe("icic");
      }
    });
  });

  describe("forms", () => {
    it("a value out of range is invalid, and a step brings it back", async () => {
      mounted(
        { input: `value="5" max="100"`, root: USD },
        (html) => `<form><div data-ui="field">${html}
        <div data-field-slot="description"><span data-field-slot="error" role="alert">Too much.</span></div></div></form>`,
      );
      await userEvent.fill(input(), "200");
      input().blur();
      expect(input().matches(":user-invalid")).toBe(true);
      await expect
        .poll(() => style(document.querySelector("[data-field-slot=error]")!, "visibility"))
        .toBe("visible");
      expect(copy()).toBe("$200.00");
      slot("decrement").click();
      expect(input().value).toBe("100");
      expect(input().matches(":user-invalid")).toBe(false);
    });

    it("submits with Enter", async () => {
      const form = mounted({ input: `value="5"`, root: USD }, (html) => `<form>${html}</form>`);
      const submitted = vi.fn((event: Event) => event.preventDefault());
      form.addEventListener("submit", submitted);
      await tabTo(input());
      await userEvent.keyboard("{Enter}");
      expect(submitted).toHaveBeenCalledTimes(1);
    });
  });

  describe("another locale", () => {
    it("types a decimal comma, which can be undone", async () => {
      mounted({ input: `step="0.01"` }, (html) => `<div lang="de">${html}</div>`);
      await tabTo(input());
      const seen = events();
      await userEvent.keyboard("12,75");
      expect(input().value).toBe("12.75");
      expect(seen()).toBe("iiiii");
      const undo = server.platform === "darwin" ? "{Meta>}z{/Meta}" : "{Control>}z{/Control}";
      await userEvent.keyboard(undo);
      expect(input().value).not.toBe("12.75");
    });

    it("types its own digits", async () => {
      mounted({ input: `step="0.1"`, root: `data-number-input-locale="ar-EG"` });
      input().focus();
      for (const key of ["١", "٢", "٫", "٥"]) {
        input().dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
        );
      }
      expect(input().value).toBe("12.5");
    });

    it("takes the comma from an on-screen keyboard, which names no key", () => {
      mounted({ input: `value="12" step="0.1"` }, (html) => `<div lang="de">${html}</div>`);
      input().focus();
      const event = new InputEvent("beforeinput", {
        inputType: "insertText",
        data: ",",
        bubbles: true,
        cancelable: true,
      });
      input().dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });

    it.each([
      ["$1,234.50", USD, "1234.5"],
      ["1.234,50 €", `data-number-input-locale="de"`, "1234.5"],
      ["12,5", `data-number-input-locale="de"`, "12.5"],
      ["25%", `data-number-input-format="percent" lang="en"`, "0.25"],
      ["25%", `data-number-input-format="unit" data-number-input-unit="percent" lang="en"`, "25"],
    ])("pastes %s", (text, attrs, value) => {
      mounted({ input: `step="any"`, root: attrs });
      const seen = events();
      paste(text);
      expect(Number(input().value)).toBe(Number(value));
      expect(seen()).toBe("i");
    });
  });

  describe("layout", () => {
    let el: HTMLElement;
    const box = (name: string) => slot(name).getBoundingClientRect();
    beforeEach(() => {
      el = document.documentElement;
    });
    afterEach(() => el.removeAttribute("dir"));

    it.each([390, 1100, 1440])(
      "stacks two halves as tall as one button, at %ipx",
      async (width) => {
        await atWidth(width);
        for (const dir of ["ltr", "rtl"]) {
          el.dir = dir;
          mounted({ layout: "end", root: `data-number-input-variant="stacked"` });
          const [up, down] = [box("increment"), box("decrement")];
          const inset = lengthPx("var(--ui-field-inset-p)");
          const shell = root().getBoundingClientRect();
          expect(up.bottom).toBeCloseTo(down.top, 1);
          expect(up.height).toBeCloseTo(down.height, 1);
          expect(down.bottom - up.top).toBeCloseTo(lengthPx("var(--ui-field-h)") - 2 * inset, 0);
          expect(up.top - shell.top).toBeCloseTo(shell.bottom - down.bottom, 1);
          const gap = dir === "ltr" ? shell.right - up.right : up.left - shell.left;
          expect(gap).toBeCloseTo(up.top - shell.top, 0);
          const radius = style(slot("increment"), "border-start-start-radius");
          expect(radius).toBe(style(slot("decrement"), "border-end-end-radius"));
          expect(style(slot("increment"), "border-end-end-radius")).toBe("0px");
          expect(style(slot("decrement"), "border-start-start-radius")).toBe("0px");
          root().remove();
        }
        await atWidth(1024);
      },
    );

    it("nests a button's corners inside the shell's", () => {
      mounted({});
      const outer = Number.parseFloat(style(root(), "border-top-left-radius"));
      const inner = Number.parseFloat(style(slot("decrement"), "border-top-left-radius"));
      const inset = box("decrement").top - root().getBoundingClientRect().top;
      expect(inner).toBeGreaterThan(0);
      expect(outer - inner).toBeCloseTo(inset, 0);
    });

    it.runIf(chromium)("gives every button 44px of its own on a touch screen", async () => {
      await held.emulateTouch(true);
      try {
        for (const options of [
          {},
          { layout: "end" },
          { layout: "end", root: `data-number-input-variant="stacked"` },
        ] as Options[]) {
          mounted(options);
          const areas = ["increment", "decrement"].map((name) => {
            const b = box(name);
            const after = getComputedStyle(slot(name), "::after");
            // ::after is inset from inside the border
            const border = Number.parseFloat(style(slot(name), "border-inline-start-width"));
            const grow =
              after.content === "none" ? 0 : -Number.parseFloat(after.insetInlineStart) - border;
            return { left: b.left - grow, right: b.right + grow, height: b.height + 2 * grow };
          });
          for (const area of areas) {
            expect(area.right - area.left).toBeGreaterThanOrEqual(43.5);
            expect(area.height).toBeGreaterThanOrEqual(43.5);
          }
          const [up, down] = areas as [(typeof areas)[0], (typeof areas)[0]];
          expect(up.left).toBeGreaterThanOrEqual(down.right - 0.5);
          root().remove();
        }
      } finally {
        await held.emulateTouch(false);
      }
    });

    it("hides the browser's arrows only where there are buttons", () => {
      mounted({});
      expect(style(input(), "appearance")).toBe("textfield");
      root().remove();
      mounted({ layout: "none" });
      expect(style(input(), "appearance")).not.toBe("textfield");
      expect(Number.parseFloat(style(input(), "padding-inline-start"))).toBeCloseTo(
        lengthPx("var(--ui-field-px)"),
        1,
      );
    });

    it("takes the width utility", () => {
      mounted({ root: `style="--w: 40"` });
      expect(root().getBoundingClientRect().width).toBeCloseTo(scale(40), 0);
    });
  });

  it("is a spin button named by its label, with buttons that say what they change", async () => {
    mounted({ input: `value="5"`, root: USD });
    await expect
      .element(page.getByRole("spinbutton", { name: "Amount", exact: true }))
      .toBeInTheDocument();
  });
});
