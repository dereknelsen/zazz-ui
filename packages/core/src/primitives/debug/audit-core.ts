"use strict";

/**
 * @fileoverview The DOM-free audit behind `<ui-debug>` and the html lint rules.
 * @description Works on {@link AuditNode}, a five-method view of an element, so
 * the browser (a live `Element`) and the linter (an html-eslint `Tag`) run the
 * same checks and raise the same messages. Each finding names its rule and,
 * where it can, the span of the declaration it is about (offsets into the
 * `style` attribute) and a suggested rewrite.
 */

import {
  BORDER_SHORTHANDS,
  BOX_SHADOW_COMPOSITE,
  SHORTHAND_OF,
  RETIRED_TOKENS,
  DISPLAY_WORDS,
  GRADIENT_TYPES,
  UTILITIES,
  PSEUDO_ONLY,
  FONT_WEIGHT_NAMES,
  STUCK_STATE,
  STATES,
  hasGroup,
  parseUtilityName,
  tiersOf,
  type State,
  type Utility,
  type UtilityName,
} from "../../base/utilities.ts";

/** A stable name per finding, so a linter can switch each one off. */
export type RuleId =
  | "unknown-utility"
  | "pseudo-form"
  | "group-needs-state"
  | "border-value"
  | "not-integer"
  | "tier-unsupported"
  | "tier-without-base"
  | "dual-value"
  | "hook-number"
  | "keyword-number"
  | "raw-shadows-utility"
  | "flattens-state"
  | "gradient-incomplete"
  | "font-weight-name"
  | "scroll-state"
  | "whitespace-before-colon"
  | "whitespace-after-colon"
  | "attribute-outside-identity"
  | "retired-token"
  | "font-role"
  | "field-id-or-name"
  | "persist"
  | "resizable"
  | "sidebar"
  | "lightbox"
  | "menu";

export const RULE_IDS: readonly RuleId[] = [
  "unknown-utility",
  "pseudo-form",
  "group-needs-state",
  "border-value",
  "not-integer",
  "tier-unsupported",
  "tier-without-base",
  "dual-value",
  "hook-number",
  "keyword-number",
  "raw-shadows-utility",
  "flattens-state",
  "gradient-incomplete",
  "font-weight-name",
  "scroll-state",
  "whitespace-before-colon",
  "whitespace-after-colon",
  "attribute-outside-identity",
  "retired-token",
  "font-role",
  "field-id-or-name",
  "persist",
  "resizable",
  "sidebar",
  "lightbox",
  "menu",
];

/** `[start, end)` offsets into the `style` attribute's value. */
export type Span = [number, number];

export interface Suggestion {
  description: string;
  span: Span;
  text: string;
}

export interface Finding {
  rule: RuleId;
  message: string;
  /** The declaration the finding is about, inside `style`. */
  span?: Span;
  /** The attribute the finding is about, when it is not `style`. */
  attribute?: string;
  suggestion?: Suggestion;
  /**
   * The attribute values that resolve the finding, when rewriting attributes
   * does it: `null` removes one. `attribute` is among the keys.
   */
  attributes?: Record<string, string | null>;
}

/** The parts of an element the audit reads. */
export interface AuditNode {
  /** The tag name, any case. */
  tagName: string;
  getAttribute(name: string): string | null;
  getAttributeNames(): string[];
  /** True when this node or an ancestor carries the identity `name` (see {@link carriesIdentity}). */
  withinIdentity(name: string, identities: readonly string[]): boolean;
  /** `Element.matches`, for the selectors in `reads` and `blocks`. */
  matches(selector: string): boolean;
}

export interface AuditContext {
  /** State-bearing hooks per identity as `<utility>--<state>` (`bg--hover`); see {@link stateHooks}. */
  hooks: Record<string, string[]>;
  /** Identity tokens the kit declares (`button`, `field-group`). */
  identities: readonly string[];
  /**
   * Typography roles the kit styles, the values of `data-font` (`h3`, `sm`):
   * empty when `font.css` is not loaded, `null` when that cannot be known (a
   * stylesheet the page may not read), which skips the `font-role` rule.
   */
  roles: readonly string[] | null;
  /** For each utility, the elements the kit reads it on through its own chain, as selectors. */
  reads: Readonly<Record<string, readonly string[]>>;
  /** For each tier-only utility, the elements a kit rule above `@layer defaults` sets its property on. */
  blocks: Readonly<Record<string, readonly string[]>>;
  /** True when `value` is a color identifier (`red`, `currentcolor`); the browser asks `CSS.supports`. */
  isColor: (value: string) => boolean;
}

/** A state hook's identity, utility, and state. A `--checked-hover` hook counts under `checked`, the look it refines. */
const STATE_HOOK =
  /--ui-([a-z]+(?:-[a-z]+)*?)-([a-z-]+?)--(hover|active|current|focus-visible|focus-within|checked|open|disabled)(?:-(?:hover|active))?\b/g;

/**
 * The state-bearing hooks in `css`, per identity as `<utility>--<state>`. A hook
 * left unset everywhere (`initial`, or an alias of one that is) has no look for a
 * base utility to flatten, so it is not listed.
 */
export function stateHooks(css: string): Record<string, string[]> {
  const values = new Map<string, string[]>();
  for (const [, hook, value] of css.matchAll(/(--ui-[a-z0-9-]+)\s*:\s*([^;{}]*)/g)) {
    values.set(hook!, [...(values.get(hook!) ?? []), value!.trim()]);
  }
  const unset = (hook: string, seen: readonly string[] = []): boolean =>
    !!values.get(hook)?.every((value) => {
      if (value === "initial") return true;
      const alias = /^var\(\s*(--ui-[a-z0-9-]+)\s*\)$/.exec(value)?.[1];
      return !!alias && !seen.includes(alias) && unset(alias, [...seen, hook]);
    });
  const hooks: Record<string, string[]> = {};
  for (const [hook, identity, utility, state] of css.matchAll(STATE_HOOK)) {
    if (unset(hook)) continue;
    const list = (hooks[identity!] ??= []);
    if (!list.includes(`${utility}--${state}`)) list.push(`${utility}--${state}`);
  }
  return hooks;
}

const UTILITY_BY_NAME = new Map<string, Utility>(
  [...UTILITIES, ...PSEUDO_ONLY].map((utility) => [utility.name, utility]),
);
const PSEUDO_ONLY_NAMES = new Set(PSEUDO_ONLY.map((utility) => utility.name));

/** Form fields Chrome's autofill identifies by `id` or `name`. */
const FIELD_TAGS = new Set(["input", "select", "textarea"]);
/** `<input>` types that are buttons, not fields. */
const BUTTON_TYPES = new Set(["button", "submit", "reset", "image"]);

const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;
const DIMENSION =
  /^-?(\d+\.?\d*|\.\d+)(px|r?em|%|v[wh]|v[ib]|[sld]v[wh]|ch|ex|cap|ic|lh|rlh|cq[iwhb]|cqmin|cqmax|pt|cm|mm|in)$/;
const FUNCTION = /^(calc|clamp|min|max|var|env|round|mod|rem|abs|sign)\(/;

/** A `--ui-*` hook that holds a length, any state; the excluded sizes hold a font size, a count, and a layout name. */
const LENGTH_HOOK =
  /^--ui-[\w-]*?-(?:[pm][xytblr]?|gap(?:-[xy])?|inset|(?:min-|max-)?[wh]|(?<!(?:font|tab|mobile)-)size|radius)(?:--[\w-]+)?$/;
/** The tokens that sit on the spacing and radius scales, by step. */
const SPACE_STEPS: Record<string, string> = {
  1: "2xs",
  2: "xs",
  4: "sm",
  6: "md",
  11: "lg",
  24: "xl",
  40: "2xl",
};
const RADIUS_STEPS: Record<string, string> = {
  0.5: "2xs",
  1: "xs",
  1.5: "sm",
  2.5: "md",
  4.5: "lg",
  7: "xl",
  10: "2xl",
};

/**
 * What is wrong with a scale number on a length hook, and the length it stood
 * for: only utilities take numbers. Nothing for `0`, which is a length.
 */
export function hookNumber(
  name: string,
  value: string,
): { message: string; length: string } | undefined {
  if (!LENGTH_HOOK.test(name) || !NUMBER.test(value) || Number(value) === 0) return undefined;
  const step = String(Number(value));
  const radius = /-radius(?:--|$)/.test(name);
  const token = (radius ? RADIUS_STEPS : SPACE_STEPS)[step];
  const length = token
    ? `var(--${radius ? "radius" : "space"}-${token})`
    : `calc(var(--spacing) * ${step}${radius ? " * var(--radius-coefficient)" : ""})`;
  return {
    message: `\`${name}: ${value}\` is a scale number, which only utilities take; the hook drops it. Write \`${name}: ${length}\`.`,
    length,
  };
}

/** A typography role from before `data-font`, as a `data-ui` token (`text-sm`, `text-link`). */
const RETIRED_ROLE = /^text-/;

/**
 * The attributes that replace an element's retired `text-*` tokens: the role
 * moves to `data-font`, `text-link` becomes the `link` identity, and `data-ui`
 * goes when nothing is left in it. None when the element already has a
 * `data-font`, carries two roles, or has template syntax among its tokens
 * (`{{ size }}`): the author picks.
 */
function retiredRoleRewrite(
  tokens: readonly string[],
  hasFont: boolean,
): Record<string, string | null> | undefined {
  const retired = tokens.filter((token) => RETIRED_ROLE.test(token) && RETIRED_TOKENS[token]);
  const roles = retired.filter((token) => token !== "text-link").map((token) => token.slice(5));
  if (!retired.length || roles.length > 1 || (roles.length && hasFont)) return undefined;
  if (!tokens.every((token) => /^[\w-]+$/.test(token))) return undefined;
  const rest = tokens
    .filter((token) => !retired.includes(token) || token === "text-link")
    .map((token) => (token === "text-link" ? "link" : token));
  return {
    "data-ui": rest.length ? rest.join(" ") : null,
    ...(roles.length ? { "data-font": roles[0]! } : {}),
  };
}

/** The order the roles are listed in: headings, then body sizes, large to small. */
const ROLE_ORDER = "display h1 h2 h3 h4 h5 h6 2xl xl lg md sm xs 2xs eyebrow".split(" ");

/** What is wrong with a `data-font` value, or nothing when it is one role the kit styles. */
function fontRoleMessage(value: string, known: readonly string[]): string | undefined {
  const given = value.split(/\s+/).filter(Boolean);
  if (!known.length) {
    return "`data-font` does nothing here: the page has not loaded `primitives/font/font.css`.";
  }
  // largest first, as the scale runs; a role the order does not know goes last
  const rank = (role: string) => ROLE_ORDER.indexOf(role) + 1 || ROLE_ORDER.length + 1;
  const roles = [...known].sort((a, b) => rank(a) - rank(b));
  const list = roles.map((role) => `\`${role}\``).join(", ");
  if (!given.length) return `\`data-font\` needs a role: ${list}.`;
  if (given.length > 1) {
    return `\`data-font\` takes one role, and \`${given.join(" ")}\` is ${given.length}; the attribute is matched whole, so none applies.`;
  }
  const [role] = given as [string];
  if (roles.includes(role)) return undefined;
  if (role === "link" || role === "text-link") {
    return `\`data-font="${role}"\` is not a typography role. A link is an identity: \`data-ui="link"\`.`;
  }
  const bare = role.replace(/^text-/, "");
  if (bare !== role && roles.includes(bare)) {
    return `\`data-font="${role}"\` is not a typography role. Write \`data-font="${bare}"\`.`;
  }
  return `\`data-font="${role}"\` is not a typography role. The roles are ${list}.`;
}

interface Declaration {
  /** The name as written; its whitespace is a finding. */
  name: string;
  value: string;
  /** The text after the colon as written (`!important` included), for the whitespace check. */
  raw: string;
  span: Span;
}

/**
 * True when the kit matches `value` as text (`[style*="--w: auto"]`): a
 * keyword, a token by name, a `--display` shorthand, `none` on `--bg`, or
 * `sticky` on `--position`. Those forms need exactly one space after the colon;
 * a tier gate (`--p:`) reads the property itself and takes any spacing.
 */
function gatedValue(utility: Utility, value: string): boolean {
  return (
    (utility.keywords ?? []).includes(value) ||
    value in (utility.aliases ?? {}) ||
    (utility.name === "display" && DISPLAY_WORDS.includes(value)) ||
    (utility.emit === "text-wrap" && value === "truncate") ||
    (utility.name === "bg" && value === "none") ||
    (utility.name === "position" && value === "sticky")
  );
}

/** Splits a `style` attribute into declarations with their spans. */
function declarations(text: string): Declaration[] {
  const found: Declaration[] = [];
  let offset = 0;
  for (const part of text.split(";")) {
    const start = offset;
    offset += part.length + 1;
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const lead = part.length - part.trimStart().length;
    const trail = part.length - part.trimEnd().length;
    const raw = part.slice(colon + 1);
    found.push({
      name: part.slice(0, colon),
      value: raw.replace(/!\s*important\s*$/i, "").trim(),
      raw,
      span: [start + lead, start + part.length - trail],
    });
  }
  return found;
}

/**
 * True when `value` can be a border shorthand value: one number, one
 * length, one function (`var()`, `calc()`, a color function), or an identifier
 * the browser accepts as a color. Several space-separated values (CSS's
 * `1px solid red`), a percentage, or an unknown word all draw a 1px
 * transparent border instead.
 */
function isBorderValue(value: string, isColor: (value: string) => boolean): boolean {
  if (NUMBER.test(value) || FUNCTION.test(value) || /^#[\da-f]{3,8}$/i.test(value)) return true;
  if (/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i.test(value))
    return true;
  if (DIMENSION.test(value)) return !value.endsWith("%");
  if (/^-?[a-z][\w-]*$/i.test(value)) return isColor(value);
  return false;
}

/** The words a dual utility takes besides numbers and lengths: its keywords and alias names (`full`). */
function dualWords(utility: Utility): string[] {
  return [...(utility.keywords ?? []), ...Object.keys(utility.aliases ?? {})];
}

function isDualValue(value: string, utility: Utility): boolean {
  return (
    NUMBER.test(value) ||
    DIMENSION.test(value) ||
    FUNCTION.test(value) ||
    dualWords(utility).includes(value)
  );
}

/**
 * True when an element with this tag and `data-ui` carries the identity `name`:
 * a tag form or a declared token that is `name` or sits under its prefix
 * (`field-group` and `<ui-toggle-group>` carry `field` and `toggle`).
 */
export function carriesIdentity(
  tagName: string,
  dataUi: string | null,
  name: string,
  identities: readonly string[],
): boolean {
  const tag = tagName.toLowerCase();
  if (tag === `ui-${name}` || tag.startsWith(`ui-${name}-`)) return true;
  const tokens = (dataUi ?? "").split(/\s+/).filter(Boolean);
  return tokens.some(
    (token) => identities.includes(token) && (token === name || token.startsWith(`${name}-`)),
  );
}

/** `reads` / `blocks` as generated (indices into `selectors`), back as selector lists for {@link AuditContext}. */
export function expandStyling(
  selectors: readonly string[],
  record: Readonly<Record<string, readonly number[]>>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(record).map(([name, indices]) => [name, indices.map((i) => selectors[i]!)]),
  );
}

/** Audits one element's `style` and `data-*` attributes. */
export function auditNode(node: AuditNode, context: AuditContext): Finding[] {
  const found: Finding[] = [];
  const style = declarations(node.getAttribute("style") ?? "");
  const bases = new Set<string>();
  const raw = new Map<string, Declaration>();
  const parsedPairs: [UtilityName, string, Declaration][] = [];
  for (const declaration of style) {
    const name = declaration.name.trim();
    if (!name.startsWith("--")) {
      raw.set(name, declaration);
      continue;
    }
    if (declaration.name.trimStart() !== name) {
      const [start] = declaration.span;
      found.push({
        rule: "whitespace-before-colon",
        message: `\`${name} : ${declaration.value}\` has whitespace before the colon; the gates match \`${name}: …\` only.`,
        span: declaration.span,
        suggestion: {
          description: `Write \`${name}:\`.`,
          span: [start, start + declaration.name.trimStart().length],
          text: name,
        },
      });
    }
    const parsed = parseUtilityName(name);
    parsedPairs.push([parsed, name, declaration]);
    if (!parsed.tier) bases.add((parsed.side ? `${parsed.side}-` : "") + parsed.name);
  }
  const tokens = (node.getAttribute("data-ui") ?? "").split(/\s+/).filter(Boolean);
  // one rewrite moves every retired text-* token on the element; the first finding carries it
  let roleRewrite = retiredRoleRewrite(tokens, node.getAttribute("data-font") !== null);
  for (const token of tokens) {
    const replacement = RETIRED_TOKENS[token];
    if (replacement) {
      const attributes = RETIRED_ROLE.test(token) ? roleRewrite : undefined;
      if (attributes) roleRewrite = undefined;
      found.push({
        rule: "retired-token",
        message: `\`data-ui="${token}"\` is gone: \`data-ui\` holds identities only. Use ${replacement}.`,
        attribute: "data-ui",
        ...(attributes ? { attributes } : {}),
      });
    }
  }
  const font = node.getAttribute("data-font");
  if (font !== null && context.roles) {
    const message = fontRoleMessage(font, context.roles);
    if (message) found.push({ rule: "font-role", message, attribute: "data-font" });
  }
  const sticky = parsedPairs.some(
    ([parsed, , declaration]) =>
      parsed.name === STUCK_STATE.modifier ||
      (parsed.name === "position" && declaration.value === "sticky"),
  );
  for (const [parsed, name, declaration] of parsedPairs) {
    const { value, span } = declaration;
    const warn = (rule: RuleId, message: string, suggestion?: Suggestion) =>
      found.push({ rule, message, span, ...(suggestion ? { suggestion } : {}) });
    // the gated forms match the attribute text, so `--w:auto` and `--w:  auto` miss
    const spacing = () => {
      const { raw } = declaration;
      if (raw === ` ${value}` || /!\s*important/i.test(raw)) return;
      const colon = span[0] + declaration.name.trimStart().length;
      warn(
        "whitespace-after-colon",
        `\`${name}:${raw}\` is matched as text, so it needs exactly one space after the colon: \`${name}: ${value}\`.`,
        {
          description: `Write \`${name}: ${value}\`.`,
          span: [colon + 1, span[1]],
          text: ` ${value}`,
        },
      );
    };
    // --stuck-state names the side a sticky container reports as stuck
    if (parsed.name === STUCK_STATE.modifier && !parsed.group && !parsed.side) {
      if (parsed.tier) {
        warn(
          "scroll-state",
          `\`${name}\` has no tiers: the stuck state needs sticky positioning, so switch \`--position\` at that breakpoint instead.`,
        );
      } else if (!(STUCK_STATE.sides as readonly string[]).includes(value)) {
        warn(
          "scroll-state",
          `\`${name}: ${value}\` is not a side the stuck state matches: ${STUCK_STATE.sides.join(", ")}.`,
        );
      } else {
        spacing();
      }
      continue;
    }
    const utility = UTILITY_BY_NAME.get(parsed.name);
    if (!utility) {
      if (parsed.name === "flex-direction") {
        warn(
          "unknown-utility",
          `\`${name}\` is gone: the direction rides on --display. Write \`--display${parsed.tier ? `--${parsed.tier}` : ""}: flex-col\` (or flex-row, …-reverse, inline-flex-…).`,
        );
      } else if (!name.startsWith("--ui-")) {
        warn("unknown-utility", `\`${name}\` is an unknown utility.`);
      } else {
        const number = hookNumber(name, value);
        if (number) {
          const important = /!\s*important\s*$/i.test(declaration.raw) ? " !important" : "";
          const text = `${name}: ${number.length}${important}`;
          warn("hook-number", number.message, { description: `Write \`${text}\`.`, span, text });
        }
      }
      continue;
    }
    if (parsed.side && !utility.pseudo) {
      warn("pseudo-form", `\`${name}\`: --${utility.name} has no ::${parsed.side} form.`);
      continue;
    }
    if (!parsed.side && PSEUDO_ONLY_NAMES.has(utility.name)) {
      warn(
        "pseudo-form",
        `\`${name}\` exists only as \`--before-${utility.name}\` / \`--after-${utility.name}\`.`,
      );
      continue;
    }
    if (!parsed.side && gatedValue(utility, value)) spacing();
    // only --container-type keeps the scroll-state type beside its own, and only
    // beside a size type: the kit cannot read a part of a raw shorthand
    if (
      sticky &&
      (utility.name === "container" ||
        (utility.name === "container-type" && /normal|scroll-state/.test(value)))
    ) {
      warn(
        "scroll-state",
        `\`${name}: ${value}\` replaces this sticky element's container type, so its stuck state stops working. Use \`--container-name\` with \`--container-type: inline-size\`.`,
      );
    }
    const baseName = (parsed.side ? `${parsed.side}-` : "") + utility.name;
    if (parsed.group && parsed.tier === "stuck") {
      warn(
        "scroll-state",
        `\`${name}\` has no group form: the sticky container is the trigger, so write \`--${utility.name}--stuck\` inside it.`,
      );
      continue;
    }
    // a container query never matches the container: on the sticky element itself it never applies
    if (parsed.tier === "stuck" && !parsed.side) {
      const style = node.getAttribute("style") ?? "";
      if (style.includes(": sticky") || style.includes(`--${STUCK_STATE.modifier}:`)) {
        warn(
          "scroll-state",
          `\`${name}\` is on the sticky container itself; the stuck state reaches only its descendants, so move it to a child.`,
        );
      }
    }
    if (parsed.group && parsed.tier === "starting") {
      warn(
        "group-needs-state",
        `\`${name}\` has no group form: a starting style belongs to the element itself, so write \`--${utility.name}--starting\`.`,
      );
      continue;
    }
    if (parsed.group && !(parsed.tier && (STATES as readonly string[]).includes(parsed.tier))) {
      warn(
        "group-needs-state",
        `\`${name}\` needs a state tier: group utilities take \`--group-${utility.name}--<state>\`.`,
      );
      continue;
    }
    if (parsed.group && parsed.tier && !hasGroup(parsed.tier as State)) {
      warn(
        "group-needs-state",
        `\`${name}\` has no group form: the ${parsed.tier} state belongs to the control itself, so write \`--${utility.name}--${parsed.tier}\` on it.`,
      );
      continue;
    }
    if (utility.emit === "divide" && value !== "none" && !isBorderValue(value, context.isColor)) {
      warn("border-value", `\`${name}: ${value}\` is not one color, number, length, or \`none\`.`);
    }
    if (utility.emit === "border" && !isBorderValue(value, context.isColor)) {
      warn(
        "border-value",
        `\`${name}: ${value}\` is not one color, number, or length; it draws a 1px transparent border. Use \`--border: 2\`, \`--border: var(--color-primary)\`, or set \`--border-style\` separately.`,
      );
    }
    // subgrid moved from the count utilities to the display
    const subgridAxis =
      value === "subgrid" && !parsed.side && !parsed.group
        ? /^grid-(col|row)s$/.exec(utility.name)?.[1]
        : undefined;
    if (subgridAxis) {
      const tier = parsed.tier ? `--${parsed.tier}` : "";
      const word = `subgrid-${subgridAxis}`;
      const other = subgridAxis === "col" ? "subgrid-row" : "subgrid-col";
      // the last one: a repeated declaration's later value is the one that applies
      const display = [...parsedPairs]
        .reverse()
        .find(
          ([pair]) =>
            pair.name === "display" && !pair.side && !pair.group && pair.tier === parsed.tier,
        )?.[2];
      const text = node.getAttribute("style") ?? "";
      // the edit: this declaration alone, or one edit over it and the display it folds into
      let edit: { span: Span; text: string } | undefined;
      if (!display) {
        edit = { span, text: `--display${tier}: ${word}` };
      } else if (["grid", other, word, "subgrid"].includes(display.value)) {
        // a display that already takes this axis stays as it is, and the count just goes
        const value =
          display.value === "grid" ? word : display.value === other ? "subgrid" : display.value;
        const merged = `--display${tier}: ${value}`;
        const displayFirst = display.span[0] < span[0];
        const [first, second] = displayFirst ? [display.span, span] : [span, display.span];
        const between = text.slice(first[1], second[0]);
        edit = {
          span: [first[0], second[1]],
          text: displayFirst
            ? merged + between.replace(/;\s*$/, "")
            : between.replace(/^;\s*/, "") + merged,
        };
      }
      // beside another display (inline-grid, a tier's flex) only the raw template says it
      const template = `--${utility.name.replace(/^grid-/, "template-")}${tier}: subgrid`;
      const rewrite = edit ? `--display${tier}: ${word}` : template;
      warn(
        "not-integer",
        `\`${name}: subgrid\` is gone: subgrid is a display. Write \`${rewrite}\`.`,
        {
          description: `Write \`${rewrite}\`.`,
          span: edit?.span ?? span,
          text: edit?.text ?? template,
        },
      );
    }
    // an integer utility emits `repeat(n, …)`, `span n`, or a count, so anything else silently does nothing
    if (
      !subgridAxis &&
      utility.mode === "integer" &&
      !/^\d+$/.test(value) &&
      !FUNCTION.test(value) &&
      !(utility.keywords ?? []).includes(value) &&
      !(utility.emit === "line-clamp" && value === "none")
    ) {
      const template = utility.name.replace(/^grid-/, "template-");
      const tier = parsed.tier ? `--${parsed.tier}` : "";
      // Tailwind's col-span-full is the line range 1 / -1, which splits into
      // the start and end utilities (there is no raw grid-column / grid-row one)
      const line = utility.name.replace(/-span$/, "");
      const fullSpan = `--${line}-start${tier}: 1; --${line}-end${tier}: -1`;
      const [hint, rewrite] =
        template !== utility.name && UTILITY_BY_NAME.has(template)
          ? ["For a track list write", `--${template}${tier}: ${value}`]
          : utility.emit === "span" && value === "full"
            ? ["To span every track write", fullSpan]
            : [];
      warn(
        "not-integer",
        `\`${name}: ${value}\` is not an integer.${rewrite ? ` ${hint} \`${rewrite}\`.` : ""}`,
        rewrite ? { description: `Write \`${rewrite}\`.`, span, text: rewrite } : undefined,
      );
    }
    if (parsed.tier) {
      const tiers = tiersOf(utility);
      if (!tiers.includes(parsed.tier)) {
        warn(
          "tier-unsupported",
          `\`${name}\` uses a tier \`--${utility.name}\` does not take; it takes ${tiers.length ? tiers.join(", ") : "no tiers"}.`,
        );
        continue;
      }
      // a border shorthand is the base a border longhand's tier overrides
      const borderBase =
        /^border-(?:width|color|style)$/.test(baseName) &&
        BORDER_SHORTHANDS.some((name) => bases.has(name));
      // a shorthand's base is the base its longhand's tier overrides (`--p: 4; --px--md: 1`)
      const shorthandBase = (SHORTHAND_OF[baseName] ?? []).some((name) => bases.has(name));
      // the box-shadow composite (ring, shadow, elevation) works tier-only like a no-base
      // utility; the other feeds (`--bg-alpha`, `--focus-ring`, `--shadow-angle`) reach the
      // element through another utility or a token, and are not checked here
      const composite = (BOX_SHADOW_COMPOSITE as readonly string[]).includes(utility.name);
      const feedsComposite = !composite && (utility.emit === "none" || utility.emit === "px");
      // each of these declares its own property or resolves on its own gate
      const standalone = utility.emit === "direct" || utility.emit === "divide";
      // a tier alone works where the kit reads the utility through its own chain,
      // or where the tier-only rule (`@layer defaults`) applies: a no-base utility
      // whose property no kit rule above that layer sets on this element
      const readByKit = (context.reads[utility.name] ?? []).some((selector) =>
        node.matches(selector),
      );
      const noBase =
        (utility.noBase !== undefined || composite) &&
        !(context.blocks[utility.name] ?? []).some((selector) => node.matches(selector));
      if (
        !readByKit &&
        !noBase &&
        !bases.has(baseName) &&
        !borderBase &&
        !shorthandBase &&
        !feedsComposite &&
        !standalone
      ) {
        warn(
          "tier-without-base",
          `\`${name}\` has no base \`--${baseName}\`; the tier only overrides a base.`,
        );
      }
      continue;
    }
    if (utility.mode === "dual" && !isDualValue(value, utility)) {
      warn(
        "dual-value",
        `\`${name}: ${value}\` is neither a scale number, a length, nor a keyword (${dualWords(utility).join(", ") || "none"}).`,
      );
    }
    if (utility.mode === "keyword" && NUMBER.test(value)) {
      warn("keyword-number", `\`${name}: ${value}\` is a number on a keyword utility.`);
    }
    // standard weight names are not CSS (only normal and bold are): write the number
    const weight = utility.name === "font-weight" ? FONT_WEIGHT_NAMES[value] : undefined;
    if (weight !== undefined) {
      const valueEnd = span[1];
      const valueStart = valueEnd - value.length;
      warn(
        "font-weight-name",
        `\`${name}: ${value}\` is not a CSS weight: write \`${weight}\` (the keywords are heading, body, and strong).`,
        { description: `Write \`${weight}\`.`, span: [valueStart, valueEnd], text: String(weight) },
      );
    }
    for (const property of utility.properties) {
      const shadow = raw.get(property);
      if (shadow) {
        found.push({
          rule: "raw-shadows-utility",
          message: `\`${property}: ${shadow.value}\` shadows the utility \`${name}\`; the raw declaration wins.`,
          span: shadow.span,
        });
      }
    }
    // A base utility flattens the state a primitive hook covers unless the tier is set too.
    // With a variant preset the override is deliberate (variant + utility, as in Tailwind).
    if (!parsed.side) {
      for (const token of tokens) {
        if (node.getAttribute(`data-${token}-variant`) !== null) continue;
        for (const hook of context.hooks[token] ?? []) {
          const [hookUtility, state] = hook.split("--");
          // a border shorthand writes the border-color and border-width the hooks back
          const covers =
            hookUtility === utility.name ||
            (utility.emit === "border" &&
              (hookUtility === "border-color" || hookUtility === "border-width"));
          if (
            covers &&
            state &&
            !parsedPairs.some(
              ([p]) => (p.name === utility.name || p.name === hookUtility) && p.tier === state,
            )
          ) {
            warn(
              "flattens-state",
              `\`${name}\` on a ${token} flattens its ${state} state; add \`--${utility.name}--${state}\` or set the hook \`--ui-${token}-${hookUtility}--${state}\`.`,
            );
          }
        }
      }
    }
  }
  // a gradient needs a type (--bg-linear | -radial | -conic) and --bg-stops, both at the base
  const declared = (base: string) =>
    parsedPairs.find(([p]) => !p.tier && !p.side && p.name === base);
  const types = GRADIENT_TYPES.map((type) => declared(`bg-${type}`)).filter((pair) => !!pair);
  const stops = declared("bg-stops");
  if (!stops) {
    for (const [, name, { span }] of types) {
      found.push({
        rule: "gradient-incomplete",
        message: `\`${name}\` draws nothing without \`--bg-stops\` (the gradient's color stops).`,
        span,
      });
    }
  } else if (!types.length) {
    found.push({
      rule: "gradient-incomplete",
      message:
        "`--bg-stops` draws nothing without a gradient type: `--bg-linear`, `--bg-radial`, or `--bg-conic`.",
      span: stops[2].span,
    });
  }
  // a mask needs --mask-linear and --mask-stops, both at the base
  const maskType = declared("mask-linear");
  const maskStops = declared("mask-stops");
  if (maskType && !maskStops) {
    found.push({
      rule: "gradient-incomplete",
      message: `\`${maskType[1]}\` masks nothing without \`--mask-stops\` (the mask's stops).`,
      span: maskType[2].span,
    });
  } else if (maskStops && !maskType) {
    found.push({
      rule: "gradient-incomplete",
      message: "`--mask-stops` masks nothing without `--mask-linear` (the mask's direction).",
      span: maskStops[2].span,
    });
  }
  if (types.length > 1) {
    found.push({
      rule: "gradient-incomplete",
      message: `One gradient per element: ${types.map(([, name]) => `\`${name}\``).join(", ")} are set and only the last in source (linear, radial, conic) draws.`,
      span: types[0]![2].span,
    });
  }
  // data-<name>-<key> outside the identity (slots and states sit on children by design).
  // A custom-command invoker carries the attributes of the identity its command
  // names (`commandfor` + `command="--toast-success"` → toaster): that script
  // reads them off the invoker.
  const command = node.getAttribute("commandfor") === null ? "" : node.getAttribute("command");
  const commandRoot = command?.startsWith("--") ? command.slice(2).split("-")[0] : "";
  const byLength = [...context.identities].sort((a, b) => b.length - a.length);
  for (const attribute of node.getAttributeNames()) {
    if (
      !attribute.startsWith("data-") ||
      attribute.startsWith("data-ui") ||
      attribute.startsWith("data-debug")
    )
      continue;
    if (attribute.endsWith("-slot") || attribute.endsWith("-state")) continue;
    const owner = byLength.find((name) => attribute.startsWith(`data-${name}-`));
    if (!owner || (commandRoot && owner.startsWith(commandRoot))) continue;
    // the placement presets work without the `popover` identity: on any [popover]
    // element, a select, and the panel slots of other primitives
    if (owner === "popover") continue;
    const root = owner.split("-")[0]!;
    if (
      !node.withinIdentity(root, context.identities) &&
      node.getAttribute(`data-${root}`) === null
    ) {
      found.push({
        rule: "attribute-outside-identity",
        message: `\`${attribute}\` belongs to ${owner}, but neither this element nor an ancestor carries it in \`data-ui\`.`,
        attribute,
      });
    }
  }
  // Chrome's Issues panel flags a form field with neither id nor name
  const tag = node.tagName.toLowerCase();
  if (
    FIELD_TAGS.has(tag) &&
    !(tag === "input" && BUTTON_TYPES.has((node.getAttribute("type") ?? "").toLowerCase())) &&
    !node.getAttribute("id")?.trim() &&
    !node.getAttribute("name")?.trim()
  ) {
    found.push({
      rule: "field-id-or-name",
      message: `\`<${tag}>\` has neither \`id\` nor \`name\`: give it a \`name\` (the key it submits under, and what autofill reads).`,
    });
  }
  return found;
}

export interface PersistFinding<T> {
  el: T;
  rule: "persist";
  message: string;
}

/** How a `data-navigation-persist` element crosses a swap: carried whole, or only its scroll offset. */
export type PersistMode = "element" | "scroll";

/**
 * Checks the `data-navigation-persist` elements of one mode, in document
 * order: each needs the swap opt-in, an id, a unique id, and no carried
 * element around it (`ownerOf` returns that element's id). Returns the elements
 * that work and the findings.
 */
export function auditPersistence<T>(
  swap: boolean,
  persisted: T[],
  idOf: (el: T) => string,
  ownerOf: (el: T) => string | null,
  mode: PersistMode = "element",
): { kept: T[]; warnings: PersistFinding<T>[] } {
  const warnings: PersistFinding<T>[] = [];
  const warn = (el: T, message: string) => warnings.push({ el, rule: "persist", message });
  const scroll = mode === "scroll";
  const kept: T[] = [];
  if (!swap) {
    for (const el of persisted) {
      warn(
        el,
        `\`${scroll && !idOf(el) ? "data-navigation-persist-mode" : "data-navigation-persist"}\` has no effect: this page has no \`<html data-navigation="swap">\`, so every navigation is a full load.`,
      );
    }
    return { kept, warnings };
  }
  const seen = new Set<string>();
  for (const el of persisted) {
    const id = idOf(el);
    if (!id) {
      warn(
        el,
        scroll
          ? '`data-navigation-persist-mode="scroll"` has no `data-navigation-persist` id; its scroll offset is not carried across navigations.'
          : "`data-navigation-persist` has no id; it is not carried across navigations.",
      );
      continue;
    }
    if (seen.has(id)) {
      warn(
        el,
        `\`data-navigation-persist="${id}"\` is used twice; only the first ${scroll ? "keeps its scroll offset" : "is kept"}.`,
      );
      continue;
    }
    seen.add(id);
    const owner = ownerOf(el);
    if (owner !== null) {
      warn(
        el,
        `\`data-navigation-persist="${id}"\` sits inside \`data-navigation-persist="${owner}"\`, which already keeps ${scroll ? "its scroll offset" : "it"}; drop the inner one.`,
      );
      continue;
    }
    kept.push(el);
  }
  return { kept, warnings };
}

/** How {@link auditResizable} reads an element, in the DOM or in parsed source. */
export interface ResizableReader<T> {
  tagName: (el: T) => string;
  attribute: (el: T, name: string) => string | null;
  parent: (el: T) => T | null;
}

/**
 * Checks the resizable groups among `elements`, which are in document order: each handle has a
 * name and no button in it, each saved panel has an `id`, each group has its own persist id, and
 * one panel takes the space the others leave.
 */
export function auditResizable<T>(
  elements: readonly T[],
  { tagName, attribute, parent }: ResizableReader<T>,
): (Finding & { el: T; rule: "resizable" })[] {
  const found: (Finding & { el: T; rule: "resizable" })[] = [];
  const warn = (el: T, message: string, on: string) =>
    found.push({ el, rule: "resizable", message, attribute: on });
  const has = (el: T, name: string, token: string) =>
    (attribute(el, name) ?? "").split(/\s+/).includes(token);
  const isGroup = (el: T | null): el is T =>
    el !== null &&
    (tagName(el).toLowerCase() === "ui-resizable" || has(el, "data-ui", "resizable"));
  const SLOT = "data-resizable-slot";
  const PERSIST = "data-resizable-persist";
  const persisted = new Set<string>();
  const panelsOf = new Map<T, T[]>();
  for (const el of elements) {
    if (isGroup(el)) {
      panelsOf.set(el, []);
      const id = attribute(el, PERSIST)?.trim();
      if (id && persisted.has(id)) {
        warn(
          el,
          `\`${PERSIST}="${id}"\` is used twice, so each group overwrites the sizes of the other. Give each its own.`,
          PERSIST,
        );
      }
      if (id) persisted.add(id);
    }
    const group = parent(el);
    if (isGroup(group) && has(el, SLOT, "panel")) {
      panelsOf.get(group)?.push(el);
      // the script names a panel with no id itself, for aria-controls, and doesn't save it
      const id = attribute(el, "id") ?? "";
      if (attribute(group, PERSIST) && (!id || id.startsWith("ui-resizable-panel-"))) {
        warn(el, "This panel has no `id`, so its size is not saved with the group's.", SLOT);
      }
    }
    if (isGroup(group) && has(el, SLOT, "handle")) {
      // a template expression reads as spaces, and it may well be a name
      const named = ["aria-label", "aria-labelledby", "title"].some((name) => attribute(el, name));
      if (!named) {
        warn(el, "This handle has no name. Give it an `aria-label` that names its panel.", SLOT);
      }
    }
    if (["button", "a"].includes(tagName(el).toLowerCase())) {
      for (let around = parent(el); around !== null; around = parent(around)) {
        if (!has(around, SLOT, "handle")) continue;
        warn(
          el,
          'A button or link in a handle has no name or role for a screen reader, because everything in a `role="separator"` is presentational. Put it in a panel or a toolbar.',
          "type",
        );
        break;
      }
    }
  }
  // only what `style` says for sure: a panel with no --flex, or a tier of it, may take a share
  const sized = (panel: T) => {
    const flex = declarations(attribute(panel, "style") ?? "").filter((declaration) =>
      declaration.name.trim().startsWith("--flex"),
    );
    return flex.length === 1 && flex[0]!.name.trim() === "--flex" && /^0\s/.test(flex[0]!.value);
  };
  for (const [group, panels] of panelsOf) {
    if (panels.length > 1 && panels.every(sized)) {
      warn(
        group,
        "Every panel in this group has a fixed size, so nothing takes the space left over. Leave `--flex` off one panel.",
        "id",
      );
    }
  }
  return found;
}

/** How {@link auditSidebar} reads an element, in the DOM or in parsed source. */
export type SidebarReader<T> = ResizableReader<T>;

/** In two parts: the generator offers every whole `data-*` string in a script as an attribute. */
const RETIRED_MOBILE_MENU_SLOT = `data-${"mobile-menu"}-slot`;

/** Slots of the mobile menu that was a dialog, with what replaces each. */
const RETIRED_MOBILE_MENU_SLOTS: Readonly<Record<string, string>> = {
  viewport: "Remove it: the slots are direct children of the menu.",
  header: 'Use `data-sidebar-slot="header"`.',
  body: 'Use `data-sidebar-slot="content"`.',
  footer: 'Use `data-sidebar-slot="footer"`.',
};

/**
 * Checks the sidebars among `elements`, which are in document order: each is a named popover in a
 * layout, has a button that closes its sheet, and has an icon in every row its rail shows. A mobile
 * menu is a sidebar outside any layout, with nothing left of the dialog it used to be.
 */
export function auditSidebar<T>(
  elements: readonly T[],
  { tagName, attribute, parent }: SidebarReader<T>,
): (Finding & { el: T; rule: "sidebar" })[] {
  const found: (Finding & { el: T; rule: "sidebar" })[] = [];
  const warn = (el: T, message: string, on: string) =>
    found.push({ el, rule: "sidebar", message, attribute: on });
  const has = (el: T, name: string, token: string) =>
    (attribute(el, name) ?? "").split(/\s+/).includes(token);
  const isSidebar = (el: T) => has(el, "data-ui", "sidebar");
  const isLayout = (el: T | null): el is T => el !== null && has(el, "data-ui", "sidebar-layout");
  const isMenu = (el: T) => has(el, "data-ui", "mobile-menu");
  const inLayout = (el: T) => {
    for (let at = parent(el); at !== null; at = parent(at)) if (isLayout(at)) return true;
    return false;
  };

  /** Each sidebar, with whether a close button turned up in it. */
  const closable = new Map<T, boolean>();
  /** The rows a rail shows, with whether an icon turned up in each. */
  const rows = new Map<T, boolean>();
  for (const el of elements) {
    const SLOT = RETIRED_MOBILE_MENU_SLOT;
    for (const slot of (attribute(el, SLOT) ?? "").split(/\s+/)) {
      if (!Object.hasOwn(RETIRED_MOBILE_MENU_SLOTS, slot)) continue;
      warn(el, `\`${SLOT}="${slot}"\` is gone. ${RETIRED_MOBILE_MENU_SLOTS[slot]}`, SLOT);
    }
    if (isMenu(el) && !isSidebar(el)) {
      warn(
        el,
        'A mobile menu is a sidebar now: `<div data-ui="sidebar mobile-menu" popover="auto" role="dialog" aria-modal="true">`, opened with `command="toggle-popover"` and closed with `command="hide-popover"`.',
        "data-ui",
      );
    }
    if (isSidebar(el)) {
      closable.set(el, false);
      if (attribute(el, "popover") === null) {
        warn(
          el,
          'This sidebar has no `popover="auto"`, so nothing can open it on a small screen.',
          "data-ui",
        );
      }
      if (!["aria-label", "aria-labelledby"].some((name) => attribute(el, name))) {
        warn(el, "This sidebar has no name. Give it an `aria-label`.", "data-ui");
      }
      if (isMenu(el)) {
        if (inLayout(el)) {
          warn(
            el,
            "This menu is in a `sidebar-layout`, which makes it a column. Move it out of the layout.",
            "data-ui",
          );
        }
        // a file of its own holds only the sidebar
      } else if (parent(el) !== null && !isLayout(parent(el))) {
        warn(
          el,
          'This sidebar is not a child of `<ui-resizable data-ui="sidebar-layout">`, so it can\'t be a column beside the page. For site navigation that is always a sheet, use `data-ui="sidebar mobile-menu"`.',
          "data-ui",
        );
      }
    }
    let sidebar: T | null = null;
    let items = 0;
    const isRow = ["a", "button", "summary", "label", "span"].includes(tagName(el).toLowerCase());
    let row: T | null = null;
    for (let at = parent(el); at !== null && sidebar === null; at = parent(at)) {
      if (rows.has(at)) row = at;
      if (has(at, "data-tree-slot", "item")) items++;
      if (isSidebar(at)) sidebar = at;
    }
    if (sidebar === null) continue;
    if (has(el, "data-sidebar-slot", "close")) closable.set(sidebar, true);
    if (row !== null) {
      const tag = tagName(el).toLowerCase();
      if (["svg", "img"].includes(tag) && attribute(el, "data-tree-slot") === null) {
        rows.set(row, true);
      }
      continue;
    }
    if (attribute(sidebar, "data-sidebar-collapse") !== "icon" || items !== 1 || !isRow) continue;
    const around = parent(el)!;
    const isItemRow = has(around, "data-tree-slot", "item");
    // the summary of a split row is only its marker
    if (isItemRow || tagName(el).toLowerCase() === "summary") rows.set(el, false);
  }

  for (const [sidebar, closes] of closable) {
    const layout = parent(sidebar);
    if (closes) continue;
    if (!isMenu(sidebar)) {
      if (!isLayout(layout)) continue;
      if (attribute(layout, "data-sidebar-breakpoint") === "none") continue;
    }
    warn(
      sidebar,
      'This sidebar has no close button. On a small screen a screen reader needs one: `<button data-sidebar-slot="close" command="hide-popover" commandfor="…">`.',
      "data-ui",
    );
  }
  // a row beside its <details>, whose summary then needs no icon
  const linked = new Set<T | null>();
  for (const row of rows.keys()) {
    if (tagName(row).toLowerCase() !== "summary") linked.add(parent(row));
  }
  for (const [row, icon] of rows) {
    if (icon) continue;
    const details = parent(row)!;
    if (tagName(row).toLowerCase() === "summary" && linked.has(parent(details))) continue;
    const on = ["href", "type"].find((name) => attribute(row, name) !== null) ?? "id";
    warn(row, "This row has no icon, so it is blank when the sidebar is collapsed to icons.", on);
  }
  return found;
}

/** How {@link auditLightbox} reads an element, in the DOM or in parsed source. */
export type LightboxReader<T> = ResizableReader<T>;

/** Lightbox slots that are gone, with what replaces each. */
const RETIRED_LIGHTBOX_SLOTS: Readonly<Record<string, string>> = {
  dialog: 'Use `data-lightbox-slot="stage"`.',
  gallery: "Remove it: any layout works inside the lightbox.",
  slide:
    'Use `data-lightbox-slot="trigger"` in the page, and `data-lightbox-slot="target"` in the stage.',
  thumbs:
    'Use `data-lightbox-slot="thumbnails"` in the stage, on a carousel\'s `dots` slot with `data-carousel-dots-variant="thumbnails"`.',
  thumb: 'Use `data-carousel-slot="dot"` in the thumbnails.',
  "thumb-content": 'Remove it: put the image in the `data-carousel-slot="dot"` button.',
  "thumbs-prev": 'Remove it, or use `data-carousel-slot="prev"`.',
  "thumbs-next": 'Remove it, or use `data-carousel-slot="next"`.',
};

/**
 * Checks the lightboxes among `elements`, which are in document order: no slot from before the
 * stage, a trigger that can be pressed and has a stage to open, a target id that is in the stage,
 * and a stage with a name. `page` is false for a fragment, whose lightbox may be in another file.
 */
export function auditLightbox<T>(
  elements: readonly T[],
  { tagName, attribute, parent }: LightboxReader<T>,
  page: boolean,
): (Finding & { el: T; rule: "lightbox" })[] {
  const found: (Finding & { el: T; rule: "lightbox" })[] = [];
  const warn = (el: T, message: string, on: string) =>
    found.push({ el, rule: "lightbox", message, attribute: on });
  const tokens = (el: T, name: string) => (attribute(el, name) ?? "").split(/\s+/).filter(Boolean);
  const tag = (el: T) => tagName(el).toLowerCase();
  const SLOT = "data-lightbox-slot";
  const ID = "data-lightbox-target-id";
  const isLightbox = (el: T) =>
    tag(el) === "ui-lightbox" || tokens(el, "data-ui").includes("lightbox");
  const isStage = (el: T) => tag(el) === "dialog" && tokens(el, SLOT).includes("stage");
  const closest = (el: T, test: (el: T) => boolean): T | null => {
    for (let at: T | null = el; at !== null; at = parent(at)) if (test(at)) return at;
    return null;
  };

  /** Each lightbox's stage, with the ids in it; `open` when an id comes from a template. */
  const stages = new Map<T, { ids: Set<string>; open: boolean }>();
  for (const el of elements) {
    if (isStage(el)) {
      const lightbox = closest(el, isLightbox);
      if (lightbox !== null) stages.set(lightbox, { ids: new Set(), open: false });
    }
    const stage = closest(el, isStage);
    const lightbox = stage === null ? null : closest(stage, isLightbox);
    const known = lightbox === null ? undefined : stages.get(lightbox);
    const id = attribute(el, "id");
    // a template expression reads as spaces
    if (known && id !== null) {
      if (/^\S+$/.test(id)) known.ids.add(id);
      else known.open = true;
    }
  }

  for (const el of elements) {
    const slots = tokens(el, SLOT);
    for (const slot of slots) {
      const replacement = Object.hasOwn(RETIRED_LIGHTBOX_SLOTS, slot)
        ? RETIRED_LIGHTBOX_SLOTS[slot]
        : undefined;
      if (replacement) warn(el, `\`${SLOT}="${slot}"\` is gone. ${replacement}`, SLOT);
    }
    if (tokens(el, "data-carousel-slot").includes("thumbs")) {
      warn(
        el,
        '`data-carousel-slot="thumbs"` is gone. Use `data-carousel-slot="dots"` with `data-carousel-dots-variant="thumbnails"`.',
        "data-carousel-slot",
      );
    }
    if (slots.includes("stage")) {
      if (!isStage(el)) {
        warn(
          el,
          "The stage is the `<dialog>` that shows the targets. Remove this slot from anything else.",
          SLOT,
        );
      } else if (!["aria-label", "aria-labelledby", "title"].some((name) => attribute(el, name))) {
        warn(el, "This stage has no name. Give the dialog an `aria-label`.", SLOT);
      }
    }
    if (!slots.includes("trigger")) continue;
    if (tag(el) !== "button" && !(tag(el) === "a" && attribute(el, "href") !== null)) {
      warn(
        el,
        'A keyboard can\'t press this trigger. Use a `<button type="button">`, or an `<a href>`.',
        SLOT,
      );
    }
    const lightbox = closest(el, isLightbox);
    if (lightbox === null) {
      if (page) warn(el, "This trigger is not inside a `<ui-lightbox>`, so it does nothing.", SLOT);
      continue;
    }
    const stage = stages.get(lightbox);
    if (!stage) {
      warn(
        el,
        'This lightbox has no `<dialog data-lightbox-slot="stage">`, so the trigger does nothing.',
        SLOT,
      );
      continue;
    }
    const id = attribute(el, ID);
    if (id && /^\S+$/.test(id) && !stage.open && !stage.ids.has(id)) {
      warn(el, `Nothing in the stage has \`id="${id}"\`, so the trigger shows its own image.`, ID);
    }
  }
  return found;
}

/** How {@link auditMenu} reads an element, in the DOM or in parsed source. */
export type MenuReader<T> = ResizableReader<T>;

/**
 * Checks the menus among `elements`, which are in document order: a context menu's triggers have a
 * panel to open, its list has a name, and a menu of actions holds nothing its keys can't reach.
 */
export function auditMenu<T>(
  elements: readonly T[],
  { tagName, attribute, parent }: MenuReader<T>,
): (Finding & { el: T; rule: "menu" })[] {
  const found: (Finding & { el: T; rule: "menu" })[] = [];
  const warn = (el: T, message: string, on: string) =>
    found.push({ el, rule: "menu", message, attribute: on });
  const tokens = (el: T, name: string) => (attribute(el, name) ?? "").split(/\s+/);
  const tag = (el: T) => tagName(el).toLowerCase();
  const closest = (el: T, matches: (node: T) => boolean): T | null => {
    for (let at = parent(el); at !== null; at = parent(at)) if (matches(at)) return at;
    return null;
  };
  const isContext = (el: T) =>
    tag(el) === "ui-context-menu" || tokens(el, "data-ui").includes("context-menu");
  const isMenu = (el: T) =>
    isContext(el) || tag(el) === "ui-menu" || tokens(el, "data-ui").includes("menu");
  const isPanel = (el: T) => tokens(el, "data-menu-slot").includes("popover");
  /** Whether a panel follows the ARIA menu contract, which a submenu takes from the menu around it. */
  const holdsActions = (panel: T): boolean => {
    const root = parent(panel);
    if (root === null || !isMenu(root)) return false;
    const outer = closest(root, isPanel);
    if (outer !== null) return holdsActions(outer);
    return isContext(root) || attribute(root, "data-menu-pattern") === "actions";
  };

  /** Each context menu's panel, with whether its list turned up, and named. */
  const panels = new Map<T, { root: T; list: T | null }>();
  for (const el of elements) {
    const root = parent(el);
    if (isPanel(el) && root !== null && isContext(root)) panels.set(el, { root, list: null });
    if (!["menu", "ul"].includes(tag(el))) continue;
    const panel = closest(el, isPanel);
    const known = panel === null ? undefined : panels.get(panel);
    if (known) known.list ??= el;
  }
  for (const [panel, { list }] of panels) {
    if (list === null || ["aria-label", "aria-labelledby"].some((name) => attribute(list, name))) {
      continue;
    }
    warn(
      panel,
      'The list in this context menu has no name. Say what the actions are for: `<menu aria-label="File actions">`.',
      "data-menu-slot",
    );
  }

  const withPanel = new Set([...panels.values()].map(({ root }) => root));
  const told = new Set<T>();
  for (const el of elements) {
    if (tokens(el, "data-context-menu-slot").includes("trigger")) {
      const root = closest(el, isContext);
      if (root !== null && !withPanel.has(root) && !told.has(root)) {
        told.add(root);
        warn(
          el,
          'This context menu has no panel, so the trigger opens nothing. Put `<div data-menu-slot="popover" popover="auto">` directly in `<ui-context-menu>`.',
          "data-context-menu-slot",
        );
      }
    }
    const type = (attribute(el, "type") ?? "text").toLowerCase();
    const isField =
      ["select", "textarea", "summary"].includes(tag(el)) ||
      (tag(el) === "input" && !["checkbox", "radio", "hidden"].includes(type));
    if (!isField) continue;
    const panel = closest(el, isPanel);
    if (panel === null || !holdsActions(panel)) continue;
    warn(
      el,
      "The arrow keys of a menu of actions skip this. It takes links, buttons, checkboxes, and radios; put anything else in a popover or a dialog.",
      "type",
    );
  }
  return found;
}
