"use strict";

/**
 * @fileoverview The kit engine: npm tarball → validated, importable kit.
 * @description Resolves a `@zazz-ui/core` spec through pacote (npm-identical
 * semver/dist-tag resolution, SSRI verification, offline-capable caching),
 * unpacks the tarball with the CLI's own `tar` into a version-keyed cache directory, then imports the
 * kit's own compiled `src/manifest.js` and `src/head.js` straight out of the
 * extract — the manifest in the tarball is the registry, and the
 * kit's own `buildHead`/`resolveClosure` run rather than reimplementations.
 * `MANIFEST_VERSION` gates everything: a kit newer than this CLI understands
 * fails with "upgrade the CLI", never a parse error.
 */

import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pacote from "pacote";
import { extract } from "tar";
import { type Brand, brandKit } from "./brand.ts";
import { ZazzError, kitTooNew, kitTooOld, offlineMiss } from "./errors.ts";
import type { FetchOptions } from "./npmrc.ts";

/** The one package the CLI vendors from. */
export const KIT_PACKAGE = "@zazz-ui/core";

/** Inclusive range of kit manifest versions this CLI understands. */
const SUPPORTED_MANIFEST = { min: 1, max: 2 };

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** One primitive's distribution facts (mirror of the kit's `PrimitiveEntry`). */
export interface PrimitiveEntry {
  css: string[];
  js: string[];
  base: string[];
  primitives: string[];
  bare: string[];
  examples: string[];
  /** Its generated data file (hooks, attributes, slots); absent in kits that predate them. */
  data?: string;
  /** An optional font it can use (stylesheet, font files, licenses); only `add --font` vendors it. */
  font?: string[];
}

/** A runtime polyfill the entry loads only where `CSS.supports(property, value)` is false. */
export interface RuntimePolyfill {
  file: string;
  supports: [property: string, value: string];
}

/** The document checks this CLI can write into the entry; a fallback with another gate is skipped. */
export const FALLBACK_GATES = ["blocked-inline-styles"] as const;
export type FallbackGate = (typeof FALLBACK_GATES)[number];

/** A runtime fallback the entry loads only when a document check (`gate`) says the page needs it. */
export interface RuntimeFallback {
  file: string;
  /** Scripts it imports, vendored with it. */
  requires: string[];
  gate: FallbackGate;
}

/** The validated slice of the kit's manifest module the CLI consumes. */
export interface KitManifest {
  manifestVersion: number;
  primitives: Record<string, PrimitiveEntry>;
  cssCascadeOrder: string[];
  /** The kit's own closure resolver, imported — not reimplemented. */
  resolveClosure(names: string[]): string[];
  /** Base stylesheets before the primitives, when the kit exports them. */
  baseCssPre?: string[];
  /** Base stylesheets after the primitives (the override layer), when exported. */
  baseCssPost?: string[];
  /** Data files of the definitions (data-only folders under `primitives/`), when the kit exports them. */
  baseData?: string[];
  /** Core runtime scripts, when the kit exports them. */
  coreRuntime?: string[];
  /** CSS-gated runtime polyfills, when the kit exports them. */
  corePolyfills?: RuntimePolyfill[];
  /** Document-gated runtime fallbacks this CLI knows the gate of, when the kit exports them. */
  coreFallbacks?: RuntimeFallback[];
}

/** A resolved, extracted, validated kit at one exact version. */
export interface ResolvedKit {
  version: string;
  /** SSRI of the tarball ("" for local file: specs without one). */
  integrity: string;
  /** Root of the extracted package (contains package.json, src/, dist/). */
  extractDir: string;
  manifest: KitManifest;
  /** The name this project gives the kit, when not its own; paths and contents are renamed. */
  brand?: Brand;
  /** The tarball's own head builder (`src/head.js` → `buildHead`). */
  buildHead(options: Record<string, unknown>): string;
  /** Pristine bytes of a `src/`-relative file (e.g. "base/utils.js"). */
  readFile(srcRelPath: string): Promise<Buffer>;
  has(srcRelPath: string): boolean;
}

/**
 * @description Turns a user-facing version argument into a full pacote spec.
 * The `ZAZZ_UI_KIT` environment variable overrides the whole spec (e2e tests
 * point it at a `file:…tgz`); otherwise `@zazz-ui/core@<version>`. An
 * override may contain `{version}`, substituted per request — the seam the
 * update/diff e2e uses to serve different fixture tarballs per version.
 */
export function kitSpec(version: string): string {
  const override = process.env.ZAZZ_UI_KIT;
  if (override !== undefined) return override.replaceAll("{version}", version);
  return `${KIT_PACKAGE}@${version}`;
}

function isFileSpec(spec: string): boolean {
  return spec.startsWith("file:") || spec.endsWith(".tgz") || spec.startsWith("/");
}

/**
 * @description Resolves a spec to an exact version, extracts the tarball
 * (cache-keyed by version for registry specs; fresh temp dir for file specs,
 * which can change between builds), and loads + validates the kit modules.
 *
 * @param spec - Anything pacote accepts: `@zazz-ui/core@0.5.0`, `…@latest`,
 * a range, or a `file:` tarball.
 * @param fetch - Flattened npm/pacote options from `loadFetchOptions`.
 * @param brand - The project's name for the kit (`zazz.json`), applied to everything it reads.
 */
export async function resolveKit(
  spec: string,
  fetch: FetchOptions,
  brand?: Brand,
): Promise<ResolvedKit> {
  const fileSpec = isFileSpec(spec);
  // Exact published versions are immutable — a stale cache entry is correct
  // by definition. Tags and ranges re-resolve against the registry.
  const exact = !fileSpec && EXACT_VERSION.test(spec.slice(KIT_PACKAGE.length + 1));
  let options: FetchOptions = { ...fetch, preferOffline: exact || fetch.offline === true };

  let manifest: { version: string; dist?: { integrity?: string }; _integrity?: string };
  try {
    manifest = (await pacote.manifest(spec, options)) as typeof manifest;
  } catch (error) {
    if (fetch.offline || fetch.preferOffline) throw offlineMiss(spec);
    if (!exact) throw new ZazzError(`could not resolve ${spec}: ${(error as Error).message}`);
    // The version list pacote cached may predate this release, and preferOffline
    // never revalidates it, so a version published since then looks missing.
    // Ask the registry once (the tarball's lookup below goes online too).
    options = { ...fetch, preferOffline: false, preferOnline: true };
    try {
      manifest = (await pacote.manifest(spec, options)) as typeof manifest;
    } catch (retry) {
      throw new ZazzError(`could not resolve ${spec}: ${(retry as Error).message}`);
    }
  }

  const version = manifest.version;
  const integrity = manifest.dist?.integrity ?? manifest._integrity ?? "";
  const extractDir = fileSpec
    ? await extractFresh(spec, options)
    : await extractCached(version, options);

  return brandKit(await loadKitFromDir(extractDir, { version, integrity }), brand);
}

/**
 * @description Fetches a tarball through pacote, which checks its integrity,
 * and unpacks it into `dir`. Not `pacote.extract()`: that unpacks with tar 7,
 * whose advisories are fixed only in 8, and pacote can't run on 8. `strict`
 * fails on an entry tar would skip, so a partial kit is never cached.
 */
async function unpack(spec: string, dir: string, options: FetchOptions): Promise<void> {
  await extract({
    input: await pacote.tarball(spec, options),
    cwd: dir,
    strip: 1, // npm tarballs root their contents at "package/"
    strict: true,
    noMtime: true,
    preserveOwner: false,
    filter: (_path, entry) => !("type" in entry && String(entry.type).endsWith("Link")),
  });
}

/** Registry tarballs are immutable → extract once per version, reuse forever. */
async function extractCached(version: string, options: FetchOptions): Promise<string> {
  const dir = path.join(options.cache, "extract", KIT_PACKAGE, version);
  if (existsSync(path.join(dir, "package.json"))) return dir;

  // Extract into a sibling temp dir, then rename: a half-extracted tree never
  // gets the final name, and concurrent runs race harmlessly.
  await mkdir(path.dirname(dir), { recursive: true });
  const tmp = await mkdtemp(`${dir}.tmp-`);
  try {
    await unpack(`${KIT_PACKAGE}@${version}`, tmp, options);
    await rename(tmp, dir);
  } catch (error) {
    await rm(tmp, { recursive: true, force: true });
    // Another process may have won the rename race; that extract is as good.
    if (existsSync(path.join(dir, "package.json"))) return dir;
    throw error;
  }
  return dir;
}

/** file: tarballs can change between builds → always extract fresh. */
async function extractFresh(spec: string, options: FetchOptions): Promise<string> {
  const base = path.join(options.cache, "extract", "local");
  await mkdir(base, { recursive: true });
  const dir = await mkdtemp(path.join(base, "kit-"));
  await unpack(spec, dir, options);
  return dir;
}

/**
 * @description Imports and validates the kit modules from an extracted
 * package directory. Exported separately from `resolveKit` so the gating
 * logic is testable against plain fixture directories, no tarball involved.
 */
export async function loadKitFromDir(
  extractDir: string,
  meta: { version: string; integrity: string },
): Promise<ResolvedKit> {
  const srcDir = path.join(extractDir, "src");

  let manifestModule: Record<string, unknown>;
  let headModule: Record<string, unknown>;
  try {
    // The compiled kit modules are dependency-free ESM (manifest.js imports
    // nothing; head.js imports only ./manifest.js), so Node loads them
    // straight from the extract. pathToFileURL keeps Windows paths valid.
    manifestModule = (await import(pathToFileURL(path.join(srcDir, "manifest.js")).href)) as Record<
      string,
      unknown
    >;
    headModule = (await import(pathToFileURL(path.join(srcDir, "head.js")).href)) as Record<
      string,
      unknown
    >;
  } catch (error) {
    throw kitTooNew(meta.version, `its modules could not load: ${(error as Error).message}`);
  }

  const manifestVersion = manifestModule.MANIFEST_VERSION;
  if (typeof manifestVersion !== "number" || !Number.isInteger(manifestVersion)) {
    throw kitTooNew(meta.version, "it declares no manifest version");
  }
  if (manifestVersion > SUPPORTED_MANIFEST.max) {
    throw kitTooNew(
      meta.version,
      `manifest v${manifestVersion} > supported v${SUPPORTED_MANIFEST.max}`,
    );
  }
  if (manifestVersion < SUPPORTED_MANIFEST.min) {
    throw kitTooOld(
      meta.version,
      `manifest v${manifestVersion} < supported v${SUPPORTED_MANIFEST.min}`,
    );
  }

  const primitives = manifestModule.PRIMITIVES;
  const cascade = manifestModule.CSS_CASCADE_ORDER;
  const resolveClosure = manifestModule.resolveClosure;
  const buildHead = headModule.buildHead;
  if (
    typeof primitives !== "object" ||
    primitives === null ||
    !Array.isArray(cascade) ||
    typeof resolveClosure !== "function" ||
    typeof buildHead !== "function"
  ) {
    throw kitTooNew(meta.version, "its manifest shape is unrecognized");
  }

  // Kits newer than manifest v1 may export their base inventory; v1 kits
  // don't, and plan.ts falls back to the v1 list pinned to that version.
  // These exports are additive within a manifest version: absent means the
  // fallback (or, for polyfills, none).
  const baseCssPre = manifestModule.BASE_CSS_PRE;
  const baseCssPost = manifestModule.BASE_CSS_POST;
  const baseData = manifestModule.BASE_DATA;
  const coreRuntime = manifestModule.CORE_RUNTIME;
  const corePolyfills = manifestModule.CORE_POLYFILLS;
  // a fallback whose gate this CLI does not know is left out, not an error: the
  // page's own index.js (npm, CDN) still loads it, and a newer CLI will vendor it
  const coreFallbacks = Array.isArray(manifestModule.CORE_FALLBACKS)
    ? manifestModule.CORE_FALLBACKS.filter(isRuntimeFallback)
    : [];

  return {
    version: meta.version,
    integrity: meta.integrity,
    extractDir,
    manifest: {
      manifestVersion,
      primitives: primitives as Record<string, PrimitiveEntry>,
      cssCascadeOrder: cascade as string[],
      resolveClosure: resolveClosure as (names: string[]) => string[],
      ...(Array.isArray(baseCssPre) ? { baseCssPre: baseCssPre as string[] } : {}),
      ...(Array.isArray(baseCssPost) ? { baseCssPost: baseCssPost as string[] } : {}),
      ...(Array.isArray(baseData) ? { baseData: baseData as string[] } : {}),
      ...(Array.isArray(coreRuntime) ? { coreRuntime: coreRuntime as string[] } : {}),
      ...(Array.isArray(corePolyfills) && corePolyfills.every(isRuntimePolyfill)
        ? { corePolyfills }
        : {}),
      ...(coreFallbacks.length > 0 ? { coreFallbacks } : {}),
    },
    buildHead: buildHead as (options: Record<string, unknown>) => string,
    readFile: async (srcRelPath) => readFile(resolveWithin(srcDir, srcRelPath)),
    has: (srcRelPath) => existsSync(resolveWithin(srcDir, srcRelPath)),
  };
}

function isRuntimePolyfill(value: unknown): value is RuntimePolyfill {
  if (typeof value !== "object" || value === null) return false;
  const { file, supports } = value as Record<string, unknown>;
  return (
    typeof file === "string" &&
    Array.isArray(supports) &&
    supports.length === 2 &&
    supports.every((part) => typeof part === "string")
  );
}

function isRuntimeFallback(value: unknown): value is RuntimeFallback {
  if (typeof value !== "object" || value === null) return false;
  const { file, requires, gate } = value as Record<string, unknown>;
  return (
    typeof file === "string" &&
    Array.isArray(requires) &&
    requires.every((part) => typeof part === "string") &&
    (FALLBACK_GATES as readonly string[]).includes(gate as string)
  );
}

/** Path-traversal guard for manifest-supplied paths. */
function resolveWithin(root: string, relative: string): string {
  const resolved = path.resolve(root, relative);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ZazzError(`kit manifest referenced a path outside the package: ${relative}`);
  }
  return resolved;
}
