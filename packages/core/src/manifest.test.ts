"use strict";

/**
 * @fileoverview Drift guard for the distribution manifest (`manifest.ts`) —
 * the invariants that make `PRIMITIVES` safe for the CLI, the docs, and the
 * granular CDN head to trust: every primitive directory has an entry, every
 * listed file exists, dependencies resolve and stay acyclic, the cascade
 * order mirrors `index.css`, and every bare specifier is pinned in the
 * import map.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { ESM_DEPENDENCIES } from "./head.ts";
import {
  BASE_CSS_POST,
  BASE_CSS_PRE,
  CORE_FALLBACKS,
  CORE_POLYFILLS,
  CORE_RUNTIME,
  CSS_CASCADE_ORDER,
  MANIFEST_VERSION,
  PRIMITIVES,
  resolveClosure,
  WEB_COMPONENT_SCRIPT_FILES,
  BASE_DATA,
} from "./manifest.ts";

const SRC = dirname(fileURLToPath(import.meta.url));

/** Emitted `.js` paths are authored as `.ts`; tests check the source tree. */
function sourcePath(jsPath: string): string {
  return join(SRC, jsPath.replace(/\.js$/, ".ts"));
}

/** Last path segment, typed as a plain string for lint-friendly sorting. */
function basename(path: string): string {
  return path.split("/").at(-1) ?? path;
}

describe("manifest version", () => {
  it("is a positive integer", () => {
    expect(Number.isInteger(MANIFEST_VERSION)).toBe(true);
    expect(MANIFEST_VERSION).toBeGreaterThan(0);
  });

  it("is 2 for the utilities kit (the 0.4 class layer is gone)", () => {
    expect(MANIFEST_VERSION).toBe(2);
  });
});

describe("primitive coverage", () => {
  const dirs = readdirSync(join(SRC, "primitives"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  it("has one entry per src/primitives/ directory, and no orphans", () => {
    // a definition is a folder holding only its generated data file
    const definitions = BASE_DATA.map((path) => path.split("/")[1]!);
    expect([...Object.keys(PRIMITIVES), ...definitions].sort()).toEqual(dirs);
  });

  it("lists each primitive's generated data file, and the definitions'", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      expect(entry.data, name).toBe(`primitives/${name}/${name}.json`);
      expect(existsSync(join(SRC, entry.data!)), entry.data).toBe(true);
    }
    expect(BASE_DATA).toEqual([]);
    for (const path of BASE_DATA) expect(existsSync(join(SRC, path)), path).toBe(true);
  });

  it("lists every file the primitive owns (nothing missing, nothing phantom)", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      const dir = join(SRC, "primitives", name);
      const files = readdirSync(dir);

      const ownedCss = files.filter((f) => f.endsWith(".css"));
      expect(entry.css.map(basename).sort(), `${name} css`).toEqual(ownedCss.sort());

      const ownedScripts = files.filter(
        (f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".d.ts"),
      );
      expect(entry.js.map((p) => basename(p).replace(/\.js$/, ".ts")).sort(), `${name} js`).toEqual(
        ownedScripts.sort(),
      );

      const ownedExamples = files.filter((f) => f.endsWith(".html"));
      expect(entry.examples.map(basename).sort(), `${name} examples`).toEqual(ownedExamples.sort());
    }
  });

  it("lists an optional font whole, and never loads one by itself", () => {
    const index = readFileSync(join(SRC, "index.css"), "utf8");
    expect(index).not.toContain("fonts/");
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      if (!entry.font) continue;
      for (const path of entry.font) expect(existsSync(join(SRC, path)), path).toBe(true);
      const dir = dirname(join(SRC, entry.font[0]!));
      expect(entry.font.map(basename).sort(), `${name} font`).toEqual(readdirSync(dir).sort());
      expect(readFileSync(join(SRC, "primitives", name, `${name}.css`), "utf8")).not.toContain(
        "@font-face",
      );
    }
  });

  it("references only files that exist", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      for (const path of [...entry.css, ...entry.examples]) {
        expect(existsSync(join(SRC, path)), `${name}: ${path}`).toBe(true);
      }
      for (const path of [...entry.js, ...entry.base]) {
        expect(existsSync(sourcePath(path)), `${name}: ${path}`).toBe(true);
      }
    }
  });
});

describe("dependency graph", () => {
  it("resolves every primitives reference, with no self-references", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      for (const dep of entry.primitives) {
        expect(PRIMITIVES[dep], `${name} -> ${dep}`).toBeDefined();
        expect(dep, `${name} depends on itself`).not.toBe(name);
      }
    }
  });

  it("covers the font roles, links, and prose its example fragments use", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      const closure = resolveClosure([name]);
      for (const example of entry.examples) {
        const html = readFileSync(join(SRC, example), "utf8");
        const uses = [
          ...(html.includes("data-font=") ? ["font"] : []),
          ...(/data-ui="[^"]*\blink\b/.test(html) ? ["link"] : []),
          ...(/data-ui="[^"]*\bprose\b/.test(html) ? ["prose"] : []),
        ];
        for (const used of uses) expect(closure, `${example} uses ${used}`).toContain(used);
      }
    }
  });

  it("is acyclic", () => {
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (name: string, trail: string[]): void => {
      if (done.has(name)) return;
      expect(visiting.has(name), `cycle: ${[...trail, name].join(" -> ")}`).toBe(false);
      visiting.add(name);
      for (const dep of PRIMITIVES[name]?.primitives ?? []) visit(dep, [...trail, name]);
      visiting.delete(name);
      done.add(name);
    };
    for (const name of Object.keys(PRIMITIVES)) visit(name, []);
  });

  it("covers every relative import of a primitive's scripts with base, core runtime, or a dependency", () => {
    const core = CORE_RUNTIME;
    /** Every script the vendored closure of `name` contains. */
    const closure = (name: string, seen = new Set<string>()): string[] => {
      if (seen.has(name)) return [];
      seen.add(name);
      const entry = PRIMITIVES[name]!;
      return [...entry.js, ...entry.base, ...entry.primitives.flatMap((dep) => closure(dep, seen))];
    };
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      const shipped = new Set([...core, ...closure(name)]);
      for (const script of entry.js) {
        const source = readFileSync(sourcePath(script), "utf8");
        for (const m of source.matchAll(/from\s+"(\.[^"]+)\.ts"/g)) {
          const imported = join(dirname(script), m[1]!).replace(/\\/g, "/") + ".js";
          expect(shipped, `${name}: ${script} imports ${imported}`).toContain(imported);
        }
      }
    }
  });

  it("never lists core runtime scripts as base dependencies", () => {
    const core = CORE_RUNTIME;
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      for (const path of entry.base) {
        expect(core, `${name}: ${path} is core runtime`).not.toContain(path);
      }
    }
  });
});

describe("core runtime", () => {
  const indexTs = readFileSync(join(SRC, "index.ts"), "utf8");

  it("lists scripts that exist", () => {
    for (const file of [
      ...CORE_RUNTIME,
      ...CORE_POLYFILLS.map((p) => p.file),
      ...CORE_FALLBACKS.flatMap((f) => [f.file, ...f.requires]),
    ]) {
      expect(existsSync(sourcePath(file)), file).toBe(true);
    }
  });

  it("with each primitive's base, covers every base script index.ts imports", () => {
    const reachable = new Set([
      ...CORE_RUNTIME,
      ...Object.values(PRIMITIVES).flatMap((entry) => entry.base),
    ]);
    for (const m of indexTs.matchAll(/^import "\.\/(base\/[a-z-]+)\.ts";$/gm)) {
      expect(reachable, `index.ts imports ${m[1]}`).toContain(`${m[1]}.js`);
    }
  });

  it("lists exactly the polyfills index.ts imports behind a CSS.supports gate", () => {
    const gated = [
      ...indexTs.matchAll(
        /!CSS\.supports\("([^"]+)", "([^"]+)"\)\) \{\s*void import\("\.\/(base\/[a-z-]+)\.ts"\)/g,
      ),
    ].map((m) => ({ file: `${m[3]}.js`, supports: [m[1], m[2]] }));
    expect(gated.length).toBeGreaterThan(0);
    expect(CORE_POLYFILLS).toEqual(gated);
  });

  it("lists every other dynamic import of index.ts as a fallback, with the scripts it requires", () => {
    const dynamic = [...indexTs.matchAll(/void import\("\.\/(base\/[a-z-]+)\.ts"\)/g)].map(
      (m) => `${m[1]}.js`,
    );
    const polyfills = new Set(CORE_POLYFILLS.map((p) => p.file));
    expect(CORE_FALLBACKS.map((f) => f.file).sort()).toEqual(
      dynamic.filter((file) => !polyfills.has(file)).sort(),
    );
    for (const { file, requires } of CORE_FALLBACKS) {
      const source = readFileSync(sourcePath(file), "utf8");
      for (const required of requires) {
        expect(existsSync(sourcePath(required)), required).toBe(true);
        const specifier = required.replace(/^base\//, "./").replace(/\.js$/, ".ts");
        expect(source, `${file} imports ${required}`).toContain(`"${specifier}"`);
      }
    }
  });
});

describe("cascade order", () => {
  it("matches the @import order of index.css exactly", () => {
    const indexCss = readFileSync(join(SRC, "index.css"), "utf8");
    const imported = [...indexCss.matchAll(/@import "\.\/primitives\/([a-z-]+)\//g)].map(
      (m) => m[1],
    );
    expect(CSS_CASCADE_ORDER).toEqual(imported);
  });

  it("BASE_CSS_PRE and BASE_CSS_POST are index.css's base imports around the primitives", () => {
    const css = readFileSync(join(SRC, "index.css"), "utf8");
    const base = [...css.matchAll(/@import "\.\/(base\/_[a-z0-9-]+\.css)"/g)].map((m) => m[1]);
    expect(base).toEqual([...BASE_CSS_PRE, ...BASE_CSS_POST]);
    const firstPrimitive = css.indexOf('@import "./primitives/');
    for (const file of BASE_CSS_PRE) expect(css.indexOf(file)).toBeLessThan(firstPrimitive);
    for (const file of BASE_CSS_POST) expect(css.indexOf(file)).toBeGreaterThan(firstPrimitive);
  });

  it("covers exactly the primitives that own css", () => {
    const withCss = Object.entries(PRIMITIVES)
      .filter(([, entry]) => entry.css.length > 0)
      .map(([name]) => name)
      .sort();
    expect([...CSS_CASCADE_ORDER].sort()).toEqual(withCss);
  });
});

describe("tag forms", () => {
  it("are ui- prefixed and each belongs to a primitive whose css or js mentions it", () => {
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      for (const tag of entry.tags ?? []) {
        expect(tag, `${name}: ${tag}`).toMatch(/^ui-[a-z-]+$/);
        const sources = [...entry.css, ...entry.js.map((js) => js.replace(/\.js$/, ".ts"))]
          .map((file) => readFileSync(join(SRC, file), "utf8"))
          .join("\n");
        expect(sources.includes(tag), `${name}: ${tag} not found in its css/js`).toBe(true);
      }
    }
  });
});

describe("bare specifiers", () => {
  it("are all pinned in head.ts's import map", () => {
    const pinned = new Set(ESM_DEPENDENCIES.map((dep) => dep.name));
    for (const [name, entry] of Object.entries(PRIMITIVES)) {
      for (const spec of entry.bare) {
        expect(pinned.has(spec), `${name}: ${spec} has no import-map pin`).toBe(true);
      }
    }
  });
});

describe("web-component script map", () => {
  it("only lists files reachable from a PRIMITIVES entry", () => {
    const known = new Set(
      Object.values(PRIMITIVES).flatMap((entry) => [...entry.js, ...entry.base]),
    );
    for (const [id, files] of Object.entries(WEB_COMPONENT_SCRIPT_FILES)) {
      for (const file of files ?? []) {
        expect(known.has(file), `${id}: ${file} not in PRIMITIVES`).toBe(true);
      }
    }
  });
});
