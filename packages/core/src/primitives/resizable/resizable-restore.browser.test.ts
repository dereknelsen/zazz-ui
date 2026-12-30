"use strict";

/**
 * @fileoverview Saved sizes before the first paint. Each page is an iframe that logs its panels'
 * widths on every frame from the first: with the head script, with a server's markup, and under
 * a policy that blocks `style` attributes. Then the swap navigation, which has no head to run.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { page, server } from "vite-plus/test/browser/context";
import { frame, kitCss, mount, useCss, useKit } from "../../../test/browser.ts";
import { swapBody } from "../../base/navigation.ts";
import { buildHead } from "../../head.ts";
import "./resizable.ts";
import { layoutStyle, parseLayout } from "./resizable-layout.ts";

const SAVED =
  '{"v":1,"sizes":{"files":"300px","inspector":"30%"},"collapsed":{"files":false,"tools":true}}';
const MODULE = new URL("./resizable.ts", import.meta.url).href;

const group = (
  options: { files?: string; inspector?: string; tools?: string; root?: string } = {},
) =>
  `<ui-resizable id="group" data-resizable-persist="page" ${options.root ?? ""} style="--w: 1000px; --h: 200px">
    <nav id="files" data-resizable-slot="panel" data-resizable-collapsible="true" style="--flex: 0 1 200px; --min-w: 100px; ${options.files ?? ""}"></nav>
    <div data-resizable-slot="handle" role="separator" aria-label="Files"></div>
    <main id="editor" data-resizable-slot="panel"></main>
    <div data-resizable-slot="handle" role="separator" aria-label="Inspector"></div>
    <aside id="inspector" data-resizable-slot="panel" style="--flex: 0 1 25%; ${options.inspector ?? ""}"></aside>
    <div id="tools" data-resizable-slot="panel" data-resizable-collapsible="true" ${options.tools ?? ""} style="--flex: 0 1 80px; --min-w: 80px"></div>
  </ui-resizable>`;

let frameElement: HTMLIFrameElement | undefined;

/** Loads a page and returns the widths it had on its frames, the first included. */
async function load(head: string, body: string, wait = 400): Promise<number[][]> {
  frameElement = document.createElement("iframe");
  frameElement.style.cssText = "width: 1050px; height: 300px";
  frameElement.srcdoc = `<!doctype html><html><head>${head}<style>${kitCss()}</style><script>
    window.frames_ = [];
    const look = () => {
      const panels = [...document.querySelectorAll("[data-resizable-slot=panel]")];
      if (panels.length) frames_.push(panels.map((p) => Math.round(p.getBoundingClientRect().width)));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  </script></head><body style="margin: 0">${body}<script type="module" src="${MODULE}"></script></body></html>`;
  document.body.append(frameElement);
  const view = () =>
    frameElement!.contentWindow as unknown as { frames_?: number[][]; document: Document };
  const deadline = performance.now() + 5000;
  while (!view().document?.querySelector('[data-resizable-state~="ready"]')) {
    if (performance.now() > deadline) throw new Error("the page's script never ran");
    await new Promise((done) => setTimeout(done, 20));
  }
  await new Promise((done) => setTimeout(done, wait));
  return view().frames_!;
}

/** `buildHead()`'s restore script alone. */
const restoreScript = () =>
  /<script>(?:(?!<\/script>)[\s\S])*zazz:resizable:[\s\S]*?<\/script>/.exec(
    buildHead({ resizable: true, theme: false, scripts: false, fontDisplay: false }),
  )![0];

afterEach(() => {
  frameElement?.remove();
  frameElement = undefined;
  localStorage.clear();
  document.cookie = "zazz-resizable-page=; path=/; max-age=0";
});

describe("resizable first paint", () => {
  beforeEach(() => page.viewport(1100, 800));

  it("has the saved sizes and the saved collapse on every frame with the head script", async () => {
    localStorage.setItem("zazz:resizable:page", SAVED);
    const frames = await load(restoreScript(), group());
    expect(frames.length).toBeGreaterThan(2);
    for (const widths of frames) expect(widths).toEqual([300, 398, 300, 0]);
  });

  it("reads the cookie when the group saves there", async () => {
    document.cookie = `zazz-resizable-page=${encodeURIComponent(SAVED)}; path=/`;
    const frames = await load(
      restoreScript(),
      group({ root: 'data-resizable-persist-storage="cookie"' }),
    );
    for (const widths of frames) expect(widths).toEqual([300, 398, 300, 0]);
  });

  it("has them from a server's markup, and a reset still finds the markup's own", async () => {
    document.cookie = `zazz-resizable-page=${encodeURIComponent(SAVED)}; path=/`;
    const layout = parseLayout(SAVED);
    const frames = await load(
      "",
      group({
        root: 'data-resizable-persist-storage="cookie"',
        files: layoutStyle(layout, "files"),
        inspector: layoutStyle(layout, "inspector"),
        tools: 'data-resizable-collapsed="true"',
      }),
    );
    for (const widths of frames) expect(widths).toEqual([300, 398, 300, 0]);
    const inner = frameElement!.contentDocument!;
    (inner.getElementById("group") as HTMLElement & { reset(): void }).reset();
    await new Promise((done) => setTimeout(done, 400));
    expect(inner.getElementById("files")!.getBoundingClientRect().width).toBe(200);
    expect(inner.getElementById("tools")!.getBoundingClientRect().width).toBe(80);
  });

  it("the head script ignores bad entries and leaves the markup's sizes", async () => {
    localStorage.setItem(
      "zazz:resizable:page",
      '{"v":1,"sizes":{"files":"300px;color:red","inspector":"-3%","editor":0},"collapsed":{"editor":true,"files":"yes"}}',
    );
    const frames = await load(restoreScript(), group());
    for (const widths of frames) expect(widths).toEqual([200, 468, 250, 80]);
  });

  it("sizes without a script are the ones it has with one", async () => {
    const frames = await load("", group());
    for (const widths of frames) expect(widths).toEqual([200, 468, 250, 80]);
  });

  // Firefox empties a blocked attribute, so no utility can be kept (ADR-0016).
  it.skipIf(server.browser === "firefox")(
    "keeps the utilities and applies its writes when a policy blocks style attributes",
    async () => {
      localStorage.setItem("zazz:resizable:page", SAVED);
      const policy = `<meta http-equiv="Content-Security-Policy" content="style-src-attr 'none'">`;
      await load(policy + restoreScript(), group());
      const inner = frameElement!.contentDocument!;
      const files = inner.getElementById("files")!;
      expect(files.getBoundingClientRect().width).toBe(300);
      expect(files.style.getPropertyValue("--flex")).toBe("0 1 200px");
      expect(files.style.getPropertyValue("--min-w")).toBe("100px");
      expect(files.style.getPropertyValue("--ui-resizable-size")).toBe("300px");
    },
  );
});

describe("resizable across a swap", () => {
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);
  beforeEach(() => page.viewport(1100, 800));

  const parse = (body: string) =>
    new DOMParser().parseFromString(`<body>${body}</body>`, "text/html").body;
  const width = (id: string) => document.getElementById(id)!.getBoundingClientRect().width;

  it("a new group has the saved size as soon as it is in the page", async () => {
    mount(group());
    await frame();
    localStorage.setItem("zazz:resizable:page", SAVED);
    swapBody(parse(group()));
    expect(width("files")).toBe(300);
  });

  it("a collapsed panel carried into a new group can be expanded there", async () => {
    const page = () => group().replace('id="files"', 'id="files" data-navigation-persist="files"');
    mount(page());
    await frame();
    const find = () =>
      document.getElementById("group") as HTMLElement & {
        collapse(id: string): void;
        expand(id: string): void;
      };
    const panel = document.getElementById("files")!;
    find().collapse("files");
    expect(panel.inert).toBe(true);
    swapBody(parse(page()));
    await frame();
    expect(document.getElementById("files")).toBe(panel);
    find().expand("files");
    expect(panel.inert).toBe(false);
  });

  it("a group that is carried over keeps its size, saved or not", async () => {
    const root = 'data-navigation-persist="app"';
    mount(group({ root }).replace('data-resizable-persist="page"', ""));
    await frame();
    const live = document.getElementById("group") as HTMLElement & {
      resize(id: string, size: string): void;
    };
    live.resize("files", "333px");
    swapBody(parse(group({ root })));
    expect(document.getElementById("group")).toBe(live);
    expect(width("files")).toBe(333);
    await frame();
    expect(live.getAttribute("data-resizable-state")).toBe("ready");
    live.resize("files", "250px");
    expect(width("files")).toBe(250);
  });
});
