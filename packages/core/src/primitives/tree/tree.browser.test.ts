"use strict";

/**
 * @fileoverview The tree: the actions and the row stay put while a branch opens and closes, labels
 * stop before the actions and line up across every kind of row, one row lights up at a time, the
 * keys follow the ARIA tree view, and the commands and the current page open and close branches.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser/context";
import {
  frame,
  lengthPx,
  mount,
  parkPointer,
  settled,
  style,
  tabTo,
  throughTransitions,
  useCss,
  useKit,
} from "../../../test/browser.ts";
import { swapBody } from "../../base/navigation.ts";
import { refreshAll } from "../../base/zazz-element.ts";
import "../menu/menu.ts";
import { collapseTree, expandTree, revealTreeItem } from "./tree.ts";

const held = commands as unknown as { emulateTouch(enabled: boolean): Promise<void> };

const LONG = "a-name-much-too-long-for-the-row-it-is-in.browser.test.ts";
const MARKER = `<svg data-tree-slot="marker" viewBox="0 0 256 256"></svg>`;
const ICON = `<svg data-icon viewBox="0 0 256 256"></svg>`;
const label = (text: string) => `<span data-tree-slot="label">${text}</span>`;
const actions = (id: string) =>
  `<div data-tree-slot="actions">` +
  [1, 2]
    .map(
      (n) =>
        `<button data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button" id="${id}-action-${n}" aria-label="Action ${n} for ${id}"></button>`,
    )
    .join("") +
  `</div>`;
const item = (id: string, content: string, after = "") =>
  `<li data-tree-slot="item" id="${id}">${content}${after}</li>`;
const branch = (id: string, children: string, { open = false, text = id, more = "" } = {}) =>
  item(
    id,
    `<details${open ? " open" : ""}><summary>${MARKER}${ICON}${label(text)}</summary><ul role="list">${children}</ul></details>`,
    more,
  );
const leaf = (id: string, { text = id, attrs = "", more = "" } = {}) =>
  item(id, `<a href="#${id}" ${attrs}>${ICON}${label(text)}</a>`, more);
const split = (id: string, children: string, open = false) =>
  item(
    id,
    `<a href="#${id}">${ICON}${label(id)}</a><details${open ? " open" : ""}><summary aria-label="${id} pages">${MARKER}</summary><ul role="list">${children}</ul></details>`,
  );
const tree = (items: string, attrs = "") =>
  `<div style="inline-size: 320px"><ul data-ui="tree" role="list" id="tree" ${attrs}>${items}</ul></div>`;
const BADGE = `<span data-ui="badge">3</span>`;
/** A selectable row: a label around an input, before the branch it can open. */
const pick = (
  id: string,
  { type = "radio", children = "", open = false, attrs = "", more = "" } = {},
) =>
  item(
    id,
    `<label><input type="${type}" name="pick" value="${id}" ${attrs} />${label(id)}</label>` +
      (children &&
        `<details${open ? " open" : ""}><summary aria-label="${id} contents">${MARKER}</summary><ul role="list">${children}</ul></details>`),
    more,
  );
const selectable = (items: string) => tree(items, 'data-tree-variant="selectable"');

/** Three levels, actions at each, long names, and a split row. */
const DEEP = tree(
  branch(
    "one",
    branch(
      "two",
      branch(
        "three",
        leaf("deep", { text: LONG, more: actions("deep") }) +
          leaf("current", { attrs: 'aria-current="page"' }),
        { open: true, text: LONG, more: actions("three") },
      ),
      { open: true, more: actions("two") },
    ) + leaf("sibling"),
    { open: true, more: actions("one") },
  ) +
    split("guides", leaf("install"), true) +
    leaf("last", { text: LONG, more: actions("last") }),
);

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`no ${selector}`);
  return el;
};
const row = (id: string) =>
  $(`#${id} > :is(a, button, label, span), #${id}:not(:has(> a)) > details > summary`);
const details = (id: string) => $<HTMLDetailsElement>(`#${id} > details`);
const summary = (id: string) => $(`#${id} > details > summary`);
const slot = (id: string) => $(`#${id} > [data-tree-slot="actions"]`);
const box = (el: Element) => el.getBoundingClientRect();
const highlight = (id: string) => style($(`#${id}`), "background-color", "::before");
const CLEAR = "rgba(0, 0, 0, 0)";

afterEach(async () => {
  await parkPointer();
});

describe("tree motion", () => {
  useKit();

  const measure = () => ({
    height: box($("#one")).height,
    drift: Math.abs(box(slot("one")).top - box(summary("one")).top),
    rows: ["one", "two", "three"].map((id) => box(summary(id)).height),
    highlight: Number.parseFloat(style($("#one"), "block-size", "::before")),
  });

  const ALL = ["one", "two", "three"];
  const set = (ids: string[], open: boolean) => () => {
    for (const id of ids) details(id).open = open;
  };

  it("the actions stay on the summary's row, and no row changes height, at every step", async () => {
    mount(DEEP);
    await frame();
    const at = box(summary("one")).height;
    for (const ids of [["one"], ALL]) {
      for (const open of [false, true]) {
        for (const now of await throughTransitions(set(ids, !open), set(ids, open), measure)) {
          expect(now.drift).toBeLessThan(0.5);
          expect(now.highlight).toBeCloseTo(at, 0);
          // a row inside closed content measures 0
          for (const height of now.rows) if (height > 0) expect(height).toBeCloseTo(at, 0);
        }
      }
    }
  });

  it("opens through the heights in between, one branch or three at once", async () => {
    mount(DEEP);
    await frame();
    const full = box($("#one")).height;
    const closed = box(summary("one")).height;

    for (const ids of [["one"], ALL]) {
      const heights = async (open: boolean) =>
        (await throughTransitions(set(ids, !open), set(ids, open), measure)).map((m) => m.height);
      const opening = await heights(true);
      expect(opening.at(-1)).toBeCloseTo(full, 0);
      // Firefox opens in one step: it has no interpolate-size, and no transition on display for the fallback
      if (server.browser === "firefox") continue;
      expect(opening[0]).toBeGreaterThan(closed + 1);
      for (const [n, height] of opening.slice(1).entries()) {
        expect(height, `step ${n + 1}`).toBeGreaterThan(opening[n]!);
      }

      const closing = await heights(false);
      expect(closing.at(-1)).toBeCloseTo(closed, 0);
      // WebKit hides closed content at once, so there is nothing to animate
      if (server.browser === "chromium") {
        expect(closing[0]).toBeLessThan(full - 1);
        for (const [n, height] of closing.slice(1).entries()) {
          expect(height, `step ${n + 1}`).toBeLessThan(closing[n]!);
        }
      }
    }
  });

  it("asks for no layer per branch", () => {
    mount(DEEP);
    expect(getComputedStyle(details("one"), "::details-content").willChange).toBe("auto");
  });
});

describe("tree", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);
  afterEach(() => document.documentElement.removeAttribute("style"));

  it.each(["ltr", "rtl"])("a long label ends before the actions, at every depth (%s)", (dir) => {
    mount(DEEP).dir = dir;
    for (const id of ["three", "deep", "last"]) {
      const text = $(`#${id} [data-tree-slot="label"]`);
      expect(text.scrollWidth, id).toBeGreaterThan(text.clientWidth);
      const [end, start] = [box(text), box(slot(id))];
      if (dir === "ltr") expect(end.right, id).toBeLessThanOrEqual(start.left);
      else expect(end.left, id).toBeGreaterThanOrEqual(start.right);
      // and nothing sticks out of the tree
      expect(box(slot(id)).right, id).toBeLessThanOrEqual(box($("#tree")).right + 0.5);
      expect(box(slot(id)).left, id).toBeGreaterThanOrEqual(box($("#tree")).left - 0.5);
    }
  });

  it.each([0, 44])(
    "icons line up in branches, leaves, and split rows (touch floor %ipx)",
    (floor) => {
      if (floor) document.documentElement.style.setProperty("--_touch-min", `${floor}px`);
      mount(
        tree(
          branch("branch", leaf("child")) +
            leaf("leaf") +
            split("split", leaf("page")) +
            item("button", `<button type="button">${ICON}${label("button")}</button>`) +
            item("text", `<span>${ICON}${label("text")}</span>`),
        ),
      );
      const start = (id: string) => box($(`#${id} [data-icon]`)).left;
      for (const id of ["leaf", "split", "button", "text"]) {
        expect(start(id), id).toBeCloseTo(start("branch"), 0);
      }
      for (const id of ["branch", "leaf", "split", "button", "text"]) {
        expect(box(row(id)).height, id).toBeGreaterThanOrEqual(floor);
      }
      expect(box(summary("split")).width).toBeGreaterThanOrEqual(floor);
      // every row reaches the tree's end, a <button> included
      for (const id of ["leaf", "button", "branch"]) {
        expect(box(row(id)).right, id).toBeCloseTo(box($("#tree")).right, 0);
      }
    },
  );

  it("--ui-tree-leaf-pl moves leaves alone, and utilities on a row win over the hooks", () => {
    mount(
      tree(
        leaf("flat") +
          leaf("roomy", { attrs: `style="--min-h: 12; --px: 1; --text: rgb(1, 2, 3)"` }),
        `style="--ui-tree-leaf-pl: 3px"`,
      ),
    );
    expect(style(row("flat"), "padding-inline-start")).toBe("3px");
    expect(box(row("roomy")).height).toBeCloseTo(lengthPx("calc(var(--spacing) * 12)"), 0);
    expect(style(row("roomy"), "color")).toBe("rgb(1, 2, 3)");
    expect(Number.parseFloat(style(row("roomy"), "padding-inline-end"))).toBeCloseTo(
      lengthPx("var(--spacing)"),
      1,
    );
  });

  it("lights up the hovered row, actions included, and no row above it", async () => {
    mount(DEEP);
    await userEvent.hover(row("deep"));
    expect(highlight("deep")).not.toBe(CLEAR);
    for (const id of ["one", "two", "three", "last"]) expect(highlight(id), id).toBe(CLEAR);
    await userEvent.hover($("#two-action-1"));
    expect(highlight("two")).not.toBe(CLEAR);
    for (const id of ["one", "three", "deep"]) expect(highlight(id), id).toBe(CLEAR);
    // under the row and the actions, end to end
    const width = Number.parseFloat(style($("#two"), "inline-size", "::before"));
    expect(width).toBeCloseTo(box(slot("two")).right - box(summary("two")).left, 0);
  });

  it("marks the current page and a checked leaf, and never a disabled one", async () => {
    mount(
      tree(
        leaf("here", { attrs: 'aria-current="page"' }) +
          leaf("not", { attrs: 'aria-current="false"' }) +
          item("on", `<label><input type="checkbox" name="s" checked />${label("on")}</label>`) +
          item("off", `<label><input type="checkbox" name="s" />${label("off")}</label>`) +
          item("no", `<button type="button" disabled>${label("no")}</button>`) +
          item("nor", `<label><input type="checkbox" name="s" disabled />${label("nor")}</label>`),
        `style="--ui-tree-row-bg--current: rgb(1, 1, 1); --ui-tree-row-bg--checked: rgb(2, 2, 2); --ui-tree-row-text--current: rgb(3, 3, 3)"`,
      ),
    );
    expect(highlight("here")).toBe("rgb(1, 1, 1)");
    expect(style(row("here"), "color")).toBe("rgb(3, 3, 3)");
    expect(highlight("on")).toBe("rgb(2, 2, 2)");
    for (const id of ["not", "off", "no"]) expect(highlight(id), id).toBe(CLEAR);
    for (const id of ["no", "nor"]) {
      await userEvent.hover(row(id), { force: true });
      expect(highlight(id), id).toBe(CLEAR);
      expect(style(row(id), "opacity"), id).toBe("0.5");
    }
  });

  it("shows the actions for the row in use, and keeps them reachable while they are hidden", async () => {
    const root = mount(DEEP);
    const shown = (id: string) => style(slot(id), "opacity");
    expect(shown("one")).toBe("0");
    await userEvent.hover(summary("two"));
    expect(shown("two")).toBe("1");
    expect(shown("one")).toBe("0");
    await parkPointer();

    await tabTo(summary("one"));
    expect(shown("one")).toBe("1");
    expect(shown("two")).toBe("0");
    expect($("#one-action-1").tabIndex).toBe(0);
    $("#two-action-2").focus();
    expect(shown("two")).toBe("1");
    expect(shown("one")).toBe("0");

    root.style.setProperty("--ui-tree-actions-opacity", "1");
    expect(shown("three")).toBe("1");
  });

  it("keeps the actions while a menu in them is open, and leaves the menu its arrows", async () => {
    mount(
      tree(
        leaf("first") +
          leaf("menu", {
            more: `<div data-tree-slot="actions"><ui-menu><button id="trigger" type="button" popovertarget="panel">More</button><div id="panel" data-menu-slot="popover" popover="auto"><menu><li><button type="button" id="rename">Rename</button></li><li><button type="button" id="copy">Copy</button></li></menu></div></ui-menu></div>`,
          }) +
          leaf("after"),
      ),
    );
    $("#trigger").focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe($("#rename"));
    expect(style(slot("menu"), "opacity")).toBe("1");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe($("#copy"));
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement, "the tree ignores keys from inside a popover").toBe($("#copy"));
    // the pointer opens it, with focus nowhere in the row
    (document.activeElement as HTMLElement).blur();
    if (!$("#panel").matches(":popover-open")) $("#panel").showPopover();
    expect(style(slot("menu"), "opacity")).toBe("1");
    $("#panel").hidePopover();
  });

  it("works in a popover: the arrows reach the actions, and their corners stay the row's", async () => {
    const list = tree(leaf("in", { more: actions("in") }) + leaf("next"));
    mount(list);
    const radius = style($("#in-action-1"), "border-top-left-radius");
    const popover = mount(`<div popover="auto">${list}</div>`);
    popover.showPopover();
    expect(style($("#in-action-1"), "border-top-left-radius")).toBe(radius);
    $("#in > a").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe($("#in-action-1"));
    await userEvent.keyboard("{ArrowRight}{ArrowLeft}{ArrowLeft}");
    expect(document.activeElement).toBe($("#in > a"));
    // an action that doesn't show is passed over
    slot("in").style.setProperty("display", "none");
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe($("#in > a"));
    popover.hidePopover();
  });

  // Touch emulation is a CDP session: Chromium only.
  it.skipIf(server.browser !== "chromium")("always shows the actions on touch", async () => {
    await held.emulateTouch(true);
    try {
      mount(DEEP);
      for (const id of ["one", "deep"]) expect(style(slot(id), "opacity")).toBe("1");
      expect(box(summary("guides")).width).toBeGreaterThanOrEqual(44);
      expect(box(summary("guides")).height).toBeGreaterThanOrEqual(44);
      expect(box(row("deep")).height).toBeGreaterThanOrEqual(44);
      expect(box($("#one-action-1")).height).toBeGreaterThanOrEqual(44);
    } finally {
      await held.emulateTouch(false);
    }
  });

  it("the marker turns a quarter to point down, from the reading direction", () => {
    const root = mount(DEEP);
    const marker = summary("one").querySelector("svg")!;
    expect(style(marker, "rotate")).toBe("90deg");
    details("one").open = false;
    expect(style(marker, "rotate")).toBe("none");
    expect(style(marker, "scale")).toBe("none");
    root.dir = "rtl";
    expect(style(marker, "scale")).toBe("-1 1");
    details("one").open = true;
    expect(style(marker, "rotate")).toBe("-90deg");
  });

  it("draws the focus ring inside the row, in the tree's own --color-ring", async () => {
    mount(DEEP);
    await tabTo(summary("one"));
    const kit = style(summary("one"), "box-shadow");
    const rings = (shadow: string) =>
      [...shadow.matchAll(/0px 0px 0px (\d+(?:\.\d+)?)px( inset)?/g)].filter((m) => m[1] !== "0");
    expect(rings(kit).length).toBeGreaterThan(0);
    for (const [, , inset] of rings(kit)) expect(inset).toBe(" inset");
    $("#tree").style.setProperty("--color-ring", "rgb(255, 0, 0)");
    expect(style(summary("one"), "box-shadow")).not.toBe(kit);
  });

  it("a tree in an accordion and an accordion in a tree each keep their own styles", () => {
    mount(`<ui-accordion><details open id="outer"><summary id="outer-summary">Files</summary>
      <div><ul data-ui="tree" role="list" id="tree">${branch("inside", leaf("a"), { open: true })}
        <li data-tree-slot="item"><details open id="host"><summary>${MARKER}${label("host")}</summary>
          <ul role="list"><li data-tree-slot="item"><span><ui-accordion id="inner"><details id="inner-item"><summary id="inner-summary">Q</summary><div>A</div></details></ui-accordion></span></li></ul>
        </details></li></ul></div></details></ui-accordion>`);
    for (const id of ["#outer-summary", "#inner-summary"]) {
      expect(style($(id), "justify-content"), id).toBe("space-between");
      expect(style($(id), "padding-inline-start"), id).toBe("0px");
    }
    expect(style($("#inner-item"), "display")).toBe("flex");
    expect(style(details("inside"), "display")).toBe("grid");
    expect(style(summary("inside"), "justify-content")).toBe("normal");
    expect(Number.parseFloat(style(summary("inside"), "padding-inline-start"))).toBeGreaterThan(0);
  });
});

describe("tree keys", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);

  /** Presses each key in turn, checking where focus lands. */
  async function walk(steps: [key: string, id: string][]): Promise<void> {
    for (const [index, [key, to]] of steps.entries()) {
      await userEvent.keyboard(`{${key}}`);
      expect(document.activeElement, `${index + 1}. ${key}`).toBe($(to));
    }
  }

  const FILES = tree(
    branch(
      "src",
      branch("lib", leaf("util"), { more: actions("lib") }) +
        item("off", `<button type="button" disabled>${label("off")}</button>`) +
        leaf("index", { more: actions("index") }),
      { open: true, more: actions("src") },
    ) +
      split("guides", leaf("install")) +
      item("scope", `<label><input type="checkbox" name="s" id="box" />${label("scope")}</label>`),
  );
  const SRC = "#src > details > summary";
  const LIB = "#lib > details > summary";

  it("Down, Up, Home, and End move between visible rows, skip a disabled one, and stop at the ends", async () => {
    mount(FILES);
    summary("src").focus();
    await walk([
      ["ArrowUp", SRC],
      ["ArrowDown", LIB],
      // util is in a closed branch, and off is disabled
      ["ArrowDown", "#index > a"],
      ["ArrowDown", "#guides > a"],
      ["ArrowDown", "#box"],
      ["ArrowDown", "#box"],
      ["Home", SRC],
      ["End", "#box"],
      ["ArrowUp", "#guides > a"],
      ["ArrowUp", "#index > a"],
      ["ArrowUp", LIB],
    ]);
  });

  it.each([
    ["ltr", "ArrowRight", "ArrowLeft"],
    ["rtl", "ArrowLeft", "ArrowRight"],
  ])("the side arrows open, close, and reach the actions (%s)", async (dir, forward, back) => {
    mount(FILES).dir = dir;
    summary("lib").focus();
    // a closed branch opens, and focus stays, even where there are actions
    await walk([[forward, LIB]]);
    expect(details("lib").open).toBe(true);
    await walk([
      [forward, "#lib-action-1"],
      [forward, "#lib-action-2"],
      [forward, "#lib-action-2"],
      ["ArrowDown", "#util > a"],
      [forward, "#util > a"],
      [back, LIB],
      [forward, "#lib-action-1"],
      [forward, "#lib-action-2"],
      [back, "#lib-action-1"],
      [back, LIB],
      [back, LIB],
    ]);
    expect(details("lib").open).toBe(false);
    await walk([
      [back, SRC],
      [back, SRC],
    ]);
    expect(details("src").open).toBe(false);
  });

  it("a split row is its link, and the side arrows work its branch", async () => {
    mount(FILES);
    row("guides").focus();
    await walk([["ArrowRight", "#guides > a"]]);
    expect(details("guides").open).toBe(true);
    await walk([
      // open, and with no actions: the first child
      ["ArrowRight", "#install > a"],
      ["ArrowRight", "#install > a"],
      ["ArrowLeft", "#guides > a"],
      ["ArrowLeft", "#guides > a"],
    ]);
    expect(details("guides").open).toBe(false);
    // from the toggle, Down is the next row
    summary("guides").focus();
    await walk([["ArrowDown", "#box"]]);
  });

  const prevented = (target: Element, key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("leaves text fields, selects, radios in the actions, modified keys, and prevented keys alone", async () => {
    mount(
      tree(
        leaf("rename", {
          more: `<div data-tree-slot="actions"><input id="field" name="field" value="name" /><select id="select" name="select"><option>a</option></select><input type="radio" name="r" id="radio" aria-label="r" /></div>`,
        }) + leaf("end"),
      ),
    );
    for (const id of ["#field", "#select", "#radio"]) {
      $(id).focus();
      for (const key of ["ArrowDown", "ArrowLeft", "Home", " ", "Enter"]) {
        expect(prevented($(id), key), `${id} ${key}`).toBe(false);
        expect(document.activeElement).toBe($(id));
      }
    }

    row("rename").focus();
    expect(prevented(row("rename"), "ArrowDown", { metaKey: true })).toBe(false);
    expect(document.activeElement).toBe(row("rename"));
    row("rename").addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    prevented(row("rename"), "ArrowDown");
    expect(document.activeElement).toBe(row("rename"));
    // a key with nowhere to go scrolls the page as usual
    row("end").focus();
    expect(prevented(row("end"), "ArrowDown")).toBe(false);
  });

  it("Right on an open branch skips a disabled first child, and stays where there is none", async () => {
    mount(
      tree(
        branch(
          "a",
          item("no", `<button type="button" disabled>${label("no")}</button>`) + leaf("yes"),
          { open: true },
        ) + branch("b", item("text", `<span>${label("text")}</span>`), { open: true }),
      ),
    );
    summary("a").focus();
    await walk([["ArrowRight", "#yes > a"]]);
    summary("b").focus();
    await walk([["ArrowRight", "#b > details > summary"]]);
  });

  it("Space and Enter are the browser's on a link, a summary, a button, and an action", async () => {
    mount(FILES);
    let clicks = 0;
    for (const id of ["guides > a", "lib-action-1"]) {
      $(`#${id}`).addEventListener("click", (event) => {
        event.preventDefault();
        clicks += 1;
      });
    }
    // a link: Space scrolls the page, and Enter follows it
    row("guides").focus();
    expect(prevented(row("guides"), " ")).toBe(false);
    await userEvent.keyboard(" ");
    expect(clicks).toBe(0);
    await userEvent.keyboard("{Enter}");
    expect(clicks).toBe(1);
    expect(details("guides").open).toBe(false);

    summary("guides").focus();
    await userEvent.keyboard(" ");
    expect(details("guides").open).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(details("guides").open).toBe(false);

    $("#lib-action-1").focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{Enter}");
    expect(clicks).toBe(3);
    expect(details("lib").open).toBe(false);

    // a visible checkbox: Space checks it, and so does Enter
    const checkbox = $<HTMLInputElement>("#box");
    checkbox.focus();
    await userEvent.keyboard(" ");
    expect(checkbox.checked).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(checkbox.checked).toBe(false);
  });

  const NAMES = tree(
    branch("src", branch("sass", leaf("sap")) + leaf("Émile") + leaf("read", { text: "read me" }), {
      open: true,
      more: actions("src"),
    }) +
      item("sink", `<button type="button" disabled>${label("sink")}</button>`) +
      split("guides", leaf("sub")) +
      item("scope", `<label><input type="checkbox" name="s" id="box" />${label("scope")}</label>`) +
      leaf("sg", { text: "sgraffito" }) +
      item("gone", `<a href="#gone">${label("sable")}</a>`).replace(
        "<li",
        '<li style="display: none"',
      ),
  );

  it("typing goes to the next visible, enabled row that starts with it, and round to the start", async () => {
    mount(NAMES);
    summary("src").focus();
    // sap is in a closed branch, sink is disabled, and sable is hidden
    await walk([
      ["s", "#sass > details > summary"],
      ["s", "#box"],
      ["S", "#sg > a"],
      ["s", SRC],
    ]);
    row("guides").focus();
    await walk([
      ["e", "#Émile > a"],
      // "ex" is nothing, so it stays
      ["x", "#Émile > a"],
    ]);
    // the badge and the actions are not part of the name
    row("guides").focus();
    await userEvent.keyboard("sg");
    expect(document.activeElement).toBe(row("sg"));
    row("guides").focus();
    await userEvent.keyboard("re");
    expect(document.activeElement).toBe(row("read"));
  });

  it("a pause, a move, or Space starts the typing again, and Space is never typed", async () => {
    mount(NAMES);
    summary("src").focus();
    await userEvent.keyboard("s");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row("Émile"));
    await userEvent.keyboard("r");
    expect(document.activeElement).toBe(row("read"));

    summary("src").focus();
    await userEvent.keyboard("s");
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await userEvent.keyboard("g");
    expect(document.activeElement).toBe(row("guides"));

    const checkbox = $<HTMLInputElement>("#box");
    checkbox.focus();
    await userEvent.keyboard("s c");
    // s went to sgraffito, where Space does nothing, and c matches nothing
    expect(document.activeElement).toBe(row("sg"));
    await userEvent.keyboard("g");
    expect(document.activeElement).toBe(row("sg"));
    checkbox.focus();
    await userEvent.keyboard("{ArrowUp}");
    await userEvent.keyboard("sc");
    await userEvent.keyboard(" ");
    expect(checkbox.checked).toBe(true);
    await userEvent.keyboard("g");
    expect(document.activeElement).toBe(row("guides"));
  });

  it("typing leaves actions, fields, composition, shortcuts, a held key, and no match alone", () => {
    mount(NAMES);
    summary("src").focus();
    const from = document.activeElement;
    for (const init of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { isComposing: true },
      { repeat: true },
    ]) {
      expect(prevented(summary("src"), "g", init), JSON.stringify(init)).toBe(false);
    }
    expect(prevented(summary("src"), "x")).toBe(false);
    expect(document.activeElement).toBe(from);
    $("#src-action-1").focus();
    expect(prevented($("#src-action-1"), "g")).toBe(false);
    expect(prevented($("#src-action-1"), "*")).toBe(false);
    expect(document.activeElement).toBe($("#src-action-1"));
  });

  it("typing reads the page's language, and an unknown one as the browser's", async () => {
    for (const [lang, to] of [
      ["de", "o"],
      ["sv", "start"],
      ["not a language", "o"],
    ] as const) {
      mount(tree(leaf("start", { text: "x" }) + leaf("o", { text: "Ö" }), `lang="${lang}"`));
      row("start").focus();
      await userEvent.keyboard("o");
      expect(document.activeElement, lang).toBe(row(to));
    }
  });

  it("* opens the branches at the row's level, except a named one, and none below", async () => {
    mount(
      tree(
        branch("a", branch("a1", leaf("a2"))) +
          leaf("mid") +
          split("b", leaf("b1")) +
          branch("c", leaf("c1")).replace("<details>", '<details name="one">'),
      ),
    );
    row("mid").focus();
    await userEvent.keyboard("*");
    expect(["a", "a1", "b", "c"].map((id) => details(id).open)).toEqual([true, false, true, false]);
    expect(document.activeElement).toBe(row("mid"));
    summary("a1").focus();
    await userEvent.keyboard("*");
    expect(details("a1").open).toBe(true);
  });

  it("a tree in a tree keeps its own keys", async () => {
    mount(
      tree(
        item(
          "host",
          `<details open><summary>${MARKER}${label("host")}</summary><div><ul data-ui="tree" role="list">${leaf("in-1")}${leaf("in-2")}</ul></div></details>`,
        ) + leaf("out"),
      ),
    );
    row("in-2").focus();
    await walk([
      ["ArrowDown", "#in-2 > a"],
      ["ArrowLeft", "#in-2 > a"],
      ["Home", "#in-1 > a"],
    ]);
    summary("host").focus();
    await walk([
      // its only children are another tree's
      ["ArrowRight", "#host > details > summary"],
      ["i", "#host > details > summary"],
      ["ArrowDown", "#out > a"],
    ]);
  });
});

describe("selectable tree", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);
  afterEach(() => document.documentElement.removeAttribute("style"));

  const input = (id: string) => $<HTMLInputElement>(`#${id} > label > input`);
  const checked = () =>
    [...document.querySelectorAll<HTMLInputElement>("#tree input:checked")].map((el) => el.value);
  const focused = () => (document.activeElement as HTMLInputElement).value;
  const rows = (type: string) =>
    pick("one", {
      type,
      open: true,
      children: pick("two", { type, children: pick("deep", { type }) }) + pick("three", { type }),
      more: actions("one"),
    }) +
    pick("off", { type, attrs: "disabled", children: pick("under", { type }) }) +
    pick("last", { type });

  it.each(["radio", "checkbox"])(
    "a press on the marker opens, and anywhere else selects (%s)",
    async (type) => {
      mount(selectable(rows(type)));
      await userEvent.click(summary("two"));
      expect(details("two").open).toBe(true);
      expect(checked()).toEqual([]);
      const { right, top, height } = box(row("two"));
      const end = document.elementFromPoint(right - 3, top + height / 2);
      expect(end?.closest("label")).toBe(row("two"));
      await userEvent.click(row("two"));
      await userEvent.click(row("last"));
      expect(checked()).toEqual(type === "radio" ? ["last"] : ["two", "last"]);
      expect(details("two").open).toBe(true);
      await userEvent.click(row("off"), { force: true });
      expect(checked()).not.toContain("off");
    },
  );

  it.each(["radio", "checkbox"])(
    "the arrows move focus and never the selection (%s)",
    async (type) => {
      mount(selectable(rows(type)));
      input("one").checked = true;
      input("one").focus();
      for (const [key, value] of [
        ["ArrowDown", "two"],
        ["ArrowDown", "three"],
        ["ArrowRight", "three"],
        ["End", "last"],
        ["ArrowDown", "last"],
        ["Home", "one"],
        ["ArrowUp", "one"],
      ] as const) {
        await userEvent.keyboard(`{${key}}`);
        expect(focused(), key).toBe(value);
        expect(checked(), key).toEqual(["one"]);
      }
      // a disabled row's branch can still open
      input("three").focus();
      await userEvent.keyboard("{ArrowDown}");
      expect(document.activeElement).toBe(summary("off"));
      await userEvent.keyboard("{ArrowRight}");
      expect(details("off").open).toBe(true);
      // open and close from the side arrows, where a row has no actions
      input("two").focus();
      await userEvent.keyboard("{ArrowRight}");
      expect(details("two").open).toBe(true);
      expect(focused()).toBe("two");
      await userEvent.keyboard("{ArrowRight}");
      expect(focused()).toBe("deep");
      await userEvent.keyboard("{ArrowLeft}");
      expect(focused()).toBe("two");
      await userEvent.keyboard("{ArrowLeft}");
      expect(details("two").open).toBe(false);
      await userEvent.keyboard("{ArrowLeft}");
      expect(focused()).toBe("one");
      await userEvent.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe($("#one-action-1"));
      expect(checked()).toEqual(["one"]);
    },
  );

  it.each(["radio", "checkbox"])(
    "Space selects, as the browser does, and Enter selects without submitting (%s)",
    async (type) => {
      const root = mount(
        `<form>${selectable(rows(type))}<button type="submit">Save</button></form>`,
      );
      let submits = 0;
      const changes: string[] = [];
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        submits += 1;
      });
      root.addEventListener("change", (event) =>
        changes.push((event.target as HTMLInputElement).value),
      );
      input("two").focus();
      await userEvent.keyboard(" ");
      expect(checked()).toEqual(["two"]);
      expect(details("two").open).toBe(false);
      input("last").focus();
      await userEvent.keyboard("{Enter}");
      expect(checked()).toEqual(type === "radio" ? ["last"] : ["two", "last"]);
      expect(changes).toEqual(["two", "last"]);
      // held down, Enter selects once
      for (const repeat of [true, true]) {
        const event = new KeyboardEvent("keydown", {
          key: "Enter",
          repeat,
          bubbles: true,
          cancelable: true,
        });
        input("last").dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
      expect(changes).toHaveLength(2);
      // the marker is a button of its own
      summary("two").focus();
      await userEvent.keyboard(" ");
      expect(details("two").open).toBe(true);
      expect(changes).toHaveLength(2);
      expect(submits).toBe(0);
      expect(new FormData(root as HTMLFormElement).getAll("pick")).toEqual(checked());
    },
  );

  // WebKit skips these controls on Tab: the macOS default
  it.skipIf(server.browser === "webkit")(
    "Tab still reaches the tree when the checked radio is in a closed branch",
    async () => {
      mount(selectable(rows("radio")));
      input("deep").checked = true;
      const seen: Element[] = [];
      for (let i = 0; i < 6; i += 1) {
        await userEvent.tab();
        seen.push(document.activeElement!);
      }
      expect(seen).toContain(summary("two"));
      summary("two").focus();
      await userEvent.keyboard("{ArrowDown}");
      expect(focused()).toBe("three");
    },
  );

  it("a checked item lights up its row, and everything under it more faintly, as one shape", () => {
    mount(selectable(rows("checkbox")));
    const group = (id: string) => style($(`#${id}`), "background-color");
    const corner = (id: string, side: "start" | "end") =>
      style($(`#${id}`), `border-${side}-start-radius`, "::before");
    expect(group("one")).toBe(CLEAR);
    input("one").checked = true;
    expect(highlight("one")).not.toBe(CLEAR);
    expect(group("one")).not.toBe(CLEAR);
    expect(group("one")).not.toBe(highlight("one"));
    for (const id of ["two", "three", "last"]) expect(group(id), id).toBe(CLEAR);
    // the group's box is the row and its children, and the row is square where they meet
    expect(box($("#one")).bottom).toBeCloseTo(box($("#three")).bottom, 0);
    expect(corner("one", "start")).toBe(style($("#one"), "border-start-start-radius"));
    expect(corner("one", "end")).toBe("0px");
    details("one").open = false;
    expect(corner("one", "end")).toBe(corner("one", "start"));
    // one inside another adds to it
    details("one").open = true;
    input("two").checked = true;
    expect(group("two")).toBe(group("one"));
    expect(group("two")).toMatch(/\/ 0?\.\d+\)$/);
  });

  it("the row draws the hidden input's focus ring, and a hovered marker doesn't light the row", async () => {
    mount(selectable(rows("radio")));
    expect(style(input("one"), "opacity")).toBe("0");
    const rest = style(row("one"), "box-shadow");
    await userEvent.tab();
    input("one").focus();
    await settled(row("one"));
    expect(style(row("one"), "box-shadow")).not.toBe(rest);
    expect(style(slot("one"), "opacity")).toBe("1");
    await userEvent.hover(summary("two"));
    expect(highlight("two")).toBe(CLEAR);
    await userEvent.hover(row("two"));
    expect(highlight("two")).not.toBe(CLEAR);
  });

  it("on touch, only a tree with split rows sets its labels past a touch-sized marker", () => {
    const leaf = `<li data-tree-slot="item"><a href="#"><span data-tree-slot="label">Leaf</span></a></li>`;
    const marker = `<svg data-tree-slot="marker"></svg>`;
    const start = (branch: string) => {
      const root = mount(`<ul data-ui="tree" role="list">${branch}${leaf}</ul>`);
      const label = [...root.querySelectorAll('[data-tree-slot="label"]')].at(-1)!;
      return label.getBoundingClientRect().left - root.getBoundingClientRect().left;
    };
    const whole = `<li data-tree-slot="item"><details><summary>${marker}<span data-tree-slot="label">Branch</span></summary><ul role="list"></ul></details></li>`;
    const split = `<li data-tree-slot="item"><a href="#"><span data-tree-slot="label">Branch</span></a><details><summary aria-label="Branch pages">${marker}</summary><ul role="list"></ul></details></li>`;
    const resting = start(whole);
    document.documentElement.style.setProperty("--_touch-min", "44px");
    try {
      expect(start(whole)).toBeCloseTo(resting, 1);
      expect(start(split)).toBeGreaterThan(44);
    } finally {
      document.documentElement.style.removeProperty("--_touch-min");
    }
  });

  it("the marker and the row each reach the touch floor, in both directions", () => {
    document.documentElement.style.setProperty("--_touch-min", "44px");
    const root = mount(selectable(rows("radio")));
    for (const dir of ["ltr", "rtl"]) {
      root.dir = dir;
      const [toggle, label] = [box(summary("two")), box(row("two"))];
      for (const target of [toggle, label]) {
        expect(target.height).toBeGreaterThanOrEqual(44);
        expect(target.width).toBeGreaterThanOrEqual(44);
      }
      if (dir === "ltr") expect(toggle.right).toBeLessThanOrEqual(label.left + 0.5);
      else expect(toggle.left).toBeGreaterThanOrEqual(label.right - 0.5);
    }
  });

  it("prints the backgrounds that mark a selection", () => {
    mount(selectable(rows("radio")));
    input("one").checked = true;
    const adjust = (pseudo?: "::before") =>
      style($("#one"), "print-color-adjust", pseudo) ||
      style($("#one"), "-webkit-print-color-adjust", pseudo);
    expect(adjust()).toBe("exact");
    expect(adjust("::before")).toBe("exact");
  });
});

describe("selecting several rows", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);

  const APPLE = /mac/i.test(navigator.platform);
  const ALL = APPLE ? "{Meta>}a{/Meta}" : "{Control>}a{/Control}";
  const input = (id: string) => $<HTMLInputElement>(`#${id} > label > input`);
  const checked = () =>
    [...document.querySelectorAll<HTMLInputElement>("#tree input:checked")].map((el) => el.value);
  const box = { type: "checkbox" };
  const ROWS =
    pick("a", { ...box, open: true, children: pick("b", box) + pick("c", box) }) +
    pick("shut", { ...box, children: pick("under", box) }) +
    pick("off", { ...box, attrs: "disabled" }) +
    leaf("link") +
    pick("d", box) +
    pick("e", box);

  /** Mounts the rows in a form, and logs what each checkbox reports. */
  function mounted(html = selectable(ROWS)) {
    const log: string[] = [];
    const root = mount(`<form>${html}<button type="submit">Save</button></form>`);
    for (const type of ["input", "change", "submit"]) {
      root.addEventListener(type, (event) => {
        if (type === "submit") event.preventDefault();
        log.push(`${type} ${(event.target as HTMLInputElement).value ?? ""}`.trim());
      });
    }
    /** What changed since the last call, one `input` and one `change` for each. */
    return (): string[] => {
      const seen = log.splice(0);
      const changed = seen.filter((_, index) => index % 2 === 1).map((entry) => entry.slice(7));
      expect(seen).toEqual(changed.flatMap((value) => [`input ${value}`, `change ${value}`]));
      return changed;
    };
  }

  it("Shift+Down and Shift+Up move and toggle, past rows that can't be selected", async () => {
    const changed = mounted();
    input("c").focus();
    for (const [key, to] of [
      ["ArrowDown", "shut"],
      ["ArrowDown", "d"],
      ["ArrowDown", "e"],
      ["ArrowDown", "e"],
      ["ArrowUp", "d"],
      ["ArrowUp", "shut"],
      ["ArrowUp", "c"],
    ] as const) {
      await userEvent.keyboard(`{Shift>}{${key}}{/Shift}`);
      expect(document.activeElement, `${key} to ${to}`).toBe(input(to));
    }
    expect(changed()).toEqual(["shut", "d", "e", "d", "shut", "c"]);
    expect(checked()).toEqual(["c", "e"]);
    input("a").focus();
    await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");
    expect(changed()).toEqual([]);
  });

  it("Shift+Space selects from the last one selected, in either direction", async () => {
    const changed = mounted();
    await userEvent.click(row("e"));
    input("b").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    // not under, in a closed branch, nor off, and e was already right
    expect(changed()).toEqual(["e", "b", "c", "shut", "d"]);
    expect(checked()).toEqual(["b", "c", "shut", "d", "e"]);
    // again changes nothing: it never clears
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual([]);

    // from the row that ended the last range
    await userEvent.click(row("c"));
    await userEvent.click(row("shut"));
    changed();
    input("a").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["a"]);
    input("c").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["c"]);
    expect(input("shut").checked).toBe(false);
  });

  it("Shift+Space with nothing to start from selects the row alone", async () => {
    const changed = mounted();
    input("d").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["d"]);
    // cleared, then hidden: neither is a place to start
    await userEvent.keyboard(" ");
    input("b").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["d", "b"]);
    details("a").open = false;
    input("e").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["e"]);
  });

  it("Ctrl+Shift+Home and End select to the ends, and focus stays", async () => {
    const changed = mounted();
    input("shut").focus();
    await userEvent.keyboard("{Control>}{Shift>}{Home}{/Shift}{/Control}");
    expect(changed()).toEqual(["a", "b", "c", "shut"]);
    await userEvent.keyboard("{Control>}{Shift>}{End}{/Shift}{/Control}");
    expect(changed()).toEqual(["d", "e"]);
    expect(document.activeElement).toBe(input("shut"));
  });

  it("Ctrl+A selects what is visible and enabled, and clears it when it all is", async () => {
    const changed = mounted();
    input("off").checked = true;
    input("under").checked = true;
    input("c").checked = true;
    input("b").focus();
    await userEvent.keyboard(ALL);
    expect(changed()).toEqual(["a", "b", "shut", "d", "e"]);
    const held = new KeyboardEvent("keydown", {
      key: "a",
      [APPLE ? "metaKey" : "ctrlKey"]: true,
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    input("b").dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    expect(changed()).toEqual([]);
    await userEvent.keyboard(ALL);
    expect(changed()).toEqual(["a", "b", "c", "shut", "d", "e"]);
    expect(checked()).toEqual(["under", "off"]);
    expect(getSelection()?.toString()).toBe("");
  });

  it("works from a branch in a tree of visible checkboxes, where Space with Shift still opens it", async () => {
    const changed = mounted(
      tree(branch("group", pick("x", box) + pick("y", box), { open: true }) + pick("z", box)),
    );
    summary("group").focus();
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(changed()).toEqual(["x"]);
    summary("group").focus();
    await userEvent.keyboard(ALL);
    expect(changed()).toEqual(["y", "z"]);
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(details("group").open).toBe(false);
    expect(changed()).toEqual([]);
  });

  it("a tree in a tree keeps its own selection", async () => {
    const changed = mounted(
      tree(
        pick("x", box) +
          item(
            "host",
            `<details open><summary>${MARKER}${label("host")}</summary><div><ul data-ui="tree" role="list">${pick("y", box)}</ul></div></details>`,
          ) +
          pick("z", box),
      ),
    );
    input("x").focus();
    await userEvent.keyboard(ALL);
    expect(changed()).toEqual(["x", "z"]);
    input("y").focus();
    await userEvent.keyboard("{Shift>} {/Shift}");
    expect(changed()).toEqual(["y"]);
  });

  const SHORTCUTS = [
    { key: "ArrowDown", shiftKey: true },
    { key: "ArrowUp", shiftKey: true },
    { key: " ", shiftKey: true },
    { key: "Home", ctrlKey: true, shiftKey: true },
    { key: "End", ctrlKey: true, shiftKey: true },
    { key: "a", ctrlKey: true },
    { key: "a", metaKey: true },
  ];
  it.each([
    ["links", tree(leaf("p") + leaf("q") + leaf("r"))],
    ["plain branches", tree(branch("p", leaf("in")) + branch("q", leaf("un")) + leaf("r"))],
    ["radios", selectable(pick("p") + pick("q", { attrs: "checked" }) + pick("r"))],
  ])("does nothing in a tree of %s", (kind, html) => {
    const changed = mounted(html);
    const from = kind === "radios" ? input("q") : row("q");
    from.focus();
    for (const init of SHORTCUTS) {
      const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
      from.dispatchEvent(event);
      // on a radio, Shift with an arrow would select another in Chromium
      const stopped = kind === "radios" && init.key.startsWith("Arrow");
      expect(event.defaultPrevented, JSON.stringify(init)).toBe(stopped);
      expect(document.activeElement).toBe(from);
    }
    expect(changed()).toEqual([]);
  });

  it("an arrow with Shift, Alt, Cmd, or Ctrl never changes a radio", async () => {
    const changed = mounted(selectable(pick("p") + pick("q", { attrs: "checked" }) + pick("r")));
    input("q").focus();
    for (const modifier of ["Shift", "Alt", "Meta", "Control"]) {
      for (const key of ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"]) {
        // the browser's Back and Forward
        if (modifier === (APPLE ? "Meta" : "Alt") && /Left|Right/.test(key)) continue;
        await userEvent.keyboard(`{${modifier}>}{${key}}{/${modifier}}`);
        expect(checked(), `${modifier}+${key}`).toEqual(["q"]);
      }
    }
    expect(changed()).toEqual([]);
  });
});

describe("corners and badges", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);
  afterEach(() => document.documentElement.removeAttribute("style"));

  const PAGE = (attrs = "", badge = BADGE) =>
    tree(
      item(
        "row",
        `<details open><summary>${MARKER}${label("src")}${badge}</summary><ul role="list">${leaf("child")}</ul></details>`,
        actions("row"),
      ),
      attrs,
    );
  const radius = (el: Element, pseudo?: "::before") =>
    Number.parseFloat(style(el, "border-start-end-radius", pseudo));

  it.each([
    ["the defaults", "", ""],
    ["a rounder row", "--ui-tree-row-radius: 14px", ""],
    ["a taller row", "--ui-tree-row-min-h: calc(var(--spacing) * 9)", ""],
    ["smaller buttons", "--ui-tree-actions-min-h: calc(var(--spacing) * 5)", ""],
    ["a denser page", "", "--spacing: 3px"],
    ["a touch screen", "", "--_touch-min: 44px"],
  ])("buttons and badges are concentric with the row: %s", (_, hooks, root) => {
    if (root) {
      const [name, value] = root.split(": ");
      document.documentElement.style.setProperty(name!, value!);
    }
    mount(PAGE(`style="${hooks}"`));
    const outer = radius($("#row"), "::before");
    const least = Math.min(outer, lengthPx("var(--radius-sm)") / 2);
    const around = box(summary("row"));
    const button = $("#row-action-2");
    const badge = $("#row [data-ui~=badge]");
    for (const el of [button, badge]) {
      const inset = box(el).top - around.top;
      expect(inset).toBeGreaterThanOrEqual(-0.1);
      // on a dense page the badge's text makes it a little taller than its hook
      const off = Math.abs(radius(el) - Math.max(least, outer - inset));
      expect(off).toBeLessThan(el === badge && root.startsWith("--spacing") ? 1 : 0.1);
      expect(style(el, "corner-shape")).toBe(style($("#row"), "corner-shape", "::before"));
    }
    // the button sits as far from the end as from the top
    expect(box($("#tree")).right - box(button).right).toBeCloseTo(box(button).top - around.top, 1);
  });

  it("a badge follows the label, goes to the end with --ml: auto, and has the row's cursor", async () => {
    mount(PAGE());
    const badge = () => $("#row [data-ui~=badge]");
    const text = () => $("#row [data-tree-slot=label]");
    const gap = Number.parseFloat(style(summary("row"), "column-gap"));
    expect(box(badge()).left - box(text()).right).toBeCloseTo(gap, 0);
    expect(style(badge(), "cursor")).toBe("pointer");
    await userEvent.click(badge());
    expect(details("row").open).toBe(false);

    mount(PAGE("", `<span data-ui="badge" style="--ml: auto">24</span>`));
    const pad = Number.parseFloat(style(summary("row"), "padding-inline-end"));
    expect(box(summary("row")).right - box(badge()).right).toBeCloseTo(pad, 0);
    // the label gives way, not the badge
    const width = box(badge()).width;
    text().textContent = LONG;
    expect(text().scrollWidth).toBeGreaterThan(text().clientWidth);
    expect(box(badge()).width).toBeCloseTo(width, 0);
  });

  it("a menu that opens from the actions keeps its own button sizes", () => {
    const menu = `<div data-tree-slot="actions"><ui-menu><button data-ui="button" type="button" popovertarget="panel">More</button><div id="panel" data-menu-slot="popover" popover="auto"><menu><li><button data-ui="button" type="button" id="rename">Rename</button></li></menu></div></ui-menu></div>`;
    const root = mount(`<div>${tree(leaf("a", { more: menu }))}</div>`);
    $("#panel").showPopover();
    const inside = style($("#rename"), "min-block-size");
    root.append($("#a ui-menu"));
    $("#panel").showPopover();
    expect(inside).toBe(style($("#rename"), "min-block-size"));
    $("#panel").hidePopover();
  });
});

describe("tree branches", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);

  const NESTED =
    branch("a", branch("b", leaf("c"))) +
    `<li data-tree-slot="item" id="n"><details name="one"><summary>${label("n")}</summary><ul role="list">${leaf("m")}</ul></details></li>`;

  it("the commands open and close every branch, except that a named one is not opened", async () => {
    mount(
      `<div>${tree(NESTED)}<button id="open" type="button" commandfor="tree" command="--tree-expand-all">+</button><button id="close" type="button" commandfor="tree" command="--tree-collapse-all">-</button></div>`,
    );
    const open = () => ["a", "b", "n"].filter((id) => details(id).open);
    await userEvent.click($("#open"));
    expect(open()).toEqual(["a", "b"]);
    details("n").open = true;
    await userEvent.click($("#close"));
    expect(open()).toEqual([]);
    expandTree($("#tree"));
    expect(open()).toEqual(["a", "b"]);
  });

  it("collapsing moves focus from a closed branch to its top-level row", () => {
    mount(tree(NESTED));
    expandTree($("#tree"));
    row("c").focus();
    collapseTree($("#tree"));
    expect(document.activeElement).toBe(summary("a"));
  });

  it("opens the branches around a new current page, once, and not on first sight", () => {
    mount(tree(NESTED));
    const link = () => row("c");
    link().setAttribute("aria-current", "page");
    refreshAll(document.body);
    expect(details("a").open, "first sight: the markup decides").toBe(false);
    refreshAll(document.body);
    expect(details("a").open, "same page").toBe(false);

    link().removeAttribute("aria-current");
    row("m").setAttribute("aria-current", "page");
    refreshAll(document.body);
    expect(details("n").open, "a new page").toBe(true);
    details("n").open = false;
    refreshAll(document.body);
    expect(details("n").open, "closed by the user").toBe(false);

    row("m").removeAttribute("aria-current");
    link().setAttribute("aria-current", "page");
    refreshAll(document.body);
    expect([details("a").open, details("b").open]).toEqual([true, true]);
  });
});

describe("a tree kept across a page swap", () => {
  useKit();
  useCss(`*, *::before, *::after, ::details-content { transition: none !important; }`);

  it("opens the branches around the next page, and leaves the others as they were", () => {
    const nav = (current: string) => {
      const link = (id: string) => leaf(id, { attrs: id === current ? 'aria-current="page"' : "" });
      return `<nav data-navigation-persist="side">${tree(branch("a", link("here")) + branch("b", branch("c", link("there"))))}</nav>`;
    };
    mount(nav("here"));
    refreshAll(document.body);
    const kept = $("#tree");
    const next = new DOMParser().parseFromString(`<body>${nav("there")}</body>`, "text/html");
    refreshAll(swapBody(next.body));
    expect($("#tree")).toBe(kept);
    expect(["a", "b", "c"].map((id) => details(id).open)).toEqual([false, true, true]);
  });
});

describe("revealTreeItem", () => {
  useKit();

  it("opens the branches around an item, focuses its row, and scrolls to it once they are open", async () => {
    await page.viewport(400, 400);
    const many = Array.from({ length: 30 }, (_, i) => leaf(`n${i}`)).join("");
    mount(
      `<div id="scroller" style="block-size: 200px; overflow: auto">${tree(branch("top", many + branch("mid", leaf("target"))))}</div>`,
    );
    await frame();
    revealTreeItem($("#target"));
    await expect.poll(() => document.activeElement === row("target")).toBe(true);
    expect([details("top").open, details("mid").open]).toEqual([true, true]);
    // it starts far below the scroller, and lands at its edge
    await expect
      .poll(() => box(row("target")).bottom - box($("#scroller")).bottom, { timeout: 3000 })
      .toBeLessThanOrEqual(1);
    await settled($("#tree"));
    expect(box(row("target")).top).toBeGreaterThanOrEqual(box($("#scroller")).top - 1);
  });
});
