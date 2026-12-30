"use strict";

/**
 * @fileoverview Carousel: `data-carousel-slot` parts lay out the track in tag
 * and attribute form, a dual-mode `--gap` utility on the container spaces the
 * slides, only identified roots initialize, and autoplay follows the kit's
 * interaction rules. The engine itself (drag, loop, RTL, vertical, thumbnails,
 * auto-scroll) is covered in base/carousel-scroll.browser.test.ts.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { Carousel } from "../../base/carousel.ts";
// registers <ui-carousel>
import "./carousel.ts";
import "../../base/dialog-lifecycle.ts";
import { at, atWidth, below, frame, mount, scale, style, useKit } from "../../../test/browser.ts";
import { drag } from "../../../test/pointer.ts";

const TRACK = (attrs = "") => `<div data-carousel-slot="viewport">
    <div data-carousel-slot="container" ${attrs}><div data-carousel-slot="slide">1</div><div data-carousel-slot="slide">2</div></div>
  </div>`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("carousel", () => {
  useKit();
  afterEach(() => {
    for (const root of document.querySelectorAll(":is(ui-carousel, [data-ui~='carousel'])")) {
      root._carouselController?.abort();
    }
  });

  it("lays out the track in tag and attribute form and takes a --gap utility", () => {
    const root = mount(`<div>
      <ui-carousel data-tag>${TRACK()}</ui-carousel>
      <div data-ui="carousel" data-attr>${TRACK()}</div>
      <ui-carousel data-utility>${TRACK('style="--gap: 4"')}</ui-carousel>
    </div>`);
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const viewport = root.querySelector(`${selector} [data-carousel-slot='viewport']`)!;
      const container = root.querySelector(`${selector} [data-carousel-slot='container']`)!;
      expect(style(viewport, "overflow-x"), selector).toBe("auto");
      expect(style(viewport, "scroll-snap-type"), selector).toBe("x mandatory");
      expect(style(container, "display"), selector).toBe("flex");
      const slide = root.querySelector(`${selector} [data-carousel-slot='slide']`)!;
      expect(style(slide, "flex-shrink"), selector).toBe("0");
      expect(style(slide, "scroll-snap-align"), selector).toBe("start");
    }
    expect(
      Number.parseFloat(
        style(root.querySelector("[data-utility] [data-carousel-slot='container']")!, "column-gap"),
      ),
    ).toBeCloseTo(scale(4), 1);
  });

  it.each(["div", "ui-carousel"])("a carousel in a %s keeps out of a nested one's parts", (tag) => {
    const track = TRACK('style="inline-size: 200%"');
    const buttons = `<button data-carousel-slot="next">n</button>
      <div data-carousel-slot="dots"><button data-carousel-slot="dot"></button></div>`;
    // the nested one comes first, so a search of the whole subtree finds its parts first
    const root = mount(`<div style="width: 300px"><${tag} data-ui="carousel" data-outer>
      <div data-ui="carousel" data-inner>${track}${buttons}</div>${track}${buttons}
    </${tag}></div>`);
    Carousel.init(root);
    const [outer, inner] = ["outer", "inner"].map((name) => root.querySelector(`[data-${name}]`)!);
    expect(inner!._carousel, "the nested one starts").toBeTruthy();
    const next = (el: Element) =>
      el.querySelector<HTMLElement>(":scope > [data-carousel-slot='next']")!;
    let steps = 0;
    outer!.addEventListener("zazz:carousel-select", (event) => {
      if (event.target === outer) steps++;
    });
    next(inner!).click();
    expect(steps, "its button leaves the outer one alone").toBe(0);
    next(outer!).click();
    expect(steps).toBe(1);
    for (const el of [outer!, inner!]) {
      expect(el.querySelectorAll(":scope > [data-carousel-slot='dots'] > *").length).toBe(2);
    }
  });

  describe("slides in view", () => {
    const track = (n: number, container = "", slide = "") =>
      `<div data-carousel-slot="viewport"><div data-carousel-slot="container" ${container}>${Array.from(
        { length: n },
        () => `<div data-carousel-slot="slide" ${slide}>x</div>`,
      ).join("")}</div></div>`;
    const width = (el: Element) => el.getBoundingClientRect().width;
    const slideOf = (el: Element) => el.querySelector("[data-carousel-slot='slide']")!;

    it("fills the viewport with one slide, with space before the next", () => {
      const root = mount(`<div style="width: 600px">
        <ui-carousel>${track(3)}</ui-carousel>
        <ui-carousel style="--ui-carousel-gap: 20px">${track(3)}</ui-carousel>
        <ui-carousel style="--ui-carousel-gap: 0px">${track(3)}</ui-carousel>
      </div>`);
      const [plain, gap, none] = root.querySelectorAll("ui-carousel");
      const space = (el: Element) => {
        const [a, b] = el.querySelectorAll("[data-carousel-slot='slide']");
        return b!.getBoundingClientRect().left - a!.getBoundingClientRect().right;
      };
      expect(space(plain!)).toBeGreaterThan(5);
      expect(space(gap!)).toBeCloseTo(20, 1);
      expect(space(none!)).toBeCloseTo(0, 1);
      expect(width(slideOf(plain!))).toBeCloseTo(600, 1);
      expect(width(slideOf(gap!))).toBeCloseTo(600, 1);
      document.documentElement.style.setProperty("--ui-carousel-gap", "20px");
      try {
        expect(space(plain!)).toBeCloseTo(20, 1);
        expect(width(slideOf(plain!))).toBeCloseTo(600, 1);
      } finally {
        document.documentElement.style.removeProperty("--ui-carousel-gap");
      }
    });

    it("takes the gap out, from the hook, --gap, or --gap-x", () => {
      const root = mount(`<div style="width: 600px">
        <ui-carousel style="--ui-carousel-slides: 3; --ui-carousel-gap: 30px">${track(4)}</ui-carousel>
        <ui-carousel style="--ui-carousel-slides: 3">${track(4, 'style="--gap: 30px"')}</ui-carousel>
        <ui-carousel style="--ui-carousel-slides: 3">${track(4, 'style="--gap: 4; --gap-x: 30px"')}</ui-carousel>
        <ui-carousel style="--ui-carousel-slides: 3">${track(4, 'style="--gap: 5%"')}</ui-carousel>
      </div>`);
      for (const carousel of root.querySelectorAll("ui-carousel")) {
        expect(width(slideOf(carousel))).toBeCloseTo(180, 1);
        const slides = [...carousel.querySelectorAll("[data-carousel-slot='slide']")];
        expect(
          slides[2]!.getBoundingClientRect().right - slides[0]!.getBoundingClientRect().left,
        ).toBeCloseTo(600, 0);
      }
    });

    it("shows part of the next slide for a fraction", () => {
      const root = mount(
        `<div style="width: 600px"><ui-carousel style="--ui-carousel-slides: 1.2; --ui-carousel-gap: 24px">${track(3)}</ui-carousel></div>`,
      );
      const slide = width(slideOf(root));
      expect(slide).toBeCloseTo(480, 1);
      // what is left after one slide and one gap is a fifth of the next
      expect(600 - slide - 24).toBeCloseTo(slide * 0.2, 1);
    });

    it("follows its tiers, and an unset tier keeps the next lower one", async () => {
      const root = mount(
        `<ui-carousel style="--ui-carousel-slides: 1; --ui-carousel-slides--sm: 2; --ui-carousel-slides--lg: 4">${track(5)}</ui-carousel>`,
      );
      const perView = () =>
        Math.round(
          width(root.querySelector("[data-carousel-slot='viewport']")!) / width(slideOf(root)),
        );
      for (const [size, expected] of [
        [below("sm"), 1],
        [at("sm"), 2],
        [at("md"), 2],
        [at("lg"), 4],
        [at("2xl"), 4],
      ] as const) {
        await atWidth(size);
        expect(perView(), `${size}px`).toBe(expected);
      }
      await atWidth(1280);
    });

    it("yields to --ui-carousel-slide-basis and to a slide's own --basis", () => {
      const root = mount(`<div style="width: 600px">
        <ui-carousel style="--ui-carousel-slides: 3; --ui-carousel-slide-basis: 50%">${track(4)}</ui-carousel>
        <ui-carousel style="--ui-carousel-slides: 3">${track(4, "", 'style="--basis: 25%"')}</ui-carousel>
      </div>`);
      const [hook, own] = root.querySelectorAll("ui-carousel");
      expect(width(slideOf(hook!))).toBeCloseTo(300, 1);
      expect(width(slideOf(own!))).toBeCloseTo(150, 1);
    });

    it("a nested carousel reads its own gap", () => {
      const root = mount(`<div style="width: 600px"><ui-carousel style="--ui-carousel-slides: 2">
        <div data-carousel-slot="viewport"><div data-carousel-slot="container" style="--gap: 40px">
          <div data-carousel-slot="slide"><ui-carousel>${track(3)}</ui-carousel></div>
          <div data-carousel-slot="slide">2</div>
        </div></div>
      </ui-carousel></div>`);
      const nested = root.querySelector("ui-carousel ui-carousel")!;
      expect(width(nested)).toBeCloseTo(280, 1);
      // two of the 280px, less the default gap, not the outer 40px
      const gap = Number.parseFloat(
        style(nested.querySelector("[data-carousel-slot='container']")!, "column-gap"),
      );
      expect(gap).toBeLessThan(40);
      expect(width(slideOf(nested))).toBeCloseTo((280 - gap) / 2, 1);
    });

    it("counts along a vertical track with its row gap", () => {
      const root =
        mount(`<div data-ui="carousel" data-carousel-axis="y" style="--ui-carousel-slides: 2">
        <div data-carousel-slot="viewport" style="height: 420px"><div data-carousel-slot="container"
          style="--gap: 20px"><div data-carousel-slot="slide">1</div><div data-carousel-slot="slide">2</div>
          <div data-carousel-slot="slide">3</div></div></div></div>`);
      expect(slideOf(root).getBoundingClientRect().height).toBeCloseTo(200, 1);
    });
  });

  describe("thumbnails", () => {
    const strip = (
      attrs = "",
    ) => `<div data-carousel-slot="dots" data-carousel-dots-variant="thumbnails" ${attrs}>
      <div data-carousel-slot="viewport"><div data-carousel-slot="container">
        <button type="button" data-carousel-slot="dot" data-carousel-state="active"><img alt="" /></button>
        <button type="button" data-carousel-slot="dot"><img alt="" /></button>
      </div></div></div>`;
    const dot = (root: Element) => root.querySelector("[data-carousel-slot='dot']")!;

    it("shares the row by --ui-carousel-thumbnail-cols, four at most in a narrow container", () => {
      const root = mount(`<div style="--ui-carousel-thumbnail-gap: 10px">
        <div style="inline-size: 50rem; container-type: inline-size"><ui-carousel>${strip()}</ui-carousel></div>
        <div style="inline-size: 30rem; container-type: inline-size"><ui-carousel>${strip()}</ui-carousel></div>
        <div style="inline-size: 50rem; container-type: inline-size"><ui-carousel
          style="--ui-carousel-thumbnail-cols: initial; --ui-carousel-thumbnail-size: 50px">${strip()}</ui-carousel></div>
        <div style="inline-size: 50rem; container-type: inline-size"><ui-carousel
          style="--ui-carousel-thumbnail-size: 50px">${strip('data-carousel-dots-axis="y"')}</ui-carousel></div>
      </div>`);
      const widths = [...root.children].map((el) => dot(el).getBoundingClientRect().width);
      expect(widths[0]).toBeCloseTo((800 - 50) / 6, 0);
      expect(widths[1]).toBeCloseTo((480 - 30) / 4, 0);
      expect(widths[2]).toBeCloseTo(50, 1);
      expect(widths[3]).toBeCloseTo(50, 1);
    });

    it("shows the current one at full opacity, in both forms", () => {
      const root = mount(
        `<div><ui-carousel>${strip()}</ui-carousel><div data-ui="carousel">${strip()}</div></div>`,
      );
      root.append(
        Object.assign(document.createElement("style"), { textContent: "img { transition: none }" }),
      );
      for (const box of [root.children[0]!, root.children[1]!]) {
        const [on, off] = box.querySelectorAll("img");
        expect(style(on!, "opacity")).toBe("1");
        expect(style(off!, "opacity")).toBe(style(box, "--ui-carousel-thumbnail-opacity").trim());
      }
    });
  });

  it("opens a dialog's carousel at the slide, the first time and every time after", async () => {
    const root = mount(`<div>
      <button type="button" data-carousel-start="1" commandfor="start-dialog"><svg width="10" height="10"></svg></button>
      <button type="button" data-carousel-start="2" commandfor="start-dialog">3</button>
      <dialog id="start-dialog" style="width: 300px; transition: none"><ui-carousel>
        <div data-carousel-slot="viewport"><div data-carousel-slot="container">${[1, 2, 3]
          .map((n) => `<div data-carousel-slot="slide">${n}</div>`)
          .join("")}</div></div></ui-carousel></dialog>
    </div>`);
    const dialog = root.querySelector("dialog")!;
    const carousel = root.querySelector("ui-carousel")!;
    const [icon, text] = [root.querySelector("svg")!, root.querySelectorAll("button")[1]!];
    for (const [target, index] of [
      [icon, 1],
      [text, 2],
      [icon, 1],
    ] as const) {
      target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      dialog.showModal();
      await wait(60);
      expect(carousel._carousel!.selectedSlide()).toBe(index);
      dialog.close();
      await wait(60);
    }
  });

  it("initializes identified roots only, and <ui-carousel> exposes the API", () => {
    const root = mount(`<div>
      <div data-carousel-loop="true" data-plain>${TRACK()}</div>
      <div data-ui="carousel" data-identified>${TRACK()}</div>
      <ui-carousel data-tag>${TRACK()}</ui-carousel>
    </div>`);
    Carousel.init(root);
    expect(root.querySelector("[data-plain]")!._carousel).toBeUndefined();
    expect(root.querySelector("[data-identified]")!._carousel).toBeDefined();
    const tag = root.querySelector<HTMLElement & { api: unknown }>("[data-tag]")!;
    expect(tag._carousel).toBeDefined();
    expect(tag.api).toBe(tag._carousel);
  });

  it("<ui-carousel> tears down on disconnect and starts again on re-insert", async () => {
    const root = mount(`<div><ui-carousel data-carousel-loop="true">
      <div data-carousel-slot="viewport"><div data-carousel-slot="container">${[1, 2, 3]
        .map((n) => `<div data-carousel-slot="slide">${n}</div>`)
        .join("")}</div></div>
    </ui-carousel></div>`);
    const carousel = root.querySelector("ui-carousel")!;
    const slides = [...carousel.querySelectorAll<HTMLElement>("[data-carousel-slot='slide']")];
    expect(carousel._carousel, "initialized on connect").toBeDefined();
    expect(
      slides.some((slide) => slide.style.order),
      "loop rotated",
    ).toBe(true);
    carousel.remove();
    expect(carousel._carousel).toBeUndefined();
    expect(carousel.hasAttribute("data-carousel-init")).toBe(false);
    expect(slides.every((slide) => !slide.style.order)).toBe(true);
    root.append(carousel);
    expect(carousel._carousel).toBeDefined();
  });

  it("marks the selected snap's slide snapped and the visible ones in-view", async () => {
    const root = mount(
      `<div><div data-ui="carousel" data-root style="width: 300px">${TRACK()}</div></div>`,
    );
    Carousel.init(root);
    const carousel = root.querySelector("[data-root]")!;
    const [first, second] = carousel.querySelectorAll("[data-carousel-slot~='slide']");
    expect(first!.getAttribute("data-carousel-state")).toContain("snapped");
    expect(second!.getAttribute("data-carousel-state") ?? "").not.toContain("snapped");
    carousel._carousel!.goTo(1, true);
    expect(second!.getAttribute("data-carousel-state")).toContain("snapped");
    // in-view comes from an IntersectionObserver, a frame or two later
    await frame();
    await frame();
    await frame();
    expect(second!.getAttribute("data-carousel-state")).toContain("in-view");
    expect(first!.getAttribute("data-carousel-state") ?? "").not.toContain("in-view");
  });

  it("a mouse drag does nothing when every slide fits, and drags otherwise", async () => {
    const root = mount(`<div>
      <div data-ui="carousel" data-one style="inline-size: 400px">
        <div data-carousel-slot="viewport"><div data-carousel-slot="container">
          <div data-carousel-slot="slide" style="flex-basis: 100px">1</div>
          <div data-carousel-slot="slide" style="flex-basis: 100px">2</div>
        </div></div>
      </div>
      <div data-ui="carousel" data-many style="inline-size: 300px">${TRACK()}</div>
    </div>`);
    Carousel.init(root);
    const viewportOf = (selector: string) =>
      root.querySelector<HTMLElement>(`${selector} [data-carousel-slot='viewport']`)!;
    const dragged = async (viewport: HTMLElement) => {
      const at = await drag(viewport, { dx: -60, keepDown: true });
      const dragging = viewport.matches("[data-carousel-state~='dragging']");
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          isPrimary: true,
          pointerType: "mouse",
          clientX: at.x,
          clientY: at.y,
          bubbles: true,
        }),
      );
      return dragging;
    };
    expect(await dragged(viewportOf("[data-one]"))).toBe(false);
    const many = viewportOf("[data-many]");
    expect(await dragged(many)).toBe(true);
    expect(style(many, "cursor")).not.toBe("grabbing");
    // the pointer is captured, so nothing page-wide is flagged for the cursor
    expect(document.documentElement.hasAttribute("data-ui-dragging")).toBe(false);
  });

  describe("manual navigation and autoplay", () => {
    const SLIDES = [1, 2, 3, 4].map((n) => `<div data-carousel-slot="slide">${n}</div>`).join("");
    const carousel = (attrs: string) => {
      const root = mount(`<div>
        <div data-ui="carousel" data-carousel-loop="true" data-carousel-plugins="autoplay" ${attrs}
          data-root style="width: 300px">
          <div data-carousel-slot="viewport"><div data-carousel-slot="container">${SLIDES}</div></div>
          <button type="button" data-carousel-slot="prev">prev</button>
          <button type="button" data-carousel-slot="next">next</button>
        </div>
      </div>`);
      Carousel.init(root);
      const el = root.querySelector("[data-root]")!;
      return {
        el,
        api: el._carousel!,
        viewport: el.querySelector<HTMLElement>("[data-carousel-slot~='viewport']")!,
        next: el.querySelector<HTMLButtonElement>("[data-carousel-slot~='next']")!,
      };
    };
    const press = (target: Element, type: string) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse" }));

    it("Next stops autoplay by default, so no tick lands right after the click", async () => {
      const { el, api, next } = carousel('data-carousel-autoplay-delay="300"');
      expect(api.isPlaying()).toBe(true);
      expect(el.getAttribute("data-carousel-state")).toContain("playing");
      await wait(250);
      next.click();
      expect(api.selectedSnap()).toBe(1);
      await wait(400);
      expect(api.selectedSnap()).toBe(1);
      expect(api.isPlaying()).toBe(false);
      expect(el.getAttribute("data-carousel-state") ?? "").not.toContain("playing");
    });

    it("with stop-on-interaction false, Next restarts the delay instead", async () => {
      const { api, next } = carousel(
        'data-carousel-autoplay-delay="600" data-carousel-autoplay-stop-on-interaction="false"',
      );
      await wait(500);
      next.click();
      expect(api.selectedSnap()).toBe(1);
      // the old timer would have fired 100 ms after the click; the restarted
      // one fires a full delay after the click's scroll settles
      await wait(300);
      expect(api.selectedSnap()).toBe(1);
      expect(api.isPlaying()).toBe(true);
      await wait(1000);
      expect(api.selectedSnap()).toBe(2);
    });

    it("a pointer down stops autoplay by default", () => {
      const { api, viewport } = carousel('data-carousel-autoplay-delay="300"');
      press(viewport, "pointerdown");
      expect(api.isPlaying()).toBe(false);
      press(viewport, "pointerup");
      expect(api.isPlaying()).toBe(false);
    });

    it("with stop-on-interaction false, a press holds autoplay and the release resumes it", () => {
      const { api, viewport } = carousel(
        'data-carousel-autoplay-delay="300" data-carousel-autoplay-stop-on-interaction="false"',
      );
      press(viewport, "pointerdown");
      expect(api.isPlaying()).toBe(false);
      press(viewport, "pointerup");
      expect(api.isPlaying()).toBe(true);
    });

    it("a secondary mouse button neither stops nor holds autoplay", () => {
      const { api, viewport } = carousel('data-carousel-autoplay-delay="300"');
      viewport.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", button: 2 }),
      );
      expect(api.isPlaying()).toBe(true);
    });

    it("play-on-init false leaves autoplay stopped until play()", () => {
      const { api } = carousel(
        'data-carousel-autoplay-delay="300" data-carousel-autoplay-play-on-init="false"',
      );
      expect(api.isPlaying()).toBe(false);
      api.play();
      expect(api.isPlaying()).toBe(true);
      api.stop();
      expect(api.isPlaying()).toBe(false);
    });
  });

  describe("pause button", () => {
    const BUTTON = `<button type="button" data-carousel-slot="pause">
      <span data-carousel-slot="playing" style="--display: inline-flex">Pause</span>
      <span data-carousel-slot="paused" style="--display: inline-flex">Play</span></button>`;
    const build = (attrs: string, inner = "", slides = 4) => {
      const root = mount(`<div><div data-ui="carousel" ${attrs} data-root style="width: 300px">
        <div data-carousel-slot="viewport"><div data-carousel-slot="container">${Array.from(
          { length: slides },
          (_, i) =>
            `<div data-carousel-slot="slide" style="height: 50px">${i}${i ? "" : inner}</div>`,
        ).join("")}</div></div>${BUTTON}</div></div>`);
      Carousel.init(root);
      const el = root.querySelector("[data-root]")!;
      return {
        el,
        api: el._carousel!,
        button: el.querySelector<HTMLButtonElement>(":scope > [data-carousel-slot~='pause']")!,
      };
    };
    const until = async (check: () => boolean) => {
      const start = performance.now();
      while (!check() && performance.now() - start < 3000) await frame();
      expect(check()).toBe(true);
    };

    it("stops and starts autoplay, and its text says what a press does", () => {
      const { el, api, button } = build('data-carousel-plugins="autoplay"');
      expect(button.innerText.trim()).toBe("Pause");
      button.click();
      expect(api.isPlaying()).toBe(false);
      expect(button.innerText.trim()).toBe("Play");
      expect(el.getAttribute("data-carousel-state") ?? "").not.toContain("playing");
      button.click();
      expect(api.isPlaying()).toBe(true);
      expect(button.innerText.trim()).toBe("Pause");
    });

    it("follows a stop that came from somewhere else", () => {
      const { api, button } = build('data-carousel-plugins="autoplay"');
      api.interact();
      expect(button.innerText.trim()).toBe("Play");
      api.play();
      expect(button.innerText.trim()).toBe("Pause");
    });

    it("is hidden without a plugin, before the script runs, and after teardown", () => {
      expect(style(build("").button, "display")).toBe("none");
      const root = mount(
        `<div data-ui="carousel" data-carousel-plugins="autoplay">${TRACK()}${BUTTON}</div>`,
      );
      const button = root.querySelector("[data-carousel-slot='pause']")!;
      expect(style(button, "display")).toBe("none");
      Carousel.init(document.body);
      expect(style(button, "display")).not.toBe("none");
      root._carouselController!.abort();
      expect(button.hasAttribute("data-carousel-state")).toBe(false);
      expect(style(button, "display")).toBe("none");
    });

    it("plays from the start again after stop-on-last-snap", async () => {
      const { api, button } = build(
        `data-carousel-plugins="autoplay" data-carousel-autoplay-delay="200"
         data-carousel-autoplay-stop-on-last-snap="true" data-carousel-start-snap="1"`,
        "",
        2,
      );
      await until(() => button.innerText.trim() === "Play");
      expect(api.selectedSnap()).toBe(1);
      button.click();
      expect(button.innerText.trim()).toBe("Pause");
      await until(() => api.selectedSnap() === 0);
      await until(() => api.selectedSnap() === 1);
    });

    it("sends auto-scroll back to the start from its end", async () => {
      const { el, api, button } = build(
        `data-carousel-plugins="auto-scroll" data-carousel-auto-scroll-start-delay="0"
         data-carousel-auto-scroll-speed="2" data-carousel-auto-scroll-play-on-init="false"`,
        "",
        2,
      );
      const viewport = el.querySelector("[data-carousel-slot='viewport']")!;
      api.goTo(1, true);
      expect(viewport.scrollLeft).toBe(viewport.scrollWidth - viewport.clientWidth);
      expect(viewport.scrollLeft).toBeGreaterThan(200);
      button.click();
      await until(() => viewport.scrollLeft < 200);
      expect(button.innerText.trim()).toBe("Pause");
    });

    it("a tap pauses with stop-on-mouse-enter, though mouseenter lands before the click", () => {
      const { el, api, button } = build(
        'data-carousel-plugins="autoplay" data-carousel-autoplay-stop-on-mouse-enter="true"',
      );
      button.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
      );
      el.dispatchEvent(new MouseEvent("mouseenter"));
      button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      expect(api.isPlaying()).toBe(false);
      button.click();
      expect(api.isPlaying()).toBe(true);
    });

    it("plays while the pointer that would hold it is still over the carousel", () => {
      const { el, api, button } = build(
        `data-carousel-plugins="autoplay" data-carousel-autoplay-stop-on-mouse-enter="true"
         data-carousel-autoplay-stop-on-interaction="false"`,
      );
      el.dispatchEvent(new MouseEvent("mouseenter"));
      expect(api.isPlaying()).toBe(false);
      expect(button.innerText.trim(), "held, still on").toBe("Pause");
      button.click();
      button.click();
      expect(api.isPlaying()).toBe(true);
    });

    it("a nested carousel's button drives the nested one only", () => {
      const nested = `<div data-ui="carousel" data-nested data-carousel-plugins="autoplay">${TRACK()}${BUTTON}</div>`;
      const { api, button } = build('data-carousel-plugins="autoplay"', nested);
      const inner = document.querySelector("[data-nested]")!;
      const innerButton = inner.querySelector<HTMLButtonElement>("[data-carousel-slot='pause']")!;
      innerButton.click();
      expect(innerButton.innerText.trim()).toBe("Play");
      expect(button.innerText.trim()).toBe("Pause");
      expect(api.isPlaying()).toBe(true);
      // an outer carousel without a plugin leaves the inner button showing
      build("", nested);
      const alone = document.querySelector("[data-nested] [data-carousel-slot='pause']")!;
      expect(style(alone, "display")).not.toBe("none");
    });
  });
});
