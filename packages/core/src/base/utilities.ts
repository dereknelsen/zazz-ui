"use strict";

/**
 * @fileoverview The utility table: the single source the utilities generator,
 * the editor custom data, and `<ui-debug>` read. Data only — no imports, no
 * CSS text.
 */

/** Breakpoints, ascending: Tailwind's five names. */
export const BREAKPOINTS = ["sm", "md", "lg", "xl", "2xl"] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

/**
 * Breakpoint thresholds and layout widths, in rem: Tailwind's scale. A tier
 * applies when the nearest inline-size container is at least this wide, and
 * `--layout-<breakpoint>` is the same width, so `@md` means "an md band fits".
 * rem resolves against the root in every container, so siblings in different
 * fonts flip together; it still follows the reader's font size and zoom.
 * 640 / 768 / 1024 / 1280 / 1536px at 16px.
 */
export const BREAKPOINT_REM: Record<Breakpoint, number> = {
  sm: 40,
  md: 48,
  lg: 64,
  xl: 80,
  "2xl": 96,
};

/** Interaction states, highest precedence first. */
export const STATES = [
  "starting",
  "disabled",
  "checked-active",
  "active",
  "focus-visible",
  "focus-within",
  "checked-hover",
  "hover",
  "checked",
  "current",
  "open",
  "stuck",
] as const;
export type State = (typeof STATES)[number];

/**
 * How each state is selected: a pseudo-class (or `:is()` list) on the element,
 * with an optional media guard; for `stuck`, the nearest sticky scroll-state
 * container (see `STUCK_STATE`); for `starting`, the element's
 * `@starting-style` (the style it transitions from when it first renders or
 * leaves `display: none`). Pseudo states have a `--group-*` form; the stuck
 * and starting states do not (the trigger is the container, or the element's
 * own first style), nor do the `ownOnly` ones: `checked-hover` and
 * `checked-active` refine a control's own checked look, so only the
 * `COMPOUND_FAMILIES` take them and the layer pays four `[style*=]` substrings
 * for the pair.
 */
export const STATE_SELECTORS: Record<
  State,
  { pseudo: string; media?: string; stuck?: true; starting?: true; ownOnly?: true }
> = {
  starting: { pseudo: "", starting: true },
  disabled: { pseudo: ':is(:disabled, [aria-disabled="true"])' },
  "checked-active": { pseudo: ':is(:checked, [aria-checked="true"]):active', ownOnly: true },
  active: { pseudo: ":active" },
  "focus-visible": { pseudo: ":focus-visible" },
  "focus-within": { pseudo: ":focus-within" },
  "checked-hover": {
    pseudo: ':is(:checked, [aria-checked="true"]):hover',
    media: "(hover: hover)",
    ownOnly: true,
  },
  hover: { pseudo: ":hover", media: "(hover: hover)" },
  checked: { pseudo: ':is(:checked, [aria-checked="true"])' },
  current: { pseudo: ':is([aria-current]:not([aria-current="false"]))' },
  open: { pseudo: ':is([open], :popover-open, [aria-expanded="true"])' },
  stuck: { pseudo: "", stuck: true },
};

/**
 * The experimental `stuck` state: `scroll-state(stuck: <side>)` where container
 * scroll-state queries are supported, `base/scroll-state.ts` elsewhere. Any
 * sticky element (a `style` holding `: sticky`, so `--position: sticky`, its
 * tiers, or raw `position: sticky`) or one that sets `--stuck-state` becomes
 * the container; a container query never matches the container itself, so
 * `--<utility>--stuck` applies to its *descendants* while it is stuck to the
 * side its `--stuck-state` names (`fallback` when unset). `--stuck-state` has
 * no emission or tiers of its own: switch `--position` off at a breakpoint to
 * drop the state there.
 */
export const STUCK_STATE = {
  modifier: "stuck-state",
  supports: "(container-type: scroll-state)",
  /** Where unsupported, `base/scroll-state.ts` writes the stuck sides here, on the container. */
  polyfill: "data-ui-stuck",
  fallback: "top",
  /** Sticky elements: `--position: sticky`, its tiers, or raw `position: sticky`. */
  sticky: '[style*=": sticky"]',
  sides: [
    "top",
    "right",
    "bottom",
    "left",
    "block-start",
    "block-end",
    "inline-start",
    "inline-end",
  ],
} as const;

/** True when a pseudo-class on the element selects the state: not the stuck or starting ones. */
export function hasPseudo(state: State): boolean {
  return !STATE_SELECTORS[state].stuck && !STATE_SELECTORS[state].starting;
}

/** True when `--group-<utility>--<state>` exists for the state. */
export function hasGroup(state: State): boolean {
  return hasPseudo(state) && !STATE_SELECTORS[state].ownOnly;
}

export function isState(tier: string): tier is State {
  return (STATES as readonly string[]).includes(tier);
}

/** How a utility's value is read. */
export type Mode = "dual" | "raw" | "keyword" | "integer";

/** Utility families; each family has one tier kind. */
export type Family =
  | "flow"
  | "grid"
  | "spacing"
  | "margin"
  | "sizing"
  | "typography"
  | "color"
  | "effects"
  | "box"
  | "sr";

/** A family's tiers: breakpoints, states, both (paint that also changes per breakpoint), or none. */
export type Tiers = "breakpoints" | "states" | "both" | "none";

export const FAMILY_TIERS: Record<Family, Tiers> = {
  flow: "breakpoints",
  grid: "breakpoints",
  spacing: "breakpoints",
  margin: "breakpoints",
  sizing: "breakpoints",
  typography: "breakpoints",
  color: "both",
  effects: "states",
  box: "none",
  sr: "breakpoints",
};

/** The families that take the `ownOnly` states (`--bg--checked-hover`): paint, and the effects on it. */
const COMPOUND_FAMILIES: readonly Family[] = ["color", "effects"];

export interface Utility {
  /** The name after `--` (`w`, `grid-cols`). */
  name: string;
  /** CSS properties the utility emits (several for `--size`). */
  properties: readonly string[];
  mode: Mode;
  family: Family;
  /**
   * Special emission shapes: `repeat` wraps an integer in
   * `repeat(n, minmax(0, 1fr))`; `span` writes `span n / span n`; `grid-fit` packs auto-fit columns;
   * `line-clamp` adds the -webkit-box companions; `bg` is a relative oklch
   * with `--bg-alpha`; `none` feeds a composite (`box-shadow`) and emits nothing itself;
   * `border` is a border shorthand: it sorts a color, number, or length into
   * width and color channels, and the side rules emit them. `px` feeds a
   * composite too, as one signed length `--_<name>-w`: a number is that many
   * pixels, a length passes through, and the sign carries meaning (a negative
   * ring is inset). `space` is a dual value the container publishes for its
   * direct children, who take it as a margin (`SPACE_PROPERTIES`). `direct` skips
   * the resolver chain: exact rules per breakpoint, ascending, declare the
   * properties themselves, so a higher tier wins by source order and a tier below
   * the first one set declares nothing. `text-wrap` reads its value through typed
   * channels, which turn `truncate` and `none` into real `text-wrap` values.
   * `animation` yields to `--_motion-off`, so reduced motion stops any value.
   * `divide` is a border between the element's direct children (`divideRules`).
   * `corner-shape` reads its value with a `round` fallback: WebKit drops a registered
   * property substituted into `corner-shape` without one (Safari 27.2), and `round` is
   * the initial value an invalid one would give anyway.
   * `knob` writes an inherited theme variable straight from the utility: with no tiers
   * and no property of its own, it needs no resolver.
   */
  emit?:
    | "plain"
    | "repeat"
    | "span"
    | "grid-fit"
    | "line-clamp"
    | "bg"
    | "none"
    | "border"
    | "px"
    | "space"
    | "direct"
    | "text-wrap"
    | "animation"
    | "divide"
    | "corner-shape"
    | "knob";
  /**
   * What the precedence chain ends in when neither the base nor an active tier
   * sets the utility: a `px` utility that stands in for a token (`--focus-ring`
   * falls back to `--ring-width`, so `--focus-ring--md: -2` alone keeps the
   * default ring below md).
   */
  chainEnd?: string;
  /** Overrides the family's tier kind (`none` for a utility that is base-only). */
  tiers?: Tiers;
  /**
   * Single tiers the utility leaves out of its kind. `starting` is the usual
   * one: `@starting-style` is the style an element transitions from, so on a
   * property that cannot transition the tier would do nothing.
   */
  omitTiers?: readonly (Breakpoint | State)[];
  /**
   * What a dual utility's number multiplies (default `var(--spacing)`):
   * `--radius: 2` is two steps of `--spacing` times `--radius-coefficient`.
   */
  scale?: string;
  /**
   * No-base allowlist: the CSS initial value as a literal. A utility with
   * `noBase` applies a tier without a base value wherever no kit rule sets its
   * property (the tier-only rule is in `@layer defaults`, which they beat).
   */
  noBase?: string;
  /**
   * Keywords the typed emission (the dual pair, or an integer's `repeat()`)
   * cannot carry. A utility written with one of its keywords, at the base or
   * any tier, switches to its raw emission at every tier; its other values on
   * that element must then be valid as written (a length, not a scale number).
   * Other utilities on the element are unaffected.
   */
  keywords?: readonly string[];
  /**
   * The utility also exists as `--before-<name>` / `--after-<name>`,
   * read on the pseudo-element with an exact gate. Pseudo utilities are never
   * registered, because `::before` must inherit them from its host.
   */
  pseudo?: true;
  /**
   * Keyword shorthands: `--font-weight: strong` reads as `var(--font-weight-strong)`.
   * Each is an exact-value rule at the base and at every tier of the family, so
   * it works in `--font-weight--md: strong` too; any other value passes through as
   * usual. A keyword that is a prefix of another must come first.
   */
  aliases?: Readonly<Record<string, string>>;
}

/** The margin each `space` utility gives a container's children (all but the last). */
export const SPACE_PROPERTIES: Readonly<Record<string, string>> = {
  "space-x": "margin-inline-end",
  "space-y": "margin-block-end",
};

/**
 * The utilities that compose into one `box-shadow` (the rings, shadow, and
 * elevation): the composite's chains all end in a literal, so a tier alone
 * works on them, like a no-base utility.
 */
export const BOX_SHADOW_COMPOSITE = [
  "shadow",
  "ring",
  "ring-color",
  "ring-offset",
  "ring-offset-color",
  "elevation",
] as const;

/**
 * The shorthands whose base a longhand's tier overrides, nearest first: `--p: 4;
 * --px--md: 1` pads 4 below md and 1 inline from md. A shorthand's base is a
 * base for its longhands' tiers.
 */
export const SHORTHAND_OF: Readonly<Record<string, readonly string[]>> = {
  px: ["p"],
  py: ["p"],
  pt: ["py", "p"],
  pb: ["py", "p"],
  pl: ["px", "p"],
  pr: ["px", "p"],
  "gap-x": ["gap"],
  "gap-y": ["gap"],
  basis: ["flex"],
  shrink: ["flex"],
  "radius-t": ["radius"],
  "radius-b": ["radius"],
  "radius-l": ["radius"],
  "radius-r": ["radius"],
};

/** Gradient types: `--bg-<type>` emits `<type>-gradient(<prelude>, <--bg-stops>)`. */
export const GRADIENT_TYPES = ["linear", "radial", "conic"] as const;

/**
 * `--font-weight: strong` → `var(--font-weight-strong)`: the role weights, so a
 * theme's weights reach utilities. Standard names (`medium`) are not keywords:
 * write the number (`500`); `<ui-debug>` says so.
 */
const FONT_WEIGHTS = {
  heading: "var(--font-weight-heading)",
  body: "var(--font-weight-body)",
  strong: "var(--font-weight-strong)",
} as const;

/** Standard weight names and the number to write instead (`normal` and `bold` are CSS). */
export const FONT_WEIGHT_NAMES: Readonly<Record<string, number>> = {
  thin: 100,
  hairline: 100,
  extralight: 200,
  "extra-light": 200,
  ultralight: 200,
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  "semi-bold": 600,
  demibold: 600,
  extrabold: 800,
  "extra-bold": 800,
  ultrabold: 800,
  black: 900,
  heavy: 900,
};

/**
 * `data-ui` tokens that are gone, and what replaces each. `data-ui` holds
 * identities only; a leftover token matches nothing, so an element it hid or
 * clipped would change without a word. The audit reports them by this table.
 */
export const RETIRED_TOKENS: Readonly<Record<string, string>> = {
  "sr-only": "`--sr: only`",
  pile: "`--display: grid-pile`",
  isolate: "`--isolation: isolate`",
  "not-prose": '`data-prose-slot="end"`',
  truncate: "`--text-wrap: truncate`",
  spin: "`--animation: var(--spin)`",
  ping: "`--animation: var(--ping)`",
  pulse: "`--animation: var(--pulse)`",
  bounce: "`--animation: var(--bounce)`",
  "divide-x": "`--divide-x: 1`",
  "divide-y": "`--divide-y: 1`",
  container: "`--container-type: inline-size`",
  "theme-dark": '`data-theme="dark"`',
  "theme-light": '`data-theme="light"`',
  "text-display": '`data-font="display"`',
  "text-h1": '`data-font="h1"`',
  "text-h2": '`data-font="h2"`',
  "text-h3": '`data-font="h3"`',
  "text-h4": '`data-font="h4"`',
  "text-h5": '`data-font="h5"`',
  "text-h6": '`data-font="h6"`',
  "text-2xl": '`data-font="2xl"`',
  "text-xl": '`data-font="xl"`',
  "text-lg": '`data-font="lg"`',
  "text-md": '`data-font="md"`',
  "text-sm": '`data-font="sm"`',
  "text-xs": '`data-font="xs"`',
  "text-2xs": '`data-font="2xs"`',
  "text-eyebrow": '`data-font="eyebrow"`',
  "text-link": '`data-ui="link"`',
};

/** The kit's looping animations: each is a keyframe name and a token (`--spin`). */
export const ANIMATION_TOKENS = ["spin", "ping", "pulse", "bounce"] as const;

/**
 * The `--display` keyword for a pile: a grid whose direct children share one
 * cell, centered. Not a `DISPLAY_SHORTHANDS` entry, which pairs a display with
 * a flex direction.
 */
export const DISPLAY_PILE = "grid-pile";

/**
 * `--display` shorthands that set the flex direction with the display (there
 * is no `--flex-direction` utility): `[display, flex-direction]`. Plain `flex`
 * or `inline-flex` at a tier resets the direction to row. A keyword that is a
 * prefix of another comes first.
 */
export const DISPLAY_SHORTHANDS: Readonly<Record<string, readonly [string, string]>> = {
  "flex-row": ["flex", "row"],
  "flex-row-reverse": ["flex", "row-reverse"],
  "flex-col": ["flex", "column"],
  "flex-col-reverse": ["flex", "column-reverse"],
  "inline-flex-row": ["inline-flex", "row"],
  "inline-flex-row-reverse": ["inline-flex", "row-reverse"],
  "inline-flex-col": ["inline-flex", "column"],
  "inline-flex-col-reverse": ["inline-flex", "column-reverse"],
};

/**
 * `--display: grid-gallery`: a grid that picks its column count from its
 * child count, up to `GALLERY_MAX` in a row where they fit at the minimum
 * width (`--ui-gallery-min-w`, `GALLERY_MIN` by default).
 */
export const DISPLAY_GALLERY = "grid-gallery";
export const GALLERY_MAX = 6;
export const GALLERY_MIN = "20ch";

/**
 * `--display` keywords for a grid that takes its tracks from the parent grid:
 * `[columns, rows]`, true where the axis is `subgrid`. They follow `flex`,
 * `flex-col`, `flex-row`; the bare keyword, a prefix of the others, comes first.
 */
export const DISPLAY_SUBGRIDS: Readonly<Record<string, readonly [boolean, boolean]>> = {
  subgrid: [true, true],
  "subgrid-col": [true, false],
  "subgrid-row": [false, true],
};

/** Every `--display` value the kit matches as text, besides the CSS keywords. */
export const DISPLAY_WORDS: readonly string[] = [
  ...Object.keys(DISPLAY_SHORTHANDS),
  DISPLAY_PILE,
  DISPLAY_GALLERY,
  ...Object.keys(DISPLAY_SUBGRIDS),
];

/** The border shorthands, all sides first. */
export const BORDER_SHORTHANDS = [
  "border",
  "border-x",
  "border-y",
  "border-l",
  "border-t",
  "border-r",
  "border-b",
] as const;

/**
 * Each physical side of the border shorthand, the logical property prefix it
 * sets, and the shorthands that cover it, most specific first.
 */
export const BORDER_SIDES = [
  { side: "l", property: "border-inline-start", shorthands: ["border-l", "border-x", "border"] },
  { side: "t", property: "border-block-start", shorthands: ["border-t", "border-y", "border"] },
  { side: "r", property: "border-inline-end", shorthands: ["border-r", "border-x", "border"] },
  { side: "b", property: "border-block-end", shorthands: ["border-b", "border-y", "border"] },
] as const;

/** The four sizing keywords. Margin takes only `auto`. */
export const SIZING_KEYWORDS = ["auto", "fit-content", "min-content", "max-content"] as const;
export const MARGIN_KEYWORDS = ["auto"] as const;

/**
 * Keywords the side insets (`--top --right --bottom --left`) take besides a
 * length: `auto` releases a side at a breakpoint (`--bottom: 0; --bottom--lg:
 * auto` sticks to the bottom below lg only). Each keyword costs ~16 [style*=]
 * substrings (SPEC claim 16), so the axis and `--inset` shorthands go without.
 */
export const INSET_KEYWORDS = ["auto"] as const;

/** The utility table. Order within a family is emission order (shorthands first). */
export const UTILITIES: readonly Utility[] = [
  // flow: keywords and raw values; most are on the no-base allowlist
  { name: "display", pseudo: true, properties: ["display"], mode: "keyword", family: "flow" },
  // breakpoint tiers so sticky (and the stuck state) can switch off per breakpoint
  {
    name: "position",
    pseudo: true,
    properties: ["position"],
    mode: "keyword",
    family: "flow",
    noBase: "static",
  },
  // anchor positioning: states and breakpoints, so the hovered (or open, or
  // current) element can claim the anchor a toolbar or popover is tethered to.
  // `normal` is position-anchor's initial value. Engines on the older draft
  // don't know it, so the declaration is invalid at computed-value time and
  // falls back to their initial value, `auto`. No starting tier on the three:
  // they are discrete, so there is nothing to transition from.
  {
    name: "anchor-name",
    properties: ["anchor-name"],
    mode: "raw",
    family: "flow",
    tiers: "both",
    omitTiers: ["starting"],
    noBase: "none",
  },
  {
    name: "position-anchor",
    properties: ["position-anchor"],
    mode: "raw",
    family: "flow",
    tiers: "both",
    omitTiers: ["starting"],
    noBase: "normal",
  },
  // where the tethered element sits on its anchor's 3×3 grid (`block-start
  // span-inline-end`); a popover keeps its own area under a tier alone
  {
    name: "position-area",
    properties: ["position-area"],
    mode: "raw",
    family: "flow",
    tiers: "both",
    omitTiers: ["starting"],
    noBase: "none",
  },
  {
    name: "flex-wrap",
    properties: ["flex-wrap"],
    mode: "keyword",
    family: "flow",
    noBase: "nowrap",
  },
  {
    name: "grid-flow",
    properties: ["grid-auto-flow"],
    mode: "keyword",
    family: "flow",
    noBase: "row",
  },
  {
    name: "auto-cols",
    properties: ["grid-auto-columns"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  {
    name: "auto-rows",
    properties: ["grid-auto-rows"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  { name: "items", properties: ["align-items"], mode: "keyword", family: "flow", noBase: "normal" },
  {
    name: "justify",
    properties: ["justify-content"],
    mode: "keyword",
    family: "flow",
    noBase: "normal",
  },
  // Grid alignment shorthands: the CSS alignment keywords only (`center`, `safe end`, `space-between`).
  {
    name: "place-items",
    properties: ["place-items"],
    mode: "keyword",
    family: "flow",
    noBase: "normal",
  },
  {
    name: "place-content",
    properties: ["place-content"],
    mode: "keyword",
    family: "flow",
    noBase: "normal",
  },
  { name: "self", properties: ["align-self"], mode: "keyword", family: "flow", noBase: "auto" },
  { name: "flex", properties: ["flex"], mode: "raw", family: "flow", noBase: "0 1 auto" },
  // after --flex, so its base beats the shorthand's
  { name: "shrink", properties: ["flex-shrink"], mode: "raw", family: "flow", noBase: "1" },
  { name: "basis", properties: ["flex-basis"], mode: "raw", family: "flow", noBase: "auto" },
  { name: "order", properties: ["order"], mode: "raw", family: "flow", noBase: "0" },
  // a layout child's band (`layout-md`); any grid-column value works
  {
    name: "band",
    properties: ["grid-column"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  // Tailwind's col-span / col-start / col-end (and row-*): span is a count,
  // start and end are line numbers; start and end follow span so they combine
  {
    name: "col-span",
    properties: ["grid-column"],
    mode: "integer",
    family: "flow",
    emit: "span",
    noBase: "1",
  },
  {
    name: "col-start",
    properties: ["grid-column-start"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  {
    name: "col-end",
    properties: ["grid-column-end"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  {
    name: "row-span",
    properties: ["grid-row"],
    mode: "integer",
    family: "flow",
    emit: "span",
    noBase: "1",
  },
  {
    name: "row-start",
    properties: ["grid-row-start"],
    mode: "raw",
    family: "flow",
    noBase: "auto",
  },
  { name: "row-end", properties: ["grid-row-end"], mode: "raw", family: "flow", noBase: "auto" },
  // grid: integers become repeat() (subgrid is a --display keyword); templates are raw;
  // grid-fit packs auto-fit columns
  {
    name: "grid-cols",
    properties: ["grid-template-columns"],
    mode: "integer",
    family: "grid",
    emit: "repeat",
    noBase: "1",
  },
  {
    name: "grid-rows",
    properties: ["grid-template-rows"],
    mode: "integer",
    family: "grid",
    emit: "repeat",
    noBase: "1",
  },
  // raw track lists take states too, for the 0fr → 1fr expand (`--template-rows--open: 1fr`)
  {
    name: "template-cols",
    properties: ["grid-template-columns"],
    mode: "raw",
    family: "grid",
    tiers: "both",
    noBase: "none",
  },
  {
    name: "template-rows",
    properties: ["grid-template-rows"],
    mode: "raw",
    family: "grid",
    tiers: "both",
    noBase: "none",
  },
  {
    name: "grid-fit",
    properties: ["grid-template-columns"],
    mode: "raw",
    family: "grid",
    emit: "grid-fit",
  },
  // spacing: dual mode; padding and gap are on the no-base allowlist (the reset
  // zeroes padding, so `--px--md: 8` alone pads from md)
  ...(
    [
      ["p", "padding"],
      ["px", "padding-inline"],
      ["py", "padding-block"],
      ["pt", "padding-block-start"],
      ["pb", "padding-block-end"],
      ["pl", "padding-inline-start"],
      ["pr", "padding-inline-end"],
    ] as const
  ).map(([name, property]): Utility => ({
    name,
    pseudo: true,
    properties: [property],
    mode: "dual",
    family: "spacing",
    noBase: "0",
  })),
  { name: "gap", properties: ["gap"], mode: "dual", family: "spacing", noBase: "0" },
  { name: "gap-x", properties: ["column-gap"], mode: "dual", family: "spacing", noBase: "0" },
  { name: "gap-y", properties: ["row-gap"], mode: "dual", family: "spacing", noBase: "0" },
  // the margin between a container's direct children, Tailwind's space-x / space-y;
  // states and breakpoints on the container. Before the margin family, so a
  // child's own --mr / --mb wins.
  {
    name: "space-x",
    properties: [],
    mode: "dual",
    family: "spacing",
    emit: "space",
    tiers: "both",
  },
  {
    name: "space-y",
    properties: [],
    mode: "dual",
    family: "spacing",
    emit: "space",
    tiers: "both",
  },
  // snap and anchor offsets: scroll-padding on the scroller, scroll-margin on the
  // target. Shorthands only; no `auto` (the initial value) and no pseudo.
  { name: "scroll-m", properties: ["scroll-margin"], mode: "dual", family: "spacing" },
  { name: "scroll-p", properties: ["scroll-padding"], mode: "dual", family: "spacing" },
  {
    name: "inset",
    pseudo: true,
    properties: ["inset"],
    mode: "dual",
    family: "spacing",
  },
  // axis insets: left + right and top + bottom (logical, like the sides)
  {
    name: "inset-x",
    pseudo: true,
    properties: ["inset-inline"],
    mode: "dual",
    family: "spacing",
  },
  {
    name: "inset-y",
    pseudo: true,
    properties: ["inset-block"],
    mode: "dual",
    family: "spacing",
  },
  {
    name: "top",
    pseudo: true,
    properties: ["inset-block-start"],
    mode: "dual",
    family: "spacing",
    keywords: INSET_KEYWORDS,
  },
  {
    name: "bottom",
    pseudo: true,
    properties: ["inset-block-end"],
    mode: "dual",
    family: "spacing",
    keywords: INSET_KEYWORDS,
  },
  {
    name: "left",
    pseudo: true,
    properties: ["inset-inline-start"],
    mode: "dual",
    family: "spacing",
    keywords: INSET_KEYWORDS,
  },
  {
    name: "right",
    pseudo: true,
    properties: ["inset-inline-end"],
    mode: "dual",
    family: "spacing",
    keywords: INSET_KEYWORDS,
  },
  // margin: dual mode plus `auto`
  { name: "m", properties: ["margin"], mode: "dual", family: "margin", keywords: MARGIN_KEYWORDS },
  {
    name: "mx",
    properties: ["margin-inline"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  {
    name: "my",
    properties: ["margin-block"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  {
    name: "mt",
    properties: ["margin-block-start"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  {
    name: "mb",
    properties: ["margin-block-end"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  {
    name: "ml",
    properties: ["margin-inline-start"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  {
    name: "mr",
    properties: ["margin-inline-end"],
    mode: "dual",
    family: "margin",
    keywords: MARGIN_KEYWORDS,
  },
  // sizing: dual mode; the four keywords only where they are used (`--w`, `--h`,
  // `--min-w`, `--max-w`): each keyword-bearing utility costs a base rule and two
  // rules per breakpoint (SPEC claim 16). `--size: fit-content` is `--w` + `--h`;
  // a hero that must not squish is `--min-h: 100svh`, not `--h: 100svh; --min-h: fit-content`
  {
    name: "w",
    properties: ["inline-size"],
    mode: "dual",
    family: "sizing",
    keywords: SIZING_KEYWORDS,
    pseudo: true,
  },
  {
    name: "h",
    properties: ["block-size"],
    mode: "dual",
    family: "sizing",
    keywords: SIZING_KEYWORDS,
    pseudo: true,
  },
  {
    name: "size",
    properties: ["inline-size", "block-size"],
    mode: "dual",
    family: "sizing",
    pseudo: true,
  },
  {
    name: "min-w",
    properties: ["min-inline-size"],
    mode: "dual",
    family: "sizing",
    keywords: SIZING_KEYWORDS,
    pseudo: true,
  },
  {
    name: "max-w",
    properties: ["max-inline-size"],
    mode: "dual",
    family: "sizing",
    keywords: SIZING_KEYWORDS,
    pseudo: true,
  },
  {
    name: "min-h",
    properties: ["min-block-size"],
    mode: "dual",
    family: "sizing",
    pseudo: true,
  },
  {
    name: "max-h",
    properties: ["max-block-size"],
    mode: "dual",
    family: "sizing",
    pseudo: true,
  },
  {
    name: "aspect",
    pseudo: true,
    properties: ["aspect-ratio"],
    mode: "raw",
    family: "sizing",
    noBase: "auto",
  },
  // typography: one utility per property; roles live in primitives/font/font.css
  { name: "font-size", pseudo: true, properties: ["font-size"], mode: "raw", family: "typography" },
  {
    name: "font-weight",
    pseudo: true,
    properties: ["font-weight"],
    mode: "raw",
    family: "typography",
    aliases: FONT_WEIGHTS,
  },
  // base only: a typeface and its slant do not change with the container's width
  {
    name: "font-family",
    properties: ["font-family"],
    mode: "raw",
    family: "typography",
    tiers: "none",
  },
  {
    name: "font-style",
    properties: ["font-style"],
    mode: "keyword",
    family: "typography",
    tiers: "none",
  },
  { name: "leading", properties: ["line-height"], mode: "raw", family: "typography" },
  { name: "tracking", properties: ["letter-spacing"], mode: "raw", family: "typography" },
  {
    name: "text-align",
    properties: ["text-align"],
    mode: "keyword",
    family: "typography",
    noBase: "start",
  },
  { name: "text-transform", properties: ["text-transform"], mode: "keyword", family: "typography" },
  {
    name: "text-wrap",
    properties: ["text-wrap"],
    mode: "keyword",
    family: "typography",
    emit: "text-wrap",
    tiers: "both",
    omitTiers: ["starting"],
    noBase: "wrap",
  },
  {
    name: "line-clamp",
    properties: ["-webkit-line-clamp"],
    mode: "integer",
    family: "typography",
    emit: "line-clamp",
  },
  // states too, for the link pattern `--text-decoration--hover: underline`
  // (not starting: a decoration line is discrete)
  {
    name: "text-decoration",
    properties: ["text-decoration-line"],
    mode: "raw",
    family: "typography",
    tiers: "both",
    omitTiers: ["starting"],
    noBase: "none",
  },
  { name: "whitespace", properties: ["white-space"], mode: "keyword", family: "typography" },
  // color: states; bg-alpha feeds the bg emission
  { name: "text", properties: ["color"], mode: "raw", family: "color", pseudo: true },
  // on the no-base allowlist: a plain element is transparent, so `--bg--hover` alone paints on hover
  {
    name: "bg",
    properties: ["background-color"],
    mode: "raw",
    family: "color",
    emit: "bg",
    pseudo: true,
    noBase: "transparent",
  },
  { name: "bg-alpha", properties: [], mode: "raw", family: "color", emit: "none" },
  // gradients: the type utility carries the prelude (direction, shape, position,
  // `in <color-space> [<hue> hue]`), --bg-stops the color stops; they compose
  // into background-image. `--bg: none` also clears background-image.
  // No tiers: a gradient rarely changes per state or breakpoint, and every tier
  // of four utilities cost 1 KB; `--bg--<tier>: none` still clears one.
  ...GRADIENT_TYPES.map((type): Utility => ({
    name: `bg-${type}`,
    properties: [],
    mode: "raw",
    family: "color",
    emit: "none",
    tiers: "none",
  })),
  { name: "bg-stops", properties: [], mode: "raw", family: "color", emit: "none", tiers: "none" },
  // background-clip, base only: `text` paints the background (a gradient) through the
  // glyphs, with `--text: transparent`; border-box / padding-box / content-box too.
  {
    name: "bg-clip",
    properties: ["background-clip"],
    mode: "keyword",
    family: "color",
    tiers: "none",
  },
  // the mask twin of the bg gradients: --mask-linear carries the prelude, --mask-stops
  // the stops (opaque shows, transparent hides); they compose into mask-image. No
  // tiers, like the bg gradients.
  {
    name: "mask-linear",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
    tiers: "none",
  },
  {
    name: "mask-stops",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
    tiers: "none",
  },
  // before the border utilities: a child's own border loads later and wins
  ...["divide", "divide-x", "divide-y"].map((name) => ({
    name,
    properties: [],
    mode: "raw" as const,
    family: "color" as const,
    emit: "divide" as const,
    tiers: "breakpoints" as const,
  })),
  {
    name: "border-color",
    properties: ["border-color"],
    mode: "raw",
    family: "color",
    pseudo: true,
  },
  {
    name: "border-width",
    properties: ["border-width"],
    mode: "raw",
    family: "color",
    pseudo: true,
  },
  // states only, and not starting: a style is discrete, and a border that comes
  // and goes by width changes its width (`--border--md: 0`)
  {
    name: "border-style",
    properties: ["border-style"],
    mode: "raw",
    family: "color",
    tiers: "states",
    omitTiers: ["starting"],
    pseudo: true,
  },
  // border shorthands: a color, a number (px), or a length; the side rules
  // read them after the all-sides longhands, so --border-color beats --border.
  // A side takes only the shorthand (`--border-b: 1`, `--border-t: red`):
  // per-side width and color longhands were dropped as too rare for their cost
  ...BORDER_SHORTHANDS.map((name): Utility => ({
    name,
    properties: [],
    mode: "raw",
    family: "color",
    emit: "border",
  })),
  // effects: states; ring* and shadow compose into one box-shadow
  {
    name: "opacity",
    pseudo: true,
    properties: ["opacity"],
    mode: "raw",
    family: "effects",
    noBase: "1",
  },
  {
    name: "filter",
    pseudo: true,
    properties: ["filter"],
    mode: "raw",
    family: "effects",
    noBase: "none",
  },
  // a height: a four-layer box-shadow with a negative spread, drawn with the elevation
  // formula (generate-utilities.ts) in --shadow-angle's light and --shadow-tint; shares
  // one box-shadow with --ring* and --shadow (an explicit --shadow wins)
  {
    name: "elevation",
    properties: [],
    mode: "raw",
    family: "effects",
    tiers: "both",
    noBase: "0",
    emit: "none",
  },
  {
    name: "backdrop-filter",
    pseudo: true,
    properties: ["backdrop-filter"],
    mode: "raw",
    family: "effects",
    noBase: "none",
  },
  {
    name: "mix-blend",
    pseudo: true,
    properties: ["mix-blend-mode"],
    mode: "keyword",
    family: "effects",
    // a blend mode is discrete
    omitTiers: ["starting"],
    noBase: "normal",
  },
  {
    name: "shadow",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
  },
  // the shadow color for an element and its subtree: _shadows.css re-declares the
  // --shadow-* tokens wherever this is set, so var() and primitive shadows follow
  { name: "shadow-tint", properties: [], mode: "raw", family: "box", emit: "none" },
  // the shadow's cast direction: the --shadow-* tokens rotate their offsets by it
  // (0deg casts down, clockwise), re-declared where it is set (_shadows.css).
  // Breakpoints only: the light is the scene's, and `--shadow--hover` or
  // `--elevation--hover` moves one element's shadow per state
  {
    name: "shadow-angle",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
    tiers: "breakpoints",
  },
  // multipliers on the shadow's alpha, blur, and offset (1 = unchanged) for an element
  // and its subtree. Each writes the inherited theme knob, so --elevation follows, and
  // _shadows.css re-declares the --shadow-* tokens where one is set. Base only:
  // `--shadow--hover` or `--elevation--hover` moves one element's shadow per state
  ...["intensity", "blur", "distance"].map((knob): Utility => ({
    name: `shadow-${knob}`,
    properties: [`--default-shadow-${knob}`],
    mode: "raw",
    family: "effects",
    emit: "knob",
    tiers: "none",
  })),
  // ring widths are signed: a number is pixels, and a negative ring is inset
  { name: "ring", properties: [], mode: "raw", family: "effects", emit: "px", tiers: "both" },
  {
    name: "ring-color",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
    tiers: "both",
  },
  {
    name: "ring-offset",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "px",
    tiers: "both",
  },
  {
    name: "ring-offset-color",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "none",
    tiers: "both",
  },
  // a primitive's focus ring (and the reset's focus outline): signed like --ring,
  // the --ring-width token when unset
  {
    name: "focus-ring",
    properties: [],
    mode: "raw",
    family: "effects",
    emit: "px",
    tiers: "breakpoints",
    chainEnd: "var(--ring-width)",
  },
  {
    name: "scale",
    pseudo: true,
    properties: ["scale"],
    mode: "raw",
    family: "effects",
    noBase: "none",
  },
  {
    name: "translate",
    pseudo: true,
    properties: ["translate"],
    mode: "raw",
    family: "effects",
    noBase: "none",
  },
  {
    name: "rotate",
    pseudo: true,
    properties: ["rotate"],
    mode: "raw",
    family: "effects",
    noBase: "none",
  },
  {
    name: "animation",
    properties: ["animation"],
    mode: "raw",
    family: "effects",
    emit: "animation",
    tiers: "both",
    // an animation cannot transition; one that runs on entry is the base value
    omitTiers: ["starting"],
    noBase: "none",
  },
  // no starting tier on the three: a transition's timing is read from the style
  // the element lands in, never from its starting style
  {
    name: "transition",
    pseudo: true,
    properties: ["transition"],
    mode: "raw",
    family: "effects",
    omitTiers: ["starting"],
  },
  // longhands after the shorthand, so they win over --transition and over a
  // primitive's transition: retime one element without restating its property list
  {
    name: "transition-duration",
    pseudo: true,
    properties: ["transition-duration"],
    mode: "raw",
    family: "effects",
    tiers: "both",
    omitTiers: ["starting"],
  },
  {
    name: "transition-delay",
    pseudo: true,
    properties: ["transition-delay"],
    mode: "raw",
    family: "effects",
    tiers: "both",
    omitTiers: ["starting"],
  },
  // box: no tiers, except radius (both), its corners, pointer-events, --container
  // and --container-type (breakpoints), and z (states)
  // a number is that many --spacing steps times --radius-coefficient, like the
  // --radius-* tokens (`--radius: 2.5` is --radius-md); `full` is the pill token
  {
    name: "radius",
    properties: ["border-radius"],
    mode: "dual",
    family: "box",
    tiers: "both",
    noBase: "0",
    pseudo: true,
    scale: "var(--spacing) * var(--radius-coefficient)",
    aliases: { full: "var(--radius-full)" },
  },
  // two logical corners each (Tailwind's rounded-t/-b/-l/-r), after --radius so they
  // win over it; l and r follow the writing direction
  ...(
    [
      ["radius-t", ["border-start-start-radius", "border-start-end-radius"]],
      ["radius-b", ["border-end-start-radius", "border-end-end-radius"]],
      ["radius-l", ["border-start-start-radius", "border-end-start-radius"]],
      ["radius-r", ["border-start-end-radius", "border-end-end-radius"]],
    ] as const
  ).map(([name, properties]): Utility => ({
    name,
    properties,
    mode: "dual",
    family: "box",
    tiers: "breakpoints",
    noBase: "0",
    scale: "var(--spacing) * var(--radius-coefficient)",
    aliases: { full: "var(--radius-full)" },
  })),
  // the radius rules leave corner-shape to the defaults layer (see generate-utilities.ts);
  // this is the per-element override
  {
    name: "corner-shape",
    properties: ["corner-shape"],
    mode: "raw",
    family: "box",
    emit: "corner-shape",
  },
  // visually hidden, in its own layer above every other utility (`srRules`)
  {
    name: "sr",
    properties: [],
    mode: "keyword",
    family: "sr",
    emit: "direct",
    keywords: ["only", "none"],
  },
  // base only: a stacking context paints nothing, so no width needs it switched
  {
    name: "isolation",
    properties: ["isolation"],
    mode: "keyword",
    family: "flow",
    tiers: "none",
  },
  { name: "overflow", properties: ["overflow"], mode: "keyword", family: "box" },
  {
    name: "overflow-x",
    properties: ["overflow-x"],
    mode: "keyword",
    family: "box",
  },
  {
    name: "overflow-y",
    properties: ["overflow-y"],
    mode: "keyword",
    family: "box",
  },
  { name: "outline", pseudo: true, properties: ["outline"], mode: "raw", family: "box" },
  { name: "cursor", properties: ["cursor"], mode: "keyword", family: "box" },
  // breakpoints: a layer that blocks taps on a phone often passes them through on desktop
  {
    name: "pointer-events",
    pseudo: true,
    properties: ["pointer-events"],
    mode: "keyword",
    family: "box",
    tiers: "breakpoints",
  },
  { name: "visibility", pseudo: true, properties: ["visibility"], mode: "keyword", family: "box" },
  // states, so a hovered, open, or focused item can sit above its neighbors
  // (not starting: the order an element enters in is the order it rests in)
  {
    name: "z",
    pseudo: true,
    properties: ["z-index"],
    mode: "raw",
    family: "box",
    tiers: "states",
    omitTiers: ["starting"],
    noBase: "auto",
  },
  { name: "object-fit", properties: ["object-fit"], mode: "keyword", family: "box" },
  { name: "object-position", properties: ["object-position"], mode: "raw", family: "box" },
  // the shorthand first: each tier's longhands load after it (`containerRules`).
  // The name is base only: what changes with width is whether the element is a
  // container, which the type (or the shorthand) says
  ...["container", "container-name", "container-type"].map((name) => ({
    name,
    properties: [name],
    mode: "raw" as const,
    family: "box" as const,
    emit: "direct" as const,
    tiers: name === "container-name" ? ("none" as const) : ("breakpoints" as const),
  })),
];

/** Utilities that exist only on pseudo-elements. */
export const PSEUDO_ONLY: readonly Utility[] = [
  { name: "content", properties: ["content"], mode: "raw", family: "box", pseudo: true },
];

export const PSEUDO_SIDES = ["before", "after"] as const;
export type PseudoSide = (typeof PSEUDO_SIDES)[number];

/** Tier names of a kind, in setter order. */
function tiersOfKind(kind: Tiers): readonly string[] {
  if (kind === "breakpoints") return BREAKPOINTS;
  if (kind === "states") return STATES;
  if (kind === "both") return [...STATES, ...BREAKPOINTS];
  return [];
}

/**
 * Tier names a utility takes, in setter order: its kind (its own, else its family's) less
 * `omitTiers`, and less the `ownOnly` states outside `COMPOUND_FAMILIES`.
 */
export function tiersOf(utility: Utility): readonly string[] {
  const kind = tiersOfKind(utility.tiers ?? FAMILY_TIERS[utility.family]);
  const tiers = COMPOUND_FAMILIES.includes(utility.family)
    ? kind
    : kind.filter((tier) => !isState(tier) || !STATE_SELECTORS[tier].ownOnly);
  const omit: readonly string[] | undefined = utility.omitTiers;
  return omit ? tiers.filter((tier) => !omit.includes(tier)) : tiers;
}

/** A utility property name, split into its parts. */
export interface UtilityName {
  name: string;
  tier?: string;
  side?: string;
  group?: true;
}

const TIER_NAMES = new Set<string>([...BREAKPOINTS, ...STATES]);

/** `--before-w--md` → { side: "before", name: "w", tier: "md" }; `--group-bg--hover` sets `group`. */
export function parseUtilityName(raw: string): UtilityName {
  let body = raw.slice(2);
  let group: true | undefined;
  if (body.startsWith("group-")) {
    group = true;
    body = body.slice("group-".length);
  }
  let side: string | undefined;
  for (const candidate of PSEUDO_SIDES) {
    if (body.startsWith(`${candidate}-`)) {
      side = candidate;
      body = body.slice(candidate.length + 1);
      break;
    }
  }
  const split = body.lastIndexOf("--");
  if (split > 0 && TIER_NAMES.has(body.slice(split + 2))) {
    return {
      name: body.slice(0, split),
      tier: body.slice(split + 2),
      side,
      ...(group ? { group } : {}),
    };
  }
  return { name: body, side, ...(group ? { group } : {}) };
}
