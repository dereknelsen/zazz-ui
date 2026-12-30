"use strict";

/**
 * @fileoverview Tests for the head contract (`head.ts`) — structure of the
 * generated head and the invariant that CDN pins match the installed packages.
 */

import { Script } from "node:vm";
import { createRequire } from "node:module";
import { describe, expect, it } from "vite-plus/test";
import {
  ESM_DEPENDENCIES,
  POLYFILLS,
  buildHead,
  cdnUrl,
  findHeadBlock,
  headMarker,
  replaceHeadBlock,
} from "./head.ts";

const require = createRequire(import.meta.url);

describe("dependency manifest", () => {
  it("pins ESM dependency versions to the installed packages", () => {
    // Browsers load the pinned CDN file; tests and bundlers load node_modules.
    // These must be the same version or the two environments silently diverge.
    for (const dep of ESM_DEPENDENCIES) {
      const installed = require(`${dep.name}/package.json`) as { version: string };
      expect(`${dep.name}@${installed.version}`).toBe(`${dep.name}@${dep.version}`);
    }
  });

  it("serves every resource from the one CDN provider with SRI", () => {
    for (const dep of [...ESM_DEPENDENCIES, ...POLYFILLS]) {
      expect(cdnUrl(dep)).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\//);
      expect(dep.integrity).toMatch(/^sha384-[A-Za-z0-9+/]+={0,2}$/);
      // Static package files only — jsDelivr regenerates /+esm bundles, which
      // would invalidate the SRI hashes.
      expect(dep.file).not.toContain("+esm");
      // An exact version (a prerelease counts), never a range or tag.
      expect(dep.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/);
    }
  });

  it("polyfills only Interest Invokers, the one API below the browser floor", () => {
    // The Popover API and Invoker Commands are native across the
    // support window. `interestfor` is Chromium-only, so it is the sole
    // polyfill — and it must be the invokers `interest` entrypoint, NOT
    // `compatible`, which ships command/commandfor and no `interestfor` at all.
    expect(POLYFILLS).toHaveLength(1);
    const [interest] = POLYFILLS;
    expect(interest.name).toBe("invokers");
    expect(interest.file).toBe("dist/esm/production/interest.js");
    expect(interest.file).not.toContain("compatible");
  });

  it("no longer ships the popover or invoker-commands polyfills", () => {
    const head = buildHead();
    expect(head).not.toContain("popover-polyfill");
    expect(head).not.toContain("compatible.js");
  });
});

describe("buildHead", () => {
  it("renders the full default head in load order", () => {
    const head = buildHead();
    const order = [
      `<meta charset="utf-8">`,
      `<meta name="color-scheme" content="light dark">`,
      `display=swap`,
      `<link rel="stylesheet" href="./zazz/index.css">`,
      // The import map must precede every module load, including modulepreload.
      `<script type="importmap">`,
      `<link rel="modulepreload" href="./zazz/index.js">`,
      `dist/esm/production/interest.js`,
      `<script type="module" src="./zazz/index.js"></script>`,
      `localStorage.getItem("theme")`,
    ];
    let cursor = -1;
    for (const marker of order) {
      const index = head.indexOf(marker);
      expect(index, `missing or out of order: ${marker}`).toBeGreaterThan(cursor);
      cursor = index;
    }
  });

  it("maps every ESM dependency in the import map with integrity", () => {
    const head = buildHead();
    const match = head.match(/<script type="importmap">\n([\s\S]*?)\n<\/script>/);
    expect(match).not.toBeNull();
    const map = JSON.parse(match![1]) as {
      imports: Record<string, string>;
      integrity: Record<string, string>;
    };
    for (const dep of ESM_DEPENDENCIES) {
      expect(map.imports[dep.name]).toBe(cdnUrl(dep));
      expect(map.integrity[cdnUrl(dep)]).toBe(dep.integrity);
    }
  });

  it("substitutes the base into every kit URL", () => {
    const head = buildHead({ base: "/zazz/src" });
    expect(head).toContain(`href="/zazz/src/index.css"`);
    expect(head).toContain(`src="/zazz/src/index.js"`);
    expect(head).not.toContain(`"./zazz/`);
  });

  it("renders a style-only head with scripts: false", () => {
    const head = buildHead({ scripts: false });
    expect(head).toContain("index.css");
    expect(head).not.toContain("index.js");
    expect(head).not.toContain("importmap");
    expect(head).not.toContain("polyfill");
  });

  it("puts a nonce on the two inline scripts only", () => {
    for (const head of [
      buildHead({ nonce: "r4nd0m" }),
      buildHead({ nonce: "r4nd0m", primitives: ["card"] }),
      buildHead({ nonce: "r4nd0m", cdn: { version: "0.6.2" } }),
      buildHead({ nonce: "r4nd0m", cdn: { version: "0.6.2", primitives: ["card"] } }),
    ]) {
      expect(head).toContain(`<script type="importmap" nonce="r4nd0m">`);
      expect(head).toContain(`<script nonce="r4nd0m">`);
      expect(head.match(/nonce=/g)).toHaveLength(2);
    }
    expect(buildHead()).not.toContain("nonce");
    expect(buildHead({ nonce: 'a"b' })).toContain('nonce="a&quot;b"');
  });

  it("adds the resizable restore script on request, last, with the nonce", () => {
    expect(buildHead()).not.toContain("zazz:resizable:");
    const head = buildHead({ resizable: true, nonce: "r4nd0m" });
    expect(head.indexOf("zazz:resizable:")).toBeGreaterThan(head.indexOf('getItem("theme")'));
    expect(head.match(/nonce="r4nd0m"/g)).toHaveLength(3);
    expect(head.trimEnd().endsWith("</script>")).toBe(true);
    // the pattern survives the template literal, and the script parses
    expect(head).toContain(String.raw`/^\d+(\.\d+)?(px|%)?$/`);
    const script = head.slice(
      head.lastIndexOf('<script nonce="r4nd0m">') + 23,
      -"</script>".length,
    );
    expect(() => new Script(script)).not.toThrow();
  });

  it("honors fontDisplay and theme switches", () => {
    const head = buildHead({ fontDisplay: "optional" });
    expect(head).toContain("display=optional");
    expect(buildHead({ fontDisplay: false })).not.toContain("fonts.googleapis.com");
    expect(buildHead({ theme: false })).not.toContain("localStorage");
  });

  it("never references another CDN provider", () => {
    const head = buildHead();
    expect(head).not.toMatch(/unpkg\.com|esm\.sh/);
  });
});

describe("buildHead cdn mode", () => {
  const KIT = "https://cdn.jsdelivr.net/npm/@zazz-ui/core@0.4.1";

  it("rejects anything but an exact version", () => {
    expect(() => buildHead({ cdn: { version: "latest" } })).toThrow(/exact version/);
    expect(() => buildHead({ cdn: { version: "0.1" } })).toThrow(/exact version/);
    expect(() => buildHead({ cdn: { version: "^0.1.0" } })).toThrow(/exact version/);
    expect(() => buildHead({ cdn: { version: "0.4.1" } })).not.toThrow();
    expect(() => buildHead({ cdn: { version: "1.2.3-beta.1" } })).not.toThrow();
  });

  it("renders the bundle grain: two pinned dist requests", () => {
    const head = buildHead({ cdn: { version: "0.4.1" } });
    expect(head).toContain(`<link rel="stylesheet" href="${KIT}/dist/zazz.css">`);
    expect(head).toContain(`<script type="module" src="${KIT}/dist/zazz.js"></script>`);
    expect(head).toContain(`<link rel="modulepreload" href="${KIT}/dist/zazz.js">`);
    // The bundle keeps bare imports, so the import map still ships.
    expect(head).toContain(`<script type="importmap">`);
    expect(head).not.toContain(`/src/`);
  });

  it("fills integrity + crossorigin from sri", () => {
    const sri = {
      "dist/zazz.css": "sha384-css",
      "dist/zazz.js": "sha384-js",
    };
    const head = buildHead({ cdn: { version: "0.4.1", sri } });
    expect(head).toContain(
      `href="${KIT}/dist/zazz.css" integrity="sha384-css" crossorigin="anonymous"`,
    );
    expect(head).toContain(
      `src="${KIT}/dist/zazz.js" integrity="sha384-js" crossorigin="anonymous"`,
    );
  });

  it("renders the granular grain from the dependency closure in cascade order", () => {
    const head = buildHead({ cdn: { version: "0.4.1", primitives: ["combobox"] } });
    // Base layers first (layer declaration leads), utilities/layout last.
    const order = [
      `${KIT}/src/base/_layers.css`,
      `${KIT}/src/base/_view-transitions.css`,
      // combobox closure css, cascade order: fields (shared token owner first),
      // badge, kbd, button, popover, select... combobox.
      `${KIT}/src/primitives/fields/fields.css`,
      `${KIT}/src/primitives/badge/badge.css`,
      `${KIT}/src/primitives/kbd/kbd.css`,
      `${KIT}/src/primitives/button/button.css`,
      `${KIT}/src/primitives/popover/popover.css`,
      `${KIT}/src/primitives/select/select.css`,
      `${KIT}/src/primitives/combobox/combobox.css`,
      // Behavior: side-effect tags for the engine stack and the primitive.
      `${KIT}/src/base/dialog-lifecycle.js`,
      `${KIT}/src/behaviors/typeahead.js`,
      `${KIT}/src/primitives/combobox/combobox.js`,
    ];
    let cursor = -1;
    for (const marker of order) {
      const index = head.indexOf(marker);
      expect(index, `missing or out of order: ${marker}`).toBeGreaterThan(cursor);
      cursor = index;
    }
    expect(head).not.toContain("dist/zazz");
  });

  it("keeps polyfills for css-only closures and covers core imports via the import map", () => {
    const sri = {
      "src/base/zazz-element.js": "sha384-ze",
      "src/base/dialog-lifecycle.js": "sha384-dl",
    };
    const head = buildHead({ cdn: { version: "0.4.1", primitives: ["tooltip"], sri } });
    // tooltip's closure is css-only, but its trigger is `interestfor`.
    expect(head).toContain("dist/esm/production/interest.js");
    expect(head).toContain(
      `src="${KIT}/src/base/dialog-lifecycle.js" integrity="sha384-dl" crossorigin="anonymous"`,
    );
    // Transitively imported core modules are covered by import-map integrity.
    const match = head.match(/<script type="importmap">\n([\s\S]*?)\n<\/script>/);
    const map = JSON.parse(match![1]) as { integrity: Record<string, string> };
    expect(map.integrity[`${KIT}/src/base/zazz-element.js`]).toBe("sha384-ze");
  });

  it("mirrors index.css's base imports around the primitives", () => {
    const head = buildHead({ cdn: { version: "0.4.1", primitives: ["button"] } });
    const links = [...head.matchAll(/src\/base\/(_[a-z0-9-]+\.css)/g)].map((m) => m[1]);
    expect(head).toContain("document.documentElement.dataset.theme = storedTheme");
    expect(links).toEqual([
      "_layers.css",
      "_variables.css",
      "_shadows.css",
      "_icons.css",
      "_breakpoints.css",
      "_reset.css",
      "_typography.css",
      "_view-transitions.css",
      "_properties.css",
      "_properties-sm.css",
      "_properties-md.css",
      "_properties-lg.css",
      "_properties-xl.css",
      "_properties-2xl.css",
      "_properties-disabled.css",
      "_properties-checked-active.css",
      "_properties-active.css",
      "_properties-focus-visible.css",
      "_properties-focus-within.css",
      "_properties-checked-hover.css",
      "_properties-hover.css",
      "_properties-checked.css",
      "_properties-current.css",
      "_properties-open.css",
      "_properties-stuck.css",
      "_properties-starting.css",
      "_utilities-tier-sm.css",
      "_utilities-tier-md.css",
      "_utilities-tier-lg.css",
      "_utilities-tier-xl.css",
      "_utilities-tier-2xl.css",
      "_utilities-tier-disabled.css",
      "_utilities-tier-checked-active.css",
      "_utilities-tier-active.css",
      "_utilities-tier-focus-visible.css",
      "_utilities-tier-focus-within.css",
      "_utilities-tier-checked-hover.css",
      "_utilities-tier-hover.css",
      "_utilities-tier-checked.css",
      "_utilities-tier-current.css",
      "_utilities-tier-open.css",
      "_utilities-tier-stuck.css",
      "_utilities-tier-starting.css",
      "_utilities-flow.css",
      "_utilities-grid.css",
      "_utilities-spacing.css",
      "_utilities-margin.css",
      "_utilities-sizing.css",
      "_utilities-typography.css",
      "_utilities-color.css",
      "_utilities-effects.css",
      "_utilities-box.css",
      "_utilities-pseudo.css",
      "_defaults.css",
      "_utilities-sr.css",
    ]);
  });
});

describe("buildHead local granular mode", () => {
  it("loads the closure file by file from base, in cascade order", () => {
    const head = buildHead({
      base: "./zazz",
      primitives: ["dialog"],
      fontDisplay: false,
      theme: false,
    });
    expect(head).not.toContain("index.css");
    expect(head).toContain('<link rel="stylesheet" href="./zazz/base/_layers.css">');
    expect(head).toContain('<link rel="stylesheet" href="./zazz/primitives/dialog/dialog.css">');
    expect(head.indexOf("dialog.css")).toBeLessThan(head.indexOf("_properties.css"));
  });
});

describe("head blocks", () => {
  const page = (marker: string, inner = "") =>
    `<head>\n  ${marker}\n${inner}  <!-- /zazz:head -->\n</head>`;

  it("reads the options recorded in the marker", () => {
    const html = page(headMarker({ base: "./zazz", primitives: ["dialog"] }));
    expect(findHeadBlock(html)?.options).toEqual({ base: "./zazz", primitives: ["dialog"] });
    expect(findHeadBlock(page("<!-- zazz:head -->"))?.options).toEqual({});
    expect(findHeadBlock("<head></head>")).toBeUndefined();
  });

  it("renders a head between the markers, indented, and records new options", () => {
    const options = { primitives: ["card"], fontDisplay: false as const, theme: false };
    const html = replaceHeadBlock(page("<!-- zazz:head -->"), buildHead(options), options);
    expect(findHeadBlock(html)?.options).toEqual(options);
    expect(html).toContain('\n  <link rel="stylesheet" href="./zazz/primitives/card/card.css">');
    expect(replaceHeadBlock(html, buildHead(options), options)).toBe(html);
  });

  it("takes the marker's indent only when whitespace alone precedes it on its line", () => {
    const marker = "<!-- zazz:head --><!-- /zazz:head -->";
    expect(findHeadBlock(`<head>\n\t  ${marker}`)?.indent).toBe("\t  ");
    expect(findHeadBlock(`    ${marker}`)?.indent).toBe("    ");
    expect(findHeadBlock(`<head>  ${marker}`)?.indent).toBe("");
  });

  it("treats re-wrapped and self-closed tags as current", () => {
    const head = buildHead();
    const reformatted = head.replace(/>/g, " />").replace(/ /g, "\n    ");
    const html = replaceHeadBlock(
      "<head>\n  <!-- zazz:head -->\n<!-- /zazz:head -->\n</head>",
      head,
    );
    const block = findHeadBlock(html)!;
    const edited = html.slice(0, block.start) + reformatted + html.slice(block.end);
    expect(replaceHeadBlock(edited, head)).toBe(edited);
  });
});
