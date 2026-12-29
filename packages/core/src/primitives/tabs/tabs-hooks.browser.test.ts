"use strict";

/**
 * @fileoverview Tabs take the track, indicator, and label hooks from the segmented control.
 * Nothing about their look changed when they moved, alone or under a theme that sets the
 * field or the tabs hooks, and one segmented control override now reaches both. A page that
 * loads tabs.css without segmented-control.css gets the same look from the fallbacks.
 */

import { beforeEach, afterEach, describe, expect, it } from "vite-plus/test";
import { KIT_FILES, mount, parkPointer, style, useCss, useKit } from "../../../test/browser.ts";

/** The hooks as tabs.css declared them before they moved. */
const BEFORE = `:root {
  --ui-tabs-track-p: var(--ui-field-inset-p);
  --ui-tabs-track-radius: var(--ui-field-radius);
  --ui-tabs-track-corner-shape: var(--ui-field-corner-shape);
  --ui-tabs-track-gap: var(--ui-field-gap);
  --ui-tabs-track-bg: var(--ui-field-bg);
  --ui-tabs-track-border-width: var(--ui-field-border-width);
  --ui-tabs-track-border-style: var(--ui-field-border-style);
  --ui-tabs-track-border-color: var(--ui-field-border-color);
  --ui-tabs-indicator-bg: var(--color-muted);
  --ui-tabs-indicator-corner-shape: var(--ui-field-corner-shape);
  --ui-tabs-indicator-shadow: none;
  --ui-tabs-indicator-inset: 0px;
  --ui-tabs-indicator-border-width: var(--ui-field-border-width);
  --ui-tabs-indicator-border-style: var(--ui-field-border-style);
  --ui-tabs-indicator-border-color: transparent;
  --ui-tabs-label-font-family: var(--font-family-body);
  --ui-tabs-label-font-size: var(--font-size-sm);
  --ui-tabs-label-font-weight: var(--font-weight-strong);
  --ui-tabs-label-leading: var(--leading-sm);
  --ui-tabs-label-bg: transparent;
  --ui-tabs-label-bg--hover: transparent;
  --ui-tabs-label-bg--active: transparent;
  --ui-tabs-label-text: var(--color-muted-foreground);
  --ui-tabs-label-text--hover: var(--color-foreground);
  --ui-tabs-label-text--active: var(--color-foreground);
  --ui-tabs-label-px: var(--ui-field-px);
  --ui-tabs-label-py: calc(var(--ui-field-py) / 2);
  --ui-tabs-label-min-h: calc(var(--spacing) * 7);
  --ui-tabs-label-ring-color: var(--ui-field-ring-color);
}`;

const TABS = (name: string, attrs = "") => `<ui-tabs ${attrs}>
  <div data-tabs-slot="list" role="tablist">
    <div data-tabs-slot="indicator" aria-hidden="true"></div>
    <input type="radio" name="${name}" id="${name}-1" checked /><label for="${name}-1" data-tabs-slot="label">One</label>
    <input type="radio" name="${name}" id="${name}-2" /><label for="${name}-2" data-tabs-slot="label">Two</label>
  </div>
  <div data-tabs-slot="panel">1</div><div data-tabs-slot="panel">2</div>
</ui-tabs>`;
const PAGE = `<div>${TABS("a")}${TABS("b", `data-tabs-orientation="vertical"`)}
  ${TABS("c", `data-tabs-variant="underline"`)}</div>`;

const sheets: HTMLStyleElement[] = [];
/** Adds a stylesheet, removed after the test. */
function css(text: string): HTMLStyleElement {
  const sheet = document.createElement("style");
  sheet.textContent = text;
  document.head.append(sheet);
  sheets.push(sheet);
  return sheet;
}

/** Every computed standard property of every part, with its box. */
function look(): string[] {
  return [...document.querySelectorAll("[data-tabs-slot]")].flatMap((el, i) => {
    const computed = getComputedStyle(el);
    const { x, y, width, height } = el.getBoundingClientRect();
    return [
      `${i} box ${x} ${y} ${width} ${height}`,
      ...Array.from(computed)
        .filter((name) => !name.startsWith("--"))
        .map((name) => `${i} ${name}: ${computed.getPropertyValue(name)}`),
    ];
  });
}

/** Every hook that moved, as it resolves on the root: the states at rest do not show too. */
function hooks(): string[] {
  return [...BEFORE.matchAll(/^ {2}(--ui-tabs-[\w-]+):/gm)].map(
    ([, name]) => `${name}: ${style(document.documentElement, name!).replace(/\s+/g, " ").trim()}`,
  );
}

const SEGMENTED = "primitives/segmented-control/segmented-control.css";

describe.each([
  ["with segmented-control.css", KIT_FILES],
  ["without segmented-control.css", KIT_FILES.filter((file) => file !== SEGMENTED)],
])("the tabs hooks, %s", (_, files) => {
  useKit(files);
  useCss(`*, *::before, *::after { transition: none !important; }`);
  afterEach(() => {
    for (const sheet of sheets.splice(0)) sheet.remove();
  });

  it("loads the stylesheets this case is about", () => {
    const loaded = style(document.documentElement, "--ui-segmented-control-track-p") !== "";
    expect(loaded).toBe(files.includes(SEGMENTED));
  });

  it.each([
    ["with nothing overridden", ""],
    [
      "under a theme that sets the field hooks",
      `--ui-field-radius: 14px; --ui-field-inset-p: 5px; --ui-field-bg: rgb(9, 8, 7);
       --ui-field-border-width: 3px; --ui-field-border-color: rgb(1, 2, 3); --ui-field-px: 21px;
       --ui-field-py: 13px; --ui-field-gap: 11px; --ui-field-ring-color: rgb(4, 5, 6)`,
    ],
    [
      "under a theme that sets the tabs hooks",
      `--ui-tabs-track-p: 6px; --ui-tabs-track-radius: 20px; --ui-tabs-indicator-inset: 2px;
       --ui-tabs-indicator-bg: rgb(7, 7, 7); --ui-tabs-label-text--active: rgb(8, 8, 8)`,
    ],
  ])("look the same as before the move, %s", (_name, theme) => {
    mount(PAGE);
    const before = css(BEFORE);
    css(`:root { ${theme} }`);
    const then = [...hooks(), ...look()];
    expect(then.length).toBeGreaterThan(1000);
    before.remove();
    expect([...hooks(), ...look()]).toEqual(then);
  });
});

describe("the tabs hooks and the segmented control's", () => {
  beforeEach(parkPointer);
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);
  afterEach(() => {
    for (const sheet of sheets.splice(0)) sheet.remove();
  });

  it("follow one segmented control override", () => {
    const root = mount(PAGE);
    css(`:root {
      --ui-segmented-control-track-bg: rgb(1, 1, 1);
      --ui-segmented-control-track-radius: 24px;
      --ui-segmented-control-indicator-bg: rgb(2, 2, 2);
      --ui-segmented-control-label-text: rgb(3, 3, 3);
      --ui-segmented-control-label-text--checked: rgb(4, 4, 4);
    }`);
    const part = (slot: string) => root.querySelectorAll(`[data-tabs-slot='${slot}']`);
    expect(style(part("list")[0]!, "background-color")).toBe("rgb(1, 1, 1)");
    expect(style(part("indicator")[0]!, "background-color")).toBe("rgb(2, 2, 2)");
    expect(style(part("label")[0]!, "color")).toBe("rgb(4, 4, 4)");
    expect(style(part("label")[1]!, "color")).toBe("rgb(3, 3, 3)");
    // the pill's corners are worked out from the new track radius
    const list = part("list")[0]!;
    const depth =
      part("indicator")[0]!.getBoundingClientRect().top - list.getBoundingClientRect().top;
    expect(Number.parseFloat(style(part("indicator")[0]!, "border-top-left-radius"))).toBeCloseTo(
      24 - depth,
      0,
    );
  });
});
