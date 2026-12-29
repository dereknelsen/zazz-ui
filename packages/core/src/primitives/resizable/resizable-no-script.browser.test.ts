"use strict";

/**
 * @fileoverview The resizable group without `resizable.ts`: this file never loads it. The layout
 * and its limits hold, hidden and collapsed panels are out of the way, and a handle is a plain
 * line that promises nothing.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { mount, style, useKit } from "../../../test/browser.ts";

const PAGE = `<ui-resizable style="--w: 1000px; --h: 300px">
  <nav id="files" data-resizable-slot="panel" data-resizable-collapsible="true"
    style="--flex: 0 1 256px; --min-w: 192px; --ui-resizable-collapsed-size: 48px"></nav>
  <div id="h1" data-resizable-slot="handle" role="separator" aria-label="Files"></div>
  <main id="editor" data-resizable-slot="panel" style="--min-w: 200px"></main>
  <div id="h2" data-resizable-slot="handle" role="separator" aria-label="Inspector"></div>
  <aside id="inspector" data-resizable-slot="panel" style="--flex: 0 1 25%; --max-w: 300px"></aside>
</ui-resizable>`;

describe("resizable without its script", () => {
  useKit();
  beforeEach(async () => {
    await page.viewport(1300, 800);
    mount(PAGE);
  });

  const at = (id: string) => document.getElementById(id)!;
  const width = (id: string) => at(id).getBoundingClientRect().width;
  const resize = (px: number) =>
    (document.querySelector("ui-resizable") as HTMLElement).style.setProperty("--w", `${px}px`);

  it("lays the panels out, with their limits, as the group resizes", () => {
    expect([width("files"), width("editor"), width("inspector")]).toEqual([256, 492, 250]);
    resize(1280);
    expect(width("inspector")).toBe(300);
    expect(width("files")).toBe(256);
    resize(600);
    expect(width("editor")).toBeGreaterThanOrEqual(200);
    expect(width("files")).toBeGreaterThanOrEqual(192);
  });

  it("shows a collapsed panel at its collapsed size, and hides the handle beside a hidden one", () => {
    at("files").setAttribute("data-resizable-collapsed", "true");
    expect(width("files")).toBe(48);
    at("inspector").hidden = true;
    expect(style(at("h2"), "display")).toBe("none");
    expect(width("editor")).toBe(951);
    at("inspector").hidden = false;
    at("files").hidden = true;
    expect(style(at("h1"), "display")).toBe("none");
    expect(style(at("h2"), "display")).not.toBe("none");
  });

  it("works from the attribute form and in a vertical group", () => {
    const root =
      mount(`<div data-ui="resizable" data-resizable-orientation="vertical" style="--h: 400px; --w: 200px">
      <div id="top" data-resizable-slot="panel" style="--flex: 0 1 100px"></div>
      <div id="line" data-resizable-slot="handle" role="separator" aria-orientation="horizontal"></div>
      <div id="bottom" data-resizable-slot="panel"></div>
    </div>`);
    expect(at("top").getBoundingClientRect().height).toBe(100);
    expect(at("line").getBoundingClientRect().height).toBe(1);
    expect(at("line").getBoundingClientRect().width).toBe(200);
    expect(at("bottom").getBoundingClientRect().bottom).toBe(root.getBoundingClientRect().bottom);
  });

  it("a handle is a line: no focus, no cursor, no hit area", () => {
    expect(at("h1").tabIndex).toBe(-1);
    expect(style(at("h1"), "cursor")).toBe("auto");
    expect(style(at("h1"), "content", "::after")).toMatch(/^(none|normal)$/);
    const { left } = at("h1").getBoundingClientRect();
    expect(document.elementFromPoint(left - 3, 100)).toBe(at("files"));
  });
});
