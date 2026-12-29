"use strict";

/**
 * @fileoverview E2e for `zazz-ui add` against the locally packed kit tarball
 * (env wired by global-setup). Exercises real dependency closures from the
 * published manifest: combobox pulls badge/kbd/button/popover/fields/select
 * plus the typeahead engine stack.
 */

import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { runAdd } from "../src/commands/add.ts";
import { runInit } from "../src/commands/init.ts";
import { runUpdate } from "../src/commands/update.ts";
import type { ZazzConfig } from "../src/config.ts";

const tmpDirs: string[] = [];
afterAll(async () => {
  await Promise.all(tmpDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tmpDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "zazz-e2e-add-"));
  tmpDirs.push(dir);
  return dir;
}

async function readConfig(project: string): Promise<ZazzConfig> {
  return JSON.parse(await readFile(path.join(project, "zazz.json"), "utf8")) as ZazzConfig;
}

const BASE_FLAGS = { dir: "zazz", fonts: true, themeScript: true };

let project: string;
beforeAll(async () => {
  project = await tmpDir();
  await runInit(undefined, BASE_FLAGS, { cwd: project, silent: true });
});

describe("zazz-ui add (e2e, packed kit)", () => {
  it("vendors the dependency closure with per-primitive provenance", async () => {
    await runAdd(["combobox"], {}, { cwd: project, silent: true });

    const config = await readConfig(project);
    // combobox → popover, button(→kbd), fields, badge, select(→popover…).
    for (const name of ["combobox", "select", "fields", "popover", "button", "kbd", "badge"]) {
      expect(config.primitives[name], name).toBeDefined();
      expect(config.primitives[name]?.version).toBe(config.kit.version);
    }
    for (const file of [
      "zazz/primitives/combobox/combobox.css",
      "zazz/primitives/combobox/combobox.js",
      "zazz/primitives/combobox/combobox.d.ts",
      "zazz/primitives/combobox/combobox.json",
      "zazz/primitives/select/select.css",
      "zazz/primitives/select/select.json",
      "zazz/primitives/button/button.css",
      "zazz/behaviors/typeahead.js",
      "zazz/behaviors/command-score.js",
      "zazz/behaviors/hotkeys.js",
    ]) {
      expect(existsSync(path.join(project, file)), file).toBe(true);
    }
    // A data file is the primitive's own, hashed like its stylesheet.
    expect(config.primitives["combobox"]?.files["primitives/combobox/combobox.json"]).toBeDefined();
    // The engine stack rode into base provenance, not a primitive's.
    expect(config.base.files["behaviors/typeahead.js"]).toBeDefined();

    // No examples without --examples.
    expect(existsSync(path.join(project, "zazz/primitives/combobox/combobox.html"))).toBe(false);
  });

  it("wires entry imports in cascade order and dependency order", async () => {
    const css = await readFile(path.join(project, "zazz/index.css"), "utf8");
    const positions = ["kbd", "badge", "button", "popover", "fields", "select", "combobox"].map(
      (name) => ({ name, index: css.indexOf(`./primitives/${name}/`) }),
    );
    for (const { name, index } of positions) expect(index, name).toBeGreaterThan(-1);
    // Kit cascade order: separator, badge, kbd, button…
    const badge = positions.find((p) => p.name === "badge");
    const kbd = positions.find((p) => p.name === "kbd");
    const combobox = positions.find((p) => p.name === "combobox");
    expect(badge && kbd && badge.index < kbd.index).toBe(true);
    expect(combobox?.index).toBeGreaterThan(kbd?.index ?? Infinity);
    expect(css.indexOf("combobox")).toBeLessThan(css.indexOf("base/_properties.css"));

    const entry = await readFile(path.join(project, "zazz/index.js"), "utf8");
    expect(entry.indexOf(`import "./behaviors/typeahead.js";`)).toBeGreaterThan(-1);
    expect(entry.indexOf("behaviors/typeahead.js")).toBeLessThan(
      entry.indexOf("primitives/combobox/combobox.js"),
    );
  });

  it("is a no-op when everything is already vendored", async () => {
    const before = await readFile(path.join(project, "zazz.json"), "utf8");
    await runAdd(["button"], {}, { cwd: project, silent: true });
    expect(await readFile(path.join(project, "zazz.json"), "utf8")).toBe(before);
  });

  it("slots later additions at their cascade position", async () => {
    await runAdd(["separator", "tabs"], {}, { cwd: project, silent: true });
    const css = await readFile(path.join(project, "zazz/index.css"), "utf8");
    // separator leads the cascade; tabs sits after select/combobox block.
    expect(css.indexOf("primitives/separator/")).toBeLessThan(css.indexOf("primitives/badge/"));
    expect(css.indexOf("primitives/tabs/")).toBeGreaterThan(css.indexOf("primitives/combobox/"));
  });

  it("copies examples only for requested primitives with --examples", async () => {
    await runAdd(["carousel"], { examples: true }, { cwd: project, silent: true });
    expect(existsSync(path.join(project, "zazz/primitives/carousel/carousel.html"))).toBe(true);
    // carousel's base deps landed too.
    expect(existsSync(path.join(project, "zazz/base/carousel.js"))).toBe(true);
    expect(existsSync(path.join(project, "zazz/base/carousel-scroll.js"))).toBe(true);
  });

  it("records markup-only primitives without css imports", async () => {
    await runAdd(["breadcrumbs"], {}, { cwd: project, silent: true });
    const config = await readConfig(project);
    expect(config.primitives.breadcrumbs).toBeDefined();
    const css = await readFile(path.join(project, "zazz/index.css"), "utf8");
    expect(css).not.toContain("primitives/breadcrumbs/");
  });

  it("vendors an optional font only with --font, also after the primitive", async () => {
    const font = "fonts/mono/GeistMonoHighlight.woff2";
    const importLine = '@import "./fonts/mono/geist-mono-highlight.css";';
    const own = '@import "./primitives/codearea/codearea.css";';
    const readCss = (dir: string) => readFile(path.join(dir, "zazz/index.css"), "utf8");

    await runAdd(["codearea"], {}, { cwd: project, silent: true });
    expect(existsSync(path.join(project, "zazz", font))).toBe(false);
    expect(await readCss(project)).not.toContain("fonts/");

    await runAdd(["codearea"], { font: true }, { cwd: project, silent: true });
    const bytes = await readFile(path.join(project, "zazz", font));
    expect(bytes.subarray(0, 4).toString(), "the bytes survive").toBe("wOF2");
    expect(existsSync(path.join(project, "zazz/fonts/mono/OFL.txt"))).toBe(true);
    expect((await readConfig(project)).primitives["codearea"]?.files[font]).toBeDefined();
    expect(await readCss(project)).toContain(`${own}\n${importLine}\n`);

    // again: nothing to do, and no second import
    await runAdd(["codearea"], { font: true }, { cwd: project, silent: true });
    expect((await readCss(project)).split(importLine).length).toBe(2);
  }, 60_000);

  it("writes the same entry with the font in one step, and a repair keeps it", async () => {
    const font = "fonts/mono/GeistMonoHighlight.woff2";
    const readCss = (dir: string) => readFile(path.join(dir, "zazz/index.css"), "utf8");
    const fresh = await tmpDir();
    await runInit(undefined, BASE_FLAGS, { cwd: fresh, silent: true });
    await runAdd(["codearea"], { font: true }, { cwd: fresh, silent: true });
    const css = await readCss(fresh);
    expect(css).toContain(
      '@import "./primitives/codearea/codearea.css";\n@import "./fonts/mono/geist-mono-highlight.css";\n',
    );
    await rm(path.join(fresh, "zazz/index.css"));
    await rm(path.join(fresh, "zazz", font));
    await runInit(undefined, BASE_FLAGS, { cwd: fresh, silent: true });
    expect(await readCss(fresh)).toBe(css);
    expect(existsSync(path.join(fresh, "zazz", font))).toBe(true);
  }, 60_000);

  it("rejects unknown primitives with the valid list", async () => {
    await expect(runAdd(["blorbo"], {}, { cwd: project, silent: true })).rejects.toThrow(
      /unknown primitive "blorbo"/,
    );
  });

  it("requires an initialized project", async () => {
    const empty = await tmpDir();
    await expect(runAdd(["button"], {}, { cwd: empty, silent: true })).rejects.toThrow(
      /isn't initialized/,
    );
  });
});

describe("zazz-ui update after add (e2e, packed kit)", () => {
  it("has nothing to do at the vendored version, and leaves an edited entry alone", async () => {
    const dir = await tmpDir();
    await runInit(undefined, BASE_FLAGS, { cwd: dir, silent: true });
    const entry = path.join(dir, "zazz/index.js");
    await writeFile(entry, `${await readFile(entry, "utf8")}import "../js/app.js";\n`);
    // Out of cascade order, and after an edit: the entry add records is not
    // the one update would regenerate.
    await runAdd(["tabs"], {}, { cwd: dir, silent: true });
    await runAdd(["checkbox"], {}, { cwd: dir, silent: true });
    const before = await readFile(entry, "utf8");
    const { version } = (await readConfig(dir)).kit;

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await runUpdate([`@${version}`], {}, { cwd: dir });
      await runUpdate([`@${version}`, "tabs"], {}, { cwd: dir });
      const printed = log.mock.calls.map((call) => String(call[0]));
      expect(printed.filter((line) => line.includes("Already at"))).toHaveLength(2);
    } finally {
      log.mockRestore();
    }
    expect(await readFile(entry, "utf8")).toBe(before);
    expect(process.exitCode ?? 0).toBe(0);
  });
});
