"use strict";

/**
 * @fileoverview Code block: the frame leaves the author's code alone, the copy button copies
 * the code only, says so once, and reverts, and it stays hidden where copying can't work.
 */

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { frame, mount, style, tabTo, useKit } from "../../../test/browser.ts";
// registers <ui-code-block>
import { copyText } from "./code-block.ts";

const BUTTON = `<button type="button" data-ui="button" data-code-block-slot="copy">
  <span data-code-block-slot="idle">Copy</span><span data-code-block-slot="copied">Copied</span></button>`;
const block = (code = "one\ntwo\n", header = BUTTON) => `<ui-code-block style="width: 300px">
  <div data-code-block-slot="header"><span data-code-block-slot="filename">a.js</span>${header}</div>
  <pre><code>${code}</code></pre></ui-code-block>`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Replaces `navigator.clipboard` for one test. */
function stubClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

describe("code block", () => {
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
    button: root.querySelector<HTMLButtonElement>("[data-code-block-slot~='copy']")!,
    idle: root.querySelector("[data-code-block-slot~='idle']")!,
    done: root.querySelector("[data-code-block-slot~='copied']")!,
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
    expect(root.getAttribute("data-code-block-state")).toBe("ready copied");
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
    expect(root.getAttribute("data-code-block-state"), "restarted").toBe("ready copied");
    await wait(1100);
    expect(root.getAttribute("data-code-block-state")).toBe("ready");
    expect(status.textContent).toBe("");
    expect(announcements).toBe(1);
    observer.disconnect();
  });

  it("changes nothing when the browser refuses", async () => {
    stubClipboard({ writeText: () => Promise.reject(new Error("denied")) });
    const root = mount(block());
    parts(root).button.click();
    await frame();
    expect(root.getAttribute("data-code-block-state")).toBe("ready");
    expect(parts(root).status.textContent).toBe("");
  });

  it("hides the button without a clipboard, and in the attribute form", () => {
    stubClipboard(undefined);
    const root = mount(block());
    expect(style(parts(root).button, "display")).toBe("none");
    stubClipboard({ writeText: () => Promise.resolve() });
    const attribute = mount(
      block()
        .replace("<ui-code-block", '<div data-ui="code-block"')
        .replace("ui-code-block>", "div>"),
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
    expect(root.hasAttribute("data-code-block-state")).toBe(false);
    document.body.append(root);
    expect(root.querySelectorAll("[role='status']").length).toBe(1);
    parts(root).button.click();
    finish();
    await frame();
    expect(root.getAttribute("data-code-block-state")).toBe("ready copied");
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
});
