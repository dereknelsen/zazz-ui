"use strict";

/**
 * @fileoverview Embed: the ratio, the cover that loads the iframe on a plain press and stays a
 * link for every other one, the schemes it refuses, the plain frame, and the video controls.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { mount, style, tabTo, useKit } from "../../../test/browser.ts";
// registers <ui-embed>
import { embedUrl, formatTime } from "./embed.ts";
import example from "./embed.html?raw";
import videoExample from "./embed-video.html?raw";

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

  it("its cover example loads nothing from the provider and links to the same video", () => {
    const { cover, frame } = parts(mount(example));
    expect(frame.hasAttribute("src")).toBe(false);
    expect(frame.title).not.toBe("");
    const address = new URL(frame.dataset.embedSrc!);
    // it loads after a press, so one press plays
    expect(address.searchParams.get("autoplay")).toBe("1");
    expect(frame.allow).toContain("autoplay");
    expect(cover.search).toContain(address.pathname.split("/").at(-1)!);
    for (const img of document.querySelectorAll("img"))
      expect(new URL(img.src).hostname).not.toMatch(/youtube|ytimg/);
  });

  it("centers the cover's icon and sets the caption on the bottom edge", () => {
    const root = mount(example);
    const box = root.getBoundingClientRect();
    const icon = root.querySelector("[data-embed-slot='icon']")!.getBoundingClientRect();
    const caption = root.querySelector("[data-embed-slot='caption']")!.getBoundingClientRect();
    expect(icon.width).toBeCloseTo(icon.height, 0);
    expect(icon.x + icon.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
    expect(icon.y + icon.height / 2).toBeCloseTo(box.y + box.height / 2, 0);
    expect(caption.bottom).toBeCloseTo(box.bottom, 0);
    expect(caption.width).toBeCloseTo(box.width, 0);
  });
});

describe("embed around a video", () => {
  useKit();
  // no network: the media state is what the script reads, so the tests set it
  const player = (attrs = "", tag = "ui-embed") =>
    mount(
      videoExample
        .replace(/\s(src|poster)="[^"]*"/g, "")
        .replace("<video", `<video ${attrs}`)
        .replace("<ui-embed", tag === "ui-embed" ? "<ui-embed" : `<${tag} data-ui="embed"`)
        .replace("</ui-embed", `</${tag}`),
    );
  const get = <T extends HTMLElement = HTMLElement>(root: HTMLElement, name: string) =>
    root.querySelector<T>(`[data-embed-slot~="${name}"]`)!;
  const fake = (root: HTMLElement, duration = 100) => {
    const video = root.querySelector("video")!;
    const state = { paused: true, at: 0 };
    Object.defineProperties(video, {
      paused: { get: () => state.paused },
      duration: { get: () => duration },
      currentTime: {
        get: () => state.at,
        set: (value: number) => {
          state.at = value;
          video.dispatchEvent(new Event("timeupdate"));
        },
      },
    });
    video.play = () => {
      state.paused = false;
      video.dispatchEvent(new Event("play"));
      return Promise.resolve();
    };
    video.pause = () => {
      state.paused = true;
      video.dispatchEvent(new Event("pause"));
    };
    video.dispatchEvent(new Event("durationchange"));
    return video;
  };
  const state = (root: HTMLElement) => root.getAttribute("data-embed-state");

  it("formats times", () => {
    expect([0, 9.9, 65, 3600, 3725].map(formatTime)).toEqual([
      "0:00",
      "0:09",
      "1:05",
      "1:00:00",
      "1:02:05",
    ]);
    expect([Number.NaN, Infinity, -4].map(formatTime)).toEqual(["0:00", "0:00", "0:00"]);
  });

  it("swaps the browser's controls for the slot, and leaves them in the attribute form", () => {
    const root = player();
    expect(root.querySelector("video")!.controls).toBe(false);
    expect(style(get(root, "controls"), "display")).toBe("flex");
    const plain = player("", "div");
    expect(plain.querySelector("video")!.controls).toBe(true);
    expect(style(get(plain, "controls"), "display")).toBe("none");
  });

  it("plays and pauses from the button and the picture, and shows one icon of the pair", () => {
    const root = player();
    const video = fake(root);
    expect(state(root)).toBe("paused");
    expect(style(get(root, "paused"), "display")).not.toBe("none");
    expect(style(get(root, "playing"), "display")).toBe("none");
    get(root, "play").click();
    expect(state(root)).toBe("playing");
    expect(style(get(root, "paused"), "display")).toBe("none");
    expect(style(get(root, "playing"), "display")).not.toBe("none");
    video.click();
    expect(state(root)).toBe("paused");
  });

  it("draws every icon in the bar at one size", () => {
    const root = player();
    const widths = [...root.querySelectorAll("[data-embed-slot='controls'] svg")]
      .map((svg) => svg.getBoundingClientRect().width)
      .filter((width) => width > 0);
    expect(widths.length).toBeGreaterThan(2);
    expect(new Set(widths).size).toBe(1);
  });

  it("insets every control's corners from the bar's, at the default and at an override", () => {
    for (const override of ["", "--ui-embed-controls-radius: 20px; --ui-embed-controls-p: 6px"]) {
      const root = player();
      root.style.cssText += override;
      const bar = get(root, "controls");
      const inner =
        parseFloat(style(bar, "border-top-left-radius")) - parseFloat(style(bar, "padding-top"));
      expect(inner).toBeGreaterThan(0);
      const controls = bar.querySelectorAll<HTMLElement>("[data-ui='button'], [data-ui='toggle']");
      expect(controls.length).toBe(5);
      for (const el of controls) {
        expect(parseFloat(style(el, "border-top-left-radius")), el.dataset.embedSlot).toBeCloseTo(
          inner,
          1,
        );
        if (el.hidden || style(el, "display") === "none") continue;
        const { width, height } = el.getBoundingClientRect();
        expect(width, el.dataset.embedSlot).toBeCloseTo(height, 1);
      }
    }
  });

  it("mutes from the toggle, follows the video, and turns a zero volume back up", async () => {
    const root = player();
    const video = root.querySelector("video")!;
    const input = get(root, "mute").querySelector("input")!;
    get(root, "mute").click();
    expect([input.checked, video.muted]).toEqual([true, true]);
    await expect.poll(() => state(root)).toBe("paused muted");
    video.muted = false;
    await expect.poll(() => input.checked).toBe(false);
    video.volume = 0;
    await expect.poll(() => input.checked).toBe(true);
    get(root, "mute").click();
    expect([video.muted, video.volume]).toEqual([false, 1]);
  });

  it("seeks from the bar, five seconds an arrow key, and says where it is", () => {
    const root = player();
    const video = fake(root);
    const seek = get<HTMLInputElement>(root, "seek");
    expect(seek.max).toBe("100");
    seek.value = "65";
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    expect(video.currentTime).toBe(65);
    expect(get(root, "time").textContent).toBe("1:05");
    expect(get(root, "remaining").textContent).toBe("-0:35");
    expect(seek.getAttribute("aria-valuetext")).toBe("1:05 of 1:40");
    const press = (key: string) =>
      seek.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    press("ArrowRight");
    expect(video.currentTime).toBe(70);
    press("ArrowLeft");
    press("ArrowLeft");
    expect(video.currentTime).toBe(60);
    video.currentTime = 98;
    press("ArrowRight");
    expect(video.currentTime).toBe(100);
  });

  it("hides captions without a track, and turns a track on and off", async () => {
    const root = player();
    const captions = get(root, "captions");
    expect(captions.hidden).toBe(true);
    expect(style(captions, "display")).toBe("none");
    const track = root.querySelector("video")!.addTextTrack("captions", "English", "en");
    await expect.poll(() => captions.hidden).toBe(false);
    track.mode = "disabled";
    captions.click();
    expect(track.mode).toBe("showing");
    await expect.poll(() => captions.querySelector("input")!.checked).toBe(true);
    captions.click();
    expect(track.mode).toBe("disabled");
  });

  it("fades the bar while it plays untouched, and brings it back on a move", async () => {
    const root = player();
    fake(root);
    get(root, "play").click();
    await expect.poll(() => state(root), { timeout: 4000 }).toBe("playing idle");
    expect(style(get(root, "controls"), "pointer-events")).toBe("none");
    root.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    expect(state(root)).toBe("playing");
  });

  it("answers a press once after removal and re-insertion", () => {
    const root = player();
    fake(root);
    root.remove();
    document.body.append(root);
    get(root, "play").click();
    expect(state(root)).toBe("playing");
  });
});
