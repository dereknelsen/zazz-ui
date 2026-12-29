/**
 * Site-wide facts: names, URLs, navigation. Everything a link or a footer line
 * needs lives here so a URL change is a one-file edit.
 */

export const site = {
  name: "Zazz",
  title: "Zazz Design System",
  description:
    "Unified collection of primitives, style utilities, and design tokens, for no-build, low-build, and legacy web projects.",
  /** The canonical origin: Vercel 308-redirects the bare `zazz.sh` here. */
  url: "https://www.zazz.sh",
  stage: "alpha",
} as const;

export const links = {
  github: "https://github.com/dereknelsen/zazz-ui",
  license: "https://github.com/dereknelsen/zazz-ui/blob/main/LICENSE",
  issues: "https://github.com/dereknelsen/zazz-ui/issues",
  npm: "https://www.npmjs.com/package/@zazz-ui/core",
} as const;

/** The header's primary navigation, repeated in the footer. */
export const nav = [
  { label: "Docs", href: "/docs/" },
  { label: "Components", href: "/api/" },
  { label: "Blog", href: "/blog/" },
  { label: "Playground", href: "/playground/" },
] as const;

/** A tile in a header menu: one sidebar section, linked to its first page. */
export interface NavMenuTile {
  icon: string;
  blurb: string;
  /** The tile's name when it differs from the section's. */
  label?: string;
}

/**
 * The header's hover menus, keyed by the `nav` label they open from. Tiles are
 * the collection's sidebar sections, in sidebar order; a section listed under
 * `featured` becomes the card beside them instead of a tile.
 */
export const navMenus = {
  Docs: {
    collection: "docs",
    base: "/docs",
    columns: 2,
    featured: {
      section: "Start here",
      eyebrow: "Start here",
      title: "Introduction",
      blurb: "What is Zazz UI?",
    },
    tiles: {
      Concepts: { icon: "lightbulb", blurb: "How Zazz is put together." },
      Install: { icon: "arrow-down-to-bracket", blurb: "CDN, npm, or the CLI." },
      Theming: { icon: "palette", blurb: "Tokens, color, and type." },
      Tooling: { icon: "wrench", blurb: "Editor support and linting." },
      AI: { icon: "comment-dots", label: "Agents", blurb: "Resources for LLMs and agents." },
    },
  },
  Components: {
    collection: "api",
    base: "/api",
    columns: 2,
    featured: {
      section: "Primitives",
      eyebrow: "Browse all",
      title: "Primitives",
      blurb: "Every primitive, A to Z.",
    },
    tiles: {
      Reference: {
        icon: "book-open",
        label: "Overview",
        blurb: "The whole reference at a glance.",
      },
      Foundations: { icon: "layer-group", blurb: "Tokens, type, and layout." },
      Modifiers: { icon: "sliders", blurb: "Responsive and state variants." },
      Utilities: { icon: "grid", blurb: "Every style utility." },
      JavaScript: { icon: "code", blurb: "The runtime and its APIs." },
    },
  },
} as const satisfies Record<
  string,
  {
    collection: "docs" | "api";
    base: string;
    columns: number;
    featured: { section: string; eyebrow: string; title: string; blurb: string } | undefined;
    tiles: Record<string, NavMenuTile>;
  }
>;
