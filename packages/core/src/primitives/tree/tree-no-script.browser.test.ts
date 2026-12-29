"use strict";

/**
 * @fileoverview The tree without `tree.ts`: this file never loads it. A click or Enter toggles a
 * branch, an action doesn't, a split row's link and toggle are separate targets, and Tab reaches
 * every visible row and action.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { server, userEvent } from "vite-plus/test/browser/context";
import { mount, useCss, useKit } from "../../../test/browser.ts";

const PAGE = `<ul data-ui="tree" role="list" style="--w: 80">
  <li data-tree-slot="item">
    <details open id="branch"><summary id="toggle"><span data-tree-slot="label">src</span></summary>
      <ul role="list"><li data-tree-slot="item"><a href="#a" id="leaf"><span data-tree-slot="label">a</span></a></li></ul>
    </details>
    <div data-tree-slot="actions"><button type="button" id="action" aria-label="Rename src">R</button></div>
  </li>
  <li data-tree-slot="item"><a href="#g" id="link"><span data-tree-slot="label">Guides</span></a>
    <details id="split"><summary id="split-toggle" aria-label="Guides pages"><svg data-tree-slot="marker"></svg></summary>
      <ul role="list"><li data-tree-slot="item"><a href="#i" id="hidden"><span data-tree-slot="label">Install</span></a></li></ul>
    </details>
  </li>
</ul>`;

describe("tree without its script", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);
  beforeEach(() => void mount(PAGE));

  const at = (id: string) => document.getElementById(id)!;
  const isOpen = (id: string) => (at(id) as HTMLDetailsElement).open;

  it("a click toggles a branch, and an action does not", async () => {
    await userEvent.click(at("action"));
    expect(isOpen("branch")).toBe(true);
    await userEvent.click(at("toggle"));
    expect(isOpen("branch")).toBe(false);
    // a closed branch keeps its actions
    await userEvent.click(at("action"));
    expect(document.activeElement === at("action") || server.browser === "webkit").toBe(true);
    await userEvent.click(at("split-toggle"));
    expect(isOpen("split")).toBe(true);
  });

  it("a split row's link is not under its details", () => {
    const { right, top, height } = at("link").getBoundingClientRect();
    const hit = document.elementFromPoint(right - 4, top + height / 2);
    expect(hit?.closest("a")).toBe(at("link"));
  });

  it("Enter toggles, and an arrow does nothing", async () => {
    at("toggle").focus();
    await userEvent.keyboard("{Enter}");
    expect(isOpen("branch")).toBe(false);
    await userEvent.keyboard("{ArrowRight}");
    expect(isOpen("branch")).toBe(false);
  });

  // WebKit skips links and buttons on Tab: the macOS default
  it.skipIf(server.browser === "webkit")("Tab reaches every visible row and action", async () => {
    const seen: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      await userEvent.tab();
      seen.push(document.activeElement!.id);
    }
    expect(seen).toEqual(["toggle", "leaf", "action", "link", "split-toggle"]);
  });

  it("a selectable tree selects and submits", async () => {
    const form = mount(`<form><ul data-ui="tree" data-tree-variant="selectable" role="list">
      <li data-tree-slot="item"><label id="design"><input type="radio" name="folder" value="design" /><span data-tree-slot="label">Design</span></label>
        <details id="group"><summary id="marker" aria-label="Design folders"><svg data-tree-slot="marker"></svg></summary>
          <ul role="list"><li data-tree-slot="item"><label><input type="radio" name="folder" value="brand" /><span data-tree-slot="label">Brand</span></label></li></ul>
        </details></li></ul></form>`) as HTMLFormElement;
    await userEvent.click(at("marker"));
    expect(isOpen("group")).toBe(true);
    expect(new FormData(form).get("folder")).toBeNull();
    await userEvent.click(at("design"));
    expect(new FormData(form).get("folder")).toBe("design");
    expect(isOpen("group")).toBe(true);
  });
});
