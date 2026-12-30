"use strict";

/**
 * @fileoverview Accordion: both forms lay out the root, item, and summary from
 * the --ui-accordion-* hooks (a utility on the element wins over each), size the
 * summary icon from its hook, and rotate it when the item opens. An item opens
 * smoothly in every engine, and at rest its content is a plain block.
 */

import { describe, expect, it } from "vite-plus/test";
import { server } from "vite-plus/test/browser/context";
import {
  frame,
  lengthPx,
  mount,
  style,
  throughTransitions,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const ITEM = `<details><summary>Q<svg data-accordion-slot='marker'></svg></summary><div>A</div></details>`;

describe("accordion", () => {
  useKit();
  useCss(`
    summary > [data-accordion-slot='marker'] { transition: none; }
    [data-hooked] {
      --ui-accordion-display: grid;
      --ui-accordion-item-display: grid;
      --ui-accordion-summary-justify: start;
      --ui-accordion-summary-min-h: calc(var(--spacing) * 10);
    }
  `);

  it("sizes the summary icon from --ui-accordion-icon-size in tag and attribute form", () => {
    const root = mount(`<div>
      <ui-accordion data-tag>${ITEM}</ui-accordion>
      <div data-ui="accordion" data-attr>${ITEM}</div>
    </div>`);
    const size = lengthPx("var(--ui-accordion-icon-size)");
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const icon = root.querySelector(`${selector} summary > [data-accordion-slot='marker']`)!;
      expect(Number.parseFloat(style(icon, "inline-size")), selector).toBeCloseTo(size, 1);
    }
  });

  it("lays out the root, item, and summary from the --ui-accordion-* hooks", () => {
    const root = mount(`<div>
      <ui-accordion data-tag>${ITEM}</ui-accordion>
      <div data-ui="accordion" data-attr>${ITEM}</div>
    </div>`);
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const accordion = root.querySelector<HTMLElement>(selector)!;
      const item = accordion.querySelector<HTMLElement>(":scope > details")!;
      const summary = item.querySelector<HTMLElement>(":scope > summary")!;
      expect(style(accordion, "display"), selector).toBe("flex");
      expect(style(accordion, "flex-direction"), selector).toBe("column");
      expect(style(item, "display"), selector).toBe("flex");
      expect(style(item, "flex-direction"), selector).toBe("column");
      expect(style(summary, "display"), selector).toBe("flex");
      expect(style(summary, "align-items"), selector).toBe("center");
      expect(style(summary, "justify-content"), selector).toBe("space-between");
    }
  });

  it("re-skins every part from a hook set on an ancestor, and a utility on the element wins", () => {
    const root = mount(`<div data-hooked>
      <ui-accordion>${ITEM}</ui-accordion>
      <ui-accordion data-utility style="--display: block">
        <details style="--display: block"><summary style="--justify: end; --min-h: 20">Q</summary><div>A</div></details>
      </ui-accordion>
    </div>`);
    const hooked = root.querySelector<HTMLElement>("ui-accordion:not([data-utility])")!;
    const hookedItem = hooked.querySelector<HTMLElement>(":scope > details")!;
    const hookedSummary = hookedItem.querySelector<HTMLElement>(":scope > summary")!;
    expect(style(hooked, "display")).toBe("grid");
    expect(style(hookedItem, "display")).toBe("grid");
    expect(style(hookedSummary, "justify-content")).toBe("start");
    expect(Number.parseFloat(style(hookedSummary, "min-block-size"))).toBeCloseTo(
      lengthPx("calc(var(--spacing) * 10)"),
      1,
    );

    const utility = root.querySelector<HTMLElement>("[data-utility]")!;
    const utilityItem = utility.querySelector<HTMLElement>(":scope > details")!;
    const utilitySummary = utilityItem.querySelector<HTMLElement>(":scope > summary")!;
    expect(style(utility, "display")).toBe("block");
    expect(style(utilityItem, "display")).toBe("block");
    expect(style(utilitySummary, "justify-content")).toBe("end");
    expect(Number.parseFloat(style(utilitySummary, "min-block-size"))).toBeCloseTo(
      lengthPx("calc(var(--spacing) * 20)"),
      1,
    );
  });

  it("rotates the icon when the item opens", () => {
    const root = mount(`<ui-accordion>${ITEM}</ui-accordion>`);
    const icon = root.querySelector("summary > [data-accordion-slot='marker']")!;
    expect(style(icon, "transform")).toBe("none");
    root.querySelector("details")!.open = true;
    expect(style(icon, "transform")).not.toBe("none");
  });
});

describe("details motion", () => {
  useKit();

  const PANEL = `<div style="block-size: 200px"></div>`;

  it.each([
    ["an accordion item", (item: string) => `<div><ui-accordion>${item}</ui-accordion></div>`],
    ["a plain details", (item: string) => `<div>${item}</div>`],
  ])("%s opens through the heights in between", async (_, wrap) => {
    const root = mount(wrap(`<details><summary>Q</summary>${PANEL}</details>`));
    const item = root.querySelector("details")!;
    await frame();
    const closed = Math.round(item.getBoundingClientRect().height);
    const heights = (open: boolean) =>
      throughTransitions(
        () => (item.open = !open),
        () => (item.open = open),
        () => item.getBoundingClientRect().height,
      );
    const opening = await heights(true);
    const open = opening.at(-1)!;
    expect(open).toBeCloseTo(closed + 200, -1);
    // Firefox opens in one step: it has no interpolate-size, and no transition on display for the fallback
    if (server.browser === "firefox") return;
    expect(opening[0]).toBeGreaterThan(closed + 1);
    for (const [n, height] of opening.slice(1).entries()) {
      expect(height, `step ${n + 1}`).toBeGreaterThan(opening[n]!);
    }

    const closing = await heights(false);
    expect(Math.round(closing.at(-1)!)).toBe(closed);
    // WebKit hides closed content at once, so there is nothing to animate
    if (server.browser === "chromium") {
      expect(closing[0]).toBeLessThan(open - 1);
      for (const [n, height] of closing.slice(1).entries()) {
        expect(height, `step ${n + 1}`).toBeLessThan(closing[n]!);
      }
    }
  });

  it("an item that starts open doesn't animate", async () => {
    const root = mount(`<div></div>`);
    const seen = await throughTransitions(
      () => root.replaceChildren(),
      () => {
        root.innerHTML = `<div><ui-accordion><details open><summary>Q</summary>${PANEL}</details></ui-accordion></div>`;
      },
      () => Math.round(root.getBoundingClientRect().height),
    );
    expect(new Set(seen).size).toBe(1);
  });

  it("at rest the content lays out as a block, and asks for no layer", async () => {
    // auto margins and inline content are where a grid would differ
    const root = mount(`<ui-accordion style="inline-size: 400px">
      <details open><summary>Q</summary><div id="centered" style="max-inline-size: 200px; margin-inline: auto">A</div></details>
      <details open><summary>Q</summary><a id="inline" href="#">A</a></details>
      <details open><summary>Q</summary><p>One</p><p>Two</p></details>
    </ui-accordion>`);
    expect(root.querySelector("#centered")!.getBoundingClientRect().width).toBe(200);
    expect(style(root.querySelector("#inline")!, "display")).toBe("inline");
    for (const item of root.querySelectorAll("details")) {
      const content = getComputedStyle(item, "::details-content");
      expect(content.display).toBe("block");
      expect(content.willChange).toBe("auto");
    }
  });
});
