"use strict";

/**
 * @fileoverview The carousel engine in a real browser engine: the viewport
 * scrolls natively, the controls and a mouse
 * drag move one snap, a touch press is left to native scrolling, a loop
 * wraps without clones, RTL and vertical tracks run the same paths, thumbnails
 * follow the main carousel, and autoplay / auto-scroll move it on their own.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { Carousel } from "./carousel.ts";
import { frame, mount, style, useKit } from "../../test/browser.ts";
import { drag, pointerUp } from "../../test/pointer.ts";

const SLIDES = 5;

/** No gap, so positions are multiples of the slide's size. */
const carouselHtml = (attrs = "") => `<div data-ui="carousel" ${attrs}
    style="width: 300px; --ui-carousel-gap: 0px">
  <div data-carousel-slot="viewport">
    <div data-carousel-slot="container">${Array.from(
      { length: SLIDES },
      (_, i) => `<div data-carousel-slot="slide" style="height: 100px">${i}</div>`,
    ).join("")}</div>
  </div>
  <button type="button" data-carousel-slot="prev">Prev</button>
  <button type="button" data-carousel-slot="next">Next</button>
  <div data-carousel-slot="dots"><button type="button" data-carousel-slot="dot"></button></div>
</div>`;

/** Resolves once `check` passes (scrolls are smooth and end on their own time). */
async function until(
  check: () => boolean,
  timeout = 3000,
  report: () => unknown = () => "",
): Promise<void> {
  const start = performance.now();
  while (!check()) {
    if (performance.now() - start > timeout) {
      throw new Error(`until: timed out ${JSON.stringify(report())}`);
    }
    await frame();
  }
  // let scrollend run its settle work
  await frame();
  await frame();
}

const thumbnailsHtml = `<div data-carousel-slot="dots" data-carousel-dots-variant="thumbnails">
  <div data-carousel-slot="viewport" style="width: 200px">
    <div data-carousel-slot="container">${Array.from(
      { length: SLIDES },
      (_, i) =>
        `<button type="button" data-carousel-slot="dot" style="--basis: 80px">${i}</button>`,
    ).join("")}</div>
  </div>
</div>`;

function setup(attrs = "", extra = "") {
  const root = mount(carouselHtml(attrs).replace(/<\/div>$/, `${extra}</div>`));
  Carousel.init(root.parentElement!);
  const viewport = root.querySelector<HTMLElement>("[data-carousel-slot='viewport']")!;
  const slides = [...root.querySelectorAll<HTMLElement>("[data-carousel-slot='slide']")];
  const api = root._carousel!;
  return { root, viewport, slides, api };
}

describe("carousel engine", () => {
  useKit();
  afterEach(() => {
    for (const root of document.querySelectorAll("[data-ui~='carousel']")) {
      root._carouselController?.abort();
    }
  });

  it("makes the viewport a snapping scroll container", () => {
    const { viewport, api } = setup();
    expect(api).toBeDefined();
    expect(style(viewport, "overflow-x")).toBe("auto");
    expect(style(viewport, "scroll-snap-type")).toBe("x mandatory");
    expect(api.snapList()).toEqual([0, 300, 600, 900, 1200]);
  });

  it("next, prev, and dots move one snap and mark the active dot", async () => {
    const { root, viewport, api } = setup();
    const dots = [...root.querySelectorAll("[data-carousel-slot='dot']")];
    expect(dots).toHaveLength(SLIDES);
    expect(dots[0]!.getAttribute("data-carousel-state")).toBe("active");

    const selected: number[] = [];
    root.addEventListener("zazz:carousel-select", (event) =>
      selected.push((event as CustomEvent<{ index: number }>).detail.index),
    );
    root.querySelector<HTMLElement>("[data-carousel-slot='next']")!.click();
    await until(() => viewport.scrollLeft === 300);
    expect(api.selectedSnap()).toBe(1);
    expect(selected).toEqual([1]);

    (dots[3] as HTMLElement).click();
    await until(() => viewport.scrollLeft === 900);
    expect(dots[3]!.getAttribute("data-carousel-state")).toBe("active");

    root.querySelector<HTMLElement>("[data-carousel-slot='prev']")!.click();
    await until(() => viewport.scrollLeft === 600);
    expect(api.selectedSnap()).toBe(2);
  });

  it("a mouse flick drags the track and lands one snap on", async () => {
    const { viewport, api } = setup();
    const html = document.documentElement;
    let sawDragging = false;
    const observer = new MutationObserver(() => {
      sawDragging ||= viewport.matches("[data-carousel-state~='dragging']");
    });
    observer.observe(viewport, { attributes: true });

    await drag(viewport, { dx: -80, steps: 4, interval: 8 });
    observer.disconnect();
    expect(sawDragging).toBe(true);
    expect(viewport.matches("[data-carousel-state~='dragging']")).toBe(false);
    // the pointer is captured, so the cursor needs no page-wide (restyle-everything) flag
    expect(html.hasAttribute("data-ui-dragging")).toBe(false);
    await until(() => viewport.scrollLeft === 300);
    expect(api.selectedSnap()).toBe(1);
    // Firefox sends scrollend some frames after the track stops
    await expect.poll(() => style(viewport, "scroll-snap-type")).toBe("x mandatory");
  });

  it("a slow short mouse drag springs back to the same snap", async () => {
    const { viewport, api } = setup();
    await drag(viewport, { dx: -60, hold: 150 });
    await until(() => viewport.scrollLeft === 0);
    expect(api.selectedSnap()).toBe(0);
  });

  it('a press inside data-draggable="false" never drags the track', async () => {
    const { viewport, slides, api } = setup();
    slides[0]!.setAttribute("data-draggable", "false");
    await drag(slides[0]!, { dx: -80, steps: 4, interval: 8 });
    await frame();
    expect(viewport.scrollLeft).toBe(0);
    expect(api.selectedSnap()).toBe(0);
  });

  it("leaves a touch press to native scrolling", async () => {
    const { viewport } = setup();
    await drag(viewport, { dx: -80, pointerType: "touch", keepDown: false });
    expect(viewport.matches("[data-carousel-state~='dragging']")).toBe(false);
    expect(viewport.getAttribute("data-carousel-state") ?? "").not.toContain("gliding");
  });

  it("loops without clones: prev from the first slide reaches the last", async () => {
    const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
    expect(root.querySelectorAll("[data-carousel-slot='slide']")).toHaveLength(SLIDES);
    expect(api.selectedSnap()).toBe(0);
    // the first slide sits mid-track with neighbours on both sides
    expect(viewport.scrollLeft).toBeGreaterThan(0);

    const last = slides[SLIDES - 1]!;
    const offset = () =>
      Math.round(last.getBoundingClientRect().left - viewport.getBoundingClientRect().left);
    root.querySelector<HTMLElement>("[data-carousel-slot='prev']")!.click();
    // rests on the last slide, rotated back to mid-track
    await until(
      () =>
        offset() === 0 &&
        last.style.order === "2" &&
        !viewport.matches("[data-carousel-state~='settling']"),
      3000,
      () => ({
        offset: offset(),
        scrollLeft: viewport.scrollLeft,
        orders: slides.map((slide) => slide.style.order),
        state: viewport.getAttribute("data-carousel-state"),
        selected: api.selectedSnap(),
      }),
    );
    expect(api.selectedSnap()).toBe(SLIDES - 1);
    expect(viewport.scrollLeft).toBe(600);
    expect(last.inert).toBe(false);
    // wrapped slides that are out of view leave Tab order
    expect(slides.filter((slide) => slide.inert).length).toBeGreaterThan(0);
  });

  it("lands on every slide with the default gap, looping both ways", async () => {
    const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
    root.style.removeProperty("--ui-carousel-gap");
    await frame();
    await frame();
    const offset = (i: number) =>
      slides[i]!.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
    expect(offset(1) - slides[0]!.getBoundingClientRect().width).toBeGreaterThan(5);
    for (const index of [1, 2, 3, 4, 0, 1]) {
      api.goToNext();
      await until(
        () => api.selectedSlide() === index && Math.abs(offset(index)) <= 1,
        3000,
        () => [api.selectedSlide(), offset(index)],
      );
    }
    api.goToPrev();
    await until(() => api.selectedSlide() === 0 && Math.abs(offset(0)) <= 1);
  });

  it("starts at its slide once the pictures give it a height, looped or not", async () => {
    for (const loop of ["true", "false"]) {
      const html = carouselHtml(`data-carousel-loop="${loop}" data-carousel-start-snap="2"`);
      // images with no width and height take no room until they load
      const root = mount(html.replace(/height: 100px">\d/g, 'height: 0">'));
      Carousel.init(root.parentElement!);
      const viewport = root.querySelector<HTMLElement>("[data-carousel-slot='viewport']")!;
      const slides = [...root.querySelectorAll<HTMLElement>("[data-carousel-slot='slide']")];
      await frame();
      await frame();
      expect(root._carousel!.selectedSlide(), loop).toBe(2);
      for (const slide of slides) slide.style.height = "100px";
      const offset = () =>
        slides[2]!.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
      await until(() => Math.abs(offset()) < 1, 1500, offset);
      expect(root._carousel!.selectedSlide(), loop).toBe(2);
    }
  });

  it.each([
    ["shrinks", "looped", [1280, 480]],
    ["shrinks", "plain", [1280, 480]],
    ["grows", "looped", [480, 1280]],
    ["grows", "plain", [480, 1280]],
    ["shrinks a little at a time", "looped", [1280, 1100, 900, 700, 480]],
  ])("keeps its slide when it %s (%s)", async (_how, kind, widths) => {
    const loop = kind === "looped";
    for (let start = 0; start < 3; start++) {
      const root = mount(
        `<div><div data-ui="carousel" style="width: ${widths[0]}px"
          data-carousel-loop="${loop}">
          <div data-carousel-slot="viewport"><div data-carousel-slot="container">${[0, 1, 2]
            .map((i) => `<div data-carousel-slot="slide" style="height: 100px">${i}</div>`)
            .join("")}</div></div></div></div>`,
      );
      Carousel.init(root);
      const carousel = root.querySelector<HTMLElement>("[data-ui='carousel']")!;
      const viewport = carousel.querySelector("[data-carousel-slot='viewport']")!;
      const slide = carousel.querySelectorAll("[data-carousel-slot='slide']")[start]!;
      const api = carousel._carousel!;
      const settled = () => new Promise((resolve) => setTimeout(resolve, 200));
      await settled();
      // away and back, so a loop's track is rotated as it is in use
      api.goToSlide((start + 1) % 3, true);
      await settled();
      api.goToSlide(start, true);
      await settled();
      expect(api.selectedSlide(), `slide ${start} before`).toBe(start);

      const events: number[] = [];
      carousel.addEventListener("zazz:carousel-select", (event) =>
        events.push((event as CustomEvent<{ index: number }>).detail.index),
      );
      for (const width of widths.slice(1)) {
        carousel.style.width = `${width}px`;
        await frame();
      }
      await settled();
      expect(events, `slide ${start}: no select`).toEqual([]);
      expect(api.selectedSlide(), `slide ${start} after`).toBe(start);
      expect(
        Math.abs(slide.getBoundingClientRect().left - viewport.getBoundingClientRect().left),
        `slide ${start} is in place`,
      ).toBeLessThan(1.5);
      root.remove();
    }
  });

  it("a click during a loop's rotation still lands (WebKit drops scrolls under the lock)", async () => {
    const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
    const prev = root.querySelector<HTMLElement>("[data-carousel-slot='prev']")!;
    const events: unknown[] = [];
    root.addEventListener("zazz:carousel-select", (e) =>
      events.push([
        (e as CustomEvent).detail.index,
        Math.round(viewport.scrollLeft),
        viewport.getAttribute("data-carousel-state"),
      ]),
    );
    // the lock lasts two frames; click the moment it appears
    let clickedUnderLock = false;
    const observer = new MutationObserver(() => {
      if (clickedUnderLock || !viewport.matches("[data-carousel-state~='settling']")) return;
      clickedUnderLock = true;
      prev.click();
    });
    observer.observe(viewport, { attributes: true, attributeFilter: ["data-carousel-state"] });
    prev.click();
    await until(() => clickedUnderLock);
    observer.disconnect();
    const target = slides[SLIDES - 2]!;
    await until(
      () =>
        Math.round(target.getBoundingClientRect().left - viewport.getBoundingClientRect().left) ===
          0 && !viewport.matches("[data-carousel-state~='settling']"),
      3000,
      () => ({
        offset: Math.round(
          target.getBoundingClientRect().left - viewport.getBoundingClientRect().left,
        ),
        scrollLeft: viewport.scrollLeft,
        orders: slides.map((slide) => slide.style.order),
        state: viewport.getAttribute("data-carousel-state"),
        selected: api.selectedSnap(),
        events,
      }),
    );
    expect(api.selectedSnap()).toBe(SLIDES - 2);
  });

  it("runs right to left: logical snaps, negative scrollLeft, mirrored drag and keys", async () => {
    const { root, viewport, api } = setup('dir="rtl"');
    expect(api.rtl).toBe(true);
    expect(api.snapList()).toEqual([0, 300, 600, 900, 1200]);
    root.querySelector<HTMLElement>("[data-carousel-slot='next']")!.click();
    await until(() => viewport.scrollLeft === -300);
    expect(api.selectedSnap()).toBe(1);

    // pointer moving right drags toward the end in RTL
    await drag(viewport, { dx: 80, steps: 4, interval: 8 });
    await until(
      () => viewport.scrollLeft === -600,
      3000,
      () => viewport.scrollLeft,
    );
    expect(api.selectedSnap()).toBe(2);

    viewport.focus();
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    await until(
      () => viewport.scrollLeft === -900,
      3000,
      () => viewport.scrollLeft,
    );
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await until(
      () => viewport.scrollLeft === -600,
      3000,
      () => viewport.scrollLeft,
    );
  });

  it("runs vertically with data-carousel-axis=y", async () => {
    const { root, viewport, api } = setup('data-carousel-axis="y"');
    viewport.style.height = "100px";
    for (const slide of root.querySelectorAll<HTMLElement>("[data-carousel-slot='slide']")) {
      slide.style.height = "";
    }
    await frame();
    await frame();
    expect(api.vertical).toBe(true);
    expect(style(viewport, "scroll-snap-type")).toBe("y mandatory");
    expect(style(viewport, "overflow-y")).toBe("auto");
    expect(api.snapList()).toEqual([0, 100, 200, 300, 400]);

    root.querySelector<HTMLElement>("[data-carousel-slot='next']")!.click();
    await until(
      () => viewport.scrollTop === 100,
      3000,
      () => viewport.scrollTop,
    );

    await drag(viewport, { dy: -60, steps: 4, interval: 8 });
    await until(
      () => viewport.scrollTop === 200,
      3000,
      () => viewport.scrollTop,
    );

    viewport.focus();
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await until(
      () => viewport.scrollTop === 300,
      3000,
      () => viewport.scrollTop,
    );
    // off-axis arrows are left alone
    const sideways = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true,
    });
    viewport.dispatchEvent(sideways);
    expect(sideways.defaultPrevented).toBe(false);
    expect(api.selectedSnap()).toBe(3);
  });

  it("thumbnails: a click steps the main carousel; the selected one is marked and kept in view", async () => {
    const { root, viewport, api } = setup("", thumbnailsHtml);
    const strip = root.querySelector<HTMLElement>(
      "[data-carousel-slot='dots'] [data-carousel-slot='viewport']",
    )!;
    const thumbs = [...strip.querySelectorAll<HTMLElement>("[data-carousel-slot='dot']")];
    // the main engine ignores the strip's slides
    expect(api.snapList()).toHaveLength(SLIDES);
    expect(strip.getAttribute("data-carousel-state")).toContain("free");
    expect(style(strip, "scroll-snap-type")).toBe("none");
    expect(thumbs[0]!.getAttribute("aria-current")).toBe("true");

    thumbs[3]!.click();
    await until(
      () => viewport.scrollLeft === 900,
      3000,
      () => viewport.scrollLeft,
    );
    expect(thumbs[3]!.getAttribute("aria-current")).toBe("true");
    expect(thumbs[3]!.getAttribute("data-carousel-state")).toContain("active");
    expect(thumbs.filter((thumb) => thumb.hasAttribute("aria-current"))).toHaveLength(1);
    const box = strip.getBoundingClientRect();
    await until(() => {
      const rect = thumbs[3]!.getBoundingClientRect();
      return rect.left >= box.left - 1 && rect.right <= box.right + 1;
    });

    root._carouselController!.abort();
    expect(thumbs.some((thumb) => thumb.hasAttribute("aria-current"))).toBe(false);
  });

  it("autoplay advances on its delay, and a manual step stops it", async () => {
    const { root, viewport, api } = setup(
      'data-carousel-plugins="autoplay" data-carousel-autoplay-delay="50"',
    );
    expect(api.isPlaying()).toBe(true);
    expect(root.getAttribute("data-carousel-state")).toContain("playing");
    await until(
      () => viewport.scrollLeft === 600,
      4000,
      () => viewport.scrollLeft,
    );

    root.querySelector<HTMLElement>("[data-carousel-slot='next']")!.click();
    expect(api.isPlaying()).toBe(false);
    expect(root.getAttribute("data-carousel-state") ?? "").not.toContain("playing");
    // autoplay may have stepped once more before the click; either way it stops
    await new Promise((resolve) => setTimeout(resolve, 600));
    // Firefox's smooth scroll takes longer over its last pixel
    await until(() => viewport.scrollLeft % 300 === 0);
    const at = viewport.scrollLeft;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(viewport.scrollLeft).toBe(at);
  });

  it("autoplay with stop-on-interaction false holds while a slide has focus", async () => {
    const { root, viewport, slides, api } = setup(
      'data-carousel-plugins="autoplay" data-carousel-autoplay-delay="50" data-carousel-autoplay-stop-on-interaction="false"',
    );
    // dispatched: Firefox fires no focus events in a window without system focus
    slides[0]!.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(api.isPlaying()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(viewport.scrollLeft).toBe(0);
    const next = root.querySelector<HTMLElement>("[data-carousel-slot='next']")!;
    slides[0]!.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: next }));
    expect(api.isPlaying()).toBe(true);
    await until(
      () => viewport.scrollLeft >= 300,
      4000,
      () => viewport.scrollLeft,
    );
  });

  it("autoplay wraps to the first snap after the last", async () => {
    const { viewport } = setup(
      'data-carousel-plugins="autoplay" data-carousel-autoplay-delay="10" data-carousel-start-snap="4"',
    );
    expect(viewport.scrollLeft).toBe(1200);
    await until(
      () => viewport.scrollLeft === 0,
      4000,
      () => viewport.scrollLeft,
    );
  });

  it("auto-scroll moves continuously with snapping off, and lands on a snap when stopped", async () => {
    const { viewport, api } = setup(
      'data-carousel-plugins="auto-scroll" data-carousel-auto-scroll-speed="6" data-carousel-auto-scroll-start-delay="0"',
    );
    await until(
      () => viewport.scrollLeft > 350,
      4000,
      () => viewport.scrollLeft,
    );
    expect(viewport.getAttribute("data-carousel-state")).toContain("gliding");
    api.stop();
    await until(
      () =>
        viewport.scrollLeft % 300 === 0 &&
        !(viewport.getAttribute("data-carousel-state") ?? "").includes("gliding"),
      3000,
      () => [viewport.scrollLeft, viewport.getAttribute("data-carousel-state")],
    );
    const at = viewport.scrollLeft;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(viewport.scrollLeft).toBe(at);
  });

  it("auto-scroll on a loop keeps going past the last slide", async () => {
    const { viewport, slides, api } = setup(
      'data-carousel-loop="true" data-carousel-plugins="auto-scroll" data-carousel-auto-scroll-speed="20" data-carousel-auto-scroll-start-delay="0"',
    );
    const seen = new Set<number>();
    await until(
      () => {
        seen.add(api.selectedSnap());
        return seen.size === SLIDES && api.selectedSnap() === 1;
      },
      6000,
      () => [...seen],
    );
    expect(api.isPlaying()).toBe(true);
    expect(viewport.scrollLeft).toBeGreaterThan(0);
    expect(viewport.scrollLeft).toBeLessThan(1200);
    expect(slides).toHaveLength(SLIDES);
  });

  it("a press during auto-scroll hands snapping back at once (stop-on-interaction false)", async () => {
    const { viewport, api } = setup(
      'data-carousel-plugins="auto-scroll" data-carousel-auto-scroll-speed="4" data-carousel-auto-scroll-start-delay="0" data-carousel-auto-scroll-stop-on-interaction="false"',
    );
    await until(() => viewport.scrollLeft > 20);
    viewport.dispatchEvent(
      new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, isPrimary: true }),
    );
    expect(api.isPlaying()).toBe(false);
    expect(viewport.getAttribute("data-carousel-state") ?? "").not.toContain("gliding");
  });

  it("steps taken mid-animation keep looping: the track rotates before it runs out", async () => {
    const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
    const next = root.querySelector<HTMLElement>("[data-carousel-slot='next']")!;
    const prev = root.querySelector<HTMLElement>("[data-carousel-slot='prev']")!;
    const resting = (index: number) => () =>
      api.selectedSnap() === index &&
      Math.round(
        slides[index]!.getBoundingClientRect().left - viewport.getBoundingClientRect().left,
      ) === 0 &&
      !viewport.getAttribute("data-carousel-state");
    const report = () => ({
      selected: api.selectedSnap(),
      scrollLeft: viewport.scrollLeft,
      orders: slides.map((slide) => slide.style.order),
      state: viewport.getAttribute("data-carousel-state"),
    });

    // each click lands before the last one's scroll has finished
    for (let i = 0; i < 7; i++) {
      next.click();
      await new Promise((resolve) => setTimeout(resolve, 110));
    }
    await until(resting(7 % SLIDES), 4000, report);

    for (let i = 0; i < 6; i++) {
      prev.click();
      await new Promise((resolve) => setTimeout(resolve, 110));
    }
    await until(resting((((7 - 6) % SLIDES) + SLIDES) % SLIDES), 4000, report);
    expect(slides).toHaveLength(SLIDES);
  });

  const template = (dot = "") =>
    `<div data-carousel-slot="dots" data-carousel-dots-variant="thumbnails"><button type="button"
      data-carousel-slot="dot" aria-label="Show item">${dot}</button></div>`;
  const dotsOf = (root: Element) => [
    ...root.querySelectorAll<HTMLElement>("[data-carousel-slot~='dot']"),
  ];

  it("fills a single thumbnail from each slide, numbers its name, and restores it on teardown", () => {
    const gif = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    const root = mount(`<div data-ui="carousel" style="width: 300px">
      <div data-carousel-slot="viewport"><div data-carousel-slot="container">
        <div data-carousel-slot="slide" data-carousel-thumbnail-src="${gif}#own"><img alt="a" src="${gif}#slide" /></div>
        <div data-carousel-slot="slide"><img alt="b" src="${gif}#image" srcset="${gif} 1w" /></div>
        <div data-carousel-slot="slide"><video poster="${gif}#poster"></video></div>
        <div data-carousel-slot="slide">Text</div>
      </div></div>${template()}</div>`);
    Carousel.init(root.parentElement!);
    const dots = dotsOf(root);
    expect(dots.map((dot) => dot.querySelector("img")?.getAttribute("src")?.split("#")[1])).toEqual(
      ["own", "image", "poster", undefined],
    );
    expect(dots[1]!.querySelector("img")!.hasAttribute("srcset")).toBe(true);
    expect(dots.slice(0, 3).every((dot) => dot.querySelector("img")!.alt === "")).toBe(true);
    expect(dots[3]!.textContent).toBe("4");
    expect(dots.map((dot) => dot.getAttribute("aria-label"))).toEqual([
      "Show item 1",
      "Show item 2",
      "Show item 3",
      "Show item 4",
    ]);
    Carousel.destroyRoot(root);
    expect(dotsOf(root)).toHaveLength(1);
    expect(dotsOf(root)[0]!.childNodes).toHaveLength(0);
    expect(dotsOf(root)[0]!.getAttribute("aria-label")).toBe("Show item");
    Carousel.initRoot(root);
    expect(dotsOf(root)).toHaveLength(4);
  });

  it("keeps a template's own content, and draws no thumbnail for a single slide", () => {
    const { root } = setup("", template("<b>x</b>"));
    expect(dotsOf(root).filter((dot) => dot.querySelector("b"))).toHaveLength(SLIDES);
    root._carouselController?.abort();
    const one = mount(`<div data-ui="carousel"><div data-carousel-slot="viewport">
      <div data-carousel-slot="container"><div data-carousel-slot="slide">1</div></div></div>${template()}</div>`);
    Carousel.init(one.parentElement!);
    expect(dotsOf(one)).toHaveLength(0);
    Carousel.destroyRoot(one);
    expect(dotsOf(one)).toHaveLength(1);
  });

  it("has one thumbnail per slide and one dot per snap when several slides are in view", async () => {
    const root = mount(carouselHtml().replace(/<\/div>$/, `${template()}</div>`));
    root.style.setProperty("--ui-carousel-slides", "2");
    Carousel.init(root.parentElement!);
    const thumbnails = [
      ...root.querySelectorAll<HTMLElement>("[data-carousel-dots-variant] > button"),
    ];
    const plain = root.querySelectorAll(
      "[data-carousel-slot='dots']:not([data-carousel-dots-variant]) > *",
    );
    expect(thumbnails).toHaveLength(SLIDES);
    expect(plain).toHaveLength(SLIDES - 1);
    thumbnails[2]!.click();
    await until(() => root._carousel!.selectedSnap() === 2);
    expect(thumbnails[2]!.getAttribute("aria-current")).toBe("true");
    // the last slide shares the last snap with the one before it
    thumbnails[4]!.click();
    await until(() => root._carousel!.selectedSnap() === 3);
    expect(thumbnails[3]!.getAttribute("aria-current")).toBe("true");
  });

  it("thumbnails follow a looped and a right-to-left track", async () => {
    const root = mount(
      `<div dir="rtl">${carouselHtml('data-carousel-loop="true"').replace(/<\/div>$/, `${template()}</div>`)}</div>`,
    );
    Carousel.init(root);
    const carousel = root.querySelector("[data-ui]")!;
    const thumbnails = [
      ...root.querySelectorAll<HTMLElement>("[data-carousel-dots-variant] > button"),
    ];
    thumbnails[4]!.click();
    await until(() => carousel._carousel!.selectedSlide() === 4);
    expect(thumbnails[4]!.getAttribute("aria-current")).toBe("true");
  });

  it("plain dots mark the current one and get a name each", () => {
    const { root } = setup();
    const dots = dotsOf(root);
    expect(dots[0]!.getAttribute("aria-current")).toBe("true");
    expect(dots.filter((dot) => dot.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it('data-carousel-snap: "free" turns snapping off; a thumbnail strip is free unless it sets "slide"', () => {
    const free = (el: Element) => (el.getAttribute("data-carousel-state") ?? "").includes("free");
    const strip = (root: Element) =>
      root.querySelector("[data-carousel-slot='dots'] [data-carousel-slot='viewport']")!;

    const plain = setup("", thumbnailsHtml);
    expect(free(plain.viewport)).toBe(false);
    expect(free(strip(plain.root))).toBe(true);
    plain.root._carouselController?.abort();

    const swapped = setup(
      'data-carousel-snap="free"',
      thumbnailsHtml.replace("<div", '<div data-carousel-dots-snap="slide"'),
    );
    expect(free(swapped.viewport)).toBe(true);
    expect(style(swapped.viewport, "scroll-snap-type")).toBe("none");
    expect(free(strip(swapped.root))).toBe(false);
  });

  it("free: a flick coasts on from the release speed, slows steadily, and rests on the end", async () => {
    const { viewport } = setup('data-carousel-snap="free"');
    const max = viewport.scrollWidth - viewport.clientWidth;
    const resting = () => !(viewport.getAttribute("data-carousel-state") ?? "").includes("gliding");

    await drag(viewport, { dx: -60, steps: 6, interval: 12 });
    const released = viewport.scrollLeft;
    // sampled per frame: no stall after the release, and no speeding back up
    const moves: number[] = [];
    let last = released;
    for (let i = 0; i < 12; i++) {
      await frame();
      moves.push(viewport.scrollLeft - last);
      last = viewport.scrollLeft;
    }
    expect(moves.slice(0, 3).some((move) => move > 1)).toBe(true);
    expect(Math.max(...moves.slice(6))).toBeLessThanOrEqual(Math.max(...moves.slice(0, 6)));
    await until(resting, 4000, () => viewport.scrollLeft);
    expect(viewport.scrollLeft).toBeGreaterThan(released + 20);
    expect(viewport.scrollLeft).toBeLessThan(max);

    // a hard flick stops exactly on the end, not short of it
    await drag(viewport, { dx: -260, steps: 4, interval: 6 });
    await until(
      () => resting() && viewport.scrollLeft === max,
      4000,
      () => [viewport.scrollLeft, max],
    );

    // a release with no speed stays put and leaves no glide behind
    // (the travel includes the drag's start threshold, so a little under 50px)
    await drag(viewport, { dx: 50, hold: 150 });
    await until(resting);
    const at = viewport.scrollLeft;
    expect(at).toBeGreaterThanOrEqual(max - 50);
    expect(at).toBeLessThan(max - 20);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(viewport.scrollLeft).toBe(at);
  });

  /** Where a slide sits against the viewport's start edge; 0 is the slide at rest. */
  const offsetOf = (slide: Element, viewport: Element) =>
    Math.round(slide.getBoundingClientRect().left - viewport.getBoundingClientRect().left);
  const quiet = (viewport: Element) =>
    !/gliding|settling|dragging/.test(viewport.getAttribute("data-carousel-state") ?? "");
  const spring = "--ui-carousel-settle-duration: 400ms; --ui-carousel-settle-ease: linear;";

  it("loop: a drag past the end of the track still rests on a slide", async () => {
    const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
    root.querySelector<HTMLElement>("[data-carousel-slot='container']")!.style.cssText += spring;
    // the pull the track gives past its last slide springs back while the loop re-centres
    await drag(viewport, { dx: -1100, steps: 6, interval: 12 });
    const landing = api.selectedSlide();
    await until(
      () => quiet(viewport) && viewport.getAnimations({ subtree: true }).length === 0,
      4000,
      () => [viewport.scrollLeft, viewport.getAttribute("data-carousel-state"), api.snapList()],
    );
    expect(api.snapList()).toEqual([0, 300, 600, 900, 1200]);
    expect(api.selectedSlide()).toBe(landing);
    expect(offsetOf(slides[api.selectedSlide()]!, viewport)).toBe(0);

    // and the next drag moves on from there
    const from = api.selectedSlide();
    await drag(viewport, { dx: -80, steps: 4, interval: 8 });
    await until(() => quiet(viewport) && api.selectedSlide() === (from + 1) % SLIDES);
    expect(offsetOf(slides[api.selectedSlide()]!, viewport)).toBe(0);
  });

  for (const [name, attrs, dir, travel] of [
    ["the end", "", "ltr", { dx: -200 }],
    ["the end, right to left", "", "rtl", { dx: 200 }],
    ["the end, vertical", 'data-carousel-axis="y"', "ltr", { dy: -90 }],
  ] as const) {
    it(`a drag past ${name} gives, springs back, and rests on the last slide`, async () => {
      const wrapper = mount(`<div dir="${dir}">${carouselHtml(attrs)}</div>`);
      const viewport = wrapper.querySelector<HTMLElement>("[data-carousel-slot='viewport']")!;
      const container = viewport.firstElementChild as HTMLElement;
      if (attrs) viewport.style.blockSize = "100px";
      container.style.cssText += spring;
      Carousel.init(wrapper);
      const api = wrapper.querySelector("[data-ui]")!._carousel!;
      const last = container.lastElementChild!;
      const gap = () => {
        const box = viewport.getBoundingClientRect();
        const slide = last.getBoundingClientRect();
        return Math.round(Math.max(Math.abs(slide.left - box.left), Math.abs(slide.top - box.top)));
      };
      api.goTo(SLIDES - 1, true);
      await until(() => gap() === 0);

      const at = await drag(viewport, { ...travel, steps: 4, interval: 8, keepDown: true });
      expect(gap()).toBeGreaterThan(8);
      pointerUp(at);
      expect(api.selectedSlide()).toBe(SLIDES - 1);

      // caught again on its way back, then let go
      await frame();
      await drag(viewport, { ...travel, steps: 4, interval: 8 });
      await until(
        () => quiet(viewport),
        3000,
        () => viewport.getAttribute("data-carousel-state"),
      );
      expect(gap()).toBe(0);
      expect(viewport.getAttribute("data-carousel-state") ?? "").not.toContain("pulled");

      // and it still goes back
      api.goToPrev();
      await until(() => quiet(viewport) && api.selectedSlide() === SLIDES - 2 && gap() >= 100);
    });
  }

  for (const [name, dx, by] of [
    ["next", -80, 1],
    ["previous", 80, -1],
  ] as const) {
    it(`loop: drags in quick succession each move to the ${name} slide`, async () => {
      const { root, viewport, slides, api } = setup('data-carousel-loop="true"');
      root.querySelector<HTMLElement>("[data-carousel-slot='container']")!.style.cssText += spring;
      const count = 8;
      for (let i = 1; i <= count; i++) {
        await drag(viewport, { dx, steps: 4, interval: 8 });
        const wanted = (((i * by) % SLIDES) + SLIDES) % SLIDES;
        expect(api.selectedSlide(), `drag ${i}`).toBe(wanted);
        // the next one catches the track early or late in its scroll
        for (let wait = 0; wait < 3 + (i % 4) * 3; wait++) await frame();
      }
      const last = (((count * by) % SLIDES) + SLIDES) % SLIDES;
      await until(() => quiet(viewport));
      await new Promise((resolve) => setTimeout(resolve, 450));
      expect(api.selectedSlide()).toBe(last);
      expect(offsetOf(slides[last]!, viewport)).toBe(0);
    });
  }

  it("a flick back while the track moves on returns to the slide it left", async () => {
    for (const attrs of ["", 'data-carousel-loop="true"']) {
      const { viewport, slides, api } = setup(attrs);
      api.goTo(1, true);
      await until(() => quiet(viewport) && offsetOf(slides[1]!, viewport) === 0);
      await drag(viewport, { dx: -80, steps: 4, interval: 8 });
      expect(api.selectedSlide()).toBe(2);
      await frame();
      await drag(viewport, { dx: 80, steps: 4, interval: 8 });
      expect(api.selectedSlide()).toBe(1);
      await until(() => quiet(viewport) && offsetOf(slides[1]!, viewport) === 0);
    }
  });

  it("teardown restores the markup", () => {
    const { root, slides } = setup('data-carousel-loop="true"');
    root._carouselController!.abort();
    expect(root._carousel).toBeUndefined();
    expect(slides.every((slide) => !slide.style.order && !slide.inert)).toBe(true);
    expect(root.querySelectorAll("[data-carousel-slot='dot']")).toHaveLength(1);
  });
});
