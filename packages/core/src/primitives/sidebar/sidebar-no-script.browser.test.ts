"use strict";

/**
 * @fileoverview The sidebar without any of its scripts: this file never loads them. The column
 * shows where there is room, and the trigger opens and closes the sheet below that.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";
import { frame, mount, useCss, useKit } from "../../../test/browser.ts";

const PAGE = `<ui-resizable data-ui="sidebar-layout">
  <aside id="side" data-ui="sidebar" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" aria-label="Sidebar">
    <header data-sidebar-slot="header"><button id="close" type="button" data-sidebar-slot="close" commandfor="side" command="hide-popover">Close</button></header>
    <nav data-sidebar-slot="content"><ul data-ui="tree" role="list"><li data-tree-slot="item"><a id="home" href="#">Home</a></li></ul></nav>
  </aside>
  <div data-resizable-slot="handle" role="separator" aria-label="Sidebar"></div>
  <main id="main" data-resizable-slot="panel"><button id="trigger" type="button" commandfor="side" command="toggle-popover">Sidebar</button></main>
</ui-resizable>`;

describe("sidebar without its script", () => {
  useKit();
  useCss("*, *::backdrop { transition: none !important; } body { margin: 0 }");
  const at = (id: string) => document.getElementById(id)!;
  const show = async (width: number) => {
    await page.viewport(width, 800);
    mount(PAGE);
  };
  afterEach(() => void (document.body.innerHTML = ""));

  it("is a column at 1200px and hidden at 390px", async () => {
    await show(1200);
    expect(at("side").getBoundingClientRect().toJSON()).toMatchObject({
      left: 0,
      top: 0,
      width: 256,
      height: 800,
    });
    expect(at("close").checkVisibility()).toBe(false);
    expect(at("home").checkVisibility({ opacityProperty: true })).toBe(true);
    await show(390);
    expect(at("side").checkVisibility()).toBe(false);
    expect(at("main").getBoundingClientRect().width).toBe(390);
  });

  it("the trigger opens the sheet, and the close button closes it", async () => {
    await show(390);
    await userEvent.click(at("trigger"));
    await frame();
    expect(at("side").matches(":popover-open")).toBe(true);
    expect(at("side").getBoundingClientRect().width).toBe(288);
    await userEvent.click(at("close"));
    await frame();
    expect(at("side").checkVisibility()).toBe(false);
  });
});
