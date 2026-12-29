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
  ["toggle", `<label data-ui="toggle"><input type="checkbox" />a</label>`, "label", "input"],
  [
    "input-group",
    `<div data-ui="input-group"><input data-input-group-slot="input" /></div>`,
    "[data-ui]",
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
