import { describe, expect, it } from "vite-plus/test";
import { parseBrand, projectRenamer, renameEdited, renameText, respell } from "./brand.ts";

const acme = { name: "acme" };
const shop = { name: "acme-shop" };

describe("renameText", () => {
  it("spells the name the way each use needs it", () => {
    expect(renameText("window.Zazz zazz:dialog-open defineZazzElement ZAZZ-1", shop)).toBe(
      "window.AcmeShop acme-shop:dialog-open defineAcmeShopElement ACME_SHOP-1",
    );
    expect(renameText("const zazzElement = 1; @supports (anchor-name: --zazz)", shop)).toBe(
      "const acmeShopElement = 1; @supports (anchor-name: --acme-shop)",
    );
  });

  it("turns package names into the plain name and keeps URLs working", () => {
    expect(renameText('from "@zazz-ui/core/head"; run `zazz-ui add`', acme)).toBe(
      'from "acme/head"; run `acme add`',
    );
    const cdn = "https://cdn.jsdelivr.net/npm/@zazz-ui/core@0.17.3/dist/zazz.css";
    expect(renameText(cdn, acme)).toBe(cdn);
    expect(renameText("e.g. https://zazz.sh.", acme)).toBe("e.g. https://example.com.");
  });

  it("changes nothing without a brand", () => {
    expect(renameText("window.Zazz", undefined)).toBe("window.Zazz");
  });
});

describe("parseBrand", () => {
  it("takes lowercase hyphenated names, and the kit's own as none", () => {
    expect(parseBrand("acme-shop")).toEqual(shop);
    expect(parseBrand("zazz")).toBeUndefined();
  });

  it.each(["Acme", "acme shop", "2go", "acme-", "../x", "my-zazz"])("rejects %s", (name) => {
    expect(() => parseBrand(name)).toThrow();
  });

  it.each(["event", "map", "node", "toaster"])("rejects %s, which is a global", (name) => {
    expect(() => parseBrand(name)).toThrow(/own/);
  });
});

describe("renameEdited", () => {
  const isKitFile = (file: string) => file === "base/zazz-element.js";

  it("renames the kit's imports and leaves the user's own paths", () => {
    const text = [
      'import "./base/zazz-element.js";',
      'import "../../zazz-setup.js";',
      '@import "../zazz-overrides.css" layer(overrides);',
      "background: url(/img/zazz-logo.svg);",
      "/* Zazz */",
    ].join("\n");
    expect(renameEdited(text, acme, "index.js", isKitFile)).toBe(
      text.replace("base/zazz-element", "base/acme-element").replace("/* Zazz */", "/* Acme */"),
    );
  });
});

describe("projectRenamer", () => {
  const names = ["zazz:resizable:", "zazz:dialog-open", "zazz-resizable-"];

  it("renames what code uses of the kit and nothing else", () => {
    const rename = projectRenamer(names, undefined, acme);
    const source = [
      'document.addEventListener("zazz:dialog-open", run);',
      "window.Zazz.refresh(el); Zazz.refresh();",
      'import { ZazzElement } from "./zazz/base/zazz-element.js";',
      'localStorage.getItem("zazz:resizable:" + id);',
    ].join("\n");
    expect(rename(source)).toEqual({
      output: [
        'document.addEventListener("acme:dialog-open", run);',
        "window.Acme.refresh(el); Acme.refresh();",
        'import { AcmeElement } from "./zazz/base/acme-element.js";',
        'localStorage.getItem("acme:resizable:" + id);',
      ].join("\n"),
      count: 6,
    });
    const own = 'class="zazz-hero" on("zazz:dialog-open-mine") <h1>Zazz it up</h1>';
    expect(rename(own)).toEqual({ output: own, count: 0 });
  });

  it("follows a moved directory only into the kit's files", () => {
    const rename = projectRenamer(names, undefined, acme, { from: "zazz", to: "acme" });
    expect(rename('href="/zazz/index.css" src="/zazz/photo.png" "my-zazz/index.css"').output).toBe(
      'href="/acme/index.css" src="/zazz/photo.png" "my-zazz/index.css"',
    );
  });
});

describe("respell", () => {
  it("swaps whole words only", () => {
    expect(respell("Acme acme:x acme-element defineAcmeElement acmeish", acme, shop)).toBe(
      "AcmeShop acme-shop:x acme-shop-element defineAcmeShopElement acmeish",
    );
  });
});
