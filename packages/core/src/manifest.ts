"use strict";

/**
 * @fileoverview The kit's distribution manifest: machine-readable facts about
 * every primitive — its files, its dependencies on other primitives and base
 * scripts, its bare npm imports, and its example fragments.
 * @description This is the single data source for anything that assembles a
 * subset of the kit: the `zazz-ui` CLI (`add` resolves the dependency closure
 * from `PRIMITIVES`), the docs site (install blocks and previews), and the
 * head builder's granular CDN mode. Presentation metadata for the docs
 * previews (iframe heights, placement) is docs-site state and lives in the
 * docs app (`apps/docs/lib/preview-manifest.ts`), not in the published kit.
 *
 * Paths are tarball-relative to the package `src/` root. Script fields list
 * the emitted `.js` files (the published, browser-runnable form); consumers
 * that want `.ts` sources or `.d.ts` types swap the extension. `manifest.test.ts`
 * guards this file against drift: every primitive directory must have an
 * entry, every listed file must exist, and every bare specifier must be
 * pinned in `head.ts`'s import map.
 */

// --- Manifest version ---

/**
 * Compatibility version of this manifest's shape. Consumers (the CLI) declare
 * the range they understand and fail gracefully on a newer value. Bumping it
 * is by definition a breaking kit change.
 */
export const MANIFEST_VERSION = 2;

// --- Primitive entries ---

/** One primitive's distribution facts. All paths are `src/`-relative. */
export interface PrimitiveEntry {
  /** Stylesheets owned by the primitive (usually one; empty = markup-only). */
  css: string[];
  /** Scripts owned by the primitive, in load order. */
  js: string[];
  /**
   * Non-core shared scripts (`base/` and `behaviors/`) its behavior needs, in load order. The core
   * runtime (`CORE_RUNTIME`) is assumed present (vendored by `init`, bundled
   * in `dist/zazz.js`) and is never listed here.
   */
  base: string[];
  /** Other primitives whose css/markup contract this primitive requires. */
  primitives: string[];
  /**
   * Bare npm specifiers reachable from this primitive's script chain (its own
   * `js` plus `base` plus the core runtime they import). Every value must have
   * an import-map pin in `head.ts`; a page loading this primitive's scripts
   * granularly needs these mapped.
   */
  bare: string[];
  /** Example fragments (`--examples`, docs previews). */
  examples: string[];
  /**
   * The primitive's generated data file (`scripts/primitive-data.ts`): its identities, tag forms,
   * hooks, attributes, slots, and states. Kits from before the data files have none.
   */
  data?: string;
  /**
   * An optional font it can use: its stylesheet, font files, and licenses. The kit never loads
   * one by itself; `zazz-ui add <name> --font` vendors it.
   */
  font?: string[];
  /** Tag forms the primitive is styled or registered under (`ui-tabs`); absent = attribute form only. */
  tags?: string[];
}

/** Bare specifiers pulled in by `base/signals.ts` (core runtime). */
const SIGNALS_BARE = ["signal-polyfill"];

/** The carousel stack: the gesture behavior, the scroll-snap engine, and the page wiring. */
const CAROUSEL_BASE = ["behaviors/gesture.js", "base/carousel-scroll.js", "base/carousel.js"];

/** The typeahead engine stack shared by autocomplete, combobox, and command. */
const TYPEAHEAD_BASE = [
  "behaviors/list-navigation.js",
  "behaviors/command-score.js",
  "behaviors/hotkeys.js",
  "behaviors/typeahead.js",
];

/**
 * Every primitive in the kit, keyed by directory name under `src/primitives/`.
 * `primitives` dependencies mirror each stylesheet's `@requires` header (the
 * authoritative record of cross-primitive contracts), plus the primitives its
 * example fragments compose: a `data-font` role needs `font`, a `data-ui="link"`
 * needs `link`. Markup-only primitives list only the latter.
 */
export const PRIMITIVES: Record<string, PrimitiveEntry> = {
  accordion: {
    tags: ["ui-accordion"],
    css: ["primitives/accordion/accordion.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/accordion/accordion.html"],
    data: "primitives/accordion/accordion.json",
  },
  "alert-dialog": {
    css: ["primitives/alert-dialog/alert-dialog.css"],
    js: [],
    base: [],
    primitives: ["dialog"],
    bare: [],
    examples: ["primitives/alert-dialog/alert-dialog.html"],
    data: "primitives/alert-dialog/alert-dialog.json",
  },
  autocomplete: {
    tags: ["ui-autocomplete"],
    css: ["primitives/autocomplete/autocomplete.css"],
    js: ["primitives/autocomplete/autocomplete.js"],
    base: TYPEAHEAD_BASE,
    primitives: ["popover", "button", "fields", "select", "input"],
    bare: SIGNALS_BARE,
    examples: [
      "primitives/autocomplete/autocomplete.html",
      "primitives/autocomplete/autocomplete-groups.html",
    ],
    data: "primitives/autocomplete/autocomplete.json",
  },
  avatar: {
    css: ["primitives/avatar/avatar.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/avatar/avatar.html"],
    data: "primitives/avatar/avatar.json",
  },
  badge: {
    css: ["primitives/badge/badge.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/badge/badge.html", "primitives/badge/badge-icon.html"],
    data: "primitives/badge/badge.json",
  },
  breadcrumbs: {
    css: [],
    js: [],
    base: [],
    primitives: ["button"],
    bare: [],
    examples: ["primitives/breadcrumbs/breadcrumbs.html"],
    data: "primitives/breadcrumbs/breadcrumbs.json",
  },
  button: {
    css: ["primitives/button/button.css"],
    js: [],
    base: [],
    primitives: ["kbd", "fields"],
    bare: [],
    examples: [
      "primitives/button/button.html",
      "primitives/button/button-icon.html",
      "primitives/button/button-icon-only.html",
    ],
    data: "primitives/button/button.json",
  },
  "button-group": {
    tags: ["ui-button-group"],
    css: ["primitives/button-group/button-group.css"],
    js: [],
    base: [],
    primitives: ["button"],
    bare: [],
    examples: [
      "primitives/button-group/button-group.html",
      "primitives/button-group/button-group-vertical.html",
    ],
    data: "primitives/button-group/button-group.json",
  },
  callout: {
    css: ["primitives/callout/callout.css"],
    js: [],
    base: [],
    primitives: ["font"],
    bare: [],
    examples: ["primitives/callout/callout.html"],
    data: "primitives/callout/callout.json",
  },
  card: {
    tags: ["ui-card"],
    css: ["primitives/card/card.css"],
    js: [],
    base: [],
    primitives: ["font", "link"],
    bare: [],
    examples: [
      "primitives/card/card.html",
      "primitives/card/card-horizontal.html",
      "primitives/card/card-product.html",
      "primitives/card/card-login.html",
      "primitives/card/card-article.html",
      "primitives/card/card-link.html",
      "primitives/card/card-subgrid.html",
    ],
    data: "primitives/card/card.json",
  },
  carousel: {
    tags: ["ui-carousel"],
    css: ["primitives/carousel/carousel.css"],
    js: ["primitives/carousel/carousel.js"],
    base: CAROUSEL_BASE,
    primitives: [],
    bare: [],
    examples: [
      "primitives/carousel/carousel.html",
      "primitives/carousel/carousel-thumbnails.html",
      "primitives/carousel/carousel-autoplay.html",
    ],
    data: "primitives/carousel/carousel.json",
  },
  checkbox: {
    css: ["primitives/checkbox/checkbox.css"],
    js: ["primitives/checkbox/checkbox.js"],
    base: [],
    primitives: ["fields"],
    bare: SIGNALS_BARE,
    examples: ["primitives/checkbox/checkbox.html", "primitives/checkbox/checkbox-tasklist.html"],
    data: "primitives/checkbox/checkbox.json",
  },
  codearea: {
    tags: ["ui-codearea"],
    css: ["primitives/codearea/codearea.css"],
    js: ["primitives/codearea/codearea.js"],
    base: [],
    primitives: ["button", "textarea"],
    bare: [],
    examples: [
      "primitives/codearea/codearea.html",
      "primitives/codearea/codearea-header.html",
      "primitives/codearea/codearea-textarea.html",
      "primitives/codearea/codearea-theme.html",
    ],
    data: "primitives/codearea/codearea.json",
    font: [
      "fonts/mono/geist-mono-highlight.css",
      "fonts/mono/GeistMonoHighlight.woff2",
      "fonts/mono/OFL.txt",
      "fonts/mono/LICENSE-gpu-lexer.txt",
    ],
  },
  "color-picker": {
    tags: ["ui-color-picker"],
    css: ["primitives/color-picker/color-picker.css"],
    js: ["primitives/color-picker/color.js", "primitives/color-picker/color-picker.js"],
    base: TYPEAHEAD_BASE,
    primitives: ["fields", "input", "button", "font", "popover", "autocomplete", "slider"],
    bare: SIGNALS_BARE,
    examples: [
      "primitives/color-picker/color-picker.html",
      "primitives/color-picker/color-picker-popover.html",
      "primitives/color-picker/color-picker-channels.html",
    ],
    data: "primitives/color-picker/color-picker.json",
  },
  combobox: {
    tags: ["ui-combobox"],
    css: ["primitives/combobox/combobox.css"],
    js: ["primitives/combobox/combobox.js"],
    base: TYPEAHEAD_BASE,
    primitives: ["popover", "button", "fields", "badge", "select"],
    bare: SIGNALS_BARE,
    examples: [
      "primitives/combobox/combobox.html",
      "primitives/combobox/combobox-multiselect.html",
    ],
    data: "primitives/combobox/combobox.json",
  },
  command: {
    tags: ["ui-command"],
    css: ["primitives/command/command.css"],
    js: ["primitives/command/command.js", "primitives/command/command-actions.js"],
    base: TYPEAHEAD_BASE,
    primitives: ["popover", "button", "fields", "dialog", "menu", "select", "kbd"],
    bare: SIGNALS_BARE,
    examples: [
      "primitives/command/command.html",
      "primitives/command/command-dialog.html",
      "primitives/command/command-actions.html",
    ],
    data: "primitives/command/command.json",
  },
  "context-menu": {
    tags: ["ui-context-menu"],
    css: ["primitives/context-menu/context-menu.css"],
    js: ["primitives/context-menu/context-menu.js"],
    base: ["behaviors/hotkeys.js"],
    primitives: ["menu", "popover", "button", "separator", "kbd", "checkbox", "radio", "font"],
    bare: [],
    examples: [
      "primitives/context-menu/context-menu.html",
      "primitives/context-menu/context-menu-region.html",
    ],
    data: "primitives/context-menu/context-menu.json",
  },
  debug: {
    css: [],
    js: ["primitives/debug/audit-core.js", "primitives/debug/debug.js"],
    base: ["base/kit-styling.js", "base/utilities.js"],
    primitives: [],
    bare: [],
    examples: [],
    data: "primitives/debug/debug.json",
  },
  dialog: {
    css: ["primitives/dialog/dialog.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/dialog/dialog.html", "primitives/dialog/dialog-with-form.html"],
    data: "primitives/dialog/dialog.json",
  },
  drawer: {
    css: ["primitives/drawer/drawer.css"],
    js: ["primitives/drawer/drawer.js"],
    base: ["behaviors/gesture.js"],
    primitives: ["dialog", "button"],
    bare: [],
    tags: ["ui-drawer-indent"],
    examples: [
      "primitives/drawer/drawer.html",
      "primitives/drawer/drawer-responsive-dialog.html",
      "primitives/drawer/drawer-snap.html",
      "primitives/drawer/drawer-nested.html",
      "primitives/drawer/drawer-indent.html",
    ],
    data: "primitives/drawer/drawer.json",
  },
  embed: {
    tags: ["ui-embed"],
    css: ["primitives/embed/embed.css"],
    js: ["primitives/embed/embed.js"],
    base: [],
    primitives: ["button", "fields", "slider", "toggle", "toolbar"],
    bare: [],
    examples: ["primitives/embed/embed.html", "primitives/embed/embed-video.html"],
    data: "primitives/embed/embed.json",
  },
  fields: {
    css: ["primitives/fields/fields.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/fields/fields.html"],
    data: "primitives/fields/fields.json",
  },
  font: {
    css: ["primitives/font/font.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/font/font.html"],
    data: "primitives/font/font.json",
  },
  input: {
    css: ["primitives/input/input.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: [
      "primitives/input/input.html",
      "primitives/input/input-icon-leading.html",
      "primitives/input/input-icon-trailing.html",
    ],
    data: "primitives/input/input.json",
  },
  "input-group": {
    css: ["primitives/input-group/input-group.css"],
    js: [],
    base: [],
    primitives: ["fields", "input", "textarea", "button"],
    bare: [],
    examples: [
      "primitives/input-group/input-group.html",
      "primitives/input-group/input-group-password-group.html",
    ],
    data: "primitives/input-group/input-group.json",
  },
  group: {
    tags: ["ui-group"],
    css: ["primitives/group/group.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/group/group.html"],
    data: "primitives/group/group.json",
  },
  kbd: {
    tags: ["ui-kbd-group"],
    css: ["primitives/kbd/kbd.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/kbd/kbd.html", "primitives/kbd/kbd-group.html"],
    data: "primitives/kbd/kbd.json",
  },
  layout: {
    tags: ["ui-layout"],
    css: ["primitives/layout/layout.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/layout/layout.html"],
    data: "primitives/layout/layout.json",
  },
  lightbox: {
    tags: ["ui-lightbox"],
    css: ["primitives/lightbox/lightbox.css"],
    js: ["primitives/lightbox/lightbox.js"],
    base: CAROUSEL_BASE,
    primitives: ["dialog", "carousel", "button"],
    bare: [],
    examples: [
      "primitives/lightbox/lightbox.html",
      "primitives/lightbox/lightbox-article.html",
      "primitives/lightbox/lightbox-single.html",
      "primitives/lightbox/lightbox-carousel.html",
    ],
    data: "primitives/lightbox/lightbox.json",
  },
  link: {
    css: ["primitives/link/link.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/link/link.html"],
    data: "primitives/link/link.json",
  },
  list: {
    css: ["primitives/list/list.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: [
      "primitives/list/list.html",
      "primitives/list/list-check.html",
      "primitives/list/list-ordered.html",
    ],
    data: "primitives/list/list.json",
  },
  menu: {
    tags: ["ui-menu"],
    css: ["primitives/menu/menu.css"],
    js: ["primitives/menu/menu.js"],
    base: ["behaviors/list-navigation.js"],
    primitives: ["popover", "button", "font"],
    bare: [],
    examples: [
      "primitives/menu/menu.html",
      "primitives/menu/menu-actions.html",
      "primitives/menu/menu-interest.html",
    ],
    data: "primitives/menu/menu.json",
  },
  menubar: {
    css: [],
    js: [],
    base: [],
    primitives: ["menu", "button", "separator"],
    bare: [],
    examples: ["primitives/menubar/menubar.html", "primitives/menubar/menubar-help-search.html"],
    data: "primitives/menubar/menubar.json",
  },
  meter: {
    css: ["primitives/meter/meter.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/meter/meter.html"],
    data: "primitives/meter/meter.json",
  },
  "mobile-menu": {
    css: ["primitives/mobile-menu/mobile-menu.css"],
    js: [],
    base: [],
    primitives: ["sidebar", "tree", "sheet"],
    bare: [],
    examples: ["primitives/mobile-menu/mobile-menu.html"],
    data: "primitives/mobile-menu/mobile-menu.json",
  },
  "navigation-menu": {
    css: ["primitives/navigation-menu/navigation-menu.css"],
    js: [],
    base: [],
    primitives: ["popover", "button"],
    bare: [],
    examples: [
      "primitives/navigation-menu/navigation-menu.html",
      "primitives/navigation-menu/navigation-menu-simple.html",
      "primitives/navigation-menu/navigation-menu-interest.html",
      "primitives/navigation-menu/navigation-menu-featured.html",
      "primitives/navigation-menu/navigation-menu-icon-grid.html",
      "primitives/navigation-menu/navigation-menu-megamenu.html",
    ],
    data: "primitives/navigation-menu/navigation-menu.json",
  },
  "number-input": {
    tags: ["ui-number-input"],
    css: ["primitives/number-input/number-input.css"],
    js: ["primitives/number-input/number-input.js"],
    base: [],
    primitives: ["fields", "input", "input-group", "button"],
    bare: [],
    examples: [
      "primitives/number-input/number-input.html",
      "primitives/number-input/number-input-format.html",
      "primitives/number-input/number-input-stacked.html",
    ],
    data: "primitives/number-input/number-input.json",
  },

  otp: {
    tags: ["ui-otp"],
    css: ["primitives/otp/otp.css"],
    js: ["primitives/otp/otp.js"],
    base: [],
    primitives: ["fields", "input"],
    bare: SIGNALS_BARE,
    examples: ["primitives/otp/otp.html"],
    data: "primitives/otp/otp.json",
  },
  "password-group": {
    tags: ["ui-password"],
    css: ["primitives/password-group/password-group.css"],
    js: ["primitives/password-group/password-group.js"],
    base: [],
    primitives: ["fields", "input", "button"],
    bare: SIGNALS_BARE,
    examples: ["primitives/password-group/password-group.html"],
    data: "primitives/password-group/password-group.json",
  },
  popover: {
    css: ["primitives/popover/popover.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/popover/popover.html"],
    data: "primitives/popover/popover.json",
  },
  progress: {
    css: ["primitives/progress/progress.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: [
      "primitives/progress/progress.html",
      "primitives/progress/progress-indeterminate.html",
    ],
    data: "primitives/progress/progress.json",
  },
  prose: {
    css: ["primitives/prose/prose.css"],
    js: [],
    base: [],
    primitives: ["font"],
    bare: [],
    examples: ["primitives/prose/prose.html"],
    data: "primitives/prose/prose.json",
  },
  radio: {
    css: ["primitives/radio/radio.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/radio/radio.html"],
    data: "primitives/radio/radio.json",
  },
  rating: {
    css: ["primitives/rating/rating.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: [
      "primitives/rating/rating.html",
      "primitives/rating/rating-half.html",
      "primitives/rating/rating-field.html",
      "primitives/rating/rating-caption.html",
      "primitives/rating/rating-clear.html",
      "primitives/rating/rating-display.html",
    ],
    data: "primitives/rating/rating.json",
  },
  resizable: {
    tags: ["ui-resizable"],
    css: ["primitives/resizable/resizable.css"],
    js: ["primitives/resizable/resizable-layout.js", "primitives/resizable/resizable.js"],
    base: ["behaviors/gesture.js", "base/declarations.js"],
    primitives: ["button", "table", "font"],
    bare: [],
    examples: [
      "primitives/resizable/resizable.html",
      "primitives/resizable/resizable-vertical.html",
      "primitives/resizable/resizable-collapsible.html",
      "primitives/resizable/resizable-snap.html",
      "primitives/resizable/resizable-nested.html",
      "primitives/resizable/resizable-conditional.html",
    ],
    data: "primitives/resizable/resizable.json",
  },
  reveal: {
    css: ["primitives/reveal/reveal.css"],
    js: [],
    base: ["base/reveal.js"],
    primitives: [],
    bare: [],
    examples: ["primitives/reveal/reveal.html"],
    data: "primitives/reveal/reveal.json",
  },
  "rich-text": {
    css: ["primitives/rich-text/rich-text.css"],
    js: [],
    base: [],
    primitives: ["fields", "prose", "toolbar"],
    bare: [],
    examples: ["primitives/rich-text/rich-text.html", "primitives/rich-text/rich-text-line.html"],
    data: "primitives/rich-text/rich-text.json",
  },
  "style-guard": {
    css: [],
    js: ["primitives/style-guard/style-guard.js"],
    base: [],
    primitives: [],
    bare: [],
    examples: [],
    data: "primitives/style-guard/style-guard.json",
  },
  "scroll-fade": {
    css: ["primitives/scroll-fade/scroll-fade.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/scroll-fade/scroll-fade.html"],
    data: "primitives/scroll-fade/scroll-fade.json",
  },
  "segmented-control": {
    tags: ["ui-segmented-control"],
    css: ["primitives/segmented-control/segmented-control.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: [
      "primitives/segmented-control/segmented-control.html",
      "primitives/segmented-control/segmented-control-icons.html",
      "primitives/segmented-control/segmented-control-full.html",
    ],
    data: "primitives/segmented-control/segmented-control.json",
  },
  select: {
    tags: ["ui-multiselect"],
    css: ["primitives/select/select.css"],
    js: ["primitives/select/multiselect.js"],
    base: [],
    primitives: ["fields", "popover", "button", "menu"],
    bare: SIGNALS_BARE,
    examples: [
      "primitives/select/select.html",
      "primitives/select/select-align.html",
      "primitives/select/select-sides.html",
      "primitives/select/select-multiple.html",
    ],
    data: "primitives/select/select.json",
  },
  separator: {
    css: ["primitives/separator/separator.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: ["primitives/separator/separator.html"],
    data: "primitives/separator/separator.json",
  },
  sheet: {
    css: ["primitives/sheet/sheet.css"],
    js: [],
    base: [],
    primitives: ["dialog"],
    bare: [],
    examples: ["primitives/sheet/sheet.html", "primitives/sheet/sheet-sides.html"],
    data: "primitives/sheet/sheet.json",
  },
  sidebar: {
    css: ["primitives/sidebar/sidebar.css"],
    js: ["primitives/sidebar/sidebar.js"],
    base: ["behaviors/hotkeys.js"],
    primitives: [
      "resizable",
      "tree",
      "popover",
      "tooltip",
      "button",
      "badge",
      "menu",
      "avatar",
      "separator",
      "dialog",
      "sheet",
      "font",
    ],
    bare: [],
    examples: [
      "primitives/sidebar/sidebar.html",
      "primitives/sidebar/sidebar-icon.html",
      "primitives/sidebar/sidebar-floating.html",
      "primitives/sidebar/sidebar-inset.html",
      "primitives/sidebar/sidebar-right.html",
      "primitives/sidebar/sidebar-fixed.html",
    ],
    data: "primitives/sidebar/sidebar.json",
  },
  slider: {
    tags: ["ui-slider"],
    css: ["primitives/slider/slider.css"],
    js: ["primitives/slider/slider.js"],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: [
      "primitives/slider/slider.html",
      "primitives/slider/slider-field.html",
      "primitives/slider/slider-range.html",
    ],
    data: "primitives/slider/slider.json",
  },
  stepper: {
    tags: ["ui-stepper"],
    css: ["primitives/stepper/stepper.css"],
    js: ["primitives/stepper/stepper.js"],
    base: [],
    primitives: ["checkbox", "button", "fields", "input", "radio", "font"],
    bare: [],
    examples: [
      "primitives/stepper/stepper.html",
      "primitives/stepper/stepper-progress.html",
      "primitives/stepper/stepper-label-side.html",
      "primitives/stepper/stepper-vertical.html",
      "primitives/stepper/stepper-non-linear.html",
    ],
    data: "primitives/stepper/stepper.json",
  },
  switch: {
    css: ["primitives/switch/switch.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/switch/switch.html"],
    data: "primitives/switch/switch.json",
  },
  table: {
    css: ["primitives/table/table.css"],
    js: [],
    base: [],
    primitives: [],
    bare: [],
    examples: [
      "primitives/table/table.html",
      "primitives/table/table-grid.html",
      "primitives/table/table-alternating.html",
      "primitives/table/table-size-sm.html",
    ],
    data: "primitives/table/table.json",
  },
  tabs: {
    tags: ["ui-tabs"],
    css: ["primitives/tabs/tabs.css"],
    js: ["primitives/tabs/tabs.js"],
    base: ["behaviors/list-navigation.js"],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/tabs/tabs.html", "primitives/tabs/tabs-underline.html"],
    data: "primitives/tabs/tabs.json",
  },
  textarea: {
    css: ["primitives/textarea/textarea.css"],
    js: [],
    base: [],
    primitives: ["fields"],
    bare: [],
    examples: ["primitives/textarea/textarea.html"],
    data: "primitives/textarea/textarea.json",
  },
  timeline: {
    css: ["primitives/timeline/timeline.css"],
    js: [],
    base: [],
    primitives: ["accordion", "avatar", "card", "font", "list", "scroll-fade"],
    bare: [],
    examples: [
      "primitives/timeline/timeline.html",
      "primitives/timeline/timeline-activity.html",
      "primitives/timeline/timeline-split.html",
      "primitives/timeline/timeline-alternate.html",
      "primitives/timeline/timeline-horizontal.html",
      "primitives/timeline/timeline-avatars.html",
    ],
    data: "primitives/timeline/timeline.json",
  },
  toaster: {
    tags: ["ui-toaster"],
    css: ["primitives/toaster/toaster.css"],
    js: ["primitives/toaster/toaster.js"],
    base: ["behaviors/gesture.js"],
    primitives: ["popover", "button"],
    bare: SIGNALS_BARE,
    examples: ["primitives/toaster/toaster.html"],
    data: "primitives/toaster/toaster.json",
  },
  toggle: {
    css: ["primitives/toggle/toggle.css"],
    js: [],
    base: [],
    primitives: ["button"],
    bare: [],
    examples: ["primitives/toggle/toggle.html", "primitives/toggle/toggle-swap.html"],
    data: "primitives/toggle/toggle.json",
  },
  "toggle-group": {
    tags: ["ui-toggle-group"],
    css: ["primitives/toggle-group/toggle-group.css"],
    js: [],
    base: [],
    primitives: ["toggle"],
    bare: [],
    examples: [
      "primitives/toggle-group/toggle-group.html",
      "primitives/toggle-group/toggle-group-multiple.html",
      "primitives/toggle-group/toggle-group-vertical.html",
    ],
    data: "primitives/toggle-group/toggle-group.json",
  },
  toolbar: {
    css: [],
    js: [],
    base: [],
    primitives: [
      "button",
      "button-group",
      "input",
      "select",
      "separator",
      "toggle",
      "toggle-group",
    ],
    bare: [],
    examples: ["primitives/toolbar/toolbar.html"],
    data: "primitives/toolbar/toolbar.json",
  },
  tooltip: {
    tags: ["ui-tooltip"],
    css: ["primitives/tooltip/tooltip.css"],
    js: [],
    base: [],
    primitives: ["popover", "kbd"],
    bare: [],
    examples: [
      "primitives/tooltip/tooltip.html",
      "primitives/tooltip/tooltip-with-kbd.html",
      "primitives/tooltip/tooltip-sides.html",
      "primitives/tooltip/tooltip-disabled.html",
    ],
    data: "primitives/tooltip/tooltip.json",
  },
  tree: {
    css: ["primitives/tree/tree.css"],
    js: ["primitives/tree/tree.js"],
    base: ["behaviors/hotkeys.js", "behaviors/list-navigation.js"],
    primitives: ["accordion", "badge", "button", "checkbox", "fields", "menu"],
    bare: [],
    examples: [
      "primitives/tree/tree.html",
      "primitives/tree/tree-navigation.html",
      "primitives/tree/tree-guides.html",
      "primitives/tree/tree-checkbox.html",
      "primitives/tree/tree-selectable.html",
      "primitives/tree/tree-selectable-multiple.html",
    ],
    data: "primitives/tree/tree.json",
  },
  utilities: {
    css: [],
    js: [],
    base: [],
    primitives: ["font"],
    bare: [],
    examples: [
      "primitives/utilities/aspect-ratio.html",
      "primitives/utilities/basis.html",
      "primitives/utilities/col-span.html",
      "primitives/utilities/compose.html",
      "primitives/utilities/flex-align.html",
      "primitives/utilities/flex-direction.html",
      "primitives/utilities/flex-reverse.html",
      "primitives/utilities/inline-flex.html",
      "primitives/utilities/flex-grow.html",
      "primitives/utilities/gap.html",
      "primitives/utilities/grid-cols.html",
      "primitives/utilities/pile.html",
      "primitives/utilities/gallery.html",
      "primitives/utilities/subgrid.html",
      "primitives/utilities/subgrid-col.html",
      "primitives/utilities/subgrid-row.html",
      "primitives/utilities/grid-responsive.html",
      "primitives/utilities/margin-auto.html",
      "primitives/utilities/mask.html",
      "primitives/utilities/object-fit.html",
      "primitives/utilities/order.html",
      "primitives/utilities/overflow.html",
      "primitives/utilities/padding-compose.html",
      "primitives/utilities/padding.html",
      "primitives/utilities/position.html",
      "primitives/utilities/responsive-flex.html",
      "primitives/utilities/responsive-grid.html",
      "primitives/utilities/size.html",
      "primitives/utilities/space.html",
      "primitives/utilities/width.html",
    ],
    data: "primitives/utilities/utilities.json",
  },
};

// --- Canonical cascade order ---

/**
 * Data files for definitions: folders under `primitives/` that hold only a
 * generated data file, with no primitive behind them. None today.
 */
export const BASE_DATA: string[] = [];

/**
 * Base stylesheets that load before the primitives, in `index.css` order.
 * `_layers.css` declares the cascade layers and must stay first.
 */
export const BASE_CSS_PRE: string[] = [
  "base/_layers.css",
  "base/_variables.css",
  "base/_shadows.css",
  "base/_icons.css",
  "base/_breakpoints.css",
  "base/_reset.css",
  "base/_typography.css",
  "base/_view-transitions.css",
];

/** Base stylesheets that load after the primitives: the final override layer. */
export const BASE_CSS_POST: string[] = [
  "base/_properties.css",
  "base/_properties-sm.css",
  "base/_properties-md.css",
  "base/_properties-lg.css",
  "base/_properties-xl.css",
  "base/_properties-2xl.css",
  "base/_properties-disabled.css",
  "base/_properties-checked-active.css",
  "base/_properties-active.css",
  "base/_properties-focus-visible.css",
  "base/_properties-focus-within.css",
  "base/_properties-checked-hover.css",
  "base/_properties-hover.css",
  "base/_properties-checked.css",
  "base/_properties-current.css",
  "base/_properties-open.css",
  "base/_properties-stuck.css",
  "base/_properties-starting.css",
  "base/_utilities-tier-sm.css",
  "base/_utilities-tier-md.css",
  "base/_utilities-tier-lg.css",
  "base/_utilities-tier-xl.css",
  "base/_utilities-tier-2xl.css",
  "base/_utilities-tier-disabled.css",
  "base/_utilities-tier-checked-active.css",
  "base/_utilities-tier-active.css",
  "base/_utilities-tier-focus-visible.css",
  "base/_utilities-tier-focus-within.css",
  "base/_utilities-tier-checked-hover.css",
  "base/_utilities-tier-hover.css",
  "base/_utilities-tier-checked.css",
  "base/_utilities-tier-current.css",
  "base/_utilities-tier-open.css",
  "base/_utilities-tier-stuck.css",
  "base/_utilities-tier-starting.css",
  "base/_utilities-flow.css",
  "base/_utilities-grid.css",
  "base/_utilities-spacing.css",
  "base/_utilities-margin.css",
  "base/_utilities-sizing.css",
  "base/_utilities-typography.css",
  "base/_utilities-color.css",
  "base/_utilities-effects.css",
  "base/_utilities-box.css",
  "base/_utilities-pseudo.css",
  "base/_defaults.css",
  "base/_utilities-sr.css",
];

/**
 * Core runtime scripts, in load order: always present (the CLI's `init`
 * vendors and imports them, `dist/zazz.js` bundles them), so no primitive
 * lists them in `base`. `navigation` is inert until a page opts in with
 * `<html data-navigation="swap">` (ADR-0014), so it loads everywhere, as
 * in `index.ts`.
 */
export const CORE_RUNTIME: string[] = [
  "base/utils.js",
  "base/signals.js",
  "base/zazz-element.js",
  "base/dialog-lifecycle.js",
  "base/navigation.js",
];

/** A runtime polyfill, loaded only where a CSS feature is unsupported. */
export interface RuntimePolyfill {
  /** The script, `src/`-relative. */
  file: string;
  /** The `CSS.supports(property, value)` test; the file loads when it is false. */
  supports: [property: string, value: string];
}

/**
 * Polyfills `index.ts` imports dynamically behind a `CSS.supports` test, so a
 * browser with the feature never fetches them. Vendored with the core runtime;
 * an entry script loads each one the way `index.ts` does. Every entry has a
 * `supports` pair: the published CLI drops the whole list when one does not.
 */
export const CORE_POLYFILLS: RuntimePolyfill[] = [
  { file: "base/scroll-state.js", supports: ["container-type", "scroll-state"] },
];

/** A runtime fallback, loaded only where a document check (not a CSS feature) says the page needs it. */
export interface RuntimeFallback {
  /** The script, `src/`-relative. */
  file: string;
  /** Scripts it imports, `src/`-relative, vendored with it. */
  requires: string[];
  /**
   * The check an entry script runs before importing it. `blocked-inline-styles`:
   * some element's `style` attribute holds a declaration while its declaration
   * block is empty, the shape of an attribute a Content Security Policy blocked.
   */
  gate: "blocked-inline-styles";
}

/**
 * Fallbacks `index.ts` imports dynamically behind a document check, so a page
 * that does not need one never fetches it. Vendored with the core runtime by a
 * CLI that knows the gate; an older CLI ignores the list.
 */
export const CORE_FALLBACKS: RuntimeFallback[] = [
  { file: "base/csp.js", requires: ["base/declarations.js"], gate: "blocked-inline-styles" },
];

/** Every tag form in the kit; the generator keeps them out of the grid place-content default, as it does `[data-ui]`. */
export const TAG_FORMS: string[] = Object.values(PRIMITIVES)
  .flatMap((entry) => entry.tags ?? [])
  .sort();

/**
 * Primitive names in the exact `@import` order of `src/index.css`. Anything
 * assembling a stylesheet subset (the CLI's `add`, the granular CDN head)
 * must emit primitive css in this order so component scopes cascade the way
 * the kit was designed and tested. Markup-only primitives (no css) do not
 * appear. `manifest.test.ts` asserts this list matches `index.css` exactly.
 */
export const CSS_CASCADE_ORDER: string[] = [
  "prose",
  "list",
  "layout",
  "group",
  "scroll-fade",
  "separator",
  "fields",
  "badge",
  "avatar",
  "card",
  "callout",
  "timeline",
  "kbd",
  "button",
  "button-group",
  "toggle",
  "toggle-group",
  "accordion",
  "tree",
  "resizable",
  "table",
  "progress",
  "meter",
  "popover",
  "tooltip",
  "dialog",
  "alert-dialog",
  "sheet",
  "drawer",
  "menu",
  "context-menu",
  "sidebar",
  "navigation-menu",
  "mobile-menu",
  "input",
  "textarea",
  "rich-text",
  "select",
  "autocomplete",
  "combobox",
  "command",
  "checkbox",
  "stepper",
  "slider",
  "color-picker",
  "switch",
  "input-group",
  "number-input",
  "password-group",
  "otp",
  "radio",
  "rating",
  "segmented-control",
  "tabs",
  "carousel",
  "lightbox",
  "codearea",
  "embed",
  "toaster",
  "reveal",
  "link",
  "font",
];

// --- Dependency resolution ---

/**
 * @description Resolves a set of primitive names to its full dependency
 * closure — every primitive the requested ones require, transitively. This is
 * the resolution the CLI's `add` and the granular CDN head share.
 *
 * @param names - Primitive names to resolve (keys of `PRIMITIVES`).
 * @returns The closure in canonical cascade order (markup-only members, which
 * have no cascade position, sort last in name order).
 * @throws {Error} On an unknown primitive name.
 * @example
 * resolveClosure(["combobox"]);
 * // ["fields", "badge", "kbd", "button", "popover", "select", "combobox"]
 */
export function resolveClosure(names: string[]): string[] {
  const closure = new Set<string>();
  const visit = (name: string): void => {
    const entry = PRIMITIVES[name];
    if (!entry) throw new Error(`unknown primitive "${name}"`);
    if (closure.has(name)) return;
    closure.add(name);
    for (const dep of entry.primitives) visit(dep);
  };
  for (const name of names) visit(name);

  const position = new Map(CSS_CASCADE_ORDER.map((name, index) => [name, index]));
  return [...closure].sort((a, b) => {
    const pa = position.get(a);
    const pb = position.get(b);
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    return a.localeCompare(b);
  });
}

// --- Web-component script map (docs previews) ---

export type ExampleScript =
  | "autocomplete"
  | "codearea"
  | "color-picker"
  | "combobox"
  | "command"
  | "command-actions"
  | "context-menu"
  | "drawer"
  | "embed"
  | "resizable"
  | "reveal"
  | "carousel"
  | "checkbox"
  | "lightbox"
  | "menu"
  | "multiselect"
  | "number-input"
  | "otp"
  | "password"
  | "sidebar"
  | "slider"
  | "stepper"
  | "tabs"
  | "toaster"
  | "tree";

/**
 * Emitted script files (relative to the package `src/` root) that implement each
 * web-component script id. This is the single mapping from script ids to files
 * on disk: consumers (like the docs "JS" tab) resolve these against the
 * package's `src/` directory. Entries list dependencies first (`lightbox` needs
 * `carousel.js` loaded before `lightbox.js`). Script ids are example-level and
 * finer-grained than `PRIMITIVES` (e.g. `command-actions`); every file listed
 * here must also be reachable from a `PRIMITIVES` entry (`manifest.test.ts`).
 */
export const WEB_COMPONENT_SCRIPT_FILES: Partial<Record<ExampleScript, string[]>> = {
  autocomplete: [
    "behaviors/list-navigation.js",
    "behaviors/command-score.js",
    "behaviors/hotkeys.js",
    "behaviors/typeahead.js",
    "primitives/autocomplete/autocomplete.js",
  ],
  codearea: ["primitives/codearea/codearea.js"],
  "color-picker": [
    "behaviors/list-navigation.js",
    "behaviors/command-score.js",
    "behaviors/hotkeys.js",
    "behaviors/typeahead.js",
    "primitives/autocomplete/autocomplete.js",
    "primitives/color-picker/color.js",
    "primitives/color-picker/color-picker.js",
  ],
  combobox: [
    "behaviors/list-navigation.js",
    "behaviors/command-score.js",
    "behaviors/hotkeys.js",
    "behaviors/typeahead.js",
    "primitives/combobox/combobox.js",
  ],
  command: [
    "behaviors/list-navigation.js",
    "behaviors/command-score.js",
    "behaviors/hotkeys.js",
    "behaviors/typeahead.js",
    "primitives/command/command.js",
  ],
  "command-actions": [
    "behaviors/list-navigation.js",
    "behaviors/command-score.js",
    "behaviors/hotkeys.js",
    "behaviors/typeahead.js",
    "primitives/command/command.js",
    "primitives/command/command-actions.js",
  ],
  "context-menu": [
    "behaviors/list-navigation.js",
    "behaviors/hotkeys.js",
    "primitives/menu/menu.js",
    "primitives/context-menu/context-menu.js",
  ],
  carousel: ["primitives/carousel/carousel.js"],
  checkbox: ["primitives/checkbox/checkbox.js"],
  drawer: ["behaviors/gesture.js", "primitives/drawer/drawer.js"],
  embed: ["primitives/embed/embed.js"],
  lightbox: ["primitives/carousel/carousel.js", "primitives/lightbox/lightbox.js"],
  menu: ["behaviors/list-navigation.js", "primitives/menu/menu.js"],
  multiselect: ["primitives/select/multiselect.js"],
  "number-input": ["primitives/number-input/number-input.js"],
  otp: ["primitives/otp/otp.js"],
  password: ["primitives/password-group/password-group.js"],
  resizable: [
    "behaviors/gesture.js",
    "base/declarations.js",
    "primitives/resizable/resizable-layout.js",
    "primitives/resizable/resizable.js",
  ],
  sidebar: [
    "behaviors/gesture.js",
    "behaviors/hotkeys.js",
    "behaviors/list-navigation.js",
    "base/declarations.js",
    "primitives/resizable/resizable-layout.js",
    "primitives/resizable/resizable.js",
    "primitives/tree/tree.js",
    "primitives/menu/menu.js",
    "primitives/sidebar/sidebar.js",
  ],
  slider: ["primitives/slider/slider.js"],
  stepper: ["primitives/stepper/stepper.js"],
  tabs: ["behaviors/list-navigation.js", "primitives/tabs/tabs.js"],
  toaster: ["behaviors/gesture.js", "primitives/toaster/toaster.js"],
  tree: ["behaviors/hotkeys.js", "behaviors/list-navigation.js", "primitives/tree/tree.js"],
};
