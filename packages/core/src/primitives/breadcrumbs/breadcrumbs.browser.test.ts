"use strict";

/**
 * @fileoverview Breadcrumbs (markup only): the example is a named landmark with an ordered
 * list of real links, one current page, and separators screen readers skip, and it wraps
 * instead of overflowing on a narrow screen.
 */

import { describe, expect, it } from "vite-plus/test";
import { mount, useKit } from "../../../test/browser.ts";
import html from "./breadcrumbs.html?raw";

describe("breadcrumbs example", () => {
  useKit();

  it("names the landmark and links every crumb, the last one as the current page", () => {
    const nav = mount(html);
    expect(nav.matches('nav[aria-label="Breadcrumb"]')).toBe(true);
    const items = [...nav.querySelectorAll("ol > li")];
    const links = items.map((item) => item.querySelector("a[href]"));
    expect(items.length).toBeGreaterThan(2);
    expect(links).not.toContain(null);
    expect(links.map((link) => link!.getAttribute("aria-current"))).toEqual([
      ...links.slice(1).map(() => null),
      "page",
    ]);
  });

  it("hides the separators, so a crumb's text is its link's", () => {
    for (const item of mount(html).querySelectorAll("li")) {
      for (const hidden of item.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
      expect(item.textContent!.trim()).toBe(item.querySelector("a")!.textContent!.trim());
    }
  });

  it("wraps on a narrow screen", () => {
    const root = mount(`<div style="width: 200px">${html}</div>`);
    const list = root.querySelector("ol")!;
    expect(list.scrollWidth).toBeLessThanOrEqual(200);
    const tops = [...list.children].map((li) => li.getBoundingClientRect().top);
    expect(tops.at(-1)).toBeGreaterThan(tops[0]!);
  });
});
