"use strict";

/**
 * @fileoverview Pure planning: manifest facts → the file lists to vendor.
 * @description Maps the kit's inventory to concrete `src/`-relative paths per
 * the recorded language (`.js` ships with its `.d.ts`; `--ts` swaps to the
 * TypeScript source and adds the kit's ambient `globals.d.ts`). Manifest v1
 * exports no base inventory, so the v1 list lives here, pinned to the
 * manifest version the CLI declares support for; newer kits that export
 * `BASE_CSS_*`/`CORE_RUNTIME` take precedence, and `CORE_POLYFILLS` (none in
 * v1) vendor with the runtime.
 */

import type { KitManifest, PrimitiveEntry, RuntimeFallback, RuntimePolyfill } from "./kit.ts";

/** The v1 base stylesheet inventory (kit `src/index.css` cascade shell). */
const V1_BASE_CSS_PRE = [
  "base/_layers.css",
  "base/_variables.css",
  "base/_reset.css",
  "base/_typography.css",
  "base/_view-transitions.css",
];
const V1_BASE_CSS_POST = ["base/_utilities.css", "base/_layout.css"];

/** The v1 core runtime — always vendored, never a per-primitive dependency. */
const V1_CORE_RUNTIME = [
  "base/utils.js",
  "base/signals.js",
  "base/zazz-element.js",
  "base/dialog-lifecycle.js",
];

/** CSS-gated polyfills the entry loads where a feature is missing; none before the kit exports them. */
export function corePolyfills(manifest: KitManifest): RuntimePolyfill[] {
  return manifest.corePolyfills ?? [];
}

/** Document-gated fallbacks the entry loads where the page needs them (the CSP fallback); none before 0.6.3. */
export function coreFallbacks(manifest: KitManifest): RuntimeFallback[] {
  return manifest.coreFallbacks ?? [];
}

/** The entry files the CLI writes itself; the kit's files of the same names are its own entries. */
export const GENERATED: ReadonlySet<string> = new Set([
  "index.css",
  "index.js",
  "index.ts",
  "head.html",
]);

export type Language = "js" | "ts";

/** Base stylesheets split around the primitives: pre loads first, post is the override layer. */
export function baseCssSplit(manifest: KitManifest): { pre: string[]; post: string[] } {
  return {
    pre: manifest.baseCssPre ?? V1_BASE_CSS_PRE,
    post: manifest.baseCssPost ?? V1_BASE_CSS_POST,
  };
}

export function baseCss(manifest: KitManifest): string[] {
  const { pre, post } = baseCssSplit(manifest);
  return [...pre, ...post];
}

/**
 * Base stylesheets `manifest` loads that a project hasn't vendored. Primitives at that version may
 * read tokens from them (a missing `--icon-*` paints a solid square), so commands that leave the
 * base behind say so.
 */
export function missingBaseCss(manifest: KitManifest, vendored: Record<string, string>): string[] {
  return baseCss(manifest).filter((file) => !(file in vendored));
}

export function coreRuntime(manifest: KitManifest): string[] {
  return manifest.coreRuntime ?? V1_CORE_RUNTIME;
}

/** Maps an emitted `.js` path to what the language actually vendors. */
export function scriptVariants(jsPath: string, language: Language): string[] {
  if (language === "ts") return [jsPath.replace(/\.js$/, ".ts")];
  return [jsPath, jsPath.replace(/\.js$/, ".d.ts")];
}

/**
 * Everything `init` vendors: base css, the definitions' data files, the core
 * runtime, its polyfills, and its fallbacks, per language. TypeScript also gets
 * the ambient `globals.d.ts` the sources type-check against (the emitted
 * `.d.ts` files don't need it).
 */
export function baseFiles(manifest: KitManifest, language: Language): string[] {
  return [
    ...(language === "ts" ? ["globals.d.ts"] : []),
    ...baseCss(manifest),
    ...(manifest.baseData ?? []),
    ...[
      ...coreRuntime(manifest),
      ...corePolyfills(manifest).map((polyfill) => polyfill.file),
      ...coreFallbacks(manifest).flatMap((fallback) => [fallback.file, ...fallback.requires]),
    ].flatMap((jsPath) => scriptVariants(jsPath, language)),
  ];
}

/** Whether a project vendored a primitive's optional font, from its recorded files. */
export function hasFont(
  entry: PrimitiveEntry | undefined,
  recorded: Record<string, string> | undefined,
): boolean {
  return entry?.font?.some((file) => recorded !== undefined && file in recorded) ?? false;
}

/** The stylesheets the entry imports for a primitive: its own, then its font's when vendored. */
export function entryCss(entry: PrimitiveEntry | undefined, options: { font: boolean }): string[] {
  if (!entry) return [];
  const font = options.font ? (entry.font ?? []) : [];
  return [...entry.css, ...font.filter((file) => file.endsWith(".css"))];
}

/** Everything `add` vendors for one primitive (dependencies resolved by the caller). */
export function primitiveFiles(
  entry: PrimitiveEntry,
  language: Language,
  options: { examples: boolean; font?: boolean },
): string[] {
  return [
    ...entry.css,
    ...entry.js.flatMap((jsPath) => scriptVariants(jsPath, language)),
    ...(entry.data ? [entry.data] : []),
    ...(options.examples ? entry.examples : []),
    ...(options.font === true ? (entry.font ?? []) : []),
  ];
}

/** Base scripts a set of primitives requires (per language), deduped in order. */
export function baseScriptFiles(entries: PrimitiveEntry[], language: Language): string[] {
  const seen = new Set<string>();
  const files: string[] = [];
  for (const entry of entries) {
    for (const jsPath of entry.base) {
      if (seen.has(jsPath)) continue;
      seen.add(jsPath);
      files.push(...scriptVariants(jsPath, language));
    }
  }
  return files;
}
