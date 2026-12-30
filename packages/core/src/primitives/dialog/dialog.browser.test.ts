"use strict";

/**
 * @fileoverview The dialog: `data-dialog-slot` parts lay out the
 * surface, `data-dialog-size="bleed"` fills the viewport, the band sizes cap the width, and a `--w` utility
 * beats the size hook.
 */

import { describe, expect, it } from "vite-plus/test";
import { commands, server } from "vite-plus/test/browser/context";
import {
  atWidth,
  below,
  entered,
  mount,
  scale,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const held = commands as unknown as { emulateTouch(enabled: boolean): Promise<void> };

const PARTS = `<div data-dialog-slot="content">
    <header data-dialog-slot="header">h</header>
    <div data-dialog-slot="body">b</div>
    <footer data-dialog-slot="footer">f</footer>
  </div>
  <button data-ui="button" data-dialog-slot="close" type="button">x</button>`;

describe("dialog", () => {
  useKit();
  useCss(`dialog, dialog::backdrop { transition: none; }`);

  it("sizes to its content by default, and a tier-only --h takes a scale number, a length, or a percentage", async () => {
    await atWidth(1440);
    const root =
      mount(`<div style="container-type: inline-size; inline-size: 1200px; block-size: 800px">
      <dialog data-ui="dialog" open data-default>d</dialog>
      <dialog data-ui="dialog" open data-scale style="--h--sm: 40">d</dialog>
      <dialog data-ui="dialog" open data-length style="--h--sm: 120px">d</dialog>
      <dialog data-ui="dialog" open data-percent style="--h--sm: 50%">d</dialog>
    </div>`);
    const height = (selector: string) =>
      Number.parseFloat(style(root.querySelector(selector)!, "block-size"));
    expect(height("[data-default]")).toBeGreaterThan(0);
    expect(height("[data-default]")).toBeLessThan(scale(40));
    expect(height("[data-scale]")).toBeCloseTo(scale(40), 1);
    expect(height("[data-length]")).toBeCloseTo(120, 1);
    expect(height("[data-percent]")).toBeGreaterThan(height("[data-default]"));
  });

  it("lays out the slots: footer in the last row, scrolling body, absolute close", () => {
    const dialog = mount(`<dialog data-ui="dialog">${PARTS}</dialog>`) as HTMLDialogElement;
    dialog.showModal();
    const slot = (name: string) => dialog.querySelector(`[data-dialog-slot='${name}']`)!;
    expect(style(slot("content"), "display")).toBe("grid");
    expect(style(slot("footer"), "grid-row-start")).toBe("3");
    expect(style(slot("body"), "overflow-y")).toBe("auto");
    expect(style(slot("close"), "position")).toBe("absolute");
    dialog.close();
  });

  it("a long body scrolls inside the dialog, which keeps its header and footer in view", () => {
    const long = PARTS.replace(">b<", '><div style="block-size: 3000px">b</div><');
    const dialog = mount(`<dialog data-ui="dialog">${long}</dialog>`) as HTMLDialogElement;
    dialog.showModal();
    const slot = (name: string) => dialog.querySelector(`[data-dialog-slot='${name}']`)!;
    expect(dialog.scrollHeight).toBeLessThanOrEqual(dialog.clientHeight + 1);
    expect(slot("body").scrollHeight).toBeGreaterThan(slot("body").clientHeight);
    const box = dialog.getBoundingClientRect();
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(slot("footer").getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 1);
    dialog.close();
  });

  it("the bleed size fills the viewport and a --w utility beats the size hook", () => {
    const root = mount(`<div>
      <dialog data-ui="dialog" data-dialog-size="bleed" data-bleed>${PARTS}</dialog>
      <dialog data-ui="dialog" data-dialog-size="bleed" data-utility style="--w: 333px">${PARTS}</dialog>
    </div>`);
    const bleed = root.querySelector("[data-bleed]") as HTMLDialogElement;
    const utility = root.querySelector("[data-utility]") as HTMLDialogElement;
    bleed.showModal();
    expect(Number.parseFloat(style(bleed, "inline-size"))).toBeCloseTo(window.innerWidth, 0);
    expect(style(bleed, "border-radius")).toBe("0px");
    bleed.close();
    utility.showModal();
    expect(style(utility, "inline-size")).toBe("333px");
    utility.close();
  });

  it("sm … 2xl follow the layout bands, capped by the viewport; full spans inside the gutters", async () => {
    // wide enough that sm … xl each fit and 2xl meets the viewport cap
    await atWidth(1440);
    const sizes = ["sm", "md", "lg", "xl", "2xl", "full"];
    const root = mount(
      `<div>${sizes.map((s) => `<dialog data-ui="dialog" data-dialog-size="${s}" data-size="${s}">${PARTS}</dialog>`).join("")}<dialog data-ui="dialog" data-default>${PARTS}</dialog></div>`,
    );
    /** A length measured from a probe, so the expectations read the same tokens. */
    const measure = (css: string) => {
      const probe = document.createElement("div");
      probe.style.cssText = `position: absolute; inline-size: ${css}`;
      document.body.append(probe);
      const px = probe.getBoundingClientRect().width;
      probe.remove();
      return px;
    };
    const width = (selector: string) => {
      const dialog = root.querySelector(selector) as HTMLDialogElement;
      dialog.showModal();
      const value = dialog.getBoundingClientRect().width;
      dialog.close();
      return value;
    };
    const room = measure("calc(100vi - var(--gutters) * 2)");
    for (const size of ["sm", "md", "lg", "xl", "2xl"]) {
      const band = Math.min(measure(`var(--layout-${size})`), room);
      expect(width(`[data-size="${size}"]`), size).toBeCloseTo(band, 0);
    }
    expect(width("[data-default]")).toBeCloseTo(width('[data-size="sm"]'), 0);
    expect(width('[data-size="full"]')).toBeCloseTo(room, 0);
    expect(width('[data-size="lg"]')).toBeGreaterThan(width('[data-size="md"]'));
  });

  // Touch emulation is a CDP session: Chromium only.
  it.skipIf(server.browser !== "chromium")(
    "below the sm band on a touch screen every dialog is full-height and its content reaches the bottom",
    async () => {
      await atWidth(below("sm"));
      await held.emulateTouch(true);
      try {
        const dialog = mount(`<dialog data-ui="dialog">${PARTS}</dialog>`) as HTMLDialogElement;
        dialog.showModal();
        const box = dialog.getBoundingClientRect();
        expect(box.width).toBeCloseTo(window.innerWidth, 0);
        expect(box.height).toBeCloseTo(window.innerHeight, 0);
        expect(style(dialog, "border-radius")).toBe("0px");
        const content = dialog.querySelector("[data-dialog-slot~='content']")!;
        // within the 1px border, transparent on a phone but still laid out
        expect(Math.abs(content.getBoundingClientRect().bottom - box.bottom)).toBeLessThan(1.5);
        dialog.close();
      } finally {
        await held.emulateTouch(false);
      }
    },
  );
});

/** What a surface looks like. Position is left out: the kit does not place a preview. */
const LOOK = [
  "display",
  "grid-template-rows",
  "color",
  "background-color",
  "border-width",
  "border-style",
  "border-color",
  "border-radius",
  "box-shadow",
  "padding",
  "opacity",
  "transform",
  "font-size",
  "inline-size",
  "overflow",
] as const;
const look = (el: Element) => Object.fromEntries(LOOK.map((name) => [name, style(el, name)]));

describe("dialog preview form", () => {
  useKit();
  useCss(`dialog, dialog::backdrop, [data-ui~="dialog"], [data-ui~="dialog-backdrop"] {
    transition: none !important;
  }`);

  it.each([
    ["dialog", ""],
    ["dialog", `data-dialog-size="lg"`],
    ["dialog", `data-dialog-size="bleed"`],
    ["dialog alert-dialog", ""],
  ])("an open preview of %s %s looks like the open dialog", async (identity, attributes) => {
    await atWidth(1200);
    const native = mount(
      `<dialog data-ui="${identity}" ${attributes}>${PARTS}</dialog>`,
    ) as HTMLDialogElement;
    native.showModal();
    const expected = look(native);
    // not the close button: the native dialog focuses it
    const parts = (el: Element) => [
      ...el.querySelectorAll("[data-dialog-slot]:not([data-dialog-slot='close'])"),
    ];
    const slots = parts(native).map(look);
    native.close();
    // a canvas the size of the viewport
    const canvas = mount(
      `<div style="--position: relative; --display: flex; inline-size: 100vw; block-size: 100vh; margin: 0">
        <div data-ui="${identity}" data-dialog-state="open" ${attributes}>${PARTS}</div>
      </div>`,
    );
    const preview = canvas.firstElementChild!;
    expect(look(preview)).toEqual(expected);
    expect(parts(preview).map(look)).toEqual(slots);
    expect(style(preview, "position")).toBe("static");
  });

  it("fills its canvas, not the viewport, at the bleed size", async () => {
    await atWidth(1200);
    const canvas = mount(
      `<div style="display: grid; inline-size: 500px; block-size: 300px">
        <div data-ui="dialog" data-dialog-state="open" data-dialog-size="bleed">${PARTS}</div>
      </div>`,
    );
    const box = canvas.firstElementChild!.getBoundingClientRect();
    expect([box.width, box.height]).toEqual([500, 300]);
  });

  it("is hidden at any state but open, and never shows a closed native element", () => {
    const root = mount(`<div>
      <div data-ui="dialog" data-dialog-state="closed" data-hidden>${PARTS}</div>
      <div data-ui="dialog" data-dialog-state="" data-empty>${PARTS}</div>
      <dialog data-ui="dialog" data-dialog-state="open" data-native>${PARTS}</dialog>
      <div popover="manual" data-ui="dialog" data-dialog-state="open" data-popover>${PARTS}</div>
    </div>`);
    const display = (selector: string) => style(root.querySelector(selector)!, "display");
    expect(display("[data-hidden]")).toBe("none");
    expect(display("[data-empty]")).toBe("none");
    expect(display("[data-native]")).toBe("none");
    expect(display("[data-popover]")).toBe("none");
    const native = root.querySelector<HTMLDialogElement>("[data-native]")!;
    expect(style(native, "opacity")).toBe("0");
    native.showModal();
    expect(style(native, "display")).toBe("grid");
    native.close();
    expect(display("[data-native]")).toBe("none");
  });

  // the values the kit gave this markup before the preview form existed (0.17.2)
  it("a plain element without the state keeps its look: visible, still, and in flow", () => {
    const root = mount(`<div style="--divide-y: 3">
      <div data-ui="dialog" data-stateless style="--mt: 0">${PARTS}</div>
      <div data-ui="dialog" data-dialog-size="bleed" data-stateless>${PARTS}</div>
      <div data-ui="dialog alert-dialog" data-stateless>${PARTS}</div>
      <p>last</p>
    </div>`);
    for (const el of root.querySelectorAll("[data-stateless]")) {
      const css = getComputedStyle(el);
      expect(
        {
          display: css.display,
          opacity: css.opacity,
          transform: css.transform,
          position: css.position,
          margin: css.margin,
          contain: css.contain,
          transition: css.transitionDuration,
          border: css.borderWidth,
        },
        el.outerHTML.slice(0, 90),
      ).toEqual({
        display: "block",
        opacity: "1",
        transform: "none",
        position: "static",
        margin: "0px",
        contain: "none",
        transition: "0s",
        border: "0px 0px 3px",
      });
    }
  });

  it("the command panel takes the dialog's preview form", () => {
    const panel = (tag: string, attributes: string) =>
      mount(
        `<div data-ui="command"><${tag} data-ui="dialog" data-command-slot="panel" ${attributes}>x</${tag}></div>`,
      ).firstElementChild as HTMLDialogElement;
    const native = panel("dialog", "");
    native.showModal();
    const { padding, boxShadow, display } = getComputedStyle(native);
    const expected = { padding, boxShadow, display };
    native.close();
    expect(getComputedStyle(panel("div", `data-dialog-state="open"`))).toMatchObject(expected);
  });

  it("the backdrop element covers its canvas under the dialog, from the backdrop hooks", () => {
    const canvas = mount(
      `<div style="--position: relative; --display: flex; inline-size: 600px; block-size: 400px; --ui-dialog-backdrop-color: rgb(1, 2, 3)">
        <div data-ui="dialog-backdrop" data-dialog-state="open"></div>
        <div data-ui="dialog" data-dialog-state="open">${PARTS}</div>
      </div>`,
    );
    const backdrop = canvas.querySelector<HTMLElement>("[data-ui='dialog-backdrop']")!;
    expect(style(backdrop, "background-color")).toBe("rgb(1, 2, 3)");
    expect(style(backdrop, "opacity")).toBe("1");
    const box = canvas.getBoundingClientRect();
    const covered = backdrop.getBoundingClientRect();
    expect([covered.width, covered.height]).toEqual([box.width, box.height]);
    const dialog = canvas.querySelector("[data-ui='dialog']")!;
    const at = dialog.getBoundingClientRect();
    const hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
    expect(dialog.contains(hit)).toBe(true);
    delete backdrop.dataset["dialogState"];
    expect(style(backdrop, "display")).toBe("none");
  });
});

describe("dialog preview form with transitions on", () => {
  useKit();

  it("fades in when the state opens and is hidden after it closes", async () => {
    const dialog = mount(`<div data-ui="dialog" data-dialog-state="closed">${PARTS}</div>`);
    // the first style pass holds transitions at 0s (`ui-first-style`)
    await settled(document.documentElement);
    dialog.dataset["dialogState"] = "open";
    await entered();
    expect(Number.parseFloat(style(dialog, "opacity"))).toBeLessThan(1);
    await settled(dialog);
    expect(style(dialog, "opacity")).toBe("1");
    dialog.dataset["dialogState"] = "closed";
    // Firefox has no transition on display, so it hides at once
    if (server.browser !== "firefox") expect(style(dialog, "display")).toBe("grid");
    await settled(dialog);
    expect(style(dialog, "display")).toBe("none");
  });
});
