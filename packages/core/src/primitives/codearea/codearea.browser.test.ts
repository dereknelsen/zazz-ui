"use strict";

/**
 * @fileoverview Codearea: the frame leaves the author's code alone, the copy button copies
 * the code only, says so once, and reverts, and it stays hidden where copying can't work.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { frame, mount, style, tabTo, useKit } from "../../../test/browser.ts";
// registers <ui-codearea>
import { copyText } from "./codearea.ts";

const BUTTON = `<button type="button" data-ui="button" data-codearea-slot="copy">
  <span data-codearea-slot="idle">Copy</span><span data-codearea-slot="copied">Copied</span></button>`;
const block = (code = "one\ntwo\n", header = BUTTON) => `<ui-codearea style="width: 300px">
  <div data-codearea-slot="header"><span data-codearea-slot="filename">a.js</span>${header}</div>
  <pre><code>${code}</code></pre></ui-codearea>`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Replaces `navigator.clipboard` for one test. */
function stubClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

describe("codearea", () => {
  useKit();
  let copied: string[] = [];
  beforeEach(() => {
    copied = [];
    stubClipboard({
      writeText: (text: string) => {
        copied.push(text);
        return Promise.resolve();
      },
    });
  });
  afterEach(() => {
    document.body.innerHTML = "";
    delete (navigator as { clipboard?: unknown }).clipboard;
  });

  const parts = (root: HTMLElement) => ({
    button: root.querySelector<HTMLButtonElement>("[data-codearea-slot~='copy']")!,
    idle: root.querySelector("[data-codearea-slot~='idle']")!,
    done: root.querySelector("[data-codearea-slot~='copied']")!,
    status: root.querySelector("[role='status']")!,
  });

  it("drops one trailing line break and nothing else", () => {
    expect(copyText("a\n\nb\n")).toBe("a\n\nb");
    expect(copyText("  a\r\n")).toBe("  a");
    expect(copyText("a\n\n")).toBe("a\n");
  });

  it("copies the code without the header, announces it once, and reverts", async () => {
    const root = mount(block());
    const { button, idle, done, status } = parts(root);
    expect(style(done, "display")).toBe("none");
    expect(status.textContent).toBe("");
    let announcements = 0;
    const observer = new MutationObserver(() => {
      if (status.textContent) announcements++;
    });
    observer.observe(status, { childList: true });
    button.click();
    await frame();
    expect(copied).toEqual(["one\ntwo"]);
    expect(root.getAttribute("data-codearea-state")).toBe("ready copied");
    expect(style(done, "display")).not.toBe("none");
    expect(idle.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect(status.textContent).toBe("Copied");
    // the name stays the action's: the words are hidden from it and read by the live region
    expect(done.getAttribute("aria-hidden")).toBe("true");
    expect(style(idle, "display")).not.toBe("none");

    await wait(1200);
    button.click();
    await wait(1200);
    expect(copied.length).toBe(2);
    expect(root.getAttribute("data-codearea-state"), "restarted").toBe("ready copied");
    await wait(1100);
    expect(root.getAttribute("data-codearea-state")).toBe("ready");
    expect(status.textContent).toBe("");
    expect(announcements).toBe(1);
    observer.disconnect();
  });

  it("changes nothing when the browser refuses", async () => {
    stubClipboard({ writeText: () => Promise.reject(new Error("denied")) });
    const root = mount(block());
    parts(root).button.click();
    await frame();
    expect(root.getAttribute("data-codearea-state")).toBe("ready");
    expect(parts(root).status.textContent).toBe("");
  });

  it("hides the button without a clipboard, and in the attribute form", () => {
    stubClipboard(undefined);
    const root = mount(block());
    expect(style(parts(root).button, "display")).toBe("none");
    stubClipboard({ writeText: () => Promise.resolve() });
    const attribute = mount(
      block().replace("<ui-codearea", '<div data-ui="codearea"').replace("ui-codearea>", "div>"),
    );
    expect(style(parts(attribute).button, "display")).toBe("none");
    expect(style(attribute, "border-top-width")).toBe("1px");
  });

  it("survives removal in the middle of a copy, and works again when put back", async () => {
    let finish = () => {};
    stubClipboard({ writeText: () => new Promise<void>((resolve) => (finish = resolve)) });
    const root = mount(block());
    parts(root).button.click();
    root.remove();
    finish();
    await frame();
    expect(root.hasAttribute("data-codearea-state")).toBe(false);
    document.body.append(root);
    expect(root.querySelectorAll("[role='status']").length).toBe(1);
    parts(root).button.click();
    finish();
    await frame();
    expect(root.getAttribute("data-codearea-state")).toBe("ready copied");
  });

  it("gives a pre a tab stop only while it scrolls, whenever its code arrives", async () => {
    const root = mount(block("short"));
    const pre = root.querySelector("pre")!;
    await frame();
    expect(pre.hasAttribute("tabindex")).toBe(false);
    pre.innerHTML = `<code><span style="color: red">${"long ".repeat(60)}</span></code>`;
    await frame();
    await frame();
    expect(pre.getAttribute("tabindex")).toBe("0");
    expect(root.scrollWidth, "the block itself never scrolls").toBeLessThanOrEqual(300);
    pre.innerHTML = "<code>short</code>";
    await frame();
    await frame();
    expect(pre.hasAttribute("tabindex")).toBe(false);
    const own = mount(block("short").replace("<pre>", '<pre tabindex="-1">'));
    await frame();
    expect(own.querySelector("pre")!.getAttribute("tabindex")).toBe("-1");
  });

  it("shows keyboard focus on a pre that scrolls, and no outline at rest", async () => {
    const root = mount(block("long ".repeat(60)));
    root.querySelector("button")?.remove();
    const pre = root.querySelector("pre")!;
    await frame();
    await frame();
    expect(style(pre, "outline-width"), "forced colors would paint it").toBe("0px");
    await tabTo(pre);
    expect(style(pre, "outline-width")).not.toBe("0px");
    expect(style(pre, "--_ring-width")).not.toBe("0px");
  });

  it("keeps a highlighter's colors, undoes the inline code chip, and stays left to right", () => {
    const root = mount(
      `<div dir="rtl">${block('<span style="color: rgb(1, 2, 3)">x</span>').replace(
        "<pre>",
        '<pre style="background-color: rgb(4, 5, 6); color: rgb(7, 8, 9)">',
      )}</div>`,
    );
    const pre = root.querySelector("pre")!;
    const code = root.querySelector("code")!;
    expect(style(pre, "background-color")).toBe("rgb(4, 5, 6)");
    expect(style(code, "color")).toBe("rgb(7, 8, 9)");
    expect(style(code, "background-color")).toBe("rgba(0, 0, 0, 0)");
    expect(style(code, "white-space")).toBe("pre");
    expect(style(root.querySelector("span[style]")!, "color")).toBe("rgb(1, 2, 3)");
    expect(style(pre, "direction")).toBe("ltr");
  });

  const AREA = `<ui-codearea data-codearea-variant="textarea" style="width: 300px">
    <textarea data-ui="textarea">${"long ".repeat(60)}</textarea></ui-codearea>`;

  it("never outgrows its container, in a centered grid too", () => {
    for (const html of [block("long ".repeat(200)).replace("width: 300px", ""), AREA]) {
      const stage = mount(`<div style="display: grid; place-items: center; width: 320px">
        ${html}</div>`);
      const area = stage.querySelector("ui-codearea")!;
      expect(area.getBoundingClientRect().width).toBeLessThanOrEqual(320);
      expect(area.getBoundingClientRect().left).toBeGreaterThanOrEqual(
        stage.getBoundingClientRect().left,
      );
    }
  });

  it("puts a copy button with no header at the top end, clear of the code", () => {
    const root = mount(
      `<ui-codearea style="width: 300px"><pre><code>${"long ".repeat(60)}</code></pre>${BUTTON}</ui-codearea>`,
    );
    const [box, pre, button] = [
      root,
      root.querySelector("pre")!,
      root.querySelector("button")!,
    ].map((el) => el.getBoundingClientRect());
    expect(button!.left).toBeGreaterThanOrEqual(pre!.right);
    expect(button!.right).toBeLessThanOrEqual(box!.right);
    expect(Math.abs(button!.top - pre!.top)).toBeLessThan(16);
  });

  it("announces an icon's label when the copied slot has no text", async () => {
    const icon = (name: string) => `<svg role="img" aria-label="${name}"></svg>`;
    const root = mount(
      block(
        "one",
        BUTTON.replace(">Copy<", `>${icon("Copy")}<`).replace(">Copied<", `>${icon("Done")}<`),
      ),
    );
    parts(root).button.click();
    await frame();
    expect(parts(root).status.textContent).toBe("Done");
  });

  it("edits in the textarea's own field, in monospace, on lines that don't wrap", async () => {
    const root = mount(AREA);
    const area = root.querySelector("textarea")!;
    const plain = mount(`<textarea data-ui="textarea"></textarea>`);
    const border = style(plain, "border-top-color");
    document.body.replaceChildren(root);
    expect(style(root, "border-top-width"), "one frame, the field's").toBe("0px");
    expect(style(area, "border-top-color")).toBe(border);
    expect(style(area, "white-space")).toBe("pre");
    expect(area.scrollWidth).toBeGreaterThan(area.clientWidth);
    expect(style(area, "font-family")).toMatch(/^"?Geist Mono Highlight"?, .*monospace$/);
    await tabTo(area);
    expect(style(area, "outline-width")).not.toBe("0px");
  });

  it("copies the current value of a textarea", async () => {
    const root = mount(AREA.replace("</textarea>", `</textarea>${BUTTON}`));
    root.querySelector("textarea")!.value = "typed\n";
    parts(root).button.click();
    await frame();
    expect(copied).toEqual(["typed"]);
  });

  const settings = (attributes = "", css = "") => {
    const root = mount(
      `<ui-codearea ${attributes} style="${css}"><pre><code>x</code></pre></ui-codearea>`,
    );
    const code = root.querySelector("code")!;
    return {
      family: style(code, "font-family"),
      axes: style(code, "font-variation-settings"),
      palette: style(code, "font-palette"),
    };
  };

  it("themes the highlight font, mono by default", () => {
    const numbers = {
      "": 6,
      mono: 6,
      vercel: 1,
      dracula: 2,
      "one-dark": 3,
      monokai: 4,
      "tokyo-night": 5,
    };
    for (const [theme, number] of Object.entries(numbers)) {
      const { family, axes } = settings(theme && `data-codearea-theme="${theme}"`);
      expect(axes, theme).toMatch(new RegExp(`"THME" ${number}\\b`));
      expect(axes, theme).toContain('"DPTH" 100');
      expect(family, theme).toContain("Geist Mono Highlight");
    }
    expect(settings('data-codearea-theme="off"').family).not.toContain("Geist Mono Highlight");
    expect(settings("", "--ui-codearea-font-theme: 2").axes).toMatch(/"THME" 2\b/);
  });

  it("leaves the page's own font settings alone when off", () => {
    const root = mount(
      `<div style="font-variation-settings: 'MONO' 100">${block().replace("<ui-codearea", '<ui-codearea data-codearea-theme="off"')}</div>`,
    );
    expect(style(root.querySelector("code")!, "font-variation-settings")).toBe('"MONO" 100');
  });

  it("sizes an icon in the copy button's slots", () => {
    const root = mount(block("one", BUTTON.replace(">Copy<", "><svg></svg><")));
    const { width, height } = root.querySelector("svg")!.getBoundingClientRect();
    expect(width).toBeGreaterThan(8);
    expect(height).toBeCloseTo(width, 2);
  });

  it("takes another highlight font through the hooks", () => {
    const other = settings(
      "",
      "--ui-codearea-font-family: Chroma; --ui-codearea-font-variation-settings: normal; --ui-codearea-font-palette: normal",
    );
    expect(other).toEqual({ family: "Chroma", axes: "normal", palette: "normal" });
  });

  it("follows the theme scopes with the font's palette", () => {
    const palette = (theme: string) => {
      const root = mount(
        `<div data-theme="light"><div data-theme="${theme}">${block()}</div></div>`,
      );
      return style(root.querySelector("pre")!, "font-palette");
    };
    expect(palette("dark")).toBe("dark");
    expect(palette("light")).toBe("light");
  });

  it("resets what would break the font's substitutions", () => {
    const root = mount(
      `<div style="letter-spacing: 1px; font-variant-ligatures: none">${block()}</div>`,
    );
    const code = root.querySelector("code")!;
    expect(["0px", "normal"]).toContain(style(code, "letter-spacing"));
    expect(style(code, "font-variant-ligatures")).toBe("normal");
  });
});
