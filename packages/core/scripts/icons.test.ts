/**
 * @fileoverview Every icon in the repo's HTML and Markdown is a Lucide icon drawn the way
 * `icons.ts` draws it, or is listed in `EXCEPTIONS`. If this fails, run `vp run icons`.
 */

import { globSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import {
  EXCEPTIONS,
  LUCIDE_ICONS,
  MASK_ICONS_FILE,
  fillIcons,
  iconFiles,
  maskIconsCss,
  readRecord,
  readRepo,
  recordOf,
} from "./icons.ts";

const fill = (html: string, record = {}) => fillIcons(html, "test.html", record);

describe("icons in the repo", () => {
  it("are current Lucide icons, drawn one way, and the record lists them", () => {
    const record = readRecord();
    const used = new Set<string>();
    const problems: string[] = [];
    for (const file of iconFiles()) {
      const html = readRepo(file);
      const filled = fillIcons(html, file, record);
      problems.push(...filled.problems);
      if (filled.html !== html) problems.push(`${file}: run vp run icons`);
      for (const name of filled.used) used.add(name);
    }
    expect(problems).toEqual([]);
    expect(record).toEqual(recordOf(used));
  });

  it("are current in the toaster, which draws its own from its script", () => {
    const script = readRepo("packages/core/src/primitives/toaster/toaster.ts");
    const names = [...script.matchAll(/^ {2}\/\/ ([a-z-]+)\n {2}\w+: icon\(/gm)].map(
      ([, name]) => name!,
    );
    expect(names).toHaveLength(5);
    for (const name of names) {
      const shapes = LUCIDE_ICONS[name]!.replace(
        /<(\w+)/g,
        '<$1 vector-effect="non-scaling-stroke"',
      );
      expect(script, name).toContain(`'${shapes}'`);
    }
  });

  it("has no exception for something that is gone", () => {
    for (const { file, match } of EXCEPTIONS) {
      expect(readRepo(file), file).toContain(match ?? "<svg");
    }
  });
});

describe("mask icons", () => {
  it("are in _icons.css as this script writes them", () => {
    expect(readRepo(MASK_ICONS_FILE)).toBe(maskIconsCss());
  });

  it("are the only drawings in the kit's CSS", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
    const sheets = globSync("packages/core/src/**/*.css", { cwd: root });
    expect(sheets).toContain(MASK_ICONS_FILE);
    const drawn = sheets.filter((file) => readRepo(file).includes("data:image/svg+xml"));
    expect(drawn).toEqual([MASK_ICONS_FILE]);
  });

  it("have a non-scaling 1px stroke on every shape and no size of their own", () => {
    const css = maskIconsCss({ box: { icon: "calendar" }, full: { icon: "star", solid: true } });
    const [box, full] = [...css.matchAll(/url\("data:image\/svg\+xml,([^"]*)"\)/g)].map(([, uri]) =>
      decodeURIComponent(uri!),
    );
    expect(box!.match(/<(path|rect) vector-effect='non-scaling-stroke'/g)).toHaveLength(4);
    expect(box).toContain("viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1'");
    expect(/<svg [^>]*>/.exec(box!)![0]).not.toMatch(/ (width|height)=/);
    expect(full).toContain("fill='currentColor'");
  });

  it("fail on a name Lucide doesn't have", () => {
    expect(() => maskIconsCss({ close: { icon: "no-such-icon" } })).toThrow(/MASK_ICONS\.close/);
  });
});

describe("fillIcons", () => {
  const check = LUCIDE_ICONS.check!;

  it("draws a placeholder and leaves nothing of Lucide in it", () => {
    const { html, used } = fill(`<svg data-lucide="check" style="--size: 4"></svg>`);
    expect(html).toBe(
      `<svg style="--size: 4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n` +
        `  <path vector-effect="non-scaling-stroke" d="M20 6 9 17l-5-5" />\n</svg>`,
    );
    expect([...used]).toEqual(["check"]);
    expect(fill(html).html).toBe(html);
  });

  it("does not hide an icon that has a name", () => {
    const { html } = fill(`<svg data-lucide="copy" role="img" aria-label="Copy"></svg>`);
    expect(html).toContain(`<svg role="img" aria-label="Copy" viewBox`);
    expect(html).not.toContain("aria-hidden");
  });

  it("fills icons made of dots, and any icon that asks for it", () => {
    const grip = fill(`<svg data-lucide="grip"></svg>`).html;
    expect(grip).toContain(`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">`);
    expect(fill(grip).html).toBe(grip);
    expect(fill(`<svg data-lucide="play"></svg>`).html).toContain(`fill="none"`);
    const solid = fill(`<svg data-lucide="play" fill="currentColor"></svg>`).html;
    expect(solid).toContain(`fill="currentColor"`);
    expect(fill(solid).html).toBe(solid);
  });

  it("recognizes a drawing pasted from lucide.dev, and one the formatter has wrapped", () => {
    const pasted = `<svg class="lucide lucide-check" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-width="2">${check}</svg>`;
    expect(fill(pasted).html).toBe(fill(`<svg data-lucide="check"></svg>`).html);
    const wrapped = fill(pasted)
      .html.replace(/ (?=[a-z-]+=)/g, "\n    ")
      .replace("</svg>", "</svg\n>");
    expect(fill(wrapped).html).toBe(wrapped);
  });

  it("redraws an icon that an upgrade changed, from the record", () => {
    const old = `<svg viewBox="0 0 24 24"><path d="M1 1h2" /></svg>`;
    expect(fill(old).problems).toHaveLength(1);
    expect(fill(old, { check: `<path d="M1 1h2" />` }).html).toContain("M20 6 9 17l-5-5");
  });

  it("swaps an icon that is given another name, and knows Lucide's former names", () => {
    expect(fill(`<svg data-lucide="bold">${check}</svg>`).used).toEqual(new Set(["letter-b"]));
  });

  it("reports what it doesn't know, with the line, and leaves prose alone", () => {
    const unknown = `<p></p>\n<svg data-lucide="no-such-icon"></svg>`;
    expect(fill(unknown)).toMatchObject({
      html: unknown,
      problems: [expect.stringMatching(/^test\.html:2: /)],
    });
    const prose = 'Run it on `<svg data-lucide="check"></svg>`:\n<svg aria-hidden="true">…</svg>';
    expect(fill(prose)).toMatchObject({ html: prose, problems: [] });
  });
});
