"use strict";

/**
 * @fileoverview The mobile menu in a real engine: a sidebar with no layout, edge to edge, that
 * keeps what a modal dialog gave it: focus in and back, an inert page, no page scroll, Escape.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";
import { frame, mount, style, useCss, useKit } from "../../../test/browser.ts";
import "../sidebar/sidebar.ts";
import "../tree/tree.ts";

const row = (id: string, text = id) =>
  `<li data-tree-slot="item"><a id="${id}" href="#${id}"><span data-tree-slot="label">${text}</span></a></li>`;
const many = Array.from({ length: 40 }, (_, i) => row(`row-${i}`)).join("");

const SLOTS = `<div id="header" data-sidebar-slot="header"><span id="title">Menu</span>
    <button id="close" data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button" data-sidebar-slot="close" commandfor="menu" command="hide-popover" aria-label="Close menu"><svg viewBox="0 0 16 16"></svg></button></div>
  <nav id="content" data-sidebar-slot="content" aria-label="Main"><ul data-ui="tree" role="list">${many}</ul></nav>
  <div id="footer" data-sidebar-slot="footer"><a id="sign-in" href="#in" data-ui="button" style="--flex: 1">Sign in</a><a id="start" href="#start" data-ui="button" style="--flex: 1">Start</a></div>`;

const TOGGLE = `commandfor="menu" command="toggle-popover"`;
const site = (attributes = "", trigger = TOGGLE) =>
  `<div><header id="site"><button id="trigger" data-ui="button" type="button" ${trigger}>Menu</button></header>
  <main id="main" style="--h: 3000px"><a id="behind" href="#behind">Behind</a></main>
  <div id="menu" data-ui="sidebar mobile-menu" popover="auto" role="dialog" aria-modal="true" aria-label="Menu" ${attributes}>${SLOTS}</div></div>`;

const at = (id: string) => document.getElementById(id)!;
const box = (id: string) => at(id).getBoundingClientRect();
const open = () => at("menu").matches(":popover-open");
const focused = () => document.activeElement?.id;

async function show(html = site(), width = 390): Promise<void> {
  await page.viewport(width, 700);
  mount(html);
  await frame();
}

async function click(id: string): Promise<void> {
  await userEvent.click(at(id));
  await frame();
}

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await frame();
}

describe("mobile menu", () => {
  useKit();
  useCss(`*, *::before, *::after, *::backdrop { transition: none !important; } body { margin: 0 }`);

  beforeEach(() => window.scrollTo({ top: 0, behavior: "instant" }));
  afterEach(async () => {
    history.replaceState(null, "", location.pathname + location.search);
    await page.viewport(414, 896);
  });

  it.each([320, 390, 1200])("fills the screen at %i, with nothing around it", async (width) => {
    await show(site(), width);
    expect(style(at("menu"), "display")).toBe("none");
    await click("trigger");
    const { left, top, width: inline, height } = box("menu");
    expect([left, top, inline, height]).toEqual([0, 0, document.documentElement.clientWidth, 700]);
    expect(style(at("menu"), "border-inline-end-width")).toBe("0px");
    expect(style(at("menu"), "box-shadow")).toBe("none");
  });

  it("scrolls the content between a fixed header and footer", async () => {
    await show();
    await click("trigger");
    expect(box("header").top).toBe(0);
    expect(box("footer").bottom).toBeCloseTo(700, 0);
    expect(at("content").scrollHeight).toBeGreaterThan(at("content").clientHeight);
    expect(box("content").bottom).toBeCloseTo(box("footer").top, 0);
    // side by side
    expect(box("sign-in").top).toBe(box("start").top);
  });

  it("lines the title and the close button up with the rows", async () => {
    await show();
    await click("trigger");
    const label = at("row-0").querySelector("span")!.getBoundingClientRect();
    expect(Math.abs(box("title").left - label.left)).toBeLessThan(1);
    expect(box("close").right).toBeCloseTo(box("row-0").right, 0);
  });

  it.each([
    ["toggle-popover", TOGGLE],
    ["show-popover", `commandfor="menu" command="show-popover"`],
    ["popovertarget", `popovertarget="menu"`],
  ])("takes focus and gives it back to a %s button", async (_, trigger) => {
    await show(site("", trigger));
    await click("trigger");
    expect(open()).toBe(true);
    expect(focused()).toBe("menu");
    await press("{Escape}");
    expect(open()).toBe(false);
    expect(focused()).toBe("trigger");
    await click("trigger");
    await click("close");
    expect(open()).toBe(false);
    expect(focused()).toBe("trigger");
  });

  it("makes the page inert and still while it is open", async () => {
    await show();
    await click("trigger");
    expect(at("main").inert && at("site").inert).toBe(true);
    expect(style(document.documentElement, "overflow-y")).toBe("hidden");
    at("behind").focus();
    expect(focused()).toBe("menu");
    await press("{Escape}");
    expect(at("main").inert || at("site").inert).toBe(false);
    expect(style(document.documentElement, "overflow-y")).not.toBe("hidden");
  });

  it("closes on a link", async () => {
    await show();
    await click("trigger");
    await click("row-1");
    expect(open()).toBe(false);
    expect(at("main").inert).toBe(false);
    expect(location.hash).toBe("#row-1");
  });

  it("takes its colors and spacing from its own hooks", async () => {
    await show(
      site(
        `style="--ui-mobile-menu-bg: rgb(1, 2, 3); --ui-mobile-menu-text: rgb(4, 5, 6); --ui-mobile-menu-body-px: 30px; --ui-mobile-menu-footer-p: 7px"`,
      ),
    );
    await click("trigger");
    expect(style(at("menu"), "background-color")).toBe("rgb(1, 2, 3)");
    expect(style(at("row-0"), "color")).toBe("rgb(4, 5, 6)");
    expect(style(at("content"), "padding-left")).toBe("30px");
    expect(style(at("footer"), "padding-top")).toBe("7px");
  });

  it("leaves a sidebar's own sheet as it was", async () => {
    await show(
      `<ui-resizable data-ui="sidebar-layout"><aside id="menu" data-ui="sidebar" data-resizable-slot="panel" popover="auto" aria-label="App">${SLOTS}</aside><main data-resizable-slot="panel"><button id="trigger" type="button" ${TOGGLE}>Menu</button></main></ui-resizable>`,
    );
    await click("trigger");
    expect(box("menu").width).toBe(288);
    expect(style(at("menu"), "border-inline-end-width")).toBe("1px");
  });
});

describe("the mobile menu's motion", () => {
  useKit();
  useCss(`:root { --default-transition-duration: 10s; }`);

  const x = (el: Element) => new DOMMatrixReadOnly(style(el, "transform")).e;

  it.each([
    ["", "", -1],
    ["", 'data-sidebar-side="right"', 1],
    ["rtl", "", 1],
    ["rtl", 'data-sidebar-side="right"', -1],
  ])("slides in from its edge, and what is in it follows (%s %s)", async (dir, side, sign) => {
    await show(
      site(`${side} ${dir ? `dir="${dir}"` : ""} data-mobile-menu-animation="slide-right"`),
    );
    (at("menu") as HTMLElement).showPopover();
    await frame();
    expect(Math.sign(x(at("menu")))).toBe(sign);
    expect(Math.sign(x(at("content")))).toBe(sign);
    expect(Number(style(at("content"), "opacity"))).toBeLessThan(0.5);
  });

  it("moves only the menu without the preset", async () => {
    await show();
    (at("menu") as HTMLElement).showPopover();
    await frame();
    expect(x(at("menu"))).toBeLessThan(0);
    expect(style(at("content"), "transform")).toBe("none");
  });
});
