"use strict";

/**
 * @fileoverview E2e for white-labeling: `init --name` and `rename`. The packed
 * real kit (global-setup) proves nothing is left named "zazz"; the fixture kit
 * proves `update` still merges after a rename.
 */

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { runAdd } from "../src/commands/add.ts";
import { runDiff } from "../src/commands/diff.ts";
import { type InitFlags, runInit } from "../src/commands/init.ts";
import { runRename } from "../src/commands/rename.ts";
import { runUpdate } from "../src/commands/update.ts";
import type { ZazzConfig } from "../src/config.ts";
import { V1, V2, V3, buildFixtureKits } from "./fixture-kit.ts";

const tmpDirs: string[] = [];
const PRIMITIVES = ["button", "carousel", "dialog", "drawer", "resizable", "toaster"];

afterAll(async () => {
  await Promise.all(tmpDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

afterEach(() => {
  process.exitCode = 0;
  vi.restoreAllMocks();
});

async function temp(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "brand-e2e-"));
  tmpDirs.push(dir);
  return dir;
}

async function project(options: {
  version?: string;
  flags?: Partial<InitFlags>;
  primitives?: string[];
}): Promise<string> {
  const cwd = await temp();
  const global = { cwd, silent: true };
  const version = options.version === undefined ? undefined : `@${options.version}`;
  await runInit(version, { fonts: true, themeScript: true, ...options.flags }, global);
  await runAdd(options.primitives ?? PRIMITIVES, { examples: true }, global);
  return cwd;
}

/** Every file below `dir`, path → bytes as latin1. */
async function tree(dir: string): Promise<Record<string, string>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  return Object.fromEntries(
    await Promise.all(
      files.map(async (file) => [path.relative(dir, file), await readFile(file, "latin1")]),
    ),
  );
}

const config = async (cwd: string) =>
  JSON.parse(await readFile(path.join(cwd, "zazz.json"), "utf8")) as ZazzConfig;

const rename = (cwd: string, name: string, flags = {}, paths: string[] = []) =>
  runRename(name, paths, flags, { cwd, silent: true });

describe("the real kit under another name", () => {
  let plain: string;
  let branded: string;

  beforeAll(async () => {
    plain = await project({});
    branded = await project({ flags: { name: "acme-shop" } });
  });

  it("leaves no trace of the kit's name but its CDN addresses", async () => {
    expect((await config(branded)).dir).toBe("acme-shop");
    const files = await tree(path.join(branded, "acme-shop"));
    expect(files).toHaveProperty([path.join("base", "acme-shop-element.js")]);
    const left = Object.entries(files).flatMap(([file, text]) =>
      [file, ...text.split("\n")].filter((line) => /zazz/i.test(line)),
    );
    expect(left).toEqual([]);
  });

  it("keeps every script parseable and every relative import resolvable", async () => {
    const root = path.join(branded, "acme-shop");
    for (const [file, text] of Object.entries(await tree(root))) {
      if (!/\.(?:js|css)$/.test(file)) continue;
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const [, specifier] of code.matchAll(
        /(?:from|import|@import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g,
      )) {
        const target = path.resolve(root, path.dirname(file), specifier!);
        expect(existsSync(target), `${file} → ${specifier}`).toBe(true);
      }
      if (file.endsWith("zazz-element.js") || file.endsWith("shop-element.js")) {
        execFileSync(process.execPath, ["--check", path.join(root, file)]);
      }
    }
  });

  it("renames a project later to exactly what starting with the name gives, and back", async () => {
    const cwd = await project({});
    await rename(cwd, "acme-shop", { dir: "acme-shop" });
    expect(await tree(cwd)).toEqual(await tree(branded));

    await rename(cwd, "other");
    expect((await config(cwd)).brand).toEqual({ name: "other" });
    await rename(cwd, "zazz", { dir: "zazz" });
    expect(await tree(cwd)).toEqual(await tree(plain));
  });

  it("updates the project's own code and leaves its other files alone", async () => {
    const cwd = await project({ primitives: ["dialog"] });
    await mkdir(path.join(cwd, "src"));
    await writeFile(
      path.join(cwd, "src/app.js"),
      'import { Zazz } from "../zazz/index.js";\naddEventListener("zazz:dialog-open", () => Zazz.refresh());\n',
    );
    await writeFile(path.join(cwd, "src/about.html"), "<p>Built with Zazz</p>\n");
    await writeFile(path.join(cwd, "zazz/mine.js"), 'import "./base/zazz-element.js";\n');

    const before = await tree(cwd);
    await rename(cwd, "acme", { dir: "acme", dryRun: true });
    expect(await tree(cwd)).toEqual(before);

    await rename(cwd, "acme", { dir: "acme" });
    const app = await readFile(path.join(cwd, "src/app.js"), "utf8");
    expect(app).toContain('"../acme/index.js"');
    expect(app).toContain('"acme:dialog-open", () => Acme.refresh()');
    expect(app).toContain("import { Acme }");
    expect(await readFile(path.join(cwd, "src/about.html"), "utf8")).toContain("Zazz");
    expect(await readFile(path.join(cwd, "acme/mine.js"), "utf8")).toBe(
      'import "./base/acme-element.js";\n',
    );
    expect(existsSync(path.join(cwd, "zazz"))).toBe(false);
  });

  it("refuses before writing: no kit, a used name, a file or directory in the way", async () => {
    await expect(rename(await temp(), "acme")).rejects.toThrow(/no zazz\.json/);
    const cwd = await project({ primitives: ["button"] });
    await expect(rename(cwd, "Event")).rejects.toThrow();
    await expect(rename(cwd, "acme", { dir: "lib/acme" })).rejects.toThrow(/can't move/);
    await writeFile(path.join(cwd, "zazz/base/acme-element.js"), "mine\n");
    const before = await tree(cwd);
    await expect(rename(cwd, "acme")).rejects.toThrow(/in the way/);
    expect(await tree(cwd)).toEqual(before);
    await expect(
      runInit(undefined, { fonts: true, themeScript: true, name: "acme" }, { cwd, silent: true }),
    ).rejects.toThrow(/already initialized/);
  });
});

describe("after a rename", () => {
  let previous: string | undefined;

  beforeAll(async () => {
    previous = process.env.ZAZZ_UI_KIT;
    process.env.ZAZZ_UI_KIT = await buildFixtureKits(await temp());
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.ZAZZ_UI_KIT;
    else process.env.ZAZZ_UI_KIT = previous;
  });

  it("update merges edits made before and after it, across kit versions", async () => {
    const cwd = await project({
      version: V1,
      primitives: ["beta"],
      flags: { legacy: "../zazz-old.css" },
    });
    const at = (file: string) => path.join(cwd, "zazz", file);
    const append = async (file: string, text: string) =>
      writeFile(at(file), (await readFile(at(file), "utf8")) + text);
    await append("primitives/alpha/alpha.css", "/* before Zazz */\n");
    const legacy = '@import "../zazz-old.css" layer(legacy.imports);';
    await writeFile(
      at("index.css"),
      (await readFile(at("index.css"), "utf8")).replace(
        legacy,
        `${legacy}\n@import "../zazz-late.css" layer(legacy.imports);`,
      ),
    );

    await rename(cwd, "acme");
    expect(await readFile(at("primitives/alpha/alpha.css"), "utf8")).toContain("/* before Acme */");
    const entry = await readFile(at("index.css"), "utf8");
    expect(entry).toContain('"../zazz-old.css"');
    expect(entry).toContain('"../zazz-late.css"');
    expect(entry).toContain("/* Acme primitives — ");
    await append("primitives/alpha/alpha.css", "/* after */\n");

    for (const version of [V2, V3]) {
      await runUpdate([`@${version}`], {}, { cwd, silent: true });
      expect(process.exitCode ?? 0).toBe(0);
    }
    const alpha = await readFile(at("primitives/alpha/alpha.css"), "utf8");
    expect(alpha).toContain("/* before Acme */");
    expect(alpha).toContain("/* after */");
    expect(existsSync(at("base/acme-element.js"))).toBe(true);
    expect(existsSync(at("base/zazz-element.js"))).toBe(false);
    const done = await config(cwd);
    expect(done.brand).toEqual({ name: "acme" });
    expect(done.kit.version).toBe(V3);
    expect(done.base.files).toHaveProperty(["base/acme-element.js"]);

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await runDiff([`@${V3}`], {}, { cwd });
    const output = log.mock.calls.flat().join("\n");
    expect(output).not.toMatch(/zazz-element|acme-element/);
  });

  it("gives the same project whether the rename or the update comes first", async () => {
    const results: Record<string, string>[] = [];
    for (const renameFirst of [true, false]) {
      const cwd = await project({ version: V1, primitives: ["beta"] });
      const file = path.join(cwd, "zazz/primitives/alpha/alpha.css");
      await writeFile(file, `${await readFile(file, "utf8")}/* Zazz edit */\n`);
      if (renameFirst) await rename(cwd, "acme");
      await runUpdate([`@${V3}`], {}, { cwd, silent: true });
      expect(process.exitCode ?? 0).toBe(0);
      if (!renameFirst) await rename(cwd, "acme");
      results.push(await tree(cwd));
    }
    expect(results[0]).toEqual(results[1]);
  });

  it("add uses the name, and repair restores under it", async () => {
    const cwd = await project({ version: V1, primitives: ["alpha"], flags: { name: "acme" } });
    await runAdd(["beta"], {}, { cwd, silent: true });
    const css = await readFile(path.join(cwd, "acme/index.css"), "utf8");
    expect(css.indexOf("alpha.css")).toBeLessThan(css.indexOf("beta.css"));
    expect(css.indexOf("beta.css")).toBeLessThan(css.indexOf("_utilities.css"));
    const element = path.join(cwd, "acme/base/acme-element.js");
    const bytes = await readFile(element, "utf8");
    await rm(element);
    await runInit(undefined, { fonts: true, themeScript: true }, { cwd, silent: true });
    expect(await readFile(element, "utf8")).toBe(bytes);
  });
});
