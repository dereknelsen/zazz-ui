/**
 * The Forms clip's timeline, shared by its two compositions: the error message
 * is typed into the kit's email field, then someone fills the field in, leaves
 * it too soon, and comes back to finish.
 *
 * The markup is packages/core/src/primitives/fields/fields.html, and the times
 * follow what `:user-invalid` does there: it starts matching when a wrong value
 * is left, and stops at the keystroke that makes the value valid.
 */
import { attr, punct, str, tag, type, type Cue } from "../../../lib/clip-kit.ts";

export const HINT = "We only use it to sign you in.";
export const ERROR = "Enter a valid email address.";

/**
 * What's typed into the field, before and after the error. The address breaks
 * off after its dot because `ada@acme` is valid: broken off sooner, the error
 * would go, come back for the dot, and go again.
 */
export const ADDRESS = { before: "ada@acme.", after: "com" };
/** When each part's first character lands, and characters a second. */
export const TYPING = { before: 2.6, after: 8, speed: 10 };

/** The pointer presses the field, away from it, the field, and away again. */
const PRESSES = [2.05, 4.7, 7.4, 9.75];
/** From the press to what it does. */
const DOWN = 0.05;
const [focus, leave, again, done] = PRESSES.map((at) => Number((at + DOWN).toFixed(3))) as [
  number,
  number,
  number,
  number,
];

export const cues: Record<string, Cue> = {
  // The field
  focus: [focus],
  left: [leave],
  again: [again],
  valid: [TYPING.after],
  done: [done],
  // The pointer: it hides while the field is typed in
  enter: [1.25, 0.7],
  hide: [TYPING.before - 0.1, 0.2],
  show: [3.8, 0.2],
  away: [3.9, 0.7, "inout"],
  back: [6.6, 0.7, "inout"],
  "hide-again": [TYPING.after - 0.1, 0.2],
  "show-again": [8.85, 0.2],
  "away-again": [8.95, 0.7, "inout"],
  leave: [10.05, 0.4],
  ...Object.fromEntries(
    PRESSES.flatMap((at, index): [string, Cue][] => [
      [`press-${index}`, [at, 0.12]],
      [`lift-${index}`, [at + 0.22, 0.12]],
    ]),
  ),
};

/** When each message shows: its lines are the editor's current ones. */
export const errorShows = [leave, TYPING.after] as const;
export const hintShows = [TYPING.after, 10.4] as const;

export const errorText = type(0.4, ERROR);

// --- Markup ---

/** `name="value"`, or a bare `name`. */
export const attribute = (name: string, value?: string): string =>
  attr(name) + (value === undefined ? "" : punct("=") + str(`"${value}"`));

export const open = (name: string, ...attributes: string[]): string =>
  `${punct("<")}${[tag(name), ...attributes].join(" ")}${punct(">")}`;

export const close = (name: string): string => `${punct("</")}${tag(name)}${punct(">")}`;
