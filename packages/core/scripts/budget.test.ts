/**
 * @fileoverview Budget: the generated utilities layer's selector inventory and
 * its Brotli size. The numbers print so the changelog can quote them. The
 * Brotli assertion is a ratchet so the layer cannot quietly grow.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { BASE_CSS_POST, BASE_CSS_PRE } from "../src/manifest.ts";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "../src");
const GENERATED = [...BASE_CSS_PRE, ...BASE_CSS_POST].filter((path) =>
  /^base\/_(breakpoints|properties|utilities-|defaults)/.test(path),
);

function read(path: string): string {
  return readFileSync(join(SRC, path), "utf8");
}

function brotli(text: string): number {
  return brotliCompressSync(Buffer.from(text), {
    params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY },
  }).length;
}

// Reading, parsing, and Brotli-compressing ~470 KB take several seconds while the whole suite runs.
describe("utilities layer budget", { timeout: 20_000 }, () => {
  const files = GENERATED.map((path) => [path, read(path)] as const);
  const all = files.map(([, css]) => css).join("\n");

  it("claim 14: reports the [style*=] selector inventory", () => {
    const rules = [...all.matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1]!)
      .filter((p) => !p.trim().startsWith("@"));
    const gated = rules.filter((prelude) => prelude.includes("[style*=")).length;
    const substrings = (all.match(/\[style\*=/g) ?? []).length;
    const registrations = (all.match(/@property /g) ?? []).length;
    console.log(
      `utilities layer: ${files.length} files, ${rules.length} rules, ${gated} gated on [style*=], ${substrings} [style*=] substrings, ${registrations} @property registrations`,
    );
    expect(gated).toBeGreaterThan(0);
  });

  it("claim 16 (ratchet): the layer stays under 1,425 [style*=] substrings", () => {
    // Style recalc cost is the substring count, not the byte count: every
    // [style*=] rule is tested on every element with a style attribute, and each
    // test scans the whole attribute (Blink's rolling-hash find, ~0.3 µs per
    // 100 characters). Measured 2026-10-06 in Chromium, 2,300 elements with
    // 190-character style attributes: 1,322 substrings cost 1.56 s of initial
    // style; emptying every rule body changed nothing; the registrations cost
    // nothing. A per-utility setter design (one rule per utility per tier,
    // 2,177 substrings) measured +68 % while saving 6.3 KB, so bytes are never
    // bought with substrings. 1,307 after the stuck setter rewrite; 1,141 without
    // the per-side border longhands, gradient tiers, and the rarely used keywords.
    // 1,249 at 0.6.2; 1,273 with padding and --bg on the no-base allowlist (+2 % initial
    // style, inside the run-to-run spread); 1,287 with the anchor utilities; 1,294 with --position-area; 1,262 once the tier-only rules moved to `@layer defaults` (ADR-0017) and stopped matching the base; 1,300 with the shorthand-tier rules (`--p: 4; --px--md: 1`, and per breakpoint for `--basis` / `--shrink` under `--flex`); 1,324 with --filter, --backdrop-filter, and --mix-blend; 1,316 with --radius, --elevation, and the `none` / `full` aliases, less the --shadow size words. 1,334 with `auto` on --top and --bottom; 1,376 with `auto` on all four side insets, and the limit raised to 1,400 (2026-10-18; the axis and --inset shorthands with it too measured 1,439). A no-space twin for every exact-value gate (`--w:auto`) measured
    // 2026-10-13 at 1,632 substrings and +20 % initial style (1.94 s to 2.33 s), and was dropped.
    const substrings = (all.match(/\[style\*=/g) ?? []).length;
    // 1,424 with --text-wrap: truncate as exact-value rules at every tier, and the limit raised
    // to 1,425 (2026-11-06): a var-based overflow would wipe a primitive's, and only literal rules
    // apply under a blocked style attribute. Measured +2.3 % initial style on a 24k-element page.
    // 1,432 with --mask-linear / --mask-stops, the `var(--radius-full)` round gate, and
    // --pointer-events breakpoint tiers (2026-11-10; not re-measured, +0.5 %).
    // 1,437 with the `--display: grid` / `inline-grid` place-content default, which skips a
    // pile and `--place-items` / `--items` (2026-11-11; one defaults-layer rule).
    // 1,406 with --bg-clip, once a tier-less utility's resolver rides its base rule's gate
    // (2026-11-12; 13 utilities, two substrings each), and the limit lowered to match.
    // 1,393 without the tiers that had no use (2026-11-13): breakpoints on --isolation,
    // --font-family, --font-style, and --container-name, and the group gate on --shadow-angle;
    // the limit lowered again. 1,383 with --scroll-m and --scroll-p (2026-12-03; shorthands only,
    // no sides or `auto`, which would cost ~16 substrings each). 1,387 with --checked-hover and
    // --checked-active (2026-12-29): a setter and a `--bg: none` rule each, and no group form.
    expect(substrings).toBeLessThanOrEqual(1393);
  });

  it("claim 15 (ratchet): the generated layer stays under 27.5 KB with Brotli", () => {
    const raw = Buffer.byteLength(all);
    const compressed = brotli(all);
    console.log(`utilities layer bytes: raw ${raw}, brotli ${compressed}`);
    // 13.2 KB at the 0.5 cut; 15.0 KB with the no-base allowlist and the border shorthand;
    // 15.8 KB with per-tier keyword rules and grid placement; 16.7 KB with gradients;
    // 17.1 KB with primitive-only no-base exclusions; 18.4 KB with the stuck state; 17.6 KB with five ch breakpoints; 18.7 KB with shadow and weight keywords and display shorthands; 19.4 KB with breakpoint tiers on color;
    // 19.2 KB after the size audit (short generated comments, the stuck setter without ancestor gates);
    // 16.7 KB without the per-side border longhands, tier-less gradients, and keyword rules only on --w --h --min-w --max-w and subgrid.
    // Floor: the 2,848 distinct custom property names alone compress to 5.3 KB, and every
    // registration or setter line is ~2 B of Brotli beyond its name; see CHANGELOG 0.5.0 "Budget".
    // 20.6 KB at 0.6.2: rem breakpoints, --focus-ring, --shadow-angle, --transition-duration and -delay, breakpoint tiers on the rings.
    // 21.2 KB with --anchor-name and --position-anchor (states and breakpoints, for editor chrome); 21.4 KB with --position-area;
    // 21.6 KB with _defaults.css counted, its rules no longer carrying the primitive list (ADR-0017).
    // 22.0 KB with --filter, --backdrop-filter, and --mix-blend (states, tier-only, pseudo).
    // 23.2 KB with --radius (states and breakpoints, four side utilities) and --elevation (a filter
    // composite), less the --shadow size words: the shadow tokens moved to the generated _shadows.css.
    // 23.1 KB with --elevation in the box-shadow composite (the filter composite and --filter's
    // `none` alias gone) and a spread term on every shadow layer.
    // 24.2 KB with state tiers on --z; 24.7 KB with --space-x and --space-y (states and breakpoints).
    // 25.9 KB with --sr, --animation, --text-wrap states, --divide, and --container (the switches
    // these replaced were never counted here: _switches.css alone was 0.4 KB of this).
    // 26.2 KB (0.10.1): the switch sets `position` for its touch hit area, so `input[role="switch"]`
    // joins the --position tier-only exclusions; limit raised to 27 KB.
    // 25.9 KB without the tiers that had no use (2026-11-13): the breakpoints above, states on
    // --shadow-angle, and --starting on twelve utilities where an entry value has no use; limit 26.5 KB.
    // 27.2 KB with --checked-hover and --checked-active on the color and effects families
    // (2026-12-29; 26.2 KB before): almost all of it is the names of 30 utilities in two tiers,
    // since the pair has no group form and costs four substrings. Limit raised to 27.5 KB.
    expect(compressed).toBeLessThan(27.5 * 1024);
  });
});
