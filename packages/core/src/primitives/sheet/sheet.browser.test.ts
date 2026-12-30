"use strict";

/**
 * @fileoverview The sheet: `data-sheet-side` puts a dialog against one edge
 * (left and right mirror in RTL), `data-sheet-size` sets how far it reaches,
 * some of the page stays in view unless it is full, and it slides by its own
 * size, natively and in the look-only preview form.
 */

import { describe, expect, it } from "vite-plus/test";
import { commands, server } from "vite-plus/test/browser/context";
import {
  atWidth,
  below,
  frame,
  lengthPx,
  mount,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const held = commands as unknown as { emulateTouch(enabled: boolean): Promise<void> };

const LINES = Array.from({ length: 80 }, (_, i) => `<p>Line ${i}</p>`).join("");
const parts = (body = "b") => `<div data-dialog-slot="content">
    <header data-dialog-slot="header">h</header>
    <div data-dialog-slot="body">${body}</div>
    <footer data-dialog-slot="footer">f</footer>
  </div>
  <button data-ui="button" data-dialog-slot="close" type="button">x</button>`;

const sheet = (attributes = "", body?: string) =>
  mount(
    `<dialog data-ui="dialog sheet" ${attributes}>${parts(body)}</dialog>`,
  ) as HTMLDialogElement;

/** The open sheet's distance from each viewport edge. */
function gaps(el: Element) {
  const box = el.getBoundingClientRect();
  return {
    top: Math.round(box.top),
    right: Math.round(window.innerWidth - box.right),
    bottom: Math.round(window.innerHeight - box.bottom),
    left: Math.round(box.left),
  };
}

const EDGES = ["top", "right", "bottom", "left"] as const;
type Edge = (typeof EDGES)[number];
const OPPOSITE: Record<Edge, Edge> = { top: "bottom", right: "left", bottom: "top", left: "right" };
const CORNERS: Record<Edge, [string, string]> = {
  top: ["top-left", "top-right"],
  right: ["top-right", "bottom-right"],
  bottom: ["bottom-left", "bottom-right"],
  left: ["top-left", "bottom-left"],
};

/** Each side as authored, its direction, and the physical edge it lands on. */
const SIDES: readonly (readonly [string, string, Edge])[] = [
  ["", "ltr", "right"],
  ["right", "ltr", "right"],
  ["left", "ltr", "left"],
  ["top", "ltr", "top"],
  ["bottom", "ltr", "bottom"],
  ["", "rtl", "left"],
  ["right", "rtl", "left"],
  ["left", "rtl", "right"],
  ["top", "rtl", "top"],
  ["bottom", "rtl", "bottom"],
];
const side = (name: string) => (name ? `data-sheet-side="${name}"` : "");

describe("sheet", () => {
  useKit();
  useCss(`dialog, dialog::backdrop, [data-ui~="sheet"] { transition: none !important; }`);

  it.each(SIDES)("side %j in %s sits against the %s edge", async (name, dir, edge) => {
    await atWidth(1200);
    const dialog = sheet(`dir="${dir}" ${side(name)}`);
    dialog.style.setProperty("--ui-sheet-radius", "8px");
    dialog.showModal();
    const inner = OPPOSITE[edge];
    const gap = gaps(dialog);
    for (const other of EDGES) {
      if (other === inner) expect(gap[other], other).toBeGreaterThan(100);
      else expect(gap[other], other).toBe(0);
      // the border and the corners belong to the edge that faces the page
      expect(style(dialog, `border-${other}-width`), other).toBe(other === inner ? "1px" : "0px");
    }
    for (const corner of CORNERS[edge])
      expect(style(dialog, `border-${corner}-radius`)).toBe("0px");
    for (const corner of CORNERS[inner])
      expect(style(dialog, `border-${corner}-radius`)).not.toBe("0px");
    dialog.close();
  });

  it("sizes set the width of a side sheet and the height of a top or bottom one", async () => {
    await atWidth(1200);
    const box = (attributes: string) => {
      const dialog = sheet(attributes);
      dialog.showModal();
      const { width, height } = dialog.getBoundingClientRect();
      dialog.close();
      return { width, height };
    };
    const sizes = ["sm", "md", "lg", "full"];
    const widths = sizes.map((size) => box(`data-sheet-size="${size}"`));
    const heights = sizes.map((size) => box(`data-sheet-side="bottom" data-sheet-size="${size}"`));
    for (const { height } of widths) expect(height).toBeCloseTo(window.innerHeight, 0);
    for (const { width } of heights) expect(width).toBeCloseTo(window.innerWidth, 0);
    for (let i = 1; i < sizes.length; i++) {
      expect(widths[i]!.width).toBeGreaterThan(widths[i - 1]!.width);
      expect(heights[i]!.height).toBeGreaterThan(heights[i - 1]!.height);
    }
    expect(widths[3]!.width).toBeCloseTo(window.innerWidth, 0);
    expect(heights[3]!.height).toBeCloseTo(window.innerHeight, 0);
    // without a size: the md width, and the content's height
    expect(box("").width).toBeCloseTo(widths[1]!.width, 0);
    expect(box(`data-sheet-side="top"`).height).toBeLessThan(window.innerHeight / 3);
  });

  it("a full sheet has no border and no corners", () => {
    const dialog = sheet(`data-sheet-size="full"`);
    dialog.showModal();
    expect(style(dialog, "border-width")).toBe("0px");
    expect(style(dialog, "border-radius")).toBe("0px");
    dialog.close();
  });

  it("the hooks and a --w or --h utility size it", async () => {
    await atWidth(1200);
    const width = (css: string) => {
      const dialog = sheet(`style="${css}"`);
      dialog.showModal();
      const value = dialog.getBoundingClientRect().width;
      dialog.close();
      return value;
    };
    expect(width("--ui-sheet-w: 222px")).toBeCloseTo(222, 0);
    expect(width("--w: 333px; --ui-sheet-w: 222px")).toBeCloseTo(333, 0);
    const bottom = sheet(`data-sheet-side="bottom" style="--h: 250px"`);
    bottom.showModal();
    expect(bottom.getBoundingClientRect().height).toBeCloseTo(250, 0);
    bottom.close();
  });

  it("only the body scrolls, and the footer ends the sheet", async () => {
    await atWidth(1200);
    for (const name of ["right", "bottom"]) {
      const dialog = sheet(side(name), LINES);
      dialog.showModal();
      const slot = (part: string) => dialog.querySelector(`[data-dialog-slot="${part}"]`)!;
      const body = slot("body");
      expect(body.scrollHeight, name).toBeGreaterThan(body.clientHeight + 100);
      expect(dialog.scrollHeight, name).toBeLessThanOrEqual(dialog.clientHeight + 1);
      const end = dialog.getBoundingClientRect().bottom;
      expect(Math.abs(slot("footer").getBoundingClientRect().bottom - end)).toBeLessThan(1.5);
      dialog.close();
    }
    const short = sheet();
    short.showModal();
    const footer = short.querySelector(`[data-dialog-slot="footer"]`)!;
    expect(footer.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0);
    short.close();
  });

  it("leaves some of the page in view on a narrow screen, unless it is full", async () => {
    await atWidth(320);
    const gap = lengthPx("var(--ui-sheet-page-gap)");
    expect(gap).toBeGreaterThanOrEqual(44);
    const wide = sheet(`data-sheet-size="lg"`);
    wide.showModal();
    expect(gaps(wide).left).toBeCloseTo(gap, 0);
    expect(gaps(wide).right).toBe(0);
    wide.close();
    const tall = sheet(`data-sheet-side="bottom"`, LINES);
    tall.showModal();
    expect(gaps(tall).top).toBeCloseTo(gap, 0);
    tall.close();
    const full = sheet(`data-sheet-size="full"`);
    full.showModal();
    expect(gaps(full)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    full.close();
  });

  // Touch emulation is a CDP session: Chromium only.
  it.skipIf(server.browser !== "chromium")(
    "keeps its side, border, and backdrop on a phone, where a dialog goes full screen",
    async () => {
      await atWidth(below("sm"));
      await held.emulateTouch(true);
      try {
        const dialog = sheet(`data-sheet-size="sm"`);
        dialog.showModal();
        expect(gaps(dialog).left).toBeGreaterThanOrEqual(44);
        expect(gaps(dialog).right).toBe(0);
        expect(style(dialog, "border-left-width")).toBe("1px");
        expect(getComputedStyle(dialog, "::backdrop").opacity).toBe("1");
        dialog.close();
      } finally {
        await held.emulateTouch(false);
      }
    },
  );

  it("takes no space and does not widen the page while closed", async () => {
    await atWidth(800);
    const root = mount(
      `<div>${["right", "left", "top", "bottom"].map((name) => `<dialog data-ui="dialog sheet" ${side(name)}>${parts()}</dialog>`).join("")}</div>`,
    );
    for (const dialog of root.children) expect(style(dialog, "display")).toBe("none");
    expect(root.getBoundingClientRect().height).toBe(0);
    expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
  });

  it.each(SIDES)(
    "the preview at side %j in %s sits against its canvas's %s edge",
    (name, dir, edge) => {
      const canvas = mount(
        `<div dir="${dir}" style="--position: relative; --display: flex; overflow: clip; inline-size: 700px; block-size: 500px">
        <div data-ui="dialog sheet" ${side(name)} data-dialog-state="open">${parts()}</div>
      </div>`,
      );
      const at = canvas.getBoundingClientRect();
      const box = canvas.firstElementChild!.getBoundingClientRect();
      const gap = {
        top: box.top - at.top,
        right: at.right - box.right,
        bottom: at.bottom - box.bottom,
        left: box.left - at.left,
      };
      for (const other of EDGES) {
        if (other === OPPOSITE[edge]) expect(gap[other], other).toBeGreaterThan(40);
        else expect(gap[other], other).toBeCloseTo(0, 0);
      }
    },
  );
});

describe("sheet with transitions on", () => {
  useKit();

  it.each(SIDES)(
    "side %j in %s slides in from the %s edge and back out",
    async (name, dir, edge) => {
      await atWidth(900);
      const dialog = sheet(`dir="${dir}" ${side(name)}`);
      // the first style pass holds transitions at 0s (`ui-first-style`)
      await settled(document.documentElement);
      dialog.showModal();
      // it starts past its own edge, by its own size
      const start = dialog.getBoundingClientRect();
      const past = {
        top: start.bottom,
        right: window.innerWidth - start.left,
        bottom: window.innerHeight - start.top,
        left: start.right,
      }[edge];
      const size = edge === "top" || edge === "bottom" ? start.height : start.width;
      expect(past).toBeLessThan(size / 2);
      expect(style(dialog, "opacity")).toBe("1");
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
      await settled(dialog);
      expect(gaps(dialog)[edge]).toBe(0);
      dialog.close();
      // WebKit and Firefox remove a closed dialog without its exit transition
      if (server.browser === "chromium") {
        expect(style(dialog, "display")).toBe("grid");
        // halfway out by the transition's own clock: a timeout can end before a busy machine paints
        const leaving = dialog.getAnimations();
        expect(leaving.length).toBeGreaterThan(0);
        for (const animation of leaving) {
          animation.pause();
          animation.currentTime = Number(animation.effect!.getComputedTiming().duration) / 2;
        }
        expect(gaps(dialog)[edge]).toBeLessThan(0);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
        for (const animation of leaving) animation.play();
      }
      await settled(dialog);
      expect(style(dialog, "display")).toBe("none");
    },
  );

  it.each(["dialog", "dialog alert-dialog"])(
    "a nested %s keeps its own look and motion",
    async (identity) => {
      await atWidth(1000);
      const inner = `<dialog data-ui="${identity}" data-inner>${parts()}</dialog>`;
      /** The dialog's look at the first frame of its entry, and once settled. */
      const looks = async (html: string) => {
        const root = mount(html);
        await settled(document.documentElement);
        root.querySelector<HTMLDialogElement>("[data-outer]")?.showModal();
        const dialog = root.querySelector<HTMLDialogElement>("[data-inner]")!;
        dialog.showModal();
        const backdrop = getComputedStyle(dialog, "::backdrop");
        const start = {
          opacity: style(dialog, "opacity"),
          transform: style(dialog, "transform"),
          duration: style(dialog, "transition-duration"),
          easing: style(dialog, "transition-timing-function"),
          backdropDuration: backdrop.transitionDuration,
          backdropEasing: backdrop.transitionTimingFunction,
        };
        await settled(dialog);
        const box = dialog.getBoundingClientRect();
        const of = (el: Element, names: string[]) => names.map((name) => style(el, name));
        const slot = (name: string) => dialog.querySelector(`[data-dialog-slot="${name}"]`)!;
        const end = {
          box: [box.x, box.y, box.width, box.height],
          surface: of(dialog, [
            "border-width",
            "border-radius",
            "box-shadow",
            "padding",
            "margin",
            "max-inline-size",
            "max-block-size",
            "background-color",
            "font-size",
          ]),
          content: of(slot("content"), ["align-self", "grid-template-rows"]),
          body: of(slot("body"), ["min-block-size", "padding"]),
          close: of(slot("close"), ["top", "right"]),
        };
        for (const open of root.querySelectorAll("dialog")) open.close();
        return { start, end };
      };
      const alone = await looks(`<div>${inner}</div>`);
      const nested = await looks(
        `<div><dialog data-ui="dialog sheet" data-outer>${parts(inner)}</dialog></div>`,
      );
      expect(nested).toEqual(alone);
      expect(Number(alone.start.opacity)).toBeLessThan(0.5);
    },
  );

  it("does not slide when the default duration is 0s, as reduced motion sets it", async () => {
    const root = mount(
      `<div style="--default-transition-duration: 0s; --ui-sheet-transition-duration: calc(var(--default-transition-duration) * 2)"><dialog data-ui="dialog sheet">${parts()}</dialog></div>`,
    );
    await settled(document.documentElement);
    const dialog = root.querySelector("dialog")!;
    dialog.showModal();
    expect(dialog.getAnimations()).toEqual([]);
    expect(gaps(dialog).right).toBe(0);
    dialog.close();
    await frame();
    expect(style(dialog, "display")).toBe("none");
  });
});
