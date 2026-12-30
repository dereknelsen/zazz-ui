/**
 * Rows for the utility reference tables, read from the kit's utility table
 * (`base/utilities.ts`): the CSS it writes, what values it takes, and which
 * tiers it accepts.
 */
import {
  BREAKPOINTS,
  DISPLAY_GALLERY,
  DISPLAY_PILE,
  DISPLAY_SHORTHANDS,
  DISPLAY_SUBGRIDS,
  PSEUDO_ONLY,
  STATES,
  UTILITIES,
  tiersOf,
  type Utility,
} from "@zazz-ui/core/base/utilities.ts";

export interface UtilityRow {
  name: string;
  /** The CSS the utility writes, or what it feeds when it emits nothing itself. */
  properties: string;
  /** What the value may be. */
  value: string;
  /** Tier groups the utility accepts. */
  tiers: ("breakpoints" | "states")[];
  /** Keyword values and token shorthands, if any. */
  keywords: string[];
  /** Works at a tier without a base value (only meaningful when the utility takes tiers). */
  tierOnly: boolean;
  /** Also exists as `--before-<name>` / `--after-<name>`. */
  pseudo: boolean;
}

const VALUE_BY_MODE: Record<Utility["mode"], string> = {
  dual: "scale number or length",
  raw: "any CSS value",
  keyword: "keyword",
  integer: "integer",
};

/** Emission targets for utilities that write no CSS property of their own. */
const FEEDS: Record<string, string> = {
  "bg-alpha": "alpha of --bg",
  "bg-linear": "background-image (linear-gradient)",
  "bg-radial": "background-image (radial-gradient)",
  "bg-conic": "background-image (conic-gradient)",
  "bg-stops": "the gradient's color stops",
  "mask-linear": "mask-image (linear-gradient)",
  "mask-stops": "the mask's stops",
  shadow: "box-shadow",
  ring: "box-shadow (ring width)",
  "ring-color": "box-shadow (ring color)",
  "ring-offset": "box-shadow (ring offset width)",
  "ring-offset-color": "box-shadow (ring offset color)",
  elevation: "box-shadow (four layers, after the rings; an explicit --shadow wins)",
  "shadow-tint": "the color of the --shadow-* tokens and --elevation on this subtree",
  "shadow-angle": "the light direction of the --shadow-* tokens and --elevation on this subtree",
  "shadow-intensity": "the alpha of the --shadow-* tokens and --elevation on this subtree",
  "shadow-blur": "the blur of the --shadow-* tokens and --elevation on this subtree",
  "shadow-distance": "the offset of the --shadow-* tokens and --elevation on this subtree",
  "focus-ring": "a primitive's focus ring and the focus outline (width, inside or out)",
  divide: "a border between direct children, on both axes",
  "divide-x": "a border between direct children, on the inline axis",
  "divide-y": "a border between direct children, on the block axis",
  sr: "visually hidden, still in the accessibility tree",
  "space-x": "margin-inline-end on each direct child but the last",
  "space-y": "margin-block-end on each direct child but the last",
  border: "border-width + border-color",
  "border-x": "border-inline width + color",
  "border-y": "border-block width + color",
  "border-l": "border-inline-start width + color",
  "border-r": "border-inline-end width + color",
  "border-t": "border-block-start width + color",
  "border-b": "border-block-end width + color",
};

/** Value notes for utilities whose accepted values go beyond their mode. */
const VALUE_NOTES: Record<string, string> = {
  display: `keyword, plus flex shorthands that set the direction (${Object.keys(DISPLAY_SHORTHANDS).join(", ")}), ${DISPLAY_PILE}, which stacks the children in one cell, ${DISPLAY_GALLERY}, which picks its column count from its child count, and ${Object.keys(DISPLAY_SUBGRIDS).join(", ")}, which take the parent grid's tracks`,
  "grid-cols": "track count (equal tracks)",
  "grid-rows": "track count (equal tracks)",
  "col-span": "span count",
  "row-span": "span count",
  "grid-fit": "minimum track length (auto-fit columns)",
  "line-clamp": "line count (1 truncates)",
  "font-weight": "number, or strong / heading / body (the role weight tokens)",
  shadow: "a token (var(--shadow-md)) or any box-shadow",
  elevation: "a height: a number (0 is flat; 4 uses the layers of --shadow-md)",
  radius: "number (× --spacing × --radius-coefficient), length, or full",
  "radius-t": "number, length, or full: the two block-start corners",
  "radius-b": "number, length, or full: the two block-end corners",
  "radius-l": "number, length, or full: the two inline-start corners",
  "radius-r": "number, length, or full: the two inline-end corners",
  "corner-shape": "round, squircle, bevel, or any corner-shape value",
  border: "color (1px solid), number (px wide, --color-border), or length",
  "border-x": "color, number (px), or length",
  "border-y": "color, number (px), or length",
  "border-l": "color, number (px), or length",
  "border-r": "color, number (px), or length",
  "border-t": "color, number (px), or length",
  "border-b": "color, number (px), or length",
  divide: "color, number (px), length, or none; set on the container",
  "divide-x": "color, number (px), length, or none; beats --divide",
  "divide-y": "color, number (px), length, or none; beats --divide",
  sr: "only, or none (at a tier: back to the element's own styles)",
  animation:
    "any animation value, or a token: var(--spin), var(--ping), var(--pulse), var(--bounce)",
  "text-wrap": "keyword, plus truncate (one line, ellipsis) and none (wraps normally)",
  ring: "number (px) or length; negative draws it inset",
  "ring-offset": "number (px) or length",
  "focus-ring": "number (px) or length; negative draws it inset (default --ring-width)",
  "shadow-angle":
    "angle the light casts at: 0deg down, 90deg left, 180deg up (default --default-shadow-angle)",
  "shadow-intensity": "multiplier: 2 doubles the alpha (default --default-shadow-intensity)",
  "shadow-blur": "multiplier: 2 doubles the blur (default --default-shadow-blur)",
  "shadow-distance": "multiplier: 2 doubles the offset (default --default-shadow-distance)",
  bg: "color, or none (clears the color and any gradient)",
  "bg-alpha": "0 to 1, multiplied into --bg's alpha",
  "bg-linear": "gradient prelude: direction, in <color-space>",
  "bg-radial": "gradient prelude: shape, position, in <color-space>",
  "bg-conic": "gradient prelude: from <angle>, at <position>",
  "bg-stops": "comma-separated color stops",
  "mask-linear": "gradient prelude: direction",
  "mask-stops": "comma-separated stops; opaque shows, transparent hides",
  "anchor-name": "dashed ident (--toolbar), a list of them, or none",
  "position-anchor": "dashed ident naming an anchor, auto, none, or normal",
  "position-area": "one or two area keywords (block-start span-inline-end), or none",
  content: "a string ('') on --before-content / --after-content",
  "place-items": "alignment keyword (center, start, end, stretch, safe end, …)",
  "place-content": "alignment keyword (center, start, end, space-between, safe end, …)",
};

function tiersFor(u: Utility): UtilityRow["tiers"] {
  const tiers = tiersOf(u);
  const out: UtilityRow["tiers"] = [];
  if (tiers.some((t) => (BREAKPOINTS as readonly string[]).includes(t))) out.push("breakpoints");
  if (tiers.some((t) => (STATES as readonly string[]).includes(t))) out.push("states");
  return out;
}

export function utilityRow(u: Utility): UtilityRow {
  const keywords = [...(u.keywords ?? []), ...Object.keys(u.aliases ?? {})];
  const tiers = tiersFor(u);
  // Shadow, elevation, and the ring utilities compose into one box-shadow that ends in a
  // literal, so they need no base either (SPEC §3).
  const composesWithDefault = u.emit === "none" && u.family === "effects";
  return {
    name: u.name,
    properties: FEEDS[u.name] ?? (u.properties.join(", ") || "—"),
    value: VALUE_NOTES[u.name] ?? VALUE_BY_MODE[u.mode],
    tiers,
    keywords,
    tierOnly: tiers.length > 0 && (u.noBase !== undefined || composesWithDefault),
    pseudo: u.pseudo === true,
  };
}

/** Rows for the named utilities, in the order given. */
export function utilityRows(names: readonly string[]): UtilityRow[] {
  const table = new Map([...UTILITIES, ...PSEUDO_ONLY].map((u) => [u.name, u]));
  return names.map((name) => {
    const u = table.get(name);
    if (!u) throw new Error(`utilityRows: "${name}" is not in the kit's utility table`);
    return utilityRow(u);
  });
}
