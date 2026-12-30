/**
 * The Utilities clip's timeline, shared by its two compositions: a call to
 * action is styled one utility at a time, then its window is dragged under
 * 48rem and back.
 *
 * Markup and spelling follow packages/core/AUTHORING.md; the inlay hints are
 * the editor extension's (packages/language-server/src/service/inlay.ts).
 */
import {
  attr,
  dim,
  folded,
  punct,
  str,
  tag,
  type,
  whenInOut,
  type Cue,
  type Line,
} from "../../../lib/clip-kit.ts";

interface Utility {
  /** Its cue: the preview changes as the value is finished. */
  cue: string;
  name: string;
  value: string;
  /** The tier's inlay hint. */
  hint?: string;
}

const START = 0.7;
/** Between one line and the next. */
const PAUSE = 0.12;

/** The window, in em: its width at rest, dragged in, and what stands for 48rem. */
export const WINDOW = { rest: 20.5, narrow: 13, md: 20 };

export function timeline(utilities: readonly Utility[]) {
  const cues: Record<string, Cue> = {};
  const lines: Line[] = [];
  const opening = type(START, `${attr("style")}${punct("=")}${str('"')}`);
  lines.push(
    { pieces: [punct("<") + tag("div"), { html: punct(">"), gone: START }] },
    { indent: 2, pieces: [opening], open: START, active: [START, opening.end + PAUSE] },
  );

  let at = opening.end + PAUSE;
  for (const { cue, name, value, hint } of utilities) {
    const start = Number(at.toFixed(3));
    const key = type(start, attr(name), 0);
    const pieces = [key];
    if (hint) pieces.push({ ...key, html: dim(` ${hint}`), at: key.end, end: key.end });
    const rest = type(key.end, `${punct(":")} ${str(value)}${punct(";")}`);
    pieces.push(rest);
    at = rest.end + PAUSE;
    cues[cue] = [rest.end];
    // The same change on the other axis, a beat behind (see `row` in the clips)
    cues[`${cue}-lag`] = [rest.end, 0.45, "inout"];
    lines.push({
      indent: 4,
      pieces,
      open: start,
      active: [start, at],
    });
  }
  const tiers = lines.filter((_, index) => utilities[index - 2]?.hint);
  lines.push(
    { indent: 2, pieces: [str('"')], open: at },
    { pieces: [punct(">")], open: START },
    { indent: 2, pieces: [folded("div")] },
    { indent: 2, pieces: [folded("div")] },
    { pieces: [punct("</") + tag("div") + punct(">")] },
  );

  // The pointer comes to the handle, presses, drags in, waits, drags back, lets go
  const drag = Number((at + 1.3).toFixed(3));
  const narrow: Cue = [drag, 1.2, "inout"];
  const back: Cue = [drag + 2.4, 1.1, "inout"];
  // The layout changes where the moving edge crosses 48rem
  const md = (WINDOW.rest - WINDOW.md) / (WINDOW.rest - WINDOW.narrow);
  const under = whenInOut(narrow, md);
  const over = whenInOut(back, 1 - md);
  // Under it, the --md lines stop applying
  for (const line of tiers) line.dims = [under, over];
  Object.assign(cues, {
    enter: [drag - 0.9, 0.7],
    hold: [drag - 0.15, 0.12],
    narrow,
    back,
    under: [under],
    "under-lag": [under, 0.45, "inout"],
    over: [over],
    "over-lag": [over, 0.45, "inout"],
    release: [drag + 3.6, 0.12],
    leave: [drag + 3.8, 0.4],
  } satisfies Record<string, Cue>);
  return { cues, lines, end: drag + 4.2 };
}
