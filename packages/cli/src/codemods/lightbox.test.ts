"use strict";

/**
 * @fileoverview The `lightbox` transform: the old example converted whole, the
 * lightboxes it leaves alone and why, carousel strips on their own, and the
 * selectors and hooks in stylesheets and scripts.
 */

import { describe, expect, it } from "vite-plus/test";
import { oldLightbox } from "./lightbox.fixture.ts";
import { rewriteLightboxes } from "./lightbox.ts";

const out = (source: string) => rewriteLightboxes(source).output;
const reasons = (source: string) => rewriteLightboxes(source).review.map(({ text }) => text);
const count = (source: string, part: string) => source.split(part).length - 1;

describe("rewriteLightboxes, a whole lightbox", () => {
  const { output, review, notes } = rewriteLightboxes(oldLightbox(3));

  it("pairs each trigger with its target, by the dialog's id", () => {
    for (const n of [1, 2, 3]) {
      expect(output).toMatch(
        new RegExp(
          `data-lightbox-slot="trigger"\\s+data-lightbox-target-id="photos-${n}"[^>]*>\\s*<figure>\\s*<img src="photo-${n}`,
        ),
      );
      expect(output).toMatch(
        new RegExp(
          `data-lightbox-slot="target" id="photos-${n}"[^>]*>\\s*<figure data-lightbox-slot="content"><img src="large-${n}`,
        ),
      );
    }
    expect(output).toContain('data-lightbox-slot="stage" data-dialog-size="bleed"');
    expect(count(output, 'data-lightbox-slot="stage"')).toBe(1);
  });

  it("makes both strips thumbnails of dots, and names only the stage's", () => {
    expect(count(output, 'data-carousel-dots-variant="thumbnails"')).toBe(2);
    expect(count(output, 'data-lightbox-slot="thumbnails"')).toBe(1);
    expect(count(output, 'data-carousel-slot="dot"')).toBe(6);
    expect(count(output, 'data-carousel-slot="slide"')).toBe(6);
  });

  it("leaves no old slot, and lists what looks different", () => {
    expect(review).toEqual([]);
    expect(output).not.toMatch(
      /data-lightbox-slot="(dialog|gallery|slide|thumbs?|thumb-\w+|thumbs-\w+)"/,
    );
    expect(notes.map(({ line }) => line)).toEqual([1, 1]);
    expect(notes.map(({ text }) => text).join()).toMatch(/--aspect: 3 \/ 2.*aria-label/);
  });

  it("changes nothing the second time", () => {
    expect(rewriteLightboxes(output)).toEqual({ output, count: 0, review: [], notes: [] });
  });

  it("puts an added attribute on its own line when the tag is laid out that way", () => {
    expect(output).toContain(
      `            data-lightbox-slot="trigger"\n            data-lightbox-target-id="photos-1"\n`,
    );
  });

  it("keeps an id a slide already has, and avoids one the page uses", () => {
    const kept = out(
      oldLightbox(2).replace(
        '<div data-lightbox-slot="slide"',
        '<div id="peak" data-lightbox-slot="slide"',
      ),
    );
    expect(kept).toContain('data-lightbox-target-id="peak"');
    expect(kept).toContain('data-lightbox-target-id="photos-2"');
    expect(out(`<p id="photos-2"></p>${oldLightbox(2)}`)).toContain('id="photos-target-1"');
  });

  it("reads the attribute form, single quotes, and markup in a string", () => {
    const div = oldLightbox(2)
      .replace("<ui-lightbox", '<div data-ui="lightbox"')
      .replace("</ui-lightbox>", "</div>");
    expect(rewriteLightboxes(div).review).toEqual([]);
    expect(out(oldLightbox(2).replaceAll('"', "'"))).toContain(
      "data-lightbox-target-id='photos-1'",
    );
    const string = JSON.stringify(oldLightbox(2));
    const converted = rewriteLightboxes(string);
    expect(converted.review).toEqual([]);
    expect(JSON.parse(converted.output)).toBe(out(oldLightbox(2)));
  });

  it("reads JSX and expressions in other attributes", () => {
    const jsx = oldLightbox(2)
      .replaceAll(/alt="Photo (\d)"/g, 'alt={t("photo > $1")} onLoad={() => setReady(true)}')
      .replace('style="--mx: auto; --max-w: var(--article-sm)"', 'style={{ "--mx": "auto" }}');
    const { output: converted, review: left } = rewriteLightboxes(jsx);
    expect(left).toEqual([]);
    expect(converted).toContain('data-lightbox-target-id="photos-2"');
    expect(converted).toContain('alt={t("photo > 1")} onLoad={() => setReady(true)}');
    const liquid = oldLightbox(2).replaceAll('alt="Photo 1"', 'alt="{{ image.alt | escape }}"');
    expect(rewriteLightboxes(liquid).review).toEqual([]);
  });
});

describe("rewriteLightboxes, a lightbox it can't pair", () => {
  const LOOP = oldLightbox(1);
  it.each([
    [
      "a Liquid loop",
      LOOP.replace("<button", "{% for image in images %}<button"),
      "a template or a loop",
    ],
    [
      "a JSX map",
      LOOP.replace("<button", "{images.map((image) => <button"),
      "a template or a loop",
    ],
    [
      "a Vue loop",
      LOOP.replace("<button", '<button v-for="image in images"'),
      "a template or a loop",
    ],
    [
      "an ERB block",
      LOOP.replace("<button", "<% images.each do |image| %><button"),
      "a template or a loop",
    ],
    [
      "a Blade loop",
      LOOP.replace("<button", "@foreach ($images as $image) <button"),
      "a template or a loop",
    ],
    ["different counts", oldLightbox(3, 2), "3 slide(s) in the page and 2 in the dialog"],
    ["no dialog id", oldLightbox(2, 2, ""), "no plain id"],
    ["a computed dialog id", oldLightbox(2, 2, ' id="{{ id }}"'), "no plain id"],
    ["a computed slot", oldLightbox(2).replace('"gallery"', "{slot}"), "computed"],
    ["no dialog", oldLightbox(2).replace(/<dialog[\s\S]*<\/dialog>/, ""), "not in this file"],
    ["no closing tag", oldLightbox(2).replace("</ui-lightbox>", ""), "closing tag is missing"],
    [
      "a slide nobody can press",
      oldLightbox(1).replace("<button", "<div").replace("</button>", "</div>"),
      "not a <button>",
    ],
  ])("leaves it as written: %s", (_name, source, reason) => {
    const result = rewriteLightboxes(source);
    expect(result.output).toBe(source);
    expect(result.count).toBe(0);
    expect(result.review).toHaveLength(1);
    expect(result.review[0]!.text).toContain(reason);
  });

  it("still converts the others in the file", () => {
    const { output, review } = rewriteLightboxes(`${oldLightbox(3, 2)}${oldLightbox(2)}`);
    expect(review).toHaveLength(1);
    expect(output.startsWith(oldLightbox(3, 2))).toBe(true);
    expect(output.endsWith(out(oldLightbox(2)))).toBe(true);
  });

  it("lists slots whose lightbox is in another file", () => {
    expect(reasons(`<button data-lightbox-slot="slide" data-carousel-slot="slide">`)).toEqual([
      `<button data-lightbox-slot="slide" data-carousel-slot="slide">`,
    ]);
  });
});

describe("rewriteLightboxes, everything else", () => {
  it("converts a carousel's own thumbs, options included, loops too", () => {
    const source = `<ui-carousel>
  <div data-carousel-slot="thumbs" data-carousel-thumbs-axis="y">
    {% for image in images %}<button data-carousel-slot="slide"></button>{% endfor %}
  </div>
</ui-carousel>`;
    expect(rewriteLightboxes(source)).toMatchObject({ count: 3, review: [], notes: [] });
    expect(out(source)).toContain(
      `<div data-carousel-slot="dots" data-carousel-dots-variant="thumbnails" data-carousel-dots-axis="y">`,
    );
    expect(out(source)).toContain(`<button data-carousel-slot="dot"></button>`);
  });

  it("renames hooks and selectors", () => {
    expect(
      out(`:root { --ui-lightbox-thumb-cols: 8; --ui-lightbox-thumb-opacity--active: 1; --ui-lightbox-slide-radius: 0; }
[data-lightbox-slot~="dialog"] [data-lightbox-slot="slide"] {}
.x [data-lightbox-slot~='thumbs'] [data-lightbox-slot~="thumb"] {}
[data-carousel-slot~="thumbs"] {}`),
    )
      .toBe(`:root { --ui-carousel-thumbnail-cols: 8; --ui-carousel-thumbnail-opacity--current: 1; --ui-lightbox-target-radius: 0; }
[data-lightbox-slot~="stage"] :is([data-lightbox-slot~="trigger"], [data-lightbox-slot~="target"]) {}
.x [data-carousel-dots-variant='thumbnails'] [data-carousel-slot~="dot"] {}
[data-carousel-dots-variant="thumbnails"] {}`);
  });

  it("lists what has no successor, and what a script sets", () => {
    const source = [
      `a { --ui-lightbox-aspect: 1; }`,
      `[data-lightbox-slot~="thumb-content"] {}`,
      `el.setAttribute("data-lightbox-slot", "slide");`,
      `el.dataset.lightboxSlot = "dialog";`,
      `el.dataset.carouselSlot = "thumbs";`,
      `el.dataset.lightboxSlot = "trigger";`,
      `// a slide in a lightbox`,
    ].join("\n");
    const { output, review } = rewriteLightboxes(source);
    expect(output).toBe(source);
    expect(review.map(({ line }) => line)).toEqual([1, 2, 3, 4, 5]);
    expect(review[0]!.text).toContain("set --aspect");
  });

  it("leaves new markup, other slides, and unrelated files alone", () => {
    for (const source of [
      `<ui-lightbox><button data-lightbox-slot="trigger"></button><dialog data-lightbox-slot="stage"><div data-lightbox-slot="content"></div></dialog></ui-lightbox>`,
      `<ui-carousel><div data-carousel-slot="slide"></div><div data-carousel-slot="dots"><button data-carousel-slot="dot"></button></div></ui-carousel>`,
      `const x = a < b && c > d; // lightbox`,
      `<!-- <ui-lightbox> -->`,
      ``,
    ]) {
      expect(rewriteLightboxes(source)).toEqual({
        output: source,
        count: 0,
        review: [],
        notes: [],
      });
    }
  });

  it("stays fast on a large file of angle brackets", () => {
    const source = `${'if (a < b && c<d) x("data-lightbox-slot");\n'.repeat(20_000)}`;
    const start = performance.now();
    rewriteLightboxes(source);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
