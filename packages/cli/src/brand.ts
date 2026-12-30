"use strict";

/**
 * @fileoverview White-labeling: the kit under another name.
 * @description A branded project vendors every kit file with "zazz" replaced by
 * its own name: file names, `zazz:*` events, `window.Zazz`, class names,
 * storage keys, and comments. The rename happens where the CLI reads the kit
 * (`brandKit` wraps a `ResolvedKit`), so hashes, merge ancestors, and update
 * targets are all renamed text and every command works as it does unbranded.
 * Every rule works within one line, so renaming an edited file and renaming
 * its pristine copy agree on each line the user did not touch.
 */

import { readdirSync } from "node:fs";
import path from "node:path";
import { ZazzError } from "./errors.ts";
import type { KitManifest, PrimitiveEntry, ResolvedKit } from "./kit.ts";
import { isBinary } from "./merge.ts";
import { baseCssSplit, coreRuntime } from "./plan.ts";

/** What `zazz.json` records under `brand`. */
export interface Brand {
  /** Lowercase words joined with hyphens: `acme`, `acme-shop`. */
  name: string;
}

/** The kit's own name; passing it to `rename` takes a brand off again. */
export const KIT_NAME = "zazz";

/** One-word globals of the browser or the kit that `window.<Name>` would overwrite. */
const TAKEN = new Set(
  (
    "Animation Attr Audio Cache Carousel Client Comment Credential Document Element Event File " +
    "Gamepad Highlight History Image Lock Location Navigation Navigator Node Notification Option " +
    "Plugin Range Request Response Reveal Screen Selection Signals Text Toaster Touch Utils Window"
  ).split(" "),
);

/** A name in the four spellings the kit writes its own in. */
interface Spellings {
  kebab: string;
  camel: string;
  pascal: string;
  constant: string;
}

function spellings(name: string): Spellings {
  const words = name.split("-");
  const pascal = words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join("");
  return {
    kebab: name,
    camel: pascal[0]!.toLowerCase() + pascal.slice(1),
    pascal,
    constant: words.join("_").toUpperCase(),
  };
}

/** Validates a name from the command line; the kit's own name means no brand. */
export function parseBrand(name: string): Brand | undefined {
  if (name === KIT_NAME) return undefined;
  if (!/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(name)) {
    throw new ZazzError(`"${name}" can't be used as a name`, {
      hint: "use lowercase words joined with hyphens, each starting with a letter: acme, acme-shop",
    });
  }
  if (name.includes(KIT_NAME)) {
    throw new ZazzError(`"${name}" still contains "${KIT_NAME}"`);
  }
  const { pascal } = spellings(name);
  if (TAKEN.has(pascal) || pascal in globalThis) {
    throw new ZazzError(`"${name}" would replace the browser's or the kit's own \`${pascal}\``, {
      hint: "the kit's runtime API becomes a global with this name; pick another",
    });
  }
  return { name };
}

/** `name` for messages and defaults: the brand's, or the kit's. */
export const nameOf = (brand: Brand | undefined): string => brand?.name ?? KIT_NAME;

/**
 * @description Replaces the kit's name in text. A URL keeps its address, since
 * renaming one breaks it; the kit's own site becomes `example.com`. Package
 * names (`@zazz-ui/core`, `zazz-ui`) appear only in comments and become the
 * plain name.
 */
export function renameText(text: string, brand: Brand | undefined): string {
  if (!brand) return text;
  const { kebab, camel, pascal, constant } = spellings(brand.name);
  return text.replace(
    /https?:\/\/[^\s"'`<>)]+|@zazz-ui\/[a-z-]+|zazz-ui|(zazz(?=[A-Z]))|zazz|Zazz|ZAZZ/g,
    (match, beforeCapital: string | undefined) => {
      if (match.startsWith("http")) return match.replace("//zazz.sh", "//example.com");
      if (match === "Zazz") return pascal;
      if (match === "ZAZZ") return constant;
      return beforeCapital === undefined ? kebab : camel;
    },
  );
}

/** Renamed file contents; binary files and files without the name come back as they are. */
export function renameBytes(content: Buffer, brand: Brand | undefined): Buffer {
  if (!brand || isBinary(content)) return content;
  const text = content.toString("utf8");
  const renamed = renameText(text, brand);
  return renamed === text ? content : Buffer.from(renamed);
}

/** Import specifiers: `@import "x"`, `url(x)`, `from "x"`, `import "x"`, `import("x")`. */
const SPECIFIER = /((?:@import|\bfrom|\bimport)\s*\(?\s*["']|\burl\(\s*["']?)([^"')\s]+)/g;

/**
 * @description Renames a file the user edited. A path the user added to a file
 * of their own (`@import "../zazz-overrides.css"`) stays: only the kit's files
 * were renamed.
 *
 * @param file - The file's kit path before the rename, to resolve its imports.
 * @param isKitFile - Whether a kit path (before the rename) is the kit's own.
 */
export function renameEdited(
  text: string,
  brand: Brand,
  file: string,
  isKitFile: (srcRelPath: string) => boolean,
): string {
  const kept: string[] = [];
  const masked = text.replace(SPECIFIER, (match, lead: string, specifier: string) => {
    if (!/zazz/i.test(specifier) || specifier.startsWith("@zazz-ui/")) return match;
    const target = path.posix.join(path.posix.dirname(file), specifier);
    const inside = specifier.startsWith(".") && !target.startsWith("..");
    if (inside && isKitFile(target)) return match;
    kept.push(specifier);
    return `${lead}\0${kept.length - 1}\0`;
  });
  return renameText(masked, brand).replace(
    /\0(\d+)\0/g,
    (_, index: string) => kept[Number(index)]!,
  );
}

/** Every file under the kit's `src/`, as posix paths. */
function sourcePaths(kit: ResolvedKit): string[] {
  return readdirSync(path.join(kit.extractDir, "src"), { recursive: true }).map((entry) =>
    String(entry).split(path.sep).join("/"),
  );
}

/** Branded path → the tarball's, for the files whose names the brand changes. */
export function brandedPaths(kit: ResolvedKit, brand: Brand | undefined): Map<string, string> {
  const originals = new Map<string, string>();
  for (const original of sourcePaths(kit)) {
    const branded = renameText(original, brand);
    if (branded !== original) originals.set(branded, original);
  }
  return originals;
}

/**
 * @description The names the kit gives its events and storage keys (`zazz:dialog-open`,
 * `zazz:resizable:`), read from its scripts, for finding them in a project's own code.
 */
export async function runtimeNames(kit: ResolvedKit): Promise<string[]> {
  const names = new Set<string>();
  for (const file of sourcePaths(kit)) {
    if (!/\.(?:js|d\.ts)$/.test(file)) continue;
    const text = (await kit.readFile(file)).toString("utf8");
    for (const [name] of text.matchAll(/\bzazz:[a-z-]+:?|\bzazz-resizable-/g)) names.add(name);
  }
  return [...names].sort((a, b) => b.length - a.length);
}

/**
 * @description Renames what a project's own code uses of the kit: its events,
 * storage keys, `window.Zazz`, the element classes, and imports of its files.
 * Other uses of the word are left alone.
 *
 * @param moved - The vendor directory's old and new last segments, when it moves.
 */
export function projectRenamer(
  names: string[],
  from: Brand | undefined,
  to: Brand | undefined,
  moved?: { from: string; to: string },
): (source: string) => { output: string; count: number } {
  const old = spellings(nameOf(from));
  const next = spellings(nameOf(to));
  const suffixes = names.map((name) => {
    const suffix = escape(name.slice(KIT_NAME.length));
    return /[:-]$/.test(name) ? suffix : `${suffix}(?![\\w-])`;
  });
  const rules: [RegExp, string][] = [
    [new RegExp(`(?<=["'/])${old.kebab}(?=-element\\.(?:js|ts|d\\.ts)\\b)`, "g"), next.kebab],
    [
      new RegExp(`(?<=\\bwindow\\.)${old.pascal}\\b|\\b${old.pascal}(?=\\.refresh\\b)`, "g"),
      next.pascal,
    ],
    [
      new RegExp(
        `(?<=\\bdefine)${old.pascal}(?=Element\\b)|\\b${old.pascal}(?=(?:Element|Namespace)\\b)`,
        "g",
      ),
      next.pascal,
    ],
  ];
  // `import { Zazz } from "./zazz/index.js"`: the entry or the element module, by path.
  rules.push([
    new RegExp(
      `(?<=\\bimport\\s*\\{[^{}]*)\\b${old.pascal}\\b(?=[^{}]*\\}\\s*from\\s*["'][^"']*/(?:index|[a-z-]+-element)\\.(?:js|ts)["'])`,
      "g",
    ),
    next.pascal,
  ]);
  if (suffixes.length > 0) {
    rules.push([new RegExp(`(?<![\\w-])${old.kebab}(?=${suffixes.join("|")})`, "g"), next.kebab]);
  }
  if (moved) {
    rules.push([
      new RegExp(
        `(?<![\\w.-])${escape(moved.from)}(?=/(?:index\\.(?:css|js|ts)\\b|head\\.html\\b|(?:base|behaviors|fonts|primitives)/))`,
        "g",
      ),
      moved.to,
    ]);
  }
  return (source) => {
    let count = 0;
    const output = rules.reduce(
      (text, [pattern, name]) =>
        text.replace(pattern, (match) => {
          if (match !== name) count += 1;
          return name;
        }),
      source,
    );
    return { output, count };
  };
}

/** Swaps one brand's spellings for another's wherever they stand as a word. */
export function respell(text: string, from: Brand | undefined, to: Brand | undefined): string {
  const old = spellings(nameOf(from));
  const next = spellings(nameOf(to));
  return text
    .replace(new RegExp(`(?<![A-Za-z0-9])${old.camel}(?=[A-Z])`, "g"), next.camel)
    .replace(new RegExp(`(?<![A-Za-z0-9])${old.kebab}(?![A-Za-z0-9])`, "g"), next.kebab)
    .replace(new RegExp(`(?<![A-Z])${old.pascal}(?![a-z0-9])`, "g"), next.pascal)
    .replace(new RegExp(`(?<![A-Za-z0-9])${old.constant}(?![A-Za-z0-9])`, "g"), next.constant);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The kit as a branded project sees it: renamed paths, contents, and head. */
export function brandKit(kit: ResolvedKit, brand: Brand | undefined): ResolvedKit {
  if (!brand) return kit;
  const file = (srcRelPath: string) => renameText(srcRelPath, brand);
  const list = (files: string[]) => files.map(file);

  const originals = brandedPaths(kit, brand);
  const renamedAway = new Set(originals.values());

  const { manifest } = kit;
  const { pre, post } = baseCssSplit(manifest);
  const primitives = Object.fromEntries(
    Object.entries(manifest.primitives).map(([name, entry]): [string, PrimitiveEntry] => [
      name,
      {
        ...entry,
        css: list(entry.css),
        js: list(entry.js),
        base: list(entry.base),
        examples: list(entry.examples),
        ...(entry.data ? { data: file(entry.data) } : {}),
        ...(entry.font ? { font: list(entry.font) } : {}),
      },
    ]),
  );
  const branded: KitManifest = {
    ...manifest,
    primitives,
    baseCssPre: list(pre),
    baseCssPost: list(post),
    coreRuntime: list(coreRuntime(manifest)),
    ...(manifest.baseData ? { baseData: list(manifest.baseData) } : {}),
    ...(manifest.corePolyfills
      ? { corePolyfills: manifest.corePolyfills.map((p) => ({ ...p, file: file(p.file) })) }
      : {}),
    ...(manifest.coreFallbacks
      ? {
          coreFallbacks: manifest.coreFallbacks.map((f) => ({
            ...f,
            file: file(f.file),
            requires: list(f.requires),
          })),
        }
      : {}),
  };

  return {
    ...kit,
    manifest: branded,
    brand,
    // The vendor directory is the user's choice and may itself be called `zazz`.
    buildHead: (options) => {
      const placeholder = "./__kit_base__";
      return renameText(kit.buildHead({ ...options, base: placeholder }), brand).replaceAll(
        placeholder,
        () => String(options.base),
      );
    },
    readFile: async (srcRelPath) =>
      renameBytes(await kit.readFile(originals.get(srcRelPath) ?? srcRelPath), brand),
    has: (srcRelPath) =>
      originals.has(srcRelPath) || (!renamedAway.has(srcRelPath) && kit.has(srcRelPath)),
  };
}
