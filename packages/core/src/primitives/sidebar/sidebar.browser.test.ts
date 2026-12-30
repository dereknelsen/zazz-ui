"use strict";

/**
 * @fileoverview The sidebar in a real engine: the column and the sheet from one trigger, the
 * breakpoint, focus and `inert`, the rail with its tooltip and keys, the variants, the color
 * roles, the shortcut, and navigation with the sidebar carried over.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { cdp, page, server, userEvent } from "vite-plus/test/browser/context";
import {
  frame,
  lengthPx,
  mount,
  parkPointer,
  style,
  throughTransitions,
  useCss,
  useKit,
} from "../../../test/browser.ts";
import { swapBody } from "../../base/navigation.ts";
import { isApplePlatform } from "../../behaviors/hotkeys.ts";
import "../menu/menu.ts";
import { type UiResizable } from "../resizable/resizable.ts";
import "../tree/tree.ts";
import { sidebarMode, toggleSidebar } from "./sidebar.ts";

const chromium = server.browser === "chromium";
const INSTANT = `*, *::before, *::after, *::backdrop, ::details-content { transition: none !important; } body { margin: 0 }`;
const ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" /></svg>`;
const MARKER = `<svg data-tree-slot="marker" viewBox="0 0 16 16" aria-hidden="true"></svg>`;
const label = (text: string) => `<span data-tree-slot="label">${text}</span>`;

const NAV = `<header data-sidebar-slot="header"><div style="--display: flex; --gap: 2">
      <a href="#" id="brand" data-ui="button" data-button-variant="ghost" style="--flex: 1">${ICON}<span data-sidebar-slot="label">Acme</span></a>
      <button id="close" data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button" data-sidebar-slot="close" commandfor="side" command="hide-popover" aria-label="Close sidebar">${ICON}</button>
    </div></header>
    <nav data-sidebar-slot="content" aria-label="Main"><section data-sidebar-slot="group" aria-labelledby="g">
      <h2 id="g" data-sidebar-slot="group-label" data-font="xs">Platform</h2>
      <button id="group-action" data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button" data-sidebar-slot="group-action" aria-label="Add">${ICON}</button>
      <ul data-ui="tree" role="list">
        <li data-tree-slot="item"><a id="home" href="#home">${ICON}${label("Home")}<span id="badge" data-ui="badge" style="--ml: auto">24</span></a></li>
        <li data-tree-slot="item" id="projects-item"><details id="projects" open><summary id="projects-row">${MARKER}${ICON}${label("Projects")}</summary>
          <ul role="list"><li data-tree-slot="item"><a id="atlas" href="#atlas" aria-current="page">${label("Atlas")}</a></li></ul></details>
          <div data-tree-slot="actions"><button id="add" data-ui="button" data-button-variant="ghost" data-button-size="icon" type="button" aria-label="Add a project">${ICON}</button></div></li>
        <li data-tree-slot="item"><details id="archive"><summary id="archive-row">${MARKER}${ICON}${label("Archive")}</summary>
          <ul role="list"><li data-tree-slot="item"><a href="#old">${label("Old")}</a></li></ul></details></li>
      </ul></section></nav>
    <footer data-sidebar-slot="footer"><ui-menu>
      <button id="user" data-ui="button" data-button-variant="ghost" type="button" popovertarget="user-menu">${ICON}<span data-sidebar-slot="label">Jane Doe</span></button>
      <div id="user-menu" data-menu-slot="popover" data-popover-side="top" popover="auto"><menu><li><a id="account" href="#account" data-ui="button" data-button-variant="ghost">Account</a></li></menu></div>
    </ui-menu></footer>`;

interface Options {
  aside?: string;
  layout?: string;
  handle?: boolean;
  style?: string;
  main?: string;
  nav?: string;
}

/** A page with one sidebar. */
const app = ({
  aside = "",
  layout = "",
  handle = true,
  main = "",
  nav = NAV,
  ...o
}: Options = {}) =>
  `<ui-resizable id="layout" data-ui="sidebar-layout" data-resizable-publish="off" ${layout}>
    <aside id="side" data-ui="sidebar" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" aria-label="Sidebar" style="${o.style ?? ""}" ${aside}>${nav}</aside>
    ${handle ? `<div id="handle" data-resizable-slot="handle" role="separator" aria-label="Sidebar"></div>` : ""}
    <main id="main" data-resizable-slot="panel"><button id="trigger" data-ui="button" type="button" commandfor="side" command="toggle-popover">Sidebar</button><h1 id="title" tabindex="-1">Page</h1>${main}</main>
  </ui-resizable>`;

const RAIL = 'data-sidebar-collapse="icon" data-resizable-collapsed="true"';
const at = (id: string) => document.getElementById(id)!;
const side = () => at("side");
const box = (id: string) => at(id).getBoundingClientRect();
const collapsed = () => side().getAttribute("data-resizable-collapsed") === "true";
const open = () => side().matches(":popover-open");
const focused = () => document.activeElement?.id;
const inertNow = () => [...document.querySelectorAll("[inert]")].map((element) => element.id);
const tip = () => document.querySelector<HTMLElement>("ui-tooltip > :popover-open")?.textContent;
const layout = () => at("layout") as UiResizable;

async function show(html: string, width = 1200): Promise<void> {
  await page.viewport(width, 800);
  mount(html);
  await frame();
}

async function resize(width: number): Promise<void> {
  await page.viewport(width, 800);
  await frame();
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

/** Puts keyboard focus on an element: a key press first, so `:focus-visible` matches. */
async function focus(id: string): Promise<void> {
  await userEvent.keyboard("{Shift}");
  // Firefox counts only the keys that move focus, so ask for the ring
  at(id).focus({ focusVisible: true });
  await frame();
}

/** A click on a link that doesn't leave the test page. */
const stay = (event: Event) => {
  if ((event.target as Element).closest?.("a[href]")) event.preventDefault();
};

beforeEach(async () => {
  document.addEventListener("click", stay, true);
  await parkPointer();
});

afterEach(async () => {
  document.removeEventListener("click", stay, true);
  localStorage.clear();
  document.body.innerHTML = "";
  await frame();
  expect(inertNow()).toEqual([]);
});

describe("sidebar", () => {
  useKit();
  useCss(INSTANT);

  describe("one trigger", () => {
    it("collapses the column above the breakpoint and opens the sheet below it", async () => {
      await show(app());
      expect(sidebarMode(side())).toBe("column");
      expect(box("side").width).toBe(256);
      expect(at("trigger").getAttribute("command")).toBe("--resizable-toggle");
      expect(at("trigger").getAttribute("aria-expanded")).toBe("true");
      await click("trigger");
      expect(collapsed()).toBe(true);
      expect(box("side").width).toBe(0);
      expect(side().inert).toBe(true);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
      side().inert = false;
      layout().expand("side");

      await resize(500);
      expect(sidebarMode(side())).toBe("sheet");
      expect(at("trigger").getAttribute("command")).toBe("toggle-popover");
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
      expect(side().checkVisibility()).toBe(false);
      await click("trigger");
      expect(open()).toBe(true);
      expect(box("side").width).toBe(288);
      expect(box("side").height).toBe(800);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("true");
      await press("{Escape}");
    });

    it.skipIf(!chromium)("reports its state in the accessibility tree, in all four", async () => {
      const session = cdp() as unknown as {
        send(method: string, params?: object): Promise<any>;
      };
      const expanded = async () => {
        const { nodes } = await session.send("Accessibility.getFullAXTree", {
          frameId: await frameId(),
        });
        const node = nodes.find(
          (n: any) => n.role?.value === "button" && n.name?.value === "Sidebar",
        );
        return node?.properties.find((p: any) => p.name === "expanded")?.value.value;
      };
      const frameId = async () => {
        const { frameTree } = await session.send("Page.getFrameTree");
        const all = (tree: any): any[] => [tree, ...(tree.childFrames ?? []).flatMap(all)];
        return all(frameTree).find((t) => t.frame.url === location.href)?.frame.id;
      };
      await session.send("Accessibility.enable");
      await show(app());
      expect(await expanded()).toBe(true);
      await click("trigger");
      expect(await expanded()).toBe(false);
      await resize(500);
      expect(await expanded()).toBe(false);
      toggleSidebar(side());
      await frame();
      side().after(at("trigger")); // reachable only to read it: the sheet's own page is inert
      at("trigger").inert = false;
      at("main").inert = false;
      await frame();
      expect(await expanded()).toBe(true);
      side().hidePopover();
    });

    it("works for a trigger that arrives later", async () => {
      await show(app());
      at("title").insertAdjacentHTML(
        "beforebegin",
        `<button id="late" type="button" commandfor="side" command="toggle-popover">Late</button>`,
      );
      await click("late");
      expect(open()).toBe(false);
      expect(collapsed()).toBe(true);
      await click("late");
      expect(collapsed()).toBe(false);
    });

    it("works without a handle, and saves", async () => {
      await show(app({ handle: false, layout: 'data-resizable-persist="app"' }));
      expect(style(side(), "border-right-width")).toBe("1px");
      await click("trigger");
      expect(box("side").width).toBe(0);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
      expect(localStorage.getItem("zazz:resizable:app")).toContain('"side":true');
      await show(app({ handle: false, layout: 'data-resizable-persist="app"' }));
      expect(collapsed()).toBe(true);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
      await click("trigger");
      expect(box("side").width).toBe(256);
    });

    it("a sidebar that can't collapse stays, and its trigger says nothing of state", async () => {
      await show(app().replace('data-resizable-collapsible="true"', ""));
      expect(at("trigger").hasAttribute("aria-expanded")).toBe(false);
      await click("trigger");
      expect(open()).toBe(false);
      expect(box("side").width).toBe(256);
    });

    it("the toggleSidebar export does what the trigger does", async () => {
      await show(app());
      toggleSidebar(side());
      expect(collapsed()).toBe(true);
      toggleSidebar(side());
      expect(collapsed()).toBe(false);
      await resize(500);
      toggleSidebar(side());
      expect(open()).toBe(true);
      toggleSidebar(side());
      expect(open()).toBe(false);
    });

    it("each breakpoint is where the sheet ends, and none never has one", async () => {
      for (const [name, rem] of Object.entries({ sm: 40, md: 48, lg: 64, xl: 80, "2xl": 96 })) {
        await show(app({ layout: `data-sidebar-breakpoint="${name}"` }), rem * 16 - 1);
        expect(sidebarMode(side()), name).toBe("sheet");
        await resize(rem * 16);
        expect(sidebarMode(side()), name).toBe("column");
      }
      await show(app({ layout: 'data-sidebar-breakpoint="none"' }), 390);
      expect(sidebarMode(side())).toBe("column");
    });
  });

  describe("the breakpoint", () => {
    it("closes an open sheet and leaves nothing inert", async () => {
      await show(app(), 500);
      await click("trigger");
      expect(at("main").inert).toBe(true);
      await resize(1200);
      await expect.poll(open).toBe(false);
      expect(inertNow()).toEqual([]);
      expect(box("side").width).toBe(256);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("true");
    });

    it("a collapsed sidebar opens as a sheet at full width, and is still collapsed after", async () => {
      await show(app());
      await click("trigger");
      expect(side().inert).toBe(true);
      await resize(500);
      await click("trigger");
      expect(box("side").width).toBe(288);
      expect(side().inert).toBe(false);
      expect(box("home").width).toBeGreaterThan(200);
      await press("{Escape}");
      await resize(1200);
      expect(collapsed()).toBe(true);
      expect(box("side").width).toBe(0);
      expect(side().inert).toBe(true);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
    });

    it("a rail is a full sheet below it", async () => {
      await show(app({ aside: RAIL }), 500);
      await click("trigger");
      expect(style(at("g"), "opacity")).toBe("1");
      expect(at("add").checkVisibility()).toBe(true);
      expect(at("atlas").checkVisibility()).toBe(true);
      await press("{Escape}");
    });

    it("moves focus out of a column that goes", async () => {
      await show(app());
      at("home").focus();
      await resize(500);
      expect(focused()).toBe("trigger");
    });

    it("measures the layout's container, not the window", async () => {
      await show(
        `<div style="--container-type: inline-size; --w: 400px; --h: 500px">${app({ style: "" })}</div>`,
      );
      expect(sidebarMode(side())).toBe("sheet");
      await click("trigger");
      expect(open()).toBe(true);
      await press("{Escape}");
    });
  });

  describe("the sheet", () => {
    it("makes everything outside it inert, and leaves alone what already was", async () => {
      await show(
        app({ main: '<div id="was" inert></div>' }) +
          '<div id="outside"></div><div id="before" inert></div>',
        500,
      );
      await click("trigger");
      expect(inertNow()).toEqual(["handle", "main", "was", "outside", "before"]);
      await press("{Escape}");
      expect(inertNow()).toEqual(["was", "before"]);
      at("was").inert = at("before").inert = false;
    });

    it("takes focus without a ring, and scrolls no page behind", async () => {
      await show(app(), 500);
      await click("trigger");
      expect(focused()).toBe("side");
      expect(style(side(), "outline-style")).toBe("none");
      expect(style(document.documentElement, "overflow-y")).toBe("hidden");
      await press("{Escape}");
      expect(style(document.documentElement, "overflow-y")).not.toBe("hidden");
    });

    it("closes on Escape, the close button, a tap outside, and a link, and focus returns", async () => {
      await show(app(), 500);
      for (const close of [
        () => press("{Escape}"),
        () => click("close"),
        async () => {
          await userEvent.click(document.documentElement, { position: { x: 480, y: 600 } });
          await frame();
        },
        () => click("home"),
      ]) {
        await click("trigger");
        expect(open()).toBe(true);
        await close();
        expect(open()).toBe(false);
        expect(focused()).toBe("trigger");
        expect(inertNow()).toEqual([]);
      }
    });

    it("a modified click on a link leaves it open", async () => {
      await show(app(), 500);
      await click("trigger");
      const init = { bubbles: true, cancelable: true, metaKey: true };
      at("home").dispatchEvent(new MouseEvent("click", init));
      expect(open()).toBe(true);
      await press("{Escape}");
    });

    it("focus returns to the button that opened it, of two", async () => {
      await show(
        app({
          main: '<button id="second" type="button" commandfor="side" command="toggle-popover">2</button>',
        }),
        500,
      );
      await click("second");
      await press("{Escape}");
      expect(focused()).toBe("second");
    });

    it("Escape closes a menu in it, then the sheet", async () => {
      await show(app(), 500);
      await click("trigger");
      await click("user");
      expect(at("user-menu").matches(":popover-open")).toBe(true);
      expect(open()).toBe(true);
      await press("{Escape}");
      expect(at("user-menu").matches(":popover-open")).toBe(false);
      expect(open()).toBe(true);
      await press("{Escape}");
      expect(open()).toBe(false);
      expect(focused()).toBe("trigger");
    });

    it("lets go of the page when it is removed", async () => {
      await show(app() + '<p id="after"></p>', 500);
      await click("trigger");
      expect(at("after").inert).toBe(true);
      side().remove();
      await frame();
      expect(inertNow()).toEqual([]);
    });

    it("of two, opening one closes the other", async () => {
      const second = `<aside id="other" data-ui="sidebar" data-sidebar-side="right" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" aria-label="Details"><nav data-sidebar-slot="content"></nav></aside></ui-resizable>`;
      await show(app().replace("</ui-resizable>", second), 500);
      toggleSidebar(side());
      await frame();
      toggleSidebar(at("other"));
      await frame();
      expect(open()).toBe(false);
      expect(at("other").matches(":popover-open")).toBe(true);
      expect(at("other").inert).toBe(false);
      expect(side().inert).toBe(true);
      at("other").hidePopover();
      await frame();
    });
  });

  describe("collapsing the column", () => {
    it("focus in it goes to the trigger or the handle, never into what is gone", async () => {
      await show(app({ handle: false }));
      at("home").focus();
      toggleSidebar(side());
      await frame();
      expect(focused()).toBe("trigger");
    });

    it("content can grow and shrink with a dragged edge afterward", async () => {
      await show(app());
      toggleSidebar(side());
      toggleSidebar(side());
      await new Promise((done) => setTimeout(done, 400));
      layout().resize("side", "200px");
      await frame();
      expect(box("home").right).toBeLessThanOrEqual(200);
    });
  });

  describe("the rail", () => {
    const rows = ["brand", "home", "projects-row", "archive-row", "user"];
    const icon = (id: string) =>
      at(id).querySelector("svg:not([data-tree-slot])")!.getBoundingClientRect();

    it("centers every icon on one line, and keeps every name", async () => {
      await show(app({ aside: RAIL }));
      expect(box("side").width).toBe(48);
      for (const id of rows) {
        const { left, width } = icon(id);
        expect(left + width / 2, id).toBeCloseTo(24, 1);
        expect(
          at(id).querySelector('[data-tree-slot="label"], [data-sidebar-slot="label"]')!
            .textContent,
        ).not.toBe("");
      }
      await expect.element(page.getByRole("link", { name: /^Home/ })).toBeInTheDocument();
      await expect.element(page.getByRole("button", { name: "Jane Doe" })).toBeInTheDocument();
    });

    it("moves no icon up or down when it opens under a hidden group label", async () => {
      await show(app({ aside: 'data-sidebar-collapse="icon"' }));
      const before = icon("brand").top;
      await click("trigger");
      expect(icon("brand").top).toBe(before);
      expect(at("add").checkVisibility()).toBe(false);
      expect(at("group-action").checkVisibility()).toBe(false);
      expect(box("badge").width).toBeLessThanOrEqual(1);
    });

    it("puts no action or closed row in the Tab order", async () => {
      await show(app({ aside: RAIL }));
      at("atlas").focus();
      expect(focused()).not.toBe("atlas");
      at("add").focus();
      expect(focused()).not.toBe("add");
      expect(side().inert).toBe(false);
    });

    it("highlights the branch the page is in", async () => {
      await show(app({ aside: RAIL }));
      const background = (id: string) =>
        style(at(id).closest("li")!, "background-color", "::before");
      expect(background("projects")).not.toBe(background("archive"));
    });

    it.each(["projects", "archive"])("a click on %s expands with it open", async (branch) => {
      await show(app({ aside: RAIL }));
      await click(`${branch}-row`);
      expect(collapsed()).toBe(false);
      expect((at(branch) as HTMLDetailsElement).open).toBe(true);
    });

    it.each([
      ["{Enter}", "projects"],
      ["{Enter}", "archive"],
      [" ", "projects"],
      [" ", "archive"],
      ["{ArrowRight}", "projects"],
      ["{ArrowRight}", "archive"],
    ])("%s on %s expands with it open, and focus stays", async (key, branch) => {
      await show(app({ aside: RAIL }));
      await focus(`${branch}-row`);
      await press(key);
      expect(collapsed()).toBe(false);
      expect((at(branch) as HTMLDetailsElement).open).toBe(true);
      expect(focused()).toBe(`${branch}-row`);
    });

    it("the closing arrow does nothing, and the two trade places in RTL", async () => {
      await show(app({ aside: RAIL }));
      await focus("projects-row");
      await press("{ArrowLeft}");
      expect(collapsed()).toBe(true);
      expect((at("projects") as HTMLDetailsElement).open).toBe(true);
      expect(focused()).toBe("projects-row");
      await show(`<div dir="rtl">${app({ aside: RAIL })}</div>`);
      await focus("archive-row");
      await press("{ArrowRight}");
      expect(collapsed()).toBe(true);
      await press("{ArrowLeft}");
      expect(collapsed()).toBe(false);
      expect((at("archive") as HTMLDetailsElement).open).toBe(true);
    });

    it("up, down, Home, End, and letters move between the icons that show", async () => {
      await show(app({ aside: RAIL }));
      await focus("home");
      await press("{ArrowDown}");
      expect(focused()).toBe("projects-row");
      await press("{ArrowDown}");
      expect(focused()).toBe("archive-row");
      await press("{Home}");
      expect(focused()).toBe("home");
      await press("{End}");
      expect(focused()).toBe("archive-row");
      await press("p");
      expect(focused()).toBe("projects-row");
      expect(collapsed()).toBe(true);
    });

    it("* expands it with every branch open", async () => {
      await show(app({ aside: RAIL }));
      await focus("projects-row");
      await press("*");
      expect(collapsed()).toBe(false);
      expect((at("archive") as HTMLDetailsElement).open).toBe(true);
    });

    it("a link in it only follows", async () => {
      await show(app({ aside: RAIL }));
      await click("home");
      expect(collapsed()).toBe(true);
    });

    it("shows a row's name on hover and on keyboard focus", async () => {
      await show(app({ aside: RAIL }));
      for (const [id, name] of [
        ["home", "Home"],
        ["projects-row", "Projects"],
        ["user", "Jane Doe"],
        ["brand", "Acme"],
      ] as const) {
        await userEvent.hover(at(id));
        await frame();
        expect(tip(), id).toBe(name);
        const bubble = document.querySelector("ui-tooltip > div")!.getBoundingClientRect();
        expect(bubble.left).toBeGreaterThan(box(id).right - 1);
        expect(bubble.top + bubble.height / 2).toBeCloseTo(box(id).top + box(id).height / 2, 0);
        // it widens nothing
        expect(box("side").width).toBe(48);
      }
      await parkPointer();
      await expect.poll(tip).toBeUndefined();
      await focus("home");
      expect(tip()).toBe("Home");
      await press("{Escape}");
      expect(tip()).toBeUndefined();
      expect(focused()).toBe("home");
      await press("{ArrowDown}");
      expect(tip()).toBe("Projects");
      at("trigger").focus();
      await frame();
      expect(tip()).toBeUndefined();
    });

    it("shows no name in the column, in the sheet, or over an open menu", async () => {
      await show(app({ aside: 'data-sidebar-collapse="icon"' }));
      await userEvent.hover(at("home"));
      await frame();
      expect(tip()).toBeUndefined();
      await click("trigger");
      await click("user");
      expect(at("user-menu").matches(":popover-open")).toBe(true);
      expect(tip()).toBeUndefined();
      await press("{Escape}");
      await resize(500);
      await click("trigger");
      await userEvent.hover(at("home"));
      await frame();
      expect(tip()).toBeUndefined();
      await press("{Escape}");
    });

    it("the name is not said twice", async () => {
      await show(app({ aside: RAIL }));
      await userEvent.hover(at("home"));
      await frame();
      expect(document.querySelector("ui-tooltip")!.getAttribute("aria-hidden")).toBe("true");
    });
  });

  describe("look", () => {
    const center = (id: string) => {
      const { left, width } = at(id).querySelector("svg")!.getBoundingClientRect();
      return left + width / 2;
    };

    it("lines up the header, the footer, the markers, and the actions", async () => {
      await show(app());
      const lead = center("brand");
      expect(center("user")).toBeCloseTo(lead, 1);
      expect(Math.abs(center("projects-row") - lead)).toBeLessThan(0.5);
      expect(center("group-action")).toBeCloseTo(center("add"), 1);
      const text = (id: string) => at(id).querySelector("[data-tree-slot=label]")!;
      expect(text("atlas").getBoundingClientRect().left).toBeCloseTo(
        text("projects-row").getBoundingClientRect().left,
        1,
      );
    });

    it("starts the icons under the header's where nothing opens", async () => {
      await show(
        app({
          nav: NAV.replace(
            /<li[^>]*>\s*<details[\s\S]*?<\/details>[\s\S]*?<\/li>(?=\s*<(?:li|\/ul>\s*<\/section))/g,
            "",
          ),
        }),
      );
      expect(document.querySelector("details")).toBeNull();
      expect(Math.abs(center("home") - center("brand"))).toBeLessThan(0.5);
    });

    it("nests the corners of a floating sidebar in its own", async () => {
      await show(app({ aside: 'data-sidebar-variant="floating"' }));
      const outer = Number.parseFloat(style(side(), "border-top-left-radius"));
      const inset = box("brand").left - box("side").left;
      for (const id of ["brand", "user", "home"]) {
        expect(Number.parseFloat(style(at(id), "border-top-left-radius")), id).toBeCloseTo(
          outer - inset,
          1,
        );
      }
      expect(box("side").left).toBeCloseTo(lengthPx("var(--ui-sidebar-floating-m)"), 1);
    });

    it("floating and inset collapse to nothing, margins included", async () => {
      for (const variant of ["floating", "inset"]) {
        await show(app({ aside: `data-sidebar-variant="${variant}"` }));
        await click("trigger");
        expect(box("side").width).toBe(0);
        expect(box("handle").left).toBeLessThanOrEqual(1);
      }
    });

    it("a floating or inset rail centers its icons too", async () => {
      for (const variant of ["floating", "inset"]) {
        await show(app({ aside: `${RAIL} data-sidebar-variant="${variant}"` }));
        const { left, width } = box("side");
        const { left: x, width: w } = at("home").querySelector("svg")!.getBoundingClientRect();
        expect(x + w / 2, variant).toBeCloseTo(left + width / 2, 1);
      }
    });

    it("a right sidebar is on the right, with its edge on the left", async () => {
      await show(
        `<ui-resizable id="layout" data-ui="sidebar-layout"><main data-resizable-slot="panel"></main><aside id="side" data-ui="sidebar" data-sidebar-side="right" data-resizable-slot="panel" data-resizable-collapsible="true" popover="auto" aria-label="Details"><nav data-sidebar-slot="content">a</nav></aside></ui-resizable>`,
      );
      expect(box("side").right).toBe(1200);
      expect(style(side(), "border-left-width")).toBe("1px");
      expect(style(side(), "border-right-width")).toBe("0px");
    });

    it("the page scrolls and the column stays; a header in the page sticks to the window", async () => {
      await show(
        app({
          main: '<header id="sticky" style="--position: sticky; --top: 0">Top</header><div style="--h: 3000px"></div>',
        }),
      );
      window.scrollTo({ top: 1000, behavior: "instant" });
      await frame();
      expect(box("side").top).toBe(0);
      expect(box("side").height).toBe(800);
      expect(box("sticky").top).toBe(0);
      window.scrollTo({ top: 0, behavior: "instant" });
    });

    it("makes room for a header above it", async () => {
      await show(
        app({
          style: "--ui-sidebar-inset-block-start: 60px",
          main: '<div style="--h: 3000px"></div>',
        }),
      );
      window.scrollTo({ top: 500, behavior: "instant" });
      await frame();
      expect(box("side").top).toBe(60);
      expect(box("side").bottom).toBe(800);
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  describe("colors", () => {
    /** `[role, where in the sidebar it shows, and the same property in the menu and the page]` */
    const CASES: readonly [string, string, string, string?][] = [
      ["--color-sidebar", "side", "background-color"],
      ["--color-sidebar", "badge", "background-color"],
      ["--color-sidebar-foreground", "home", "color"],
      ["--color-sidebar-foreground", "brand", "color"],
      ["--color-sidebar-foreground", "badge", "color"],
      ["--color-sidebar-accent-foreground", "atlas", "color"],
      ["--color-sidebar-border", "badge", "border-top-color"],
      ["--color-sidebar-border", "handle", "background-color"],
      ["--color-sidebar-primary", "primary", "background-color"],
      ["--color-sidebar-primary-foreground", "primary", "color"],
    ];
    const pageLook = () =>
      ["account", "trigger", "title"].map((id) =>
        ["color", "background-color", "border-top-color", "box-shadow"].map((p) =>
          style(at(id), p),
        ),
      );

    it("each role changes its part of the sidebar, and nothing in the menu or the page", async () => {
      const nav = NAV.replace(
        '<footer data-sidebar-slot="footer">',
        '$&<button id="primary" data-ui="button" data-button-variant="primary" type="button">Upgrade</button>',
      );
      await show(app({ nav }));
      at("user-menu").showPopover();
      const look = pageLook();
      for (const [role, id, property] of CASES) {
        document.documentElement.style.setProperty(role, "rgb(1, 200, 3)");
        expect(style(at(id), property), `${role} on ${id}`).toBe("rgb(1, 200, 3)");
        expect(pageLook()).toEqual(look);
        document.documentElement.style.removeProperty(role);
      }
      const root = document.documentElement;
      root.style.setProperty("--color-sidebar-accent", "rgb(1, 200, 3)");
      expect(style(at("atlas").closest("li")!, "background-color", "::before")).toBe(
        "rgb(1, 200, 3)",
      );
      at("user-menu").hidePopover();
      await userEvent.hover(at("brand"));
      expect(style(at("brand"), "background-color")).toBe("rgb(1, 200, 3)");
      root.style.removeProperty("--color-sidebar-accent");
      root.style.setProperty("--color-sidebar-ring", "rgb(1, 200, 3)");
      root.style.setProperty("--ring-opacity", "100%");
      for (const id of ["home", "brand"]) {
        await focus(id);
        expect(style(at(id), "box-shadow"), id).toMatch(
          /0\.0039\d* 0\.7843|rgb\(1, 200, 3\)|1, 200, 3|oklch\(0\.7/,
        );
      }
      root.removeAttribute("style");
    });

    it('data-theme="dark" on the sidebar darkens it alone, and text stays readable', async () => {
      const canvas = document
        .createElement("canvas")
        .getContext("2d", { willReadFrequently: true })!;
      const over = (...layers: string[]) => {
        for (const layer of layers) {
          canvas.fillStyle = layer;
          canvas.fillRect(0, 0, 1, 1);
        }
        return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
      };
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const contrast = (text: string, ...ground: string[]) => {
        const [a, b] = [luminance(over(...ground, text)), luminance(over(...ground))];
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      };
      const bodies: string[] = [];
      for (const theme of ["light", "dark"]) {
        await show(app({ aside: `data-theme="${theme}"` }));
        const ground = style(side(), "background-color");
        expect(luminance(over(ground)) < 0.2, theme).toBe(theme === "dark");
        bodies.push(style(at("title"), "color"));
        const row = style(at("atlas").closest("li")!, "background-color", "::before");
        expect(contrast(style(at("home"), "color"), ground)).toBeGreaterThan(4.5);
        expect(contrast(style(at("atlas"), "color"), ground, row)).toBeGreaterThan(4.5);
        expect(contrast(style(at("g"), "color"), ground)).toBeGreaterThan(4.5);
      }
      expect(bodies[0]).toBe(bodies[1]);
    });
  });

  describe("the shortcut", () => {
    const mod = isApplePlatform() ? { metaKey: true } : { ctrlKey: true };
    const press_ = (target: Element) => {
      const event = new KeyboardEvent("keydown", {
        key: "b",
        code: "KeyB",
        bubbles: true,
        cancelable: true,
        ...mod,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };

    it("toggles from anywhere but an editor, and tells the trigger", async () => {
      await show(
        app({
          aside: 'data-sidebar-hotkey="mod+b"',
          main: '<div id="editor" contenteditable="true">a</div><input id="field" name="f" />',
        }),
      );
      expect(at("trigger").getAttribute("aria-keyshortcuts")).toBe(
        isApplePlatform() ? "Meta+B" : "Control+B",
      );
      expect(press_(at("editor"))).toBe(false);
      expect(collapsed()).toBe(false);
      expect(press_(at("field"))).toBe(true);
      expect(collapsed()).toBe(true);
      press_(document.body);
      expect(collapsed()).toBe(false);
    });

    it("binds nothing when it isn't asked for", async () => {
      await show(app());
      expect(press_(document.body)).toBe(false);
      expect(collapsed()).toBe(false);
      expect(at("trigger").hasAttribute("aria-keyshortcuts")).toBe(false);
    });
  });

  describe("navigation", () => {
    const parse = (body: string) =>
      new DOMParser().parseFromString(`<body>${body}</body>`, "text/html").body;

    it("a sidebar that is carried over keeps its scroll, branches, and collapse", async () => {
      const kept = { aside: 'data-navigation-persist="side"', style: "--h: 120px" };
      await show(app(kept));
      const live = side();
      const content = live.querySelector<HTMLElement>("[data-sidebar-slot=content]")!;
      (at("archive") as HTMLDetailsElement).open = true;
      content.scrollTop = 30;
      const scrolled = content.scrollTop;
      expect(scrolled).toBeGreaterThan(0);
      swapBody(parse(app(kept)));
      await frame();
      expect(side()).toBe(live);
      expect(content.scrollTop).toBe(scrolled);
      expect((at("archive") as HTMLDetailsElement).open).toBe(true);
      expect(at("trigger").getAttribute("command")).toBe("--resizable-toggle");
      await click("trigger");
      expect(collapsed()).toBe(true);
      swapBody(parse(app(kept)));
      await frame();
      expect(side()).toBe(live);
      expect(collapsed()).toBe(true);
      expect(at("trigger").getAttribute("aria-expanded")).toBe("false");
      await click("trigger");
      expect(collapsed()).toBe(false);
      expect(side().inert).toBe(false);
      expect(box("side").width).toBe(256);
    });

    it("an open sheet closes when a page replaces it, and nothing stays inert", async () => {
      await show(app({ aside: 'data-navigation-persist="side"' }), 500);
      await click("trigger");
      await click("home");
      swapBody(parse(app({ aside: 'data-navigation-persist="side"' })));
      await frame();
      expect(open()).toBe(false);
      expect(inertNow()).toEqual([]);
      await click("trigger");
      expect(open()).toBe(true);
      await press("{Escape}");
    });
  });
});

describe("sidebar in motion", () => {
  useKit();
  // the slots have no transition; without this the held duration would give them one
  useCss("body { margin: 0 } [data-sidebar-slot] { transition-property: none !important; }");

  it("comes from its side, and from the other in RTL", async () => {
    for (const [dir, aside, edge] of [
      ["ltr", "", "left"],
      ["ltr", 'data-sidebar-side="right"', "right"],
      ["rtl", "", "right"],
      ["rtl", 'data-sidebar-side="right"', "left"],
    ] as const) {
      await show(`<div dir="${dir}">${app({ aside })}</div>`, 500);
      const [from] = await throughTransitions(
        () => side().hidePopover(),
        () => side().showPopover(),
        () => box("side"),
      );
      const end = box("side");
      expect(edge === "left" ? end.left : end.right, `${dir} ${aside}`).toBe(
        edge === "left" ? 0 : 500,
      );
      if (edge === "left") expect(from!.left).toBeLessThan(0);
      else expect(from!.right).toBeGreaterThan(500);
      side().hidePopover();
      await frame();
    }
  });

  it("keeps what is in it at one width on every frame, both ways", async () => {
    await show(app());
    const slots = () =>
      [...side().querySelectorAll(":scope > [data-sidebar-slot]")].map((slot) =>
        Math.round(slot.getBoundingClientRect().width),
      );
    const wide = slots();
    const read = () => ({ slots: slots(), width: box("side").width });
    for (const [from, to] of [
      ["expand", "collapse"],
      ["collapse", "expand"],
    ] as const) {
      const seen = await throughTransitions(
        () => layout()[from]("side"),
        () => layout()[to]("side"),
        read,
      );
      expect(seen.some(({ width }) => width > 5 && width < 250)).toBe(true);
      for (const { slots: now } of seen) expect(now).toEqual(wide);
    }
  });

  // the lead column is a different width in the rail when the spacing is smaller, as in a narrow window
  it.each(["0.25rem", "0.225rem"])(
    "a rail's header and footer icons and labels never jump, at --spacing %s",
    async (spacing) => {
      await show(
        app({ aside: 'data-sidebar-collapse="icon"', style: `--spacing: ${spacing}; --h: 400px` }),
      );
      const read = () =>
        ["brand", "user"].flatMap((id) => {
          const start = box("side").left;
          const [icon, text] = [at(id).firstElementChild!, at(id).children[1]!];
          return [icon, text].map((el) => el.getBoundingClientRect().left - start);
        });
      for (const [from, to] of [
        ["expand", "collapse"],
        ["collapse", "expand"],
      ] as const) {
        let before: number[] = [];
        const seen = await throughTransitions(
          () => layout()[from]("side"),
          () => {
            before = read();
            layout()[to]("side");
          },
          read,
        );
        const after = seen.at(-1)!;
        before.forEach((start, part) => {
          const total = Math.abs(after[part]! - start);
          expect(total).toBeLessThan(3);
          let last = start;
          for (const now of seen) {
            // each step is part of the way, never all of it at once
            expect(Math.abs(now[part]! - last)).toBeLessThanOrEqual(total * 0.75 + 0.1);
            last = now[part]!;
          }
        });
      }
    },
  );
});
