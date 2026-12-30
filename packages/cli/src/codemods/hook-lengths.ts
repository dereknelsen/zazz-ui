"use strict";

/**
 * @fileoverview The `hook-lengths` codemod's source transform.
 * @description Primitive hooks stopped taking scale numbers: only utilities do.
 * `--ui-button-px: 2` is `--ui-button-px: var(--space-xs)`. This rewrites a
 * number on a length hook wherever it is written out: a declaration (a `style`
 * attribute, a stylesheet, a string of either), a quoted property in an object
 * literal, and `setProperty`. A value built by a template or script it leaves
 * as written and lists. Pure text in, text out; the command
 * (`commands/codemod.ts`) owns the files.
 */

import type { Review, Rewrite } from "./data-font.ts";

/** What the kit's hook names start with, so a project's own `--ui-*` property is left alone. */
const OWNERS = (
  "accordion alert-dialog autocomplete avatar badge button button-group callout card carousel " +
  "checkbox codearea color-picker combobox command context-menu dialog drawer embed field input input-group kbd lightbox list " +
  "menu meter mobile-menu multiselect navigation-menu number-input option otp password-group popover " +
  "progress prose radio rating resizable rich-text scroll-fade segmented-control select sheet sidebar " +
  "slider stepper switch table tabs textarea timeline toaster toggle toggle-group tooltip tree"
)
  .split(" ")
  .join("|");
/** A hook that holds a length, in any state; the excluded sizes hold a font size, a count, and a layout name. */
const HOOK = `--ui-(?:${OWNERS})(?:-[\\w-]*?)?-(?:[pm][xytblr]?|gap(?:-[xy])?|inset|(?:min-|max-)?[wh]|(?<!(?:font|tab|mobile)-)size|radius)(?:--[\\w-]+)?(?![\\w-])`;
const NUMBER = String.raw`-?(?:\d+\.?\d*|\.\d+)`;
const QUOTE = String.raw`\\?["'\x60]`;

/** `--ui-button-px: 2`, ended by whatever can close a declaration in CSS, an attribute, or a string. */
const DECLARATION = new RegExp(
  String.raw`(?<![\w-])(${HOOK})(\s*:\s*)(${NUMBER})(?=\s*(?:!\s*important\s*)?(?:[;}"'\x60<]|\\["'nr]|\*/|\r?\n|$))`,
  "g",
);
/** `"--ui-button-px": 2`, `"--ui-button-px": "2"`, and `setProperty("--ui-button-px", "2")`. */
const PROPERTY = new RegExp(
  String.raw`(${QUOTE})(${HOOK})\1(\s*[:,]\s*)(?:(${QUOTE})(${NUMBER})\4|(${NUMBER})(?=\s*(?:[,})]|\r?\n|$)))`,
  "g",
);

const UNIT = String.raw`(?:px|r?em|%|[a-z]*v[a-z]+|ch|ex|lh|rlh|cq[a-z]+)\b`;
const TEMPLATE = String.raw`(?:\$\{[^}\n]*\}|\{\{[^\n]*?\}\}|\{%[^\n]*?%\}|<%[^\n]*?%>|<\?[^\n]*?\?>|#\{[^}\n]*\}|\{(?!\{)[^}\n]*\}|@[\w(])`;
/** A value a template or script builds: it may come out as a number, and only the author knows. */
const LEFTOVERS = [
  new RegExp(String.raw`(?<![\w-])${HOOK}\s*:\s*${TEMPLATE}(?!${UNIT})`, "g"),
  new RegExp(
    String.raw`(${QUOTE})${HOOK}\1\s*[:,]\s*(?:[A-Za-z_$(]|${QUOTE}${TEMPLATE}(?!${UNIT}))`,
    "g",
  ),
  // Svelte's style directive
  new RegExp(String.raw`\bstyle:${HOOK}\s*=\s*(?:\{|["']?${NUMBER}(?=["'\s/>]))`, "g"),
];

/** The tokens that sit on each scale, by step. */
const SPACE: Record<string, string> = {
  1: "2xs",
  2: "xs",
  4: "sm",
  6: "md",
  11: "lg",
  24: "xl",
  40: "2xl",
};
const RADIUS: Record<string, string> = {
  0.5: "2xs",
  1: "xs",
  1.5: "sm",
  2.5: "md",
  4.5: "lg",
  7: "xl",
  10: "2xl",
};

/** The length a scale number stood for, or nothing for zero, which is one already. */
function lengthOf(hook: string, number: string): string | undefined {
  if (Number(number) === 0) return undefined;
  const step = String(Number(number));
  const radius = /-radius(?:--|$)/.test(hook);
  const token = (radius ? RADIUS : SPACE)[step];
  if (token) return `var(--${radius ? "radius" : "space"}-${token})`;
  return `calc(var(--spacing) * ${step}${radius ? " * var(--radius-coefficient)" : ""})`;
}

/** Rewrites scale numbers on length hooks as lengths; lists the values it can't read. */
export function rewriteHookLengths(source: string): Rewrite {
  let count = 0;
  const output = source
    .replace(DECLARATION, (whole, hook: string, colon: string, number: string) => {
      const length = lengthOf(hook, number);
      if (!length) return whole;
      count += 1;
      return `${hook}${colon}${length}`;
    })
    .replace(
      PROPERTY,
      (
        whole,
        quote: string,
        hook: string,
        separator: string,
        valueQuote: string | undefined,
        quoted: string | undefined,
        bare: string | undefined,
      ) => {
        const length = lengthOf(hook, (quoted ?? bare)!);
        if (!length) return whole;
        count += 1;
        const q = valueQuote ?? quote;
        return `${quote}${hook}${quote}${separator}${q}${length}${q}`;
      },
    );
  const lines = output.split("\n");
  const flagged = new Set<number>();
  for (const pattern of LEFTOVERS) {
    for (const match of output.matchAll(pattern)) {
      flagged.add(output.slice(0, match.index).split("\n").length);
    }
  }
  const review: Review[] = [...flagged]
    .sort((a, b) => a - b)
    .map((line) => ({ line, text: lines[line - 1]!.trim() }));
  return { output, count, review };
}
