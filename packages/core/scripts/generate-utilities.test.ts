"use strict";

/**
 * @fileoverview Generator seams for the utilities layer. Each
 * test pins one emitted rule to a literal, whitespace aside; the freshness test pins the committed files to the generator.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import {
  BREAKPOINTS,
  isState,
  STATES,
  tiersOf,
  type Utility,
  UTILITIES,
} from "../src/base/utilities.ts";
import { TAG_FORMS } from "../src/manifest.ts";
import {
  displayTrackRules,
  baseRule,
  bgNoneRules,
  borderSideRules,
  breakpointQuery,
  compositeRule,
  generate,
  gradientRules,
  maskRules,
  keywordRules,
  noBaseRule,
  appliesAtRest,
  ELEVATION_LAYERS,
  elevationLayers,
  spaceRules,
  elevationRule,
  indexStyling,
  kitStyling,
  shorthandTierRule,
  restSelectors,
  styleRules,
  pseudoRule,
  registrations,
  setterRule,
  tierRegistrations,
} from "./generate-utilities.ts";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");

/** Collapses whitespace so literals compare modulo formatting. */
function squash(css: string): string {
  return css.replace(/\s+/g, " ").trim();
}

describe("breakpoint queries", () => {
  it("puts each breakpoint tier in an unnamed size query, so it reads the nearest inline-size container", () => {
    expect(breakpointQuery("md")).toBe("@container (width >= 48rem)");
    expect(squash(setterRule("md", [W]))).toBe(
      squash(`
        @container (width >= 48rem) {
          :where([style*="--md:"]) {
            --_w-md: var(--w--md);
          }
        }
      `),
    );
  });

  it("gates a tier on a group form only where the utility has one", () => {
    const all = [...generate().values()].join("\n");
    const breakpointOnly = UTILITIES.filter(
      (utility) => tiersOf(utility).length && !tiersOf(utility).some(isState),
    );
    expect(breakpointOnly.length).toBeGreaterThan(0);
    for (const { name } of breakpointOnly) expect(all).not.toContain(`"--group-${name}--"`);
  });

  it("leaves no page flags or style queries behind", () => {
    const all = [...generate().values()].join("\n");
    expect(all).not.toContain("--cqi-");
    expect(all).not.toContain("@container html");
    // breakpoints rest on size queries alone; the only bare style queries are the
    // flags a parent publishes to its children: the --space-* and --divide-* slots
    // and the pile (the
    // stuck tier pairs one with scroll-state())
    const queries = [...all.matchAll(/@container style\((--[\w-]+)/g)].map((m) => m[1]);
    expect(new Set(queries)).toEqual(
      new Set([
        "--_space-x-slot",
        "--_space-y-slot",
        "--_pile-resolved",
        "--_divide-x-slot",
        "--_divide-y-slot",
      ]),
    );
  });

  it("gives --space-* children their parent's gap through alternating slots", () => {
    const rules = spaceRules(UTILITIES.find((utility) => utility.name === "space-y")!);
    expect(rules).toContain("@container style(--_space-y-slot: a) {");
    expect(rules).toContain("--_space-y-slot: b;");
    expect(rules).toContain(
      ':where(:not(:last-child, dialog, [popover], [data-ui~="dialog"][data-dialog-state], [data-ui~="popover"])) { --_space-y-b: inherit; margin-block-end: var(--_space-y-b); }',
    );
    // no rule names an ancestor gate (CONVENTIONS §6): every [style*=] is the subject
    for (const [, selector] of rules.matchAll(/^\s*([^@\s][^{;\n]*)\{/gm))
      if (selector!.includes("[style*="))
        expect(selector!.trim(), selector).toMatch(/^:where\(\[style\*="[^"]*"\]\)$/);
    // the slots inherit: WebKit reuses a non-inheriting `inherit` across parents
    expect(registrations(UTILITIES.find((utility) => utility.name === "space-y")!)).toContain(
      '@property --_space-y-a { syntax: "*"; inherits: true; }',
    );
  });
});

const W: Utility = { name: "w", properties: ["inline-size"], mode: "dual", family: "sizing" };
const KEYWORDS = ["auto", "fit-content", "min-content", "max-content"] as const;
const W_KW: Utility = { ...W, keywords: KEYWORDS };
const GAP: Utility = {
  name: "gap",
  properties: ["gap"],
  mode: "dual",
  family: "spacing",
  noBase: "0",
};
const SIZE: Utility = {
  name: "size",
  properties: ["inline-size", "block-size"],
  mode: "dual",
  family: "sizing",
};
const LINE_CLAMP: Utility = {
  name: "line-clamp",
  properties: ["-webkit-line-clamp"],
  mode: "integer",
  family: "typography",
  emit: "line-clamp",
};
const GRID_FIT: Utility = {
  name: "grid-fit",
  properties: ["grid-template-columns"],
  mode: "raw",
  family: "grid",
  emit: "grid-fit",
};
const ROUNDED: Utility = {
  name: "radius",
  properties: ["border-radius"],
  mode: "raw",
  family: "box",
};
const BG: Utility = {
  name: "bg",
  properties: ["background-color"],
  mode: "raw",
  family: "color",
  emit: "bg",
};
const RING: Utility = {
  name: "ring",
  properties: [],
  mode: "raw",
  family: "effects",
  emit: "none",
};
const SHADOW: Utility = {
  name: "shadow",
  properties: [],
  mode: "raw",
  family: "effects",
  emit: "none",
};
const CONTENT: Utility = {
  name: "content",
  properties: ["content"],
  mode: "raw",
  family: "box",
  pseudo: true,
};
const W_PSEUDO: Utility = { ...W_KW, pseudo: true };
const BG_PSEUDO: Utility = { ...BG, pseudo: true };
const OPACITY: Utility = {
  name: "opacity",
  properties: ["opacity"],
  mode: "raw",
  family: "effects",
};
const GRID_COLS: Utility = {
  name: "grid-cols",
  properties: ["grid-template-columns"],
  mode: "integer",
  family: "grid",
  emit: "repeat",
  noBase: "1",
};

describe("utility registrations", () => {
  it("registers a dual utility as base, layer variable, resolver, and typed pair", () => {
    expect(squash(registrations(W))).toBe(
      squash(`
        @property --w { syntax: "*"; inherits: false; }
        @property --_w { syntax: "*"; inherits: false; }
        @property --_w-resolved { syntax: "*"; inherits: false; }
        @property --_w-len { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }
        @property --_w-num { syntax: "<number>"; inherits: false; initial-value: 0; }
      `),
    );
  });

  it("registers a tier of a utility as the modifier and its layer variable", () => {
    expect(squash(tierRegistrations(W, "md"))).toBe(
      squash(`
        @property --w--md { syntax: "*"; inherits: false; }
        @property --_w-md { syntax: "*"; inherits: false; }
      `),
    );
  });
});

describe("base rules", () => {
  it("emits the --w resolver with the descending breakpoint chain and the base rule reading it", () => {
    expect(squash(baseRule(W, BREAKPOINTS))).toBe(
      squash(`
        :where([style*="--w:"], [style*="--w--"]) {
          --_w-resolved: var(--_w-2xl, var(--_w-xl, var(--_w-lg, var(--_w-md, var(--_w-sm, var(--_w))))));
        }
        :where([style*="--w:"]) {
          --_w: var(--w);
          --_w-len: var(--_w-resolved);
          --_w-num: var(--_w-resolved);
          inline-size: calc(var(--_w-len) + var(--_w-num) * var(--spacing));
        }
      `),
    );
  });
});

describe("setters", () => {
  it("emits the md setter under the md style query copying every breakpoint utility", () => {
    expect(squash(setterRule("md", [W]))).toBe(
      squash(`
        @container (width >= 48rem) {
          :where([style*="--md:"]) {
            --_w-md: var(--w--md);
          }
        }
      `),
    );
  });
});

describe("state tiers", () => {
  it("registers a state tier as the modifier, its group twin, and both layer variables", () => {
    expect(squash(tierRegistrations(OPACITY, "hover"))).toBe(
      squash(`
        @property --opacity--hover { syntax: "*"; inherits: false; }
        @property --_opacity-hover { syntax: "*"; inherits: false; }
        @property --group-opacity--hover { syntax: "*"; inherits: false; }
        @property --_opacity-g-hover { syntax: "*"; inherits: false; }
      `),
    );
  });

  it("emits the hover setter inside @media (hover: hover) with its group twin", () => {
    expect(squash(setterRule("hover", [OPACITY]))).toBe(
      squash(`
        @media (hover: hover) {
          :where(:hover[style*="--hover:"]) {
            --_opacity-hover: var(--opacity--hover);
          }
          :where(:where(ui-group, [data-ui~="group"]):hover [style*="--group-"]) {
            --_opacity-g-hover: var(--group-opacity--hover);
          }
        }
      `),
    );
  });

  it("emits the disabled setter with the aria fallback and no media query", () => {
    expect(squash(setterRule("disabled", [OPACITY]))).toBe(
      squash(`
        :where(:is(:disabled, [aria-disabled="true"])[style*="--disabled:"]) {
          --_opacity-disabled: var(--opacity--disabled);
        }
        :where(:where(ui-group, [data-ui~="group"]):is(:disabled, [aria-disabled="true"]) [style*="--group-"]) {
          --_opacity-g-disabled: var(--group-opacity--disabled);
        }
      `),
    );
  });

  it("emits the --opacity resolver with starting, own states, then group states, then stuck, then the base", () => {
    expect(squash(baseRule(OPACITY, STATES))).toBe(
      squash(`
        :where([style*="--opacity:"], [style*="--opacity--"], [style*="--group-opacity--"]) {
          --_opacity-resolved: var(--_opacity-starting, var(--_opacity-disabled, var(--_opacity-checked-active, var(--_opacity-active, var(--_opacity-focus-visible, var(--_opacity-focus-within, var(--_opacity-checked-hover, var(--_opacity-hover, var(--_opacity-checked, var(--_opacity-current, var(--_opacity-open, var(--_opacity-g-disabled, var(--_opacity-g-active, var(--_opacity-g-focus-visible, var(--_opacity-g-focus-within, var(--_opacity-g-hover, var(--_opacity-g-checked, var(--_opacity-g-current, var(--_opacity-g-open, var(--_opacity-stuck, var(--_opacity)))))))))))))))))))));
        }
        :where([style*="--opacity:"]) {
          --_opacity: var(--opacity);
          opacity: var(--_opacity-resolved);
        }
      `),
    );
  });
});

describe("checked-hover and checked-active", () => {
  const PAIR = ["checked-active", "checked-hover"];

  it("tier the color and effects families only", () => {
    for (const utility of UTILITIES) {
      const taken = tiersOf(utility).filter((tier) => PAIR.includes(tier));
      const paint = utility.family === "color" || utility.family === "effects";
      const states = tiersOf(utility).includes("checked");
      expect(taken, utility.name).toEqual(paint && states ? PAIR : []);
    }
  });

  it("have no group form, and cost four substrings", () => {
    const files = generate();
    const css = [...files].filter(([name]) => name.endsWith(".css")).map(([, text]) => text);
    const all = css.join("\n");
    expect(all).not.toMatch(/--group-[a-z-]+--checked-(?:hover|active)/);
    expect(all).not.toMatch(/-g-checked-(?:hover|active)/);
    expect(all.match(/\[style\*="[^"]*--checked-(?:hover|active)[^"]*"\]/g)).toHaveLength(4);
    expect(files.get("_utilities-tier-checked-hover.css")).toContain("@media (hover: hover)");
  });

  it("no tier's gate matches inside another tier's utility", () => {
    for (const tier of STATES)
      for (const other of STATES)
        if (tier !== other) expect(`--bg--${other}: red`).not.toContain(`--${tier}:`);
  });
});

describe("trimmed tiers", () => {
  const tiers = (name: string) => tiersOf(UTILITIES.find((utility) => utility.name === name)!);

  it.each([
    "isolation",
    "font-family",
    "font-style",
    "container-name",
    "shadow-intensity",
    "shadow-blur",
    "shadow-distance",
  ])("--%s takes no tiers", (name) => {
    expect(tiers(name)).toEqual([]);
  });

  it("--border-style takes states only, --shadow-angle breakpoints only", () => {
    expect(tiers("border-style")).toEqual(STATES.filter((state) => state !== "starting"));
    expect(tiers("shadow-angle")).toEqual(BREAKPOINTS);
  });

  it.each([
    "anchor-name",
    "position-anchor",
    "position-area",
    "text-wrap",
    "text-decoration",
    "border-style",
    "mix-blend",
    "animation",
    "transition",
    "transition-duration",
    "transition-delay",
    "z",
  ])("--%s has no starting tier, and keeps its other states", (name) => {
    expect(tiers(name)).not.toContain("starting");
    expect(tiers(name)).toEqual(expect.arrayContaining(["hover", "disabled", "stuck"]));
  });

  it("emits nothing for a trimmed tier", () => {
    const all = [...generate().values()].join("\n");
    for (const gone of [
      "--isolation--md",
      "--font-family--md",
      "--font-style--md",
      "--border-style--md",
      "--container-name--md",
      "--shadow-angle--hover",
      "--group-shadow-angle--hover",
      "--z--starting",
      "--transition--starting",
      "--animation--starting",
      "--anchor-name--starting",
    ]) {
      expect(all, gone).not.toContain(gone);
    }
    // their neighbors stay
    for (const kept of [
      "--shadow-angle--md",
      "--border-style--hover",
      "--container-type--md",
      "--z--hover",
    ]) {
      expect(all, kept).toContain(kept);
    }
  });
});

describe("starting state", () => {
  it("copies --<utility>--starting inside @starting-style, with no group form", () => {
    expect(squash(setterRule("starting", [OPACITY]))).toBe(
      squash(`
        @starting-style {
          :where([style*="--starting:"]) {
            --_opacity-starting: var(--opacity--starting);
          }
        }
      `),
    );
    expect(tierRegistrations(OPACITY, "starting")).not.toContain("group-");
  });
});

describe("no-base rules", () => {
  it("emits the --grid-cols base rule as a repeat() of the resolver", () => {
    expect(squash(baseRule(GRID_COLS, BREAKPOINTS))).toContain(
      squash(`
        :where([style*="--grid-cols:"]) {
          --_grid-cols: var(--grid-cols);
          grid-template-columns: repeat(var(--_grid-cols-resolved), minmax(0, 1fr));
        }
      `),
    );
  });

  it("emits a no-base rule for --grid-cols gated on any tier, ending in the literal 1, skipping what it is given", () => {
    expect(squash(noBaseRule(GRID_COLS, ["hr"]))).toBe(
      squash(`
        :where([style*="--grid-cols--"]:not(hr)) {
          grid-template-columns: repeat(var(--_grid-cols-resolved, 1), minmax(0, 1fr));
        }
      `),
    );
  });
});

describe("keyword rules", () => {
  it("emits a base keyword as written, then per tier a typed restore and a raw keyword rule", () => {
    expect(squash(keywordRules({ ...W_KW, keywords: ["auto"] }, ["md"]))).toBe(
      squash(`
        :where(:is([style*="--w: auto"])) {
          inline-size: var(--_w-resolved);
        }
        @container (width >= 48rem) {
          :where([style*="--w:"][style*="--w--md:"]) {
            inline-size: calc(var(--_w-len) + var(--_w-num) * var(--spacing));
          }
          :where([style*="--w:"]:is([style*="--w--md: auto"])) {
            inline-size: var(--_w-resolved);
          }
        }
      `),
    );
  });

  it("gates a no-base utility's tiers on a base, and its defaults copy on the tier alone", () => {
    const GRID_KW: Utility = { ...GRID_COLS, keywords: ["none"] };
    expect(squash(keywordRules(GRID_KW, ["md"]))).toContain(
      squash(`
        :where([style*="--grid-cols:"][style*="--grid-cols--md:"]) {
          grid-template-columns: repeat(var(--_grid-cols-resolved), minmax(0, 1fr));
        }
      `),
    );
    const defaults = squash(keywordRules(GRID_KW, ["md"], { skips: ["hr"] }));
    expect(defaults).toContain(
      squash(`
        :where(:not(hr)[style*="--grid-cols--md:"]) {
          grid-template-columns: repeat(var(--_grid-cols-resolved), minmax(0, 1fr));
        }
      `),
    );
    // the base keyword rule lives in the utilities copy only
    expect(defaults).not.toContain('[style*="--grid-cols: none"]');
  });

  it("orders keyword rules after the typed rule and the tiers ascending", () => {
    const css = generate().get("_utilities-sizing.css")!;
    const typed = css.indexOf("inline-size: calc(var(--_w-len)");
    const sm = css.indexOf('[style*="--w--sm: auto"]');
    const md = css.indexOf('[style*="--w--md: auto"]');
    expect(typed).toBeGreaterThan(-1);
    expect(sm).toBeGreaterThan(typed);
    expect(md).toBeGreaterThan(sm);
  });

  it("the count utilities take no keyword: subgrid is a display", () => {
    const files = generate();
    for (const file of ["_utilities-grid.css", "_defaults.css"])
      expect(files.get(file)!).not.toMatch(/--grid-(cols|rows)(--\w+)?: subgrid/);
  });

  it("keeps keyword gates per utility, so --h never reads --w's forms", () => {
    const css = generate().get("_utilities-sizing.css")!;
    const hRules = css.split("\n").filter((line) => line.includes('[style*="--h'));
    expect(hRules.join("\n")).not.toContain('"--w: ');
  });
});

describe("the defaults layer", () => {
  it("holds every tier-only rule, below the components, and no base-gated rule", () => {
    const css = generate().get("_defaults.css")!;
    expect(css).toContain("@layer defaults {");
    expect(css).toContain('[style*="--band--"]');
    expect(css).not.toMatch(/\[style\*="--[a-z]+(?:-[a-z]+)*:"\]/);
    for (const [file, text] of generate()) {
      if (file.startsWith("_utilities-"))
        expect(text, file).not.toContain("var(--_band-resolved, auto)");
    }
  });

  it("skips no layout child: the layout's own rule wins by layer", () => {
    expect(generate().get("_defaults.css")!).not.toContain("ui-layout > *");
  });
});

describe("no-base rules for dual utilities", () => {
  it("emits the --gap no-base rule through the typed pair with a zero fallback", () => {
    expect(squash(noBaseRule(GAP))).toBe(
      squash(`
        :where([style*="--gap--"]) {
          --_gap-len: var(--_gap-resolved, 0);
          --_gap-num: var(--_gap-resolved, 0);
          gap: calc(var(--_gap-len) + var(--_gap-num) * var(--spacing));
        }
      `),
    );
  });
});

describe("grid placement (Tailwind col-span / col-start / col-end)", () => {
  const flow = () => generate().get("_utilities-flow.css")!;

  it("--col-span emits span n / span n, and its no-base form falls back to span 1", () => {
    expect(squash(flow())).toContain(
      squash(`
        :where([style*="--col-span:"]) {
          --_col-span: var(--col-span);
          grid-column: span var(--_col-span-resolved) / span var(--_col-span-resolved);
        }
      `),
    );
    expect(generate().get("_defaults.css")!).toContain(
      "grid-column: span var(--_col-span-resolved, 1) / span var(--_col-span-resolved, 1);",
    );
  });

  it("--corner-shape reads its value with a fallback, which WebKit needs to apply it", () => {
    const box = generate().get("_utilities-box.css")!;
    expect(box).toContain("corner-shape: var(--_corner-shape-resolved, round);");
    expect(box).not.toContain("corner-shape: var(--_corner-shape-resolved);");
  });

  it("--display: grid defaults to place-content: start stretch below the components", () => {
    const css = generate().get("_defaults.css")!;
    const rule = css.slice(css.indexOf('[style*="--display: inline-grid"]'));
    // a pile at any tier, item alignment, and primitives keep the free space to center in
    for (const skip of [
      '[style*="grid-pile"]',
      '[style*="--place-items"]',
      '[style*="--items"]',
      "[data-ui]",
      // tag forms are primitives too: ui-accordion, ui-card, ...
      ...TAG_FORMS,
    ])
      expect(rule.slice(0, rule.indexOf("{")), skip).toContain(skip);
    expect(rule).toContain("place-content: var(--_place-content-resolved, start stretch);");
    // after the tier-only place-content rule, so its `normal` fallback can't undo the default
    expect(css.indexOf("start stretch);")).toBeGreaterThan(
      css.indexOf("--_place-content-resolved, normal"),
    );
    expect(generate().get("_utilities-flow.css")!).not.toContain("start stretch");
  });

  it("start and end follow span in source so they combine like Tailwind's", () => {
    const css = flow();
    expect(css.indexOf("grid-column-start:")).toBeGreaterThan(css.indexOf("--_col-span: var"));
    expect(css.indexOf("grid-row-end:")).toBeGreaterThan(css.indexOf("--_row-span: var"));
  });
});

describe("track-bringing displays", () => {
  const flowCss = () => generate().get("_utilities-flow.css")!;
  const gridCss = () => generate().get("_utilities-grid.css")!;

  it("subgrid sets both channels, and its one-axis forms give the other back, in that order", () => {
    const css = flowCss();
    const both = css.indexOf(
      ':where([style*="--display: subgrid"]) { --_display: grid; --_display-cols: subgrid; --_display-rows: subgrid; }',
    );
    const col = css.indexOf(
      ':where([style*="--display: subgrid-col"]) { --_display-rows: var(--_grid-rows-tracks, none); }',
    );
    const row = css.indexOf(
      ':where([style*="--display: subgrid-row"]) { --_display-cols: var(--_grid-cols-tracks, none); }',
    );
    expect(both).toBeGreaterThan(-1);
    expect(col).toBeGreaterThan(both);
    expect(row).toBeGreaterThan(both);
  });

  it("a tier naming any display resets both channels before a keyword at that tier sets them", () => {
    const css = flowCss();
    const reset = css.indexOf(
      "--_display-cols-md: var(--_grid-cols-tracks, none); --_display-rows-md: var(--_grid-rows-tracks, none); }",
    );
    expect(reset).toBeGreaterThan(-1);
    expect(css.lastIndexOf(':where([style*="--display--md:"])', reset)).toBeGreaterThan(-1);
    expect(css.indexOf('[style*="--display--md: grid-gallery"]')).toBeGreaterThan(reset);
    expect(css.indexOf('[style*="--display--md: subgrid"]')).toBeGreaterThan(reset);
    // a count at the tier takes its axis back first, so a display at the same tier still wins
    const count = css.indexOf(
      ':where([style*="--grid-cols--md:"]) { --_display-cols-md: var(--_grid-cols-tracks, none); }',
    );
    expect(count).toBeGreaterThan(-1);
    expect(count).toBeLessThan(reset);
  });

  it("emits the tracks once, after the counts and before the raw templates", () => {
    const css = squash(gridCss());
    const rule = squash(displayTrackRules());
    expect(css.split(rule)).toHaveLength(2);
    expect(rule).toContain(
      "grid-template-rows: var(--_display-rows-2xl, var(--_display-rows-xl, var(--_display-rows-lg, var(--_display-rows-md, var(--_display-rows-sm, var(--_display-rows, var(--_grid-rows-tracks, revert-layer)))))));",
    );
    expect(css.indexOf(rule)).toBeGreaterThan(css.indexOf("--_grid-rows: var(--grid-rows);"));
    expect(css.indexOf(rule)).toBeLessThan(css.indexOf("--_template-cols: var(--template-cols);"));
  });

  it("the gallery flags each count that would orphan a child, three to six", () => {
    const css = flowCss();
    for (const d of [3, 4, 5, 6])
      expect(css).toContain(
        `:where([style*="grid-gallery"]:has(> :nth-child(${d}n + 1 of :not([hidden], template, script, style)):nth-last-child(1 of :not([hidden], template, script, style)))) { --_gallery-o${d}: 1; }`,
      );
    expect(css).not.toContain("nth-child(2n + 1 of");
    expect(css).not.toContain("nth-child(7n + 1 of");
    expect(css).toContain("--_gallery-min: min(var(--ui-gallery-min-w, 20ch), 100%);");
    // capped at six: a seventh of the width, less the gaps, is always too wide for seven
    expect(css).toContain("(100% - 6 * var(--_gallery-gap)) / 7 + 1px");
  });

  it("registers the channels and the gallery's variables, non-inheriting", () => {
    const css = generate().get("_properties.css")!;
    for (const name of [
      "_display-cols",
      "_display-rows-2xl",
      "_grid-cols-tracks",
      "_gallery-cols",
      "_gallery-o3",
      "_gallery-o6",
    ])
      expect(css).toContain(`@property --${name} { syntax: "*"; inherits: false; }`);
  });
});

describe("emission shapes", () => {
  it("a two-property dual utility emits both properties from one pair", () => {
    expect(squash(baseRule(SIZE, ["md"]))).toContain(
      squash(`
        inline-size: calc(var(--_size-len) + var(--_size-num) * var(--spacing));
        block-size: calc(var(--_size-len) + var(--_size-num) * var(--spacing));
      `),
    );
  });

  it("line-clamp emits the -webkit-box quartet", () => {
    expect(squash(baseRule(LINE_CLAMP, ["md"]))).toContain(
      squash(`
        :where([style*="--line-clamp:"]) {
          --_line-clamp: var(--line-clamp);
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: var(--_line-clamp-resolved);
          overflow: hidden;
        }
      `),
    );
  });

  it("grid-fit emits an auto-fit repeat with the resolved minimum", () => {
    expect(squash(baseRule(GRID_FIT, ["md"]))).toContain(
      squash(`
        grid-template-columns: repeat(auto-fit, minmax(min(var(--_grid-fit-resolved), 100%), 1fr));
      `),
    );
  });

  it("a tier-less utility resolves straight to its base", () => {
    expect(squash(baseRule(ROUNDED, []))).toBe(
      squash(`
        :where([style*="--radius:"]) {
          --_radius: var(--radius);
          --_radius-resolved: var(--_radius);
          border-radius: var(--_radius-resolved);
        }
      `),
    );
  });
});

describe("color and effects composition", () => {
  it("--bg emits a relative oklch with the resolved alpha, defaulting to 1", () => {
    expect(squash(baseRule(BG, ["hover"]))).toContain(
      squash(`
        :where([style*="--bg:"]) {
          --_bg: var(--bg);
          background-color: oklch(from var(--_bg-resolved) l c h / calc(alpha * var(--_bg-alpha-resolved, 1)));
        }
      `),
    );
  });

  it("a composite-only utility keeps its resolver and base copy but emits no property", () => {
    expect(squash(baseRule(RING, ["hover"]))).toBe(
      squash(`
        :where([style*="--ring:"], [style*="--ring--"], [style*="--group-ring--"]) {
          --_ring-resolved: var(--_ring-hover, var(--_ring-g-hover, var(--_ring)));
        }
        :where([style*="--ring:"]) {
          --_ring: var(--ring);
        }
      `),
    );
  });

  it("a px utility resolves to one signed length, ending its chain in chainEnd", () => {
    const focusRing: Utility = {
      name: "focus-ring",
      properties: [],
      mode: "raw",
      family: "effects",
      emit: "px",
      tiers: "breakpoints",
      chainEnd: "var(--ring-width)",
    };
    expect(squash(baseRule(focusRing, ["md"]))).toBe(
      squash(`
        :where([style*="--focus-ring:"], [style*="--focus-ring--"]) {
          --_focus-ring-resolved: var(--_focus-ring-md, var(--_focus-ring, var(--ring-width)));
          --_focus-ring-len: var(--_focus-ring-resolved);
          --_focus-ring-num: var(--_focus-ring-resolved);
          --_focus-ring-w: calc(var(--_focus-ring-len) + var(--_focus-ring-num) * 1px);
        }
        :where([style*="--focus-ring:"]) {
          --_focus-ring: var(--focus-ring);
        }
      `),
    );
    expect(registrations(focusRing)).toContain(
      '@property --_focus-ring-len { syntax: "<length>"; inherits: false; initial-value: 0px; }',
    );
  });

  it("ring, shadow, and elevation compose into one box-shadow behind the focus-shadow placeholder, and tier-only on plain elements", () => {
    const offset = "abs(var(--_ring-offset-w, 0px))";
    const band = `(${offset} + abs(var(--_ring-w, 0px)))`;
    const inset = "max(0, -1 * sign(var(--_ring-w, 0px)))";
    const offsetColor = "var(--_ring-offset-color-resolved, transparent)";
    const color = "var(--_ring-color-resolved, var(--color-ring))";
    const emission = `box-shadow: var(--_focus-shadow, 0 0 #0000), 0 0 0 calc(${offset} * (1 - ${inset})) ${offsetColor}, 0 0 0 calc(${band} * (1 - ${inset})) ${color}, inset 0 0 0 calc(${offset} * ${inset}) ${offsetColor}, inset 0 0 0 calc(${band} * ${inset}) ${color}, var(--_shadow-resolved, var(--_elevation-shadow, 0 0 #0000));`;
    expect(squash(compositeRule([RING, SHADOW]))).toBe(
      squash(`
        :where(:is([style*="--shadow:"], [style*="--ring:"], [style*="--ring-color:"], [style*="--ring-offset:"], [style*="--ring-offset-color:"], [style*="--elevation:"])) {
          ${emission}
        }
      `),
    );
    expect(squash(compositeRule([RING, SHADOW], { skips: ["hr"] }))).toBe(
      squash(`
        :where(:is(:is([style*="--shadow--"], [style*="--ring--"], [style*="--ring-color--"], [style*="--ring-offset--"], [style*="--ring-offset-color--"], [style*="--elevation--"]), :is([style*="--group-shadow--"], [style*="--group-ring--"], [style*="--group-ring-color--"], [style*="--group-ring-offset--"], [style*="--group-ring-offset-color--"], [style*="--group-elevation--"])):not(hr)) {
          ${emission}
        }
      `),
    );
  });
});

describe("border shorthand", () => {
  const BORDER: Utility = {
    name: "border",
    properties: [],
    mode: "raw",
    family: "color",
    emit: "border",
  };

  it("registers typed channels that sort the value into a number, a length, or a color", () => {
    expect(squash(registrations(BORDER))).toBe(
      squash(`
        @property --border { syntax: "*"; inherits: false; }
        @property --_border { syntax: "*"; inherits: false; }
        @property --_border-resolved { syntax: "*"; inherits: false; }
        @property --_border-len { syntax: "<length>"; inherits: false; initial-value: 0px; }
        @property --_border-num { syntax: "<number>"; inherits: false; initial-value: 0; }
        @property --_border-is-len { syntax: "<number>"; inherits: false; initial-value: 0; }
        @property --_border-is-num { syntax: "<number>"; inherits: false; initial-value: 0; }
        @property --_border-clr { syntax: "<color>"; inherits: false; initial-value: transparent; }
        @property --_border-w { syntax: "*"; inherits: false; }
        @property --_border-c { syntax: "*"; inherits: false; }
      `),
    );
  });

  it("derives width (1px for a color, abs(n) px for a number, the length itself) and color (--color-border unless a color)", () => {
    expect(squash(baseRule(BORDER, []))).toBe(
      squash(`
        :where([style*="--border:"]) {
          --_border: var(--border);
          --_border-resolved: var(--_border);
          --_border-len: var(--_border-resolved);
          --_border-num: var(--_border-resolved);
          --_border-is-len: calc(sin(atan2(var(--_border-resolved), 1px)) * 0 + 1);
          --_border-is-num: calc(var(--_border-resolved) * 0 + 1);
          --_border-clr: var(--_border-resolved);
          --_border-w: calc(abs(var(--_border-len)) + abs(var(--_border-num)) * 1px + (1 - var(--_border-is-num) - var(--_border-is-len)) * 1px);
          --_border-c: color-mix(in oklch, var(--_border-clr) calc((1 - var(--_border-is-num) - var(--_border-is-len)) * 100%), var(--color-border));
        }
      `),
    );
  });

  it("emits each side from the all-sides longhand, then the side, axis, and all-sides shorthands", () => {
    expect(squash(borderSideRules())).toContain(
      squash(`
        :where([style*="--border:"], [style*="--border-x:"], [style*="--border-l:"]) {
          border-inline-start-width: var(--_border-width-resolved, var(--_border-l-w, var(--_border-x-w, var(--_border-w))));
          border-inline-start-style: var(--_border-style-resolved, solid);
          border-inline-start-color: var(--_border-color-resolved, var(--_border-l-c, var(--_border-x-c, var(--_border-c))));
        }
      `),
    );
    expect(squash(borderSideRules())).toContain(
      squash(`:where([style*="--border:"], [style*="--border-y:"], [style*="--border-b:"]) {
          border-block-end-width: var(--_border-width-resolved, var(--_border-b-w, var(--_border-y-w, var(--_border-w))));`),
    );
  });

  it("gives each --divide axis the border's typed channels, inheriting slots, and a flag that stops at the children", () => {
    const axis = registrations(UTILITIES.find((utility) => utility.name === "divide-x")!);
    expect(axis).toContain(
      '@property --_divide-x-clr { syntax: "<color>"; inherits: false; initial-value: transparent; }',
    );
    expect(axis).toContain('@property --_divide-x-a { syntax: "*"; inherits: true; }');
    expect(axis).toContain('@property --_divide-x-slot { syntax: "*"; inherits: false; }');
  });
});

describe("stuck state", () => {
  const css = () => generate().get("_utilities-tier-stuck.css")!;

  it("makes sticky and --stuck-state elements scroll-state containers publishing their side, keeping layout children inline-size", () => {
    const text = squash(css());
    expect(text).toContain(
      squash(
        `:where([style*=": sticky"], [style*="--stuck-state:"]) { container-type: scroll-state; --_stuck-type: scroll-state; --_stuck-side: var(--stuck-state, top); }`,
      ),
    );
    expect(text).toContain(
      squash(
        `:where(ui-layout > *, [data-ui~="layout"] > *):where([style*=": sticky"], [style*="--stuck-state:"]) { container-type: inline-size scroll-state; }`,
      ),
    );
    expect(text).not.toMatch(/\bsection\b/);
  });

  it("switches the flag for descendants per side, natively and from data-ui-stuck, top by default", () => {
    const text = squash(css());
    const top =
      ':is([style*="--stuck-state: top"], [style*=": sticky"]:not([style*="--stuck-state:"]))';
    expect(text).toContain(
      squash(
        `@container scroll-state(stuck: top) and style(--_stuck-side: top) { :where([style*="--stuck:"]) { --_stuck-on: ; } }`,
      ),
    );
    expect(text).toContain(
      squash(
        `@container scroll-state(stuck: bottom) and style(--_stuck-side: bottom) { :where([style*="--stuck:"]) { --_stuck-on: ; } }`,
      ),
    );
    // the polyfill: the container compares its side with the attribute and publishes an inherited flag
    expect(text).toContain(squash(`:where(${top}[data-ui-stuck~="top"]) { --_stuck-polyfill: ; }`));
    expect(text).toContain(
      squash(`:where([style*="--stuck:"]) { --_stuck-on: var(--_stuck-polyfill); }`),
    );
    expect(text).not.toContain("scrollable");
  });

  it("never names the container from a reader rule (a [style*=] ancestor compound would invalidate every styled descendant on any inline style change)", () => {
    const readers = css()
      .split("\n")
      .filter((line) => line.includes('[style*="--stuck:"]'));
    expect(readers.length).toBeGreaterThan(0);
    for (const line of readers)
      expect(line.trim()).toMatch(/^:where\(\[style\*="--stuck:"\]\) \{$/);
  });

  it("copies every utility behind the flag once, outside both @supports blocks", () => {
    const text = css();
    const copy = text.indexOf("--_bg-stuck: var(--_stuck-on) var(--bg--stuck);");
    expect(copy).toBeGreaterThan(text.lastIndexOf("@supports"));
    expect(text.match(/--_bg-stuck:/g)).toHaveLength(1);
  });
});

describe("gradients", () => {
  it("composes each type's prelude with the shared --bg-stops into background-image", () => {
    expect(squash(gradientRules())).toBe(
      squash(`
        :where([style*="--bg-linear:"]) {
          background-image: linear-gradient(var(--_bg-linear-resolved), var(--_bg-stops-resolved));
        }
        :where([style*="--bg-radial:"]) {
          background-image: radial-gradient(var(--_bg-radial-resolved), var(--_bg-stops-resolved));
        }
        :where([style*="--bg-conic:"]) {
          background-image: conic-gradient(var(--_bg-conic-resolved), var(--_bg-stops-resolved));
        }
      `),
    );
  });

  it("composes --mask-linear with --mask-stops into one unrepeated, intersected mask-image", () => {
    expect(squash(maskRules())).toBe(
      squash(`
        :where([style*="--mask-linear:"]) {
          mask-image: linear-gradient(var(--_mask-linear-resolved), var(--_mask-stops-resolved));
          -webkit-mask-composite: source-in;
          mask-composite: intersect;
          mask-repeat: no-repeat;
        }
      `),
    );
  });

  it("--bg: none drops background-image at the base and each state, hover behind its media guard", () => {
    const css = squash(bgNoneRules());
    expect(
      css.startsWith(squash(`:where([style*="--bg: none"]) { background-image: none; }`)),
    ).toBe(true);
    expect(css).toContain(
      squash(`@media (hover: hover) {
        :where(:hover[style*="--bg--hover: none"]) { background-image: none; }
      }`),
    );
    // own states come after group states, and disabled (highest) last
    expect(css.indexOf('"--bg--open: none"')).toBeGreaterThan(
      css.indexOf('"--group-bg--disabled: none"'),
    );
    expect(css.lastIndexOf("background-image: none")).toBeGreaterThan(
      css.indexOf('"--bg--disabled: none"'),
    );
  });

  it("emits the gradient and none rules after the color utilities, none last", () => {
    const css = generate().get("_utilities-color.css")!;
    expect(css.indexOf("linear-gradient(")).toBeGreaterThan(
      css.indexOf("--_bg-stops: var(--bg-stops)"),
    );
    expect(css.indexOf('[style*="--bg: none"]')).toBeGreaterThan(css.indexOf("conic-gradient("));
  });
});

describe("pseudo-element utilities", () => {
  it("emits an exact-gated ::before rule reading the unregistered utility", () => {
    expect(squash(pseudoRule(CONTENT, "before"))).toBe(
      squash(`
        :where([style*="--before-content:"])::before {
          content: var(--before-content);
        }
      `),
    );
  });

  it("a dual sizing utility on a pseudo-element uses its own typed pair", () => {
    expect(squash(pseudoRule(W_PSEUDO, "after"))).toBe(
      squash(`
        :where([style*="--after-w:"])::after {
          --_after-w-len: var(--after-w);
          --_after-w-num: var(--after-w);
          inline-size: calc(var(--_after-w-len) + var(--_after-w-num) * var(--spacing));
        }
      `),
    );
  });

  it("bg on a pseudo-element keeps the relative oklch with --before-bg-alpha", () => {
    expect(squash(pseudoRule(BG_PSEUDO, "before"))).toBe(
      squash(`
        :where([style*="--before-bg:"])::before {
          background-color: oklch(from var(--before-bg) l c h / calc(alpha * var(--before-bg-alpha, 1)));
        }
      `),
    );
  });

  it("a utility without pseudo eligibility emits nothing", () => {
    expect(pseudoRule(GAP, "before")).toBe("");
  });
});

describe("generated comments", () => {
  it("never close early (a `*/` inside a comment swallows the next rule)", () => {
    for (const [file, text] of generate()) {
      expect(text.split("/*").length, file).toBe(text.split("*/").length);
    }
  });
});

describe("formatter round-trip", () => {
  it("keeps the colon directly after a utility name inside a style attribute", () => {
    // oxfmt keeps style values verbatim for HTML (zazz/style-format lays them
    // out); vp needs the file inside the workspace, so the scratch dir sits in
    // this package.
    const here = dirname(fileURLToPath(import.meta.url));
    const dir = mkdtempSync(join(here, "..", ".fmt-"));
    const file = join(dir, "page.html");
    writeFileSync(
      file,
      `<!doctype html>\n<div\n  style="\n    --p: 4;\n    --w--md: fit-content;\n    --before-content: '';\n  "\n>\n  x\n</div>\n`,
    );
    const result = spawnSync("vp", ["fmt", file], { encoding: "utf8" });
    const formatted = readFileSync(file, "utf8");
    rmSync(dir, { recursive: true, force: true });
    expect(result.status, result.stderr).toBe(0);
    for (const gate of ["--p: 4", "--w--md: fit-content"]) {
      expect(formatted, formatted).toContain(gate);
    }
    // oxfmt turns '' into double quotes as entities; after HTML parsing the
    // attribute still reads `--before-content: ""`, which the gate matches.
    expect(formatted, formatted).toMatch(/--before-content: (''|&quot;&quot;)/);
  });
});

describe("generated stylesheets", () => {
  it("are the breakpoints file, the defaults layer, the kit styling data, the registrations, one registration file per breakpoint, and one file per family", () => {
    expect([...generate().keys()]).toEqual([
      "_breakpoints.css",
      "_shadows.css",
      "_defaults.css",
      "kit-styling.ts",
      "_properties.css",
      ...BREAKPOINTS.map((bp) => `_properties-${bp}.css`),
      ...STATES.map((state) => `_properties-${state}.css`),
      ...BREAKPOINTS.map((bp) => `_utilities-tier-${bp}.css`),
      ...STATES.map((state) => `_utilities-tier-${state}.css`),
      "_utilities-flow.css",
      "_utilities-grid.css",
      "_utilities-spacing.css",
      "_utilities-margin.css",
      "_utilities-sizing.css",
      "_utilities-typography.css",
      "_utilities-color.css",
      "_utilities-effects.css",
      "_utilities-box.css",
      "_utilities-sr.css",
      "_utilities-pseudo.css",
    ]);
  });

  it("on disk are what utilities.ts generates", () => {
    const stale: string[] = [];
    for (const [file, text] of generate()) {
      const committed = readFileSync(join(SRC, "base", file), "utf8");
      if (committed !== text) stale.push(file);
    }
    expect(stale, "run `vp run generate`").toEqual([]);
  });
});

describe("shadow tokens", () => {
  it("a multiplier re-declares the tokens, not the light, which would drop an ancestor's tint", () => {
    const css = generate().get("_shadows.css")!;
    const [light, tokens] = [...css.matchAll(/:root,\s*:where\((.*)\) \{([^}]*)\}/g)];
    expect(light![2]).toContain("--_shadow-color:");
    expect(light![2]).not.toContain("--shadow-md:");
    expect(tokens![2]).toContain("--shadow-md:");
    expect(tokens![2]).not.toContain("--_shadow-color:");
    for (const knob of ["intensity", "blur", "distance"]) {
      expect(light![1]).not.toContain(`--shadow-${knob}:`);
      expect(tokens![1]).toContain(`[style*="--shadow-${knob}:"]`);
    }
  });
});

describe("elevation formula", () => {
  it("folds a literal height into numbers: four layers, opacity clamped per layer", () => {
    const layers = elevationLayers(4).split(",\n");
    expect(layers).toHaveLength(4);
    const alphas = layers.map((layer) => Number(/\/ calc\(([\d.]+) \*/.exec(layer)?.[1]));
    expect(alphas).toEqual([0.08, 0.06, 0.03, 0]);
    // layer k of 4 sits at n × 4 × (k/4)² spacing steps
    expect(layers[3]).toContain(
      "calc(var(--spacing) * 16 * var(--default-shadow-distance) * var(--_shadow-y))",
    );
  });

  it("pulls each layer in by a negative spread that reads the layer's own blur", () => {
    const [near] = elevationLayers(4).split(",\n");
    expect(near).toContain(
      "max(1px, calc(var(--spacing) * 1 * var(--default-shadow-blur))) calc(max(1px, calc(var(--spacing) * 1 * var(--default-shadow-blur))) * -0.5) oklch(",
    );
    expect(elevationLayers(4)).not.toContain("drop-shadow");
  });

  it("leaves an expression to the browser, as a box-shadow list", () => {
    const list = elevationLayers("var(--_elevation-n)");
    expect(list.split(",\n")).toHaveLength(4);
    expect(list).toContain("calc((var(--_elevation-n) - 4) * 0.006)");
    expect(list).toMatch(
      /calc\(max\(1px, calc\(var\(--_elevation-n\) \* var\(--spacing\) \* 4 \* 0\.45 \* var\(--default-shadow-blur\)\)\) \* -0\.6\)/,
    );
  });

  it("scales offsets, blur, and alpha by the three --default-shadow-* knobs", () => {
    const [near] = elevationLayers(4).split(",\n");
    expect(near).toBe(
      "calc(var(--spacing) * 1 * var(--default-shadow-distance) * var(--_shadow-x)) " +
        "calc(var(--spacing) * 1 * var(--default-shadow-distance) * var(--_shadow-y)) " +
        "max(1px, calc(var(--spacing) * 1 * var(--default-shadow-blur))) " +
        "calc(max(1px, calc(var(--spacing) * 1 * var(--default-shadow-blur))) * -0.5) " +
        "oklch(from var(--_shadow-color) l c h / calc(0.08 * var(--default-shadow-intensity)))",
    );
    const list = elevationLayers("var(--_elevation-n)");
    expect(list).toContain(
      "calc(var(--_elevation-n) * var(--spacing) * 4 * var(--default-shadow-distance) * var(--_shadow-y))",
    );
    expect(list).toContain(
      "max(1px, calc(var(--_elevation-n) * var(--spacing) * 4 * 0.45 * var(--default-shadow-blur)))",
    );
    expect(list).toContain(
      "calc(clamp(0, calc((var(--_elevation-n) - 4) * 0.006), 0.04) * var(--default-shadow-intensity))",
    );
  });

  it("keeps every layer inside the element's top and sides: blur ≤ distance, spread ≥ half the blur", () => {
    for (const { r, s } of ELEVATION_LAYERS) {
      expect(r).toBeLessThanOrEqual(1);
      expect(s).toBeGreaterThanOrEqual(0.5);
      expect(s).toBeLessThanOrEqual(1);
    }
  });

  it("emits the layers as --_elevation-shadow for the box-shadow composite, not a filter", () => {
    const rule = elevationRule(UTILITIES);
    expect(rule).toContain("--_elevation-n: abs(var(--_elevation-resolved));");
    expect(rule).toContain("--_elevation-shadow: calc(var(--_elevation-n)");
    expect(rule).not.toContain("filter");
  });
});

describe("kit-styling.ts", () => {
  const styling = kitStyling();

  it("exports the kit's styling facts with each selector stored once", async () => {
    const module = await import("../src/base/kit-styling.ts");
    const indexed = indexStyling(styling);
    expect(module.KIT_SELECTORS).toEqual(indexed.selectors);
    expect(module.TIER_READS).toEqual(indexed.reads);
    expect(module.TIER_BLOCKS).toEqual(indexed.blocks);
    expect(new Set(indexed.selectors).size).toBe(indexed.selectors.length);
  });

  it("maps each utility to the elements the kit reads it on", () => {
    expect(styling.reads.px).toContain('[data-ui~="button"]');
    expect(styling.reads.px).toContain("kbd");
    expect(styling.reads.band).toEqual([':is(ui-layout, [data-ui~="layout"]) > *']);
    // only the horizontal field's rule reads --items
    expect(styling.reads.items).toContain(
      '[data-ui~="field"][data-field-orientation="horizontal"]',
    );
    expect(styling.reads.items).not.toContain('[data-ui~="field"]');
  });

  it("maps each tier-only utility to the elements the kit sets its property on", () => {
    // a popover paints itself; a card pads itself; inline code is padded by the reset
    expect(styling.blocks.bg).toContain("[popover]");
    expect(styling.blocks.p).toContain(':is(ui-card, [data-ui~="card"])');
    expect(styling.blocks.px).toContain("code");
    // the reset's normalizing (universal zeroing, a link's inherited decoration)
    // is what the defaults layer beats
    expect(styling.blocks.p).not.toContain("*");
    expect(styling.blocks["text-decoration"]).not.toContain("a");
    // a reset value that is not the utility's literal styles the element
    expect(styling.blocks.shrink).toContain("hr");
    // `inherit` on an inherited property keeps the parent's value
    expect(styling.blocks["text-align"]).toEqual(expect.arrayContaining(["button"]));
    // the browser's own styling sits below the defaults layer too
    expect(styling.blocks.position).toContain("dialog");
    // a card sets no opacity, so --opacity--hover works on it alone
    expect(styling.blocks.opacity).not.toContain(':is(ui-card, [data-ui~="card"])');
  });

  it("skips in the defaults layer only the reset's and the browser's deliberate styling", () => {
    const { skips } = styling;
    expect(skips.px).toContain("code");
    expect(skips.position).toContain("dialog");
    expect(skips.p).not.toContain("*");
    expect(skips.p ?? []).not.toContain(':is(ui-card, [data-ui~="card"])');
    // a switch styles the label that has it, not every label
    expect(Object.values(skips).flat()).not.toContain("label");
    expect(Object.values(skips).flat()).not.toContain(":not([data-gjs-type])");
  });

  it("strips states, keeps :not(), :has(), and :is() groups, and joins a one-compound group", () => {
    expect(restSelectors(":where(kbd):not([data-x]):hover > :is(a, b):has(> i:checked)")).toEqual([
      "kbd:not([data-x]) > :is(a, b):has(> i)",
    ]);
    expect(restSelectors(':where(ui-layout, [data-ui~="layout"]) > *')).toEqual([
      ':is(ui-layout, [data-ui~="layout"]) > *',
    ]);
    expect(restSelectors("label:has(> input):not(:disabled):first-child")).toEqual([
      "label:has(> input)",
    ]);
    expect(restSelectors('input[type="radio"]:checked + [data-x~="label"]')).toEqual([
      'input[type="radio"] + [data-x~="label"]',
    ]);
    expect(restSelectors('input[role="switch"]:checked')).toEqual(['input[role="switch"]']);
    expect(restSelectors(":root")).toEqual(["html"]);
    expect(restSelectors("label::after")).toEqual([]);
    expect(restSelectors("label:after")).toEqual([]);
    expect(restSelectors(":hover")).toEqual(["*"]);
    expect(restSelectors(':where([data-ui~="badge"]):where(a[href])')).toEqual([
      'a[data-ui~="badge"][href]',
    ]);
  });

  it("counts a rule as applying at rest unless it needs a state outside :not()", () => {
    expect(appliesAtRest("button:disabled")).toBe(false);
    expect(appliesAtRest(':where([data-ui~="button"]:is(:disabled, [aria-disabled="true"]))')).toBe(
      false,
    );
    expect(appliesAtRest("button:not(:disabled)")).toBe(true);
    expect(appliesAtRest("input:placeholder-shown")).toBe(true);
    expect(appliesAtRest(":target-within")).toBe(true);
  });

  it("tracks layers and resolves a nested &", () => {
    expect(
      styleRules("@layer ui.components { a, b { @media (x) { &:hover { --y: 1 } } } }").at(0),
    ).toEqual({
      selectors: ["a:hover", "b:hover"],
      declarations: " --y: 1 ;",
      layer: "ui.components",
    });
    expect(styleRules("@layer ui { @layer components { a { b: c } } }").at(0)!.layer).toBe(
      "ui.components",
    );
    expect(styleRules("a { b { --y: 1 } }").at(0)!.selectors).toEqual(["a b"]);
    expect(styleRules("@keyframes k { 0% { opacity: 0 } }").at(0)!.selectors).toEqual([]);
  });
});

describe("shorthand tiers", () => {
  it("gates a longhand's tier on its shorthand's base, falling back to the shorthand's value", () => {
    const pt = UTILITIES.find((utility) => utility.name === "pt")!;
    expect(squash(shorthandTierRule(pt))).toBe(
      squash(`
        :where(:is([style*="--py:"], [style*="--p:"])[style*="--pt--"]) {
          --_pt-len: var(--_pt-resolved, var(--_py-resolved, var(--_p-resolved, 0)));
          --_pt-num: var(--_pt-resolved, var(--_py-resolved, var(--_p-resolved, 0)));
          padding-block-start: calc(var(--_pt-len) + var(--_pt-num) * var(--spacing));
        }
      `),
    );
  });
});
