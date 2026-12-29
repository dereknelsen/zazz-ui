import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { releases, type Release } from "../releases.ts";
import { PKG_ROOT } from "./kit.ts";
import { currentRelease, pageStatus, releaseLinks, statusLabel } from "./releases.ts";

const button = "/api/primitives/button/";
const meter = "/api/primitives/meter/";
const card = "/api/primitives/card/";
const tokens = "/api/foundations/tokens/";
const fixture: Release[] = [
  { version: "0.18.1", added: [], updated: [meter, button] },
  { version: "0.18.0", added: [meter], updated: [tokens, button] },
  { version: "0.17.0", added: [card], updated: [] },
];

describe("currentRelease", () => {
  it("merges the newest minor's releases and keeps an added page new", () => {
    expect(currentRelease(fixture)).toEqual({
      version: "0.18",
      added: [meter],
      updated: [button, tokens],
    });
  });

  it("is undefined with nothing registered", () => {
    expect(currentRelease([])).toBeUndefined();
    expect(pageStatus(undefined, button)).toBeUndefined();
  });
});

describe("pageStatus", () => {
  it("reads the current minor only", () => {
    const current = currentRelease(fixture);
    expect([meter, button, card].map((p) => pageStatus(current, p))).toEqual([
      "new",
      "updated",
      undefined,
    ]);
  });
});

describe("statusLabel", () => {
  it("says primitive only for one", () => {
    expect(statusLabel("new", meter)).toBe("New primitive");
    expect(statusLabel("new", tokens)).toBe("New page");
    expect(statusLabel("updated", meter)).toBe("Recently updated");
  });
});

describe("releaseLinks", () => {
  const pages = [
    { title: "Tokens", url: tokens, section: "API: Foundations" },
    { title: "Meter", url: meter, section: "API: Primitives" },
    { title: "Button", url: button, section: "API: Primitives" },
  ];

  it("lists new pages first and primitives before other pages", () => {
    const links = releaseLinks(fixture[1], pages);
    expect(links.map((l) => [l.title, l.section, l.status])).toEqual([
      ["Meter", "Primitives", "new"],
      ["Button", "Primitives", "updated"],
      ["Tokens", "Foundations", "updated"],
    ]);
  });

  it("rejects a path with no page", () => {
    expect(() => releaseLinks(fixture[2], pages)).toThrow(card);
  });
});

/** The registry against the changelog: a release can't ship without its entry. */
describe("the release registry", () => {
  /** The last release before the registry existed. */
  const BASELINE = "0.17.2";
  const CONTENT = path.join(import.meta.dirname, "../content");
  const hasPage = (href: string): boolean => {
    const file = path.join(CONTENT, href.replace(/\/$/, ""));
    return existsSync(`${file}.mdoc`) || existsSync(path.join(file, "index.mdoc"));
  };

  // Dated versions only: `## X.Y.Z (unreleased)` is still in development.
  const changelog = readFileSync(path.join(PKG_ROOT, "CHANGELOG.md"), "utf8");
  const released = changelog
    .split(/^## /m)
    .slice(1)
    .flatMap((block) => {
      const version = /^(\d+\.\d+\.\d+) \(\d{4}-/.exec(block)?.[1];
      const scopes = [...block.matchAll(/^### (\S+)$/gm)].map((m) => m[1]);
      return version ? [{ version, scopes }] : [];
    });
  const sinceBaseline = released.slice(
    0,
    released.findIndex((r) => r.version === BASELINE),
  );

  it("has an entry for every released version, newest first", () => {
    expect(releases.map((r) => r.version)).toEqual(sinceBaseline.map((r) => r.version));
  });

  it("lists every primitive the changelog names, and only real pages", () => {
    for (const { version, scopes } of sinceBaseline) {
      const entry = releases.find((r) => r.version === version);
      const listed = [...(entry?.added ?? []), ...(entry?.updated ?? [])];
      const primitives = scopes.map((s) => `/api/primitives/${s}/`).filter(hasPage);
      expect(
        primitives.filter((p) => !listed.includes(p)),
        version,
      ).toEqual([]);
      expect(
        listed.filter((p) => !hasPage(p)),
        version,
      ).toEqual([]);
      expect(new Set(listed).size, version).toBe(listed.length);
    }
  });

  it("has a post for every new minor, and every post's release is registered", () => {
    const dir = path.join(CONTENT, "blog");
    const named = readdirSync(dir).flatMap(
      (f) => /^release: "(.+)"$/m.exec(readFileSync(path.join(dir, f), "utf8"))?.[1] ?? [],
    );
    const versions = releases.map((r) => r.version);
    expect(named.filter((v) => !versions.includes(v))).toEqual([]);
    expect(versions.filter((v) => v.endsWith(".0") && !named.includes(v))).toEqual([]);
  });
});
