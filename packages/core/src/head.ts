"use strict";

/**
 * @fileoverview Canonical `<head>` contract for Zazz pages.
 * @description The single owner of everything a Zazz page loads before its own
 * content: meta tags, the Geist fonts block, the one `index.css` stylesheet
 * link, the feature polyfill, the third-party **import map**, the `index.js`
 * module tag, and the theme-persistence script. The docs preview iframe and the
 * docs page that teaches head structure both render from this module: there is
 * no other copy to drift.
 *
 * This is a Node/server-side string builder (used at build/render time), not a
 * browser runtime module; it attaches nothing to `window`.
 *
 * Third-party policy: one CDN provider (jsDelivr), exact pinned versions,
 * static package files only (never dynamically generated `/+esm` bundles,
 * as jsDelivr regenerates those when its bundler toolchain updates, which would
 * silently invalidate SRI hashes), `sha384` integrity on every URL. ES modules
 * resolve through the import map; the polyfill loads as its own module tag.
 *
 * @example
 * import { buildHead } from "@zazz-ui/core/head";
 * const head = buildHead({ base: "./zazz" });
 */

import { BASE_CSS_POST, BASE_CSS_PRE, PRIMITIVES, resolveClosure } from "./manifest.ts";

// --- Third-party dependency manifest ---

/** One pinned third-party file served from jsDelivr. */
interface CdnDependency {
  /** npm package name: doubles as the import-map specifier for ESM deps. */
  name: string;
  /** Exact pinned version. Bump deliberately; then refresh `integrity`. */
  version: string;
  /** Static file within the package (never a generated `/+esm` bundle). */
  file: string;
  /**
   * `sha384` SRI hash of the pinned file. Regenerate after a version bump:
   * `curl -sL <url> | openssl dgst -sha384 -binary | openssl base64 -A`
   */
  integrity: string;
}

/** The one CDN provider for every third-party resource. */
const CDN = "https://cdn.jsdelivr.net/npm";

/** The kit's own published package name (CDN mode serves files out of it). */
const PACKAGE_NAME = "@zazz-ui/core";

/**
 * Exact-version pin required in every kit CDN URL. SRI hashes are per-byte,
 * so floating specs (`latest`, `0.3`) would break integrity on each release —
 * and unpinned URLs defeat jsDelivr's permanent caching.
 */
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Base stylesheets in the exact order `src/index.css` loads them around the
 * primitive imports: `PRE` before (layer declaration first), `POST` after
 * (the generated utilities stay the final normal override layer). The granular
 * CDN head mirrors this split; `head.test.ts` guards it against `index.css`.
 */

/**
 * Core runtime modules reached by relative import from primitive scripts
 * (never via their own script tag, except `dialog-lifecycle`, which is a
 * side-effect module the granular head loads explicitly). Listed so the
 * import map's `integrity` section can cover their transitive loads.
 */
const CORE_RUNTIME_JS = [
  "base/dialog-lifecycle.js",
  "base/utils.js",
  "base/signals.js",
  "base/zazz-element.js",
  // dynamically imported by index.js where container scroll-state queries are unsupported
  "base/scroll-state.js",
  // dynamically imported by index.js where the page's CSP blocks inline style attributes
  "base/csp.js",
  "base/declarations.js",
];

/**
 * @description Builds the pinned jsDelivr URL for a dependency.
 *
 * @param dep - The dependency entry.
 * @returns The versioned URL.
 * @private
 */
function cdnUrl(dep: CdnDependency): string {
  return `${CDN}/${dep.name}@${dep.version}/${dep.file}`;
}

/**
 * ES-module dependencies the kit's module graph imports by bare specifier.
 * The import map points each specifier at its pinned static file; in tests and
 * bundlers the same specifiers resolve from `node_modules` instead (the
 * versions here must match the installed packages: `head.test.ts` pins that).
 */
const ESM_DEPENDENCIES: readonly CdnDependency[] = [
  {
    name: "signal-polyfill",
    version: "0.2.2",
    file: "dist/index.js",
    integrity: "sha384-0OqM7OXGT6Oz1z98u/geiFn/FUyz4iWexkXHCvbIGXRRDXl6bp6IKc0j78AQ6DEK",
  },
];

/**
 * Feature polyfills loaded ahead of the kit module. Exactly one entry:
 * **Interest Invokers** (`interestfor`), which drives tooltip triggers and the
 * optional hover/focus open on menu, menubar, and navigation-menu. Chromium
 * 142+ ships it; Firefox and Safari do not, so this is the kit's one API below
 * the browser-support floor that a polyfill can cover.
 *
 * Not polyfilled (native across the support window): the **Popover API** (Chrome 114, Firefox 125, Safari 17, iOS 18.3)
 * and **Invoker Commands** `command`/`commandfor` (Chrome 135, Firefox 144,
 * Safari 26.2). CSS anchor positioning is below the floor but has no polyfill
 * here — the components gate it behind `@supports` instead. Dialog light
 * dismiss (`closedby="any"`: Chrome 134, Firefox 141, Safari 27.3; Safari
 * before that has only `none` and `closerequest`) is filled in by `base/dialog-lifecycle.ts` where `any`
 * is not supported.
 */
const POLYFILLS: readonly CdnDependency[] = [
  {
    name: "invokers",
    version: "2.2.2",
    file: "dist/esm/production/interest.js",
    integrity: "sha384-hR2BVNtsS7fIIMwOm+f7MY0JZfuByGhQQfevCBB6evFATKzBsTw0JzH/RxD94z2T",
  },
];

// --- Head fragments ---

/**
 * @description Renders the Geist fonts block (preconnect + preload + stylesheet).
 *
 * @param display - The `font-display` strategy for the Google Fonts request.
 * @returns The fonts markup.
 * @private
 */
function fontsBlock(display: "swap" | "optional"): string {
  return `<!-- Google Fonts: Geist + Geist Mono (preconnect so the CSS request starts early) -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="font" type="font/woff2" crossorigin href="https://fonts.gstatic.com/s/geist/v5/gyByhwUxId8gMEwcGFWNOITd.woff2">
<link href="https://fonts.googleapis.com/css2?family=Geist+Mono:ital,wght@0,100..900;1,100..900&family=Geist:ital,wght@0,100..900;1,100..900&display=${display}" rel="stylesheet">`;
}

/**
 * @description Renders the import map that resolves the kit's bare specifiers
 * (`signal-polyfill`) to pinned jsDelivr URLs, with an
 * `integrity` section covering every mapped file.
 *
 * @returns The import-map script tag.
 * @private
 */
function importMapBlock(extraIntegrity: Record<string, string> = {}, nonce?: string): string {
  const imports: Record<string, string> = {};
  const integrity: Record<string, string> = { ...extraIntegrity };
  for (const dep of ESM_DEPENDENCIES) {
    const url = cdnUrl(dep);
    imports[dep.name] = url;
    integrity[url] = dep.integrity;
  }
  const json = JSON.stringify({ imports, integrity }, null, 2);
  return `<!-- Import map: bare specifiers in Zazz scripts resolve to pinned, SRI-checked files -->
<script type="importmap"${nonceAttr(nonce)}>
${json}
</script>`;
}

/**
 * @description Renders the polyfill script tag. The invokers interest build is
 * an ES module, so it is deferred by default and executes in document order —
 * ahead of the `index.js` module tag that follows it.
 *
 * @returns The polyfill markup.
 * @private
 */
function polyfillsBlock(): string {
  const [interest] = POLYFILLS;
  return `<!-- Polyfill: Interest Invokers (interestfor) — native in Chromium only -->
<script type="module" src="${cdnUrl(interest)}" integrity="${interest.integrity}" crossorigin="anonymous"></script>`;
}

/** ` nonce="…"` for an inline script under a strict `script-src`, or nothing. */
function nonceAttr(nonce?: string): string {
  return nonce ? ` nonce="${nonce.replace(/"/g, "&quot;")}"` : "";
}

/**
 * The theme-persistence script. Runs inline (no `defer`) while the parser is
 * still in `<head>`, so `data-theme` lands on `<html>` before first paint. The
 * try/catch covers contexts where storage access throws (sandboxed iframes,
 * blocked site data).
 */
const themeScript = (
  nonce?: string,
) => `<!-- Theme: apply the persisted (or preferred) scheme before first paint -->
<script${nonceAttr(nonce)}>
  (() => {
    try {
      // A stored choice pins the scheme with data-theme; with no choice the
      // page follows the system scheme.
      const storedTheme = localStorage.getItem("theme");
      if (storedTheme === "dark" || storedTheme === "light") {
        document.documentElement.dataset.theme = storedTheme;
      }
    } catch {
      /* no storage access: follow the system scheme */
    }
  })();
</script>`;

/**
 * The resizable restore script. Watches the parser from `<head>` and gives each saved panel its
 * size and collapsed state as it arrives, before it is painted; `resizable.ts` takes over later.
 * It checks what it reads the way `parseLayout()` does, and leaves a panel alone when a policy
 * blocked its `style` attribute, since a write would replace the attribute's text.
 */
const resizableScript = (
  nonce?: string,
) => `<!-- Resizable: put saved panel sizes back before first paint -->
<script${nonceAttr(nonce)}>
  (() => {
    try {
      const cookies = document.cookie.split("; ");
      const stored = Object.keys(localStorage).some((key) => key.startsWith("zazz:resizable:"));
      if (!stored && !cookies.some((pair) => pair.startsWith("zazz-resizable-"))) return;
      const read = (group) => {
        const id = group.getAttribute("data-resizable-persist");
        if (group.getAttribute("data-resizable-persist-storage") !== "cookie") {
          return localStorage.getItem("zazz:resizable:" + id);
        }
        const name = "zazz-resizable-" + id + "=";
        const pair = cookies.find((entry) => entry.startsWith(name));
        return pair && decodeURIComponent(pair.slice(name.length));
      };
      const restore = (panel) => {
        try {
          const layout = JSON.parse(read(panel.parentElement) || "null");
          if (layout?.v !== 1 || (panel.getAttribute("style") && !panel.style.length)) return;
          const size = String(layout.sizes?.[panel.id]);
          if (/^\\d+(\\.\\d+)?(px|%)?$/.test(size) && parseFloat(size) > 0) {
            panel.style.setProperty(/[%x]$/.test(size) ? "flex-basis" : "flex-grow", size);
          }
          const collapsed = layout.collapsed?.[panel.id];
          if (typeof collapsed === "boolean" && panel.dataset.resizableCollapsible === "true") {
            panel.dataset.resizableCollapsed = collapsed;
          }
        } catch {
          /* not a layout: keep the markup's size */
        }
      };
      const saved = '[data-resizable-persist] > [data-resizable-slot~="panel"][id]';
      const look = (records) => {
        for (const { addedNodes } of records) {
          for (const node of addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches(saved)) restore(node);
            node.querySelectorAll(saved).forEach(restore);
          }
        }
      };
      const observer = new MutationObserver(look);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      document.addEventListener("DOMContentLoaded", () => {
        look(observer.takeRecords());
        observer.disconnect();
      });
    } catch {
      /* no storage access: sizes come from the markup */
    }
  })();
</script>`;

// --- Public API ---

/** CDN mode for `buildHead` — kit files served from jsDelivr. */
export interface CdnHeadOptions {
  /** Exact published `@zazz-ui/core` version (`"0.1.0"`; never a dist-tag). */
  version: string;
  /**
   * Granular grain: the primitives this page uses. Their dependency closure
   * (via the kit manifest) decides which css/js files load. Omit for the
   * bundle grain (`dist/zazz.css` + `dist/zazz.js`, whole kit, two requests).
   */
  primitives?: string[];
  /**
   * The version's `dist/sri.json` contents (package-relative path → sha384).
   * When provided, every kit URL gets `integrity` + `crossorigin` (links and
   * script tags directly; transitive module imports via the import map's
   * `integrity` section). Omitted → plain pinned URLs.
   */
  sri?: Record<string, string>;
}

/** Options for `buildHead`. */
export interface HeadOptions {
  /**
   * URL prefix to the kit's `src/` contents, no trailing slash — where
   * `index.css` and `index.js` live. Default `"./zazz"` (the documented copy
   * location); the docs preview iframe passes `"/zazz/src"`.
   */
  base?: string;
  /**
   * Serve the kit from jsDelivr instead of a local copy: pinned, optionally
   * SRI-checked URLs into the published package. Mutually exclusive with
   * `base`.
   */
  cdn?: CdnHeadOptions;
  /**
   * Load component behavior: the import map, the polyfills, and the
   * `index.js` module. `false` renders a style-only head. Default `true`.
   */
  scripts?: boolean;
  /** Geist font loading; `false` skips the block entirely. Default `"swap"`. */
  fontDisplay?: "swap" | "optional" | false;
  /** Include the inline theme-persistence script (last in head). Default `true`. */
  theme?: boolean;
  /**
   * Include the inline script that puts saved `<ui-resizable>` sizes back before
   * first paint. For static pages with `data-resizable-persist`; a server that
   * renders the sizes from the cookie doesn't need it. Default `false`.
   */
  resizable?: boolean;
  /**
   * A CSP nonce for the inline scripts (the import map, the theme script, and
   * the resizable script), so a strict `script-src 'nonce-…'` allows them. The page's own
   * value, generated per response; never a constant.
   */
  nonce?: string;
  /**
   * Local granular grain: the primitives this page uses, loaded file by file
   * from `base` (base layers, the closure's stylesheets in cascade order, one
   * module tag per closure script) instead of `index.css` / `index.js`. For CDN
   * mode, set `cdn.primitives`.
   */
  primitives?: string[];
}

/**
 * @description Builds the canonical Zazz `<head>` contents: meta tags, fonts,
 * the single stylesheet link, and (unless `scripts: false`) the import map,
 * polyfills, and `index.js` module tag, ending with the inline scripts. Page
 * specifics (`<title>`, prefetch hints, override stylesheets) belong after
 * this block, outside the contract.
 *
 * @param options - See `HeadOptions`.
 * @returns The head markup (no surrounding `<head>` tag).
 * @example
 * buildHead(); // full head for "./zazz"
 * buildHead({ base: "/zazz/src", scripts: false, fontDisplay: "optional" });
 */
export function buildHead(options: HeadOptions = {}): string {
  const {
    base = "./zazz",
    cdn,
    scripts = true,
    fontDisplay = "swap",
    theme = true,
    resizable = false,
    nonce,
  } = options;

  const parts: string[] = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<!-- Paint the right theme (background, form controls, scrollbars) before CSS loads -->`,
    `<meta name="color-scheme" content="light dark">`,
  ];

  if (fontDisplay !== false) parts.push(fontsBlock(fontDisplay));

  if (cdn) {
    parts.push(...cdnBlocks(cdn, scripts, nonce));
  } else if (options.primitives) {
    parts.push(
      ...granularBlocks(
        options.primitives,
        (path) => `${base}/${path}`,
        () => "",
        scripts,
        {},
        nonce,
      ),
    );
  } else {
    parts.push(
      `<!-- Zazz styles: one bundle (index.css @imports every layer in cascade order) -->`,
      `<link rel="stylesheet" href="${base}/index.css">`,
    );

    if (scripts) {
      parts.push(
        // The import map must precede EVERY module load — including the
        // modulepreload hint — or the browser rejects it and bare specifiers fail.
        importMapBlock({}, nonce),
        `<link rel="modulepreload" href="${base}/index.js">`,
        polyfillsBlock(),
        `<!-- Zazz behavior: one ES module imports every component script in dependency order -->`,
        `<script type="module" src="${base}/index.js"></script>`,
      );
    }
  }

  if (theme) parts.push(themeScript(nonce));
  if (resizable) parts.push(resizableScript(nonce));

  return parts.join("\n");
}

// --- CDN mode ---

/**
 * @description Renders the style/behavior blocks for CDN mode: the bundle
 * grain (two `dist/` requests, whole kit) or, when `primitives` is given, the
 * granular grain — base layers in cascade order, the dependency closure's
 * stylesheets, and one module tag per closure script (relative imports between
 * kit files resolve natively on jsDelivr; only bare specifiers need the map).
 *
 * @param cdn - The CDN options (exact version, optional primitives + sri).
 * @param scripts - Whether behavior loads at all (`HeadOptions.scripts`).
 * @returns The head fragments between the fonts block and the theme script.
 * @private
 */
function cdnBlocks(cdn: CdnHeadOptions, scripts: boolean, nonce?: string): string[] {
  const { version, primitives, sri } = cdn;
  if (!EXACT_VERSION.test(version)) {
    throw new Error(
      `CDN URLs must pin an exact version (got "${version}"); ` +
        `dist-tags and ranges break SRI and permanent caching`,
    );
  }
  const url = (path: string): string => `${CDN}/${PACKAGE_NAME}@${version}/${path}`;
  const attrs = (path: string): string => {
    const hash = sri?.[path];
    return hash ? ` integrity="${hash}" crossorigin="anonymous"` : "";
  };
  const parts: string[] = [];

  if (!primitives) {
    parts.push(
      `<!-- Zazz styles: the whole kit, one request -->`,
      `<link rel="stylesheet" href="${url("dist/zazz.css")}"${attrs("dist/zazz.css")}>`,
    );
    if (scripts) {
      parts.push(
        importMapBlock({}, nonce),
        `<link rel="modulepreload" href="${url("dist/zazz.js")}"${attrs("dist/zazz.js")}>`,
        polyfillsBlock(),
        `<!-- Zazz behavior: the whole kit, one module -->`,
        `<script type="module" src="${url("dist/zazz.js")}"${attrs("dist/zazz.js")}></script>`,
      );
    }
    return parts;
  }

  // Transitively imported core modules never get a tag, so their integrity
  // rides in the import map's integrity section instead.
  const transitive: Record<string, string> = {};
  if (sri) {
    for (const path of CORE_RUNTIME_JS) {
      const hash = sri[`src/${path}`];
      if (hash) transitive[url(`src/${path}`)] = hash;
    }
  }
  return granularBlocks(
    primitives,
    (path) => url(`src/${path}`),
    (path) => attrs(`src/${path}`),
    scripts,
    transitive,
    nonce,
  );
}

/**
 * @description The granular grain, local or CDN: base layers in cascade order,
 * the dependency closure's stylesheets, and one module tag per closure script.
 *
 * @param primitives - The primitives the page uses (their closure loads).
 * @param url - A `src/`-relative kit path → its URL.
 * @param attrs - A `src/`-relative kit path → extra tag attributes (SRI).
 * @param scripts - Whether behavior loads at all.
 * @param transitive - Import-map integrity for modules that get no tag.
 * @returns The head fragments between the fonts block and the theme script.
 * @private
 */
function granularBlocks(
  primitives: string[],
  url: (path: string) => string,
  attrs: (path: string) => string,
  scripts: boolean,
  transitive: Record<string, string> = {},
  nonce?: string,
): string[] {
  const parts: string[] = [];
  const closure = resolveClosure(primitives);

  const css = [
    ...BASE_CSS_PRE,
    ...closure.flatMap((name) => PRIMITIVES[name]?.css ?? []),
    ...BASE_CSS_POST,
  ];
  parts.push(
    `<!-- Zazz styles: base layers, then ${closure.join(", ")} in cascade order -->`,
    ...css.map((path) => `<link rel="stylesheet" href="${url(path)}"${attrs(path)}>`),
  );

  if (scripts) {
    // Side-effect modules need their own tag (nothing imports them); the rest
    // of each primitive's chain loads through native relative imports. The
    // core dialog-lifecycle module always leads: dialogs, menus, and popovers
    // assume its lifecycle events. The polyfill stays in even for css-only
    // closures — tooltip is styles-only but its trigger is `interestfor`.
    const scriptFiles = [
      ...new Set([
        "base/dialog-lifecycle.js",
        ...closure.flatMap((name) => {
          const entry = PRIMITIVES[name];
          return entry ? [...entry.base, ...entry.js] : [];
        }),
      ]),
    ];
    parts.push(
      importMapBlock(transitive, nonce),
      polyfillsBlock(),
      `<!-- Zazz behavior: side-effect modules by tag; the rest via module imports -->`,
      ...scriptFiles.map(
        (path) => `<script type="module" src="${url(path)}"${attrs(path)}></script>`,
      ),
    );
  }

  return parts;
}

export { ESM_DEPENDENCIES, POLYFILLS, cdnUrl };
export type { CdnDependency };

// --- Head blocks in pages ---

/**
 * A page's generated head: the markup between `<!-- zazz:head … -->` and
 * `<!-- /zazz:head -->`. The opening marker may carry the `buildHead` options
 * as JSON (`<!-- zazz:head {"base":"./zazz","primitives":["dialog"]} -->`), so
 * tools can re-render it with another primitive; a bare marker means the
 * default head (the whole kit).
 */
export interface HeadBlock {
  /** Offset of the opening marker. */
  markerStart: number;
  /** Offset just past the opening marker. */
  start: number;
  /** Offset of the closing marker. */
  end: number;
  options: HeadOptions;
  /** The opening marker's indentation. */
  indent: string;
}

const HEAD_START = /<!--\s*zazz:head(\s+\{[\s\S]*?\})?\s*-->/;
const HEAD_END = "<!-- /zazz:head -->";

/** The opening marker recording `options` (bare when there are none). */
export function headMarker(options: HeadOptions = {}): string {
  return Object.keys(options).length
    ? `<!-- zazz:head ${JSON.stringify(options)} -->`
    : "<!-- zazz:head -->";
}

/** The page's head block, or `undefined` without both markers (or with unreadable options). */
export function findHeadBlock(html: string): HeadBlock | undefined {
  const open = HEAD_START.exec(html);
  if (!open) return undefined;
  const start = open.index + open[0].length;
  const end = html.indexOf(HEAD_END, start);
  if (end === -1) return undefined;
  let options: HeadOptions = {};
  if (open[1]) {
    try {
      options = JSON.parse(open[1]) as HeadOptions;
    } catch {
      return undefined;
    }
  }
  const before = html.slice(html.lastIndexOf("\n", open.index - 1) + 1, open.index);
  const indent = /^[ \t]*$/.test(before) ? before : "";
  return { markerStart: open.index, start, end, options, indent };
}

/**
 * Formatting-insensitive comparison: oxfmt rewraps attributes and self-closes
 * void elements, and those differences don't make a head block out of date.
 */
function normalizeHead(html: string): string {
  return (
    html
      .replace(/\s+/g, " ")
      // Whitespace is one space by now, so ` ?` covers what `\s*` would.
      .replace(/ ?\/?>/g, ">")
      .trim()
  );
}

/**
 * @description The edit that renders `head` between the page's markers,
 * indented like the opening marker (and, with `options`, rewrites the marker to
 * record them). `undefined` when the page has no head block or the block is
 * already current, modulo formatting.
 *
 * @param html - The page.
 * @param head - The head markup (`buildHead` output).
 * @param options - Options to record in the opening marker (default: keep it).
 * @returns The replaced range and its new text.
 */
export function headBlockEdit(
  html: string,
  head: string,
  options?: HeadOptions,
): { start: number; end: number; text: string } | undefined {
  const block = findHeadBlock(html);
  if (!block) return undefined;
  const marker = options ? headMarker(options) : html.slice(block.markerStart, block.start);
  const sameMarker = marker === html.slice(block.markerStart, block.start);
  if (sameMarker && normalizeHead(html.slice(block.start, block.end)) === normalizeHead(head)) {
    return undefined;
  }
  const body = head
    .split("\n")
    .map((line) => (line ? block.indent + line : line))
    .join("\n");
  return { start: block.markerStart, end: block.end, text: `${marker}\n${body}\n${block.indent}` };
}

/** `html` with its head block rendered from `head` (unchanged when current or absent). */
export function replaceHeadBlock(html: string, head: string, options?: HeadOptions): string {
  const edit = headBlockEdit(html, head, options);
  return edit ? html.slice(0, edit.start) + edit.text + html.slice(edit.end) : html;
}
