"use strict";

/**
 * @fileoverview The `lightbox` codemod's source transform.
 * @description The lightbox became a wrapper: triggers anywhere inside it open
 * their targets in a `stage`, and thumbnails are a variant of the carousel's
 * dots. This rewrites the old gallery-and-dialog markup, the carousel's
 * `thumbs` slot, and the selectors and `--ui-*` hooks that name them.
 *
 * Each lightbox is converted whole or not at all. Page slide N is paired with
 * dialog slide N by id, so one that can't be paired for certain (a loop, two
 * different slide counts, no dialog id, a wrapper in another file) is left as
 * written and listed. Pure text in, text out; the command
 * (`commands/codemod.ts`) owns the files.
 */

/** A line of the rewritten source. */
export interface Remark {
  /** 1-based line in the rewritten source. */
  line: number;
  text: string;
}

export interface LightboxRewrite {
  output: string;
  /** Attributes, selectors, and hooks rewritten. */
  count: number;
  /** What was left as written, and why. */
  review: Remark[];
  /** What was converted and now looks or reads differently. */
  notes: Remark[];
}

/** Whether a source may hold anything this codemod is about. */
export const MENTIONS =
  /ui-lightbox|data-lightbox-slot|lightboxSlot|data-carousel-(?:slot|thumbs)|carouselSlot|["']lightbox["']/;

// --- Scanning tags ---

interface Attribute {
  name: string;
  start: number;
  end: number;
  /** The quote as written, with its backslash when the markup is in a string; "" when unquoted. */
  quote: string;
  /** Null for an attribute with no value, or with one that is an expression. */
  value: string | null;
  /** Whitespace before it, to lay out an attribute added next to it. */
  gap: string;
}

interface Tag {
  name: string;
  start: number;
  /** Just after the `>`. */
  end: number;
  attributes: Attribute[];
  closing: boolean;
  empty: boolean;
}

/** Template syntax that may sit between or inside attributes, with what closes it. */
const HOLES: readonly [string, string][] = [
  ["<%", "%>"],
  ["<?", "?>"],
  ["{{", "}}"],
  ["{%", "%}"],
];

/** @returns The offset after a hole or a `{…}` expression at `at`, or -1 when there is none. */
function skipHole(source: string, at: number): number {
  for (const [open, close] of HOLES) {
    // JSX's style={{ … }} closes the same way
    if (!source.startsWith(open, at)) continue;
    const end = source.indexOf(close, at + open.length);
    return end === -1 ? -1 : end + close.length;
  }
  if (source[at] !== "{") return -1;
  let depth = 0;
  for (let i = at; i < source.length; i++) {
    const char = source[i]!;
    if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i + 1;
    else if (char === '"' || char === "'" || char === "`") {
      const end = endOfString(source, i);
      if (end === -1) return -1;
      i = end - 1;
    }
  }
  return -1;
}

/** @returns The offset after the string that opens at `at`, or -1. */
function endOfString(source: string, at: number): number {
  const quote = source[at];
  for (let i = at + 1; i < source.length; i++) {
    if (source[i] === "\\") i++;
    else if (source[i] === quote) return i + 1;
  }
  return -1;
}

/** @returns The tag that opens at `start`, or null for text that only looks like one. */
function readTag(source: string, start: number): Tag | null {
  const head = /^<(\/?)([a-zA-Z][\w:.-]*)(?=[\s/>\\])/.exec(source.slice(start, start + 80));
  if (!head) return null;
  const tag: Tag = {
    name: head[2]!.toLowerCase(),
    start,
    end: 0,
    attributes: [],
    closing: head[1] === "/",
    empty: false,
  };
  let at = start + head[0].length;
  for (;;) {
    // a string in a script may break its lines with a written-out \n
    const gap = /^(?:\s|\\[nrt]|\\\r?\n)*/.exec(source.slice(at, at + 400))![0];
    at += gap.length;
    if (source.startsWith("/>", at)) return { ...tag, end: at + 2, empty: true };
    if (source[at] === ">") return { ...tag, end: at + 1 };
    if (at >= source.length) return null;
    const hole = skipHole(source, at);
    if (hole !== -1) {
      at = hole;
      continue;
    }
    const name = /^[^\s"'`<>/={}\\]+/.exec(source.slice(at, at + 200))?.[0];
    if (!name) return null;
    const attribute: Attribute = { name, start: at, end: 0, quote: "", value: null, gap };
    at += name.length;
    const equals = /^\s*=\s*/.exec(source.slice(at, at + 100))?.[0];
    if (equals) {
      at += equals.length;
      const quote = /^\\?["']/.exec(source.slice(at, at + 2))?.[0];
      if (quote) {
        const from = at + quote.length;
        const to = source.indexOf(quote, from);
        if (to === -1) return null;
        attribute.quote = quote;
        attribute.value = source.slice(from, to);
        at = to + quote.length;
      } else if (source[at] === "{" || source.startsWith("<%", at) || source.startsWith("<?", at)) {
        at = skipHole(source, at);
        if (at === -1) return null;
      } else {
        const bare = /^[^\s"'`<>=]+/.exec(source.slice(at, at + 400))?.[0];
        if (!bare) return null;
        attribute.value = bare;
        at += bare.length;
      }
    }
    attribute.end = at;
    tag.attributes.push(attribute);
  }
}

/** Every tag in the source, in order. Comments are skipped. */
function readTags(source: string): Tag[] {
  const tags: Tag[] = [];
  for (let at = source.indexOf("<"); at !== -1; at = source.indexOf("<", at)) {
    if (source.startsWith("<!--", at)) {
      const end = source.indexOf("-->", at);
      if (end === -1) break;
      at = end;
      continue;
    }
    const tag = readTag(source, at);
    if (tag) tags.push(tag);
    at = tag ? tag.end : at + 1;
  }
  return tags;
}

interface Element {
  tag: Tag;
  /** The tags inside it. */
  inner: Tag[];
  /** Just after its closing tag. */
  end: number;
}

/** @returns An opening tag with everything inside it, or null when its closing tag is missing. */
function elementAt(tags: readonly Tag[], index: number): Element | null {
  const tag = tags[index]!;
  if (tag.empty) return { tag, inner: [], end: tag.end };
  let depth = 0;
  for (let i = index; i < tags.length; i++) {
    const other = tags[i]!;
    if (other.name !== tag.name || other.empty) continue;
    depth += other.closing ? -1 : 1;
    if (depth === 0) return { tag, inner: tags.slice(index + 1, i), end: other.end };
  }
  return null;
}

const attributeOf = (tag: Tag, name: string) =>
  tag.attributes.find((attribute) => attribute.name === name);
const tokensOf = (tag: Tag, name: string) =>
  (attributeOf(tag, name)?.value ?? "").split(/\s+/).filter(Boolean);
const has = (tag: Tag, name: string, token: string) =>
  !tag.closing && tokensOf(tag, name).includes(token);

// --- What the old markup is called ---

const LIGHTBOX_SLOT = "data-lightbox-slot";
const CAROUSEL_SLOT = "data-carousel-slot";
const RETIRED = "dialog|gallery|slide|thumbs-prev|thumbs-next|thumbs|thumb-content|thumb";
const RETIRED_SLOTS = new Set(RETIRED.split("|"));
/** A value with nothing computed in it. */
const PLAIN = /^[^\s{}<>$@%"'`\\]+$/;

/**
 * Template code that can repeat, choose, or bring in slides, so the slides in the
 * source are not the slides on the page. An expression (`{{ image.alt }}`) is fine.
 */
const TEMPLATE_BLOCK = new RegExp(
  [
    /\{%/, // Liquid, Twig, Jinja
    /\{\{[~-]?\s*[#>^]/, // Handlebars blocks and partials
    /\{[#@:](?:each|if|key|await|render|html|else)\b/, // Svelte
    /<%(?!=)/, // ERB, EJS, EEx
    /<%=[^%]*\b(?:render|do|map|each|for|include|partial)\b/,
    /<\?(?!xml|=)/, // PHP
    /\.(?:map|flatMap|forEach)\s*\(/, // JSX and template literals
    /\{[^{}]*(?:&&|\?)\s*\(?\s*</,
    /@(?:for|foreach|forelse|each|if|switch|include|while|await)\b/, // Blade, Razor
    /\s(?:v-(?:for|if)|x-(?:for|if)|:(?:for|if)|\*ng(?:For|If))\s*=/, // Vue, Alpine, HEEx, Angular
    /<(?:slot|template|transition-group)\b/i,
  ]
    .map(({ source }) => source)
    .join("|"),
);

/** Hooks that only changed their name. */
const HOOKS: Readonly<Record<string, string>> = {
  "--ui-lightbox-thumb-size": "--ui-carousel-thumbnail-size",
  "--ui-lightbox-thumb-gap": "--ui-carousel-thumbnail-gap",
  "--ui-lightbox-thumb-cols": "--ui-carousel-thumbnail-cols",
  "--ui-lightbox-thumb-radius": "--ui-carousel-thumbnail-radius",
  "--ui-lightbox-thumb-corner-shape": "--ui-carousel-thumbnail-corner-shape",
  "--ui-lightbox-thumb-opacity": "--ui-carousel-thumbnail-opacity",
  "--ui-lightbox-thumb-opacity--active": "--ui-carousel-thumbnail-opacity--current",
  "--ui-lightbox-slide-radius": "--ui-lightbox-target-radius",
  "--ui-lightbox-slide-corner-shape": "--ui-lightbox-target-corner-shape",
  "--ui-lightbox-slide-opacity--start": "--ui-lightbox-target-opacity--start",
  "--ui-lightbox-slide-opacity--end": "--ui-lightbox-target-opacity--end",
  "--ui-lightbox-slide-scale--start": "--ui-lightbox-target-scale--start",
  "--ui-lightbox-slide-scale--end": "--ui-lightbox-target-scale--end",
};

/** Hooks with no successor, and what does their job. */
const GONE_HOOKS: Readonly<Record<string, string>> = {
  "--ui-lightbox-aspect": "set --aspect on the images in the triggers",
  "--ui-lightbox-object-fit": "set --object-fit on the images in the triggers",
};

/** What a quoted selector for an old lightbox slot becomes, given its quote. */
const SELECTORS: Readonly<Record<string, (q: string) => string>> = {
  dialog: (q) => `[${LIGHTBOX_SLOT}~=${q}stage${q}]`,
  // the page's slides and the stage's had one name
  slide: (q) => `:is([${LIGHTBOX_SLOT}~=${q}trigger${q}], [${LIGHTBOX_SLOT}~=${q}target${q}])`,
  // both strips: the one in the page has no lightbox slot any more
  thumbs: (q) => `[data-carousel-dots-variant=${q}thumbnails${q}]`,
  thumb: (q) => `[${CAROUSEL_SLOT}~=${q}dot${q}]`,
};

// --- Rewriting ---

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Edit {
  start: number;
  end: number;
  text: string;
}

/** Sets an attribute's value, or removes the attribute when nothing is left in it. */
function setTokens(edits: Edit[], attribute: Attribute, tokens: string[], extra = ""): void {
  if (!tokens.length && !extra) {
    edits.push({ start: attribute.start - attribute.gap.length, end: attribute.end, text: "" });
    return;
  }
  const quote = attribute.quote || '"';
  const kept = tokens.length ? `${attribute.name}=${quote}${tokens.join(" ")}${quote}` : "";
  const text = [kept, extra].filter(Boolean).join(attribute.gap || " ");
  edits.push({ start: attribute.start, end: attribute.end, text });
}

/** Rewrites a carousel's `thumbs` strip: the strip is its dots, and each slide in it a dot. */
function rewriteStrip(edits: Edit[], strip: Element): number {
  const slot = attributeOf(strip.tag, CAROUSEL_SLOT)!;
  const quote = slot.quote || '"';
  const renamed = tokensOf(strip.tag, CAROUSEL_SLOT).map((t) => (t === "thumbs" ? "dots" : t));
  setTokens(edits, slot, renamed, `data-carousel-dots-variant=${quote}thumbnails${quote}`);
  let count = 1;
  for (const tag of strip.inner) {
    if (!has(tag, CAROUSEL_SLOT, "slide")) continue;
    const tokens = tokensOf(tag, CAROUSEL_SLOT).map((t) => (t === "slide" ? "dot" : t));
    setTokens(edits, attributeOf(tag, CAROUSEL_SLOT)!, tokens);
    count++;
  }
  return count;
}

const isLightbox = (tag: Tag) =>
  !tag.closing && (tag.name === "ui-lightbox" || has(tag, "data-ui", "lightbox"));

/** Written before the stage: a slot that is gone, or `stage` on the page's carousel. */
const isOld = (tag: Tag) =>
  !tag.closing &&
  (tokensOf(tag, LIGHTBOX_SLOT).some((token) => RETIRED_SLOTS.has(token)) ||
    (tag.name !== "dialog" && has(tag, LIGHTBOX_SLOT, "stage")));

/** Rewrites one lightbox, or says why it can't be. */
function rewriteLightbox(
  source: string,
  lightbox: Element,
): { edits: Edit[]; count: number; cropped: boolean; unnamed: boolean } | string {
  const { inner } = lightbox;
  if (inner.some(isLightbox)) return "it holds another lightbox";
  const dialogs = inner.filter(
    (tag) =>
      has(tag, LIGHTBOX_SLOT, "dialog") ||
      (tag.name === "dialog" && has(tag, LIGHTBOX_SLOT, "stage")),
  );
  if (!dialogs.length) return "its dialog is not in this file";
  if (dialogs.length > 1) return "it has more than one dialog";
  const dialog = dialogs[0]!;
  if (dialog.name !== "dialog") return "its dialog is not a <dialog>";
  const stage = elementAt(inner, inner.indexOf(dialog));
  if (!stage) return "its </dialog> is missing";
  const inStage = new Set(stage.inner);
  if (TEMPLATE_BLOCK.test(source.slice(lightbox.tag.start, lightbox.end))) {
    return "a template or a loop writes part of it";
  }
  const slots = [LIGHTBOX_SLOT, CAROUSEL_SLOT];
  for (const tag of inner) {
    for (const { name, value } of tag.attributes) {
      const bound = slots.some((slot) => name === `:${slot}` || name === `v-bind:${slot}`);
      const computed =
        slots.includes(name) && !(value ?? "").split(/\s+/).every((t) => !t || PLAIN.test(t));
      if (bound || computed || (slots.includes(name) && value === null)) {
        return "a slot's value is computed";
      }
    }
  }

  const slides = inner.filter((tag) => has(tag, LIGHTBOX_SLOT, "slide"));
  const triggers = slides.filter((tag) => !inStage.has(tag));
  const targets = slides.filter((tag) => inStage.has(tag));
  if (!triggers.length || triggers.length !== targets.length) {
    return `it has ${triggers.length} slide(s) in the page and ${targets.length} in the dialog`;
  }
  const inert = triggers.findIndex(
    (tag) => tag.name !== "button" && !(tag.name === "a" && attributeOf(tag, "href")),
  );
  if (inert !== -1) return `slide ${inert + 1} in the page is not a <button> or an <a href>`;
  const written = targets.map((tag) => attributeOf(tag, "id"));
  if (targets.some((tag) => attributeOf(tag, ":id") || attributeOf(tag, "v-bind:id"))) {
    return "a slide's id is computed";
  }
  if (written.some((id) => id && !PLAIN.test(id.value ?? ""))) return "a slide's id is computed";
  const base = attributeOf(dialog, "id")?.value ?? "";
  if (written.includes(undefined) && !PLAIN.test(base)) return "its dialog has no plain id";
  const free = (id: string) => !new RegExp(`\\bid=\\\\?["']?${escaped(id)}(?![\\w-])`).test(source);
  const prefix = targets.every((_, i) => free(`${base}-${i + 1}`)) ? base : `${base}-target`;
  const ids = written.map((id, i) => id?.value ?? `${prefix}-${i + 1}`);

  const edits: Edit[] = [];
  let count = 0;
  for (const tag of inner) {
    const slot = attributeOf(tag, LIGHTBOX_SLOT);
    if (tag.closing || !slot) continue;
    const before = tokensOf(tag, LIGHTBOX_SLOT);
    const quote = slot.quote || '"';
    let after: string[];
    let extra = "";
    if (tag === dialog) after = before.map((token) => (token === "dialog" ? "stage" : token));
    else if (targets.includes(tag)) {
      const at = targets.indexOf(tag);
      after = before.map((token) => (token === "slide" ? "target" : token));
      if (!written[at]) extra = `id=${quote}${ids[at]}${quote}`;
    } else if (triggers.includes(tag)) {
      after = before.map((token) => (token === "slide" ? "trigger" : token));
      extra = `data-lightbox-target-id=${quote}${ids[triggers.indexOf(tag)]}${quote}`;
    } else if (inStage.has(tag)) {
      after = before
        .map((token) => (token === "thumbs" ? "thumbnails" : token))
        .filter((token) => !RETIRED_SLOTS.has(token));
    } else {
      // the page's layout is its own now; `content` is a part of a target
      const gone = (token: string) =>
        RETIRED_SLOTS.has(token) || token === "stage" || token === "content";
      after = before.filter((token) => !gone(token));
    }
    if (after.join(" ") === before.join(" ") && !extra) continue;
    setTokens(edits, slot, after, extra);
    count++;
  }
  for (const [i, tag] of inner.entries()) {
    if (!has(tag, CAROUSEL_SLOT, "thumbs")) continue;
    const strip = elementAt(inner, i);
    if (!strip) return "the end of its thumbs is missing";
    count += rewriteStrip(edits, strip);
  }
  const named = ["aria-label", "aria-labelledby", ":aria-label", "title"];
  return {
    edits,
    count,
    cropped: inner.some(
      (tag) => !inStage.has(tag) && ["gallery", "stage"].some((t) => has(tag, LIGHTBOX_SLOT, t)),
    ),
    unnamed: !named.some((name) => attributeOf(dialog, name)),
  };
}

/** Where an old slot is still written after the rewrite: markup, a selector, or a script. */
const LEFTOVERS = [
  new RegExp(
    `${LIGHTBOX_SLOT}[~|^$*]?=\\{?\\s*\\\\?["'\`]?[^"'\`>\\]\\n]*?(?<![\\w-])(?:${RETIRED})(?![\\w-])`,
    "g",
  ),
  new RegExp(`["'\`]${LIGHTBOX_SLOT}["'\`]\\s*[,:][^\\n]{0,80}?["'\`](?:${RETIRED})["'\`]`, "g"),
  new RegExp(`\\blightboxSlot\\b[^\\n]{0,80}?["'\`](?:${RETIRED})["'\`]`, "g"),
  new RegExp(
    `${CAROUSEL_SLOT}[~|^$*]?=\\{?\\s*\\\\?["'\`]?[^"'\`>\\]\\n]*?(?<![\\w-])thumbs(?![\\w-])`,
    "g",
  ),
  new RegExp(`["'\`]${CAROUSEL_SLOT}["'\`]\\s*[,:][^\\n]{0,80}?["'\`]thumbs["'\`]`, "g"),
  /\bcarouselSlot\b[^\n]{0,80}?["'`]thumbs["'`]/g,
  /\bcarouselThumbs[A-Z]\w*/g,
];

const CROP_NOTE =
  "the page's images are no longer cropped or spaced for you: to keep the look, add `--aspect: 3 / 2; --object-fit: cover` to each trigger's image and `--mt` to the thumbnails";
const NAME_NOTE = "the stage has no name: add an `aria-label` to the dialog";

export function rewriteLightboxes(source: string): LightboxRewrite {
  if (!MENTIONS.test(source) && !source.includes("--ui-lightbox-")) {
    return { output: source, count: 0, review: [], notes: [] };
  }
  const tags = readTags(source);
  const edits: Edit[] = [];
  let count = 0;
  /** Remarks at offsets of the original source, placed on lines once it is rewritten. */
  const review: { at: number; text: string }[] = [];
  const notes: { at: number; text: string }[] = [];
  /** Lightboxes left as written, where nothing else is rewritten either. */
  const kept: [number, number][] = [];
  const done: [number, number][] = [];
  const inside = (ranges: [number, number][], at: number) =>
    ranges.some(([start, end]) => at >= start && at < end);

  for (const [i, tag] of tags.entries()) {
    if (!isLightbox(tag) || inside(done, tag.start) || inside(kept, tag.start)) continue;
    const lightbox = elementAt(tags, i);
    const inner = lightbox ? lightbox.inner : tags.slice(i + 1);
    // one that is already converted, or never held an old slot
    if (!inner.some(isOld)) continue;
    const end = lightbox?.end ?? source.length;
    const result = lightbox ? rewriteLightbox(source, lightbox) : "its closing tag is missing";
    if (typeof result === "string") {
      kept.push([tag.start, end]);
      review.push({ at: tag.start, text: `lightbox left as written: ${result}` });
      continue;
    }
    done.push([tag.start, end]);
    edits.push(...result.edits);
    count += result.count;
    if (result.cropped) notes.push({ at: tag.start, text: CROP_NOTE });
    if (result.unnamed) notes.push({ at: tag.start, text: NAME_NOTE });
  }

  // a carousel's thumbs outside a lightbox, or in one that is already converted
  for (const [i, tag] of tags.entries()) {
    if (!has(tag, CAROUSEL_SLOT, "thumbs")) continue;
    if (inside(done, tag.start) || inside(kept, tag.start)) continue;
    // part of a lightbox whose wrapper is in another file
    if (attributeOf(tag, LIGHTBOX_SLOT)) continue;
    const strip = elementAt(tags, i);
    if (strip) count += rewriteStrip(edits, strip);
  }

  const replaceAll = (pattern: RegExp, replace: (match: RegExpMatchArray) => string | null) => {
    for (const match of source.matchAll(pattern)) {
      if (inside(kept, match.index)) continue;
      const text = replace(match);
      if (text === null) continue;
      edits.push({ start: match.index, end: match.index + match[0].length, text });
      count++;
    }
  };
  replaceAll(/\bdata-carousel-thumbs-(?=[a-z])/g, () => "data-carousel-dots-");
  replaceAll(/--ui-lightbox-(?:thumb|slide)-[\w-]+/g, ([hook]) => HOOKS[hook!] ?? null);
  replaceAll(/\[data-lightbox-slot~?=(\\?["'])(dialog|slide|thumbs|thumb)\1\]/g, (match) =>
    SELECTORS[match[2]!]!(match[1]!),
  );
  replaceAll(
    /\[data-carousel-slot~?=(\\?["'])thumbs\1\]/g,
    (match) => `[data-carousel-dots-variant=${match[1]}thumbnails${match[1]}]`,
  );

  edits.sort((a, b) => a.start - b.start);
  let output = "";
  let from = 0;
  for (const { start, end, text } of edits) {
    output += source.slice(from, start) + text;
    from = end;
  }
  output += source.slice(from);

  /** Where an offset of the original source is in the output. */
  const moved = (at: number) =>
    edits.reduce(
      (to, edit) => (edit.end <= at ? to + edit.text.length - (edit.end - edit.start) : to),
      at,
    );
  const lineAt = (at: number) => output.slice(0, at).split("\n").length;
  const lines = output.split("\n");
  const keptNow = kept.map(([start, end]): [number, number] => [moved(start), moved(end)]);
  const flagged = new Map<number, string>();
  const flag = (at: number, text?: string) => {
    if (inside(keptNow, at)) return;
    const line = lineAt(at);
    if (!flagged.has(line)) flagged.set(line, text ?? lines[line - 1]!.trim());
  };
  for (const pattern of LEFTOVERS) for (const match of output.matchAll(pattern)) flag(match.index);
  for (const match of output.matchAll(/--ui-lightbox-[\w-]+/g)) {
    const hook = match[0];
    if (GONE_HOOKS[hook]) flag(match.index, `${hook} is gone: ${GONE_HOOKS[hook]}`);
    else if (/^--ui-lightbox-(?:thumb|slide)-/.test(hook)) flag(match.index);
  }
  const placed = (items: { at: number; text: string }[]): Remark[] =>
    items.map(({ at, text }) => ({ line: lineAt(moved(at)), text }));
  return {
    output,
    count,
    review: [...placed(review), ...[...flagged].map(([line, text]) => ({ line, text }))].sort(
      (a, b) => a.line - b.line,
    ),
    notes: placed(notes),
  };
}
