"use strict";

/**
 * @fileoverview The field wrapper: `data-field-slot` parts take their
 * grid rows, the hint/error crossfade follows `:user-invalid`, and `data-field-orientation="horizontal"`
 * lays the control beside its label. A `value` slot shares the label's row, inside the
 * label or beside it.
 */

import { describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { mount, style, useCss, useKit } from "../../../test/browser.ts";

const FIELD = `<div data-ui="field">
  <label data-field-slot="label" for="f">Email</label>
  <input id="f" type="email" required />
  <div data-field-slot="description">
    <span data-field-slot="hint">We never share it.</span>
    <span data-field-slot="error">Enter a valid address.</span>
  </div>
</div>`;

describe("field slots and validation", () => {
  useKit();
  useCss(`[data-field-slot] { transition: none; }`);

  it("places label, control, and description on grid rows 1, 2, and 3", () => {
    const root = mount(FIELD);
    const row = (selector: string) => style(root.querySelector(selector)!, "grid-row-start");
    expect(style(root, "display")).toBe("grid");
    expect(row("[data-field-slot='label']")).toBe("1");
    expect(row("input")).toBe("2");
    expect(row("[data-field-slot='description']")).toBe("3");
  });

  it("shows the hint until the user commits an invalid value, then the error", async () => {
    const root = mount(FIELD);
    const visibility = (selector: string) => style(root.querySelector(selector)!, "visibility");
    expect(visibility("[data-field-slot='hint']")).toBe("visible");
    expect(visibility("[data-field-slot='error']")).toBe("hidden");
    await userEvent.click(root.querySelector("input")!);
    await userEvent.keyboard("nope");
    // not Tab: with nothing else to focus, Firefox keeps focus here
    root.querySelector("input")!.blur();
    expect(visibility("[data-field-slot='hint']")).toBe("hidden");
    expect(visibility("[data-field-slot='error']")).toBe("visible");
  });

  it("lays a horizontal field out as a flex row", () => {
    const root = mount(`<label data-ui="field" data-field-orientation="horizontal">
      <input type="checkbox" />
      <span data-field-slot="label">Subscribe</span>
    </label>`);
    expect(style(root, "display")).toBe("flex");
    expect(style(root, "flex-direction")).toBe("row");
  });
});

describe("the value slot", () => {
  useKit();

  const LONG = "The amount of storage this workspace has used so far this month";
  const inside = (label: string) => `<div data-ui="field" style="inline-size: 240px">
    <label data-field-slot="label" for="v"><span data-text>${label}</span>
      <span data-field-slot="value">52/100 GB</span></label>
    <meter data-ui="meter" id="v" max="100" value="52" data-control></meter>
  </div>`;
  const beside = (label: string) => `<div data-ui="field" style="inline-size: 240px">
    <label data-field-slot="label" for="v" data-text>${label}</label>
    <output data-field-slot="value" for="v">52/100 GB</output>
    <input type="range" id="v" data-control />
    <div data-field-slot="description"><span data-field-slot="hint">Hint</span></div>
  </div>`;
  const box = (root: HTMLElement, selector: string) =>
    root.querySelector(selector)!.getBoundingClientRect();

  it.each([
    ["inside the label", inside],
    ["beside the label", beside],
  ])("sits at the end of the label's row, above a full-width control: %s", (_, field) => {
    const root = mount(field("Storage"));
    for (const dir of ["ltr", "rtl"]) {
      root.dir = dir;
      const outer = root.getBoundingClientRect();
      const value = box(root, "[data-field-slot='value']");
      const text = box(root, "[data-text]");
      const control = box(root, "[data-control]");
      const end = dir === "ltr" ? outer.right - value.right : value.left - outer.left;
      expect(end, dir).toBeCloseTo(0, 0);
      expect(value.top < text.bottom && text.top < value.bottom, dir).toBe(true);
      expect(control.top, dir).toBeGreaterThanOrEqual(value.bottom);
      expect(control.width, dir).toBeCloseTo(240, 0);
    }
  });

  it.each([
    ["inside the label", inside],
    ["beside the label", beside],
  ])("a long label wraps and never meets the value: %s", (_, field) => {
    const root = mount(field(LONG));
    const value = box(root, "[data-field-slot='value']");
    const text = box(root, "[data-text]");
    expect(text.right).toBeLessThan(value.left);
    expect(text.height).toBeGreaterThan(value.height * 1.5);
    expect(value.right).toBeLessThanOrEqual(root.getBoundingClientRect().right + 0.5);
  });

  it("is small, muted, and tabular, and a utility still wins", () => {
    const root = mount(`<div data-ui="field">
      <label data-field-slot="label">Size <span data-field-slot="value">4</span></label>
      <output data-field-slot="value" style="--text: rgb(1, 2, 3)">4</output>
      <p data-probe style="color: var(--color-muted-foreground); font-size: var(--font-size-xs)"></p>
    </div>`);
    const value = root.querySelector("label > [data-field-slot='value']")!;
    const probe = root.querySelector("[data-probe]")!;
    expect(style(value, "color")).toBe(style(probe, "color"));
    expect(style(value, "font-size")).toBe(style(probe, "font-size"));
    expect(style(value, "font-variant-numeric")).toBe("tabular-nums");
    expect(style(root.querySelector("output")!, "color")).toBe("rgb(1, 2, 3)");
  });

  it("sits at the end of a horizontal field", () => {
    const root =
      mount(`<label data-ui="field" data-field-orientation="horizontal" style="inline-size: 240px">
      <input type="checkbox" /><span data-field-slot="label">Seats</span>
      <span data-field-slot="value">3</span></label>`);
    expect(box(root, "[data-field-slot='value']").right).toBeCloseTo(
      root.getBoundingClientRect().right,
      0,
    );
  });

  // The kit without the rules this slot added is the layout from before it existed
  it("leaves a field without a value exactly as it was", () => {
    const FIELDS = [FIELD, FIELD.replace("Email", LONG)].join("");
    const measure = () =>
      [
        ...document.querySelectorAll<HTMLElement>("[data-ui~='field'], [data-ui~='field'] *"),
      ].flatMap((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const { display, gridTemplateColumns, gap, minInlineSize } = getComputedStyle(el);
        return [x, y, width, height, display, gridTemplateColumns, gap, minInlineSize].join(" ");
      });
    mount(`<div style="inline-size: 240px">${FIELDS}</div>`);
    const now = measure();
    const label = document.querySelector("[data-field-slot='label']")!;
    expect(style(label, "display")).toBe("block");
    expect(style(document.querySelector("[data-ui='field']")!, "grid-template-columns")).toBe(
      "240px",
    );
    const removed: [CSSGroupingRule, number, string][] = [];
    const strip = (parent: CSSGroupingRule | CSSStyleSheet) => {
      for (let i = parent.cssRules.length - 1; i >= 0; i--) {
        const rule = parent.cssRules[i]!;
        if (rule instanceof CSSStyleRule) {
          if (rule.selectorText.includes(`:has(> [data-field-slot~="value"])`)) {
            removed.push([parent as CSSGroupingRule, i, rule.cssText]);
            parent.deleteRule(i);
          }
        } else if (rule instanceof CSSGroupingRule) strip(rule);
      }
    };
    for (const sheet of document.styleSheets) strip(sheet);
    expect(removed.length).toBeGreaterThan(3);
    expect(measure()).toEqual(now);
    for (const [parent, index, text] of removed.reverse()) parent.insertRule(text, index);
  });
});
