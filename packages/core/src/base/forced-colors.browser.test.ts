"use strict";

/**
 * @fileoverview Forced colors (Windows High Contrast): the mode paints a transparent outline,
 * so no control may have one with a width at rest, and it drops backgrounds, so the parts
 * drawn with them opt out and use system colors.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, server } from "vite-plus/test/browser/context";
import { mount, settled, style, tabTo, useCss, useKit } from "../../test/browser.ts";

const held = commands as unknown as { emulateForcedColors(enabled: boolean): Promise<void> };

/** Markup, the element that draws the outline, and the one that takes focus. */
const CONTROLS: [name: string, html: string, drawn: string, focused: string][] = [
  ["button", `<button data-ui="button">a</button>`, "button", "button"],
  ["badge", `<a href="#x" data-ui="badge">a</a>`, "a", "a"],
  ["input", `<input data-ui="input" />`, "input", "input"],
  ["textarea", `<textarea data-ui="textarea"></textarea>`, "textarea", "textarea"],
  ["select", `<select data-ui="select"><option>a</option></select>`, "select", "select"],
  ["checkbox", `<input type="checkbox" data-ui="checkbox" />`, "input", "input"],
  ["switch", `<input type="checkbox" role="switch" data-ui="switch" />`, "input", "input"],
  ["radio", `<input type="radio" data-ui="radio" />`, "input", "input"],
  [
    "rating",
    `<fieldset data-ui="rating"><input type="radio" name="r" value="1" /></fieldset>`,
    "input",
    "input",
  ],
  ["toggle", `<label data-ui="toggle"><input type="checkbox" />a</label>`, "label", "input"],
  [
    "input-group",
    `<div data-ui="input-group"><input data-input-group-slot="input" /></div>`,
    "[data-ui]",
    "input",
  ],
  [
    "number-input",
    `<ui-number-input data-ui="input-group"><span data-number-input-slot="control"><input data-ui="input" type="number" /></span></ui-number-input>`,
    "ui-number-input",
    "input",
  ],
  [
    "color-picker",
    `<ui-color-picker data-ui="color-picker"><div data-color-picker-slot="area"><input type="range" data-color-picker-slot="area-x" aria-label="a" /><span data-color-picker-slot="thumb"></span></div></ui-color-picker>`,
    "[data-color-picker-slot=thumb]",
    "input",
  ],
  [
    "password-group",
    `<div data-ui="password-group"><input data-password-group-slot="input" /></div>`,
    "[data-ui]",
    "input",
  ],
  [
    "combobox",
    `<div data-ui="combobox"><div data-combobox-slot="control"><input /></div></div>`,
    "[data-combobox-slot]",
    "input",
  ],
  [
    "accordion",
    `<div data-ui="accordion"><details><summary>a</summary>b</details></div>`,
    "summary",
    "summary",
  ],
  [
    "tree",
    `<ul data-ui="tree"><li data-tree-slot="item"><details><summary>a</summary><ul></ul></details></li></ul>`,
    "summary",
    "summary",
  ],
  [
    "resizable",
    `<ui-resizable style="--h: 100px"><div data-resizable-slot="panel"></div><div data-resizable-slot="handle" role="separator" aria-label="a" tabindex="0"></div><div data-resizable-slot="panel"></div></ui-resizable>`,
    "[role=separator]",
    "[role=separator]",
  ],
  [
    "stepper",
    `<nav data-ui="stepper"><ol data-stepper-slot="list"><li><a href="#x" data-stepper-slot="trigger"><span data-stepper-slot="marker"></span></a></li></ol></nav>`,
    "[data-stepper-slot=marker]",
    "a",
  ],
  [
    "tabs",
    `<div data-ui="tabs"><div data-tabs-slot="list"><input type="radio" id="t" name="t" checked /><label for="t" data-tabs-slot="label">a</label></div></div>`,
    "label",
    "input",
  ],
];

describe("focus outline", () => {
  useKit();
  useCss(`* { transition: none !important; }`);

  it.each(CONTROLS)("%s has none at rest and one on focus", async (_, html, drawn, focused) => {
    const root = mount(`<div>${html}</div>`);
    const at = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    expect(style(at(drawn), "outline-width")).toBe("0px");
    await tabTo(at(focused));
    expect(Number.parseFloat(style(at(drawn), "outline-width"))).toBeGreaterThan(0);
    expect(style(at(drawn), "outline-style")).toBe("solid");
  });
});

describe.runIf(server.browser === "chromium")("forced colors", () => {
  useKit();
  beforeEach(() => held.emulateForcedColors(true));
  afterEach(() => held.emulateForcedColors(false));

  it.each(["meter", "progress"])("%s keeps its track and its fill", async (name) => {
    const root = mount(
      `<div><${name} data-ui="${name}" value="0.5" max="1"></${name}><i data-canvas></i></div>`,
    );
    const bar = root.querySelector(name)!;
    await settled(bar);
    expect(matchMedia("(forced-colors: active)").matches).toBe(true);
    expect(style(bar, "forced-color-adjust")).toBe("none");
    expect(style(bar, "border-top-width")).toBe("1px");
    expect(style(bar, "border-top-color")).not.toBe(style(bar, "background-color"));
    if (name === "meter") expect(style(bar, "background-image")).toContain("linear-gradient");
  });

  it("a single slider keeps its track, fill, and handle", () => {
    const input = mount(`<div><input type="range" /></div>`).querySelector("input")!;
    expect(style(input, "forced-color-adjust")).toBe("none");
    expect(style(input, "--ui-slider-track-border-color").toLowerCase()).toBe("canvastext");
    expect(style(input, "--ui-slider-fill-bg").toLowerCase()).toBe("highlight");
  });

  /** A system color as this engine resolves it, outside the mode's own adjustment. */
  const system = (name: string) => {
    const probe = document.createElement("i");
    probe.style.cssText = `forced-color-adjust: none; color: ${name}`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };

  /** Markup with one element on and one off, and the part that shows which. */
  const STATES: [name: string, html: (on: boolean) => string, part: string][] = [
    ["checkbox", (on) => `<input type="checkbox" ${on ? "checked" : ""} />`, "input"],
    ["radio", (on) => `<input type="radio" data-ui="radio" ${on ? "checked" : ""} />`, "input"],
    [
      "switch",
      (on) => `<label><input type="checkbox" role="switch" ${on ? "checked" : ""} /></label>`,
      "input",
    ],
    [
      "toggle",
      (on) => `<label data-ui="toggle"><input type="checkbox" ${on ? "checked" : ""} />a</label>`,
      "label",
    ],
    ...["command", "autocomplete", "combobox"].map(
      (name): [string, (on: boolean) => string, string] => [
        `${name} option`,
        (on) =>
          `<div data-ui="${name}"><div data-ui="button" data-button-variant="ghost" data-${name}-slot="item" ${on ? `data-${name}-state="highlighted"` : ""}>a</div></div>`,
        `[data-${name}-slot]`,
      ],
    ),
  ];

  it.each(STATES)("%s: on takes the selected colors, off does not", async (_, html, part) => {
    const root = mount(
      `<div style="--bg: red"><section>${html(false)}</section><section>${html(true)}</section></div>`,
    );
    const [off, on] = [...root.querySelectorAll<HTMLElement>(`section ${part}`)];
    await settled(on);
    expect(style(on, "forced-color-adjust")).toBe("none");
    expect(style(on, "background-color")).toBe(system("Highlight"));
    expect(style(off, "forced-color-adjust")).toBe("auto");
  });

  it("a rating keeps its stars: a system outline, and a fill only up to the score", async () => {
    const root = mount(
      `<div><fieldset data-ui="rating">` +
        `<input type="radio" name="r" value="1" checked /><input type="radio" name="r" value="2" />` +
        `</fieldset><meter data-ui="rating" max="5" value="2.5"></meter></div>`,
    );
    const [on, off] = [...root.querySelectorAll("input")];
    for (const star of [on, off]) {
      expect(style(star, "forced-color-adjust")).toBe("none");
      expect(style(star, "background-color", "::before")).toBe(system("CanvasText"));
      expect(style(star, "background-color", "::after")).toBe(system("Highlight"));
    }
    // the solid star over the outlined one: shape as well as color
    expect(style(on, "opacity", "::after")).toBe("1");
    expect(style(off, "opacity", "::after")).toBe("0");
    expect(style(on, "mask-image", "::after")).not.toBe(style(on, "mask-image", "::before"));

    const meter = root.querySelector("meter")!;
    expect(style(meter, "forced-color-adjust")).toBe("none");
    expect(style(meter, "background-image")).toContain(system("Highlight"));
    expect(style(meter, "background-image")).toContain(system("CanvasText"));

    await tabTo(on);
    expect(style(on, "outline-color")).toBe(system("CanvasText"));
  });

  it("a timeline keeps its dots and connectors, and marks the current item", () => {
    const item = (li: string, marker: string) =>
      `<li ${li}><span data-timeline-slot="marker">${marker}</span><div data-timeline-slot="content">a</div></li>`;
    const markers = mount(
      `<ol data-ui="timeline">${item("", "")}${item(`aria-current="step"`, "2")}${item("", "3")}</ol>`,
    ).querySelectorAll("[data-timeline-slot=marker]");
    const [dot, current, upcoming] = [...markers];
    const canvas = system("Canvas");
    // an empty marker has no box of its own: the mode would paint a transparent border
    expect(style(dot!, "border-top-width")).toBe("0px");
    expect(Number.parseFloat(style(dot!, "border-top-width", "::before"))).toBeGreaterThan(0);
    expect(style(dot!, "border-top-color", "::before")).not.toBe(canvas);
    for (const marker of [dot!, current!]) {
      expect(style(marker, "border-inline-start-width", "::after")).toBe("2px");
      expect(style(marker, "border-inline-start-color", "::after")).not.toBe(canvas);
    }
    expect(style(current!, "background-image")).toContain(system("Highlight"));
    expect(style(current!, "background-color")).toBe(canvas);
    expect(style(current!, "color")).toBe(system("HighlightText"));
    expect(style(upcoming!, "forced-color-adjust")).toBe("auto");
  });

  it("a tree outlines the current page and a checked leaf", () => {
    const root = mount(
      `<ul data-ui="tree"><li data-tree-slot="item"><a href="#" aria-current="page">a</a></li>` +
        `<li data-tree-slot="item"><label><input type="checkbox" name="t" checked />b</label></li>` +
        `<li data-tree-slot="item"><a href="#">c</a></li></ul>`,
    );
    const [current, checked, plain] = [...root.children];
    for (const item of [current!, checked!]) {
      expect(style(item, "outline-width", "::before")).toBe("2px");
      expect(style(item, "outline-color", "::before")).toBe(system("Highlight"));
    }
    expect(style(plain!, "outline-style", "::before")).toBe("none");
  });

  it("a resizable handle keeps its line and its grip, and takes Highlight on focus", async () => {
    const root = mount(
      `<ui-resizable style="--h: 100px"><div data-resizable-slot="panel"></div>` +
        `<div data-resizable-slot="handle" role="separator" aria-label="a" tabindex="0"><span data-resizable-slot="grip"></span></div>` +
        `<div data-resizable-slot="panel"></div></ui-resizable>`,
    );
    const handle = root.querySelector("[role=separator]")!;
    const grip = handle.firstElementChild!;
    for (const part of [handle, grip]) {
      expect(style(part, "background-color")).toBe(system("CanvasText"));
    }
    await tabTo(handle as HTMLElement);
    await settled(handle);
    expect(style(handle, "background-color")).toBe(system("Highlight"));
  });

  it("a sidebar shows its edges, and in a rail the branch the page is in", () => {
    const sidebar = (attributes: string, layout = "none") => {
      const root = mount(
        `<ui-resizable data-ui="sidebar-layout" data-sidebar-breakpoint="${layout}"><aside data-ui="sidebar" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" ${attributes}><nav data-sidebar-slot="content"><ul data-ui="tree"><li data-tree-slot="item"><details><summary><svg></svg><span data-tree-slot="label">a</span></summary><ul><li data-tree-slot="item"><a href="#" aria-current="page">b</a></li></ul></details></li></ul></nav></aside><div data-resizable-slot="handle" role="separator" aria-label="a"></div><main data-resizable-slot="panel"></main></ui-resizable>`,
      );
      return { side: root.children[0]!, handle: root.children[1]!, main: root.children[2]! };
    };
    expect(style(sidebar("").handle, "background-color")).toBe(system("CanvasText"));
    const { side } = sidebar('data-sidebar-variant="floating"');
    expect(style(side, "border-left-width")).toBe("1px");
    expect(style(side, "border-left-color")).toBe(system("CanvasText"));
    const { main } = sidebar('data-sidebar-variant="inset"');
    expect(style(main, "outline-style")).toBe("solid");
    expect(style(main, "outline-color")).toBe(system("CanvasText"));
    const rail = sidebar('data-sidebar-collapse="icon" data-resizable-collapsed="true"').side;
    const item = rail.querySelector("li")!;
    expect(style(item, "outline-width", "::before")).toBe("2px");
    expect(style(item, "outline-color", "::before")).toBe(system("Highlight"));
    const sheet = sidebar("", "2xl").side as HTMLElement;
    sheet.showPopover();
    expect(style(sheet, "border-right-width")).toBe("1px");
    expect(style(sheet, "border-right-color")).toBe(system("CanvasText"));
    sheet.hidePopover();
  });

  it("a selectable tree outlines a checked row and its group, and the row with focus", async () => {
    const row = (id: string, on = "") =>
      `<label id="${id}"><input type="radio" name="t" ${on} />${id}</label>`;
    const root = mount(
      `<ul data-ui="tree" data-tree-variant="selectable"><li data-tree-slot="item">${row("a", "checked")}` +
        `<details open><summary aria-label="a contents"></summary><ul><li data-tree-slot="item">${row("b")}</li></ul></details></li></ul>`,
    );
    const item = root.firstElementChild!;
    expect(style(item, "outline-color", "::before")).toBe(system("Highlight"));
    expect(style(item, "outline-width", "::before")).toBe("2px");
    expect(style(item, "outline-width")).toBe("1px");
    const label = root.querySelector("#a")!;
    await tabTo(label.querySelector("input")!);
    await settled(label);
    expect(Number.parseFloat(style(label, "outline-width"))).toBeGreaterThan(0);
    expect(style(label, "outline-style")).not.toBe("none");
  });

  it("the checked tab is marked, in the pill and its label", async () => {
    const root = mount(
      `<div data-ui="tabs"><div data-tabs-slot="list"><div data-tabs-slot="indicator"></div>` +
        `<input type="radio" id="t1" name="t" checked /><label for="t1" data-tabs-slot="label">a</label>` +
        `<input type="radio" id="t2" name="t" /><label for="t2" data-tabs-slot="label">b</label></div></div>`,
    );
    const [on, off] = [...root.querySelectorAll("label")];
    await settled(on);
    expect(style(root.querySelector("[data-tabs-slot=indicator]")!, "background-color")).toBe(
      system("Highlight"),
    );
    expect(style(on, "color")).toBe(system("HighlightText"));
    expect(style(off, "forced-color-adjust")).toBe("auto");
  });
});
