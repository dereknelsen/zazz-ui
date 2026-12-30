"use strict";

/**
 * @fileoverview E2e for `zazz-ui codemod lightbox` against the packed kit: the
 * rewrite in a vendored project, one it leaves alone, and the update it runs
 * first on a kit without the stage (the fixture kit, which never gains it).
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vite-plus/test";
import { oldLightbox } from "../src/codemods/lightbox.fixture.ts";
import { rewriteLightboxes } from "../src/codemods/lightbox.ts";
import { runAdd } from "../src/commands/add.ts";
import { runCodemod } from "../src/commands/codemod.ts";
import { runInit } from "../src/commands/init.ts";
import { V1, V3, buildFixtureKits } from "./fixture-kit.ts";

const tmpDirs: string[] = [];
afterAll(async () => {
  await Promise.all(tmpDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});
afterEach(() => {
  process.exitCode = 0;
});

async function tmpDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "zazz-e2e-lightbox-"));
  tmpDirs.push(dir);
  return dir;
}

const BASE_FLAGS = { dir: "zazz", fonts: true, themeScript: true };
const NEW_PAGE = rewriteLightboxes(oldLightbox(2)).output;

describe("zazz-ui codemod lightbox (e2e, packed kit)", () => {
  it("rewrites the project, not the vendored kit; --dry-run and a second run write nothing", async () => {
    const dir = await tmpDir();
    const flags = { cwd: dir, silent: true };
    await runInit(undefined, BASE_FLAGS, flags);
    await runAdd(["lightbox"], {}, flags);
    const page = path.join(dir, "page.html");
    const css = path.join(dir, "zazz/primitives/lightbox/lightbox.css");
    const shipped = await readFile(css, "utf8");
    await writeFile(page, oldLightbox(2));

    await runCodemod("lightbox", [], { dryRun: true }, flags);
    expect(await readFile(page, "utf8")).toBe(oldLightbox(2));
    await runCodemod("lightbox", [], {}, flags);
    expect(await readFile(page, "utf8")).toBe(NEW_PAGE);
    expect(await readFile(css, "utf8")).toBe(shipped);
    // what looks different is said, and is not a failure
    expect(process.exitCode ?? 0).toBe(0);
    await runCodemod("lightbox", [], {}, flags);
    expect(await readFile(page, "utf8")).toBe(NEW_PAGE);
  });

  it("leaves a lightbox it can't pair, converts the next file, and exits 2", async () => {
    const dir = await tmpDir();
    await writeFile(path.join(dir, "loop.liquid"), oldLightbox(3, 1));
    await writeFile(path.join(dir, "page.html"), oldLightbox(2));
    await runCodemod("lightbox", [], {}, { cwd: dir, silent: true });
    expect(await readFile(path.join(dir, "loop.liquid"), "utf8")).toBe(oldLightbox(3, 1));
    expect(await readFile(path.join(dir, "page.html"), "utf8")).toBe(NEW_PAGE);
    expect(process.exitCode).toBe(2);
  });

  it("updates a kit without the stage before it rewrites anything", async () => {
    const scratch = await tmpDir();
    const previous = process.env.ZAZZ_UI_KIT;
    process.env.ZAZZ_UI_KIT = await buildFixtureKits(scratch);
    try {
      const dir = await tmpDir();
      await runInit(`@${V1}`, BASE_FLAGS, { cwd: dir, silent: true });
      await writeFile(path.join(dir, "page.html"), oldLightbox(2));
      // the fixture's newest kit still has no stage, so the codemod stops there
      await expect(
        runCodemod("lightbox", [`@${V3}`], {}, { cwd: dir, silent: true }),
      ).rejects.toThrow(/has no lightbox stage/);
      expect(await readFile(path.join(dir, "page.html"), "utf8")).toBe(oldLightbox(2));
    } finally {
      if (previous === undefined) delete process.env.ZAZZ_UI_KIT;
      else process.env.ZAZZ_UI_KIT = previous;
    }
  });
});
