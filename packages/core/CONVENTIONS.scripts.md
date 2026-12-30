# Script conventions for `@zazz-ui/core`

This document defines how to write and structure Zazz component scripts. Follow these rules when adding or editing `.ts` files in `src/`.

## Scope

Applies to all script files in `src/`. Shared runtime modules live in `src/base/`:

- `carousel.ts`
- `carousel-scroll.ts`
- `dialog-lifecycle.ts`
- `navigation.ts`
- `reveal.ts`
- `signals.ts`
- `utils.ts`
- `zazz-element.ts`

Behaviors, the interaction logic more than one primitive shares, live in `src/behaviors/` (see [Behaviors](#behaviors)):

- `command-score.ts`
- `gesture.ts`
- `hotkeys.ts`
- `list-navigation.ts`
- `typeahead.ts`

Component scripts are co-located with their CSS and example HTML in `src/primitives/<name>/`:

- `carousel/carousel.ts`
- `checkbox/checkbox.ts`
- `codearea/codearea.ts`
- `color-picker/color-picker.ts` (its math is in `color-picker/color.ts`)
- `context-menu/context-menu.ts` (extends the class in `menu/menu.ts`)
- `drawer/drawer.ts`
- `embed/embed.ts`
- `lightbox/lightbox.ts`
- `menu/menu.ts`
- `number-input/number-input.ts`
- `password-group/password-group.ts`
- `resizable/resizable.ts`
- `sidebar/sidebar.ts`
- `slider/slider.ts`
- `stepper/stepper.ts`
- `tabs/tabs.ts`
- `toaster/toaster.ts`
- `tree/tree.ts`

Scripts are authored in **TypeScript** but ship as browser-native **ES modules** without a bundler or framework. `tsc -p tsconfig.json` emits readable, unminified `<name>.js` files (plus `.d.ts` and maps) next to each `.ts`, with comments preserved. The emitted files are gitignored but published to npm and served raw: the docs site serves the `src/` tree at `/zazz/**` (e.g. `/zazz/primitives/toaster/toaster.js`). Consumers load or copy the emitted `.js`. `src/index.ts` is the entry module: it imports every component script so a page loads behavior with one `<script type="module" src=".../index.js">` tag. When you add a script, add an `import "./primitives/<name>/<name>.ts";` line to `src/index.ts`.

The compiler is configured in `tsconfig.json`: strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `rewriteRelativeImportExtensions`, declaration + declarationMap, in-place emit. Type check and run unit tests with `pnpm --filter @zazz-ui/core test` (`tsc -p tsconfig.test.json` + `vp test run`; `*.test.ts` files are excluded from the build emit and the npm tarball); build with `pnpm --filter @zazz-ui/core build` (tsc emit + `vp pack` single-file dist bundles). Ambient types for cross-script globals live in `src/globals.d.ts`.

---

## TypeScript conventions

### Philosophy

- **Browser-native modules.** No framework, no bundler: TypeScript in, native ES modules out. `erasableSyntaxOnly` keeps the emitted JS line-for-line close to the source: types erase, nothing else is transformed (one deliberate exception: `using` declarations; see [Scoped resources](#scoped-resources-using)). Cross-script dependencies use `import`; the one npm runtime dependency (`signal-polyfill`) is imported by bare specifier and resolved by the page import map in browsers (pinned, SRI-checked jsDelivr URLs from `head.ts`) and by `node_modules` in tests/bundlers. No UMD globals, no script-tag-order contracts.
- **HTML-first.** Markup and data attributes drive behavior. Authors configure components in HTML; scripts discover and enhance the DOM.
- **Progressive enhancement.** Feature-detect APIs before use. When unsupported, degrade gracefully (e.g. `navigation.ts` falls back to full page loads).
- **Minimal surface area.** Export a small public API. Keep helpers private with `@private` JSDoc or class private fields (`#method`).

### File structure

Every script follows this layout:

1. `"use strict";` as the first line.
2. `@fileoverview` JSDoc block describing the module.
3. Implementation grouped with `// --- Section name ---` dividers in long files.
4. `import` statements for any sibling modules this script depends on, always with an explicit `.ts` extension (`rewriteRelativeImportExtensions` rewrites them to `.js` in the emit).
5. Auto-initialization block (when applicable).
6. `window` assignment for the public API, then a named `export`, at the bottom.

```typescript
"use strict";

/**
 * @fileoverview Module title.
 * @description What this module does.
 */

import { Dependency } from "../../base/dependency.ts"; // only when this module needs another

// --- Section name ---

function doWork() {}

// Auto-initialize when DOM is ready (only in browser environment)
if (typeof window !== "undefined" && typeof document !== "undefined") {
  // ...
}

// Attach to window for the documented public API, then export for module consumers.
if (typeof window !== "undefined") {
  window.MyExport = MyExport;
}

export { MyExport };
```

### Module exports

Attach a named export object or class to `window` for the documented public API, then `export` it for module consumers (the `index.ts` entry and any sibling script that imports it).

| File                                  | Global              | Export shape                                                                                                                                                                                                                                              |
| ------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base/utils.ts`                       | `window.Utils`      | `{ parseValue, parseDataAttributes }`                                                                                                                                                                                                                     |
| `base/signals.ts`                     | `window.Signals`    | `{ state, computed, effect }`                                                                                                                                                                                                                             |
| `base/reveal.ts`                      | `window.Reveal`     | `Reveal` class                                                                                                                                                                                                                                            |
| `base/dialog-lifecycle.ts`            | _(none)_            | Emits `zazz:dialog-open` / `zazz:dialog-close` on every `<dialog>` (ADR-0003); the events are the public API                                                                                                                                              |
| `base/carousel.ts`                    | `window.Carousel`   | `{ init, initRoot, destroyRoot }`                                                                                                                                                                                                                         |
| `base/zazz-element.ts`                | `window.Zazz`       | `ZazzElement` base + `defineZazzElement` + refresh registry (`registerRefresh` / `refreshAll`); `Zazz` `{ refresh }` for content other libraries swap in                                                                                                  |
| `behaviors/gesture.ts`                | _(none)_            | `trackDrag` (pointer tracking on a locked axis, or unlocked from the first px) + the release math `shouldDismiss`, `pickSnap`, `rubberBand`, `flickDuration`, `createVelocityTracker`; module exports only                                                |
| `behaviors/typeahead.ts`              | _(none)_            | `TypeaheadElement` (the filter-as-you-type base class), `rankItems`, `nextActiveIndex`; module exports only                                                                                                                                               |
| `behaviors/command-score.ts`          | _(none)_            | `commandScore`: the fuzzy ranking function (ADR-0007); module export only                                                                                                                                                                                 |
| `behaviors/hotkeys.ts`                | _(none)_            | `bindHotkey`, `parseHotkey`, `matchesHotkey`, `isApplePlatform`, `isEditableTarget`, `isBareKey`; module exports only                                                                                                                                     |
| `behaviors/list-navigation.ts`        | _(none)_            | `listStep` (key to step, by orientation and writing direction), `stepIndex` (step to index, wrapping), `typeAhead` (typed letters to index, by language), `isDisabledItem`; module exports only                                                           |
| `ui/carousel/carousel.ts`             | `base/carousel.ts`  | `<ui-carousel>` calls `Carousel.initRoot`                                                                                                                                                                                                                 |
| `ui/drawer/drawer.ts`                 | _(none)_            | `initDrawers`, `bindDrawer`, `snapDrawer` (module exports only); drag-to-dismiss, snap points, stacking, and the `<ui-drawer-indent>` page indent for `<dialog data-ui~="drawer">`, bound on `zazz:dialog-open`                                           |
| `ui/checkbox/checkbox.ts`             | _(none)_            | `initCheckboxes`, `deriveTriState` (module exports only); signal-derived select-all groups                                                                                                                                                                |
| `ui/codearea/codearea.ts`             | _(none)_            | `<ui-codearea>` element class, `copyText` (module exports only)                                                                                                                                                                                           |
| `ui/embed/embed.ts`                   | _(none)_            | `<ui-embed>` element class, `embedUrl` (module exports only)                                                                                                                                                                                              |
| `ui/lightbox/lightbox.ts`             | _(none)_            | `<ui-lightbox>` element class (module export only)                                                                                                                                                                                                        |
| `ui/password-group/password-group.ts` | _(none)_            | `<ui-password>` element class (module export only)                                                                                                                                                                                                        |
| `ui/resizable/resizable.ts`           | _(none)_            | `<ui-resizable>` element class and `onGroupReady` (module exports only); `resizable-layout.ts` beside it has no DOM, so a server can import it: `parseLayout`, `serializeLayout`, `layoutCookieName`, `layoutStyle`, `moveHandle`, `snapHandle`, `toFlex` |
| `ui/sidebar/sidebar.ts`               | _(none)_            | `sidebarMode`, `toggleSidebar` (module exports only)                                                                                                                                                                                                      |
| `ui/number-input/number-input.ts`     | _(none)_            | `<ui-number-input>` element class + `parseNumber`, `formatValue`, `readFormat`, `fractionDigits` (module exports only)                                                                                                                                    |
| `ui/color-picker/color-picker.ts`     | _(none)_            | `<ui-color-picker>` element class; `color-picker/color.ts` exports `convertColor`, `formatColor`, `inGamut`, `paintArea`, `readOklch`, `snapToBytes`, `toGamut`, `CHANNEL_MAX` (module exports only)                                                      |
| `ui/context-menu/context-menu.ts`     | _(none)_            | `<ui-context-menu>` element class (`trigger`, `openAt`, `close`) and the types of its event (module exports only)                                                                                                                                         |
| `ui/slider/slider.ts`                 | _(none)_            | `<ui-slider>` element class + `pickHandle` (module exports only)                                                                                                                                                                                          |
| `ui/stepper/stepper.ts`               | _(none)_            | `<ui-stepper>` element class + `canReach` (module exports only)                                                                                                                                                                                           |
| `ui/tabs/tabs.ts`                     | _(none)_            | `<ui-tabs>` element class (module export only)                                                                                                                                                                                                            |
| `ui/toaster/toaster.ts`               | `window.Toaster`    | Imperative toast API + `<ui-toaster>` element class                                                                                                                                                                                                       |
| `ui/tree/tree.ts`                     | _(none)_            | `expandTree`, `collapseTree`, `revealTreeItem`, `treeMove`, `treeCheck`, `typeAhead` (module exports only); the keyboard, the `--tree-*` commands, and the current page's branches for `[data-ui~="tree"]`, delegated from the document                   |
| `base/navigation.ts`                  | _(none)_            | Side effect: opt-in body swap (`data-navigation="swap"`); exports `swapBody` for tests                                                                                                                                                                    |
| `base/scroll-state.ts`                | _(none)_            | Polyfill for the `stuck` utility state (container scroll-state queries); `index.ts` imports it only where `scroll-state()` is unsupported. exports `ScrollState` `{ start, stop, isSupported, refresh }`                                                  |
| `base/csp.ts`                         | _(none)_            | CSP fallback: copies blocked `style` attributes into the CSSOM; `index.ts` imports it only after finding a blocked attribute. exports `Csp` `{ blockedInlineStyles, applyInlineStyles, start, stop }`                                                     |
| `base/declarations.ts`                | _(none)_            | `scanDeclarations`, `splitDeclarations`, `plainValue`: the one `style` attribute parser (no imports), shared by the formatter, the language server, the CSP fallback, and `<ui-resizable>`                                                                |
| `ui/debug/debug.ts`                   | _(none)_            | `<ui-debug>` element class + `audit(root)` (module exports only); development tooling                                                                                                                                                                     |
| `ui/style-guard/style-guard.ts`       | `window.StyleGuard` | `{ start, stop, restore }` — optional; restores utilities a legacy `style` rewrite dropped                                                                                                                                                                |

Document export objects with `@namespace` JSDoc and `@property` for each key.

### Auto-initialization

Scripts that enhance the page on load use a guarded auto-init block:

```javascript
if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}
```

- Check both `window` and `document` so the file is safe to evaluate in non-browser contexts.
- Handle `document.readyState === "complete"` by calling `init()` immediately.
- Make initialization **idempotent**: guard with attributes (`data-carousel-init`), flags (`initFn._bound`), or instance checks so re-running is safe.

`Reveal` additionally exposes `Reveal.disableAutoInit()` and `Reveal.getAutoInstance()` for manual control.

### HTML web components

Interactive components ship as **light-DOM custom elements** that augment existing markup (carousel.ts, lightbox.ts, password-group.ts, tabs.ts). They follow the [HTML web components](https://adactio.com/journal/20618) approach: wrap or replace the component root element, never replace its content. The lightbox may add targets to its stage (ADR-0021).

- **No shadow DOM, no templates.** Children are regular markup; all Zazz CSS applies unchanged.
- **Element names carry the `ui-` prefix** (`ui-carousel`, `ui-lightbox`, `ui-password`, `ui-tabs`, `ui-toaster`), matching the kit-wide dual-form naming (ADR-0001). A tag form exists only where the root would otherwise be a generic `<div>`/`<span>` (never wrap or replace a semantic native element: "the most semantic tag wins").
- **Lifecycle, not load events.** Set up in `connectedCallback()`, tear down in `disconnectedCallback()`. Elements work when inserted dynamically without needing an auto-init block.
- **Clean up with `AbortController`.** Bind listeners with `{ signal }` and abort on disconnect; disconnect `MutationObserver`s.
- **Extend `ZazzElement`** (base/zazz-element.ts): implement `setup(signal)` (bind everything with `{ signal }`) and `teardown()` only for what an abort cannot release. Register with `defineZazzElement("tag-name", Cls)`, which guards double script loads. Only behavioral components register; CSS-only tag forms stay unregistered (ADR-0001).
- **Custom elements are `display: inline` by default**: add a `display` rule in the component stylesheet.
- **Degrade gracefully.** Without JS the markup must still render sensibly (a password field stays masked; tabs keep native radio behavior).
- **Element options are `data-*` attributes** (`data-label-show`, `data-label-hide`), not bare attributes, even though the tag is its own namespace. One attribute system across the kit.
- Do not attach element classes to `window`; `export` them for module consumers. `window` is reserved for genuine imperative APIs (`window.Toaster`, `window.Reveal`, `window.Carousel`, `window.Utils`, `window.Signals`, `window.Zazz`).

### Reactive state (signals)

Zazz bets on the [TC39 Signals proposal](https://github.com/tc39/proposal-signals) for component state, via `signal-polyfill` wrapped by `base/signals.ts`.

- **`base/signals.ts` is the only file allowed to import `signal-polyfill`.** Components import `state`, `computed`, and `effect` from the wrapper, so an API shift (or native signals shipping) changes one file.
- **Division of labor:** DOM events and observers are _input adapters_ that write into `state`; `computed` holds _pure derived logic_ (the unit-testable part); `effect` is the _output adapter_ that writes back to the DOM. `effect` accepts an `AbortSignal`, so an element's existing controller tears reactive work down with everything else; its returned disposer also implements `Symbol.dispose`, so short-lived effects (tests, scoped work) can be bound with `using`.
- **Not everything is a signal.** Timers, transition choreography, and DOM construction stay imperative; the DOM remains the source of truth for element lists (HTML-first). A component with no derived state (e.g. `tabs.ts`) needs no signals at all.
- Tests live next to the module (`signals.test.ts`); run them with `pnpm --filter @zazz-ui/core test`.

### Data-attribute configuration

Component scripts read configuration from HTML data attributes rather than JS options objects.

- Use a consistent prefix per component: `data-carousel-*`, `data-reveal-*`.
- Parse attributes with `Utils.parseDataAttributes(node, "data-carousel-")`, which converts kebab-case to camelCase and coerces types via `Utils.parseValue`. It returns `Record<string, unknown>`; when a caller needs a typed shape, wrap it once at its own boundary (see the `NativeOptions` read in `base/carousel-scroll.ts`) rather than asserting at each call site. Parse for a single expected type directly instead (the toaster reads `data-toaster-duration` with `Number`).
- Document the full attribute reference in the file's `@fileoverview` block.
- Set lifecycle attributes on the DOM (`data-carousel-init`) so scripts can detect already-initialized elements.
- Keep the attribute families straight (ADR-0013): identity is `data-ui="<name>"` (a token list, matched with `~=`); **everything a primitive owns** is `data-<primitive>-<key>`: config (`data-carousel-loop`, `data-reveal-duration`), variants and states (`data-button-variant`, `data-tabs-state`), and **interior parts** (`data-<primitive>-slot="<part>"`). Globals that belong to no primitive are named for what they set: navigation's `data-navigation="swap"` and `data-navigation-persist="<id>"`, the drag opt-out, `data-draggable="false"`, and the color scheme, `data-theme="dark"` / `"light"`, so a script sets `document.documentElement.dataset.theme` and leaves `data-ui` alone. Selectors on `data-<primitive>-*` compound with the identity, and `parseDataAttributes` runs only on elements that carry it. The one exception is a custom-command invoker: the toaster reads `data-toaster-*` off any `command="--toast*"` button, and `<ui-debug>` accepts an identity's attributes on an invoker whose command names it. Kit JS never reads or writes `class`.

Enable carousel plugins with a space-separated token list (`data-carousel-plugins="autoplay"`). Boolean flags can use explicit values (`data-carousel-keyboard="false"`).

Name a data attribute for the setting and put the choice in its value: `data-<identity-or-setting>="<value>"`. Never put the value in the name (`data-draggable="false"`, not `data-ui-no-drag`), and never read a setting by presence alone, or `="false"` would turn it on: compare the value (`data-otp-submit-behavior="auto"`).

### Dependencies and load order

Scripts declare dependencies with ES imports so the module graph resolves order: the entry module (`index.ts`, loaded as the emitted `index.js`) is the only tag a page loads.

| Script                                | Imports                                                                                                 | Notes                                                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base/utils.ts`                       | none                                                                                                    | Provides `window.Utils`                                                                                                                                              |
| `base/signals.ts`                     | `signal-polyfill` (npm)                                                                                 | The **only** file allowed to import the polyfill                                                                                                                     |
| `base/zazz-element.ts`                | none                                                                                                    | `ZazzElement` base + refresh registry; provides `window.Zazz`                                                                                                        |
| `base/reveal.ts`                      | `base/zazz-element.ts`                                                                                  | Registers a refresh hook                                                                                                                                             |
| `base/dialog-lifecycle.ts`            | none                                                                                                    | Owns `<dialog>` visibility; components subscribe to its events                                                                                                       |
| `base/carousel-scroll.ts`             | `behaviors/gesture.ts`, `base/utils.ts`                                                                 | The scroll-snap engine: mouse drag, loop, thumbnails, autoplay; stores `_carousel` on the root                                                                       |
| `base/carousel.ts`                    | `base/carousel-scroll.ts`, `base/zazz-element.ts`                                                       | Provides `window.Carousel`; subscribes to `zazz:dialog-open`; registers a refresh hook                                                                               |
| `behaviors/gesture.ts`                | none                                                                                                    | Drag tracking; the consumer writes `translate` while tracking and releases into CSS transitions (ADR-0018)                                                           |
| `ui/carousel/carousel.ts`             | `base/carousel.ts`                                                                                      | `<ui-carousel>` calls `Carousel.initRoot`                                                                                                                            |
| `ui/drawer/drawer.ts`                 | `behaviors/gesture.ts`, `base/zazz-element.ts`                                                          | Subscribes to `zazz:dialog-open` / `zazz:dialog-close` (needs `base/dialog-lifecycle.ts` on the page); refresh hook                                                  |
| `ui/checkbox/checkbox.ts`             | `base/signals.ts`, `base/zazz-element.ts`                                                               | Derives select-all group state via signals; refresh hook                                                                                                             |
| `ui/codearea/codearea.ts`             | `base/zazz-element.ts`                                                                                  | `<ui-codearea>` copy button                                                                                                                                          |
| `ui/color-picker/color-picker.ts`     | `ui/color-picker/color.ts`, `base/zazz-element.ts`                                                      | `<ui-color-picker>`; the browser parses colors through a registered property, so there is no color parser. Needs `autocomplete.ts` on the page for the Swatches list |
| `ui/context-menu/context-menu.ts`     | `ui/menu/menu.ts`, `base/zazz-element.ts`, `behaviors/hotkeys.ts`                                       | `<ui-context-menu>`; a subclass of `<ui-menu>` that adds the pointer, long press, and Menu key                                                                       |
| `ui/embed/embed.ts`                   | `base/zazz-element.ts`                                                                                  | `<ui-embed>` click-to-load iframe                                                                                                                                    |
| `ui/lightbox/lightbox.ts`             | `ui/carousel/carousel.ts`                                                                               | `<ui-lightbox>` opens triggers' targets in the stage                                                                                                                 |
| `ui/password-group/password-group.ts` | `base/signals.ts`                                                                                       | Standalone (`<ui-password>`)                                                                                                                                         |
| `behaviors/list-navigation.ts`        | none                                                                                                    | Arrow-key, Home, and End steps through a list, and letters to the item they start; used by tabs, menu, tree, and `behaviors/typeahead.ts`                            |
| `behaviors/command-score.ts`          | none                                                                                                    | Fuzzy ranking                                                                                                                                                        |
| `behaviors/hotkeys.ts`                | none                                                                                                    | Hotkey parsing and binding, for command and the sidebar; the tree reads `isApplePlatform`                                                                            |
| `behaviors/typeahead.ts`              | `behaviors/command-score.ts`, `behaviors/list-navigation.ts`, `base/zazz-element.ts`, `base/signals.ts` | Base class for autocomplete, combobox, and command                                                                                                                   |
| `ui/resizable/resizable.ts`           | `base/zazz-element.ts`, `base/declarations.ts`, `behaviors/gesture.ts`                                  | `<ui-resizable>`; tracks with `lock: false`, since a splitter moves from the first px. `head.ts` has a small inline copy of the restore                              |
| `ui/sidebar/sidebar.ts`               | `ui/resizable/resizable.ts`, `behaviors/hotkeys.ts`, `base/zazz-element.ts`                             | Reads its mode from `--ui-sidebar-mode`, never a width; refresh hook, and `onGroupReady` for layouts added later                                                     |
| `ui/number-input/number-input.ts`     | `base/zazz-element.ts`                                                                                  | `<ui-number-input>`; tries each step on a detached input first, so the real one changes once and a bound is known                                                    |
| `ui/slider/slider.ts`                 | `base/zazz-element.ts`                                                                                  | `<ui-slider>`; pointer, clamp, and fill for two range inputs                                                                                                         |
| `ui/stepper/stepper.ts`               | `base/zazz-element.ts`                                                                                  | `<ui-stepper>`; checks one panel through a temporary form, since `reportValidity()` never sets `:user-invalid`                                                       |
| `ui/tabs/tabs.ts`                     | `base/zazz-element.ts`, `behaviors/list-navigation.ts`                                                  | `<ui-tabs>`                                                                                                                                                          |
| `ui/menu/menu.ts`                     | `base/zazz-element.ts`, `behaviors/list-navigation.ts`                                                  | `<ui-menu>`; the ARIA menu contract with `data-menu-pattern=\"actions\"`, which `context-menu.ts` always uses                                                        |
| `ui/toaster/toaster.ts`               | `base/signals.ts`, `base/zazz-element.ts`, `behaviors/gesture.ts`                                       | `<ui-toaster>` + `window.Toaster` toast API; swipe-to-dismiss                                                                                                        |
| `ui/tree/tree.ts`                     | `base/zazz-element.ts`, `behaviors/list-navigation.ts`, `behaviors/hotkeys.ts`                          | Refresh hook; Ctrl or Cmd for select all; no wrapping, so it reads `listStep` and `typeAhead`, not `stepIndex`                                                       |
| `base/navigation.ts`                  | `base/zazz-element.ts`                                                                                  | Opt-in per page; drains the refresh registry after a body swap                                                                                                       |
| `base/declarations.ts`                | none                                                                                                    | The `style` attribute parser                                                                                                                                         |
| `base/csp.ts`                         | `base/declarations.ts`                                                                                  | Dynamic import from `index.ts` when the page's CSP blocks inline style attributes                                                                                    |
| `ui/debug/debug.ts`                   | `base/zazz-element.ts`, `base/utilities.ts`, `manifest.ts`                                              | Development only; not in `index.ts` — `zazz-ui add debug`                                                                                                            |
| `ui/style-guard/style-guard.ts`       | none                                                                                                    | Optional; not in `index.ts` — a page adds it (or `zazz-ui add style-guard`) when legacy JS rewrites `style`                                                          |

When a script needs `Utils`, `import { Utils } from "../../base/utils.ts"` (from a `src/primitives/<name>/` folder) rather than duplicating parsing logic. `signal-polyfill` ships as a real ES module imported by bare specifier; the page import map (generated by `head.ts`, pinned + SRI-checked) resolves it, so the module graph orders everything and pages load exactly one script tag.

### Behaviors

A behavior is interaction logic that more than one primitive needs: the keys that move through a list, a drag that follows the pointer. It lives in `src/behaviors/<name>.ts`, with its tests beside it in `<name>.test.ts`.

`src/base/` holds the core runtime and the kit's own machinery (signals, the element base, navigation, the utility tables), along with older shared engines such as the carousel's and reveal. `src/primitives/<name>/` owns one identity: its markup, CSS, and script. A behavior is neither: it has no identity and no CSS, and a page loads it only because a script that needs it imports it.

**When to add one.** Extract a behavior when a second primitive needs the same logic, not before. One consumer keeps its logic in its own file. If the shared function would need a separate option for each consumer, the primitives are not doing the same thing, so leave the logic where it is.

**What a behavior file is:**

- **Named for the interaction**, as a noun: `list-navigation`, never `tabs-keys` or `menu-utils`. A tree's keys would be `tree-navigation.ts`, a grid's `grid-navigation.ts`.
- **Module exports only.** It does not attach to `window`, define a custom element, auto-initialize, or read a `data-ui` identity. A consumer calls it.
- **Decisions apart from DOM writes.** Where it can be, the decision is a pure function that takes plain values and returns one (`listStep(key, layout)`, `stepIndex(current, step, count)`), so the unit project can test it without a page. A helper that has to read an element (`isDisabledItem`) only reads it. The primitive finds its own items and does its own writes (focus, `checked`, state attributes), because those differ per primitive and are part of its markup contract.
- **Never imports a primitive.** A behavior imports from `base/` or from another behavior. A `base/` module may import a behavior, as `base/carousel-scroll.ts` imports `behaviors/gesture.ts`.
- **A header that lists its consumers.** The `@fileoverview` says which scripts use it. A new consumer's header names the behavior file, as the tabs' and the menu's do.

**Wiring a behavior in.** Import it by relative path with the `.ts` extension, then list the emitted `.js` in the consumer's `base` array and in its `WEB_COMPONENT_SCRIPT_FILES` entry in `src/manifest.ts`, so the CLI vendors it and the granular head loads it. Add rows to the two tables above.

A behavior may be a base class when the shared logic owns state and listeners: `behaviors/typeahead.ts` exports `TypeaheadElement`, which autocomplete, combobox, and command extend. It still defines no element of its own. `behaviors/command-score.ts` is the ranking function behind it, vendored under ADR-0007.

### Patterns scripts share

Some logic repeats without being worth a behavior. Write it the same way each time:

- **Ignore a nested instance.** An element handles an event only when it owns the target: `target.closest('ui-menu, [data-ui~="menu"]') === this`. Name both the tag and the attribute form in the selector.
- **Read the writing direction when the event happens**, from the element the direction applies to: `getComputedStyle(list).direction === "rtl"`. Never read `dir` attributes, and never cache the answer at setup.
- **Skip disabled items with `isDisabledItem()`** from `behaviors/list-navigation.ts`, which covers both `:disabled` and `aria-disabled="true"`.
- **A form reset applies after its event.** Listen on the control's form and re-read in a task: `form.addEventListener("reset", () => setTimeout(sync), { signal })`. A microtask is too early when the user clicked the button: it runs between the listener and the reset.
- **Find the step before preventing the key.** A key handler returns on a key it does not handle, and calls `preventDefault()` only once it knows it will act.

### DOM interaction patterns

- **Query within scope.** Accept an optional root element (`initCarousels(scope)`) so init can target a subtree (e.g. an opened dialog).
- **Early returns for guards.** Check required elements and skip gracefully rather than throwing.
- **Store instances on DOM nodes** when external access is needed: `root._carousel = api`. Use a leading underscore to signal internal state.
- **Observe DOM changes** with `MutationObserver` when elements are hidden at init time (closed dialogs).
- **A listener outside the element does not rely on `close` to be removed.** Swap navigation replaces the `<body>`, and a dialog or popover removed while open fires no `close` or `toggle` that reaches the document. A script that binds `window`, `document`, or `visualViewport` for an element's open state checks `isConnected` in the listener and unbinds when it fails, and registers a refresh hook to let go right after a swap. Custom elements get this from `ZazzElement`'s signal. The drawer once held the page's scroll position from a `window` listener that only `close` removed, so after a navigation from inside an open drawer the next page could not scroll.
- **Delegate events** at `document` level when triggers can appear anywhere (`initStartLinks`).
- **Respect focus and input context.** Skip keyboard handlers when focus is in form fields or contenteditable elements.

### Classes vs functions

- Use a **class** when the module manages persistent instance state (`Reveal` with observers and config).
- Use **functions** for stateless init and helpers (`initCarousels`, `parseValue`).
- Use **private class fields** (`#observers`, `#getObserver`) for encapsulation.
- Use **`const` arrow functions** for callbacks and short helpers; **`function` declarations** for hoisted init functions called before definition in the file.

### Scoped resources (`using`)

Prefer a [`using` declaration](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/using) (Explicit Resource Management) for **scoped acquire/release**: a resource acquired and released within one function scope, where the release must run at scope exit even when the code in between throws or returns early. Examples in the kit: temporarily unclamping toast heights for a batch measurement (`toaster.ts` `#reindex`), or a test-scoped `effect` (the disposer `effect()` returns implements `Symbol.dispose`, so `using dispose = effect(...)` tears it down at scope end).

```typescript
using _measure = unclampForMeasure(toasts); // restore runs at scope exit, throw or not
const entries = toasts.map((toast) => ({ node: toast, height: toast.offsetHeight }));
```

Rules:

- **TypeScript sources only, never in vanilla JS.** Safari has no native Explicit Resource Management, so `using` must not appear in docs snippets, example HTML, inline `<script>`s, or anything shipped uncompiled. In `.ts` sources it is safe only because both compilers lower it to plain try/finally: tsc (target ES2022) for the per-file output, and `vp pack` for `dist/zazz.js`, whose `target: "es2022"` in `vite.config.ts` is pinned to tsc's by `scripts/pack-target.test.ts`. Before 0.6.1 the bundle was left at esnext and shipped `using` verbatim, so Safari could not parse it.
- **Add the symbol fallback to every module that touches the protocol.** The compiled helpers (and `[Symbol.dispose]` method definitions) read `Symbol.dispose` at runtime and throw where it does not exist. Any file that declares `using` or creates a disposable carries this line after its imports:

  ```typescript
  (Symbol as { dispose: symbol }).dispose ??= Symbol("Symbol.dispose");
  ```

- **`using` is for same-scope cleanup only.** Cleanup that spans callbacks (element lifecycles from `connectedCallback()` to `disconnectedCallback()`, long-lived observers) stays on `AbortController` and explicit `disconnect()`; `using` cannot model it.
- **This is the one deliberate exception to line-for-line emit.** Files containing `using` gain tsc's injected `__addDisposableResource`/`__disposeResources` helpers (~50 lines) in the published `.js`. Reach for it where guaranteed cleanup earns that; do not scatter it decoratively.
- `erasableSyntaxOnly` permits `using`: it is JavaScript syntax, not TypeScript-only syntax. The types come from `"ESNext.Disposable"` in the tsconfig `lib`.

### Syntax and style

- Double quotes for strings.
- Semicolons required.
- Optional chaining (`?.`) and nullish coalescing where they simplify guards.
- `using` for scoped acquire/release in `.ts` sources, never in vanilla-JS snippets (see [Scoped resources](#scoped-resources-using)).
- Types live in TypeScript annotations, not JSDoc braces; ambient types for CDN and cross-script globals stay in `globals.d.ts`.
- **Erasable syntax only**: no enums, namespaces, or parameter properties; nothing that requires tsc to generate code (`erasableSyntaxOnly` enforces this). Use `import type` / `export type` for type-only imports (`verbatimModuleSyntax`).
- Import sibling modules with explicit `.ts` extensions (`rewriteRelativeImportExtensions` emits them as `.js`).
- Run `pnpm --filter @zazz-ui/core test` after editing to validate types.
- **Test the motion a script waits on.** Browser tests often switch transitions off for speed (`useCss("dialog { transition: none }")`). A primitive whose script times anything off a transition (a `transitionend` listener, a duration read with `maxTransitionMs`) also gets at least one browser test with transitions on, run in WebKit as well as Chromium (`ZAZZ_BROWSERS=webkit`). The drawer's swipe dismissal passed every transition-free Chromium test while WebKit dropped the closed dialog with no exit motion.

---

## JSDoc conventions

JSDoc here is prose documentation, not typing: types live in the TypeScript signatures, and the comments survive the emit (`removeComments: false`), so what you write is what consumers read in the published `.js`. For tags not covered here, see the [JSDoc tag reference](https://jsdoc.app/).

### Required rules

1. **Every JSDoc block must include `@description`.** Do not rely on a bare first line without the tag.
2. **Use JSDoc for all public API documentation**: file headers, classes, functions, interfaces, and export namespaces.
3. **Use inline `//` comments only for implementation notes**: guards, event binding, non-obvious logic. Never duplicate JSDoc content inline.
4. **Tag descriptions use a hyphen separator:** `@param name - Description.` No type braces: the type lives in the signature.
5. **Optionality and defaults live in the signature** (`options: RevealOptions = {}`), not in bracket notation: JSDoc carries only the prose.

### Tag order

Use this order when multiple tags apply:

```
@description
(extended prose, if any)
@param
@returns
@private
@see
@example
```

For file-level blocks, `@fileoverview` comes first, then `@description`, then `@see` / `@example`.

### Required vs optional tags

| Tag             | Required on                          | Notes                                                                |
| --------------- | ------------------------------------ | -------------------------------------------------------------------- |
| `@fileoverview` | Every file                           | Module-level summary                                                 |
| `@description`  | Every JSDoc block                    | One-line summary; extended prose below if needed                     |
| `@param`        | Functions with parameters            | Hyphen description only; the type lives in the signature             |
| `@returns`      | Functions that return a value        | Prose description; omit for `void` functions                         |
| `@private`      | Non-exported helpers                 | Module-scoped functions not on the export object                     |
| `@namespace`    | Export objects (`Utils`, `Carousel`) | Document each exported key with `@property` (name + prose, no types) |
| `@see`          | External references                  | MDN, library docs, related APIs                                      |
| `@example`      | Usage demonstrations                 | Runnable code or HTML snippets                                       |
| `@class`        | Classes                              | Optional; use with `@description` on the class block                 |

Config/option object shapes are TypeScript `interface`s, not `@typedef` blocks: give each field a `/** ... */` doc comment (see the template below).

### Section dividers

In long files, use thin single-line markers to group related code:

```javascript
// --- Dot navigation ---
```

Do not use banner block comments (`/* ==== ... ==== */`).

### Templates

#### File header

```javascript
/**
 * @fileoverview Short module title.
 * @description What this module does and when to load it.
 *
 * Extended notes, attribute references, or architecture context.
 *
 * @see https://example.com/docs
 *
 * @example
 * <div data-feature="value">...</div>
 */
```

#### Function

```typescript
/**
 * @description One-line summary.
 *
 * Optional extended description.
 *
 * @param name - Parameter description.
 * @returns Return value description.
 * @private
 * @example
 * myFunction(arg);
 */
function myFunction(name: string): number {}
```

#### Class

```typescript
/**
 * @class
 * @description Initializes viewport entry animations.
 *
 * @example
 * const reveal = new Reveal();
 */
class Reveal {
  /**
   * @description Creates a new Reveal instance.
   *
   * @param options - Configuration options.
   */
  constructor(options: RevealOptions = {}) {}
}
```

#### Config interface

```typescript
interface RevealConfig {
  /** Margin around the root for IntersectionObserver. */
  margin: string;
  /** Visibility threshold (0 to 1) to trigger animations. */
  threshold: number;
}
```

#### Export namespace

```typescript
/**
 * @namespace Utils
 * @description Shared DOM and data-attribute parsing utilities.
 *
 * @property parseValue - Converts string values to typed values.
 * @property parseDataAttributes - Parses prefixed data attributes.
 */
const Utils = { parseValue, parseDataAttributes };
```

### Before and after

#### File header (navigation.ts)

**Before:**

```javascript
// SPA-like navigation without a framework, using the Navigation API.
// https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API
```

**After:**

```javascript
/**
 * @fileoverview Opt-in in-page navigation via the Navigation API.
 * @description On pages with `data-navigation="swap"`, swaps the body in
 * place, keeping only `data-navigation-persist` elements.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API
 */
```

#### Function (utils.ts)

**Before:**

```javascript
/**
 * Converts string values to their appropriate JavaScript types
 *
 * @param {string} value - The string value to convert
 * @returns {boolean|number|Array|string} - Converted value in appropriate type
 *
 * Examples:
 * parseValue("true") → true (boolean)
 */
```

**After** (types move into the signature):

```typescript
/**
 * @description Converts string values to their appropriate JavaScript types.
 *
 * @param value - The string value to convert.
 * @returns Converted value in the appropriate type.
 *
 * @example
 * parseValue("true"); // true
 * parseValue("42"); // 42
 */
function parseValue(value: string): boolean | number | unknown[] | string {}
```

#### Section divider (carousel.ts)

**Before:**

```javascript
/* ===========================================================================
    DOT NAVIGATION HELPER FUNCTIONS
    =========================================================================== */
```

**After:**

```javascript
// --- Dot navigation ---
```

#### Private helper (carousel-scroll.ts)

**Before:**

```javascript
/**
 * Creates dot buttons based on the number of carousel slides
 */
const addDotBtnsWithClickHandlers = () => { ... };
```

**After:**

```javascript
/**
 * @description Creates dot buttons for each slide and binds click handlers.
 *
 * @private
 */
const addDotBtnsWithClickHandlers = () => { ... };
```
