"use strict";

/**
 * @fileoverview The lightbox: a trigger anywhere in it opens the stage at its
 * target, from an id, a URL, its own image, or an inert copy; the stage works
 * with and without a carousel; and closing moves only a carousel.
 */

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { frame, lengthPx, mount, settled, style, useCss, useKit } from "../../../test/browser.ts";
import { drag, pointerUp } from "../../../test/pointer.ts";
import "../../base/dialog-lifecycle.ts";
import { oldLightbox } from "../../../../cli/src/codemods/lightbox.fixture.ts";
import { rewriteLightboxes } from "../../../../cli/src/codemods/lightbox.ts";
import { inertCopy, mediaType } from "./lightbox.ts";

const GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const img = (name: string) => `<img src="${GIF}#${name}" alt="${name}" />`;
const trigger = (inner: string, attrs = "") =>
  `<button type="button" data-lightbox-slot="trigger" ${attrs}>${inner}</button>`;
const target = (id: string, inner = id) =>
  `<figure id="${id}" data-lightbox-slot="target" data-carousel-slot="slide">${inner}</figure>`;
const stage = (targets = "") => `<dialog id="stage" data-ui="dialog" data-lightbox-slot="stage"
    data-dialog-size="bleed" aria-label="Stage"><div data-dialog-slot="content">
    <ui-carousel>
      <div data-carousel-slot="viewport"><div data-carousel-slot="container">${targets}</div></div>
      <button type="button" data-ui="button" data-lightbox-slot="prev" data-carousel-slot="prev">p</button>
      <button type="button" data-ui="button" data-lightbox-slot="next" data-carousel-slot="next">n</button>
      <div data-lightbox-slot="thumbnails" data-carousel-slot="dots" data-carousel-dots-variant="thumbnails">
        <div data-carousel-slot="viewport"><div data-carousel-slot="container">
          <button type="button" data-carousel-slot="dot" aria-label="Show item"></button>
        </div></div></div>
    </ui-carousel></div>
    <button type="button" data-lightbox-slot="close" command="close" commandfor="stage">x</button>
  </dialog>`;
const bareStage = (targets = "") => `<dialog id="stage" data-ui="dialog" data-lightbox-slot="stage"
    aria-label="Stage"><div data-dialog-slot="content">${targets}</div></dialog>`;

function setup(inner: string, dialog = stage()) {
  const root = mount(`<ui-lightbox>${inner}${dialog}</ui-lightbox>`);
  const el = root.querySelector<HTMLDialogElement>("#stage")!;
  const targets = () => [...el.querySelectorAll<HTMLElement>("[data-lightbox-slot~='target']")];
  return {
    root,
    stage: el,
    targets,
    triggers: [...root.querySelectorAll<HTMLElement>("[data-lightbox-slot~='trigger']")],
    /** What each target shows: its id, its media's name, or its text. */
    names: () =>
      targets().map(
        (node) =>
          node.id ||
          node.querySelector("img")?.alt ||
          node.querySelector("video")?.getAttribute("aria-label") ||
          node.textContent!.trim(),
      ),
    current: () => {
      const carousel = el.querySelector("ui-carousel")!;
      return carousel._carousel!.selectedSlide();
    },
  };
}

async function open(el: HTMLElement): Promise<void> {
  el.click();
  await wait(60);
}

async function close(dialog: HTMLDialogElement): Promise<void> {
  dialog.close();
  await wait(60);
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("lightbox", () => {
  useKit();
  useCss(
    `dialog, dialog *, dialog::backdrop, [data-lightbox-slot] img { transition: none !important; }`,
  );

  it("opens the stage at the pressed trigger, wherever it sits, and makes nothing before", async () => {
    const box = setup(
      `<p>Text</p><ul><li>${trigger(img("a"))}</li><li>${trigger(img("b"))}</li></ul><button type="button">Other</button>
       <section>${trigger(img("c"))}</section>`,
    );
    expect(box.targets()).toHaveLength(0);
    box.root.querySelectorAll<HTMLElement>("button")[2]!.click();
    expect(box.stage.open, "other buttons do nothing").toBe(false);
    await open(box.triggers[2]!);
    expect(box.stage.open).toBe(true);
    expect(box.names()).toEqual(["a", "b", "c"]);
    expect(box.current()).toBe(2);
    await close(box.stage);
    await open(box.triggers[1]!);
    expect(box.current(), "again, at another").toBe(1);
    expect(box.targets(), "made once").toHaveLength(3);
  });

  it("finds an authored target by id, loads a src, and copies an image or the trigger", async () => {
    const box = setup(
      trigger(img("a"), 'data-lightbox-target-id="authored"') +
        trigger(img("clip"), `data-lightbox-target-src="/missing.mp4?x=1"`) +
        trigger(img("photo"), `data-lightbox-target-src="${GIF}#large"`) +
        trigger(img("own")) +
        trigger("Just text"),
      stage(target("authored")),
    );
    await open(box.triggers[0]!);
    expect(box.names()).toEqual(["authored", "clip", "photo", "own", "Just text"]);
    const [, video, photo, own, text] = box.targets();
    const player = video!.querySelector("video")!;
    expect([player.controls, player.playsInline, player.preload]).toEqual([true, true, "metadata"]);
    expect(player.autoplay).toBe(false);
    expect(player.dataset.draggable).toBe("false");
    expect(photo!.querySelector("img")!.getAttribute("src")).toBe(`${GIF}#large`);
    expect(own!.querySelector("img")!.getAttribute("src")).toBe(`${GIF}#own`);
    expect(text!.querySelector("button")).toBeNull();
  });

  it("falls back to the trigger's image when the id isn't in the stage", async () => {
    const box = setup(trigger(img("a"), 'data-lightbox-target-id="gone"') + trigger(img("b")));
    await open(box.triggers[0]!);
    expect(box.names()).toEqual(["a", "b"]);
  });

  it("keeps a picture's sources and sizes its image for the stage", async () => {
    const box = setup(
      trigger(`<picture><source srcset="${GIF} 1w" sizes="10vw" type="image/gif" />
        <img src="${GIF}#a" alt="a" style="--size: 4" class="x" sizes="10vw" /></picture>`),
      bareStage(),
    );
    await open(box.triggers[0]!);
    const [source, image] = [
      box.stage.querySelector("picture source")!,
      box.stage.querySelector("picture img")!,
    ];
    expect(source.getAttribute("srcset")).toBe(`${GIF} 1w`);
    expect(source.getAttribute("sizes")).toBe("100vw");
    expect(image.hasAttribute("style") || image.hasAttribute("class")).toBe(false);
  });

  it("puts made targets in the triggers' order around authored ones, and shares equal ones", async () => {
    const box = setup(
      trigger(img("a")) +
        trigger(img("b"), 'data-lightbox-target-id="one"') +
        trigger(img("c")) +
        trigger(img("d"), 'data-lightbox-target-id="two"') +
        trigger(img("e"), `data-lightbox-target-src="${GIF}#e"`) +
        trigger(img("f"), `data-lightbox-target-src="${GIF}#e"`) +
        trigger(img("g"), 'data-lightbox-target-id="one"'),
      stage(target("one") + target("two") + target("three")),
    );
    await open(box.triggers[5]!);
    expect(box.names()).toEqual(["a", "one", "c", "two", "e", "three"]);
    expect(box.current()).toBe(4);
    await close(box.stage);
    await open(box.triggers[6]!);
    expect(box.names(), "the order holds").toEqual(["a", "one", "c", "two", "e", "three"]);
    expect(box.current()).toBe(1);
  });

  it("follows triggers added, changed, and removed between openings", async () => {
    const box = setup(trigger(img("a")) + trigger(img("b")));
    await open(box.triggers[0]!);
    await close(box.stage);
    box.triggers[1]!.insertAdjacentHTML("beforebegin", trigger(img("new")));
    box.triggers[1]!.querySelector("img")!.alt = "changed";
    await open(box.triggers[1]!);
    expect(box.names()).toEqual(["a", "new", "changed"]);
    expect(box.current()).toBe(2);
    expect(box.stage.querySelectorAll("[data-carousel-slot='dot']")).toHaveLength(3);
    await close(box.stage);
    box.triggers[0]!.remove();
    await open(box.triggers[1]!);
    expect(box.names()).toEqual(["new", "changed"]);
    expect(box.current()).toBe(1);
  });

  it("draws thumbnails from the triggers' images, and marks the current one", async () => {
    const box = setup(
      trigger(img("a"), 'data-lightbox-target-id="one"') + trigger(img("b")) + trigger("Text"),
      stage(target("one", "words")),
    );
    await open(box.triggers[1]!);
    const dots = [...box.stage.querySelectorAll("[data-carousel-slot='dot']")];
    expect(dots.map((dot) => dot.querySelector("img")?.src.split("#")[1])).toEqual([
      "a",
      "b",
      undefined,
    ]);
    expect(dots[2]!.textContent).toBe("3");
    expect(dots.map((dot) => dot.getAttribute("aria-current"))).toEqual([null, "true", null]);
  });

  it("leaves a nested lightbox's triggers to it", async () => {
    const root = mount(`<ui-lightbox id="outer">${trigger(img("a"))}
      <ui-lightbox id="inner">${trigger(img("b"), "data-inner")}<dialog id="in" data-ui="dialog" data-lightbox-slot="stage"><div data-dialog-slot="content"></div></dialog></ui-lightbox>
      <dialog id="out" data-ui="dialog" data-lightbox-slot="stage"><div data-dialog-slot="content"></div></dialog></ui-lightbox>`);
    const dialog = (id: string) => root.querySelector<HTMLDialogElement>(`#${id}`)!;
    await open(root.querySelector<HTMLElement>("[data-inner]")!);
    expect([dialog("in").open, dialog("out").open]).toEqual([true, false]);
    await close(dialog("in"));
    await open(root.querySelector<HTMLElement>("[data-lightbox-slot='trigger']")!);
    expect([dialog("in").open, dialog("out").open]).toEqual([false, true]);
    expect(dialog("out").querySelectorAll("img")).toHaveLength(1);
  });

  it("opens from a link, and leaves a modified click to the browser", () => {
    const box = setup(`<a href="#full" data-lightbox-slot="trigger">${img("a")}</a>`);
    const click = (init: MouseEventInit = {}) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
      let prevented = false;
      const guard = (e: Event) => {
        prevented = e.defaultPrevented;
        e.preventDefault();
      };
      document.addEventListener("click", guard, { once: true });
      box.triggers[0]!.querySelector("img")!.dispatchEvent(event);
      return prevented;
    };
    for (const key of ["metaKey", "ctrlKey", "shiftKey"]) {
      expect(click({ [key]: true }), key).toBe(false);
      expect(box.stage.open, key).toBe(false);
    }
    expect(click()).toBe(true);
    expect(box.stage.open).toBe(true);
  });

  it("works with command and commandfor on the trigger", async () => {
    const attrs = 'command="show-modal" commandfor="stage"';
    const box = setup(trigger(img("a"), attrs) + trigger(img("b"), attrs));
    await userEvent.click(box.triggers[1]!);
    await wait(60);
    expect(box.stage.open).toBe(true);
    expect(box.current()).toBe(1);
  });

  it("ignores a disabled trigger and a click another script handled", () => {
    const box = setup(trigger(img("a"), 'aria-disabled="true"') + trigger(img("b")));
    box.triggers[0]!.click();
    box.triggers[1]!.addEventListener("click", (event) => event.preventDefault());
    box.triggers[1]!.click();
    expect(box.stage.open).toBe(false);
  });

  it("hides the controls that move between targets when there is one", async () => {
    const box = setup(trigger(img("a")));
    await open(box.triggers[0]!);
    for (const slot of ["prev", "next", "thumbnails"]) {
      const part = box.stage.querySelector(`[data-lightbox-slot='${slot}']`)!;
      expect(style(part, "display"), slot).toBe("none");
    }
    expect(style(box.stage.querySelector("[data-lightbox-slot='close']")!, "display")).not.toBe(
      "none",
    );
    expect(style(box.targets()[0]!.querySelector("img")!, "opacity")).toBe("1");
  });

  it("without a carousel, shows only the pressed trigger's target", async () => {
    const box = setup(
      trigger("One", 'data-lightbox-target-id="one"') + trigger(img("b")),
      bareStage(`<div id="one" data-lightbox-slot="target">Words</div>`),
    );
    const shown = () => box.targets().map((node) => style(node, "display") !== "none");
    await open(box.triggers[1]!);
    expect(shown()).toEqual([false, true]);
    expect(style(box.targets()[1]!.querySelector("img")!, "opacity")).toBe("1");
    await close(box.stage);
    await open(box.triggers[0]!);
    expect(shown()).toEqual([true, false]);
  });

  it("shows every target's media while the carousel's script hasn't run", () => {
    const root = mount(
      `<div data-ui="lightbox">${stage(target("one", img("a")))
        .replace("ui-carousel", "div data-ui='carousel'")
        .replace("</ui-carousel>", "</div>")}</div>`,
    );
    const dialog = root.querySelector("dialog")!;
    const picture = root.querySelector("#one img")!;
    dialog.setAttribute("open", "");
    expect(style(picture, "opacity")).toBe("1");
    const carousel = root.querySelector("[data-ui='carousel']")!;
    carousel.setAttribute("data-carousel-init", "");
    expect(style(picture, "opacity")).toBe("0");
    root.querySelector("#one")!.setAttribute("data-carousel-state", "in-view snapped");
    expect(style(picture, "opacity")).toBe("1");
  });

  it("pauses a video when its slide is left and when the stage closes", async () => {
    const box = setup(
      trigger(img("clip"), 'data-lightbox-target-src="/missing.mp4"') + trigger(img("b")),
    );
    await open(box.triggers[0]!);
    const pause = vi.spyOn(box.stage.querySelector("video")!, "pause");
    box.stage.querySelector("ui-carousel")!._carousel!.goTo(1, true);
    expect(pause).toHaveBeenCalledTimes(1);
    await close(box.stage);
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it("takes a press between two targets while the track moves, and leaves it to the backdrop at rest", async () => {
    const box = setup([1, 2, 3].map((n) => trigger(img(`${n}`))).join(""));
    await open(box.triggers[1]!);
    const viewport = box.stage.querySelector<HTMLElement>("[data-carousel-slot='viewport']")!;
    expect(style(viewport, "pointer-events")).toBe("none");
    const at = await drag(viewport, { dx: -60, keepDown: true });
    pointerUp(at);
    expect(style(viewport, "pointer-events")).toBe("auto");
    await expect.poll(() => style(viewport, "pointer-events"), { timeout: 3000 }).toBe("none");
  });

  it("on close, returns to the opener in a grid", async () => {
    const box = setup([1, 2, 3].map((n) => trigger(img(`${n}`))).join(""));
    box.triggers[0]!.focus();
    await open(box.triggers[0]!);
    box.stage.querySelector("ui-carousel")!._carousel!.goTo(2, true);
    await close(box.stage);
    expect(document.activeElement).toBe(box.triggers[0]);
  });

  it.each(["", 'data-carousel-loop="true"'])(
    "on close, moves a carousel of triggers to the last target seen (%s)",
    async (loop) => {
      const box = setup(`<ui-carousel id="page" style="width: 300px" ${loop}>
        <div data-carousel-slot="viewport"><div data-carousel-slot="container">
          ${[1, 2, 3, 4].map((n) => `<div data-carousel-slot="slide">${trigger(img(`${n}`))}</div>`).join("")}
        </div></div></ui-carousel>`);
      const page = box.root.querySelector("#page")!;
      box.triggers[0]!.focus();
      await open(box.triggers[0]!);
      box.stage.querySelector("ui-carousel")!._carousel!.goTo(2, true);
      await close(box.stage);
      expect(page._carousel!.selectedSlide()).toBe(2);
      expect(document.activeElement).toBe(box.triggers[2]);
    },
  );

  it("removes what it made when it leaves the page", async () => {
    const box = setup(
      trigger(img("a")) + trigger(img("b"), 'data-lightbox-target-id="one"'),
      stage(target("one")),
    );
    await open(box.triggers[0]!);
    await close(box.stage);
    const parent = box.root.parentElement!;
    box.root.remove();
    expect(box.names()).toEqual(["one"]);
    expect(box.targets()[0]!.hasAttribute("data-carousel-thumbnail-src")).toBe(false);
    parent.append(box.root);
    await open(box.triggers[0]!);
    expect(box.names()).toEqual(["a", "one"]);
  });

  it("resets a plain trigger, and leaves a button's own look", () => {
    const root = mount(
      `<ui-lightbox>${trigger(img("a"))}${trigger("Open", 'data-ui="button"')}</ui-lightbox>`,
    );
    const [plain, button] = root.querySelectorAll("button");
    expect(style(root, "display")).toBe("block");
    expect(Number.parseFloat(style(plain!, "border-radius"))).toBeCloseTo(
      lengthPx("var(--ui-lightbox-trigger-radius)"),
      1,
    );
    expect(style(plain!, "padding-left")).toBe("0px");
    expect(style(button!, "padding-left")).not.toBe("0px");
    expect([style(plain!, "cursor"), style(button!, "cursor")]).toEqual(["zoom-in", "zoom-in"]);
  });

  it("leaves a hovered trigger image unfiltered, so a group filter tier owns it", async () => {
    const root = mount(`<ui-lightbox>${trigger(img("a"), 'data-ui="group"')}</ui-lightbox>`);
    const image = root.querySelector("img")!;
    image.setAttribute("style", "--w: 20; --h: 20; --group-filter--hover: blur(1px)");
    expect(style(image, "filter")).toBe("none");
    await userEvent.hover(root.querySelector("button")!);
    expect(style(image, "filter")).toBe("blur(1px)");
    await userEvent.unhover(root.querySelector("button")!);
  });

  it("centers the counter in its box, in both writing directions", () => {
    for (const dir of ["ltr", "rtl"]) {
      const root = mount(
        `<ui-lightbox dir="${dir}" style="position: relative; inline-size: 400px; block-size: 100px"><span data-lightbox-slot="counter">2 / 12</span></ui-lightbox>`,
      );
      const box = root.getBoundingClientRect();
      const counter = root.firstElementChild!.getBoundingClientRect();
      expect(counter.width, dir).toBeLessThan(200);
      expect(counter.left + counter.width / 2, dir).toBeCloseTo(box.left + box.width / 2, 0);
    }
  });
});

describe("lightbox, with transitions", () => {
  useKit();

  it("opens, closes, and opens again at another target", async () => {
    const box = setup([1, 2, 3].map((n) => trigger(img(`${n}`))).join(""));
    for (const index of [2, 1, 0]) {
      await open(box.triggers[index]!);
      await settled(box.stage);
      expect(box.current()).toBe(index);
      box.stage.close();
      await settled(box.stage);
      await frame();
      expect(style(box.stage, "display")).toBe("none");
    }
  });
});

describe("a lightbox from before the stage, converted by the codemod", () => {
  useKit();

  it("opens each picture at the written target, and its thumbnails work", async () => {
    const markup = rewriteLightboxes(oldLightbox(3)).output.replaceAll(
      /src="[^"]*"/g,
      `src="${GIF}"`,
    );
    const root = mount(markup);
    const dialog = root.querySelector<HTMLDialogElement>("dialog")!;
    const triggers = root.querySelectorAll<HTMLElement>("[data-lightbox-slot='trigger']");
    const selected = () => dialog.querySelector("ui-carousel")!._carousel!.selectedSlide();
    await open(triggers[1]!);
    expect(dialog.open).toBe(true);
    expect(selected()).toBe(1);
    expect(dialog.querySelectorAll("[data-lightbox-slot='target']")).toHaveLength(3);
    const dots = dialog.querySelectorAll<HTMLElement>("[data-carousel-slot='dot']");
    expect([...dots].map((dot) => dot.getAttribute("aria-current"))).toEqual([null, "true", null]);
    dots[2]!.click();
    await vi.waitFor(() => expect(selected()).toBe(2));
    dialog.close();
    await settled(dialog);
    const page = root.querySelector("ui-carousel")!;
    expect(page._carousel!.selectedSlide(), "the page's carousel follows").toBe(2);
  });
});

describe("lightbox helpers", () => {
  it.each([
    ["/a.mp4", null, "video"],
    ["/a.WEBM?v=1#t=2", null, "video"],
    ["/a.jpg?poster=b.mp4", null, "image"],
    ["https://cdn.example/abc", null, "image"],
    ["https://cdn.example/abc", "video", "video"],
    ["/a.mp4", "image", "image"],
  ] as const)("reads %s (%s) as %s", (src, type, kind) => {
    expect(mediaType(src, type)).toBe(kind);
  });

  it("copies the look and text, and nothing that acts", () => {
    const source =
      mount(`<div id="x" onclick="window.ran = 1" style="--p: 4" class="keep" contenteditable tabindex="0">
      <a href="/go" id="y">Link</a>
      <button type="button" data-ui="button group" name="n" command="show-modal" commandfor="z" popovertarget="q">Go</button>
      <input name="q" value="v" /><script>window.ran = 1</script><iframe src="about:blank"></iframe>
      <ui-card style="--bg: red">Card</ui-card><x-thing>Thing</x-thing><div popover>Hidden</div>
      <svg viewBox="0 0 1 1" role="img" onload="window.ran = 1"><a href="/go"><use href="#icon"></use></a></svg>
    </div>`);
    const copy = inertCopy(source, "div")!;
    document.body.append(copy);
    expect(
      copy.querySelectorAll("a, button, script, iframe, [popover], [id], [name]"),
    ).toHaveLength(0);
    const every = [copy, ...copy.querySelectorAll("*")];
    for (const el of every) {
      for (const { name } of el.attributes) {
        expect(name).not.toMatch(/^(on|command|popover|tabindex|contenteditable|id$)/);
      }
      expect(el.localName.includes("-")).toBe(false);
    }
    expect(copy.querySelector("input")!.disabled).toBe(true);
    expect(copy.querySelector("[data-ui='card']")!.getAttribute("style")).toBe("--bg: red");
    expect(copy.querySelector("[data-ui='group']")!.textContent).toBe("Go");
    expect(copy.querySelector("svg")!.getAttribute("role")).toBe("img");
    expect(copy.querySelector("use")!.getAttribute("href")).toBe("#icon");
    expect([copy.className, copy.getAttribute("style")]).toEqual(["keep", "--p: 4"]);
    expect(copy.hasAttribute("inert"), "screen readers can read it").toBe(false);
    expect("ran" in window).toBe(false);
    const focusable = every.filter(
      (el) => el instanceof HTMLElement && (el.focus(), document.activeElement === el),
    );
    expect(focusable).toHaveLength(0);
  });
});
