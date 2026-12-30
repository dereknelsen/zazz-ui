"use strict";

/**
 * @fileoverview The menu: the panel slot takes the menu's width and
 * shadow hooks in tag and attribute form, nested buttons take the menu's
 * radius, a dual-mode `--min-w` utility on the panel beats the hook, and the
 * arrow keys skip disabled items. With `data-menu-pattern="actions"`: the ARIA
 * menu roles, every key, checkable items, submenus, and what the mouse does.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import {
  atWidth,
  frame,
  lengthPx,
  mount,
  parkPointer,
  scale,
  settled,
  style,
  useKit,
} from "../../../test/browser.ts";
import "./menu.ts";

const MENU = (
  id: string,
  attrs = "",
) => `<button data-ui="button" type="button" popovertarget="${id}">Open</button>
  <div id="${id}" data-menu-slot="popover" popover="auto" ${attrs}><menu><li><a href="#" data-ui="button" data-button-variant="ghost">Item</a></li></menu></div>`;

describe("menu", () => {
  useKit();

  it("sizes the panel and rounds nested buttons from the menu hooks in both forms", () => {
    const root = mount(`<div>
      <ui-menu data-tag>${MENU("a")}</ui-menu>
      <nav data-ui="menu" data-attr>${MENU("b")}</nav>
      <div data-radius style="--radius: var(--ui-menu-button-radius)"></div>
    </div>`);
    const minWidth = lengthPx("var(--ui-menu-min-w)");
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const panel = root.querySelector(`${selector} [data-menu-slot='popover']`) as HTMLElement;
      panel.showPopover();
      expect(Number.parseFloat(style(panel, "min-inline-size")), selector).toBeCloseTo(minWidth, 1);
      expect(style(panel.querySelector("[data-ui~='button']")!, "border-radius"), selector).toBe(
        style(root.querySelector("[data-radius]")!, "border-radius"),
      );
      panel.hidePopover();
    }
  });

  it("a scale-number --min-w on the panel beats the hook", () => {
    const root = mount(`<ui-menu>${MENU("c", 'style="--min-w: 60"')}</ui-menu>`);
    const panel = root.querySelector("[data-menu-slot='popover']") as HTMLElement;
    panel.showPopover();
    expect(Number.parseFloat(style(panel, "min-inline-size"))).toBeCloseTo(scale(60), 1);
    panel.hidePopover();
  });

  it("the arrow keys skip a disabled button, an aria-disabled link, and a button in a disabled fieldset", () => {
    const root = mount(`<ui-menu><button type="button" popovertarget="k">Open</button>
      <div id="k" data-menu-slot="popover" popover="auto"><menu>
        <li><button type="button" data-first>One</button></li>
        <li><button type="button" disabled>Off</button></li>
        <li><a href="#" aria-disabled="true">Off</a></li>
        <li><fieldset disabled><button type="button">Off</button></fieldset></li>
        <li><button type="button" data-last>Two</button></li>
      </menu></div></ui-menu>`);
    const panel = root.querySelector<HTMLElement>("[data-menu-slot='popover']")!;
    const first = root.querySelector<HTMLElement>("[data-first]")!;
    const last = root.querySelector<HTMLElement>("[data-last]")!;
    const press = (key: string) =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    panel.showPopover();
    first.focus();
    press("ArrowDown");
    expect(document.activeElement, "down skips to the next enabled item").toBe(last);
    press("ArrowDown");
    expect(document.activeElement, "down wraps").toBe(first);
    press("ArrowUp");
    expect(document.activeElement, "up wraps past the disabled items").toBe(last);
    panel.hidePopover();
  });
});

const GHOST = 'data-ui="button" data-button-variant="ghost"';
const WIDE = 'style="--justify: start; --w: 100%"';
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"></svg>';

/** The items of a menu with one of everything, in order. */
const ITEMS = `
  <li><button ${GHOST} type="button" name="rename" ${WIDE}>${ICON} Rename <kbd>F2</kbd></button></li>
  <li><button ${GHOST} type="button" name="off" disabled ${WIDE}>Remove</button></li>
  <li><a ${GHOST} href="#run" name="run" ${WIDE}>Run</a></li>
  <li><ui-menu>
    <button ${GHOST} type="button" name="share" popovertarget="share" ${WIDE}>${ICON} Share ${ICON}</button>
    <div id="share" data-menu-slot="popover" popover="auto"><menu>
      <li><button ${GHOST} type="button" name="copy" ${WIDE}>${ICON} Copy link</button></li>
      <li><button ${GHOST} type="button" name="email" ${WIDE}>Email</button></li>
    </menu></div>
  </ui-menu></li>
  <li><hr data-ui="separator" /></li>
  <li data-menu-slot="group"><span data-menu-slot="label">View</span><menu>
    <li><label ${GHOST} ${WIDE}><input type="checkbox" name="urls" /> Urls</label></li>
  </menu></li>
  <li data-menu-slot="group"><span data-menu-slot="label">Theme</span><menu>
    <li><label ${GHOST} ${WIDE}><input data-ui="radio" type="radio" name="theme" value="light" checked /> Light</label></li>
    <li><label ${GHOST} ${WIDE}><input data-ui="radio" type="radio" name="theme" value="dark" /> Dark</label></li>
  </menu></li>
  <li><button ${GHOST} type="button" name="delete" ${WIDE}>Delete</button></li>`;

const actions = (attrs = 'data-menu-pattern="actions"') =>
  mount(`<div style="display: grid; justify-items: start">
    <ui-menu ${attrs}>
      <button data-ui="button" type="button" name="open" popovertarget="m">Open</button>
      <div id="m" data-menu-slot="popover" data-popover-side="bottom" popover="auto"><menu>${ITEMS}</menu></div>
    </ui-menu>
    <button type="button" name="after">After</button>
  </div>`);

const byName = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const panel = (id = "m") => document.getElementById(id)!;
const isOpen = (id = "m") => panel(id).matches(":popover-open");
/** The name (and value, of a radio) of what has focus, or its role. */
const focused = () => {
  const node = document.activeElement as HTMLInputElement;
  if (node.type === "radio") return node.value;
  return node.getAttribute("name") ?? node.getAttribute("role");
};
const keys = (text: string) => userEvent.keyboard(text);

describe("menu, every pattern", () => {
  useKit();
  beforeEach(parkPointer);

  it("a disclosure gets no roles, keeps its Tab stops, and stays open when an item is used", async () => {
    actions("");
    byName("open").focus();
    await keys("{ArrowDown}");
    expect(focused()).toBe("rename");
    expect(document.querySelector("[role^=menu], [role=none], [aria-haspopup]")).toBeNull();
    byName("rename").click();
    expect(isOpen()).toBe(true);
    expect(byName("rename").hasAttribute("tabindex")).toBe(false);
  });

  it("the arrows go through links, buttons, a submenu's button, checkboxes, and radios", async () => {
    actions("");
    byName("open").focus();
    await keys("{ArrowDown}");
    const seen = [focused()];
    for (let i = 0; i < 7; i += 1) {
      await keys("{ArrowDown}");
      seen.push(focused());
    }
    expect(seen).toEqual(["rename", "run", "share", "urls", "light", "dark", "delete", "rename"]);
    expect(document.querySelector<HTMLInputElement>("[value=light]")!.checked).toBe(true);
  });

  it("a submenu opens to the side with its first item beside its button, and mirrors in RTL", async () => {
    await atWidth(1100);
    for (const dir of ["ltr", "rtl"]) {
      const root = actions();
      root.dir = dir;
      byName("open").click();
      await settled(panel());
      byName("share").click();
      await settled(panel("share"));
      const button = byName("share").getBoundingClientRect();
      const first = byName("copy").getBoundingClientRect();
      expect(first.top, dir).toBeCloseTo(button.top, 0);
      if (dir === "ltr") expect(first.left).toBeGreaterThan(button.right);
      else expect(first.right).toBeLessThan(button.left);
      panel().hidePopover();
    }
  });

  it("on a phone a submenu opens below its button, inside the window", async () => {
    await atWidth(375);
    actions();
    byName("open").click();
    byName("share").click();
    await settled(panel("share"));
    const button = byName("share").getBoundingClientRect();
    const box = panel("share").getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(button.bottom);
    expect(box.left).toBeGreaterThan(button.left);
    expect(box.right).toBeLessThanOrEqual(375);
    await atWidth(1100);
  });

  it("on a phone a submenu at the bottom of the window opens above its button", async () => {
    await atWidth(375);
    actions();
    panel().style.cssText = "position-area: none; inset: auto auto 0 20px; margin: 0";
    const last = byName("share").closest("li")!;
    while (last.nextElementSibling) last.nextElementSibling.remove();
    panel().showPopover();
    byName("share").click();
    await settled(panel("share"));
    const button = byName("share").getBoundingClientRect();
    const box = panel("share").getBoundingClientRect();
    expect(box.bottom).toBeLessThanOrEqual(button.top);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(375);
    await atWidth(1100);
  });

  it("rows are one height, and text starts at one place beside an icon, a checkbox, or a radio", async () => {
    for (const width of [1440, 800]) {
      await atWidth(width);
      actions();
      panel().showPopover();
      await settled(panel());
      const text = (node: Element) => {
        const range = document.createRange();
        const last = Array.from(node.childNodes).find(
          (child) => child.nodeType === 3 && child.textContent!.trim(),
        )!;
        range.selectNodeContents(last);
        range.setStart(last, last.textContent!.search(/\S/));
        return range.getBoundingClientRect().left;
      };
      const label = (name: string) => byName(name).closest("label")!;
      for (const name of ["urls", "theme"]) {
        expect(text(label(name)), name).toBeCloseTo(text(byName("rename")), 0);
      }
      const heights = ["run", "rename", "share"].map(
        (name) => byName(name).getBoundingClientRect().height,
      );
      heights.push(label("urls").getBoundingClientRect().height);
      for (const height of heights) expect(height).toBeCloseTo(heights[0]!, 0);
      panel().hidePopover();
    }
    await atWidth(1100);
  });
});

describe('menu, data-menu-pattern="actions"', () => {
  useKit();
  beforeEach(parkPointer);

  it("writes the ARIA menu roles and names, on items added later too", async () => {
    actions();
    const list = panel().querySelector(":scope > menu")!;
    const role = (name: string) => byName(name).getAttribute("role");
    expect(list.getAttribute("role")).toBe("menu");
    expect(document.getElementById(list.getAttribute("aria-labelledby")!)).toBe(byName("open"));
    expect(byName("open").getAttribute("aria-haspopup")).toBe("menu");
    expect(byName("share").getAttribute("aria-haspopup")).toBe("menu");
    expect(panel("share").querySelector("menu")!.getAttribute("role")).toBe("menu");
    expect(["rename", "run", "share", "copy"].map(role)).toEqual(Array(4).fill("menuitem"));
    expect(role("urls")).toBe("menuitemcheckbox");
    expect(role("theme")).toBe("menuitemradio");
    const group = panel().querySelector("[data-menu-slot=group]")!;
    expect(group.getAttribute("role")).toBe("group");
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent).toBe(
      "View",
    );
    expect(group.querySelector("menu")!.getAttribute("role")).toBe("none");
    expect(panel().querySelector("kbd")!.getAttribute("aria-hidden")).toBe("true");
    for (const li of panel().querySelectorAll("li:not([data-menu-slot])")) {
      expect(li.getAttribute("role")).toBe("none");
    }
    for (const item of panel().querySelectorAll("a, button, input")) {
      expect(item.getAttribute("tabindex")).toBe("-1");
    }
    list.insertAdjacentHTML("beforeend", '<li><button type="button" name="new">New</button></li>');
    await frame();
    expect(role("new")).toBe("menuitem");
  });

  it("focuses the first item from a key, the last from ArrowUp, and the list from a click", async () => {
    actions();
    for (const [key, item] of [
      ["{Enter}", "rename"],
      [" ", "rename"],
      ["{ArrowDown}", "rename"],
      ["{ArrowUp}", "delete"],
    ]) {
      byName("open").focus();
      await keys(key!);
      await expect.poll(focused, { message: key }).toBe(item);
      await keys("{Escape}");
      expect(isOpen()).toBe(false);
      expect(focused()).toBe("open");
    }
    await userEvent.click(byName("open"));
    await expect.poll(focused).toBe("menu");
    await keys("{ArrowDown}");
    expect(focused()).toBe("rename");
    await keys("{End}");
    expect(focused()).toBe("delete");
    await keys("{Home}");
    expect(focused()).toBe("rename");
  });

  it("letters go to the item that starts with them, not reading its shortcut", async () => {
    actions();
    byName("open").focus();
    await keys("{ArrowDown}");
    await keys("r");
    expect(focused(), "one letter: the next match").toBe("run");
    await keys("r");
    expect(focused(), "again: round to the first").toBe("rename");
    await new Promise((resolve) => setTimeout(resolve, 550));
    await keys("ru");
    expect(focused()).toBe("run");
    await new Promise((resolve) => setTimeout(resolve, 550));
    await keys("u");
    expect(focused()).toBe("urls");
  });

  it("Enter and Space use an item once and close the menu; Space presses a link too", async () => {
    actions();
    const used: string[] = [];
    panel().addEventListener("click", (event) => {
      event.preventDefault();
      used.push((event.target as HTMLElement).getAttribute("name")!);
    });
    for (const [item, key] of [
      ["rename", "{Enter}"],
      ["rename", " "],
      ["run", "{Enter}"],
      ["run", " "],
    ]) {
      byName("open").focus();
      await keys("{ArrowDown}");
      byName(item!).focus();
      await keys(key!);
      expect(isOpen(), `${item} ${key}`).toBe(false);
      expect(focused()).toBe("open");
    }
    expect(used).toEqual(["rename", "rename", "run", "run"]);
  });

  it("a checkable item changes once: Space and a click leave the menu open, Enter closes it", async () => {
    actions();
    let changes = 0;
    panel().addEventListener("change", () => (changes += 1));
    byName("open").focus();
    await keys("{ArrowDown}");
    byName("urls").focus();
    await keys(" ");
    expect([byName("urls").checked, changes, isOpen()]).toEqual([true, 1, true]);
    await userEvent.click(byName("urls").closest("label")!);
    expect([byName("urls").checked, changes, isOpen()]).toEqual([false, 2, true]);
    const dark = document.querySelector<HTMLInputElement>("[value=dark]")!;
    dark.focus();
    expect(dark.checked).toBe(false);
    await keys("{Enter}");
    expect([dark.checked, changes, isOpen()]).toEqual([true, 3, false]);
  });

  it("data-menu-select-behavior turns either around, on a label as well", async () => {
    actions();
    byName("rename").setAttribute("data-menu-select-behavior", "persist");
    byName("urls").closest("label")!.setAttribute("data-menu-select-behavior", "close");
    await userEvent.click(byName("open"));
    await userEvent.click(byName("rename"));
    expect(isOpen()).toBe(true);
    await userEvent.click(byName("urls").closest("label")!);
    expect(isOpen()).toBe(false);
  });

  it("Tab closes the menu and goes on from its button", async () => {
    actions();
    byName("open").focus();
    await keys("{ArrowDown}");
    await keys("{ArrowDown}");
    const press = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(false);
    expect(isOpen()).toBe(false);
    expect(focused()).toBe("open");
  });

  it("ArrowRight enters a submenu; ArrowLeft and Escape close only it; RTL swaps them", async () => {
    for (const [dir, into, out] of [
      ["ltr", "{ArrowRight}", "{ArrowLeft}"],
      ["rtl", "{ArrowLeft}", "{ArrowRight}"],
    ]) {
      actions().dir = dir!;
      byName("open").focus();
      await keys("{ArrowDown}");
      await keys("s");
      expect(focused()).toBe("share");
      await keys(out!);
      expect(isOpen("share")).toBe(false);
      for (const leave of [out!, "{Escape}"]) {
        await keys(into!);
        expect(focused(), dir).toBe("copy");
        await keys("{ArrowDown}");
        expect(focused()).toBe("email");
        await keys(leave);
        expect([isOpen("share"), isOpen(), focused()], leave).toEqual([false, true, "share"]);
      }
      await keys("{ArrowDown}");
      expect(focused(), "on its button, ArrowDown moves on").toBe("urls");
      await keys("{ArrowUp}");
      await keys("{Enter}");
      expect(focused()).toBe("copy");
      await keys("{Enter}");
      expect([isOpen("share"), isOpen(), focused()]).toEqual([false, false, "open"]);
    }
  });

  it("the mouse moves focus, opens a submenu it rests on, and closes it for another item", async () => {
    await atWidth(1100);
    actions();
    await userEvent.click(byName("open"));
    await userEvent.hover(byName("rename"));
    expect(focused()).toBe("rename");
    await userEvent.hover(byName("share"));
    expect(focused()).toBe("share");
    expect(isOpen("share")).toBe(false);
    await expect.poll(() => isOpen("share")).toBe(true);
    expect(focused(), "focus stays on the button").toBe("share");
    await userEvent.click(byName("share"));
    expect(isOpen("share"), "a click doesn't close it again").toBe(true);
    await userEvent.hover(byName("email"));
    expect(focused()).toBe("email");
    expect(isOpen("share")).toBe(true);
    await keys("{Escape}");
    await frame();
    expect([isOpen("share"), focused()], "a still mouse doesn't take focus").toEqual([
      false,
      "share",
    ]);
    await userEvent.hover(byName("rename"));
    await userEvent.hover(byName("share"));
    await expect.poll(() => isOpen("share")).toBe(true);
    await userEvent.hover(byName("rename"));
    await expect.poll(() => isOpen("share")).toBe(false);
    expect(isOpen()).toBe(true);
    await userEvent.hover(panel().querySelector("[data-menu-slot=label]")!);
    expect(focused(), "between items nothing is chosen").toBe("menu");
  });

  it("a diagonal move to a submenu passes over the other items; a stop there chooses one", async () => {
    await atWidth(1100);
    actions();
    await userEvent.click(byName("open"));
    await userEvent.hover(byName("share"));
    await expect.poll(() => isOpen("share")).toBe(true);
    await settled(panel("share"));
    // the submenu runs down beside the items after its button
    const move = (x: number, y: number) =>
      document.elementFromPoint(x, y)!.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: x,
          clientY: y,
          bubbles: true,
          pointerType: "mouse",
        }),
      );
    const button = byName("share").getBoundingClientRect();
    const sub = panel("share").getBoundingClientRect();
    move(button.right - 60, button.bottom - 6);
    move(button.right - 50, button.bottom + 4);
    move(button.right - 30, button.bottom + 12);
    expect([focused(), isOpen("share")]).toEqual(["share", true]);
    expect(panel().getAttribute("data-menu-state")).toBe("no-hover");
    expect(sub.bottom).toBeGreaterThan(button.bottom + 12);
    await expect.poll(() => isOpen("share"), { timeout: 1000 }).toBe(true);
    // away from it, at once
    move(button.right - 80, byName("urls").getBoundingClientRect().top + 8);
    expect([focused(), isOpen("share")]).toEqual(["urls", false]);
  });

  it("the keys leave one lit item: the one under a still mouse goes out", async () => {
    await atWidth(1100);
    actions();
    await userEvent.click(byName("open"));
    await userEvent.hover(byName("rename"));
    await settled(byName("rename"));
    const lit = style(byName("rename"), "background-color");
    await keys("{ArrowDown}");
    await settled(byName("rename"));
    expect(style(byName("rename"), "background-color")).not.toBe(lit);
    await userEvent.hover(byName("delete"));
    await settled(byName("delete"));
    expect(style(byName("delete"), "background-color")).toBe(lit);
  });

  it("the ring of a checkbox item is drawn around the whole row", async () => {
    actions();
    byName("open").focus();
    await keys("{ArrowDown}");
    await keys("u");
    const label = byName("urls").closest("label")!;
    await settled(label);
    expect(style(label, "outline-style")).toBe("solid");
    expect(Number.parseFloat(style(label, "outline-width"))).toBeGreaterThan(0);
    expect(Number.parseFloat(style(byName("urls"), "outline-width"))).toBe(0);
  });

  it("inside another popover, closing gives focus back to its button", async () => {
    const root = mount(
      `<div popover="auto" id="outer"><ui-menu data-menu-pattern="actions"><button type="button" name="open" popovertarget="m">Open</button><div id="m" data-menu-slot="popover" popover="auto"><menu><li><button type="button" name="one">One</button></li></menu></div></ui-menu></div>`,
    );
    root.showPopover();
    byName("open").focus();
    await keys("{ArrowDown}");
    expect(focused()).toBe("one");
    await keys("{Escape}");
    expect([isOpen(), isOpen("outer"), focused()]).toEqual([false, true, "open"]);
  });
});
