"use strict";

/**
 * @fileoverview Tests for the kit engine — module loading and manifest
 * gating against fixture extract directories (no tarball), plus one real
 * pacote round-trip through a `file:` tarball.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import pacote from "pacote";
import * as tar from "tar";
import { afterAll, afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ZazzError } from "./errors.ts";
import { loadKitFromDir, resolveKit } from "./kit.ts";

const tmpDirs: string[] = [];
afterAll(async () => {
  await Promise.all(tmpDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tmpDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "zazz-cli-test-"));
  tmpDirs.push(dir);
  return dir;
}

const VALID_MANIFEST_JS = `
export const MANIFEST_VERSION = 1;
export const PRIMITIVES = {
  kbd: { css: ["primitives/kbd/kbd.css"], js: [], base: [], primitives: [], bare: [], examples: [] },
  button: { css: ["primitives/button/button.css"], js: [], base: [], primitives: ["kbd"], bare: [], examples: [] },
};
export const CSS_CASCADE_ORDER = ["kbd", "button"];
export function resolveClosure(names) {
  const out = new Set();
  const visit = (name) => {
    if (out.has(name)) return;
    out.add(name);
    for (const dep of PRIMITIVES[name].primitives) visit(dep);
  };
  for (const name of names) visit(name);
  return CSS_CASCADE_ORDER.filter((name) => out.has(name));
}
`;

const VALID_HEAD_JS = `
import { MANIFEST_VERSION } from "./manifest.js";
export function buildHead(options = {}) {
  return "<!-- fixture head v" + MANIFEST_VERSION + " base=" + (options.base ?? "") + " -->";
}
`;

/** Builds a fixture extracted-package directory. */
async function fixtureKitDir(overrides: { manifestJs?: string; omitManifest?: boolean } = {}) {
  const dir = await tmpDir();
  await mkdir(path.join(dir, "src", "primitives", "button"), { recursive: true });
  await writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "@zazz-ui/core", version: "0.0.0-fixture", type: "module" }),
  );
  if (!overrides.omitManifest) {
    await writeFile(
      path.join(dir, "src", "manifest.js"),
      overrides.manifestJs ?? VALID_MANIFEST_JS,
    );
  }
  await writeFile(path.join(dir, "src", "head.js"), VALID_HEAD_JS);
  await writeFile(
    path.join(dir, "src", "primitives", "button", "button.css"),
    ".ui-button { color: red; }\n",
  );
  return dir;
}

describe("loadKitFromDir", () => {
  it("loads a valid kit: manifest, closure resolver, head builder, file access", async () => {
    const dir = await fixtureKitDir();
    const kit = await loadKitFromDir(dir, { version: "9.9.9", integrity: "sha512-x" });

    expect(kit.version).toBe("9.9.9");
    expect(kit.manifest.manifestVersion).toBe(1);
    expect(kit.manifest.cssCascadeOrder).toEqual(["kbd", "button"]);
    expect(kit.manifest.resolveClosure(["button"])).toEqual(["kbd", "button"]);
    expect(kit.buildHead({ base: "./zazz" })).toContain("base=./zazz");
    expect(kit.has("primitives/button/button.css")).toBe(true);
    expect(kit.has("primitives/ghost/ghost.css")).toBe(false);
    const css = await kit.readFile("primitives/button/button.css");
    expect(css.toString()).toContain(".ui-button");
  });

  it("rejects a manifest version newer than the CLI supports", async () => {
    const dir = await fixtureKitDir({
      manifestJs: VALID_MANIFEST_JS.replace("MANIFEST_VERSION = 1", "MANIFEST_VERSION = 3"),
    });
    await expect(loadKitFromDir(dir, { version: "9.9.9", integrity: "" })).rejects.toThrow(
      /newer than this CLI understands \(manifest v3 > supported v2\)/,
    );
  });

  it("rejects a manifest version older than the CLI supports, saying so", async () => {
    const dir = await fixtureKitDir({
      manifestJs: VALID_MANIFEST_JS.replace("MANIFEST_VERSION = 1", "MANIFEST_VERSION = 0"),
    });
    const failure = await loadKitFromDir(dir, { version: "9.9.9", integrity: "" }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(ZazzError);
    expect((failure as ZazzError).message).toMatch(/older than this CLI supports/);
    expect((failure as ZazzError).message).toContain("manifest v0 < supported v1");
    expect((failure as ZazzError).message).not.toMatch(/newer/);
  });

  it("reads the base inventory, runtime, and polyfills a v2 kit exports", async () => {
    const dir = await fixtureKitDir({
      manifestJs: `${VALID_MANIFEST_JS.replace("MANIFEST_VERSION = 1", "MANIFEST_VERSION = 2")}
export const BASE_CSS_PRE = ["base/_layers.css"];
export const BASE_CSS_POST = ["base/_properties.css"];
export const CORE_RUNTIME = ["base/utils.js", "base/navigation.js"];
export const CORE_POLYFILLS = [{ file: "base/scroll-state.js", supports: ["container-type", "scroll-state"] }];
export const CORE_FALLBACKS = [
  { file: "base/csp.js", requires: ["base/declarations.js"], gate: "blocked-inline-styles" },
  { file: "base/future.js", requires: [], gate: "a-gate-this-cli-does-not-know" },
];
`,
    });
    const kit = await loadKitFromDir(dir, { version: "9.9.9", integrity: "" });
    expect(kit.manifest.manifestVersion).toBe(2);
    expect(kit.manifest.baseCssPost).toEqual(["base/_properties.css"]);
    expect(kit.manifest.coreRuntime).toEqual(["base/utils.js", "base/navigation.js"]);
    expect(kit.manifest.corePolyfills).toEqual([
      { file: "base/scroll-state.js", supports: ["container-type", "scroll-state"] },
    ]);
    // a fallback with a gate this CLI cannot write is left out, not an error
    expect(kit.manifest.coreFallbacks).toEqual([
      { file: "base/csp.js", requires: ["base/declarations.js"], gate: "blocked-inline-styles" },
    ]);
  });

  it("rejects a kit whose modules fail to load, with the upgrade hint", async () => {
    const dir = await fixtureKitDir({ omitManifest: true });
    const failure = await loadKitFromDir(dir, { version: "9.9.9", integrity: "" }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(ZazzError);
    expect((failure as ZazzError).hint).toContain("zazz-ui@latest");
  });

  it("rejects an unrecognized manifest shape", async () => {
    const dir = await fixtureKitDir({ manifestJs: "export const MANIFEST_VERSION = 1;" });
    await expect(loadKitFromDir(dir, { version: "9.9.9", integrity: "" })).rejects.toThrow(
      /unrecognized/,
    );
  });

  it("blocks path traversal through manifest-supplied paths", async () => {
    const dir = await fixtureKitDir();
    const kit = await loadKitFromDir(dir, { version: "9.9.9", integrity: "" });
    await expect(kit.readFile("../package.json")).rejects.toThrow(/outside the package/);
  });
});

describe("resolveKit with a file: tarball", () => {
  it("unpacks the tarball and loads the kit", async () => {
    const kitDir = await fixtureKitDir();
    const scratch = await tmpDir();
    const tarball = path.join(scratch, "fixture-kit.tgz");
    // npm tarballs root their contents at "package/".
    await tar.create({ gzip: true, file: tarball, cwd: kitDir, prefix: "package" }, [
      "package.json",
      "src",
    ]);

    const kit = await resolveKit(`file:${tarball}`, { cache: path.join(scratch, "cache") });
    expect(kit.manifest.manifestVersion).toBe(1);
    expect(kit.manifest.resolveClosure(["button"])).toEqual(["kbd", "button"]);
    expect(kit.has("primitives/button/button.css")).toBe(true);
  });

  async function pack(entries: tar.WriteEntry[]): Promise<string> {
    const file = path.join(await tmpDir(), "hostile.tgz");
    const kitDir = await fixtureKitDir();
    await tar.create({ gzip: true, file, cwd: kitDir, prefix: "package", preservePaths: true }, [
      "package.json",
      "src",
      ...entries,
    ]);
    return file;
  }

  it("leaves links out", async () => {
    const link = new tar.WriteEntry({
      path: "src/link.css",
      type: "SymbolicLink",
      linkpath: "head.js",
    });
    const cache = path.join(await tmpDir(), "cache");
    const kit = await resolveKit(`file:${await pack([link])}`, { cache });
    expect(kit.has("head.js")).toBe(true);
    expect(kit.has("link.css")).toBe(false);
  });

  it("refuses a tarball with a path outside the package", async () => {
    const outside = new tar.WriteEntry({ path: "../../outside.txt" }, "x");
    const cache = path.join(await tmpDir(), "cache");
    await expect(resolveKit(`file:${await pack([outside])}`, { cache })).rejects.toThrow(/\.\./);
  });

  it("refuses a truncated tarball", async () => {
    const file = await pack([]);
    await writeFile(file, (await readFile(file)).subarray(0, 300));
    const cache = path.join(await tmpDir(), "cache");
    await expect(resolveKit(`file:${file}`, { cache })).rejects.toThrow();
  });
});

describe("resolveKit with an exact registry version", () => {
  afterEach(() => vi.restoreAllMocks());

  it("asks the registry once when a version list cached before the release lacks it", async () => {
    const scratch = await tmpDir();
    const manifest = vi
      .spyOn(pacote, "manifest")
      .mockRejectedValueOnce(new Error("No matching version found for @zazz-ui/core@9.9.9."))
      .mockResolvedValueOnce({ version: "9.9.9", dist: { integrity: "sha512-x" } } as never);
    const tarball = vi.spyOn(pacote, "tarball").mockRejectedValue(new Error("tarball reached"));

    await expect(
      resolveKit("@zazz-ui/core@9.9.9", { cache: path.join(scratch, "cache") }),
    ).rejects.toThrow("tarball reached");
    expect(manifest).toHaveBeenCalledTimes(2);
    expect(manifest.mock.calls[0]![1]).toMatchObject({ preferOffline: true });
    expect(manifest.mock.calls[1]![1]).toMatchObject({ preferOffline: false, preferOnline: true });
    // the tarball's lookup must not fall back to the stale list either
    expect(tarball.mock.calls[0]![1]).toMatchObject({ preferOnline: true });
  });

  it("does not go online under --offline; the miss says so", async () => {
    const scratch = await tmpDir();
    const manifest = vi.spyOn(pacote, "manifest").mockRejectedValue(new Error("ENOTCACHED"));
    await expect(
      resolveKit("@zazz-ui/core@9.9.9", { cache: path.join(scratch, "cache"), offline: true }),
    ).rejects.toThrow(ZazzError);
    expect(manifest).toHaveBeenCalledTimes(1);
  });
});
