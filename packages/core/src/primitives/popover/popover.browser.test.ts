"use strict";

/**
 * @fileoverview The popover: `data-popover-side` / `data-popover-align`
 * pick the anchor placement, and dual-mode `--p` applies to the surface.
 */

import { describe, expect, it } from "vite-plus/test";
import { server } from "vite-plus/test/browser/context";
import {
  atWidth,
  entered,
  frame,
  mount,
  scale,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

describe("popover", () => {
  useKit();
  useCss(`[popover] { transition: none; }`);

  it("places the surface from data-popover-side and data-popover-align", () => {
    const root = mount(`<div>
      <div popover="manual" data-default>a</div>
      <div popover="manual" data-popover-side="top" data-popover-align="end" data-top-end>b</div>
      <div popover="manual" data-popover-side="right" data-right>c</div>
    </div>`);
    const area = (selector: string) => style(root.querySelector(selector)!, "position-area");
    /** The computed serialization of a position-area value, from a probe. */
    const computed = (value: string) => {
      const probe = document.createElement("div");
      probe.style.cssText = `position: fixed; position-area: ${value}`;
      document.body.append(probe);
      const result = style(probe, "position-area");
      probe.remove();
      return result;
    };
    expect(area("[data-default]")).toBe(computed("block-end inline-start"));
    expect(area("[data-top-end]")).toBe(computed("block-start span-inline-start"));
    expect(area("[data-right]")).toBe(computed("inline-end span-block-end"));
  });

  it("anchors the transform origin at the aligned corner, mirrored in RTL", () => {
    const root = mount(`<div>
      <div popover="manual" data-popover-side="right" data-popover-align="start" data-ltr>a</div>
      <div dir="rtl"><div popover="manual" data-popover-side="right" data-popover-align="start" data-rtl>b</div></div>
      <div popover="manual" data-popover-side="bottom" data-popover-align="end" data-bottom-end>c</div>
    </div>`);
    const origin = (selector: string) => {
      const el = root.querySelector<HTMLElement>(selector)!;
      el.showPopover();
      const [x, y] = style(el, "transform-origin").split(" ").map(Number.parseFloat);
      const width = el.offsetWidth;
      el.hidePopover();
      return { x, y, width };
    };
    // side=right align=start top-aligns the surface: origin at block-start, inline-start.
    const ltr = origin("[data-ltr]");
    expect([ltr.x, ltr.y]).toEqual([0, 0]);
    const rtl = origin("[data-rtl]");
    expect(rtl.y).toBe(0);
    expect(rtl.x).toBeCloseTo(rtl.width, 0);
    // side=bottom align=end: top, inline-end.
    const bottomEnd = origin("[data-bottom-end]");
    expect(bottomEnd.y).toBe(0);
    expect(bottomEnd.x).toBeCloseTo(bottomEnd.width, 0);
  });

  it("an open popover takes a scale-number --p utility over the padding hook", () => {
    const el = mount(`<div popover="manual" style="--p: 4">x</div>`) as HTMLElement;
    el.showPopover();
    expect(style(el, "display")).toBe("grid");
    expect(Number.parseFloat(style(el, "padding-inline-start"))).toBeCloseTo(scale(4), 1);
    el.hidePopover();
  });
});

/** What a surface looks like. Position is left out: the kit does not place a preview. */
const LOOK = [
  "display",
  "flex-direction",
  "gap",
  "color",
  "background-color",
  "border-width",
  "border-style",
  "border-color",
  "border-radius",
  "box-shadow",
  "padding",
  "opacity",
  "transform",
  "max-block-size",
  "font-size",
  "overflow",
] as const;
const look = (el: Element) => Object.fromEntries(LOOK.map((name) => [name, style(el, name)]));

/** Each primitive with a popover panel: its name and markup around the panel's own attributes. */
const PANELS: readonly (readonly [string, (attributes: string) => string])[] = [
  ["a bare popover", (a) => `<div><div data-panel ${a}>x</div></div>`],
  [
    "menu",
    (a) => `<div data-ui="menu"><div data-panel data-menu-slot="popover" ${a}>x</div></div>`,
  ],
  [
    "command",
    (a) =>
      `<div data-ui="command"><div data-panel data-command-slot="panel" ${a}><div data-command-slot="list">x</div></div></div>`,
  ],
  [
    "tooltip",
    (a) => `<div data-ui="tooltip"><div data-panel data-tooltip-slot="content" ${a}>x</div></div>`,
  ],
  [
    "combobox",
    (a) => `<div data-ui="combobox"><div data-panel data-combobox-slot="panel" ${a}>x</div></div>`,
  ],
  [
    "autocomplete",
    (a) =>
      `<div data-ui="autocomplete"><div data-panel data-autocomplete-slot="panel" ${a}>x</div></div>`,
  ],
  [
    "multiselect",
    (a) =>
      `<div data-ui="multiselect"><div data-panel data-multiselect-slot="panel" ${a}>x</div></div>`,
  ],
  [
    "navigation menu",
    (a) =>
      `<nav data-ui="navigation-menu"><div data-navigation-menu-slot="item"><div data-panel data-navigation-menu-slot="popover" data-navigation-menu-animation="slide-down" ${a}><div data-navigation-menu-slot="viewport">x</div></div></div></nav>`,
  ],
];

describe("popover preview form", () => {
  useKit();
  useCss(`[data-panel], [data-panel] * { transition: none !important; }`);
  const panelIn = (html: string) => mount(html).querySelector<HTMLElement>("[data-panel]")!;

  it.each(PANELS)("%s: an open preview looks like the open popover", (_, markup) => {
    const native = panelIn(markup(`popover="manual"`));
    native.showPopover();
    const expected = look(native);
    const viewport = native.querySelector("[data-navigation-menu-slot='viewport']");
    const height = viewport?.getBoundingClientRect().height;
    native.hidePopover();
    const preview = panelIn(markup(`data-ui="popover" data-popover-state="open"`));
    expect(look(preview)).toEqual(expected);
    expect(expected["display"]).not.toBe("none");
    if (height !== undefined) {
      const drawn = preview.querySelector("[data-navigation-menu-slot='viewport']")!;
      expect(drawn.getBoundingClientRect().height).toBeCloseTo(height, 0);
    }
  });

  it.each(PANELS)("%s: a preview without the open state is hidden", (_, markup) => {
    expect(style(panelIn(markup(`data-ui="popover"`)), "display")).toBe("none");
  });

  it.each(PANELS)("%s: the state never shows a closed native popover", (_, markup) => {
    const attributes = `popover="manual" data-popover-state="open"`;
    expect(style(panelIn(markup(attributes)), "display")).toBe("none");
    const named = panelIn(markup(`${attributes} data-ui="popover"`));
    expect(style(named, "display")).toBe("none");
    named.showPopover();
    expect(style(named, "display")).not.toBe("none");
    expect(style(named, "position")).toBe("fixed");
    named.hidePopover();
  });

  it("the identity changes nothing on a native popover", () => {
    const root = mount(`<div>
      <div popover="manual" data-plain>x</div><div popover="manual" data-ui="popover" data-named>x</div>
    </div>`);
    const all = (selector: string, open: boolean) => {
      const el = root.querySelector<HTMLElement>(selector)!;
      if (open) el.showPopover();
      const { display, opacity, transform, position, margin, width, height } = getComputedStyle(el);
      const area = style(el, "position-area");
      if (open) el.hidePopover();
      return { display, opacity, transform, position, margin, width, height, area };
    };
    for (const open of [false, true])
      expect(all("[data-named]", open)).toEqual(all("[data-plain]", open));
  });

  it("stays where the page puts it, keeping the side's gap as its margin", () => {
    const panel = panelIn(
      `<div style="position: relative"><div data-panel data-ui="popover" data-popover-state="open" data-popover-side="right">x</div></div>`,
    );
    expect(style(panel, "position")).toBe("static");
    expect(["none", ""]).toContain(style(panel, "position-area"));
    expect(Number.parseFloat(style(panel, "margin-inline-start"))).toBeCloseTo(scale(1.5), 1);
    expect(style(panel, "margin-block-start")).toBe("0px");
  });

  it("the inline combobox and autocomplete panels stay in flow and open", () => {
    for (const name of ["combobox", "autocomplete"]) {
      const panel = panelIn(
        `<div data-ui="${name}"><div data-panel data-${name}-slot="panel">x</div></div>`,
      );
      expect(style(panel, "display"), name).toBe("flex");
      expect(style(panel, "box-shadow"), name).toBe("none");
      expect(style(panel, "border-width"), name).toBe("0px");
    }
  });
});

describe("popover preview form with transitions on", () => {
  useKit();

  it("fades in when the state is added and is hidden after it is removed", async () => {
    const panel = mount(`<div data-ui="popover">x</div>`);
    // the first style pass holds transitions at 0s (`ui-first-style`)
    await settled(document.documentElement);
    panel.dataset["popoverState"] = "open";
    await entered();
    expect(Number.parseFloat(style(panel, "opacity"))).toBeLessThan(1);
    await settled(panel);
    expect(style(panel, "opacity")).toBe("1");
    delete panel.dataset["popoverState"];
    // Firefox has no transition on display, so it hides at once
    if (server.browser !== "firefox") expect(style(panel, "display")).toBe("grid");
    await settled(panel);
    expect(style(panel, "display")).toBe("none");
  });
});

describe("popover on a phone", () => {
  useKit();
  useCss(`[popover] { transition: none !important; }`);

  it.each([
    ["its default width", ""],
    ["a width that fits neither side of the trigger", "--w: 300px; --min-w: 0px"],
  ])("stays on the screen at %s, wherever its trigger is", async (_, width) => {
    await atWidth(390);
    for (const left of [0, 150, 320]) {
      const root = mount(`<div style="padding-inline-start: ${left}px">
        <button popovertarget="phone" type="button">Open</button>
        <div id="phone" popover style="${width}">x</div>
      </div>`);
      root.querySelector("button")!.click();
      await frame();
      const box = root.querySelector("#phone")!.getBoundingClientRect();
      expect(box.left, `trigger at ${left}: left`).toBeGreaterThanOrEqual(-0.5);
      expect(box.right, `trigger at ${left}: right`).toBeLessThanOrEqual(390.5);
    }
  });
});
