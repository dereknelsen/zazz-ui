"use strict";

/**
 * @fileoverview The resizable group in a real engine: dragging, keys, collapsing with and without
 * a handle, snapping, panels that come and go, saving, the published sizes, and ARIA values.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser/context";
import { frame, mount, parkPointer, style, useCss, useKit } from "../../../test/browser.ts";
import { drag, pointerUp } from "../../../test/pointer.ts";
import "./resizable.ts";
import { onGroupReady, type UiResizable, type ResizableDetail } from "./resizable.ts";

const chromium = server.browser === "chromium";
const INSTANT = `*, *::before, *::after { transition: none !important; }`;

/** 1000px: a pixel panel, a share, and a percentage, with a 1px line between each. */
const PAGE = `<ui-resizable id="group" style="--w: 1000px; --h: 300px">
  <nav id="files" aria-label="Files" data-resizable-slot="panel" data-resizable-collapsible="true"
    style="--flex: 0 1 256px; --min-w: 192px; --max-w: 384px"><a href="#a" id="link">A</a></nav>
  <div id="h1" data-resizable-slot="handle" role="separator" aria-label="Files"></div>
  <main id="editor" data-resizable-slot="panel" style="--min-w: 200px"></main>
  <div id="h2" data-resizable-slot="handle" role="separator" aria-label="Inspector"></div>
  <aside id="inspector" data-resizable-slot="panel" style="--flex: 0 1 25%; --min-w: 160px"></aside>
</ui-resizable>`;

const at = (id: string) => document.getElementById(id)!;
const group = () => at("group") as UiResizable;
const width = (id: string) => at(id).getBoundingClientRect().width;
const height = (id: string) => at(id).getBoundingClientRect().height;
const widths = (...ids: string[]) => ids.map((id) => Math.round(width(id)));
const collapsed = (id: string) => at(id).getAttribute("data-resizable-collapsed") === "true";
const saved = (id: string) => JSON.parse(localStorage.getItem(`zazz:resizable:${id}`) ?? "null");

async function show(html: string): Promise<UiResizable> {
  const element = mount(html).closest("ui-resizable") ?? document.querySelector("ui-resizable");
  await frame();
  return element as UiResizable;
}

/** Records both events on the group. */
function listen(target: EventTarget = group()) {
  const log: { type: string; detail: ResizableDetail }[] = [];
  for (const type of ["zazz:resizable-resize", "zazz:resizable-change"]) {
    target.addEventListener(type, (event) => {
      log.push({ type: type.slice(15), detail: (event as CustomEvent<ResizableDetail>).detail });
    });
  }
  return { log, changes: () => log.filter(({ type }) => type === "change") };
}

function key(target: Element, name: string, options: KeyboardEventInit = {}): KeyboardEvent {
  const init = { key: name, bubbles: true, cancelable: true, ...options };
  const event = new KeyboardEvent("keydown", init);
  target.dispatchEvent(event);
  return event;
}

function press(id: string, name: string, options: KeyboardEventInit = {}): KeyboardEvent {
  const event = key(at(id), name, options);
  at(id).dispatchEvent(new KeyboardEvent("keyup", { key: name, bubbles: true }));
  return event;
}

/** What a button with `commandfor` does, without needing the button on screen. */
const command = (button: string) => at(button).click();

afterEach(async () => {
  localStorage.clear();
  document.cookie = "zazz-resizable-saved=; path=/; max-age=0";
  document.body.innerHTML = "";
  await page.viewport(1100, 800);
});

describe("resizable layout", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  it("sizes panels from --flex and keeps pixels while the group resizes", async () => {
    await show(PAGE);
    expect(widths("files", "h1", "editor", "h2", "inspector")).toEqual([256, 1, 492, 1, 250]);
    const before = at("files").getAttribute("style");
    group().style.setProperty("--w", "800px");
    await frame();
    expect(widths("files", "editor", "inspector")).toEqual([256, 342, 200]);
    // only the published size is written, and this one did not change
    expect(at("files").getAttribute("style")).toBe(before);
    expect(at("editor").style.flexGrow).toBe("");
    expect(at("inspector").style.flexBasis).toBe("");
  });

  it("hides the handles that separate nothing, and the panels fill the group", async () => {
    await show(PAGE);
    const visible = () => ["h1", "h2"].filter((id) => style(at(id), "display") !== "none");
    const cases: [string[], string[]][] = [
      [["files"], ["h2"]],
      [["editor"], ["h2"]],
      [["inspector"], ["h1"]],
      [["files", "editor"], []],
      [["editor", "inspector"], []],
      [[], ["h1", "h2"]],
    ];
    for (const [hidden, handles] of cases) {
      for (const id of ["files", "editor", "inspector"]) at(id).hidden = hidden.includes(id);
      await frame();
      // with the middle hidden, one line is left between the outer two
      expect(visible().length, hidden.join()).toBe(handles.length);
      const total = ["files", "h1", "editor", "h2", "inspector"].reduce(
        (sum, id) => sum + width(id),
        0,
      );
      expect(total, hidden.join()).toBeCloseTo(1000, 0);
    }
  });

  it("fills the group with a sized panel when no share is open, and gives the size back", async () => {
    await show(PAGE);
    at("editor").hidden = true;
    await frame();
    const filling = document.querySelectorAll('[data-resizable-state~="filling"]');
    expect(filling.length).toBe(1);
    expect(width("files") + width("inspector")).toBeCloseTo(999, 0);
    at("editor").hidden = false;
    await frame();
    expect(document.querySelector('[data-resizable-state~="filling"]')).toBeNull();
    expect(widths("files", "editor", "inspector")).toEqual([256, 492, 250]);
  });

  it("fills the group when the shares left total less than one, in proportion", async () => {
    const el = await show(`<ui-resizable id="group" style="--w: 902px; --h: 100px">
      <div id="a" data-resizable-slot="panel"></div>
      <div id="h1" data-resizable-slot="handle" role="separator" aria-label="A"></div>
      <div id="b" data-resizable-slot="panel"></div>
      <div id="h2" data-resizable-slot="handle" role="separator" aria-label="B"></div>
      <div id="c" data-resizable-slot="panel"></div>
    </ui-resizable>`);
    el.setLayout({ v: 1, sizes: { a: 2.4, b: 0.4, c: 0.2 }, collapsed: {} });
    at("a").hidden = true;
    await frame();
    expect(widths("b", "c")).toEqual([601, 300]);
    at("b").hidden = true;
    await frame();
    expect(widths("c")).toEqual([902]);
  });

  it("clips and stops when the minimums don't fit", async () => {
    await show(PAGE);
    group().style.setProperty("--w", "400px");
    await frame();
    const before = widths("files", "editor", "inspector");
    expect(before).toEqual([192, 200, 160]);
    await drag(at("h1"), { dx: 60 });
    expect(widths("files", "editor", "inspector")).toEqual(before);
  });
});

describe("resizable drag", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  it("follows the pointer from the first px, across the axis and fast", async () => {
    await show(PAGE);
    const { log, changes } = listen();
    await drag(at("h1"), { dy: 2, steps: 1, keepDown: true });
    expect(at("group").getAttribute("data-resizable-state")).toContain("dragging");
    expect(at("h1").getAttribute("data-resizable-state")).toBe("dragging");
    const x = at("h1").getBoundingClientRect().left + 0.5;
    document.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientX: x + 60, bubbles: true }),
    );
    await frame();
    expect(width("files")).toBeCloseTo(316, 0);
    expect(changes()).toHaveLength(0);
    pointerUp({ x: x + 60, y: 0 });
    expect(changes()).toHaveLength(1);
    expect(log[0].type).toBe("resize");
    const { layout, pixels, handle } = changes()[0].detail;
    expect(layout.sizes).toMatchObject({ files: "316px", editor: 1, inspector: "25%" });
    expect(layout.collapsed).toEqual({ files: false });
    expect(Math.round(pixels.editor)).toBe(432);
    expect(handle).toBe(at("h1"));
    expect(at("group").getAttribute("data-resizable-state")).toBe("ready");
    // the panels nobody moved keep the markup's size
    expect(at("inspector").style.flexBasis).toBe("");
    expect(at("editor").style.flexGrow).toBe("");
  });

  it("takes a fast first move whole", async () => {
    await show(PAGE);
    await drag(at("h1"), { dx: 80, steps: 1 });
    expect(width("files")).toBeCloseTo(336, 0);
    await drag(at("h2"), { dx: -100, steps: 1 });
    expect(width("inspector")).toBeCloseTo(350, 0);
    expect(at("inspector").style.flexBasis).toMatch(/^35(\.\d+)?%$/);
  });

  it("holds the limits, collapses under half the minimum, and comes back within one drag", async () => {
    await show(PAGE);
    await drag(at("h1"), { dx: 400, steps: 2 });
    expect(width("files")).toBeCloseTo(384, 0);
    const end = await drag(at("h1"), { dx: -384, steps: 4, keepDown: true });
    await frame();
    expect(collapsed("files")).toBe(true);
    expect(width("files")).toBe(0);
    document.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientX: end.x + 384, bubbles: true }),
    );
    await frame();
    expect(collapsed("files")).toBe(false);
    expect(width("files")).toBeCloseTo(384, 0);
    pointerUp({ x: end.x + 384, y: 0 });
  });

  it("pushes the next panel, and gives it back in the same drag", async () => {
    await show(PAGE);
    const end = await drag(at("h2"), { dx: -400, steps: 4, keepDown: true });
    await frame();
    // editor at 200, files pushed from 256
    expect(widths("files", "editor", "inspector")).toEqual([192, 200, 606]);
    document.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientX: end.x + 400, bubbles: true }),
    );
    await frame();
    expect(widths("files", "editor", "inspector")).toEqual([256, 492, 250]);
    expect(at("files").style.flexBasis).toBe("");
    pointerUp({ x: end.x + 400, y: 0 });
  });

  it("does nothing for a press or a drag that ends where it started", async () => {
    await show(PAGE);
    const { changes } = listen();
    await drag(at("h1"), { steps: 0 });
    await drag(at("h1"), { dy: 40 });
    expect(changes()).toHaveLength(0);
    expect(at("files").style.flexBasis).toBe("");
  });

  it("covers the window while dragging, iframes included, with the resize cursor", async () => {
    await show(PAGE);
    at("inspector").innerHTML =
      `<iframe title="Preview" srcdoc="<p>x</p>" style="width: 100%; height: 200px"></iframe>`;
    await frame();
    const box = at("inspector").getBoundingClientRect();
    const over = () => document.elementFromPoint(box.left + 50, box.top + 50);
    expect(over()?.tagName).toBe("IFRAME");
    const end = await drag(at("h1"), { dx: 20, keepDown: true });
    await frame();
    expect(over()).toBe(at("h1"));
    expect(document.elementFromPoint(2, 700)).toBe(at("h1"));
    expect(style(at("h1"), "cursor")).toBe("col-resize");
    pointerUp(end);
    expect(over()?.tagName).toBe("IFRAME");
  });

  it("Escape puts the sizes back, fires no change, and the next drag works", async () => {
    await show(PAGE);
    const { changes } = listen();
    let reached = false;
    const outer = () => (reached = true);
    document.body.addEventListener("keydown", outer);
    const end = await drag(at("h1"), { dx: 90, keepDown: true });
    await frame();
    expect(width("files")).toBeCloseTo(346, 0);
    const escape = key(document.body, "Escape");
    document.body.removeEventListener("keydown", outer);
    expect(escape.defaultPrevented).toBe(true);
    expect(reached).toBe(false);
    expect(width("files")).toBe(256);
    expect(at("files").style.flexBasis).toBe("");
    pointerUp(end);
    await frame();
    expect(changes()).toHaveLength(0);
    expect(at("h1").hasAttribute("data-resizable-state")).toBe(false);
    await drag(at("h1"), { dx: 30 });
    expect(width("files")).toBeCloseTo(286, 0);
  });

  it("a double-click resets the two panels beside it, and only those", async () => {
    await show(PAGE);
    await drag(at("h1"), { dx: 60 });
    await drag(at("h2"), { dx: -60 });
    const { changes } = listen();
    at("h1").dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(width("files")).toBe(256);
    expect(width("inspector")).toBeCloseTo(310, 0);
    expect(changes()).toHaveLength(1);
    group().reset();
    expect(widths("files", "editor", "inspector")).toEqual([256, 492, 250]);
  });

  it("follows the pointer in a right-to-left group and in a vertical one", async () => {
    await show(PAGE);
    group().dir = "rtl";
    await frame();
    await drag(at("h1"), { dx: -40 });
    expect(width("files")).toBeCloseTo(296, 0);
    await show(`<ui-resizable id="group" data-resizable-orientation="vertical" style="--h: 501px; --w: 300px">
      <div id="a" data-resizable-slot="panel" style="--min-h: 100px"></div>
      <div id="h1" data-resizable-slot="handle" role="separator" aria-label="A"></div>
      <div id="b" data-resizable-slot="panel" style="--flex: 0 1 200px; --min-h: 80px"></div>
    </ui-resizable>`);
    expect(style(at("h1"), "cursor")).toBe("row-resize");
    await drag(at("h1"), { dy: -50 });
    expect(height("b")).toBeCloseTo(250, 0);
    await drag(at("h1"), { dy: 400 });
    expect(height("b")).toBeCloseTo(80, 0);
  });

  it("leaves a disabled group, handle, or panel alone", async () => {
    await show(PAGE);
    at("h1").setAttribute("data-resizable-disabled", "true");
    await frame();
    expect(at("h1").hasAttribute("tabindex")).toBe(false);
    expect(at("h1").hasAttribute("aria-valuenow")).toBe(false);
    await drag(at("h1"), { dx: 50 });
    expect(width("files")).toBe(256);

    at("h1").removeAttribute("data-resizable-disabled");
    at("files").setAttribute("data-resizable-disabled", "true");
    await frame();
    // nothing on one side can change, so the line between them is only a line
    expect(at("h1").hasAttribute("tabindex")).toBe(false);
    await drag(at("h2"), { dx: -500 });
    expect(widths("files", "editor")).toEqual([256, 200]);

    group().setAttribute("data-resizable-disabled", "true");
    await frame();
    expect(document.querySelector("[tabindex]")).toBeNull();
  });

  it("keeps a neighbor's size when a drag collapses the panel beside it", async () => {
    await show(`<ui-resizable id="group" style="--w: 1000px; --h: 100px">
      <div id="list" data-resizable-slot="panel" style="--flex: 0 1 300px; --min-w: 200px"></div>
      <div id="h1" data-resizable-slot="handle" role="separator" aria-label="Detail"></div>
      <div id="detail" data-resizable-slot="panel" data-resizable-collapsible="true" style="--min-w: 200px"></div>
    </ui-resizable>`);
    await drag(at("h1"), { dx: 680, steps: 3 });
    expect(collapsed("detail")).toBe(true);
    expect(width("list")).toBeCloseTo(999, 0);
    group().expand("detail");
    expect(widths("list", "detail")).toEqual([300, 699]);
  });

  it("measures limits written with calc() and keywords", async () => {
    await show(`<ui-resizable id="group" style="--w: 1001px; --h: 100px">
      <div id="a" data-resizable-slot="panel" style="--flex: 0 1 300px; --min-w: calc(10% + 50px); --max-w: min(45%, 30rem)"></div>
      <div id="h1" data-resizable-slot="handle" role="separator" aria-label="A"></div>
      <div id="b" data-resizable-slot="panel"></div>
    </ui-resizable>`);
    await drag(at("h1"), { dx: 500 });
    expect(width("a")).toBeCloseTo(450.45, 0);
    await drag(at("h1"), { dx: -500 });
    expect(width("a")).toBeCloseTo(150.1, 0);
    expect(at("a").style.flexShrink).toBe("");
  });
});

describe("resizable snapping", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const SNAP = PAGE.replace(
    'data-resizable-collapsible="true"',
    'data-resizable-collapsible="true" data-resizable-snap="12rem 18rem 35% 20"',
  );

  it("settles on the nearest stop on release, never during the drag", async () => {
    await show(SNAP);
    const end = await drag(at("h1"), { dx: 20, keepDown: true });
    await frame();
    expect(width("files")).toBeCloseTo(276, 0);
    pointerUp(end);
    expect(width("files")).toBe(288);
    await drag(at("h1"), { dx: 40 });
    expect(width("files")).toBe(350);
  });

  it("an arrow goes to the next stop, then collapses, and opens again", async () => {
    await show(SNAP);
    press("h1", "ArrowRight");
    expect(width("files")).toBe(288);
    press("h1", "ArrowLeft");
    expect(width("files")).toBe(192);
    press("h1", "ArrowLeft");
    expect(collapsed("files")).toBe(true);
    press("h1", "ArrowRight");
    expect(width("files")).toBe(192);
    press("h1", "End");
    expect(width("files")).toBe(384);
    press("h1", "ArrowRight");
    expect(width("files")).toBe(384);
  });
});

describe("resizable keys", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  it("arrows move 10px, 50 with Shift, and the change waits for the key to come up", async () => {
    await show(PAGE);
    const { log, changes } = listen();
    at("h1").focus();
    const first = key(at("h1"), "ArrowRight");
    key(at("h1"), "ArrowRight", { repeat: true });
    expect(first.defaultPrevented).toBe(true);
    expect(width("files")).toBe(276);
    expect(log.filter(({ type }) => type === "resize")).toHaveLength(2);
    expect(changes()).toHaveLength(0);
    at("h1").dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));
    expect(changes()).toHaveLength(1);
    press("h1", "ArrowLeft", { shiftKey: true });
    expect(width("files")).toBe(226);
  });

  it("Home and End go to the primary panel's ends, and Enter collapses and restores", async () => {
    await show(PAGE);
    press("h1", "End");
    expect(width("files")).toBe(384);
    press("h1", "Home");
    expect(collapsed("files")).toBe(true);
    press("h1", "Enter");
    expect(width("files")).toBe(384);
    // the second handle measures the inspector: its size, from its side
    press("h2", "Home");
    expect(width("inspector")).toBe(160);
    press("h2", "End");
    // as far as a drag would go, so the files collapse to make room
    expect(widths("files", "editor", "inspector")).toEqual([0, 200, 798]);
    // Enter has nothing to collapse there
    const enter = press("h2", "Enter");
    expect(width("inspector")).toBe(798);
    expect(enter.defaultPrevented).toBe(true);
  });

  it("an arrow collapses a panel at its minimum and opens one that is collapsed", async () => {
    await show(PAGE);
    group().resize("files", "195px");
    press("h1", "ArrowLeft");
    expect(width("files")).toBe(192);
    press("h1", "ArrowLeft");
    expect(collapsed("files")).toBe(true);
    press("h1", "ArrowLeft");
    expect(collapsed("files")).toBe(true);
    press("h1", "ArrowRight");
    expect(collapsed("files")).toBe(false);
    expect(width("files")).toBe(192);
  });

  it("ignores the other axis and modified keys", async () => {
    await show(PAGE);
    for (const name of ["ArrowUp", "ArrowDown", " ", "PageUp", "F6"]) {
      expect(press("h1", name).defaultPrevented, name).toBe(false);
    }
    expect(press("h1", "ArrowLeft", { altKey: true }).defaultPrevented).toBe(false);
    expect(width("files")).toBe(256);
  });

  it("arrows are physical in a right-to-left group", async () => {
    await show(PAGE);
    group().dir = "rtl";
    await frame();
    press("h1", "ArrowLeft");
    expect(width("files")).toBe(266);
    press("h1", "ArrowRight", { shiftKey: true });
    expect(width("files")).toBe(216);
    press("h1", "End");
    expect(width("files")).toBe(384);
    press("h1", "Home");
    expect(collapsed("files")).toBe(true);
    press("h1", "ArrowLeft");
    expect(width("files")).toBe(192);
  });

  it("uses Up and Down in a vertical group", async () => {
    await show(`<ui-resizable id="group" dir="rtl" data-resizable-orientation="vertical" style="--h: 501px; --w: 300px">
      <div id="a" data-resizable-slot="panel" data-resizable-collapsible="true" style="--flex: 0 1 200px; --min-h: 100px; --max-h: 300px"></div>
      <div id="h1" data-resizable-slot="handle" role="separator" aria-label="A"></div>
      <div id="b" data-resizable-slot="panel"></div>
    </ui-resizable>`);
    expect(at("h1").getAttribute("aria-orientation")).toBe("horizontal");
    press("h1", "ArrowDown");
    expect(height("a")).toBe(210);
    press("h1", "ArrowUp", { shiftKey: true });
    expect(height("a")).toBe(160);
    expect(press("h1", "ArrowRight").defaultPrevented).toBe(false);
    press("h1", "End");
    expect(height("a")).toBe(300);
    press("h1", "Home");
    expect(collapsed("a")).toBe(true);
    press("h1", "Enter");
    expect(height("a")).toBe(300);
  });

  it("Tab reaches each handle, with the ring on the line", async () => {
    await show(PAGE);
    if (server.browser === "webkit") at("h1").focus();
    else {
      at("link").focus();
      await userEvent.tab();
    }
    expect(document.activeElement).toBe(at("h1"));
    await userEvent.keyboard("{ArrowRight}");
    expect(width("files")).toBe(266);
    expect(at("h1").matches(":focus-visible")).toBe(true);
    // drawn outward: the line is 1px, so a ring inside it would not show
    const outward = style(at("h1"), "box-shadow")
      .split(/,(?![^(]*\))/)
      .filter((shadow) => /0px 0px 0px [1-9]/.test(shadow));
    expect(outward.length).toBeGreaterThan(0);
    for (const shadow of outward) expect(shadow).not.toContain("inset");
  });
});

describe("resizable ARIA", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const values = (id: string) =>
    ["aria-valuemin", "aria-valuenow", "aria-valuemax"].map((name) =>
      Number(at(id).getAttribute(name)),
    );

  it("gives both handles their panel, value, and range", async () => {
    await show(PAGE);
    expect(at("h1").getAttribute("aria-controls")).toBe("files");
    expect(at("h1").getAttribute("aria-orientation")).toBe("vertical");
    expect(values("h1")).toEqual([0, 26, 38]);
    // the only fixed size beside it, so it is what the second handle measures
    expect(at("h2").getAttribute("aria-controls")).toBe("inspector");
    expect(values("h2")).toEqual([16, 25, 80]);
    press("h1", "ArrowRight", { shiftKey: true });
    expect(values("h1")).toEqual([0, 31, 38]);
  });

  it("names an unnamed panel, never saves it, and follows an authored aria-controls", async () => {
    await show(
      PAGE.replace('id="files"', "")
        .replace('id="h2"', 'id="h2" aria-controls="editor"')
        .replace('id="group"', 'id="group" data-resizable-persist="saved"'),
    );
    const id = at("h1").getAttribute("aria-controls")!;
    expect(at(id)).toBe(document.querySelector("nav"));
    expect(at("h2").getAttribute("aria-controls")).toBe("editor");
    press("h1", "ArrowRight");
    expect(saved("saved")).toEqual({ v: 1, sizes: {}, collapsed: {} });
    expect(group().style.cssText).not.toContain(id);
  });
});

describe("resizable collapse", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const BUTTON = `<button type="button" id="toggle" commandfor="files" command="--resizable-toggle">Files</button>`;

  it("collapses to nothing and back, with focus on the handle and nothing left to Tab to", async () => {
    await show(PAGE);
    await drag(at("h1"), { dx: 44 });
    at("link").focus();
    expect(group().collapse("files")).toBe(true);
    expect(group().collapse("files")).toBe(false);
    expect(width("files")).toBe(0);
    expect(at("files").inert).toBe(true);
    expect(document.activeElement).toBe(at("h1"));
    expect(at("files").style.getPropertyValue("--ui-resizable-expanded-size")).toBe("300px");
    expect(group().expand("files")).toBe(true);
    expect(at("files").inert).toBe(false);
    expect(width("files")).toBeCloseTo(300, 0);
    // not collapsible
    expect(group().collapse("editor")).toBe(false);
  });

  it("collapses to a rail that stays usable", async () => {
    await show(
      PAGE.replace("--min-w: 192px", "--ui-resizable-collapsed-size: 3rem; --min-w: 192px"),
    );
    group().collapse("files");
    expect(width("files")).toBe(48);
    expect(at("files").inert).toBe(false);
    expect(at("h1").getAttribute("aria-valuenow")).toBe("5");
  });

  it("takes commands from outside, keeps aria-expanded right, and reaches late buttons", async () => {
    mount(`${BUTTON}${PAGE}`);
    await frame();
    const { changes } = listen();
    expect(at("toggle").getAttribute("aria-expanded")).toBe("true");
    command("toggle");
    expect(collapsed("files")).toBe(true);
    expect(at("toggle").getAttribute("aria-expanded")).toBe("false");
    expect(changes()).toHaveLength(1);
    expect(changes()[0].detail.handle).toBeNull();
    expect(changes()[0].detail.layout.collapsed).toEqual({ files: true });
    document.body.insertAdjacentHTML("beforeend", BUTTON.replace('"toggle"', '"late"'));
    command("late");
    expect(collapsed("files")).toBe(false);
    expect(at("late").getAttribute("aria-expanded")).toBe("true");
    expect(at("toggle").getAttribute("aria-expanded")).toBe("true");
  });

  it("works on a disabled panel, and a nested panel's command stays inside", async () => {
    mount(`<button type="button" id="toggle" commandfor="inner-a" command="--resizable-toggle">A</button>
      <ui-resizable id="group" style="--w: 800px; --h: 200px">
        <div id="outer-a" data-resizable-slot="panel" data-resizable-collapsible="true"></div>
        <div data-resizable-slot="handle" role="separator" aria-label="A"></div>
        <div id="outer-b" data-resizable-slot="panel">
          <ui-resizable id="inner" style="--h: 100%">
            <div id="inner-a" data-resizable-slot="panel" data-resizable-collapsible="true" data-resizable-disabled="true"></div>
            <div id="inner-h" data-resizable-slot="handle" role="separator" aria-label="B"></div>
            <div id="inner-b" data-resizable-slot="panel"></div>
          </ui-resizable>
        </div>
      </ui-resizable>`);
    await frame();
    const outer = listen();
    command("toggle");
    expect(collapsed("inner-a")).toBe(true);
    expect(collapsed("outer-a")).toBe(false);
    // the event bubbles through the outer group once, from the inner one
    expect(outer.changes()).toHaveLength(1);
    expect(width("outer-a")).toBeCloseTo(width("outer-b"), 0);
  });

  it("needs no handle: it collapses, saves, and focus goes to the button", async () => {
    mount(`${BUTTON}<ui-resizable id="group" data-resizable-persist="saved" style="--w: 800px; --h: 200px">
      <nav id="files" data-resizable-slot="panel" data-resizable-collapsible="true" style="--flex: 0 1 200px; --min-w: 200px"><a href="#a" id="link">A</a></nav>
      <main id="editor" data-resizable-slot="panel"></main>
    </ui-resizable>`);
    await frame();
    at("link").focus();
    group().collapse("files");
    expect(document.activeElement).toBe(at("toggle"));
    expect(at("files").inert).toBe(true);
    expect(at("toggle").getAttribute("aria-expanded")).toBe("false");
    expect(saved("saved").collapsed).toEqual({ files: true });
    expect(width("editor")).toBe(800);
    group().expand("files");
    expect(widths("files", "editor")).toEqual([200, 600]);
  });

  it("focus never goes to a button in the panel that collapses", async () => {
    mount(`<ui-resizable id="group" style="--w: 800px; --h: 200px">
      <nav id="files" data-resizable-slot="panel" data-resizable-collapsible="true" style="--flex: 0 1 200px"><button id="inside" type="button" commandfor="files" command="--resizable-toggle">x</button></nav>
      <main id="editor" data-resizable-slot="panel"><button id="outside" type="button" commandfor="files" command="--resizable-toggle">x</button></main>
    </ui-resizable>`);
    await frame();
    at("inside").focus();
    command("inside");
    expect(document.activeElement).toBe(at("outside"));
  });

  it("follows an attribute the page writes itself", async () => {
    await show(PAGE);
    at("files").setAttribute("data-resizable-collapsed", "true");
    await frame();
    expect(at("files").inert).toBe(true);
    at("files").removeAttribute("data-resizable-collapsed");
    await frame();
    expect(at("files").inert).toBe(false);
  });

  it("a collapsed panel that becomes a popover is neither inert nor forgotten", async () => {
    mount(`<style id="phone">
        #files:not(:popover-open) { position: static; margin: 0; padding: 0; border: 0; }
        .phone #files:not(:popover-open) { display: none; }
        .desktop #files { display: block; }
      </style>
      <div class="desktop" id="mode">${PAGE.replace('id="group"', 'id="group" data-resizable-persist="saved"').replace('id="files"', 'id="files" popover="auto"')}</div>`);
    await frame();
    await drag(at("h1"), { dx: 44 });
    group().collapse("files");
    expect(at("files").inert).toBe(true);
    expect(saved("saved")).toMatchObject({ sizes: { files: "300px" }, collapsed: { files: true } });

    at("mode").className = "phone";
    await frame();
    expect(at("files").inert).toBe(false);
    at("files").showPopover();
    expect(at("files").inert).toBe(false);
    expect(width("files")).toBeGreaterThan(100);
    await frame();
    // a change elsewhere leaves its entry alone, and a command doesn't reach it
    group().resize("inspector", "30%");
    expect(saved("saved")).toMatchObject({ sizes: { files: "300px" }, collapsed: { files: true } });
    expect(group().expand("files")).toBe(false);
    at("files").hidePopover();
    await frame();

    at("mode").className = "desktop";
    await frame();
    expect(collapsed("files")).toBe(true);
    expect(at("files").inert).toBe(true);
    expect(width("files")).toBe(0);
  });
});

describe("resizable methods", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  it("resize() takes lengths, percentages, and shares, within the limits", async () => {
    await show(PAGE);
    const { changes } = listen();
    group().resize("files", "20rem");
    expect(width("files")).toBe(320);
    group().resize(at("files"), "900px");
    expect(width("files")).toBe(384);
    group().resize("inspector", "30%");
    expect(width("inspector")).toBeCloseTo(300, 0);
    expect(changes()).toHaveLength(3);
    group().resize("inspector", 3);
    group().resize("files", "3vw");
    group().resize("nobody", "3px");
    expect(changes()).toHaveLength(3);
    group().collapse("files");
    group().resize("files", "250px");
    expect(collapsed("files")).toBe(false);
    expect(width("files")).toBe(250);
  });

  it("getLayout() and setLayout() round-trip", async () => {
    await show(PAGE);
    expect(group().getLayout()).toEqual({
      v: 1,
      sizes: { files: "256px", editor: 1, inspector: "25%" },
      collapsed: { files: false },
    });
    group().setLayout({
      v: 1,
      sizes: { files: "300px" },
      collapsed: { files: true, editor: true },
    });
    expect(collapsed("files")).toBe(true);
    expect(collapsed("editor")).toBe(false);
    group().setLayout({ v: 1, sizes: { inspector: "20%" }, collapsed: { files: false } });
    expect(widths("files", "inspector")).toEqual([300, 200]);
    // a unit the panel doesn't have, and a value nobody would save
    group().setLayout({ v: 1, sizes: { files: 2, editor: "red" }, collapsed: {} });
    expect(width("files")).toBe(256);
  });
});

describe("resizable published sizes", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const own = (id: string) => at(id).style.getPropertyValue("--ui-resizable-size");
  const shared = (id: string) => group().style.getPropertyValue(`--ui-resizable-${id}-size`);

  it("writes the panel's on every frame and the group's when the drag is over", async () => {
    await show(PAGE);
    expect([own("files"), shared("files"), shared("editor")]).toEqual(["256px", "256px", "492px"]);
    const end = await drag(at("h1"), { dx: 40, keepDown: true });
    await frame();
    expect([own("files"), shared("files")]).toEqual(["296px", "256px"]);
    pointerUp(end);
    expect(shared("files")).toBe("296px");
    // not inherited, so a panel nested inside doesn't read its parent's
    expect(style(at("link"), "--ui-resizable-size")).toBe("");
    expect(style(at("link"), "--ui-resizable-files-size")).toBe("296px");
  });

  it("writes the group's on every frame with live, and never with off", async () => {
    await show(PAGE);
    group().setAttribute("data-resizable-publish", "live");
    const end = await drag(at("h1"), { dx: 40, keepDown: true });
    await frame();
    expect(shared("files")).toBe("296px");
    pointerUp(end);
    group().setAttribute("data-resizable-publish", "off");
    press("h1", "ArrowRight");
    expect(shared("files")).toBe("");
    expect(own("inspector")).toBe("250px");
  });

  it("follows the window after it stops resizing, and a hidden panel is 0px", async () => {
    await show(PAGE);
    group().style.setProperty("--w", "900px");
    await frame();
    expect([own("editor"), shared("editor")]).toEqual(["417px", "492px"]);
    await new Promise((done) => setTimeout(done, 250));
    expect(shared("editor")).toBe("417px");
    expect(at("h1").getAttribute("aria-valuenow")).toBe("28");
    at("inspector").hidden = true;
    await frame();
    expect(own("inspector")).toBe("0px");
    await new Promise((done) => setTimeout(done, 250));
    expect(shared("inspector")).toBe("0px");
  });
});

describe("resizable saving", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const SAVED = PAGE.replace('id="group"', 'id="group" data-resizable-persist="saved"');

  it("saves what moved and puts it back", async () => {
    await show(SAVED);
    group().style.setProperty("--w", "1100px");
    await frame();
    expect(saved("saved")).toBeNull();
    await drag(at("h1"), { dx: 50 });
    expect(saved("saved")).toEqual({
      v: 1,
      sizes: { files: "306px" },
      collapsed: { files: false },
    });
    await show(SAVED);
    expect(width("files")).toBe(306);
    // synchronously on insertion, before any frame
    mount(SAVED);
    expect(width("files")).toBe(306);
  });

  it("a reset forgets the two panels' entries, and entries of absent panels stay", async () => {
    localStorage.setItem(
      "zazz:resizable:saved",
      '{"v":1,"sizes":{"files":"300px","inspector":"30%","gone":"90px"},"collapsed":{"files":true}}',
    );
    await show(SAVED);
    expect(collapsed("files")).toBe(true);
    at("h1").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(widths("files", "inspector")).toEqual([256, 300]);
    expect(saved("saved")).toEqual({
      v: 1,
      sizes: { inspector: "30%", gone: "90px" },
      collapsed: {},
    });
  });

  it("ignores what it couldn't have written, and a unit the markup no longer has", async () => {
    localStorage.setItem(
      "zazz:resizable:saved",
      '{"v":1,"sizes":{"files":2,"editor":"200px","inspector":"30%;color:red"},"collapsed":{}}',
    );
    await show(SAVED);
    expect(widths("files", "editor", "inspector")).toEqual([256, 492, 250]);
    localStorage.setItem("zazz:resizable:saved", "{");
    await show(SAVED);
    expect(width("files")).toBe(256);
  });

  it("saves in a cookie a server can read", async () => {
    const page = SAVED.replace(
      "<ui-resizable",
      '<ui-resizable data-resizable-persist-storage="cookie"',
    );
    await show(page);
    await drag(at("h1"), { dx: 50 });
    const cookie = document.cookie
      .split("; ")
      .find((pair) => pair.startsWith("zazz-resizable-saved="))!;
    expect(JSON.parse(decodeURIComponent(cookie.split("=")[1])).sizes).toEqual({ files: "306px" });
    expect(saved("saved")).toBeNull();
    await show(page);
    expect(width("files")).toBe(306);
  });

  it("gives a panel that arrives later its saved size", async () => {
    localStorage.setItem("zazz:resizable:saved", '{"v":1,"sizes":{"late":"200px"},"collapsed":{}}');
    await show(SAVED);
    at("inspector").insertAdjacentHTML(
      "afterend",
      `<div id="h3" data-resizable-slot="handle" role="separator" aria-label="Late"></div>
       <div id="late" data-resizable-slot="panel" style="--flex: 0 1 100px"></div>`,
    );
    await frame();
    expect(width("late")).toBe(200);
    expect(at("h3").getAttribute("tabindex")).toBe("0");
    at("h3").remove();
    at("late").remove();
    await frame();
    expect(widths("files", "editor", "inspector")).toEqual([256, 492, 250]);
    expect(group().style.getPropertyValue("--ui-resizable-late-size")).toBe("");
  });
});

describe("resizable groups to come", () => {
  it("onGroupReady hears of each one, once it is ready", async () => {
    const heard: string[] = [];
    onGroupReady((element) => heard.push(`${element.id} ${element.dataset.resizableState}`));
    await show(PAGE);
    expect(heard).toEqual(["group ready"]);
  });
});

describe("resizable motion", () => {
  useKit();
  beforeEach(() => page.viewport(1100, 800));

  const running = (id: string) =>
    at(id)
      .getAnimations()
      .filter((animation) => animation instanceof CSSTransition).length;

  it("eases a command and a snap, never a load, a drag, or an arrow", async () => {
    await show(PAGE);
    expect(running("files")).toBe(0);
    const { changes } = listen();
    const end = await drag(at("h1"), { dx: 40, keepDown: true });
    await frame();
    expect(running("files")).toBe(0);
    pointerUp(end);
    press("h1", "ArrowRight");
    expect(running("files")).toBe(0);
    expect(changes()).toHaveLength(2);

    group().collapse("files");
    expect(at("group").getAttribute("data-resizable-state")).toContain("settling");
    expect(running("files")).toBeGreaterThan(0);
    // the panel is on its way, so nobody is told yet
    expect(changes()).toHaveLength(2);
    await new Promise((done) => setTimeout(done, 500));
    expect(changes()).toHaveLength(3);
    expect(changes()[2].detail.pixels.files).toBe(0);
    expect(at("group").getAttribute("data-resizable-state")).toBe("ready");
    expect(at("h1").getAttribute("aria-valuenow")).toBe("0");
  });

  it("a second toggle turns the panel around where it is, and marks it while it opens", async () => {
    await show(PAGE);
    const slow = document.createElement("style");
    slow.textContent = `#group[data-resizable-state~="settling"] > * { transition-duration: 1s !important; transition-timing-function: linear !important; }`;
    document.head.append(slow);
    const opening = () => at("files").matches('[data-resizable-state~="opening"]');
    const { changes } = listen();
    group().collapse("files");
    expect(opening()).toBe(false);
    await expect.poll(() => width("files"), { interval: 10 }).toBeLessThan(200);
    const caught = width("files");
    group().expand("files");
    expect(opening()).toBe(true);
    expect(Math.abs(width("files") - caught)).toBeLessThan(40);
    expect(changes()).toHaveLength(0);
    await expect.poll(opening, { timeout: 3000 }).toBe(false);
    expect(width("files")).toBe(256);
    expect(changes()).toHaveLength(1);

    // and back, which must not remember a size from the way there
    group().collapse("files");
    await expect.poll(() => width("files"), { timeout: 3000 }).toBe(0);
    await expect.poll(() => changes().length).toBe(2);
    group().expand("files");
    await expect.poll(() => width("files"), { interval: 10 }).toBeGreaterThan(40);
    expect(width("files")).toBeLessThan(250);
    group().collapse("files");
    expect(opening()).toBe(false);
    slow.remove();
    await expect.poll(() => width("files")).toBe(0);
    group().expand("files");
    await expect.poll(() => width("files")).toBe(256);
  });

  it("a drag that catches a transition starts from the sizes on the screen", async () => {
    await show(PAGE);
    const slow = document.createElement("style");
    slow.textContent = `#group[data-resizable-state~="settling"] > * { transition-duration: 20s !important; transition-timing-function: linear !important; }`;
    document.head.append(slow);
    const { changes } = listen();
    group().resize("files", "384px");
    for (const animation of at("files").getAnimations()) animation.currentTime = 10_000;
    for (const animation of at("editor").getAnimations()) animation.currentTime = 10_000;
    const caught = width("files");
    expect(caught).toBeGreaterThan(300);
    expect(caught).toBeLessThan(340);
    await drag(at("h1"), { dx: 10, steps: 1 });
    expect(Math.abs(width("files") - caught - 10)).toBeLessThan(1.5);
    // the interrupted change was still announced
    expect(changes()).toHaveLength(2);
    slow.remove();
  });
});

describe("resizable by a real pointer", () => {
  useKit();
  useCss(INSTANT);
  beforeEach(() => page.viewport(1100, 800));

  const mouse = commands as unknown as { mouseDown(): Promise<void>; mouseUp(): Promise<void> };

  it("grabs the area around the line, not only the line", async () => {
    await show(PAGE);
    const box = at("h1").getBoundingClientRect();
    expect(document.elementFromPoint(box.left - 5, 100)).toBe(at("h1"));
    expect(document.elementFromPoint(box.left + 5, 100)).toBe(at("h1"));
    expect(document.elementFromPoint(box.left - 9, 100)).toBe(at("files"));
  });

  it("captures the mouse and lets go", async () => {
    await show(PAGE);
    await userEvent.hover(at("h1"));
    await mouse.mouseDown();
    await userEvent.hover(at("editor"), { position: { x: 60, y: 200 }, force: true });
    await frame();
    expect(at("h1").getAttribute("data-resizable-state")).toBe("dragging");
    await mouse.mouseUp();
    await frame();
    expect(at("h1").hasAttribute("data-resizable-state")).toBe(false);
    // the mouse focuses the handle, so the arrows take over from there
    expect(document.activeElement).toBe(at("h1"));
    expect(width("files")).toBeGreaterThan(256);
    await parkPointer();
  });

  it.runIf(chromium)("a real double-click resets", async () => {
    await show(PAGE);
    group().resize("files", "300px");
    await userEvent.dblClick(at("h1"));
    expect(width("files")).toBe(256);
    await parkPointer();
  });
});
