"use strict";

/**
 * @fileoverview Card: a variant stays on its element, an inline hook reaches a
 * nested card, the 1px border holds across variants, and utilities beat variants.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, userEvent } from "vite-plus/test/browser/context";
import {
  lengthPx,
  mount,
  parkPointer,
  scale,
  settled,
  style,
  tabTo,
  useCss,
  useKit,
} from "../../../test/browser.ts";

/** Vitest's `userEvent` can't hold a button down, and `:active` needs one (test/commands.ts). */
const held = commands as unknown as { mouseDown(): Promise<void>; mouseUp(): Promise<void> };

const background = (el: Element) => style(el, "background-color");

describe("card (claim 26)", () => {
  useKit();

  it("a variant stays on its element; an inline hook reaches a nested card", () => {
    const root = mount(`<div>
      <div data-ui="card" data-reference>r</div>
      <div data-ui="card" data-card-variant="muted" data-outer><div data-ui="card" data-inner>i</div></div>
      <div data-ui="card" style="--ui-card-bg: rgb(255, 0, 0)"><div data-ui="card" data-hooked>h</div></div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    expect(background(at("[data-outer]"))).not.toBe(background(at("[data-reference]")));
    expect(background(at("[data-inner]"))).toBe(background(at("[data-reference]")));
    expect(background(at("[data-hooked]"))).toBe("rgb(255, 0, 0)");
  });

  it("is bare by default; outline, muted, and floating each add padding, the radius, and one treatment", () => {
    const root = mount(`<div>
      <div data-ui="card" data-default>d</div>
      <div data-ui="card" data-card-variant="outline" data-outline>o</div>
      <div data-ui="card" data-card-variant="muted" data-muted>m</div>
      <div data-ui="card" data-card-variant="floating" data-floating>f</div>
      <div data-ui="card" data-card-variant="muted" data-utility style="--p: 2">u</div>
      <div data-swatch style="background-color: var(--color-border)"></div>
      <div data-swatch-muted style="background-color: var(--color-muted)"></div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    const inset = lengthPx("var(--space-md)");
    const radius = lengthPx("var(--radius-lg)");
    const border = background(at("[data-swatch]"));
    const transparent = "rgba(0, 0, 0, 0)";

    // every card keeps a 1px border, so variants line up; only its color changes
    for (const card of root.querySelectorAll('[data-ui="card"]')) {
      expect(style(card, "border-top-width")).toBe("1px");
    }

    const plain = at("[data-default]");
    expect(style(plain, "padding-top")).toBe("0px");
    expect(style(plain, "border-top-color")).toBe(transparent);
    expect(style(plain, "border-top-left-radius")).toBe("0px");
    expect(style(plain, "box-shadow")).toBe("none");

    const outline = at("[data-outline]");
    expect(Number.parseFloat(style(outline, "padding-top"))).toBeCloseTo(inset, 1);
    expect(Number.parseFloat(style(outline, "border-top-left-radius"))).toBeCloseTo(radius, 1);
    expect(style(outline, "border-top-color")).toBe(border);
    expect(style(outline, "box-shadow")).toBe("none");

    const muted = at("[data-muted]");
    expect(Number.parseFloat(style(muted, "padding-top"))).toBeCloseTo(inset, 1);
    expect(Number.parseFloat(style(muted, "border-top-left-radius"))).toBeCloseTo(radius, 1);
    expect(background(muted)).toBe(background(at("[data-swatch-muted]")));
    expect(style(muted, "border-top-color")).toBe(transparent);

    const floating = at("[data-floating]");
    expect(Number.parseFloat(style(floating, "padding-top"))).toBeCloseTo(inset, 1);
    expect(Number.parseFloat(style(floating, "border-top-left-radius"))).toBeCloseTo(radius, 1);
    expect(style(floating, "box-shadow")).not.toBe("none");
    expect(style(floating, "border-top-color")).toBe(border);

    expect(Number.parseFloat(style(at("[data-utility]"), "padding-top"))).toBeCloseTo(scale(2), 1);
  });

  it("takes --radius and --border-color utilities over its variant", () => {
    const root = mount(`<div>
      <div data-ui="card" data-radius style="--radius: 1.5">r</div>
      <div data-ui="card" data-card-variant="outline" data-colored style="--border-color: rgb(255, 0, 0)">c</div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    expect(Number.parseFloat(style(at("[data-radius]"), "border-top-left-radius"))).toBeCloseTo(
      lengthPx("var(--radius-sm)"),
      1,
    );
    expect(style(at("[data-colored]"), "border-top-color")).toBe("rgb(255, 0, 0)");
  });

  it("is a grid with the gap hook, or a --gap utility", () => {
    const root = mount(`<div>
      <div data-ui="card" data-default><p>a</p><p>b</p></div>
      <div data-ui="card" data-utility style="--gap: 4"><p>a</p><p>b</p></div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    expect(style(at("[data-default]"), "display")).toBe("grid");
    expect(Number.parseFloat(style(at("[data-default]"), "row-gap"))).toBeCloseTo(
      lengthPx("var(--ui-card-gap)"),
      1,
    );
    expect(Number.parseFloat(style(at("[data-utility]"), "row-gap"))).toBeCloseTo(scale(4), 1);
  });

  it("styles the <ui-card> tag like the data-ui form", () => {
    const root = mount(`<div>
      <div data-ui="card" data-card-variant="outline" data-attr>a</div>
      <ui-card data-card-variant="outline" data-tag>t</ui-card>
    </div>`);
    const attr = root.querySelector("[data-attr]")!;
    const tag = root.querySelector("[data-tag]")!;
    for (const property of [
      "display",
      "padding-top",
      "border-top-width",
      "border-top-color",
      "border-top-left-radius",
    ]) {
      expect(style(tag, property)).toBe(style(attr, property));
    }
  });

  it("keeps its padding with slots, and a media header bleeds to the edge", () => {
    const root = mount(`<div style="width: 320px">
      <ui-card data-card-variant="outline" data-media-card>
        <figure data-card-slot="header" data-media><img width="300" height="200" alt="" style="--size: 100%"></figure>
        <div data-card-slot="body" data-body>b</div>
        <footer data-card-slot="footer">f</footer>
      </ui-card>
      <ui-card data-card-variant="outline" data-captioned-card>
        <figure data-card-slot="header" data-captioned><img width="300" height="200" alt=""><figcaption>c</figcaption></figure>
      </ui-card>
      <ui-card data-card-variant="outline" style="--p: 2" data-small-card>
        <figure data-card-slot="header" data-small-media><img width="300" height="200" alt="" style="--size: 100%"></figure>
        <div data-card-slot="body">b</div>
      </ui-card>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    const inset = lengthPx("var(--space-md)");
    const px = (el: Element, property: string) => Number.parseFloat(style(el, property));
    const edges = (card: Element, media: Element) => {
      const c = card.getBoundingClientRect();
      const m = media.getBoundingClientRect();
      return {
        left: m.left - c.left - px(card, "border-left-width"),
        right: c.right - m.right - px(card, "border-right-width"),
        top: m.top - c.top - px(card, "border-top-width"),
      };
    };

    const card = at("[data-media-card]");
    expect(px(card, "padding-top")).toBeCloseTo(inset, 1);
    expect(style(at("[data-body]"), "padding-left")).toBe("0px");
    for (const gap of Object.values(edges(card, at("[data-media]")))) expect(gap).toBeCloseTo(0, 0);

    // a figure with a caption stays inside the padding
    expect(edges(at("[data-captioned-card]"), at("[data-captioned]")).left).toBeCloseTo(inset, 0);

    // --p sets the card's padding once, and the bleed follows it
    const small = at("[data-small-card]");
    expect(px(small, "padding-left")).toBeCloseTo(scale(2), 1);
    for (const gap of Object.values(edges(small, at("[data-small-media]"))))
      expect(gap).toBeCloseTo(0, 0);
  });

  it("lays a horizontal card out in two columns from sm up, and stacks below", () => {
    const card = (
      name: string,
    ) => `<ui-card data-card-variant="outline" data-card-orientation="horizontal" data-${name}>
      <figure data-card-slot="header" data-media><img width="300" height="200" alt="" style="--size: 100%"></figure>
      <div data-card-slot="body" data-body>
        b
        <ui-card data-card-variant="outline" data-nested><div data-card-slot="header" data-nested-header>h</div><div data-card-slot="body" data-nested-body>n</div></ui-card>
      </div>
      <footer data-card-slot="footer" data-footer>f</footer>
    </ui-card>`;
    const root = mount(`<div>
      <div style="--container-type: inline-size; width: 48rem">${card("wide")}</div>
      <div dir="rtl" style="--container-type: inline-size; width: 48rem">${card("rtl")}</div>
      <div style="--container-type: inline-size; width: 20rem">${card("narrow")}</div>
      <div style="--container-type: inline-size; width: 48rem">
        <ui-card data-card-variant="outline" data-card-orientation="horizontal" data-headless>
          <div data-card-slot="body" data-headless-body>b</div>
          <footer data-card-slot="footer" data-headless-footer>f</footer>
        </ui-card>
      </div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    const box = (selector: string) => at(selector).getBoundingClientRect();
    const px = (el: Element, property: string) => Number.parseFloat(style(el, property));

    const wide = at("[data-wide]");
    const cardBox = wide.getBoundingClientRect();
    const media = box("[data-wide] > [data-media]");
    const body = box("[data-wide] > [data-body]");
    const footer = box("[data-wide] > [data-footer]");
    expect(body.left).toBeGreaterThan(media.right);
    // the media bleeds on its three outer sides
    expect(media.left - cardBox.left).toBeCloseTo(px(wide, "border-left-width"), 0);
    expect(media.top - cardBox.top).toBeCloseTo(px(wide, "border-top-width"), 0);
    expect(cardBox.bottom - media.bottom).toBeCloseTo(px(wide, "border-bottom-width"), 0);
    expect(footer.left).toBeCloseTo(body.left, 0);
    expect(footer.top).toBeGreaterThanOrEqual(body.bottom - 0.5);
    // the footer pins to the bottom, inside the padding
    expect(cardBox.bottom - footer.bottom).toBeCloseTo(
      px(wide, "border-bottom-width") + px(wide, "padding-bottom"),
      0,
    );

    // a nested card keeps its own vertical layout
    expect(box("[data-wide] [data-nested-body]").top).toBeGreaterThanOrEqual(
      box("[data-wide] [data-nested-header]").bottom - 0.5,
    );
    expect(style(at("[data-wide] [data-nested-header]"), "grid-column-start")).toBe("auto");

    // in RTL the header column is on the right
    expect(box("[data-rtl] > [data-media]").left).toBeGreaterThan(
      box("[data-rtl] > [data-body]").right,
    );

    // below sm the card stacks
    const narrowMedia = box("[data-narrow] > [data-media]");
    const narrowBody = box("[data-narrow] > [data-body]");
    expect(narrowBody.top).toBeGreaterThanOrEqual(narrowMedia.bottom - 0.5);
    expect(narrowBody.left).toBeCloseTo(
      narrowMedia.left + px(at("[data-narrow]"), "padding-left"),
      0,
    );

    // without a header, a horizontal card stays one column
    const headless = box("[data-headless-body]");
    expect(box("[data-headless-footer]").top).toBeGreaterThanOrEqual(headless.bottom - 0.5);
    expect(headless.left - box("[data-headless]").left).toBeCloseTo(
      px(at("[data-headless]"), "border-left-width") + px(at("[data-headless]"), "padding-left"),
      0,
    );
  });

  it("a horizontal card's media header fills the card's height and crops to cover", () => {
    // a 2:1 image in a card made tall by its body: at its own ratio it would leave a gap
    const img = `<img width="400" height="200" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='200'/%3E">`;
    const card = (name: string, header: string) => `
      <div style="--container-type: inline-size; width: 48rem">
        <ui-card data-card-variant="outline" data-card-orientation="horizontal" data-${name}>
          ${header}
          <div data-card-slot="body" style="--h: 24rem">b</div>
        </ui-card>
      </div>`;
    const root = mount(`<div>
      ${card("bare", img.replace("<img", '<img data-card-slot="header"'))}
      ${card("figure", `<figure data-card-slot="header">${img}</figure>`)}
      ${card("wrapped", `<div data-card-slot="header">${img}</div>`)}
      <div style="--container-type: inline-size; width: 20rem">
        <ui-card data-card-variant="outline" data-card-orientation="horizontal" data-narrow>
          ${img.replace("<img", '<img data-card-slot="header"')}
          <div data-card-slot="body">b</div>
        </ui-card>
      </div>
    </div>`);
    for (const name of ["bare", "figure", "wrapped"]) {
      const cardEl = root.querySelector(`[data-${name}]`)!;
      const image = cardEl.querySelector("img")!;
      const cardBox = cardEl.getBoundingClientRect();
      const box = image.getBoundingClientRect();
      const border = Number.parseFloat(style(cardEl, "border-top-width"));
      expect(box.top - cardBox.top, name).toBeCloseTo(border, 0);
      expect(cardBox.bottom - box.bottom, name).toBeCloseTo(border, 0);
      expect(box.height / box.width, name).toBeGreaterThan(1);
      expect(style(image, "object-fit"), name).toBe("cover");
    }
    // the bare image spans its column like the wrapped forms
    const right = (name: string) =>
      root.querySelector(`[data-${name}] img`)!.getBoundingClientRect().right;
    expect(right("bare")).toBeCloseTo(right("figure"), 0);
    expect(right("bare")).toBeCloseTo(right("wrapped"), 0);
    // stacked below sm, a bare image keeps its own ratio
    const narrow = root.querySelector("[data-narrow] > img")!.getBoundingClientRect();
    expect(narrow.width / narrow.height).toBeCloseTo(2, 1);
  });

  it('names the default with data-card-orientation="vertical"', () => {
    const root = mount(`<div style="width: 320px">
      <ui-card data-plain><div data-card-slot="body">b</div></ui-card>
      <ui-card data-card-orientation="vertical" data-vertical><div data-card-slot="body">b</div></ui-card>
    </div>`);
    expect(style(root.querySelector("[data-vertical]")!, "grid-template-columns")).toBe(
      style(root.querySelector("[data-plain]")!, "grid-template-columns"),
    );
  });
});

describe("card states", () => {
  useKit();
  beforeEach(parkPointer);
  useCss(`
    .still [data-ui~="card"] { transition: none; }
    .theme {
      --ui-card-bg--hover: rgb(1, 1, 1);
      --ui-card-border-color--hover: rgb(1, 1, 2);
      --ui-card-shadow--hover: 0 0 1px rgb(1, 1, 3);
      --ui-card-bg--active: rgb(2, 1, 1);
      --ui-card-border-color--active: rgb(2, 1, 2);
      --ui-card-shadow--active: 0 0 1px rgb(2, 1, 3);
      --ui-card-bg--focus-visible: rgb(3, 1, 1);
      --ui-card-border-color--focus-visible: rgb(3, 1, 2);
      --ui-card-shadow--focus-visible: 0 0 1px rgb(3, 1, 3);
    }
  `);
  const VARIANTS = ["default", "outline", "muted", "floating"];
  const variantOf = (variant: string) =>
    variant === "default" ? "" : `data-card-variant="${variant}"`;
  const look = (el: Element) => ({
    bg: style(el, "background-color"),
    border: style(el, "border-block-start-color"),
    shadow: style(el, "box-shadow"),
  });
  const set = (n: number) => ({
    bg: `rgb(${n}, 1, 1)`,
    border: `rgb(${n}, 1, 2)`,
    shadow: expect.stringContaining(`rgb(${n}, 1, 3) 0px 0px 1px`) as unknown as string,
  });
  const ring = () =>
    `0px 0px 0px ${lengthPx("calc(var(--ring-offset-width) + var(--ring-width))")}px`;

  it.each(VARIANTS)("%s: unset, a link card keeps its look at every state", async (variant) => {
    const root = mount(`<div class="still">
      <div data-ui="card" ${variantOf(variant)} data-static>a</div>
      <a href="#x" data-ui="card" ${variantOf(variant)} data-link>a</a>
    </div>`);
    const still = look(root.querySelector("[data-static]")!);
    const link = root.querySelector<HTMLElement>("[data-link]")!;
    root.addEventListener("click", (event) => event.preventDefault());
    expect(look(link)).toEqual(still);
    await userEvent.hover(link);
    expect(look(link)).toEqual(still);
    await held.mouseDown();
    expect(look(link)).toEqual(still);
    await held.mouseUp();
  });

  it.each(VARIANTS)(
    "%s: set hooks reach a link and a button card, not a plain one",
    async (variant) => {
      const root = mount(`<div class="still theme">
      <a href="#x" data-ui="card" ${variantOf(variant)} data-link>a</a>
      <button type="button" data-ui="card" ${variantOf(variant)} data-button>a</button>
      <article tabindex="0" data-ui="card" ${variantOf(variant)} data-static>a</article>
      <a data-ui="card" ${variantOf(variant)} data-no-href>a</a>
      <a href="#x" aria-disabled="true" data-ui="card" ${variantOf(variant)} data-disabled>a</a>
    </div>`);
      const at = (selector: string) => root.querySelector<HTMLElement>(selector)!;
      root.addEventListener("click", (event) => event.preventDefault());
      const rest = look(at("[data-static]"));
      for (const selector of ["[data-link]", "[data-button]"]) {
        expect(look(at(selector))).toEqual(rest);
        await userEvent.hover(at(selector));
        expect(look(at(selector))).toEqual(set(1));
        await held.mouseDown();
        expect(look(at(selector))).toEqual(set(2));
        await held.mouseUp();
        await userEvent.unhover(at(selector));
      }
      for (const selector of ["[data-static]", "[data-no-href]", "[data-disabled]"]) {
        await userEvent.hover(at(selector));
        expect(look(at(selector)), selector).toEqual(rest);
      }
    },
  );

  it.each(VARIANTS)(
    "%s: set focus-visible hooks yield to hover, and the ring stays",
    async (variant) => {
      const root = mount(
        `<div class="still theme"><a href="#x" data-ui="card" ${variantOf(variant)}>a</a></div>`,
      );
      const link = root.querySelector("a")!;
      await tabTo(link);
      expect(look(link)).toEqual(set(3));
      expect(style(link, "box-shadow")).toContain(ring());
      await userEvent.hover(link);
      expect(look(link)).toEqual(set(1));
      expect(style(link, "box-shadow")).toContain(ring());
      await userEvent.unhover(link);
    },
  );

  it.each(VARIANTS)("%s: draws one focus ring, over its shadow", async (variant) => {
    const card = mount(`<a href="#x" data-ui="card" ${variantOf(variant)}>a</a>`);
    const rest = style(card, "box-shadow");
    await tabTo(card);
    const shadow = style(card, "box-shadow");
    expect(shadow).toContain(ring());
    if (rest !== "none") expect(shadow).toContain(rest);
    expect(style(card, "outline-style")).toBe("solid");
    expect(style(card, "outline-color")).toMatch(/\/ 0\)$|^rgba\(0, 0, 0, 0\)$/);
    card.blur();
    await settled(card);
    expect(style(card, "box-shadow")).toBe(rest);
  });

  it("the ring survives a --shadow utility, and an inset one is the outline, over the media", async () => {
    const root = mount(`<div>
      <a href="#x" data-ui="card" data-shadow style="--shadow: 0 4px 8px rgba(0, 0, 0, 0.2)">a</a>
      <a href="#x" data-ui="card" data-inset style="--focus-ring: -2">a</a>
    </div>`);
    const at = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    await tabTo(at("[data-shadow]"));
    expect(style(at("[data-shadow]"), "box-shadow")).toContain(ring());
    expect(style(at("[data-shadow]"), "box-shadow")).toContain("0px 4px 8px");
    at("[data-inset]").focus();
    await settled(at("[data-inset]"));
    expect(style(at("[data-inset]"), "outline-width")).toBe("2px");
    expect(style(at("[data-inset]"), "outline-offset")).toBe("-2px");
    expect(style(at("[data-inset]"), "outline-color")).not.toMatch(/\/ 0\)$|^rgba\(0, 0, 0, 0\)$/);
  });

  it("focus still shows on a card whose shadow is none", async () => {
    const root = mount(`<div style="color: rgb(9, 9, 9)">
      <a href="#x" data-ui="card" data-card-variant="floating" style="--shadow: none; --text: rgb(7, 8, 9)">a</a>
      <a href="#x" data-ui="card" style="--ui-card-shadow: none; --text: rgb(7, 8, 9)">a</a>
    </div>`);
    const [first, second] = [...root.children] as HTMLElement[];
    await tabTo(first!);
    for (const card of [first!, second!]) {
      card.focus();
      await settled(card);
      expect(style(card, "outline-style")).toBe("solid");
      expect(style(card, "outline-width")).toBe("3px");
      expect(style(card, "outline-color")).toBe("rgb(7, 8, 9)");
    }
  });
});
