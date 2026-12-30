"use strict";

/**
 * @fileoverview The segmented control: one real radio per label, the indicator over the
 * checked one (its own, in every control on the page and inside tabs), the state hooks in
 * order, and keyboard, disabled, and unchecked behavior.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, server, userEvent } from "vite-plus/test/browser/context";
import {
  frame,
  mount,
  parkPointer,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const held = commands as unknown as {
  emulateTouch(enabled: boolean): Promise<void>;
  mouseDown(): Promise<void>;
  mouseUp(): Promise<void>;
};

const CONTROL = (name: string, checked = 1, attrs = "") => `<ui-segmented-control
    role="radiogroup" aria-label="${name}" ${attrs}>
  <span data-segmented-control-slot="indicator" aria-hidden="true"></span>
  ${["One", "Second", "Three"]
    .map(
      (text, i) => `<label data-segmented-control-slot="label"><input type="radio"
        name="${name}" value="${i + 1}" ${i + 1 === checked ? "checked" : ""} />${text}</label>`,
    )
    .join("")}
</ui-segmented-control>`;

const labels = (root: Element) => [
  ...root.querySelectorAll<HTMLElement>("[data-segmented-control-slot='label']"),
];
const indicator = (root: Element) =>
  root.querySelector<HTMLElement>("[data-segmented-control-slot='indicator']")!;

/** Asserts that the indicator covers exactly this label. */
function covers(root: Element, label: Element, note: string): void {
  const pill = indicator(root).getBoundingClientRect();
  const box = label.getBoundingClientRect();
  for (const side of ["left", "right", "top", "bottom"] as const) {
    expect(pill[side], `${note}: ${side}`).toBeCloseTo(box[side], 0);
  }
}

describe("segmented control", () => {
  beforeEach(parkPointer);
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);

  it("covers the checked label, in both forms, and follows a click", async () => {
    const root = mount(`<div>
      <div>${CONTROL("tag")}</div>
      <div>${CONTROL("attr").replaceAll("ui-segmented-control", "div").replace("<div", `<div data-ui="segmented-control"`)}</div>
    </div>`);
    for (const control of root.children) {
      const [first, second] = labels(control);
      covers(control, first!, "at rest");
      await userEvent.click(second!);
      expect(second!.querySelector("input")!.checked).toBe(true);
      covers(control, second!, "after a click");
      expect(style(second!, "color")).not.toBe(style(first!, "color"));
    }
  });

  it("covers the checked label right to left, and with an inset", () => {
    const root = mount(`<div dir="rtl">${CONTROL("rtl", 3)}</div>`);
    covers(root, labels(root)[2]!, "rtl");
    root.dir = "ltr";
    root.style.setProperty("--ui-segmented-control-indicator-inset", "3px");
    const pill = indicator(root).getBoundingClientRect();
    expect(pill.left - labels(root)[2]!.getBoundingClientRect().left).toBeCloseTo(3, 0);
  });

  it("keeps its own anchor beside another control and inside tabs", () => {
    const root = mount(`<ui-tabs>
      <div data-tabs-slot="list" role="tablist">
        <div data-tabs-slot="indicator" aria-hidden="true"></div>
        <input type="radio" name="t" id="t1" checked /><label for="t1" data-tabs-slot="label" data-tab>Tab</label>
        <input type="radio" name="t" id="t2" /><label for="t2" data-tabs-slot="label">Other</label>
      </div>
      <div data-tabs-slot="panel"><div>${CONTROL("a", 1)}</div><div>${CONTROL("b", 3)}</div></div>
      <div data-tabs-slot="panel"></div>
    </ui-tabs>`);
    const [a, b] = root.querySelectorAll("ui-segmented-control");
    covers(a!, labels(a!)[0]!, "first");
    covers(b!, labels(b!)[2]!, "second");
    const tab = root.querySelector("[data-tab]")!.getBoundingClientRect();
    const pill = root.querySelector("[data-tabs-slot='indicator']")!.getBoundingClientRect();
    expect(pill.left).toBeCloseTo(tab.left, 0);
    expect(pill.top).toBeCloseTo(tab.top, 0);
  });

  it("submits its value, moves with the arrow keys, and resets", async () => {
    const form = mount(`<form>${CONTROL("plan")}</form>`) as HTMLFormElement;
    form.querySelector<HTMLInputElement>("input:checked")!.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(new FormData(form).get("plan")).toBe("2");
    covers(form, labels(form)[1]!, "after an arrow key");
    form.reset();
    expect(new FormData(form).get("plan")).toBe("1");
    covers(form, labels(form)[0]!, "after a reset");
  });

  it("hides the indicator while nothing is checked", () => {
    const root = mount(`<div>${CONTROL("none", 0)}</div>`);
    expect(style(indicator(root), "display")).toBe("none");
  });

  it("fills its container with --w: 100%, and is as wide as its labels otherwise", () => {
    const root = mount(`<div style="inline-size: 600px">
      ${CONTROL("full", 1, `style="--w: 100%"`)}${CONTROL("fit")}</div>`);
    const [full, fit] = root.querySelectorAll("ui-segmented-control");
    expect(full!.getBoundingClientRect().width).toBeCloseTo(600, 0);
    const last = labels(full!)[2]!.getBoundingClientRect();
    expect(full!.getBoundingClientRect().right - last.right).toBeLessThan(6);
    expect(fit!.getBoundingClientRect().width).toBeLessThan(300);
  });

  const HOOKS = [
    "--checked: rgb(1, 0, 0)",
    "--checked-hover: rgb(2, 0, 0)",
    "--checked-active: rgb(3, 0, 0)",
    "--hover: rgb(4, 0, 0)",
    "--active: rgb(5, 0, 0)",
    "--focus-visible: rgb(6, 0, 0)",
  ]
    .flatMap((hook) => ["bg", "text"].map((part) => `--ui-segmented-control-label-${part}${hook}`))
    .join("; ");

  it("reads each state hook, checked ones over plain ones", async () => {
    const root = mount(`<div style="${HOOKS}">${CONTROL("states")}<button>x</button></div>`);
    const [on, off] = labels(root);
    const both = (label: Element) => [style(label, "color"), style(label, "background-color")];
    const is = (n: number) => Array(2).fill(`rgb(${n}, 0, 0)`);
    expect(both(on!)).toEqual(is(1));
    await userEvent.hover(on!);
    expect(both(on!)).toEqual(is(2));
    await held.mouseDown();
    expect(both(on!)).toEqual(is(3));
    await held.mouseUp();
    await userEvent.hover(off!);
    expect(both(off!)).toEqual(is(4));
    await held.mouseDown();
    // Playwright's Firefox stops matching :active after the first press
    if (server.browser !== "firefox") expect(both(off!)).toEqual(is(5));
    await held.mouseUp();
    await userEvent.hover(root.querySelector("button")!);
    // an arrow key focuses and checks the option in one step
    off!.querySelector("input")!.focus();
    await userEvent.keyboard("{ArrowRight}");
    const now = root.querySelector("label:has(:checked)")!;
    // WebKit drops :focus-visible when an arrow key moves to another radio; a focus()
    // after a key press still gets it
    if (server.browser === "webkit") {
      now.querySelector("input")!.blur();
      now.querySelector("input")!.focus();
    }
    expect(both(now)).toEqual(is(6));
    expect(style(now, "box-shadow")).not.toBe(style(on!, "box-shadow"));
    expect(style(now, "outline-style")).toBe("solid");
  });

  it("ignores the pointer when disabled, through the radio or a fieldset", async () => {
    const root = mount(`<fieldset disabled style="${HOOKS}">${CONTROL("off")}</fieldset>`);
    const [on, off] = labels(root);
    expect(style(off!, "opacity")).toBe("0.5");
    const rest = style(off!, "color");
    await userEvent.hover(off!, { force: true });
    expect(style(off!, "color")).toBe(rest);
    await userEvent.hover(on!, { force: true });
    expect(style(on!, "color")).toBe("rgb(1, 0, 0)");
    await userEvent.click(off!, { force: true });
    expect(on!.querySelector("input")!.checked).toBe(true);
  });

  it.runIf(server.browser === "chromium")("keeps each label at the touch floor", async () => {
    await held.emulateTouch(true);
    try {
      const root = mount(`<div>${CONTROL("touch")}</div>`);
      await frame();
      for (const label of labels(root)) {
        expect(label.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
    } finally {
      await held.emulateTouch(false);
    }
  });
});

describe("the sliding indicator", () => {
  beforeEach(parkPointer);
  useKit();

  it("travels to the new label instead of jumping", async () => {
    const root = mount(`<div>${CONTROL("slide")}</div>`);
    await frame();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const pill = indicator(root);
    const from = pill.getBoundingClientRect().left;
    root.querySelectorAll("input")[2]!.checked = true;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    // Firefox moves an anchored box without a transition
    if (server.browser !== "firefox") expect(pill.getAnimations().length).toBeGreaterThan(0);
    await settled(pill);
    expect(pill.getBoundingClientRect().left).toBeGreaterThan(from);
    covers(root, labels(root)[2]!, "at the end");
  });
});
