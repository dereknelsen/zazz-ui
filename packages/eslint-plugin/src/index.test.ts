/**
 * @fileoverview The lint rules raise the `<ui-debug>` audit's findings on the
 * declaration or attribute they are about, with its fixes and suggestions.
 */

import html from "@html-eslint/eslint-plugin";
import { Linter } from "eslint";
import { describe, expect, it } from "vite-plus/test";
import zazz from "./index.ts";

const linter = new Linter({ configType: "flat" });
const configWith = (rules: Linter.RulesRecord) =>
  [
    { files: ["**/*.html"], plugins: { html, zazz }, language: "html/html", rules },
  ] as Linter.Config[];
// the audit cases write styles on one line; style-format has its own config
const config = configWith({
  ...zazz.configs.recommended.rules,
  "zazz/style-format": "off",
});
const formatConfig = configWith({ "zazz/style-format": "warn" });

function lint(code: string) {
  return linter.verify(code, config, "page.html");
}

/** `[rule, underlined text]` per message. */
function findings(code: string): [string, string][] {
  const lines = code.split("\n");
  const offset = (line: number, column: number) =>
    lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0) + column - 1;
  return lint(code).map((message) => [
    message.ruleId!.replace("zazz/", ""),
    code.slice(offset(message.line, message.column), offset(message.endLine!, message.endColumn!)),
  ]);
}

describe("@zazz-ui/eslint-plugin", () => {
  it("is silent on well-formed markup", () => {
    expect(
      lint(
        `<div data-ui="button" data-button-variant="ghost" style="--w: 4; --w--md: 6rem; --bg: red; --bg--hover: blue"></div>`,
      ),
    ).toEqual([]);
  });

  it("skips an attribute with no name and audits the rest of the tag", () => {
    expect(findings(`<div data-ui="card" ="x" style="--foo: 1"></div>`)).toEqual([
      ["unknown-utility", "--foo: 1"],
    ]);
  });

  it("underlines the declaration in style, across lines", () => {
    const code = `<span\n  style="\n    --text: red;\n    --font-weight: 300;\n    --grid-cols: 1fr 2fr;\n    --foo: 1\n  "\n></span>`;
    expect(findings(code)).toEqual([
      ["not-integer", "--grid-cols: 1fr 2fr"],
      ["unknown-utility", "--foo: 1"],
    ]);
    expect(lint(code)[0]).toMatchObject({ line: 5, column: 5 });
  });

  it("reports the same messages as <ui-debug>", () => {
    expect(lint(`<div style="--w--md: 4"></div>`).map((m) => m.message)).toEqual([
      "`--w--md` has no base `--w`; the tier only overrides a base.",
    ]);
  });

  it("reads identities and hooks from the generated lint data", () => {
    expect(findings(`<button data-ui="button" style="--bg: red"></button>`)).toEqual(
      expect.arrayContaining([["flattens-state", "--bg: red"]]),
    );
    expect(findings(`<button data-button-variant="primary"></button>`)).toEqual([
      ["attribute-outside-identity", `data-button-variant="primary"`],
    ]);
    expect(lint(`<div data-ui="dialog"><div><h2 data-dialog-size="sm"></h2></div></div>`)).toEqual(
      [],
    );
  });

  it("lets a custom-command invoker carry its target's attributes", () => {
    expect(
      lint(`<button commandfor="t" command="--toast" data-toaster-title="Saved"></button>`),
    ).toEqual([]);
    expect(
      findings(`<button commandfor="d" command="show-modal" data-toaster-title="x"></button>`),
    ).toEqual([["attribute-outside-identity", `data-toaster-title="x"`]]);
    // only the identity the command names: --toast is the toaster's, not the dialog's
    expect(
      findings(`<button commandfor="t" command="--toast" data-dialog-size="sm"></button>`),
    ).toEqual([["attribute-outside-identity", `data-dialog-size="sm"`]]);
  });

  it("asks a form field for an id or a name", () => {
    expect(
      findings(
        `<input type="email"><select></select><textarea name=""></textarea><input type="submit">`,
      ),
    ).toEqual([
      ["field-id-or-name", `<input type="email">`],
      ["field-id-or-name", `<select></select>`],
      ["field-id-or-name", `<textarea name=""></textarea>`],
    ]);
    expect(lint(`<input name="email"><select id="size"></select><button></button>`)).toEqual([]);
  });

  it("checks border colors without a browser", () => {
    expect(findings(`<div style="--border: 1px solid red; --border-b: rde"></div>`)).toEqual([
      ["border-value", "--border: 1px solid red"],
      ["border-value", "--border-b: rde"],
    ]);
    expect(lint(`<div style="--border: currentColor; --border-t: rebeccapurple"></div>`)).toEqual(
      [],
    );
  });

  it("fixes retired text-* tokens into data-font and the link identity", () => {
    const fixed = linter.verifyAndFix(
      `<p data-ui="text-sm">a</p>\n<span data-ui="badge text-xs">b</span>\n<a data-ui="text-sm text-link" href="#">c</a>`,
      config,
      "page.html",
    );
    expect(fixed.output).toBe(
      `<p data-font="sm">a</p>\n<span data-ui="badge" data-font="xs">b</span>\n<a data-ui="link" data-font="sm" href="#">c</a>`,
    );
    expect(fixed.messages).toEqual([]);
    // a retired token with no attribute rewrite is reported and left alone
    expect(linter.verifyAndFix(`<p data-ui="sr-only">a</p>`, config, "page.html").fixed).toBe(
      false,
    );
  });

  it("reports a data-font value that is not a role", () => {
    expect(findings(`<p data-font="huge">a</p><p data-font="sm">b</p>`)).toEqual([
      ["font-role", `data-font="huge"`],
    ]);
  });

  it("rewrites a scale number on a hook as the length it stood for", () => {
    const fixed = linter.verifyAndFix(
      `<nav style="--ui-button-px: 2; --ui-table-cell-py: 3; --p: 4"></nav>`,
      config,
      "page.html",
    );
    expect(fixed.output).toBe(
      `<nav style="--ui-button-px: var(--space-xs); --ui-table-cell-py: calc(var(--spacing) * 3); --p: 4"></nav>`,
    );
    expect(fixed.messages).toEqual([]);
  });

  it("fixes whitespace before the colon and suggests the template form", () => {
    const fixed = linter.verifyAndFix(`<div style="--w  : 4"></div>`, config, "page.html");
    expect(fixed.output).toBe(`<div style="--w: 4"></div>`);
    const after = linter.verifyAndFix(
      `<div style="--w:auto; --font-weight--md:strong; --p:4"></div>`,
      config,
      "page.html",
    );
    expect(after.output).toBe(`<div style="--w: auto; --font-weight--md: strong; --p:4"></div>`);
    const [message] = lint(`<div style="--grid-cols: 1fr 1fr"></div>`);
    expect(message!.suggestions?.[0]?.desc).toBe("Write `--template-cols: 1fr 1fr`.");
    expect(message!.suggestions?.[0]?.fix.text).toBe("--template-cols: 1fr 1fr");
  });

  describe("--grid-cols: subgrid moved to the display", () => {
    /** The style attribute after the one finding's suggestion is applied. */
    function rewritten(style: string): string {
      const code = `<div style="${style}"></div>`;
      const messages = lint(code);
      expect(messages.map((message) => message.ruleId)).toEqual(["zazz/not-integer"]);
      const { range, text } = messages[0]!.suggestions![0]!.fix;
      const fixed = code.slice(0, range[0]) + text + code.slice(range[1]);
      return fixed.slice(`<div style="`.length, -`"></div>`.length);
    }

    it("folds the keyword into a grid display, in either order", () => {
      expect(rewritten("--display: grid; --grid-cols: subgrid; --col-span: 3")).toBe(
        "--display: subgrid-col; --col-span: 3",
      );
      expect(rewritten("--display: grid; --gap: 4; --grid-rows: subgrid")).toBe(
        "--display: subgrid-row; --gap: 4",
      );
      expect(rewritten("--grid-cols: subgrid; --gap: 4; --display: grid")).toBe(
        "--gap: 4; --display: subgrid-col",
      );
    });

    it("joins the second axis into subgrid", () => {
      expect(rewritten("--display: subgrid-col; --grid-rows: subgrid")).toBe("--display: subgrid");
    });

    it("drops the count where the display already takes that axis, and folds into the last display", () => {
      expect(rewritten("--display: subgrid-col; --grid-cols: subgrid; --gap: 4")).toBe(
        "--display: subgrid-col; --gap: 4",
      );
      expect(rewritten("--display: subgrid; --grid-rows: subgrid")).toBe("--display: subgrid");
      expect(rewritten("--display: block; --display: grid; --grid-cols: subgrid")).toBe(
        "--display: block; --display: subgrid-col",
      );
    });

    it("writes the display at the tier the count named", () => {
      expect(rewritten("--display: grid; --grid-cols: 2; --grid-cols--md: subgrid")).toBe(
        "--display: grid; --grid-cols: 2; --display--md: subgrid-col",
      );
      expect(rewritten("--display: block; --grid-cols--md: subgrid; --display--md: grid")).toBe(
        "--display: block; --display--md: subgrid-col",
      );
    });

    it("falls back to the raw template beside another display", () => {
      expect(rewritten("--display: inline-grid; --grid-cols: subgrid")).toBe(
        "--display: inline-grid; --template-cols: subgrid",
      );
    });
  });

  it("checks scroll-mode data-navigation-persist on whole pages too", () => {
    expect(
      findings(
        `<html data-navigation="swap"><body><nav data-navigation-persist="a" data-navigation-persist-mode="scroll"></nav><nav data-navigation-persist="a" data-navigation-persist-mode="scroll"></nav></body></html>`,
      ).map(([, source]) => source),
    ).toEqual([`data-navigation-persist="a"`]);
    expect(
      findings(
        `<html data-navigation="swap"><body><nav data-navigation-persist-mode="scroll"></nav></body></html>`,
      ).map(([, source]) => source),
    ).toEqual([`data-navigation-persist-mode="scroll"`]);
  });

  it("checks data-navigation-persist on whole pages only", () => {
    expect(lint(`<div data-navigation-persist="cart"></div>`)).toEqual([]);
    expect(
      findings(`<html><body><div data-navigation-persist="cart"></div></body></html>`),
    ).toEqual([["persist", `data-navigation-persist="cart"`]]);
    expect(
      findings(
        `<html data-navigation="swap"><body><p data-navigation-persist="a"></p><p data-navigation-persist="a"></p><section data-navigation-persist="outer"><span data-navigation-persist="inner"></span></section></body></html>`,
      ).map(([, text]) => text),
    ).toEqual([`data-navigation-persist="a"`, `data-navigation-persist="inner"`]);
  });

  it("checks resizable groups across the file", () => {
    const group = `<ui-resizable data-resizable-persist="app"><div id="a" data-resizable-slot="panel"></div></ui-resizable>`;
    expect(findings(group)).toEqual([]);
    expect(findings(group + group)).toEqual([["resizable", `data-resizable-persist="app"`]]);
  });

  it("checks sidebars, and leaves the layout of one in a file of its own alone", () => {
    const aside = `<aside data-ui="sidebar" popover="auto" aria-label="Sidebar"></aside>`;
    expect(findings(aside)).toEqual([]);
    expect(findings(`<ui-resizable data-ui="sidebar-layout">${aside}</ui-resizable>`)).toEqual([
      ["sidebar", `data-ui="sidebar"`],
    ]);
  });

  it("checks mobile menus", () => {
    const menu = (inner: string) =>
      `<div data-ui="sidebar mobile-menu" popover="auto" aria-label="Menu">${inner}</div>`;
    expect(findings(menu(`<button type="button" data-sidebar-slot="close"></button>`))).toEqual([]);
    expect(findings(menu(""))).toEqual([["sidebar", `data-ui="sidebar mobile-menu"`]]);
  });

  it("checks menus", () => {
    const panel = `<div data-menu-slot="popover" popover="auto"><menu><li><button type="button">Rename</button></li></menu></div>`;
    expect(findings(`<ui-context-menu>${panel}</ui-context-menu>`)).toEqual([
      ["menu", `data-menu-slot="popover"`],
    ]);
    expect(findings(`<ui-menu data-menu-pattern="actions">${panel}</ui-menu>`)).toEqual([]);
  });

  it("checks lightboxes, and leaves a fragment's missing wrapper alone", () => {
    const trigger = `<button type="button" data-lightbox-slot="trigger"></button>`;
    expect(findings(trigger)).toEqual([]);
    expect(findings(`<html><body>${trigger}</body></html>`)).toEqual([
      ["lightbox", `data-lightbox-slot="trigger"`],
    ]);
    expect(findings(`<ui-lightbox><div data-lightbox-slot="gallery"></div></ui-lightbox>`)).toEqual(
      [["lightbox", `data-lightbox-slot="gallery"`]],
    );
  });

  it("recommends an error for a declaration that does nothing and a warning for the rest", () => {
    const { rules } = zazz.configs.recommended;
    expect(rules).toMatchObject({
      "zazz/unknown-utility": "error",
      "zazz/tier-unsupported": "error",
      "zazz/tier-without-base": "error",
      "zazz/whitespace-after-colon": "error",
      "zazz/flattens-state": "warn",
      "zazz/style-format": "warn",
    });
  });

  it("skips <ui-debug>", () => {
    expect(lint(`<ui-debug data-debug-domains="localhost" style="--foo: 1"></ui-debug>`)).toEqual(
      [],
    );
  });

  describe("style-format", () => {
    const format = (code: string) => linter.verifyAndFix(code, formatConfig, "page.html");

    it("reorders into cascade order on fix", () => {
      const code = `<div\n  style="\n    --text: red;\n    --p: 4;\n    --display: flex;\n  "\n></div>`;
      expect(linter.verify(code, formatConfig, "page.html").map((m) => m.message)).toEqual([
        "Style utilities are not formatted (cascade order, one per line).",
      ]);
      expect(format(code).output).toBe(
        `<div\n  style="\n    --display: flex;\n    --p: 4;\n    --text: red;\n  "\n></div>`,
      );
    });

    it("indents from the attribute when the tag is already broken across lines", () => {
      expect(format(`<div\n  id="x"\n  style="--b: 2; --a: 1"\n>`).output).toBe(
        `<div\n  id="x"\n  style="\n    --b: 2;\n    --a: 1;\n  "\n>`,
      );
    });

    it("leaves comments, scripts, and text that only looks like an attribute alone", () => {
      const code = `<!-- <a style="--p: 1; --display: flex"> --><script>el.setAttribute("style", "--p: 1; --display: flex")</script><code>style="--p: 1; --display: flex"</code>`;
      expect(format(code).output).toBe(code);
    });

    it("expands a one-line style under the tag's indent", () => {
      expect(format(`  <p style="--py:2;--px: 4">a</p>`).output).toBe(
        `  <p style="\n      --px: 4;\n      --py: 2;\n    ">a</p>`,
      );
    });

    it("is silent on a formatted style and on a single declaration", () => {
      expect(
        linter.verify(
          `<p\n  style="\n    --px: 4;\n    --py: 2;\n  "\n>a</p><p style="--px: 4">b</p>`,
          formatConfig,
          "page.html",
        ),
      ).toEqual([]);
    });
  });
});
