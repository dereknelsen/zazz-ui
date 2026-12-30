/**
 * @fileoverview One line per audit rule: ESLint's rule docs and the editor's
 * diagnostic code descriptions.
 */

import type { RuleId } from "@zazz-ui/core/primitives/debug/audit-core.ts";

export const RULE_DESCRIPTIONS: Record<RuleId, string> = {
  "unknown-utility": "A `--name` in `style` that is not a Zazz utility.",
  "pseudo-form":
    "A `--before-*`/`--after-*` form the utility lacks, or a pseudo-only utility used bare.",
  "group-needs-state": "A `--group-*` utility without a state tier.",
  "border-value": "A border shorthand value that is not one color, number, or length.",
  "not-integer": "A non-integer value on an integer utility (grid tracks, spans, line clamp).",
  "tier-unsupported": "A breakpoint or state tier the utility does not take.",
  "tier-without-base": "A tier override with no base utility to override.",
  "dual-value":
    "A value that is neither a scale number, a length, nor one of the utility's keywords.",
  "hook-number":
    "A scale number on a `--ui-*` hook that holds a length: only utilities take numbers.",
  "keyword-number": "A number on a keyword-only utility.",
  "raw-shadows-utility": "A raw CSS declaration that shadows a utility on the same element.",
  "flattens-state": "A base utility that flattens a state the primitive's hook covers.",
  "scroll-state":
    "A `--stuck-state` that is not a side or has a tier, a `--*--stuck` on the sticky container itself, or a `--group-*--stuck` form.",
  "font-weight-name":
    "A standard weight name (`medium`, `semibold`) on `--font-weight`, which only takes numbers, `normal`, `bold`, and the `heading` / `body` / `strong` keywords.",
  "gradient-incomplete":
    "A gradient type without `--bg-stops`, stops without a type, or more than one type; or `--mask-linear` and `--mask-stops` without each other.",
  "whitespace-before-colon":
    "Whitespace between a utility name and its colon, which the gates cannot match.",
  "whitespace-after-colon":
    "A keyword, a token by name, or a `--display` shorthand without exactly one space after the colon (`--w:auto`), which its gate cannot match.",
  "attribute-outside-identity": "A `data-<name>-*` attribute on an element outside that identity.",
  "field-id-or-name":
    "An `<input>`, `<select>`, or `<textarea>` with neither `id` nor `name`, which Chrome reports as an issue.",
  "retired-token": "A `data-ui` token that is gone, with what replaces it.",
  "font-role": "A `data-font` value that is not exactly one typography role the kit styles.",
  persist: "`data-navigation-persist` that cannot work as written.",
  resizable:
    "A `<ui-resizable>` with a handle that has no name or holds a button, a saved panel with no `id`, a persist id used twice, or no panel to take the space left over.",
  sidebar:
    "A sidebar that is no popover, has no name or no close button, is outside its layout, or has a row with no icon where it collapses to icons. Also a mobile menu in a layout, or still written as a dialog.",
  lightbox:
    "A lightbox with a slot from before the stage, a trigger that can't be pressed or has no stage, a target id that is not in the stage, or a stage with no name.",
  menu: "A context menu with no panel or no name, or a menu of actions with something in it that its arrow keys skip.",
};

export const STYLE_FORMAT_DESCRIPTION =
  "Style utilities in cascade order (family, then emission order, tiers after their base), one per line as `name: value`.";
