"use strict";

/**
 * @fileoverview The stepper without `stepper.ts`, which only the last test loads. While it is on
 * its way only the current panel shows, or the one a step link names. With JavaScript off the whole
 * form does. When the script arrives, nothing on the page moves.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { kitCss, mount, style, useKit } from "../../../test/browser.ts";

const COUNT = 4;

const wizard = (current: number, inline = false): string => {
  const panel = (i: number) => `<section id="p${i}" data-stepper-slot="panel"
    style="--display: grid; --h: ${100 + i * 30}px" aria-label="${i}"></section>`;
  const steps = Array.from(
    { length: COUNT },
    (
      _,
      i,
    ) => `<li><a data-stepper-slot="trigger" href="#p${i}" ${i === current ? `aria-current="step"` : ""}>
      <span data-stepper-slot="marker"></span><span data-stepper-slot="title">${i}</span></a>${inline ? panel(i) : ""}</li>`,
  );
  const panels = Array.from({ length: COUNT }, (_, i) => panel(i));
  return `<ui-stepper role="group" aria-label="Test" ${inline ? `data-stepper-orientation="vertical"` : ""}>
    <ol data-stepper-slot="list" role="list">${steps.join("")}</ol>${inline ? "" : panels.join("")}
    <div><button type="button" data-ui="button" data-stepper-slot="previous">Back</button>
    <button type="button" data-ui="button" data-stepper-slot="next">Next</button>
    <button type="submit" data-ui="button" data-stepper-slot="submit">Send</button></div></ui-stepper>`;
};

const shown = (root: ParentNode, name: string) =>
  [...root.querySelectorAll<HTMLElement>(`[data-stepper-slot="${name}"]`)].flatMap((el, i) =>
    el.checkVisibility({ visibilityProperty: true }) ? [i] : [],
  );
const buttons = (root: ParentNode) =>
  ["previous", "next", "submit"].filter((name) => shown(root, name).length > 0);

describe("while the script is on its way", () => {
  useKit();
  afterEach(() => history.replaceState(null, "", location.pathname + location.search));

  it.each([false, true])("shows the current step's panel and buttons (inline: %s)", (inline) => {
    const first = mount(wizard(0, inline));
    expect(shown(first, "panel")).toEqual([0]);
    expect(buttons(first)).toEqual(["next"]);
    // Back keeps its place
    expect(style(first.querySelector(`[data-stepper-slot="previous"]`)!, "display")).not.toBe(
      "none",
    );
    const third = mount(wizard(2, inline));
    expect(shown(third, "panel")).toEqual([2]);
    expect(buttons(third)).toEqual(["previous", "next"]);
    const last = mount(wizard(3, inline));
    expect(shown(last, "panel")).toEqual([3]);
    expect(buttons(last)).toEqual(["previous", "submit"]);
  });

  it("shows every panel when no step is current", () => {
    const root = mount(wizard(-1));
    expect(shown(root, "panel")).toEqual([0, 1, 2, 3]);
  });

  it("pairs up to 12 panels with their steps", () => {
    const n = 12;
    const items = Array.from({ length: n }, (_, i) => i);
    const root = mount(
      `<ui-stepper><ol data-stepper-slot="list">${items
        .map((i) => `<li><a data-stepper-slot="trigger" href="#q${i}"></a></li>`)
        .join("")}</ol>${items
        .map((i) => `<section id="q${i}" data-stepper-slot="panel">${i}</section>`)
        .join("")}</ui-stepper>`,
    );
    const triggers = root.querySelectorAll("a");
    for (const i of items) {
      triggers[i]!.setAttribute("aria-current", "step");
      expect(shown(root, "panel")).toEqual([i]);
      triggers[i]!.removeAttribute("aria-current");
    }
  });

  it.each([false, true])(
    "a step link opens its panel, with submit beside it (inline: %s)",
    async (inline) => {
      const root = mount(wizard(0, inline));
      root.querySelector<HTMLElement>("a[href='#p2']")!.click();
      await expect.poll(() => shown(root, "panel")).toEqual([2]);
      expect(buttons(root)).toContain("submit");
      expect(buttons(root)).not.toContain("next");
    },
  );
});

describe("with JavaScript off", () => {
  const css = kitCss();
  let host: HTMLIFrameElement | undefined;
  afterEach(() => host?.remove());

  it.each([false, true])("is one long form with a submit button (inline: %s)", async (inline) => {
    host = document.createElement("iframe");
    host.setAttribute("sandbox", "allow-same-origin");
    host.style.cssText = "inline-size: 900px; block-size: 900px";
    host.srcdoc = `<!doctype html><html><head><style>${css}</style></head><body>${wizard(1, inline)}</body></html>`;
    const loaded = new Promise((done) => host!.addEventListener("load", done));
    document.body.append(host);
    await loaded;
    const doc = host.contentDocument!;
    expect(doc.defaultView!.matchMedia("(scripting: none)").matches).toBe(true);
    expect(shown(doc, "panel")).toEqual([0, 1, 2, 3]);
    expect(buttons(doc)).toEqual(["submit"]);
  });
});

describe("when the script arrives", () => {
  useKit();

  it("nothing on the page moves", async () => {
    expect(customElements.get("ui-stepper")).toBeUndefined();
    const page = mount(`<div>${wizard(0)}${wizard(2)}${wizard(1, true)}</div>`);
    const roots = [...page.querySelectorAll("ui-stepper")];
    const seen = () => [
      document.documentElement.scrollHeight,
      ...[...page.querySelectorAll("*")].map((el) => JSON.stringify(el.getBoundingClientRect())),
      ...roots.map((root) => [shown(root, "panel"), buttons(root)].join()),
    ];
    const before = seen();
    await import("./stepper.ts");
    expect(roots.every((root) => root.matches(":defined"))).toBe(true);
    expect(seen()).toEqual(before);
  });
});
