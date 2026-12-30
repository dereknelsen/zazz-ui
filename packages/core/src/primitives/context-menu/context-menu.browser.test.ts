"use strict";

/**
 * @fileoverview The context menu: where the panel opens (at the pointer, flipped at the edges, in a
 * scrolled page, a transformed ancestor, a dialog, RTL, and under a strict CSP), that it outlives
 * the press that opened it, what opens it, where the browser keeps its own menu, which trigger it
 * is for, its event, its states, and what closes it. The keys in the panel are menu's
 * (`menu.browser.test.ts`); one pass here proves they arrive.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser";
import {
  atWidth,
  kitCss,
  lengthPx,
  mount,
  parkPointer,
  settled,
  style,
  useKit,
} from "../../../test/browser.ts";
import { drag, pointerUp } from "../../../test/pointer.ts";
import "./context-menu.ts";
import type { ContextMenuOpenDetail, UiContextMenu } from "./context-menu.ts";

const held = commands as unknown as {
  emulateForcedColors(enabled: boolean): Promise<void>;
  emulateTouch(enabled: boolean): Promise<void>;
  touchHold(x: number, y: number, ms: number): Promise<void>;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const PANEL = `<div id="menu" data-menu-slot="popover" popover="auto"><menu aria-label="Actions">
  <li><button data-ui="button" data-button-variant="ghost" type="button" name="rename">Rename</button></li>
  <li><ui-menu><button data-ui="button" data-button-variant="ghost" type="button" name="move" popovertarget="sub">Move</button>
    <div id="sub" data-menu-slot="popover" popover="auto"><menu><li><button data-ui="button" data-button-variant="ghost" type="button" name="archive">Archive</button></li></menu></div></ui-menu></li>
  <li><button data-ui="button" data-button-variant="ghost" type="button" name="delete">Delete</button></li>
</menu></div>`;

const AREA = "inline-size: 600px; block-size: 500px;";

/** One trigger, 600 by 500, with things inside it. */
const region = (inside = "", attrs = "") =>
  mount(
    `<ui-context-menu ${attrs}><div id="area" data-context-menu-slot="trigger" style="${AREA}">${inside}</div>${PANEL}</ui-context-menu>`,
  ) as UiContextMenu;

const at = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const panel = () => at("#menu");
const isOpen = () => panel().matches(":popover-open");
const focused = () =>
  document.activeElement!.getAttribute("name") ?? document.activeElement!.getAttribute("role");
const right = (node: Element, x: number, y: number, modifiers: "Shift"[] = []) =>
  userEvent.click(node, { button: "right", position: { x, y }, modifiers });

/** Sends a `contextmenu` and says whether it was left to the browser. */
const fire = (node: Element, init: PointerEventInit = {}) =>
  node.dispatchEvent(
    new PointerEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ...init,
    }),
  );

/** The panel's box once it has stopped moving. */
const box = async () => {
  await settled(panel());
  return panel().getBoundingClientRect();
};

const close = () => panel().hidePopover();

describe("context menu placement", () => {
  useKit();
  beforeEach(async () => {
    await atWidth(1000);
    await parkPointer();
    window.scrollTo(0, 0);
  });

  it("a right click opens it with its start corner at the pointer, and it outlives the release", async () => {
    region();
    await right(at("#area"), 200, 120);
    const area = at("#area").getBoundingClientRect();
    await sleep(80);
    expect(isOpen()).toBe(true);
    const at1 = await box();
    expect(Math.abs(at1.left - (area.left + 200))).toBeLessThanOrEqual(1);
    expect(Math.abs(at1.top - (area.top + 120))).toBeLessThanOrEqual(1);
    expect(focused(), "nothing is chosen yet").toBe("menu");
  });

  it("flips at each edge and in the corner, and moves back to open space", async () => {
    region();
    const { clientWidth: w } = document.documentElement;
    const h = innerHeight;
    for (const [x, y] of [
      [w - 10, 100],
      [100, h - 10],
      [w - 10, h - 10],
      [150, 90],
    ]) {
      fire(at("#area"), { clientX: x, clientY: y });
      const { left, right: end, top, bottom } = await box();
      expect(x === w - 10 ? end : left, `${x},${y} inline`).toBeCloseTo(x!, 0);
      expect(y === h - 10 ? bottom : top, `${x},${y} block`).toBeCloseTo(y!, 0);
    }
  });

  it("a panel that fits on neither side is held in the window, and scrolls when it is taller", async () => {
    region();
    const list = panel().querySelector("menu")!;
    const items = (count: number) =>
      list.insertAdjacentHTML(
        "beforeend",
        '<li><button data-ui="button" type="button">Item</button></li>'.repeat(count),
      );
    items(14);
    fire(at("#area"), { clientX: 100, clientY: innerHeight / 2 });
    const some = await box();
    expect(some.height).toBeGreaterThan(innerHeight / 2);
    expect(some.bottom).toBeCloseTo(innerHeight, 0);
    expect(some.top).toBeGreaterThanOrEqual(0);
    items(30);
    fire(at("#area"), { clientX: 100, clientY: innerHeight / 2 });
    const all = await box();
    expect(all.top).toBeCloseTo(0, 0);
    expect(all.height).toBeCloseTo(innerHeight, 0);
    expect(panel().scrollHeight).toBeGreaterThan(panel().clientHeight);
  });

  it("holds in a scrolled page, a transformed ancestor, a modal dialog, and RTL", async () => {
    const inner = `<ui-context-menu><div id="area" data-context-menu-slot="trigger" style="${AREA}"></div>${PANEL}</ui-context-menu>`;
    const pages: Record<string, string> = {
      scrolled: `<div style="padding-block: 700px 2000px">${inner}</div>`,
      transformed: `<div style="transform: translate(40px, 30px) scale(0.9)">${inner}</div>`,
      dialog: `<dialog data-ui="dialog">${inner}</dialog>`,
      rtl: `<div dir="rtl">${inner}</div>`,
    };
    for (const [name, html] of Object.entries(pages)) {
      const root = mount(html);
      if (name === "scrolled") window.scrollTo(0, 650);
      if (root instanceof HTMLDialogElement) root.showModal();
      fire(at("#area"), { clientX: 420, clientY: 200 });
      const { left, right: end, top } = await box();
      expect(name === "rtl" ? end : left, name).toBeCloseTo(420, 0);
      expect(top, name).toBeCloseTo(200, 0);
      close();
      window.scrollTo(0, 0);
    }
  });

  it("opens at the pointer under style-src-attr 'none'", async () => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "inline-size: 700px; block-size: 500px; border: 0";
    document.body.replaceChildren(iframe);
    const doc = iframe.contentDocument!;
    doc.open();
    doc.write(
      `<!doctype html><meta http-equiv="Content-Security-Policy" content="style-src-attr 'none'"><style>${kitCss()}</style><body>${PANEL}`,
    );
    doc.close();
    // the element is the page's own; what the policy judges is the write to the panel's style
    const inner = doc.querySelector<HTMLElement>("#menu")!;
    for (const side of ["inline-start", "inline-end"]) {
      inner.style.setProperty(`--_context-menu-${side}`, "120px");
    }
    for (const side of ["block-start", "block-end"]) {
      inner.style.setProperty(`--_context-menu-${side}`, "90px");
    }
    const root = doc.createElement("ui-context-menu");
    inner.replaceWith(root);
    root.append(inner);
    inner.dataset.contextMenuState = "placed";
    inner.showPopover();
    await settled(inner);
    const placed = inner.getBoundingClientRect();
    expect(placed.left).toBeCloseTo(120, 0);
    expect(placed.top).toBeCloseTo(90, 0);
  });

  it("takes its width, its shadow, and its items' radius from menu", async () => {
    document.documentElement.style.cssText =
      "--ui-menu-min-w: 333px; --ui-menu-button-radius: 11px; --ui-menu-shadow: 0 0 9px rgb(1, 2, 3)";
    region();
    fire(at("#area"));
    await box();
    expect(lengthPx("var(--ui-menu-min-w)")).toBe(333);
    expect(style(panel(), "min-inline-size")).toBe("333px");
    expect(style(panel(), "box-shadow")).toContain("9px");
    expect(style(at("[name=rename]"), "border-top-left-radius")).toBe("11px");
    document.documentElement.style.cssText = "";
  });
});

describe("context menu opening", () => {
  useKit();
  beforeEach(async () => {
    await atWidth(1000);
    await parkPointer();
  });

  it("the Menu key and Shift+F10 open it at the focused element, on its first item", async () => {
    region(`<button type="button" name="inside" style="margin: 80px">Inside</button>`);
    for (const press of ["{ContextMenu}", "{Shift>}{F10}{/Shift}"]) {
      at("[name=inside]").focus();
      await userEvent.keyboard(press);
      expect(isOpen(), press).toBe(true);
      expect(focused()).toBe("rename");
      const button = at("[name=inside]").getBoundingClientRect();
      const { left, top } = await box();
      expect(left).toBeCloseTo(button.left, 0);
      expect(top).toBeCloseTo(button.bottom, 0);
      await userEvent.keyboard("{Escape}");
      expect([isOpen(), focused()]).toEqual([false, "inside"]);
    }
  });

  it("a second right click moves it, one in the panel does nothing, and Shift asks for the browser's", async () => {
    region();
    fire(at("#area"), { clientX: 60, clientY: 60 });
    fire(at("#area"), { clientX: 300, clientY: 200 });
    expect((await box()).left).toBeCloseTo(300, 0);
    expect(fire(at("[name=rename]"), { clientX: 320, clientY: 220 }), "prevented").toBe(false);
    expect((await box()).left).toBeCloseTo(300, 0);
    close();
    expect(fire(at("#area"), { shiftKey: true })).toBe(true);
    expect(isOpen()).toBe(false);
  });

  it("the browser keeps its menu over a field, a link, and selected text, unless told not to", () => {
    const inside = `<input id="field" /><textarea id="area2"></textarea><div id="edit" contenteditable>a</div>
      <a href="#x"><b id="link">link</b></a><p id="text">some text</p><input id="check" type="checkbox" />`;
    const select = () => getSelection()!.selectAllChildren(at("#text"));
    region(inside);
    select();
    for (const id of ["field", "area2", "edit", "link", "text"]) {
      expect(fire(at(`#${id}`)), id).toBe(true);
      expect(isOpen(), id).toBe(false);
    }
    expect(fire(at("#check")), "nothing to paste into").toBe(false);
    close();

    region(inside, 'data-context-menu-native="none"');
    select();
    for (const id of ["field", "area2", "edit", "link", "text"]) {
      expect(fire(at(`#${id}`)), id).toBe(false);
      close();
    }

    region(inside, 'data-context-menu-native="none"');
    at("#area").setAttribute("data-context-menu-native", "link");
    expect(fire(at("#link")), "the trigger wins").toBe(true);
    expect(fire(at("#field"))).toBe(false);
    close();
    getSelection()!.removeAllRanges();
  });

  it("a trigger that is a link opens it", () => {
    mount(
      `<ui-context-menu><a id="area" href="#x" data-context-menu-slot="trigger">A</a>${PANEL}</ui-context-menu>`,
    );
    expect(fire(at("#area"))).toBe(false);
    expect(isOpen()).toBe(true);
  });

  it("nested roots: only the inner trigger's menu opens, or neither", () => {
    mount(`<ui-context-menu id="outer"><div data-context-menu-slot="trigger">
        <ui-context-menu id="inner"><div id="area" data-context-menu-slot="trigger"><input id="field" /></div>${PANEL}</ui-context-menu>
      </div><div id="outer-menu" data-menu-slot="popover" popover="auto"><menu aria-label="Outer"></menu></div></ui-context-menu>`);
    fire(at("#area"));
    expect(isOpen()).toBe(true);
    expect(at("#outer-menu").matches(":popover-open")).toBe(false);
    close();
    expect(fire(at("#field"))).toBe(true);
    expect(document.querySelector(":popover-open")).toBeNull();
  });

  it("fires zazz:context-menu-open before the panel shows, and stays closed when canceled", async () => {
    const root = region(`<button type="button" name="more" popovertarget="menu">More</button>`);
    const seen: [string, boolean, boolean][] = [];
    let isCanceled = false;
    root.addEventListener("zazz:context-menu-open", (event) => {
      const { source, trigger } = (event as CustomEvent<ContextMenuOpenDetail>).detail;
      seen.push([source, isOpen(), trigger === at("#area") && event.target === trigger]);
      if (isCanceled) event.preventDefault();
    });
    fire(at("#area"));
    close();
    at("[name=more]").focus();
    await userEvent.keyboard("{ContextMenu}");
    close();
    at("[name=more]").click();
    close();
    root.openAt(at("#area"));
    expect(seen).toEqual(["pointer", "keyboard", "button", "script"].map((s) => [s, false, true]));
    root.close();
    expect(isOpen()).toBe(false);

    isCanceled = true;
    expect(fire(at("#area")), "the browser's menu instead").toBe(true);
    at("[name=more]").click();
    root.openAt(at("#area"));
    expect(isOpen()).toBe(false);
    expect(document.querySelector("[data-context-menu-state=open]")).toBeNull();
  });

  it("in a table, trigger is the row in an item's click handler, from the pointer or a button", async () => {
    const row = (id: number) =>
      `<tr id="row${id}" data-context-menu-slot="trigger"><td>File ${id}</td><td><button type="button" name="more${id}" popovertarget="menu">More</button></td></tr>`;
    const root = mount(
      `<ui-context-menu><table><tbody>${[1, 2, 3].map(row).join("")}</tbody></table>${PANEL}</ui-context-menu>`,
    ) as UiContextMenu;
    const used: string[] = [];
    root.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).closest("[name=delete]")) used.push(root.trigger!.id);
    });
    await right(at("#row2"), 5, 5);
    expect(at("#row2").getAttribute("data-context-menu-state")).toBe("open");
    await userEvent.click(at("[name=delete]"));
    expect(isOpen()).toBe(false);
    expect(document.querySelector("tr[data-context-menu-state]")).toBeNull();

    await userEvent.click(at("[name=more3]"));
    expect(at("#row3").getAttribute("data-context-menu-state")).toBe("open");
    expect(panel().hasAttribute("data-context-menu-state"), "beside the button").toBe(false);
    if (CSS.supports("position-area: block-end")) {
      const button = at("[name=more3]").getBoundingClientRect();
      expect((await box()).top).toBeGreaterThanOrEqual(button.bottom);
    }
    await expect.poll(focused).toBe("menu");
    await userEvent.click(at("[name=delete]"));
    expect(used).toEqual(["row2", "row3"]);
    expect(focused(), "focus goes back to the button").toBe("more3");
  });

  it("has menu's roles, keys, and submenus, and a name when the author gave none", async () => {
    const root = region(`<button type="button" name="more" popovertarget="menu">More</button>`);
    panel().querySelector("menu")!.removeAttribute("aria-label");
    at("[name=more]").focus();
    await userEvent.keyboard("{ArrowUp}");
    await expect.poll(focused).toBe("delete");
    const list = panel().querySelector("menu")!;
    expect([list.getAttribute("role"), list.getAttribute("aria-label")]).toEqual([
      "menu",
      "Context menu",
    ]);
    expect(at("[name=more]").getAttribute("aria-haspopup")).toBe("menu");
    expect(at("#area").hasAttribute("role")).toBe(false);
    await userEvent.keyboard("m{ArrowRight}");
    expect(focused()).toBe("archive");
    await userEvent.keyboard("{Escape}");
    expect([isOpen(), focused()]).toEqual([true, "move"]);
    await userEvent.keyboard("{Escape}");
    expect([isOpen(), focused()]).toEqual([false, "more"]);
    expect(root.trigger).toBe(at("#area"));
  });

  it("closes when the page is scrolled by hand, or the window loses focus or changes size", async () => {
    region();
    for (const [name, leave] of [
      ["wheel", () => at("#area").dispatchEvent(new WheelEvent("wheel", { bubbles: true }))],
      ["blur", () => window.dispatchEvent(new Event("blur"))],
      ["resize", () => window.dispatchEvent(new Event("resize"))],
    ] as const) {
      fire(at("#area"));
      panel().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      expect(isOpen(), "scrolling the panel itself").toBe(true);
      leave();
      expect(isOpen(), name).toBe(false);
    }
    fire(at("#area"));
    window.dispatchEvent(new Event("scroll"));
    expect(isOpen(), "a scroll by a script").toBe(true);
  });

  it("an open trigger is painted only when the hook is set, over its own background", async () => {
    region();
    at("#area").style.backgroundColor = "rgb(1, 2, 3)";
    fire(at("#area"));
    const none = style(at("#area"), "background-image");
    expect(none).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    document.documentElement.style.setProperty(
      "--ui-context-menu-trigger-bg--open",
      "rgb(9, 8, 7)",
    );
    expect(style(at("#area"), "background-image")).toContain("rgb(9, 8, 7)");
    expect(style(at("#area"), "background-color")).toBe("rgb(1, 2, 3)");
    document.documentElement.removeAttribute("style");
  });
});

describe("context menu touch", () => {
  useKit();
  beforeEach(() => atWidth(1000));

  it("opens after half a second without moving; 10px or a second finger ends it", async () => {
    region();
    const from = { x: 120, y: 90 };
    const still = await drag(at("#area"), {
      from,
      dx: 6,
      hold: 520,
      pointerType: "touch",
      keepDown: true,
    });
    expect(isOpen()).toBe(true);
    const { left, top } = await box();
    expect(left).toBeCloseTo(120, 0);
    expect(top).toBeCloseTo(90, 0);
    pointerUp(still, "touch");
    expect(isOpen()).toBe(true);
    close();
    await sleep(500);

    await drag(at("#area"), { from, dx: 14, hold: 550, pointerType: "touch" });
    expect(isOpen(), "moved").toBe(false);
    const held1 = drag(at("#area"), { from, hold: 550, pointerType: "touch" });
    at("#area").dispatchEvent(
      new PointerEvent("pointerdown", { pointerId: 2, pointerType: "touch", bubbles: true }),
    );
    await held1;
    expect(isOpen(), "a second finger").toBe(false);
  });

  it.each(["touch", ""])(
    "stays where the finger is when the browser reports the hold too (pointerType %j)",
    async (pointerType) => {
      const root = region();
      const sources: string[] = [];
      root.addEventListener("zazz:context-menu-open", (event) =>
        sources.push((event as CustomEvent<ContextMenuOpenDetail>).detail.source),
      );
      const press = await drag(at("#area"), {
        from: { x: 120, y: 90 },
        hold: 550,
        pointerType: "touch",
        keepDown: true,
      });
      const before = await box();
      // Chromium gives a hold no button, as it does a key
      expect(fire(at("#area"), { button: -1, pointerType, clientX: 120, clientY: 90 })).toBe(false);
      const after = await box();
      expect([after.left, after.top]).toEqual([before.left, before.top]);
      expect(sources).toEqual(["touch"]);
      pointerUp(press, "touch");
      expect(isOpen()).toBe(true);
    },
  );

  it("comes back when lifting the finger closes it, as Safari on iOS does", async () => {
    const root = region();
    let opened = 0;
    root.addEventListener("zazz:context-menu-open", () => (opened += 1));
    const hold = () =>
      drag(at("#area"), {
        from: { x: 120, y: 90 },
        hold: 550,
        pointerType: "touch",
        keepDown: true,
      });

    const press = await hold();
    const before = await box();
    panel().hidePopover();
    pointerUp(press, "touch");
    expect([isOpen(), opened, focused()]).toEqual([true, 1, "menu"]);
    expect(at("#area").getAttribute("data-context-menu-state")).toBe("open");
    const after = await box();
    expect([after.left, after.top]).toEqual([before.left, before.top]);
    // later it closes as ever
    panel().hidePopover();
    expect(isOpen()).toBe(false);

    const second = await hold();
    root.close();
    pointerUp(second, "touch");
    expect(isOpen(), "closed by a script").toBe(false);
  });

  describe.runIf(server.browser === "chromium")("with a real finger", () => {
    beforeEach(() => held.emulateTouch(true));
    afterEach(() => held.emulateTouch(false));

    it("holding opens it once, lifting keeps it open, and the trigger gets no click", async () => {
      await page.viewport(390, 700);
      const root = region();
      const sources: string[] = [];
      let clicks = 0;
      root.addEventListener("zazz:context-menu-open", (event) =>
        sources.push((event as CustomEvent<ContextMenuOpenDetail>).detail.source),
      );
      at("#area").addEventListener("click", () => (clicks += 1));
      const frameBox = window.frameElement!.getBoundingClientRect();
      await held.touchHold(frameBox.left + 60, frameBox.top + 60, 900);
      await sleep(100);
      expect(sources).toEqual(["touch"]);
      expect([isOpen(), clicks]).toEqual([true, 0]);
      expect(focused()).toBe("menu");
      expect(style(at("#area"), "user-select")).toBe("none");

      // the next tap is the item's
      let used = 0;
      at("[name=rename]").addEventListener("click", () => (used += 1));
      const item = at("[name=rename]").getBoundingClientRect();
      await held.touchHold(frameBox.left + item.left + 20, frameBox.top + item.top + 15, 60);
      await expect.poll(() => used).toBe(1);
      expect(isOpen()).toBe(false);
    });
  });
});

describe.runIf(server.browser === "chromium")("context menu in forced colors", () => {
  useKit();
  beforeEach(() => held.emulateForcedColors(true));
  afterEach(() => held.emulateForcedColors(false));

  it("outlines the open trigger", () => {
    region();
    fire(at("#area"));
    expect(style(at("#area"), "outline-style")).toBe("solid");
    expect(style(at("#area"), "outline-width")).toBe("1px");
  });
});
