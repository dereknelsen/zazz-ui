/**
 * The site's icons: Font Awesome's Pixel Regular set, read at build time from
 * the Font Awesome Kit package (`@awesome.me/kit-73088f7c71`, installed from
 * Font Awesome's registry with the token in `.npmrc`; Pro icons are not
 * committed to this repo). `components/Icon.astro` inlines one as an `<svg>`;
 * `iconMask` gives one to CSS as a mask image.
 *
 * The icons are filled squares on a 12 by 12 pixel grid, so their lines are 1px
 * wide only when the art is drawn 12px square (or a whole multiple of it): Icon.astro
 * draws it at 12px times `--icon-scale`, centered in its box, whatever size CSS gives
 * the box. Both render with `shape-rendering: crispEdges`, which snaps the squares
 * some icons place on half pixels.
 */

/**
 * An icon's `viewBox`. It is the attribute string (`"0 0 672 672"`), so it drops
 * straight into `viewBox={viewBox}` or a template, and each number is on it:
 * `x`, `y`, `width`, `height` (min-x, min-y, width, height).
 */
export type ViewBox = string & {
  /** min-x */
  readonly x: number;
  /** min-y */
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** An icon's drawing: the `viewBox` it sits in and the markup inside the `<svg>`. */
export interface IconData {
  viewBox: ViewBox;
  body: string;
}

/** The attribute string, with each of its four numbers attached. */
function viewBoxOf(raw: string): ViewBox {
  const [x, y, width, height] = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (
    x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    [x, y, width, height].some((n) => Number.isNaN(n))
  ) {
    throw new Error(`Not an icon: bad viewBox "${raw}".`);
  }
  return Object.assign(new String(raw), { x, y, width, height }) as ViewBox;
}

/** Reads a downloaded icon file: its `viewBox` and its shapes, the license comment left out. */
export function parseIcon(svg: string): IconData {
  const raw = /viewBox="([^"]+)"/.exec(svg)?.[1];
  const body = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)?.[1];
  if (!raw || body === undefined) throw new Error("Not an icon: no <svg viewBox>.");
  return { viewBox: viewBoxOf(raw), body: body.replace(/<!--[\s\S]*?-->/g, "").trim() };
}

// A file path, not a package import: the Kit's `exports` leave its svg files out.
// `svgs-full` is the square version: every icon on the same 672-unit canvas (a 12 by 12
// pixel grid), where `svgs` crops each one to its own width.
const files = import.meta.glob<string>(
  "../../node_modules/@awesome.me/kit-73088f7c71/icons/svgs-full/pixel-regular/*.svg",
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

// Pixel icons the Kit doesn't have, drawn on the same 12 by 12 grid (one unit per pixel).
const local: Record<string, string> = {
  github:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path fill="currentColor" d="M2 12h2v-1H3v-1H2V9H1V8h1v1h1v1h1V9h1V8H3V7H2V4h1V2h1v1h3V2h1v2h1v3H8v1H6v1h1v3h2v-1h1v-1h1V3h-1V2H9V1H2v1H1v1H0v7h1v1h1Z"/></svg>',
};

const icons = new Map([
  ...Object.entries(files).map(
    ([path, svg]) => [path.slice(path.lastIndexOf("/") + 1, -4), svg] as const,
  ),
  ...Object.entries(local),
]);

/** The icon named `name` (its file name, without `.svg`). An unknown name fails the build. */
export function icon(name: string): IconData {
  const svg = icons.get(name);
  if (svg === undefined) {
    throw new Error(`No icon named "${name}" in the Font Awesome Kit (Pixel Regular).`);
  }
  return parseIcon(svg);
}

/**
 * The icon as a CSS `url()`, for a `mask` or `background`; `currentColor` paints black there.
 * It scales with `mask-size`: give it `mask-size: 12px` for 1px lines.
 */
export function iconMask(name: string): string {
  const { viewBox, body } = icon(name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" shape-rendering="crispEdges">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
