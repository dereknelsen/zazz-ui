"use strict";

/**
 * @fileoverview `<ui-debug>`: domain gating and the
 * documented warning, plus one case per audit warning, through the pure
 * `audit()` seam.
 */

import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { stateHooks } from "./audit-core.ts";
import { DEBUG_WARNING, audit, navigationReport } from "./debug.ts";

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

/** Messages the audit raises for `html`, joined so substring checks read well. */
const IDENTITIES = [
  "button",
  "button-group",
  "field",
  "field-group",
  "radio-group",
  "carousel",
  "dialog",
  "otp",
  "reveal",
];

const ROLES = ["display", "h1", "h2", "h3", "2xl", "lg", "md", "sm", "xs", "eyebrow"];

function warningsFor(html: string, hooks: Record<string, string[]> = {}): string[] {
  const root = mount(`<div>${html}</div>`);
  return audit(root, { hooks, identities: IDENTITIES, roles: ROLES }).map(
    (warning) => warning.message,
  );
}

describe("resizable groups", () => {
  const PANEL = `<div id="a" data-resizable-slot="panel"></div>`;
  const HANDLE = `<div data-resizable-slot="handle" role="separator" aria-label="A"></div>`;
  const group = (inner: string, attributes = "") =>
    `<ui-resizable ${attributes}>${inner}</ui-resizable>`;

  it("has nothing to say about a sound group, saved and nested ones included", () => {
    const inner = group(`<div id="c" data-resizable-slot="panel"></div>`, 'data-ui="resizable"');
    const outer = `${PANEL}${HANDLE}<div id="b" data-resizable-slot="panel" style="--flex: 0 1 16rem">${inner}</div>`;
    expect(warningsFor(group(outer, 'data-resizable-persist="app"'))).toEqual([]);
  });

  it("asks for a name on each handle", () => {
    const bare = `<div data-resizable-slot="handle" role="separator"></div>`;
    expect(warningsFor(group(PANEL + bare + PANEL)).join()).toContain("no name");
  });

  it("flags a button in a handle, at any depth", () => {
    const handle = HANDLE.replace(
      "></div>",
      `><span><button type="button">x</button></span></div>`,
    );
    expect(warningsFor(group(PANEL + handle + PANEL)).join()).toContain("in a handle has no name");
  });

  it("asks for an id on the panels of a saved group only", () => {
    const panels = `<div data-resizable-slot="panel"></div>`;
    expect(warningsFor(group(panels))).toEqual([]);
    expect(warningsFor(group(panels, 'data-resizable-persist="app"')).join()).toContain("no `id`");
  });

  it("flags a persist id two groups share", () => {
    const saved = group(PANEL, 'data-resizable-persist="app"');
    expect(warningsFor(saved + saved).join()).toContain("used twice");
  });

  it("flags a group where every panel is sized, but not one whose tier may take a share", () => {
    const sized = (style: string) =>
      group(`<div data-resizable-slot="panel" style="${style}"></div>`.repeat(2));
    expect(warningsFor(sized("--flex: 0 1 16rem")).join()).toContain("nothing takes the space");
    expect(warningsFor(sized("--flex: 0 1 16rem; --flex--md: 1"))).toEqual([]);
    expect(warningsFor(sized("--flex: 2"))).toEqual([]);
  });
});

describe("sidebars", () => {
  const CLOSE = `<button type="button" data-sidebar-slot="close" aria-label="Close"></button>`;
  const ICON = `<svg></svg>`;
  const LABEL = `<span data-tree-slot="label">Home</span>`;
  const item = (inner: string) => `<li data-tree-slot="item">${inner}</li>`;
  const page = (inner: string, aside = 'popover="auto" aria-label="Sidebar"', layout = "") =>
    `<ui-resizable data-ui="sidebar-layout" ${layout}><aside data-ui="sidebar" ${aside}>${inner}</aside></ui-resizable>`;
  const RAIL = 'popover="auto" aria-label="Sidebar" data-sidebar-collapse="icon"';

  it("has nothing to say about a sound one", () => {
    expect(warningsFor(page(CLOSE))).toEqual([]);
    expect(warningsFor(page("", undefined, 'data-sidebar-breakpoint="none"'))).toEqual([]);
  });

  it("asks for a popover, a name, a layout, and a close button", () => {
    expect(warningsFor(page(CLOSE, 'aria-label="a"')).join()).toContain("popover");
    expect(warningsFor(page(CLOSE, 'popover="auto"')).join()).toContain("no name");
    expect(
      warningsFor(`<aside data-ui="sidebar" popover="auto" aria-label="a"></aside>`).join(),
    ).toContain("sidebar-layout");
    expect(warningsFor(page("")).join()).toContain("no close button");
  });

  describe("mobile menus", () => {
    const menu = (inner = CLOSE) =>
      `<div data-ui="sidebar mobile-menu" popover="auto" role="dialog" aria-modal="true" aria-label="Menu">${inner}</div>`;

    it("needs no layout, and still needs a close button", () => {
      expect(warningsFor(menu())).toEqual([]);
      expect(warningsFor(menu("")).join()).toContain("no close button");
    });

    it("can't be in a layout, at any depth", () => {
      const layout = `<ui-resizable data-ui="sidebar-layout"><main>${menu()}</main></ui-resizable>`;
      expect(warningsFor(layout).join()).toContain("Move it out of the layout");
    });

    it("names what replaces the dialog and each of its slots", () => {
      const old = `<dialog data-ui="dialog mobile-menu"><div data-mobile-menu-slot="viewport"><div data-mobile-menu-slot="header"></div><div data-mobile-menu-slot="body"></div><div data-mobile-menu-slot="footer"></div></div></dialog>`;
      const found = warningsFor(old);
      expect(found).toHaveLength(5);
      expect(found.join()).toContain('data-ui="sidebar mobile-menu"');
      expect(found.join()).toContain('data-sidebar-slot="content"');
    });
  });

  it("asks for an icon in each row a rail shows, and in no other", () => {
    const rail = (inner: string) =>
      warningsFor(page(`${CLOSE}<ul data-ui="tree">${inner}</ul>`, RAIL));
    const marker = `<svg data-tree-slot="marker"></svg>`;
    const branch = (icon: string) =>
      item(
        `<details><summary>${marker}${icon}${LABEL}</summary><ul>${item(`<a href="#">${LABEL}</a>`)}</ul></details>`,
      );
    expect(rail(item(`<a href="#">${ICON}${LABEL}</a>`) + branch(ICON))).toEqual([]);
    expect(rail(item(`<a href="#">${LABEL}</a>`))).toHaveLength(1);
    expect(rail(branch(""))).toHaveLength(1);
    const split = `<a href="#">${ICON}${LABEL}</a><details><summary aria-label="a">${marker}</summary></details>`;
    expect(rail(item(split))).toEqual([]);
    const plain = page(`${CLOSE}<ul data-ui="tree">${item(`<a href="#">${LABEL}</a>`)}</ul>`);
    expect(warningsFor(plain)).toEqual([]);
  });
});

describe("lightboxes", () => {
  const STAGE = `<dialog data-lightbox-slot="stage" aria-label="Photos"><div id="a" data-lightbox-slot="target"></div></dialog>`;
  const trigger = (attributes = "") =>
    `<button type="button" data-lightbox-slot="trigger" ${attributes}></button>`;
  const lightbox = (inner: string) => `<ui-lightbox>${inner}</ui-lightbox>`;

  it("has nothing to say about a sound lightbox", () => {
    const link = `<a href="/a.jpg" data-lightbox-slot="trigger"></a>`;
    const triggers = trigger() + trigger('data-lightbox-target-id="a"') + link;
    expect(warningsFor(lightbox(`<div>${triggers}</div>${STAGE}`))).toEqual([]);
  });

  it.each(["dialog", "gallery", "slide", "thumbs", "thumb", "thumb-content", "thumbs-prev"])(
    "names what replaces the %s slot",
    (slot) => {
      const old = `<div data-lightbox-slot="${slot}"></div>`;
      expect(warningsFor(lightbox(old + STAGE)).join()).toMatch(/is gone\. (Use|Remove)/);
    },
  );

  it("flags the carousel's thumbs slot, in a lightbox or not", () => {
    const old = `<div data-ui="carousel"><div data-carousel-slot="thumbs"></div></div>`;
    expect(warningsFor(old).join()).toContain('data-carousel-dots-variant="thumbnails"');
  });

  it("flags a target id that is not in this lightbox's stage", () => {
    const elsewhere = `<p id="b"></p>`;
    const markup = lightbox(elsewhere + trigger('data-lightbox-target-id="b"') + STAGE);
    expect(warningsFor(markup).join()).toContain('Nothing in the stage has `id="b"`');
  });

  it("flags a trigger a keyboard can't press", () => {
    const image = `<img alt="" data-lightbox-slot="trigger" />`;
    const anchor = `<a data-lightbox-slot="trigger"></a>`;
    expect(warningsFor(lightbox(image + STAGE)).join()).toContain("can't press");
    expect(warningsFor(lightbox(anchor + STAGE)).join()).toContain("can't press");
  });

  it("flags a trigger with no lightbox or no stage", () => {
    expect(warningsFor(trigger()).join()).toContain("not inside a `<ui-lightbox>`");
    expect(warningsFor(lightbox(trigger())).join()).toContain("has no `<dialog");
    // an outer stage is not the inner lightbox's
    expect(warningsFor(lightbox(lightbox(trigger()) + STAGE)).join()).toContain("has no `<dialog");
  });

  it("flags a stage with no name, and one that is not a dialog", () => {
    const unnamed = STAGE.replace(' aria-label="Photos"', "");
    expect(warningsFor(lightbox(unnamed)).join()).toContain("no name");
    expect(warningsFor(lightbox(`<div data-lightbox-slot="stage"></div>`)).join()).toContain(
      "The stage is the `<dialog>`",
    );
  });
});

describe("menus", () => {
  const context = (inner: string, name = 'aria-label="File actions"') =>
    `<ui-context-menu><div data-context-menu-slot="trigger"></div><div data-menu-slot="popover" popover="auto"><menu ${name}>${inner}</menu></div></ui-context-menu>`;
  const menu = (inner: string, attrs = 'data-menu-pattern="actions"') =>
    `<ui-menu ${attrs}><div data-menu-slot="popover" popover="auto"><menu>${inner}</menu></div></ui-menu>`;
  const ITEM = `<li><button type="button">Rename</button></li>`;
  const CHECK = `<li><label><input type="checkbox" id="c" /> Grid</label></li>`;
  const FIELD = `<li><input type="search" id="f" aria-label="Find" /></li>`;

  it("has nothing to say about a sound one", () => {
    expect(warningsFor(context(ITEM + CHECK))).toEqual([]);
    expect(warningsFor(menu(ITEM + CHECK))).toEqual([]);
    expect(warningsFor(menu(FIELD, "")), "a disclosure may hold a field").toEqual([]);
  });

  it("asks a context menu for a panel and a name", () => {
    const empty = `<ui-context-menu><p data-context-menu-slot="trigger"></p><p data-context-menu-slot="trigger"></p></ui-context-menu>`;
    expect(warningsFor(empty)).toHaveLength(1);
    expect(warningsFor(empty).join()).toContain("no panel");
    expect(warningsFor(context(ITEM, "")).join()).toContain("no name");
  });

  it("finds what the arrow keys skip in a menu of actions, submenus included", () => {
    expect(warningsFor(context(FIELD)).join()).toContain("skip this");
    expect(warningsFor(menu(FIELD)).join()).toContain("skip this");
    expect(warningsFor(menu(`<li>${menu(FIELD, "")}</li>`))).toHaveLength(1);
  });
});

describe("stateHooks", () => {
  const css = `:root {
    --ui-button-bg--hover: red;
    --ui-button-bg--current: initial;
    --ui-toggle-bg--current: var(--ui-button-bg--current);
    --ui-toggle-bg--checked: blue;
    --ui-toggle-bg--checked-hover: navy;
  }`;

  it("lists the hooks with a look, and folds the checked refinements into checked", () => {
    expect(stateHooks(css)).toEqual({ button: ["bg--hover"], toggle: ["bg--checked"] });
  });

  it("lists an unset hook, and one that follows it, once a theme sets it", () => {
    expect(stateHooks(`${css} .theme { --ui-button-bg--current: green }`)).toEqual({
      button: ["bg--hover", "bg--current"],
      toggle: ["bg--current", "bg--checked"],
    });
  });
});

describe("exact-value keywords", () => {
  it.each(["--text-wrap:truncate", "--text-wrap--md:truncate", "--display:grid-pile"])(
    "%s needs the space its gate matches",
    (declaration) => {
      expect(warningsFor(`<div style="${declaration}"></div>`).join()).toMatch(/space/);
    },
  );
});

describe("data-font roles", () => {
  it("accepts a role the kit styles", () => {
    expect(warningsFor(`<p data-font="sm">a</p><h3 data-font="lg">b</h3>`)).toEqual([]);
  });

  it("names the roles when the value is not one", () => {
    expect(warningsFor(`<p data-font="huge">a</p>`)).toEqual([
      expect.stringMatching(/`data-font="huge"` is not a typography role.*`display`.*`eyebrow`/),
    ]);
    expect(warningsFor(`<p data-font="">a</p>`)).toEqual([
      expect.stringMatching(/`data-font` needs a role/),
    ]);
  });

  it("takes one role, not a list", () => {
    expect(warningsFor(`<p data-font="sm lg">a</p>`)).toEqual([
      expect.stringMatching(/takes one role.*`sm lg`/),
    ]);
  });

  it("points an old token spelling at the bare role", () => {
    expect(warningsFor(`<p data-font="text-sm">a</p>`)).toEqual([
      expect.stringMatching(/Write `data-font="sm"`/),
    ]);
    expect(warningsFor(`<a data-font="link">a</a>`)).toEqual([
      expect.stringMatching(/A link is an identity: `data-ui="link"`/),
    ]);
  });

  it("lists the roles in scale order, whatever order they were read in", () => {
    const root = mount(`<div><p data-font="huge">a</p></div>`);
    const [warning] = audit(root, {
      hooks: {},
      identities: [],
      roles: ["sm", "2xl", "h1", "display"],
    });
    expect(warning!.message).toContain("`display`, `h1`, `2xl`, `sm`");
  });

  it("reads the roles from the page's stylesheets, and stays quiet when they are unknown", () => {
    const root = mount(`<div><p data-font="huge">a</p><p data-font="sm">b</p></div>`);
    const sheet = document.createElement("style");
    sheet.textContent = `[data-font="sm"], [data-font="lg"] { font-size: 1rem }`;
    document.head.append(sheet);
    try {
      expect(audit(root).map((warning) => warning.message)).toEqual([
        expect.stringMatching(/`data-font="huge"` is not a typography role.*`lg`, `sm`/),
      ]);
    } finally {
      sheet.remove();
    }
    expect(audit(root, { hooks: {}, identities: [], roles: null })).toEqual([]);
  });

  it("says so when the page has not loaded the font stylesheet", () => {
    const root = mount(`<div><p data-font="sm">a</p></div>`);
    expect(audit(root, { hooks: {}, identities: IDENTITIES, roles: [] })[0]!.message).toMatch(
      /`data-font` does nothing here.*font\.css/,
    );
  });
});

describe("retired data-ui tokens", () => {
  it.each([
    ["sr-only", "--sr: only"],
    ["pile", "--display: grid-pile"],
    ["isolate", "--isolation: isolate"],
    ["not-prose", 'data-prose-slot="end"'],
    ["truncate", "--text-wrap: truncate"],
    ["spin", "--animation: var(--spin)"],
    ["ping", "--animation: var(--ping)"],
    ["pulse", "--animation: var(--pulse)"],
    ["bounce", "--animation: var(--bounce)"],
    ["divide-x", "--divide-x: 1"],
    ["divide-y", "--divide-y: 1"],
    ["container", "--container-type: inline-size"],
    ["theme-dark", 'data-theme="dark"'],
    ["theme-light", 'data-theme="light"'],
    ["text-sm", 'data-font="sm"'],
    ["text-h3", 'data-font="h3"'],
    ["text-eyebrow", 'data-font="eyebrow"'],
    ["text-link", 'data-ui="link"'],
  ])("%s names its replacement", (token, replacement) => {
    expect(warningsFor(`<div data-ui="${token}"></div>`)).toEqual([
      expect.stringContaining(replacement),
    ]);
  });

  it("finds a token beside an identity, and leaves identities alone", () => {
    expect(warningsFor(`<a data-ui="button theme-light"></a>`)).toEqual([
      expect.stringContaining('data-theme="light"'),
    ]);
    expect(warningsFor(`<a data-ui="group"></a>`)).toEqual([]);
  });
});

describe("utilities outside the tier chain", () => {
  it.each([
    "--sr--md: only",
    "--container--md: a / size",
    "--container-type--md: size",
    "--divide--md: 2",
    "--divide-y--md: 1",
  ])("%s needs no base", (declaration) => {
    expect(warningsFor(`<div style="${declaration}"></div>`)).toEqual([]);
  });

  it.each([
    "--position: sticky; --container: panel / inline-size",
    "--position: sticky; --container--md: panel / size",
    "--stuck-state: top; --container: panel",
    "--position: sticky; --container-type: scroll-state",
    "--position: sticky; --container-type: normal",
  ])("warns that %s loses the stuck state", (declarations) => {
    expect(warningsFor(`<div style="${declarations}"></div>`)).toEqual([
      expect.stringMatching(/stuck state.*--container-type: inline-size/),
    ]);
  });

  it("a sticky --container-type: inline-size keeps the stuck state", () => {
    expect(
      warningsFor(`<div style="--position: sticky; --container-type: inline-size"></div>`),
    ).toEqual([]);
  });
});

describe("<ui-debug> domain gating (claim 25)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("stays on a listed domain", () => {
    const el = mount(
      `<ui-debug data-debug-domains="${location.hostname}, staging.example.com"></ui-debug>`,
    );
    expect(el.isConnected).toBe(true);
  });

  it("on an unlisted domain removes itself and logs the documented warning once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(
      `<div><ui-debug data-debug-domains="nowhere.invalid"></ui-debug><ui-debug data-debug-domains="nowhere.invalid"></ui-debug></div>`,
    );
    expect(document.querySelector("ui-debug")).toBeNull();
    expect(warn.mock.calls.map((call) => call[0])).toEqual([DEBUG_WARNING]);
    expect(DEBUG_WARNING).toBe(
      'Style utility debug tools are still loaded in this domain, but not enabled. If this is intentional, you can ignore this warning by setting data-debug-warnings="false".',
    );
  });

  it('logs nothing with data-debug-warnings="false"', () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(`<ui-debug data-debug-domains="nowhere.invalid" data-debug-warnings="false"></ui-debug>`);
    expect(document.querySelector("ui-debug")).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("audit warnings", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("is silent on well-formed utilities", () => {
    expect(
      warningsFor(
        `<div style="--w: 4; --w--md: 6rem; --display: grid; --grid-cols--md: 3; --bg: red; --bg--hover: blue"></div>`,
      ),
    ).toEqual([]);
  });

  it("flags an unknown utility name", () => {
    expect(warningsFor(`<div style="--foo: 1"></div>`)).toEqual([expect.stringContaining("--foo")]);
    expect(warningsFor(`<div style="--foo: 1"></div>`)[0]).toMatch(/unknown/);
  });

  it("flags a scale number on a length hook, with the length to write", () => {
    const messages = (style: string) => warningsFor(`<div style="${style}"></div>`);
    expect(messages("--ui-table-cell-py: 4")).toEqual([
      expect.stringContaining("Write `--ui-table-cell-py: var(--space-sm)`"),
    ]);
    expect(messages("--ui-button-min-h: 7")[0]).toContain("calc(var(--spacing) * 7)");
    expect(messages("--ui-card-radius: 2.5")[0]).toContain("var(--radius-md)");
    expect(messages("--ui-card-radius--hover: 3")[0]).toContain(
      "calc(var(--spacing) * 3 * var(--radius-coefficient))",
    );
    expect(
      messages(
        "--ui-card-p: 0; --ui-button-px: 2px; --ui-button-leading: 1; --ui-codearea-tab-size: 4; --ui-carousel-slides: 3; --px: 4",
      ),
    ).toEqual([]);
  });

  it("flags a wrong mode: a stray word on a dual utility, a number on a keyword utility", () => {
    expect(warningsFor(`<div style="--w: fit"></div>`)).toEqual([
      expect.stringMatching(/--w: fit.*keyword/),
    ]);
    expect(warningsFor(`<div style="--w: fit-content"></div>`)).toEqual([]);
    expect(warningsFor(`<div style="--display: 3"></div>`)).toEqual([
      expect.stringMatching(/--display: 3.*keyword/),
    ]);
  });

  it("flags a track list on an integer utility, base or tier, and points at the template form", () => {
    expect(warningsFor(`<div style="--grid-cols: 7fr 5fr"></div>`)).toEqual([
      expect.stringMatching(/--grid-cols: 7fr 5fr.*integer.*--template-cols/),
    ]);
    expect(warningsFor(`<div style="--grid-cols: 1; --grid-cols--md: 1fr 2fr"></div>`)).toEqual([
      expect.stringMatching(/--grid-cols--md: 1fr 2fr.*--template-cols--md/),
    ]);
    expect(warningsFor(`<div style="--grid-rows: auto 1fr"></div>`)).toEqual([
      expect.stringMatching(/--grid-rows: auto 1fr.*--template-rows/),
    ]);
    expect(warningsFor(`<p style="--line-clamp: two"></p>`)).toEqual([
      expect.stringMatching(/^`--line-clamp: two` is not an integer\.$/),
    ]);
    expect(
      warningsFor(
        `<div style="--grid-cols: 3; --grid-cols--md: var(--n); --grid-rows: calc(1 + 1); --line-clamp: 2; --line-clamp--md: none"></div>`,
      ),
    ).toEqual([]);
  });

  it("flags a tier without a base on a utility outside the no-base allowlist", () => {
    expect(warningsFor(`<div style="--w--md: 4"></div>`)).toEqual([
      expect.stringMatching(/--w--md.*base/),
    ]);
    expect(warningsFor(`<div style="--grid-cols--md: 3"></div>`)).toEqual([]);
  });

  it("flags a tier the utility lacks", () => {
    expect(warningsFor(`<div style="--z: 4; --z--md: 8"></div>`)).toEqual([
      expect.stringMatching(/--z--md.*tier/),
    ]);
    // color takes breakpoints and states; effects only states
    expect(
      warningsFor(`<div style="--bg: red; --bg--md: blue; --bg--hover: green"></div>`),
    ).toEqual([]);
    expect(warningsFor(`<div style="--opacity: 1; --opacity--md: 0.5"></div>`)).toEqual([
      expect.stringMatching(/--opacity--md.*tier/),
    ]);
    expect(
      warningsFor(`<div data-ui="group"><i style="--bg: red; --group-bg--md: blue"></i></div>`),
    ).toEqual([expect.stringMatching(/--group-bg--md.*state/)]);
  });

  it.each([
    ["--isolation: auto; --isolation--md: isolate", "--isolation--md"],
    ["--font-family: serif; --font-family--lg: monospace", "--font-family--lg"],
    ["--font-style: normal; --font-style--sm: italic", "--font-style--sm"],
    ["--border-style: solid; --border-style--md: dashed", "--border-style--md"],
    ["--container-name: a; --container-name--md: b", "--container-name--md"],
    ["--shadow-angle: 0deg; --shadow-angle--hover: 90deg", "--shadow-angle--hover"],
    ["--shadow-blur: 1; --shadow-blur--hover: 2", "--shadow-blur--hover"],
    ["--z: 1; --z--starting: 2", "--z--starting"],
    ["--transition: opacity 1s; --transition--starting: none", "--transition--starting"],
    ["--animation: none; --animation--starting: var(--spin)", "--animation--starting"],
  ])("flags the trimmed tier in %s", (declarations, name) => {
    expect(warningsFor(`<div style="${declarations}"></div>`)).toEqual([
      expect.stringMatching(new RegExp(`${name}.*does not take`)),
    ]);
  });

  it("flags a base utility that flattens a state a primitive hook covers (claim 27)", () => {
    const hooks = { button: ["bg--hover"] };
    expect(warningsFor(`<button data-ui="button" style="--bg: red"></button>`, hooks)).toEqual([
      expect.stringMatching(/--bg.*hover.*--ui-button-bg--hover/),
    ]);
    expect(
      warningsFor(`<button data-ui="button" style="--bg: red; --bg--hover: blue"></button>`, hooks),
    ).toEqual([]);
    expect(warningsFor(`<button data-ui="button" style="--bg: red"></button>`)).toEqual([]);
  });

  it("trusts a utility on a primitive that carries a variant preset", () => {
    const hooks = { button: ["text--hover", "text--active"] };
    expect(
      warningsFor(
        `<a data-ui="button" data-button-variant="ghost" style="--text: var(--color-white)"></a>`,
        hooks,
      ),
    ).toEqual([]);
  });

  it("flags a border shorthand value that is not one color, number, or length", () => {
    // the unit DOM accepts every value; stand in for a browser's color parser
    const colors = new Set(["red", "currentcolor", "transparent"]);
    vi.stubGlobal("CSS", {
      supports: (property: string, value?: string) =>
        property === "color" && colors.has(String(value).toLowerCase()),
    });
    expect(warningsFor(`<div style="--border: 1px solid red"></div>`)).toEqual([
      expect.stringMatching(/--border: 1px solid red.*one color, number, or length/),
    ]);
    expect(warningsFor(`<div style="--border-b: 50%"></div>`)).toEqual([
      expect.stringMatching(/--border-b: 50%/),
    ]);
    expect(warningsFor(`<div style="--border-x: rde"></div>`)).toEqual([
      expect.stringMatching(/--border-x: rde/),
    ]);
    expect(warningsFor(`<div style="--border: red; --border--hover: b"></div>`)).toEqual([
      expect.stringMatching(/--border--hover: b/),
    ]);
    expect(
      warningsFor(
        `<div style="--border: red; --border-l: 2; --border-r: -3px; --border-t: var(--color-primary); --border-b: calc(1px + 1px); --border-y: oklch(0.5 0.1 20 / 50%); --border-x: currentColor"></div>`,
      ),
    ).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("flags a border shorthand that flattens a primitive's border-color state", () => {
    const hooks = { input: ["border-color--hover"] };
    expect(warningsFor(`<input data-ui="input" name="q" style="--border-b: red">`, hooks)).toEqual([
      expect.stringMatching(/--border-b.*hover.*--ui-input-border-color--hover/),
    ]);
    expect(
      warningsFor(
        `<input data-ui="input" name="q" style="--border: red; --border--hover: blue">`,
        hooks,
      ),
    ).toEqual([]);
    expect(
      warningsFor(
        `<input data-ui="input" name="q" style="--border-b: red; --border-color--hover: blue">`,
        hooks,
      ),
    ).toEqual([]);
  });

  it("flags a form field with neither id nor name, as Chrome does", () => {
    expect(warningsFor(`<input type="email">`)).toEqual([
      expect.stringMatching(/<input>.*neither `id` nor `name`/),
    ]);
    expect(warningsFor(`<select id="size"></select>`)).toEqual([]);
    expect(warningsFor(`<textarea name="notes"></textarea>`)).toEqual([]);
    expect(warningsFor(`<input type="submit">`)).toEqual([]);
  });

  it("accepts numbers and keywords mixed across one utility's tiers (claim 23)", () => {
    expect(warningsFor(`<div style="--w: auto; --w--md: 4"></div>`)).toEqual([]);
    expect(warningsFor(`<div style="--w: 4; --w--md: auto"></div>`)).toEqual([]);
  });

  it("leaves other utilities' numbers alone next to a keyword", () => {
    expect(warningsFor(`<div style="--w: fit-content; --h: 4"></div>`)).toEqual([]);
    expect(warningsFor(`<img style="--w: 100%; --max-w: 56; --mx: auto" />`)).toEqual([]);
  });

  it("accepts grid track keywords and the span utilities", () => {
    expect(
      warningsFor(
        `<div style="--display: subgrid-col; --grid-rows: 2; --col-span: 2; --col-start: 1; --row-span--md: 3"></div>`,
      ),
    ).toEqual([]);
    expect(
      warningsFor(
        `<div style="--display: grid-gallery; --display--md: subgrid; --display--lg: subgrid-row"></div>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<div style="--display: grid; --grid-cols: subgrid"></div>`)).toEqual([
      "`--grid-cols: subgrid` is gone: subgrid is a display. Write `--display: subgrid-col`.",
    ]);
    expect(warningsFor(`<div style="--col-span: full"></div>`)).toEqual([
      expect.stringMatching(/--col-span: full.*integer.*--col-start: 1; --col-end: -1/),
    ]);
    expect(warningsFor(`<div style="--row-span--md: full"></div>`)).toEqual([
      expect.stringMatching(/--row-span--md: full.*integer.*--row-start--md: 1; --row-end--md: -1/),
    ]);
    expect(warningsFor(`<div style="--row: span 2"></div>`)).toEqual([
      expect.stringMatching(/`--row` is an unknown utility/),
    ]);
  });

  it("understands group states: valid on state families, base still required", () => {
    expect(
      warningsFor(
        `<div data-ui="group"><span style="--opacity: 1; --group-opacity--hover: 0.5; --text: red; --group-text--hover: blue"></span></div>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<span style="--group-text--hover: red"></span>`)).toEqual([
      expect.stringMatching(/--group-text--hover.*base/),
    ]);
    // checked-hover and checked-active: color and effects only, with no group form
    expect(
      warningsFor(
        `<input type="checkbox" name="a" style="--opacity: 1; --opacity--checked-hover: .5; --bg: red; --bg--checked-active: blue">`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<span style="--bg: red; --group-bg--checked-hover: blue"></span>`)).toEqual(
      [expect.stringMatching(/--group-bg--checked-hover.*no group form/)],
    );
    expect(warningsFor(`<span style="--radius: 2; --radius--checked-hover: 4"></span>`)).toEqual([
      expect.stringMatching(/--radius--checked-hover.*tier/),
    ]);
    expect(warningsFor(`<span style="--px: 2; --group-px--hover: 4"></span>`)).toEqual([
      expect.stringMatching(/--group-px--hover.*tier/),
    ]);
  });

  it("understands pseudo forms and !important", () => {
    expect(
      warningsFor(
        `<div style="--before-content: 'x'; --before-w: 4; --after-bg--hover: red; --after-bg: blue"></div>`,
      ),
    ).toEqual([]);
    // display has a pseudo form now; gap (a container property) still does not
    expect(warningsFor(`<div style="--before-display: grid"></div>`)).toEqual([]);
    expect(warningsFor(`<div style="--before-gap: 4"></div>`)).toEqual([
      expect.stringMatching(/--before-gap.*::before/),
    ]);
    expect(warningsFor(`<div style="--w: 4 !important"></div>`)).toEqual([]);
  });

  it("flags a raw property shadowing a utility", () => {
    expect(warningsFor(`<div style="padding: 10px; --p: 4"></div>`)).toEqual([
      expect.stringMatching(/padding.*--p/),
    ]);
  });

  it("flags a whitespace form the gates cannot match", () => {
    expect(warningsFor(`<div style="--w : 4"></div>`)).toEqual([
      expect.stringMatching(/--w.*whitespace|--w.*space/),
    ]);
  });

  it("flags a gated value without exactly one space after the colon", () => {
    // keyword, token by name, --display shorthand, --bg: none, --position: sticky, a stuck side
    for (const style of [
      "--w:auto",
      "--w--md:  auto",
      "--font-weight:strong",
      "--display:flex-col",
      "--bg:none",
      "--position:sticky",
      "--stuck-state:top",
    ]) {
      expect(
        warningsFor(
          `<div style="--display: flex; --w: 4; --shadow: var(--shadow-md); ${style}"></div>`,
        ),
        style,
      ).toEqual([expect.stringMatching(/exactly one space after the colon/)]);
    }
    // a tier gate reads the property itself, so any spacing works there; pseudo forms have no gate
    expect(
      warningsFor(`<div style="--p:4;--w: 4;--w--md:6;--before-w:auto;--before-content:''"></div>`),
    ).toEqual([]);
    // the fixture a JSX or Vue object style serializes to: one finding, on --w
    expect(warningsFor(`<div style="--w:auto;--p:4"></div>`)).toEqual([
      expect.stringMatching(/`--w:auto` is matched as text.*`--w: auto`/),
    ]);
  });

  it("flags a data-<name>-* attribute outside its identity, not slots, states, tag forms, or descendants", () => {
    expect(warningsFor(`<button data-button-variant="primary"></button>`)).toEqual([
      expect.stringMatching(/data-button-variant.*data-ui/),
    ]);
    expect(warningsFor(`<button data-ui="button" data-button-variant="primary"></button>`)).toEqual(
      [],
    );
    expect(
      warningsFor(`<div data-ui="field-group" data-field-orientation="horizontal"></div>`),
    ).toEqual([]);
    expect(warningsFor(`<div data-ui="dialog"><h2 data-dialog-slot="title"></h2></div>`)).toEqual(
      [],
    );
    // the placement presets need no identity: a popover is its native attribute
    expect(warningsFor(`<div popover data-popover-side="top"></div>`)).toEqual([]);
    expect(warningsFor(`<div data-carousel-state="active"></div>`)).toEqual([]);
    expect(
      warningsFor(
        `<ui-carousel data-carousel-loop="true"><div data-carousel-slot="viewport"></div></ui-carousel>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<ui-otp data-otp-groups="3"></ui-otp>`)).toEqual([]);
    expect(
      warningsFor(`<ui-button-group data-button-group-orientation="vertical"></ui-button-group>`),
    ).toEqual([]);
    expect(warningsFor(`<div data-reveal="slide-up" data-reveal-duration="300"></div>`)).toEqual(
      [],
    );
    expect(warningsFor(`<div data-probe data-transition-layer="x"></div>`)).toEqual([]);
  });
});

describe("navigation report", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("data-navigation");
  });

  it("says nothing on a page that neither swaps nor persists", () => {
    document.body.innerHTML = `<header>x</header>`;
    expect(navigationReport(document)).toEqual({ notes: [], warnings: [] });
  });

  it("lists the persisted elements on a swap page", () => {
    document.documentElement.setAttribute("data-navigation", "swap");
    document.body.innerHTML = `<header><div data-navigation-persist="cart"></div></header><ui-toaster data-navigation-persist="toaster"></ui-toaster>`;
    const { notes, warnings } = navigationReport(document);
    expect(warnings).toEqual([]);
    expect(notes).toHaveLength(1);
    expect(notes[0]!.message).toMatch(/2 elements persist/);
    expect(notes[0]!.message).toMatch(/"cart".*"toaster"/);
    expect(notes[0]!.elements).toHaveLength(2);
  });

  it("notes a swap page where nothing persists", () => {
    document.documentElement.setAttribute("data-navigation", "swap");
    document.body.innerHTML = `<main></main>`;
    expect(navigationReport(document).notes[0]!.message).toMatch(/nothing persists/);
  });

  it("warns on a missing id, a duplicate id, nesting, and persistence without the opt-in", () => {
    document.body.innerHTML = `<div data-navigation-persist></div>`;
    expect(navigationReport(document).warnings.map((w) => w.message)).toEqual([
      expect.stringMatching(/data-navigation="swap"/),
    ]);
    document.documentElement.setAttribute("data-navigation", "swap");
    document.body.innerHTML = `<div data-navigation-persist></div><p data-navigation-persist="a"></p><p data-navigation-persist="a"></p><section data-navigation-persist="outer"><span data-navigation-persist="inner"></span></section>`;
    const messages = navigationReport(document).warnings.map((w) => w.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/no id/),
        expect.stringMatching(/"a".*twice|duplicate.*"a"/),
        expect.stringMatching(/"inner".*inside.*"outer"/),
      ]),
    );
    expect(messages).toHaveLength(3);
  });

  it("lists the scroll-carried elements, and warns on scroll mode that cannot work", () => {
    document.body.innerHTML = `<aside data-navigation-persist="side" data-navigation-persist-mode="scroll"></aside>`;
    expect(navigationReport(document).warnings.map((w) => w.message)).toEqual([
      expect.stringMatching(/data-navigation-persist`.*data-navigation="swap"/),
    ]);
    document.documentElement.setAttribute("data-navigation", "swap");
    expect(navigationReport(document).notes[0]!.message).toMatch(
      /1 element comes from the next page but keeps its scroll offset \("side"\)/,
    );
    document.body.innerHTML = `<div data-navigation-persist="cart"></div>`;
    expect(navigationReport(document).notes[0]!.message).toMatch(/1 element persists across/);
    document.body.innerHTML = `<aside data-navigation-persist-mode="scroll"></aside><nav data-navigation-persist="a" data-navigation-persist-mode="scroll"></nav><nav data-navigation-persist="a" data-navigation-persist-mode="scroll"></nav><header data-navigation-persist="head"><nav data-navigation-persist="inner" data-navigation-persist-mode="scroll"></nav></header>`;
    const messages = navigationReport(document).warnings.map((w) => w.message);
    expect(messages).toEqual([
      expect.stringMatching(/persist-mode="scroll"` has no `data-navigation-persist` id/),
      expect.stringMatching(/data-navigation-persist="a"` is used twice.*scroll offset/),
      expect.stringMatching(/"inner".*inside.*data-navigation-persist="head"/),
    ]);
  });

  it("flags an incomplete gradient: a type without stops, stops without a type, two types", () => {
    expect(warningsFor(`<div style="--bg-linear: to right; --bg-stops: red, blue"></div>`)).toEqual(
      [],
    );
    expect(warningsFor(`<div style="--bg-linear: to right"></div>`)).toEqual([
      expect.stringMatching(/--bg-linear.*--bg-stops/),
    ]);
    expect(warningsFor(`<div style="--bg-stops: red, blue"></div>`)).toEqual([
      expect.stringMatching(/--bg-stops.*gradient type/),
    ]);
    expect(
      warningsFor(
        `<div style="--bg-linear: to right; --bg-radial: circle; --bg-stops: red, blue"></div>`,
      ),
    ).toEqual([expect.stringMatching(/One gradient per element/)]);
    expect(warningsFor(`<div style="--bg: none"></div>`)).toEqual([]);
  });

  it("flags an incomplete mask: --mask-linear without --mask-stops, or the reverse", () => {
    expect(
      warningsFor(`<div style="--mask-linear: to bottom; --mask-stops: black, transparent"></div>`),
    ).toEqual([]);
    expect(warningsFor(`<div style="--mask-linear: to bottom"></div>`)).toEqual([
      expect.stringMatching(/--mask-linear.*--mask-stops/),
    ]);
    expect(warningsFor(`<div style="--mask-stops: black, transparent"></div>`)).toEqual([
      expect.stringMatching(/--mask-stops.*--mask-linear/),
    ]);
  });

  it("knows the stuck state and its --stuck-state modifier", () => {
    expect(
      warningsFor(
        `<header style="--position: sticky; --top: 0; --stuck-state: top"><p style="--bg: red; --bg--stuck: blue; --opacity--stuck: .5"></p></header>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<header style="--position: sticky; --stuck-state: up"></header>`)).toEqual([
      expect.stringMatching(/--stuck-state: up.*side/),
    ]);
    expect(
      warningsFor(`<header style="--position: sticky; --stuck-state--md: top"></header>`),
    ).toEqual([expect.stringMatching(/--stuck-state--md.*no tiers/)]);
    expect(
      warningsFor(`<header style="--position: sticky; --bg: red; --bg--stuck: blue"></header>`),
    ).toEqual([expect.stringMatching(/--bg--stuck.*sticky container itself/)]);
    expect(
      warningsFor(`<p data-ui="group"><i style="--bg: red; --group-bg--stuck: blue"></i></p>`),
    ).toEqual([expect.stringMatching(/--group-bg--stuck.*no group form/)]);
    expect(warningsFor(`<p style="--w: 4; --w--stuck: 8"></p>`)).toEqual([
      expect.stringMatching(/--w--stuck.*tier/),
    ]);
  });

  it("a tier alone needs a base where the utility's no-base rule excludes the element", () => {
    expect(warningsFor(`<p style="--anchor-name--hover: --block"></p>`)).toEqual([]);
    expect(
      warningsFor(
        `<div data-ui="menu"><button popovertarget="m" style="--anchor-name--hover: --block">Open</button></div>`,
      ),
    ).toEqual([expect.stringMatching(/--anchor-name--hover.*no base/)]);
    expect(warningsFor(`<code style="--p--md: 2">x</code>`)).toEqual([
      expect.stringMatching(/--p--md.*no base/),
    ]);
    expect(warningsFor(`<div style="--z--hover: 1"></div>`)).toEqual([]);
    // --space-* publishes from its base, so a tier alone does nothing
    expect(warningsFor(`<div style="--space-y--md: 4"></div>`)).toEqual([
      expect.stringMatching(/--space-y--md.*base/),
    ]);
    expect(
      warningsFor(
        `<dialog data-ui="dialog"><button data-dialog-slot="close" style="--z--hover: 1">x</button></dialog>`,
      ),
    ).toEqual([expect.stringMatching(/--z--hover.*no base/)]);
  });

  it("a tier alone needs a base on a primitive root that does not read the utility", () => {
    // a button reads --px and --bg through its own chain
    expect(
      warningsFor(
        `<a data-ui="button" aria-current="page" style="--px--md: 0; --bg--current: gray">x</a>`,
      ),
    ).toEqual([]);
    // --text has no no-base rule, but the button's chain reads it too
    expect(warningsFor(`<button data-ui="button" style="--text--hover: red">x</button>`)).toEqual(
      [],
    );
  });

  it("a dual utility takes its aliases, and reports any other word", () => {
    expect(warningsFor(`<div style="--radius: full"></div>`)).toEqual([]);
    expect(warningsFor(`<div style="--radius: round"></div>`)).toEqual([
      expect.stringMatching(/--radius: round.*full/),
    ]);
  });

  it("a shorthand's base is the base for its longhand's tier", () => {
    expect(warningsFor(`<div data-ui="card" style="--p: 4; --px--md: 6"></div>`)).toEqual([]);
    expect(warningsFor(`<code style="--p: 1; --px--md: 2">x</code>`)).toEqual([]);
  });

  it("a rule that sets the property only in a state does not block a tier alone", () => {
    expect(warningsFor(`<button data-ui="button" style="--opacity--hover: .4">x</button>`)).toEqual(
      [],
    );
  });

  it("a ring or shadow tier alone needs a base where the kit sets box-shadow without reading it", () => {
    expect(warningsFor(`<p style="--ring--md: 3">x</p>`)).toEqual([]);
    expect(
      warningsFor(`<button data-ui="button" style="--shadow--hover: var(--shadow-md)">x</button>`),
    ).toEqual([]);
    expect(warningsFor(`<div data-ui="card" style="--ring--md: 3"></div>`)).toEqual([
      expect.stringMatching(/--ring--md.*no base/),
    ]);
  });

  it("a tier alone works on a part its primitive reads the utility on, and not otherwise", () => {
    expect(
      warningsFor(
        `<div data-ui="tooltip"><button>i</button><div data-tooltip-slot="content" style="--text--md: red"></div></div>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<kbd style="--text--md: red">K</kbd>`)).toEqual([]);
    // a vertical field sets no align-items, so the tier-only rule applies
    expect(warningsFor(`<div data-ui="field" style="--items--md: end"></div>`)).toEqual([]);
    // a popover paints itself without reading --bg: its paint wins over a tier alone
    expect(warningsFor(`<div popover style="--bg--md: red"></div>`)).toEqual([
      expect.stringMatching(/--bg--md.*no base/),
    ]);
    expect(
      warningsFor(`<div data-ui="layout"><p style="--band--md: layout-md"></p></div>`),
    ).toEqual([]);
    expect(warningsFor(`<div data-ui="layout"><p style="--col-span--md: 2"></p></div>`)).toEqual([
      expect.stringMatching(/--col-span--md.*no base/),
    ]);
  });

  it("a tier alone needs a base on a primitive root, and works where a typography role sets nothing", () => {
    expect(warningsFor(`<button data-ui="button" style="--p--md: 2">x</button>`)).toEqual([
      expect.stringMatching(/--p--md.*no base/),
    ]);
    expect(warningsFor(`<ui-layout style="--gap--md: 4"></ui-layout>`)).toEqual([
      expect.stringMatching(/--gap--md.*no base/),
    ]);
    expect(warningsFor(`<p data-font="2xl" style="--opacity--hover: .8">x</p>`)).toEqual([]);
  });

  it("knows the starting state: no base needed where the utility has a default, no group form", () => {
    expect(
      warningsFor(
        `<p style="--opacity--starting: 0; --opacity: 1; --translate--starting: 0 1rem; --transition: opacity .3s, translate .3s"></p>`,
      ),
    ).toEqual([]);
    expect(warningsFor(`<p style="--text--starting: red"></p>`)).toEqual([
      expect.stringMatching(/--text--starting.*no base/),
    ]);
    expect(
      warningsFor(
        `<p data-ui="group"><i style="--opacity: 1; --group-opacity--starting: 0"></i></p>`,
      ),
    ).toEqual([expect.stringMatching(/--group-opacity--starting.*no group form/)]);
    expect(warningsFor(`<p style="--w: 4; --w--starting: 0"></p>`)).toEqual([
      expect.stringMatching(/--w--starting.*tier/),
    ]);
  });

  it("points standard weight names to numbers, and --flex-direction to the display shorthands", () => {
    expect(warningsFor(`<p style="--font-weight: medium"></p>`)).toEqual([
      expect.stringMatching(/medium.*write `500`/),
    ]);
    expect(warningsFor(`<p style="--font-weight: strong; --font-weight--md: 600"></p>`)).toEqual(
      [],
    );
    expect(warningsFor(`<p style="--flex-direction: column"></p>`)).toEqual([
      expect.stringMatching(/--flex-direction.*--display: flex-col/),
    ]);
    expect(
      warningsFor(`<p style="--display: flex-col; --display--md: inline-flex-row-reverse"></p>`),
    ).toEqual([]);
    expect(
      warningsFor(
        `<p style="--shadow: var(--shadow-md); --shadow--hover: var(--shadow-xl); --shadow-tint: red"></p>`,
      ),
    ).toEqual([]);
  });
});
