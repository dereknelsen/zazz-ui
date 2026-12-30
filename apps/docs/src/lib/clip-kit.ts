/**
 * Build-time helpers for the home page clips (components/clips/home/).
 *
 * A clip has one timeline, in seconds. Its preview runs a clock, `--hc-t`
 * (styles/clip-kit.css), and everything in the preview is computed from it, so
 * a clip needs no keyframes of its own. The editor's lines have an animation
 * each instead, delayed to their time: an inherited clock would restyle every
 * character's span on every frame. All of them start together, so seeking is
 * setting the same time on each (lib/clip-player.ts).
 *
 * At rest a clip shows its finished frame (reduced motion).
 */

/**
 * When something happens: its start and length in seconds, then its curve.
 * `out` answers a change; `inout` moves something across the stage.
 */
export type Cue = readonly [start: number, length?: number, curve?: "out" | "inout"];

/** The default length: what a change in the preview takes to settle. */
const MORPH = 0.45;

/** A cue's progress, 0 to 1, as a CSS value. */
export function cueValue([start, length = MORPH, curve = "out"]: Cue): string {
  const p = `clamp(0, (var(--hc-t) - ${start}) / ${length}, 1)`;
  return curve === "out"
    ? `calc(1 - pow(1 - ${p}, 3))`
    : `calc(pow(${p}, 3) * (10 - 15 * ${p} + 6 * pow(${p}, 2)))`;
}

/** Seconds into an `inout` cue at which its progress reaches `target`. */
export function whenInOut([start, length = MORPH]: Cue, target: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const p = (lo + hi) / 2;
    if (p ** 3 * (10 - 15 * p + 6 * p ** 2) < target) lo = p;
    else hi = p;
  }
  return Number((start + lo * length).toFixed(3));
}

/**
 * A clip's own rules: its length, and each cue as `--hc-<name>` on the preview.
 * The cues are registered numbers, so each is computed once a frame, there.
 * Registering covers the whole page, so no clip may use a cue's name for a length.
 */
export function clipCss(id: string, duration: number, cues: Record<string, Cue>): string {
  const names = Object.keys(cues);
  const registered = names.map(
    (name) => `@property --hc-${name} { syntax: "<number>"; inherits: true; initial-value: 1; }`,
  );
  const set = names.map((name) => `--hc-${name}: ${cueValue(cues[name]!)};`);
  return `${registered.join("\n")}\n.${id} .hc-preview { --hc-d: ${duration}; ${set.join(" ")} }`;
}

// --- Code ---

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const token = (kind: string) => (text: string) => `<span class="hc-${kind}">${escape(text)}</span>`;

/** Syntax colors, as the docs' code blocks have them. */
export const punct = token("punct");
export const tag = token("tag");
export const attr = token("attr");
export const str = token("str");
/** A comment, or an inlay hint as the editor extension draws it. */
export const dim = token("dim");

/** How many characters a piece of highlighted code shows. */
export function textLength(html: string): number {
  return [...html.replace(/<[^>]+>/g, "").replace(/&(?:amp|lt|gt);/g, "x")].length;
}

/** Part of a line. With `at` it arrives then; with `end` too, it's typed until then. */
export interface Piece {
  html: string;
  at?: number;
  end?: number;
  /** The caret leaves at this time (default: `end`, or `at`). */
  caret?: number;
  /** It goes at this time instead of arriving. */
  gone?: number;
}

export interface Line {
  /** In characters. */
  indent?: number;
  pieces: readonly (Piece | string)[];
  /** The line opens at this time; without it, it's there from the start. */
  open?: number;
  /** The editor's current line between these times. */
  active?: readonly [start: number, end: number];
  /** The line is dimmed between these times. */
  dims?: readonly [start: number, end: number];
}

const CPS = 28;

/** Types `html` from `at`, at the clips' shared typing speed. */
export function type(at: number, html: string, hold = 0.12): Piece & { end: number } {
  const end = Number((at + textLength(html) / CPS).toFixed(3));
  return { html, at, end, caret: Number((end + hold).toFixed(3)) };
}

/** A folded group, as the editor draws it. */
export const folded = (name: string): string =>
  `${punct("<")}${tag(name)}${punct(">")}<span class="hc-fold">⋯</span>${punct("</")}${tag(name)}${punct(">")}`;

/** The lines as markup, and the rules that time them. */
export function codeHtml(id: string, lines: readonly Line[]): { html: string; css: string } {
  const rules: string[] = [];
  const during = (name: string, [from, to]: readonly [number, number]) =>
    `${name} ${(to - from).toFixed(3)}s linear ${from}s`;
  let pieces = 0;
  const rows = lines.map((line, index) => {
    const row = `${id}-r${index}`;
    const animations: string[] = [];
    if (line.open !== undefined) animations.push(`hc-open 1ms linear ${line.open}s backwards`);
    if (line.active) animations.push(during("hc-active", line.active));
    if (line.dims) animations.push(during("hc-dims", line.dims));
    const props = [`padding-inline-start: ${line.indent ?? 0}ch`];
    if (animations.length) props.push(`animation: ${animations.join(", ")}`);
    rules.push(`.${row} { ${props.join("; ")} }`);
    const html = line.pieces.map((piece) => {
      if (typeof piece === "string") return piece;
      const name = `${id}-p${pieces++}`;
      const n = textLength(piece.html);
      if (piece.gone !== undefined) {
        rules.push(
          `.${name} { --hc-n: ${n}; animation: hc-gone 1ms linear ${piece.gone}s backwards }`,
        );
        return `<span class="hc-gone ${name}">${piece.html}</span>`;
      }
      const at = piece.at ?? 0;
      const end = piece.end ?? at;
      const typing = end > at ? `${(end - at).toFixed(3)}s steps(${n})` : "1ms linear";
      rules.push(`.${name} { width: ${n}ch; animation: hc-type ${typing} ${at}s backwards }`);
      const typed = `<span class="hc-typed ${name}">${piece.html}</span>`;
      const caret = piece.caret ?? end;
      if (caret <= at) return typed;
      rules.push(`.${name}-caret { animation: ${during("hc-show", [at, caret])} }`);
      return `${typed}<span class="hc-caret ${name}-caret"></span>`;
    });
    return `<span class="hc-row ${row}">${html.join("")}</span>`;
  });
  return { html: rows.join(""), css: rules.join("\n") };
}
