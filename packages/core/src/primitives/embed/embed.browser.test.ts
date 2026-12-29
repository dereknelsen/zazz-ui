"use strict";

/**
 * @fileoverview Embed: the ratio, the cover that loads the iframe on a plain press and stays a
 * link for every other one, the schemes it refuses, and the plain frame.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { mount, style, tabTo, useKit } from "../../../test/browser.ts";
// registers <ui-embed>
import { embedUrl } from "./embed.ts";
import example from "./embed.html?raw";

const SRC = "/blank-embed";
const embed = (src = SRC, attrs = "") => `<ui-embed style="width: 320px" ${attrs}>
  <a data-embed-slot="cover" href="#content"><span>Play</span></a>
  <iframe data-embed-src="${src}" title="Demo"></iframe></ui-embed>`;

describe("embed", () => {
  useKit();
  /** Whether the last click was left to the browser; the page itself never navigates. */
  let followed = false;
  beforeEach(() => {
    followed = false;
  });
  const click = (el: Element, init: MouseEventInit = {}) => {
    document.addEventListener(
      "click",
      (event) => {
        followed = !event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
  };
  const parts = (root: HTMLElement) => ({
    cover: root.querySelector<HTMLAnchorElement>("[data-embed-slot~='cover']")!,
    frame: root.querySelector("iframe")!,
  });

  it("holds 16 / 9, and yields to the hook and to --aspect", () => {
    const height = (html: string) => mount(html).getBoundingClientRect().height;
    expect(height(embed())).toBeCloseTo(180, 0);
    expect(height(embed().replace("320px", "320px; --ui-embed-aspect: 1"))).toBeCloseTo(320, 0);
    expect(height(embed().replace("320px", "320px; --aspect: 4 / 3"))).toBeCloseTo(240, 0);
  });

  it("loads nothing until the cover is pressed, then loads, hides it, and moves focus", () => {
    const root = mount(embed());
    const { cover, frame } = parts(root);
    expect(frame.hasAttribute("src")).toBe(false);
    expect(style(frame, "visibility")).toBe("hidden");
    cover.focus();
    click(cover.firstElementChild!);
    expect(followed).toBe(false);
    expect(frame.src).toBe(new URL(SRC, document.baseURI).href);
    expect(root.getAttribute("data-embed-state")).toBe("loaded");
    expect(style(cover, "display")).toBe("none");
    expect(style(frame, "visibility")).toBe("visible");
    expect(document.activeElement).toBe(frame);
    expect(frame.getBoundingClientRect().width).toBeCloseTo(320, 0);
  });

  it("leaves a modified or middle press to the link", () => {
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      const { cover, frame } = parts(mount(embed()));
      click(cover, init);
      expect(followed, JSON.stringify(init)).toBe(true);
      expect(frame.hasAttribute("src")).toBe(false);
    }
  });

  it("refuses every scheme but http and https, and leaves the cover a link", () => {
    const base = "https://example.com/page/";
    expect(embedUrl("https://a.test/x", base)).toBe("https://a.test/x");
    expect(embedUrl("//a.test/x", base)).toBe("https://a.test/x");
    expect(embedUrl("../x", base)).toBe("https://example.com/x");
    for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,x", "", null])
      expect(embedUrl(bad, base), String(bad)).toBeNull();
    const { cover, frame } = parts(mount(embed("javascript:void 0")));
    click(cover);
    expect(followed).toBe(true);
    expect(frame.hasAttribute("src")).toBe(false);
  });

  it("is a plain link in the attribute form, and only a frame around an ordinary iframe", () => {
    const attribute = mount(
      embed().replace("<ui-embed", '<div data-ui="embed"').replace("ui-embed>", "div>"),
    );
    click(parts(attribute).cover);
    expect(followed).toBe(true);
    const plain = mount(
      `<ui-embed style="width: 320px"><iframe srcdoc="hi" title="Demo"></iframe></ui-embed>`,
    );
    const frame = plain.querySelector("iframe")!;
    expect(style(frame, "visibility")).toBe("visible");
    expect(style(frame, "border-top-width")).toBe("0px");
    expect(frame.getBoundingClientRect().height).toBeCloseTo(180, 0);
  });

  it("shows keyboard focus on the cover, inside the frame", async () => {
    const { cover } = parts(mount(embed()));
    expect(style(cover, "outline-width"), "forced colors would paint it").toBe("0px");
    await tabTo(cover);
    expect(style(cover, "outline-width")).not.toBe("0px");
    expect(style(cover, "box-shadow", "::after")).toContain("inset");
    expect(style(cover, "--_ring-width")).not.toBe("0px");
  });

  it("works after removal and re-insertion", () => {
    const root = mount(embed());
    root.remove();
    document.body.append(root);
    click(parts(root).cover);
    expect(root.getAttribute("data-embed-state")).toBe("loaded");
  });

  it("its example loads nothing and links to the same video", () => {
    const { cover, frame } = parts(mount(example));
    expect(frame.hasAttribute("src")).toBe(false);
    expect(frame.title).not.toBe("");
    expect(frame.dataset.embedSrc).not.toContain("autoplay");
    expect(document.querySelectorAll("img, video").length).toBe(0);
    expect(cover.search).toContain(frame.dataset.embedSrc!.split("/").at(-1)!);
  });
});
