/**
 * The home page's clips, in the order the carousel plays them
 * (components/HomeClips.astro). Adding one takes an entry here and its two
 * compositions in components/clips/home/: `<Name>Wide.astro` and `<Name>Tall.astro`.
 */

export const CLIP_LAYOUTS = ["wide", "tall"] as const;
export type ClipLayout = (typeof CLIP_LAYOUTS)[number];

export interface HomeClip {
  /** In the clip's URL and its class names (`hc-<slug>`). */
  slug: string;
  /** Its button under the carousel, and its placeholder's title. */
  name: string;
  /** What the clip shows, in one line: read when the clip can't load. */
  caption: string;
  /** The docs page behind it. */
  href: string;
  /** Seconds, the hold on the last frame included. */
  duration: number;
}

/**
 * The carousel's own autoplay delay, in ms. A clip steps the carousel when it
 * ends, so this only moves it past one that never loads: keep it longer than
 * every clip.
 */
export const FALLBACK_DELAY = 20_000;

export const homeClips: readonly HomeClip[] = [
  {
    slug: "utilities",
    name: "Utilities",
    caption: "Style any element where you write it, and adapt it to the space it has.",
    href: "/api/utilities/",
    duration: 14,
  },
  {
    slug: "theme",
    name: "Theme",
    caption: "Change a few tokens and every primitive follows.",
    href: "/docs/theming/customization/",
    duration: 13,
  },
  {
    slug: "validation",
    name: "Forms",
    caption: "Form errors that wait until a field is done, with no JavaScript.",
    href: "/api/primitives/fields/",
    duration: 12,
  },
];

/** Where a clip's markup is fetched from. */
export const clipUrl = (slug: string, layout: ClipLayout): string =>
  `/home-clips/${slug}/${layout}/`;
