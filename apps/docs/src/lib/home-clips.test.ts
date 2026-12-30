import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { codeHtml, cueValue, punct, tag, textLength, type, whenInOut } from "./clip-kit.ts";
import { CLIP_LAYOUTS, FALLBACK_DELAY, homeClips } from "./home-clips.ts";

describe("home clips", () => {
  it("has the three slides a looping carousel needs", () => {
    expect(homeClips.length).toBeGreaterThanOrEqual(3);
  });

  it("ends every clip before the carousel's fallback steps past it", () => {
    for (const { duration } of homeClips) expect(duration * 1000).toBeLessThan(FALLBACK_DELAY);
  });

  it.each(homeClips.map((clip) => clip.slug))("%s has both compositions", (slug) => {
    const name = slug[0]!.toUpperCase() + slug.slice(1);
    for (const layout of CLIP_LAYOUTS) {
      const file = `${name}${layout === "wide" ? "Wide" : "Tall"}.astro`;
      expect(existsSync(new URL(`../components/clips/home/${file}`, import.meta.url)), file).toBe(
        true,
      );
    }
  });

  // Two clips share the page, and `@property` applies to all of it: a cue's name
  // makes the same name a number in the other clip, where a length is then invalid
  it("sets no property that a clip's cue registers", () => {
    const dir = new URL("../components/clips/home/", import.meta.url);
    const read = (url: URL) => {
      const code = readFileSync(url, "utf8");
      const names = (pattern: RegExp) => new Set([...code.matchAll(pattern)].map((m) => m[1]!));
      return { set: names(/--hc-([\w-]+):/g), used: names(/var\(--hc-([\w-]+)/g) };
    };
    const kit = read(new URL("../styles/clip-kit.css", import.meta.url));
    const previews = homeClips.map(({ slug }) => {
      const files = readdirSync(dir).filter((name) => name.toLowerCase().startsWith(slug));
      const parts = files.map((name) => read(new URL(name, dir)));
      const set = new Set(parts.flatMap((part) => [...part.set]));
      const used = new Set(parts.flatMap((part) => [...part.used]));
      // what a clip reads and no stylesheet sets is a cue: `clipCss` sets those
      return { slug, set, cues: used.difference(set).difference(kit.set) };
    });
    for (const { slug, cues } of previews) {
      expect(cues, slug).toContain("enter");
      for (const other of previews) {
        expect([...cues.intersection(other.set)], `${slug} cues in ${other.slug}`).toEqual([]);
      }
    }
  });
});

describe("clip kit", () => {
  it("counts the characters a line shows, not its markup", () => {
    expect(textLength(punct("</") + tag("div") + punct(">"))).toBe(6);
  });

  it("types one step per character, and leaves its finished width at rest", () => {
    const { css } = codeHtml("x", [{ pieces: [type(1, tag("abcd"))] }]);
    expect(css).toContain("width: 4ch");
    expect(css).toContain("steps(4) 1s backwards");
  });

  it("eases a cue from its start", () => {
    expect(cueValue([2, 0.5])).toBe("calc(1 - pow(1 - clamp(0, (var(--hc-t) - 2) / 0.5, 1), 3))");
  });

  it("finds when an inout cue is halfway", () => {
    expect(whenInOut([1, 2, "inout"], 0.5)).toBeCloseTo(2, 2);
  });
});
