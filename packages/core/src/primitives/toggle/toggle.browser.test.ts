"use strict";

/**
 * @fileoverview The toggle: the checked look comes from the nested
 * input through `:has()`, a disabled input dims the label, and a dual-mode
 * `--px` utility applies to the label.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  lengthPx,
  mount,
  parkPointer,
  roundPx,
  scale,
  style,
  tabTo,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const background = (el: Element) => style(el, "background-color");

describe("toggle", () => {
  useKit();
  beforeEach(parkPointer);
  useCss(`[data-ui~="toggle"] { transition: none; }`);

  it("a checked input gives the label the primary look; a disabled input dims it", () => {
    const root = mount(`<div>
      <button data-ui="button" data-button-variant="primary" data-primary>p</button>
      <label data-ui="toggle" data-off><input type="checkbox" /><span>Bold</span></label>
      <label data-ui="toggle" data-on><input type="checkbox" checked /><span>Bold</span></label>
      <label data-ui="toggle" data-disabled><input type="checkbox" disabled /><span>Bold</span></label>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    expect(background(at("[data-on]"))).toBe(background(at("[data-primary]")));
    expect(background(at("[data-off]"))).not.toBe(background(at("[data-on]")));
    expect(style(at("[data-disabled]"), "opacity")).toBe("0.6");
    expect(style(at("[data-off]"), "opacity")).toBe("1");
  });

  it("a --px utility sets the padding over the default", () => {
    const root = mount(`<div>
      <label data-ui="toggle" data-utility style="--px: 4"><input type="checkbox" /><span>a</span></label>
      <label data-ui="toggle" data-plain><input type="checkbox" /><span>b</span></label>
    </div>`);
    const px = (selector: string) =>
      Number.parseFloat(style(root.querySelector(selector)!, "padding-inline-start"));
    expect(px("[data-utility]")).toBeCloseTo(scale(4), 1);
    expect(px("[data-plain]")).not.toBeCloseTo(scale(4), 1);
  });

  it("a kbd at an end of the visible content tightens that side, as on the button", () => {
    const root = mount(`<div>
      <button data-ui="button" data-button><span>Bold</span><kbd>B</kbd></button>
      <label data-ui="toggle" data-end><input type="checkbox" /><span>Bold</span><kbd>B</kbd></label>
      <label data-ui="toggle" data-start><input type="checkbox" /><kbd>B</kbd><span>Bold</span></label>
      <label data-ui="toggle" data-only><input type="checkbox" /><kbd>B</kbd></label>
      <label data-ui="toggle" data-plain><input type="checkbox" /><span>Bold</span></label>
    </div>`);
    const pad = (selector: string, side: "start" | "end") =>
      roundPx(style(root.querySelector(selector)!, `padding-inline-${side}`));
    expect(pad("[data-end]", "end")).toBe(pad("[data-button]", "end"));
    expect(pad("[data-end]", "start")).toBe(pad("[data-plain]", "start"));
    expect(pad("[data-start]", "start")).toBe(pad("[data-button]", "end"));
    expect(pad("[data-start]", "end")).toBe(pad("[data-plain]", "end"));
    expect(pad("[data-end]", "end")).not.toBe(pad("[data-plain]", "end"));
    expect(pad("[data-only]", "start")).toBe(pad("[data-plain]", "start"));
    expect(pad("[data-only]", "end")).toBe(pad("[data-plain]", "end"));
    expect(style(root.querySelector("[data-plain]")!, "cursor")).toBe(
      style(root.querySelector("[data-button]")!, "cursor"),
    );
  });

  it.each(["default", "primary", "ghost"])(
    "%s: the focus-visible hooks theme a focused toggle that is off; a checked one keeps its look",
    async (variant) => {
      const root = mount(`<div>
        <label data-ui="toggle" data-toggle-variant="${variant}" data-unset><input type="checkbox" /><span>a</span></label>
        <div style="--ui-toggle-bg--focus-visible: rgb(1, 1, 1); --ui-toggle-text--focus-visible: rgb(2, 2, 2); --ui-toggle-border-color--focus-visible: rgb(3, 3, 3)">
          <label data-ui="toggle" data-toggle-variant="${variant}" data-off><input type="checkbox" /><span>a</span></label>
          <label data-ui="toggle" data-toggle-variant="${variant}" data-on><input type="checkbox" checked /><span>a</span></label>
        </div>
      </div>`);
      const at = (selector: string) => root.querySelector<HTMLElement>(selector)!;
      const colors = (el: Element) =>
        ["background-color", "color", "border-block-start-color"].map((name) => style(el, name));
      const [rest, checked] = [colors(at("[data-unset]")), colors(at("[data-on]"))];
      expect(colors(at("[data-off]"))).toEqual(rest);
      await tabTo(at("[data-unset] input"));
      expect(colors(at("[data-unset]"))).toEqual(rest);
      at("[data-off] input").focus();
      expect(colors(at("[data-off]"))).toEqual(["rgb(1, 1, 1)", "rgb(2, 2, 2)", "rgb(3, 3, 3)"]);
      at("[data-on] input").focus();
      expect(at("[data-on] input").matches(":focus-visible")).toBe(true);
      expect(colors(at("[data-on]"))).toEqual(checked);
    },
  );

  it("slots show their content by state, keep the icon size and the gap, and leave the rest alone", () => {
    const icon = `<svg viewBox="0 0 24 24"></svg>`;
    const root = mount(`<div>
      <label data-ui="toggle" data-slotted>
        <input type="checkbox" />
        <span data-toggle-slot="unchecked" data-off>${icon}<span>Follow</span></span>
        <span data-toggle-slot="checked" data-on>${icon}<span>Following</span></span>
        <span data-always>!</span>
      </label>
      <label data-ui="toggle" data-plain><input type="checkbox" />${icon}<span>Follow</span><span>!</span></label>
      <label data-ui="toggle" data-svg>
        <input type="checkbox" />
        <svg viewBox="0 0 24 24" data-toggle-slot="unchecked" data-off></svg>
        <svg viewBox="0 0 24 24" data-toggle-slot="checked" data-on></svg>
      </label>
    </div>`);
    const at = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    const shown = (selector: string) => at(selector).getClientRects().length > 0;
    const size = lengthPx("var(--ui-toggle-icon-size)");

    expect(shown("[data-slotted] [data-off] svg")).toBe(true);
    expect(shown("[data-slotted] [data-on] svg")).toBe(false);
    expect(shown("[data-always]")).toBe(true);
    // laid out like the same content without slots
    expect(at("[data-slotted]").getBoundingClientRect().width).toBeCloseTo(
      at("[data-plain]").getBoundingClientRect().width,
      1,
    );
    expect(at("[data-slotted] [data-off] svg").getBoundingClientRect().width).toBeCloseTo(size, 1);
    expect([shown("[data-svg] [data-off]"), shown("[data-svg] [data-on]")]).toEqual([true, false]);

    at("[data-slotted] input").click();
    at("[data-svg] input").click();
    expect(shown("[data-slotted] [data-off] svg")).toBe(false);
    expect(shown("[data-slotted] [data-on] svg")).toBe(true);
    expect(shown("[data-always]")).toBe(true);
    expect(at("[data-slotted] [data-on] svg").getBoundingClientRect().width).toBeCloseTo(size, 1);
    expect([shown("[data-svg] [data-off]"), shown("[data-svg] [data-on]")]).toEqual([false, true]);
  });

  it("slots follow a radio in a toggle group", () => {
    const toggle = (value: string) =>
      `<label data-ui="toggle"><input type="radio" name="g" value="${value}" /><span data-toggle-slot="unchecked"><i>${value}</i></span><span data-toggle-slot="checked"><b>${value}</b></span></label>`;
    const root = mount(`<ui-toggle-group>${toggle("a")}${toggle("b")}</ui-toggle-group>`);
    const [a, b] = [...root.querySelectorAll("input")];
    const shown = () =>
      [...root.querySelectorAll("i, b")]
        .filter((el) => el.getClientRects().length)
        .map((el) => el.localName);
    a!.click();
    expect(shown()).toEqual(["b", "i"]);
    b!.click();
    expect(shown()).toEqual(["i", "b"]);
  });
});
