/**
 * @fileoverview Generates the VS Code custom-data files:
 * `editor/zazz.html-data.json` (every `data-ui` token, every `data-<name>-<key>`
 * attribute with its values, the tag forms) and `editor/zazz.css-data.json`
 * (every utility and tier form, the pseudo forms, the `--ui-*` hooks), and
 * `editor/zazz.lint-data.json` (the identities and state hooks the html lint
 * rules read where `<ui-debug>` reads the page's stylesheets), and each
 * primitive's own `src/primitives/<name>/<name>.json` (`primitive-data.ts`).
 * Sources: `src/base/utilities.ts`, `src/manifest.ts`, and the kit's own
 * stylesheets, fragments, and scripts. Run: `vp run generate` (also writes the
 * utilities); the freshness test pins the committed files to this generator.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BREAKPOINTS,
  ANIMATION_TOKENS,
  DISPLAY_WORDS,
  hasGroup,
  isState,
  UTILITIES,
  PSEUDO_ONLY,
  PSEUDO_SIDES,
  STUCK_STATE,
  tiersOf,
  type Utility,
} from "../src/base/utilities.ts";
import { PRIMITIVES } from "../src/manifest.ts";
import { indexStyling, kitStyling } from "./generate-utilities.ts";
import { languageData, type LanguageData } from "./language-data.ts";
import { PRIMITIVE_FILES, primitiveData } from "./primitive-data.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

// --- Formats (the subset VS Code reads) ---

export interface HtmlValue {
  name: string;
  description?: string;
}
export interface HtmlAttribute {
  name: string;
  description?: string;
  values: HtmlValue[];
}
export interface HtmlData {
  version: 1.1;
  tags: { name: string; description: string; attributes: HtmlAttribute[] }[];
  globalAttributes: HtmlAttribute[];
}
export interface CssProperty {
  name: string;
  description: string;
  values?: HtmlValue[];
}
export interface CssData {
  version: 1.1;
  properties: CssProperty[];
}
/** What `<ui-debug>` reads from the page's stylesheets, plus where the kit reads or sets each utility, for the linter. */
export interface LintData {
  identities: string[];
  /** Typography roles: the values of `data-font` the kit styles. */
  roles: string[];
  hooks: Record<string, string[]>;
  /** The selectors `reads` and `blocks` index (`KIT_SELECTORS`). */
  selectors: string[];
  /** For each utility, the elements the kit reads it on (`TIER_READS`), as indices into `selectors`. */
  reads: Record<string, number[]>;
  /** For each tier-only utility, the elements the kit sets its property on (`TIER_BLOCKS`), as indices. */
  blocks: Record<string, number[]>;
}

// --- Sources ---

function filesUnder(dir: string, test: (path: string) => boolean): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter(test)
    .map((path) => join(dir, path))
    .sort();
}

const GLOBALS: HtmlAttribute[] = [
  {
    name: "data-theme",
    description:
      "Pins the color scheme for this element and everything inside it; scopes nest. Without it the system setting applies.",
    values: [{ name: "dark" }, { name: "light" }],
  },
  {
    name: "data-navigation",
    description:
      "On <html>, swap: replace the body in place on navigations between opted-in pages. On a region, off: leave its links and forms to the browser.",
    values: [{ name: "swap" }, { name: "off" }],
  },
  {
    name: "data-navigation-persist",
    description:
      "Keep this element's live DOM, state and scroll offsets across in-page navigations; its links take aria-current from the next page. The value is an id both pages share.",
    values: [],
  },
  {
    name: "data-navigation-persist-mode",
    description:
      'Used with data-navigation-persist. "scroll" renders this element from the next page and keeps only its scroll offset (a section sidebar, a table of contents); "element", the default, keeps the element itself.',
    values: [{ name: "element" }, { name: "scroll" }],
  },
  {
    name: "data-draggable",
    description:
      "Keeps a press inside this element from dragging the drawer, toast, or carousel around it.",
    values: [{ name: "false" }],
  },
  {
    name: "data-style-guard",
    description: "Opts an element out of the style guard.",
    values: [{ name: "off" }],
  },
  {
    name: "data-debug-domains",
    description: "<ui-debug>: comma-separated hostnames the audit runs on.",
    values: [],
  },
  {
    name: "data-debug-warnings",
    description: "<ui-debug>: silences the unlisted-domain warning.",
    values: [{ name: "false" }],
  },
];

/** `data-ui` tokens the stylesheets declare plus those the fragments use. */
function uiTokens(css: string[], html: string[]): string[] {
  const tokens = new Set<string>();
  for (const text of css)
    for (const m of text.matchAll(/\[data-ui~="([^"]+)"\]/g)) tokens.add(m[1]!);
  for (const text of html) {
    for (const m of text.matchAll(/\sdata-ui="([^"]*)"/g)) {
      for (const token of m[1]!.split(/\s+/).filter(Boolean)) tokens.add(token);
    }
  }
  return [...tokens].sort();
}

/**
 * `data-<name>-<key>` attributes with their values. Values come from stylesheet
 * selectors (presets, slots, states) and, for those same attributes, from the
 * fragments; free-text config attributes (`data-autocomplete-value="Apple"`)
 * list no values. Script literals add names only under a known identity prefix,
 * with comments stripped, as do the typeahead engine's `config()` keys (under
 * each subclass's slot prefix), camelCase `dataset` reads, and slot values a
 * script selects (`[data-carousel-slot~="dots"]`).
 */
function dataAttributes(
  css: string[],
  html: string[],
  ts: string[],
  identities: string[],
): HtmlAttribute[] {
  const values = new Map<string, Set<string>>();
  const add = (name: string, value?: string) => {
    if (name === "data-ui" || name.startsWith("data-ui-") || name.startsWith("data-debug-")) return;
    // page-level globals are hand-written above; `data-navigation-*` shares a prefix with the navigation menu
    if (GLOBALS.some((global) => global.name === name)) return;
    const set = values.get(name) ?? new Set<string>();
    if (value !== undefined) for (const v of value.split(/\s+/).filter(Boolean)) set.add(v);
    values.set(name, set);
  };
  const enumerated = new Set<string>();
  const owned = (name: string) =>
    identities.some((id) => name.startsWith(`data-${id.split("-")[0]}-`) || name === `data-${id}`);
  for (const text of css) {
    for (const m of text.matchAll(/\[(data-[a-z0-9-]+)(?:~?=)"([^"]+)"\]/g)) {
      if (!owned(m[1]!)) continue;
      add(m[1]!, m[2]);
      enumerated.add(m[1]!);
    }
    for (const m of text.matchAll(/\[(data-[a-z0-9-]+)\]/g)) if (owned(m[1]!)) add(m[1]!);
  }
  for (const text of html) {
    for (const m of text.matchAll(/\s(data-[a-z0-9-]+)(?:="([^"]*)")?/g)) {
      const name = m[1]!;
      if (name === "data-ui" || !owned(name)) continue;
      const value = m[2];
      const listed =
        enumerated.has(name) && value !== undefined && /^[a-z0-9][a-z0-9 -]*$/.test(value);
      add(name, listed ? value : undefined);
    }
  }
  const codes = ts.map((text) =>
    text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1"),
  );
  const slotPrefix = /\bslotPrefix = "([a-z-]+)"/;
  const prefixes = codes.flatMap((code) => code.match(slotPrefix)?.[1] ?? []);
  const addOwned = (name: string) => {
    if (owned(name)) add(name);
  };
  for (const code of codes) {
    for (const m of code.matchAll(/["'`](data-[a-z0-9]+(?:-[a-z0-9]+)+)["'`]/g)) addOwned(m[1]!);
    // slots a script looks up but no stylesheet styles: `[data-carousel-slot~="dots"]`
    for (const m of code.matchAll(/\[(data-[a-z0-9-]+-slot)~?="([a-z0-9-]+)"\]/g))
      if (owned(m[1]!)) add(m[1]!, m[2]);
    // typeahead config: `this.config("<key>")` and `data-${this.slotPrefix}-<key>` read
    // data-<prefix>-<key> under the file's own prefix, or every subclass's in the base
    const own = code.match(slotPrefix)?.[1];
    const keys = [
      ...code.matchAll(/\bthis\.config\("([a-z0-9-]+)"\)/g),
      ...code.matchAll(/data-\$\{this\.slotPrefix\}-([a-z0-9]+(?:-[a-z0-9]+)*)/g),
    ].map((m) => m[1]!);
    for (const key of keys)
      for (const prefix of own ? [own] : prefixes) addOwned(`data-${prefix}-${key}`);
    // `dataset.revealStep` reads data-reveal-step
    // and `const { toasterTitle: title } = el.dataset` reads data-toaster-title
    const datasetKeys = [
      ...[...code.matchAll(/\bdataset\.([a-z][a-zA-Z0-9]*)/g)].map((m) => m[1]!),
      ...[...code.matchAll(/\{([^{}]*)\}\s*=\s*[\w.]+\.dataset\b/g)].flatMap((m) =>
        [...m[1]!.matchAll(/(?:^|,)\s*([a-z][a-zA-Z0-9]*)/g)].map((k) => k[1]!),
      ),
    ];
    for (const key of datasetKeys)
      addOwned(`data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
  }
  return [...values]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, set]) => ({
      name,
      description: describeAttribute(name),
      values: [...set].sort().map((v) => ({ name: v })),
    }));
}

function describeAttribute(name: string): string {
  if (name.endsWith("-slot")) return "Slot: a part inside the primitive.";
  // no script writes these two: the native element has its own open state (ADR-0020)
  if (name === "data-dialog-state" || name === "data-popover-state")
    return "State: open draws a look-only preview, any other value hides it; a native element ignores it.";
  if (name.endsWith("-state")) return "State: tokens the primitive's script writes.";
  const owner = Object.keys(PRIMITIVES)
    .sort((a, b) => b.length - a.length)
    .find(
      (primitive) =>
        name.startsWith(`data-${primitive}-`) ||
        name.startsWith(`data-${primitive.replace(/s$/, "")}-`),
    );
  if (name === "data-font")
    return "Typography role: one step of the type scale (size, leading, tracking); beats the font of the primitive it sits on.";
  return owner ? `Preset or config of the ${owner} primitive.` : "Data attribute the kit reads.";
}

function tags(ts: string[]): HtmlData["tags"] {
  const names = new Set<string>();
  for (const entry of Object.values(PRIMITIVES)) for (const tag of entry.tags ?? []) names.add(tag);
  for (const text of ts)
    for (const m of text.matchAll(/defineZazzElement\("([a-z-]+)"/g)) names.add(m[1]!);
  return [...names].sort().map((name) => ({
    name,
    description: `Zazz ${name.replace(/^ui-/, "")} (tag form; the attribute form is data-ui="${name.replace(/^ui-/, "")}").`,
    attributes: [],
  }));
}

/** Gradient utilities emit through a composite, so they describe themselves. */
const GRADIENT_DESCRIPTIONS: Record<string, string> = {
  "bg-linear":
    "background-image: linear-gradient(<this>, <--bg-stops>) — the prelude: a direction (to bottom, 45deg) and/or `in <color-space> [<hue> hue]`; color family.",
  "bg-radial":
    "background-image: radial-gradient(<this>, <--bg-stops>) — the prelude: shape, size, `at <position>`, and/or `in <color-space>`; color family.",
  "bg-conic":
    "background-image: conic-gradient(<this>, <--bg-stops>) — the prelude: `from <angle>`, `at <position>`, and/or `in <color-space> [<hue> hue]`; color family.",
  "bg-stops":
    "the color stops for --bg-linear, --bg-radial, or --bg-conic (normal gradient stop syntax); color family.",
};

function describeUtility(utility: Utility): string {
  if (GRADIENT_DESCRIPTIONS[utility.name]) return GRADIENT_DESCRIPTIONS[utility.name]!;
  if (utility.name === "bg") {
    return "background-color — any color, or `none` (transparent, and clears background-image); color family.";
  }
  if (utility.emit === "border") {
    return `border shorthand — a color (1px wide), a number (that many px), or a length (in --color-border); --border-width and --border-color win; ${utility.family} family.`;
  }
  if (utility.emit === "divide") {
    return `a border between direct children — a color (1px wide), a number (that many px), a length (in --color-border), or \`none\`; a child's own border wins; ${utility.family} family.`;
  }
  if (utility.name === "sr") {
    return "visually hidden, still in the accessibility tree — `only`, or `none` at a tier to hand the element back its own styles.";
  }
  const mode =
    utility.mode === "dual"
      ? "a scale number (× --spacing) or any length"
      : utility.mode === "integer"
        ? "an integer"
        : utility.mode === "keyword"
          ? "a keyword"
          : "any value";
  return `${utility.properties.join(", ")} — ${mode}; ${utility.family} family.`;
}

function tierDescription(tier: string): string {
  if (tier === "starting")
    return "in the element's starting style (@starting-style): the value a --transition animates from on first render or when leaving display: none";
  if (tier === "stuck")
    return `while the nearest sticky ancestor is stuck to its --${STUCK_STATE.modifier} side (default ${STUCK_STATE.fallback}); descendants only; experimental`;
  return (BREAKPOINTS as readonly string[]).includes(tier)
    ? `at the ${tier} breakpoint and up`
    : `in the ${tier} state`;
}

// --- Values (offered after the colon) ---

/** CSS keywords for keyword-mode utilities, by the CSS property they set. */
const KEYWORDS: Record<string, readonly string[]> = {
  isolation: ["auto", "isolate"],
  "mix-blend-mode": [
    "normal",
    "multiply",
    "screen",
    "overlay",
    "darken",
    "lighten",
    "color-dodge",
    "color-burn",
    "hard-light",
    "soft-light",
    "difference",
    "exclusion",
    "hue",
    "saturation",
    "color",
    "luminosity",
    "plus-lighter",
  ],
  display: [
    "block",
    "inline",
    "inline-block",
    "flex",
    "inline-flex",
    "grid",
    "inline-grid",
    "contents",
    "none",
  ],
  "flex-direction": ["row", "row-reverse", "column", "column-reverse"],
  "flex-wrap": ["wrap", "nowrap", "wrap-reverse"],
  "grid-auto-flow": ["row", "column", "dense", "row dense", "column dense"],
  "align-items": ["start", "center", "end", "stretch", "baseline", "normal"],
  "justify-content": [
    "start",
    "center",
    "end",
    "space-between",
    "space-around",
    "space-evenly",
    "stretch",
    "normal",
  ],
  "place-items": ["start", "center", "end", "stretch", "normal"],
  "align-self": ["auto", "start", "center", "end", "stretch", "baseline"],
  "font-style": ["normal", "italic", "oblique"],
  "text-align": ["start", "center", "end", "justify"],
  "text-transform": ["none", "uppercase", "lowercase", "capitalize"],
  "text-wrap": ["wrap", "nowrap", "auto", "balance", "pretty", "stable", "truncate", "none"],
  "white-space": ["normal", "nowrap", "pre", "pre-wrap", "pre-line", "break-spaces"],
  "text-decoration-line": ["none", "underline", "overline", "line-through"],
  "border-style": ["solid", "dashed", "dotted", "double", "none"],
  overflow: ["visible", "hidden", "clip", "scroll", "auto"],
  "overflow-x": ["visible", "hidden", "clip", "scroll", "auto"],
  "overflow-y": ["visible", "hidden", "clip", "scroll", "auto"],
  cursor: [
    "auto",
    "default",
    "pointer",
    "text",
    "move",
    "grab",
    "grabbing",
    "not-allowed",
    "wait",
    "help",
  ],
  "pointer-events": ["auto", "none"],
  visibility: ["visible", "hidden", "collapse"],
  position: ["static", "relative", "absolute", "fixed", "sticky"],
  "object-fit": ["fill", "contain", "cover", "none", "scale-down"],
};

/** Design-token families per utility: the `--<family>-*` names in the kit's stylesheets. */
function tokenFamilies(utility: Utility): string[] {
  if (utility.name === "radius" || utility.name.startsWith("radius-")) return ["radius"];
  if (utility.name === "leading" || utility.name === "tracking" || utility.name === "shadow")
    return [utility.name];
  if (["font-size", "font-weight", "font-family", "aspect"].includes(utility.name))
    return [utility.name];
  if (utility.name === "max-w" || utility.name === "w") return ["breakpoint", "article"];
  if (utility.emit === "border" || utility.emit === "divide") return ["color"];
  if (
    utility.family === "color" &&
    !["bg-alpha", "bg-linear", "bg-radial", "bg-conic"].includes(utility.name)
  )
    return ["color"];
  if (utility.name === "ring-color" || utility.name === "ring-offset-color") return ["color"];
  return [];
}

/** The `--space-*` scale as the numbers a utility takes (`--p: 4`); `--basis` is length-only. */
const SPACE_STEPS = ["1", "2", "4", "6", "11", "24", "40"];

function takesSpaceSteps(utility: Utility): boolean {
  return (
    ["spacing", "margin", "sizing"].includes(utility.family) ||
    utility.name === "w" ||
    utility.name === "max-w"
  );
}

/** Common preludes offered for the gradient type utilities. */
const GRADIENT_PRELUDES: Record<string, readonly string[]> = {
  "bg-linear": [
    "to top",
    "to right",
    "to bottom",
    "to left",
    "to bottom right",
    "in oklch",
    "to bottom in oklch",
    "to right in oklch longer hue",
  ],
  "bg-radial": ["circle", "ellipse", "circle at center", "closest-side", "in oklch"],
  "bg-conic": ["from 0deg", "from 0deg at center", "in oklch longer hue"],
};

function valuesFor(utility: Utility, tokens: Map<string, string[]>): HtmlValue[] | undefined {
  const names = new Set<string>(utility.keywords ?? []);
  // keyword shorthands first (--font-weight: strong, --radius: full), then the display ones
  for (const alias of Object.keys(utility.aliases ?? {})) names.add(alias);
  if (utility.name === "display") for (const word of DISPLAY_WORDS) names.add(word);
  if (utility.mode === "keyword")
    for (const property of utility.properties)
      for (const k of KEYWORDS[property] ?? []) names.add(k);
  if (utility.name === "band")
    for (const band of ["sm", "md", "lg", "xl", "2xl", "full", "bleed"])
      names.add(`layout-${band}`);
  if (utility.name === "bg") names.add("none");
  if (utility.name === "animation") {
    names.add("none");
    for (const token of ANIMATION_TOKENS) names.add(`var(--${token})`);
  }
  for (const prelude of GRADIENT_PRELUDES[utility.name] ?? []) names.add(prelude);
  if (takesSpaceSteps(utility)) for (const step of SPACE_STEPS) names.add(step);
  for (const family of tokenFamilies(utility))
    for (const token of tokens.get(family) ?? []) names.add(`var(${token})`);
  return names.size ? [...names].map((name) => ({ name })) : undefined;
}

/** `--space-md`, `--color-primary`, … grouped by family, from top-level token declarations. */
function designTokens(css: string[]): Map<string, string[]> {
  const families = [
    "space",
    "color",
    "radius",
    "font-size",
    "leading",
    "tracking",
    "font-weight",
    "font-family",
    "shadow",
    "aspect",
    "breakpoint",
    "article",
  ];
  const tokens = new Map<string, Set<string>>();
  for (const text of css) {
    for (const m of text.matchAll(
      /(?:^|[\s;{])(--([a-z]+(?:-[a-z]+)?)-[a-z0-9_]+(?:-[a-z0-9_]+)*)\s*:/g,
    )) {
      const name = m[1]!;
      const family = families
        .filter((f) => name.startsWith(`--${f}-`))
        .sort((a, b) => b.length - a.length)[0];
      if (!family || name.startsWith("--_")) continue;
      if (family === "color" && name.endsWith("-color")) continue;
      if (name.endsWith("-coefficient")) continue;
      (tokens.get(family) ?? tokens.set(family, new Set()).get(family)!).add(name);
    }
  }
  // t-shirt sizes in scale order, everything else alphabetical
  const SIZES = ["3xs", "2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "full"];
  const rank = (name: string) => {
    const index = SIZES.indexOf(name.slice(name.lastIndexOf("-") + 1));
    return index === -1 ? SIZES.length : index;
  };
  const order = (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b);
  return new Map([...tokens].map(([family, set]) => [family, [...set].sort(order)]));
}

function cssProperties(css: string[]): CssProperty[] {
  const properties: CssProperty[] = [];
  const tokens = designTokens(css);
  for (const utility of UTILITIES) {
    const values = valuesFor(utility, tokens);
    properties.push({
      name: `--${utility.name}`,
      description: describeUtility(utility),
      ...(values ? { values } : {}),
    });
    for (const tier of tiersOf(utility)) {
      properties.push({
        name: `--${utility.name}--${tier}`,
        description: `--${utility.name} ${tierDescription(tier)}.`,
        ...(values ? { values } : {}),
      });
    }
    for (const tier of tiersOf(utility)) {
      if (!isState(tier) || !hasGroup(tier)) continue;
      properties.push({
        name: `--group-${utility.name}--${tier}`,
        description: `--${utility.name} while an ancestor with data-ui="group" is ${tier === "focus-within" ? "focus-within" : tier}.`,
        ...(values ? { values } : {}),
      });
    }
    if (utility.pseudo) {
      for (const side of PSEUDO_SIDES) {
        properties.push({
          name: `--${side}-${utility.name}`,
          description: `--${utility.name} on the ::${side} pseudo-element.`,
        });
      }
    }
  }
  for (const utility of PSEUDO_ONLY) {
    for (const side of PSEUDO_SIDES) {
      properties.push({
        name: `--${side}-${utility.name}`,
        description: `${utility.properties.join(", ")} on the ::${side} pseudo-element — any value; ${utility.family} family.`,
      });
    }
  }
  properties.push({
    name: `--${STUCK_STATE.modifier}`,
    description: `On a sticky element: the side its descendants' --<utility>--stuck tiers track (default ${STUCK_STATE.fallback}). No tiers; switch --position to drop the state at a breakpoint. Experimental: container scroll-state queries, polyfilled where unsupported.`,
    values: STUCK_STATE.sides.map((name) => ({ name })),
  });
  const hooks = new Set<string>();
  for (const text of css) for (const m of text.matchAll(/(--ui-[a-z0-9-]+)\s*:/g)) hooks.add(m[1]!);
  for (const hook of [...hooks].sort()) {
    properties.push({
      name: hook,
      description: "Primitive hook: the public override surface.",
    });
  }
  return properties;
}

/** Where the kit reads each utility, and where it sets a tier-only one's property. */
function blocksAndReads(): Pick<LintData, "selectors" | "reads" | "blocks"> {
  return indexStyling(kitStyling());
}

/**
 * Identity tokens and state-bearing hooks from the stylesheets, with the
 * patterns `<ui-debug>`'s `fromStylesheets` applies to the live CSSOM.
 */
function lintData(css: string[]): LintData {
  const identities = new Set<string>();
  const roles = new Set<string>();
  const hooks = new Map<string, Set<string>>();
  const hookPattern =
    /--ui-([a-z]+(?:-[a-z]+)*?)-([a-z-]+?)--(hover|active|focus-visible|focus-within|checked|open|disabled)\b/g;
  for (const text of css) {
    for (const m of text.matchAll(/\[data-ui~="([^"]+)"\]/g)) identities.add(m[1]!);
    for (const m of text.matchAll(/\[data-font="([^"]+)"\]/g)) roles.add(m[1]!);
    for (const m of text.matchAll(hookPattern)) {
      const set = hooks.get(m[1]!) ?? new Set<string>();
      set.add(`${m[2]}--${m[3]}`);
      hooks.set(m[1]!, set);
    }
  }
  return {
    identities: [...identities].sort(),
    roles: [...roles].sort(),
    hooks: Object.fromEntries(
      [...hooks].sort(([a], [b]) => a.localeCompare(b)).map(([id, set]) => [id, [...set].sort()]),
    ),
    ...blocksAndReads(),
  };
}

// --- Generate ---

export function generateEditorData(): {
  html: HtmlData;
  css: CssData;
  lint: LintData;
  language: LanguageData;
} {
  const read = (paths: string[]) => paths.map((path) => readFileSync(path, "utf8"));
  const css = read(filesUnder(SRC, (path) => path.endsWith(".css")));
  const html = read(filesUnder(join(SRC, "primitives"), (path) => path.endsWith(".html")));
  const ts = read(
    filesUnder(
      SRC,
      (path) => path.endsWith(".ts") && !path.endsWith(".test.ts") && !path.endsWith(".d.ts"),
    ),
  );
  const tokens = uiTokens(css, html);
  return {
    html: {
      version: 1.1,
      tags: tags(ts),
      globalAttributes: [
        {
          name: "data-ui",
          description: "Identity tokens: the primitives an element is.",
          values: tokens.map((token) => ({ name: token })),
        },
        ...GLOBALS,
        ...dataAttributes(css, html, ts, [
          ...tokens,
          ...tags(ts).map((tag) => tag.name.replace(/^ui-/, "")),
          ...Object.keys(PRIMITIVES),
        ]),
      ],
    },
    css: { version: 1.1, properties: cssProperties(css) },
    lint: lintData(css),
    language: languageData(
      filesUnder(SRC, (path) => path.endsWith(".css")),
      SRC,
    ),
  };
}

/** The committed files, keyed by path relative to the package root. */
export function EDITOR_FILES(data: {
  html: HtmlData;
  css: CssData;
  lint: LintData;
  language: LanguageData;
}): Record<string, string> {
  return {
    "editor/zazz.html-data.json": `${JSON.stringify(data.html, null, 2)}\n`,
    "editor/zazz.css-data.json": `${JSON.stringify(data.css, null, 2)}\n`,
    "editor/zazz.lint-data.json": `${JSON.stringify(data.lint, null, 2)}\n`,
    "editor/zazz.language-data.json": `${JSON.stringify(data.language, null, 2)}\n`,
    ...PRIMITIVE_FILES(primitiveData(data.html, data.language)),
  };
}

function main(): void {
  mkdirSync(join(ROOT, "editor"), { recursive: true });
  for (const [path, text] of Object.entries(EDITOR_FILES(generateEditorData()))) {
    writeFileSync(join(ROOT, path), text);
    console.log(`wrote ${relative(ROOT, join(ROOT, path))}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
