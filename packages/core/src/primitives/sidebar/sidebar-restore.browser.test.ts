"use strict";

/**
 * @fileoverview The sidebar's first paint. Each page is an iframe that logs what it shows on every
 * frame from the first, with a saved width, a saved collapse to nothing, and a saved rail, as a
 * column and below the breakpoint.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";
import { kitCss } from "../../../test/browser.ts";
import { buildHead } from "../../head.ts";

const MODULE = new URL("./sidebar.ts", import.meta.url).href;
const ICON = `<svg viewBox="0 0 16 16"></svg>`;

const app = (aside = "") =>
  `<ui-resizable data-ui="sidebar-layout" data-resizable-persist="app" data-resizable-publish="off">
    <aside id="side" data-ui="sidebar" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" aria-label="Sidebar" ${aside}>
      <nav data-sidebar-slot="content"><ul data-ui="tree" role="list"><li data-tree-slot="item"><a href="#">${ICON}<span data-tree-slot="label">Home</span></a></li></ul></nav>
    </aside>
    <div data-resizable-slot="handle" role="separator" aria-label="Sidebar"></div>
    <main id="main" data-resizable-slot="panel"><button type="button" commandfor="side" command="toggle-popover">Sidebar</button></main>
  </ui-resizable>`;

let frameElement: HTMLIFrameElement | undefined;

/** What each frame showed: the sidebar's width, the page's, and how visible the labels are. */
type Look = [side: number, main: number, label: string];

async function load(body: string, width = 1000): Promise<Look[]> {
  const restore = /<script>(?:(?!<\/script>)[\s\S])*zazz:resizable:[\s\S]*?<\/script>/.exec(
    buildHead({ resizable: true, theme: false, scripts: false, fontDisplay: false }),
  )![0];
  frameElement = document.createElement("iframe");
  frameElement.style.cssText = `width: ${width}px; height: 400px; border: 0`;
  frameElement.srcdoc = `<!doctype html><html><head>${restore}<style>${kitCss()}</style><script>
    window.frames_ = [];
    const look = () => {
      const side = document.getElementById("side");
      const main = document.getElementById("main");
      if (main) frames_.push([side, main].map((el) => Math.round(el.getBoundingClientRect().width)).concat(getComputedStyle(side.querySelector("[data-tree-slot=label]")).opacity));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  </script></head><body style="margin: 0">${body}<script type="module" src="${MODULE}"></script></body></html>`;
  document.body.append(frameElement);
  const view = () =>
    frameElement!.contentWindow as unknown as { frames_?: Look[]; document: Document };
  const deadline = performance.now() + 5000;
  while (!view().document?.querySelector('[data-resizable-state~="ready"]')) {
    if (performance.now() > deadline) throw new Error("the page's script never ran");
    await new Promise((done) => setTimeout(done, 20));
  }
  await new Promise((done) => setTimeout(done, 300));
  expect(view().frames_!.length).toBeGreaterThan(2);
  return view().frames_!;
}

const save = (size: string, collapsed: boolean) =>
  localStorage.setItem(
    "zazz:resizable:app",
    JSON.stringify({ v: 1, sizes: { side: size }, collapsed: { side: collapsed } }),
  );
const command = () => frameElement!.contentDocument!.querySelector("button")!;

afterEach(() => {
  frameElement?.remove();
  localStorage.clear();
});

describe("sidebar first paint", () => {
  beforeEach(() => page.viewport(1100, 800));

  it("is the column in the markup when nothing is saved", async () => {
    for (const look of await load(app())) expect(look).toEqual([256, 743, "1"]);
  });

  it("has a saved width on every frame", async () => {
    save("300px", false);
    for (const look of await load(app())) expect(look).toEqual([300, 699, "1"]);
  });

  it("has a saved collapse on every frame, and the trigger says so", async () => {
    save("300px", true);
    for (const [side, main] of await load(app())) expect([side, main]).toEqual([0, 999]);
    expect(command().getAttribute("aria-expanded")).toBe("false");
    command().click();
    await expect
      .poll(() => frameElement!.contentDocument!.getElementById("side")!.offsetWidth)
      .toBe(300);
  });

  it("has a saved rail on every frame", async () => {
    save("300px", true);
    const looks = await load(app('data-sidebar-collapse="icon"'));
    for (const look of looks) expect(look).toEqual([48, 951, "0"]);
  });

  it("is hidden on every frame below the breakpoint, whatever is saved", async () => {
    for (const collapsed of [false, true]) {
      save("300px", collapsed);
      const looks = await load(app(), 400);
      for (const [side, main] of looks) expect([side, main]).toEqual([0, 400]);
      expect(command().getAttribute("aria-expanded")).toBe("false");
      frameElement!.remove();
    }
  });
});
