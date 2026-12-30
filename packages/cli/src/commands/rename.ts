"use strict";

/**
 * @fileoverview `zazz-ui rename` — give an already vendored kit another name.
 * @description `init --name` starts a project under its own name; this brings
 * an existing one there, moves it to a different name, or restores "zazz".
 * Each vendored file is read from the kit twice, under the old and the new
 * name. An unedited file takes the new copy; an edited one keeps its edits.
 * The project's own code follows where it uses the kit's runtime names (events,
 * `window.Zazz`, storage keys, imports). The kit version does not change, and
 * `zazz.json` records the name so `add` and `update` keep using it.
 */

import { existsSync } from "node:fs";
import { readFile, readdir, rmdir } from "node:fs/promises";
import path from "node:path";
import {
  brandKit,
  brandedPaths,
  nameOf,
  parseBrand,
  projectRenamer,
  renameEdited,
  renameText,
  respell,
  runtimeNames,
} from "../brand.ts";
import { type FileHashes, type ZazzConfig, loadConfig } from "../config.ts";
import { ZazzError } from "../errors.ts";
import { type ResolvedKit, kitSpec, resolveKit } from "../kit.ts";
import { isBinary, merge3 } from "../merge.ts";
import { loadFetchOptions } from "../npmrc.ts";
import { GENERATED } from "../plan.ts";
import { type Transaction, type Write, apply, describe } from "../transaction.ts";
import { createUi } from "../ui.ts";
import { sha256 } from "../vendor.ts";
import { scan } from "./codemod.ts";
import { type GlobalFlags, pristineContent } from "./init.ts";

export interface RenameFlags {
  dir?: string;
  dryRun?: boolean;
}

/** One recorded kit version, under the tarball's names, the old ones, and the new ones. */
interface KitPair {
  raw: ResolvedKit;
  before: ResolvedKit;
  after: ResolvedKit;
  originals: Map<string, string>;
}

/** How many files that still say "zazz" the summary lists. */
const LISTED = 20;

export async function runRename(
  name: string,
  paths: string[],
  flags: RenameFlags,
  global: GlobalFlags,
): Promise<void> {
  const cwd = path.resolve(global.cwd);
  const ui = createUi({ silent: global.silent === true, yes: global.yes === true });
  const to = parseBrand(name);
  const loaded = await loadConfig(cwd);
  if (!loaded) {
    throw new ZazzError("no zazz.json found — only a vendored kit can be renamed", {
      hint: "run `zazz-ui init --name <name>` to vendor it under your own name",
    });
  }
  const { config, root } = loaded;
  const from = config.brand;
  const dir = moveTarget(root, config.dir, flags.dir);

  ui.intro("zazz-ui rename");
  if (nameOf(from) === nameOf(to) && dir === config.dir) {
    ui.outro(`Already named ${nameOf(to)} — nothing to rename.`);
    return;
  }

  const fetch = await loadFetchOptions({
    cwd,
    registry: global.registry,
    offline: global.offline,
    preferOffline: global.preferOffline,
  });
  const pairs = new Map<string, Promise<KitPair>>();
  const pairAt = (version: string): Promise<KitPair> => {
    let pair = pairs.get(version);
    if (!pair) {
      pair = resolveKit(kitSpec(version), fetch).then((raw) => ({
        raw,
        before: brandKit(raw, from),
        after: brandKit(raw, to),
        originals: brandedPaths(raw, from),
      }));
      pairs.set(version, pair);
    }
    return pair;
  };
  const current = await ui.spinner(
    `Loading @zazz-ui/core@${config.kit.version}…`,
    () => pairAt(config.kit.version),
    ({ raw }) => `Using @zazz-ui/core@${raw.version}`,
  );

  const oldRoot = path.join(root, config.dir);
  const newRoot = path.join(root, dir);
  const moved =
    dir === config.dir
      ? undefined
      : { from: path.posix.basename(config.dir), to: path.posix.basename(dir) };
  const renameProject = projectRenamer(await runtimeNames(current.raw), from, to, moved);
  const next: ZazzConfig = { ...config, dir };
  if (to) next.brand = to;
  else delete next.brand;

  const writes: Write[] = [];
  const deletes: string[] = [];
  const edited: string[] = [];
  const at = (base: string, file: string) => path.join(base, ...file.split("/"));

  /** Plans one recorded file; returns its new path and hash. */
  const renameFile = async (
    file: string,
    recorded: string,
    version: string,
  ): Promise<{ file: string; hash: string }> => {
    const pair = await pairAt(version);
    const original = pair.originals.get(file) ?? file;
    const target = GENERATED.has(file) || !pair.raw.has(original) ? file : renameText(original, to);
    const pristine = await pristineContent(pair.after, next, target);
    const source = at(oldRoot, file);
    const dest = at(newRoot, target);
    const pristineHash = pristine === null ? recorded : sha256(pristine);
    if (!existsSync(source)) return { file: target, hash: pristineHash };

    const ours = await readFile(source);
    const untouched = sha256(ours) === recorded;
    let content: Buffer | string = ours;
    if (file === "head.html" && pristine !== null) {
      content = pristine; // CLI-owned: always regenerated
    } else if (untouched && pristine !== null && !GENERATED.has(file)) {
      content = pristine;
    } else if (!isBinary(ours)) {
      const base = await pristineContent(pair.before, config, file);
      content = renameOurs(ours.toString("utf8"), {
        from,
        to,
        original,
        base: base?.toString() ?? null,
        theirs: pristine?.toString() ?? null,
        isKitFile: (kitFile) => pair.raw.has(kitFile),
        renameProject: (text) => renameProject(text).output,
      });
      if (!untouched) edited.push(path.relative(root, dest));
    }
    if (dest !== source) deletes.push(source);
    if (dest !== source || !ours.equals(Buffer.from(content))) {
      writes.push({ dest, content, note: "rename" });
    }
    // The recorded hash of an entry is of what the CLI last wrote; an edited one keeps the old
    // hash, which its new text doesn't match either.
    const hash = GENERATED.has(file) && file !== "head.html";
    return { file: target, hash: hash ? (untouched ? sha256(content) : recorded) : pristineHash };
  };

  const baseVersion = config.base.version ?? config.kit.version;
  const baseFiles: FileHashes = {};
  const sources: Record<string, string> = {};
  for (const [file, hash] of Object.entries(config.base.files)) {
    const source = config.base.sources?.[file];
    const renamed = await renameFile(file, hash, source ?? baseVersion);
    baseFiles[renamed.file] = renamed.hash;
    if (source !== undefined) sources[renamed.file] = source;
  }
  next.base = { ...config.base, files: baseFiles };
  if (config.base.sources) next.base.sources = sources;
  next.primitives = {};
  for (const [primitive, record] of Object.entries(config.primitives)) {
    const files: FileHashes = {};
    for (const [file, hash] of Object.entries(record.files)) {
      const renamed = await renameFile(file, hash, record.version);
      files[renamed.file] = renamed.hash;
    }
    next.primitives[primitive] = { version: record.version, files };
  }

  // Your own files in the vendor directory: they import the kit's, and move with it.
  const tracked = new Set([
    ...Object.keys(config.base.files),
    ...Object.values(config.primitives).flatMap((record) => Object.keys(record.files)),
  ]);
  for (const file of await filesUnder(oldRoot)) {
    if (tracked.has(file)) continue;
    const ours = await readFile(at(oldRoot, file));
    const text = ours.toString("utf8");
    const plain = !isBinary(ours) && Buffer.from(text).equals(ours);
    const output = plain ? renameProject(text).output : text;
    const changed = plain && output !== text;
    if (!changed && !moved) continue;
    writes.push({ dest: at(newRoot, file), content: changed ? output : ours, note: "yours" });
    if (moved) deletes.push(at(oldRoot, file));
  }

  // A renamed file must not land on one of yours.
  const leaving = new Set(deletes);
  const occupied = writes
    .map((write) => write.dest)
    .filter((dest) => !dest.startsWith(oldRoot + path.sep) || !isOwn(dest))
    .filter((dest) => existsSync(dest) && !leaving.has(dest));
  function isOwn(dest: string): boolean {
    const file = path.relative(oldRoot, dest).split(path.sep).join("/");
    return tracked.has(file) || writes.some((w) => w.dest === dest && w.note === "yours");
  }
  if (occupied.length > 0) {
    throw new ZazzError(
      `these files are in the way: ${occupied.map((dest) => path.relative(root, dest)).join(", ")}`,
      { hint: "nothing was renamed; move them, or pick another name" },
    );
  }

  const leftover: string[] = [];
  const project = await scan(
    { root, cwd, paths, kit: config.dir },
    new RegExp(nameOf(from), "i"),
    (source) => {
      const { output, count } = renameProject(source);
      return { output, count, review: [], notes: mentions(output) };
    },
  );
  for (const { file } of from ? [] : project.notes) {
    const relative = path.relative(root, file);
    if (relative !== "zazz.json" && !leftover.includes(relative)) leftover.push(relative);
  }
  for (const { file, output } of project.changed) {
    writes.push({ dest: file, content: output, note: "yours" });
  }

  const tx: Transaction = { root, writes, deletes, config: next };
  if (flags.dryRun === true) {
    ui.step(`plan:\n${describe(tx)}`);
    ui.outro("Dry run — nothing written.");
    return;
  }
  await apply(tx);
  if (moved) await removeEmpty(oldRoot);

  if (project.changed.length > 0) {
    ui.step(
      `Updated the kit's names in your files:\n${project.changed
        .map(({ file, count }) => `  ${path.relative(root, file)} (${count})`)
        .join("\n")}`,
    );
  }
  if (edited.length > 0) {
    ui.step(
      `You had edited these vendored files; the edits are kept, with the name replaced:\n  ${edited.join("\n  ")}`,
    );
  }
  if (to && leftover.length > 0) {
    ui.step(
      `Still mention "zazz" (left alone):\n  ${leftover.slice(0, LISTED).join("\n  ")}` +
        (leftover.length > LISTED ? `\n  … and ${leftover.length - LISTED} more` : ""),
    );
  }
  if (project.unread.length > 0) {
    ui.warn(
      `Not UTF-8 or over 2 MB, so not updated; check them by hand:\n  ${project.unread
        .map((file) => path.relative(root, file))
        .join("\n  ")}`,
    );
    process.exitCode = 2;
  }
  ui.outro(
    `The kit in ${dir}/ is now ${nameOf(to)}. Paste ${dir}/head.html into your <head> again: it changed too.`,
  );
}

/** The new vendor directory, which stays beside the old one so relative paths keep working. */
function moveTarget(root: string, current: string, requested: string | undefined): string {
  if (requested === undefined) return current;
  const dir = path.posix.normalize(requested.split(path.sep).join("/")).replace(/\/$/, "");
  const from = path.posix.normalize(current).replace(/\/$/, "");
  if (dir === from) return current;
  if (path.posix.dirname(dir) !== path.posix.dirname(from) || dir === "." || dir === "..") {
    throw new ZazzError(`can't move ${current}/ to ${requested}`, {
      hint: "the new directory must sit beside the old one, so relative imports keep working",
    });
  }
  if (existsSync(path.join(root, dir))) {
    throw new ZazzError(`${dir} already exists`, { hint: "nothing was renamed" });
  }
  return dir;
}

/**
 * An edited file under the new name. From "zazz" the word itself is enough to
 * go by. From another name it isn't (the kit's examples have their own "Acme"),
 * so the change merges in; an edit on the same line as the name falls back to
 * swapping the word.
 */
function renameOurs(
  text: string,
  context: {
    from: ZazzConfig["brand"];
    to: ZazzConfig["brand"];
    original: string;
    base: string | null;
    theirs: string | null;
    isKitFile: (file: string) => boolean;
    renameProject: (text: string) => string;
  },
): string {
  const { from, to, original, base, theirs, isKitFile, renameProject } = context;
  if (!from) return to ? renameEdited(text, to, original, isKitFile) : text;
  if (base === null || theirs === null) return respell(text, from, to);
  const merged = merge3(text, base, theirs, { ours: "yours", base: "old", theirs: "new" });
  if (merged.kind !== "auto-merged") return respell(text, from, to);
  const crlf = /\r\n/.test(text);
  return renameProject(crlf ? merged.content.replace(/\r?\n/g, "\r\n") : merged.content);
}

/** The lines that still say "zazz". */
function mentions(text: string): { line: number; text: string }[] {
  return text
    .split("\n")
    .flatMap((line, index) => (/zazz/i.test(line) ? [{ line: index + 1, text: line.trim() }] : []));
}

/** Files below `dir`, as posix paths relative to it. */
async function filesUnder(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"),
    )
    .sort();
}

/** Removes the directories a move emptied; one that still holds something stays. */
async function removeEmpty(dir: string): Promise<void> {
  if (!existsSync(dir)) return;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) await removeEmpty(path.join(dir, entry.name));
  }
  if ((await readdir(dir)).length === 0) await rmdir(dir);
}
