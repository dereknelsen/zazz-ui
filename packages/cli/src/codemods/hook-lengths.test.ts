"use strict";

/**
 * @fileoverview The `hook-lengths` transform: every way a scale number is
 * written on a length hook, the values it leaves alone, and the ones it lists.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { rewriteHookLengths } from "./hook-lengths.ts";

const out = (source: string) => rewriteHookLengths(source).output;
const lines = (source: string) => rewriteHookLengths(source).review.map(({ line }) => line);

describe("rewriteHookLengths", () => {
  it("writes the token on a named step and a calc() between them", () => {
    expect(out(`<nav style="--ui-button-px: 2; --ui-button-min-h: 7">`)).toBe(
      `<nav style="--ui-button-px: var(--space-xs); --ui-button-min-h: calc(var(--spacing) * 7)">`,
    );
    expect(out(`:root { --ui-popover-my: -1.5; --ui-field-px:.5 }`)).toBe(
      `:root { --ui-popover-my: calc(var(--spacing) * -1.5); --ui-field-px:calc(var(--spacing) * 0.5) }`,
    );
  });

  it("uses the radius scale for a radius", () => {
    expect(out(`a { --ui-card-radius: 2.5; --ui-button-radius: 3; }`)).toBe(
      `a { --ui-card-radius: var(--radius-md); --ui-button-radius: calc(var(--spacing) * 3 * var(--radius-coefficient)); }`,
    );
  });

  it("reads single quotes, escapes, !important, states, and one declaration per line", () => {
    expect(out(`<i style='--ui-table-cell-py: 4'>`)).toBe(
      `<i style='--ui-table-cell-py: var(--space-sm)'>`,
    );
    expect(out(String.raw`"<i style=\"--ui-card-p: 6\">"`)).toBe(
      String.raw`"<i style=\"--ui-card-p: var(--space-md)\">"`,
    );
    expect(out(`--ui-card-p: 6 !important;`)).toBe(`--ui-card-p: var(--space-md) !important;`);
    expect(out(`--ui-card-radius--hover: 1;`)).toBe(`--ui-card-radius--hover: var(--radius-xs);`);
    expect(out(`nav\n  --ui-button-px: 2\n  color: red\n`)).toBe(
      `nav\n  --ui-button-px: var(--space-xs)\n  color: red\n`,
    );
  });

  it("rewrites object properties and setProperty", () => {
    expect(out(`<b style={{ "--ui-button-px": 2, '--ui-card-p': '4' }} />`)).toBe(
      `<b style={{ "--ui-button-px": "var(--space-xs)", '--ui-card-p': 'var(--space-sm)' }} />`,
    );
    expect(out(`el.style.setProperty("--ui-button-px", "3");`)).toBe(
      `el.style.setProperty("--ui-button-px", "calc(var(--spacing) * 3)");`,
    );
  });

  it("leaves zero, lengths, unitless hooks, utilities, and a project's own properties", () => {
    const source = [
      `--ui-card-p: 0; --ui-button-px: 2px; --ui-card-gap: 1rem; --ui-dialog-w: 50%;`,
      `--ui-button-px: var(--space-xs); --ui-kbd-px: calc(var(--spacing) * 2);`,
      `--ui-button-leading: 1; --ui-codearea-tab-size: 4; --ui-carousel-slides: 3;`,
      `--ui-button-font-size: 14; --ui-badge-font-weight: 700; --ui-prose-flow: 1.5;`,
      `--px: 4; --radius: 2; --ui-acme-px: 4; --x--ui-button-px: 4;`,
    ].join("\n");
    expect(rewriteHookLengths(source)).toEqual({ output: source, count: 0, review: [] });
  });

  it("lists values a template or script builds, unless a unit follows", () => {
    const source = [
      `<i style="--ui-button-px: {{ size }}">`,
      `<i style="--ui-button-px: {{ size }}px">`,
      "const a = `--ui-card-p: ${pad};`;",
      "const b = `--ui-card-p: ${pad}rem;`;",
      `el.style.setProperty("--ui-button-px", size);`,
      `<i style="--ui-button-px: <%= size %>">`,
      `<i style:--ui-button-px={size}>`,
      `<i style="--ui-button-bg: {{ color }}">`,
    ].join("\n");
    expect(out(source)).toBe(source);
    expect(lines(source)).toEqual([1, 3, 5, 6, 7]);
  });

  it("counts each place, and a second run changes nothing", () => {
    const first = rewriteHookLengths(`a { --ui-card-p: 4; --ui-card-gap: 3 }`);
    expect(first.count).toBe(2);
    expect(rewriteHookLengths(first.output)).toEqual({ ...first, count: 0 });
  });

  it("knows every length hook the kit declares", () => {
    const data = JSON.parse(
      readFileSync(
        new URL("../../../core/editor/zazz.language-data.json", import.meta.url),
        "utf8",
      ),
    ) as { hooks: Record<string, unknown> };
    // the suffixes a length hook ends in, less the three sizes that hold something else
    const hooks = Object.keys(data.hooks).filter((hook) =>
      /-(?:p|px|py|pl|pr|m|mx|my|mt|gap|inset|w|h|min-w|max-w|min-h|max-h|size|radius)$/.test(
        hook.replace(/(?<=\w)--[\w-]+$/, ""),
      ),
    );
    const missed = hooks.filter((hook) => rewriteHookLengths(`${hook}: 3;`).count === 0);
    expect(hooks.length).toBeGreaterThan(150);
    expect(missed.filter((hook) => !/-(?:font|tab|mobile)-size$/.test(hook))).toEqual([]);
  });
});
