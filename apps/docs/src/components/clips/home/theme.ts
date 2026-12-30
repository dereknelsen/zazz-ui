/**
 * The Theme clip's timeline, shared by its two compositions: three tokens are
 * typed into a stylesheet, the preview follows each one, then its theme toggle
 * is pressed.
 *
 * Token names and defaults are packages/core/src/base/_variables.css's; the
 * layer and the light-dark() pair are written as in the docs' theming guide.
 */
import { attr, punct, str, tag, type, type Cue, type Line } from "../../../lib/clip-kit.ts";

/**
 * The brand color, for each scheme. The kit's --color-primary-foreground stays:
 * white on the first is 5.5:1, near black on the second is 10:1.
 */
export const BRAND = { light: "oklch(0.55 0.22 355)", dark: "oklch(0.8 0.12 355)" };

const START = 0.8;
/** Between one line and the next. */
const PAUSE = 0.12;
/** After a token is finished, to look at what it changed. */
const LOOK = 1.2;

/** `oklch(l c h)`, highlighted. */
const color = (value: string) =>
  `${str("oklch")}${punct("(")}${str(value.slice("oklch(".length, -1))}${punct(")")}`;

const cues: Record<string, Cue> = {};
const typed: Line[] = [];
let at = START;

/** Types one line. The preview changes as a line with a `cue` is finished. */
function line(indent: number, html: string, cue?: string): Line {
  const start = Number(at.toFixed(3));
  const piece = type(start, html, cue ? 0.4 : undefined);
  if (cue) cues[cue] = [piece.end];
  at = piece.end + PAUSE + (cue ? LOOK : 0);
  const row: Line = {
    indent,
    pieces: [piece],
    open: start,
    active: [start, piece.end + (cue ? 0.4 : PAUSE)],
  };
  typed.push(row);
  return row;
}

line(4, `${attr("--color-primary")}${punct(":")} ${str("light-dark")}${punct("(")}`);
const light = line(6, color(BRAND.light) + punct(","));
line(6, color(BRAND.dark));
line(4, punct(");"), "brand");
line(4, `${attr("--radius-coefficient")}${punct(":")} ${str("0")}${punct(";")}`, "square");
line(4, `${attr("--spacing")}${punct(":")} ${str("0.3rem")}${punct(";")}`, "roomy");

// The pointer comes to the toggle, presses it, and leaves
const press = Number((at + 0.75).toFixed(3));
Object.assign(cues, {
  enter: [Number((press - 0.8).toFixed(3)), 0.7],
  hold: [press, 0.12],
  release: [press + 0.16, 0.16],
  dark: [press + 0.16, 0.3],
  leave: [Number((press + 1.1).toFixed(3)), 0.4],
} satisfies Record<string, Cue>);
// In dark mode light-dark()'s first color doesn't apply. The line stays dimmed
// past the clip's end, so it doesn't light up again on the last frame.
light.dims = [press + 0.16, 60];

const lines: readonly Line[] = [
  { pieces: [`${tag("@layer")} ${str("overrides")} ${punct("{")}`] },
  { indent: 2, pieces: [`${tag(":root")} ${punct("{")}`] },
  ...typed,
  { indent: 2, pieces: [punct("}")] },
  { pieces: [punct("}")] },
];

export { cues, lines };
