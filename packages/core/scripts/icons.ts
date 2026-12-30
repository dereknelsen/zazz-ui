/**
 * @fileoverview Fills Lucide icons into the repo's HTML, in place, as plain SVG. Write
 * `<svg data-lucide="check"></svg>` with any attributes the icon needs (`style`, a slot, a
 * name), run `vp run icons`, and the drawing replaces the placeholder. What ships carries no
 * trace of Lucide: no class, no `data-lucide`, no comment.
 *
 * - Names are lucide.dev's. To swap an icon, add `data-lucide="other"` to it and run again.
 * - Strokes are 1px at every size. `vector-effect` is on each shape because it doesn't inherit.
 * - An icon is hidden from assistive technology unless it has a `role` or an accessible name.
 * - `fill="currentColor"` on an icon stays, for a solid one. Icons made of dots always have it,
 *   and no stroke: an outline alone draws a dot as a ring, and both draw it too heavy.
 * - `icons.json` records the drawing of every icon in use. That is how the script knows an icon
 *   by its shapes after a Lucide upgrade changes them: upgrade, run it, and they are all redrawn.
 *
 * `icons.test.ts` fails when a file holds an icon this script would change or doesn't know.
 * `.astro` files import from `@lucide/astro` instead, with `stroke-width={1} nonScalingStroke`.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "../../..");
const LUCIDE = dirname(fileURLToPath(import.meta.resolve("lucide-static/icon-nodes.json")));

export const RECORD_PATH = join(HERE, "icons.json");

/** SVGs that aren't Lucide's. `match` is a piece of the drawing; without it, the whole file. */
export const EXCEPTIONS: { file: string; match?: string; why: string }[] = [
  {
    file: "packages/core/src/primitives/resizable/resizable-vertical.html",
    why: "a six-dot grip drawn for this handle; Lucide's is taller",
  },
  ...["M14 21v-7.5h2.6", 'rx="5"', "M9.5 13.5c-.6-.8", "M8 11v5M8 8v.01", "m10 9 5 3-5 3z"].map(
    (match) => ({
      file: "apps/experiments/index.html",
      match,
      why: "a brand mark; Lucide has none",
    }),
  ),
];

type Shapes = [tag: string, attributes: Record<string, string>][];

/** Icon name to its shapes, as markup. */
export type Drawings = Record<string, string>;

const draw = (shapes: Shapes) =>
  shapes
    .map(([tag, attributes]) => {
      const list = Object.entries(attributes).map(([name, value]) => ` ${name}="${value}"`);
      return `<${tag}${list.join("")} />`;
    })
    .join("");

/** Every icon in the installed Lucide, by its current name. */
export const LUCIDE_ICONS: Drawings = Object.fromEntries(
  Object.entries(
    JSON.parse(readFileSync(join(LUCIDE, "icon-nodes.json"), "utf8")) as Record<string, Shapes>,
  ).map(([name, shapes]) => [name, draw(shapes)]),
);

/** One spelling for a drawing, whatever its whitespace and attribute order. */
function key(body: string): string {
  return [...body.matchAll(/<(\w+)([^>]*?)\/?>/g)]
    .map(([, tag, attributes]) => {
      const list = [...attributes!.matchAll(/([\w-]+)="([^"]*)"/g)]
        .filter(([, name]) => name !== "vector-effect")
        .map(([, name, value]) => `${name}=${value!.replace(/\s+/g, " ")}`);
      return `${tag} ${list.sort().join(" ")}`;
    })
    .join("|");
}

/** Drawing to name. Two names for one drawing (clock, clock-4) come out as the shorter. */
function namesByDrawing(drawings: Drawings): Map<string, string> {
  const longestFirst = Object.entries(drawings).sort(([a], [b]) => b.length - a.length);
  return new Map(longestFirst.map(([name, body]) => [key(body), name]));
}

const CURRENT = namesByDrawing(LUCIDE_ICONS);

/** Lucide keeps an icon's former names as files, so `bold` finds `letter-b`. */
function formerName(name: string): string | undefined {
  const file = join(LUCIDE, "icons", `${name}.svg`);
  if (!/^[a-z0-9-]+$/.test(name) || !existsSync(file)) return undefined;
  const body = />([\s\S]*)<\/svg>/.exec(readFileSync(file, "utf8").replace(/<!--.*?-->/g, ""));
  return CURRENT.get(key(body?.[1] ?? ""));
}

const STROKE = [
  'stroke="currentColor"',
  'stroke-width="1"',
  'stroke-linecap="round"',
  'stroke-linejoin="round"',
];
const DOTS = /^(?:<circle [^>]*r="1" \/>)+$/;
/** Set by this script, so whatever an icon has for them is dropped. */
const FIXED = new Set([
  "aria-hidden",
  "data-lucide",
  "stroke",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-width",
  "viewBox",
  "xmlns",
]);

function render(tag: string, body: string, indent: string): string {
  const attributes = [...tag.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(
    ([source, name, value]) => ({ source, name: name!, value: value ?? "" }),
  );
  const has = (name: string) => attributes.some((attribute) => attribute.name === name);
  const dots = DOTS.test(body);
  const solid = dots || attributes.some((a) => a.name === "fill" && a.value === "currentColor");
  const own = attributes.filter(
    ({ name, value }) =>
      !FIXED.has(name) && name !== "fill" && !(name === "class" && value.startsWith("lucide")),
  );
  const list = [
    ...own.map(({ source }) => source),
    'viewBox="0 0 24 24"',
    `fill="${solid ? "currentColor" : "none"}"`,
    ...(dots ? [] : STROKE),
  ];
  if (!has("role") && !has("aria-label") && !has("aria-labelledby"))
    list.push('aria-hidden="true"');
  const shapes = body
    .replace(/<(\w+)/g, '<$1 vector-effect="non-scaling-stroke"')
    .replace(/(?=<)/g, `\n${indent}  `);
  return `<svg ${list.join(" ")}>${shapes}\n${indent}</svg>`;
}

/** Equal for two pieces of markup that differ only in the formatter's line breaks. */
const flat = (html: string) =>
  html
    .replace(/\s+/g, " ")
    .replace(/ ?(\/?>) ?/g, "$1")
    .trim();

export interface Filled {
  html: string;
  /** Icons in the file, by name. */
  used: Set<string>;
  /** One line for each SVG it could not name. */
  problems: string[];
}

/** Draws every icon in `html`. Whatever already matches is left as it is, line breaks included. */
export function fillIcons(html: string, file: string, record: Drawings): Filled {
  const recorded = namesByDrawing(record);
  const used = new Set<string>();
  const problems: string[] = [];

  const filled = html.replace(
    /<svg\b((?:"[^"]*"|[^>"])*)>((?:(?!<svg\b)[\s\S])*?)<\/svg\s*>/g,
    (source, tag: string, body: string, offset: number) => {
      const asked = /\bdata-lucide="([^"]*)"/.exec(tag)?.[1];
      // Prose names an icon in backticks, or writes one short: <svg aria-hidden="true">…</svg>
      if (html[offset - 1] === "`" || (asked === undefined && !/<\w/.test(body))) return source;
      if (EXCEPTIONS.some((e) => e.file === file && source.includes(e.match ?? ""))) return source;

      const drawing = key(body);
      const name = asked ?? CURRENT.get(drawing) ?? recorded.get(drawing);
      const icon = name && (name in LUCIDE_ICONS ? name : formerName(name));
      if (!icon) {
        const line = html.slice(0, offset).split("\n").length;
        problems.push(
          name
            ? `${file}:${line}: Lucide has no "${name}". Add data-lucide="…" with another name.`
            : `${file}:${line}: not a Lucide icon. Add data-lucide="…" or list it in EXCEPTIONS.`,
        );
        return source;
      }
      used.add(icon);
      const indent = /^ */.exec(html.slice(html.lastIndexOf("\n", offset) + 1))![0];
      const next = render(tag, LUCIDE_ICONS[icon]!, indent);
      return flat(next) === flat(source) ? source : next;
    },
  );
  return { html: filled, used, problems };
}

/** Every HTML, Markdown, and Markdoc file in the repo, tracked or new. */
export function iconFiles(): string[] {
  const args = ["ls-files", "-co", "--exclude-standard", "--", "*.html", "*.md", "*.mdoc"];
  return execFileSync("git", args, { cwd: REPO, encoding: "utf8" })
    .split("\n")
    .filter((file) => file && existsSync(join(REPO, file)));
}

export const readRepo = (file: string) => readFileSync(join(REPO, file), "utf8");

export const readRecord = (): Drawings =>
  existsSync(RECORD_PATH) ? JSON.parse(readFileSync(RECORD_PATH, "utf8")) : {};

export const recordOf = (names: Iterable<string>): Drawings =>
  Object.fromEntries([...names].sort().map((name) => [name, LUCIDE_ICONS[name]!]));

function main(): void {
  const record = readRecord();
  const used = new Set<string>();
  const problems: string[] = [];
  const changed: string[] = [];
  for (const file of iconFiles()) {
    const before = readRepo(file);
    const after = fillIcons(before, file, record);
    for (const name of after.used) used.add(name);
    problems.push(...after.problems);
    if (after.html === before) continue;
    writeFileSync(join(REPO, file), after.html);
    changed.push(file);
  }
  if (changed.length > 0) execFileSync("vp", ["fmt", ...changed], { cwd: REPO });
  for (const file of changed) console.log(`filled ${file}`);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    // The record keeps every old drawing until the file that has one is fixed.
    process.exitCode = 1;
    return;
  }
  writeFileSync(RECORD_PATH, `${JSON.stringify(recordOf(used), null, 2)}\n`);
  console.log(`${used.size} Lucide icons in use, ${changed.length} files changed`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
