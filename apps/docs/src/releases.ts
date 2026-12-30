/**
 * What each release added and updated, by page. One entry per published
 * `@zazz-ui/core` version, newest first; step 4 of the `zazz-version-bump`
 * skill adds it. It drives three things: the New and Updated icons in the API
 * sidebar and on the primitives page, the search dialog's links before anything
 * is typed (both cover every entry in the newest minor), and the page list under
 * a release post whose frontmatter names the version (`release: "0.18.0"`).
 */
export interface Release {
  /** The exact version, as in the changelog heading: `"0.18.0"`. */
  version: string;
  /** Pages for net-new primitives and features, as site paths: `"/api/primitives/meter/"`. */
  added: readonly string[];
  /** Pages for everything else the release changed. */
  updated: readonly string[];
}

export const releases: readonly Release[] = [
  {
    version: "0.18.0",
    added: [
      "/api/primitives/color-picker/",
      "/api/primitives/context-menu/",
      "/api/primitives/number-input/",
      "/api/primitives/rating/",
      "/api/primitives/resizable/",
      "/api/primitives/sidebar/",
      "/api/primitives/stepper/",
      "/api/primitives/timeline/",
      "/api/primitives/tree/",
      "/docs/concepts/upgrading-lightbox/",
    ],
    updated: [
      "/api/primitives/accordion/",
      "/api/primitives/autocomplete/",
      "/api/primitives/carousel/",
      "/api/primitives/combobox/",
      "/api/primitives/command/",
      "/api/primitives/debug/",
      "/api/primitives/drawer/",
      "/api/primitives/embed/",
      "/api/primitives/input-group/",
      "/api/primitives/layout/",
      "/api/primitives/lightbox/",
      "/api/primitives/menu/",
      "/api/primitives/menubar/",
      "/api/primitives/mobile-menu/",
      "/api/primitives/popover/",
      "/api/primitives/reveal/",
      "/api/primitives/slider/",
      "/api/primitives/toaster/",
      "/api/foundations/tokens/",
      "/api/utilities/effects/",
      "/docs/install/security/",
      "/docs/theming/customization/",
      "/docs/tooling/editor-and-linting/",
    ],
  },
  {
    version: "0.17.3",
    added: [
      "/api/primitives/codearea/",
      "/api/primitives/embed/",
      "/api/primitives/list/",
      "/api/primitives/rich-text/",
      "/api/primitives/segmented-control/",
      "/api/primitives/sheet/",
    ],
    updated: [
      "/api/primitives/accordion/",
      "/api/primitives/autocomplete/",
      "/api/primitives/badge/",
      "/api/primitives/breadcrumbs/",
      "/api/primitives/button/",
      "/api/primitives/card/",
      "/api/primitives/carousel/",
      "/api/primitives/checkbox/",
      "/api/primitives/combobox/",
      "/api/primitives/command/",
      "/api/primitives/debug/",
      "/api/primitives/dialog/",
      "/api/primitives/drawer/",
      "/api/primitives/fields/",
      "/api/primitives/input/",
      "/api/primitives/input-group/",
      "/api/primitives/lightbox/",
      "/api/primitives/link/",
      "/api/primitives/menu/",
      "/api/primitives/meter/",
      "/api/primitives/mobile-menu/",
      "/api/primitives/navigation-menu/",
      "/api/primitives/password-group/",
      "/api/primitives/popover/",
      "/api/primitives/progress/",
      "/api/primitives/radio/",
      "/api/primitives/select/",
      "/api/primitives/slider/",
      "/api/primitives/switch/",
      "/api/primitives/tabs/",
      "/api/primitives/textarea/",
      "/api/primitives/toggle/",
      "/api/primitives/tooltip/",
      "/api/modifiers/starting/",
      "/api/modifiers/states/",
    ],
  },
];
