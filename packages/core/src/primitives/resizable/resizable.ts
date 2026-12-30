"use strict";

/**
 * @fileoverview `<ui-resizable>`: dragging, keys, collapsing, snapping, and saved sizes for panels.
 * @description The CSS lays the group out by itself, from each panel's `--flex`, `--min-w`, and
 * `--max-w`. This script changes sizes when a person asks:
 *
 * - **Drag** a handle (`role="separator"`). It moves from the first px, resizes live, and pushes
 *   the next panel once the nearest is at its minimum. Escape puts everything back. A double-click
 *   or double-tap returns the handle's two panels to the sizes in the markup.
 * - **Keys** on a focused handle: an arrow moves the line 10px, Shift and an arrow 50px, Home and
 *   End go to the smallest and largest size, Enter collapses or restores.
 * - **Commands** on any button: `--resizable-collapse`, `--resizable-expand`, and
 *   `--resizable-toggle`, with `commandfor` naming a panel. `aria-expanded` on toggle buttons
 *   follows the panel.
 * - **Saving** with `data-resizable-persist="<id>"`, in local storage or a cookie.
 *
 * Sizes are measured when a change starts and written back as an inline `flex-basis` or
 * `flex-grow`, in the panel's own unit, so CSS still handles a group that resizes and removing
 * the declaration is a reset. A collapsed panel is one attribute, and keeps its size underneath.
 *
 * `zazz:resizable-resize` fires on the group while a drag or a key changes sizes, at most once a
 * frame. `zazz:resizable-change` fires once when a change is over. Both carry a
 * {@link ResizableDetail}, bubble, and can't be canceled; neither fires when the window resizes.
 *
 * Each panel's size is in `--ui-resizable-size` on the panel, on every frame, and in
 * `--ui-resizable-<panel id>-size` on the group when a change is over.
 *
 * @example
 * <ui-resizable data-resizable-persist="workspace" style="--h: 100%">
 *   <nav id="files" aria-label="Files" data-resizable-slot="panel"
 *     data-resizable-collapsible="true" style="--flex: 0 1 16rem; --min-w: 12rem">…</nav>
 *   <div data-resizable-slot="handle" role="separator" aria-label="Files"></div>
 *   <main id="editor" data-resizable-slot="panel" style="--min-w: 20rem">…</main>
 * </ui-resizable>
 * <button data-ui="button" type="button" commandfor="files" command="--resizable-toggle">Files</button>
 */

import { plainValue, scanDeclarations } from "../../base/declarations.ts";
import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";
import { trackDrag } from "../../behaviors/gesture.ts";
import {
  EPS,
  isShut,
  isSize,
  layoutCookieName,
  moveHandle,
  parseLayout,
  serializeLayout,
  snapHandle,
  toFlex,
  type PanelModel,
  type ResizableDetail,
  type ResizableLayout,
  type ResizableSize,
} from "./resizable-layout.ts";

const STEP_PX = 10;
const LARGE_STEP_PX = 50;

/** How long after the group stops resizing its variables and ARIA values are written, in ms. */
const IDLE_MS = 150;

/** Farther than any handle can go. */
const FAR = 1e6;

const STATE = "data-resizable-state";
const COLLAPSED = "data-resizable-collapsed";

// --- Types ---

interface CommandEvent extends Event {
  readonly command: string;
  readonly source: Element | null;
}

/** The inline sizes a panel had: `flex-basis` and `flex-grow`. */
type Inline = readonly [basis: string, grow: string];

/** The group, measured at the start of a change. The arrays are parallel, and hold the panels that show. */
interface Measured {
  panels: HTMLElement[];
  models: PanelModel[];
  /** The group's inner size in px. */
  available: number;
  /** Whether the sizes are from the middle of a transition, so every one has to be written. */
  moving: boolean;
}

/** A change in progress. */
interface Run extends Measured {
  start: Inline[];
  /** The sizes last applied, in px. */
  sizes: number[];
  before: number;
  after: number;
  handle: HTMLElement | null;
}

/** A run that follows the pointer. */
interface Drag extends Run {
  handle: HTMLElement;
  /** Px toward the group's end since the press. */
  offset: number;
  frame: number;
  escaped: boolean;
}

// --- Reading the DOM ---

const px = (value: string) => Number.parseFloat(value) || 0;

/** Whether `element` has `token` in `data-resizable-<name>`. */
function isOn(element: Element, name: "collapsible" | "collapsed" | "disabled"): boolean {
  return element.getAttribute(`data-resizable-${name}`) === "true";
}

/** Adds or removes one token of `data-resizable-state`. */
function setState(element: Element, token: string, on: boolean): void {
  const tokens = (element.getAttribute(STATE) ?? "").split(/\s+/).filter(Boolean);
  if (tokens.includes(token) === on) return;
  const next = on ? [...tokens, token] : tokens.filter((other) => other !== token);
  if (next.length) element.setAttribute(STATE, next.join(" "));
  else element.removeAttribute(STATE);
}

/** Whether `element` has `token` in `data-resizable-state`. */
function hasState(element: Element, token: string): boolean {
  return element.matches(`[${STATE}~="${token}"]`);
}

/** Whether a panel is laid out in its group: not hidden, and not in the top layer. */
function isShown(panel: Element): boolean {
  return getComputedStyle(panel).display !== "none" && !panel.matches(":popover-open");
}

/** `100px`, `20rem`, or `30%` in px; null for anything else, a number without a unit included. */
function toPixels(text: string, available: number): number | null {
  const [, amount, unit] = /^(\d*\.?\d+)(px|rem|%)$/.exec(text.trim()) ?? [];
  if (!amount) return null;
  const value = Number.parseFloat(amount);
  if (unit === "px") return value;
  if (unit === "%") return (value / 100) * available;
  return value * px(getComputedStyle(document.documentElement).fontSize);
}

/**
 * A policy without inline styles leaves the attribute's text with an empty block, and the first
 * write would replace that text, `--flex` and all. Puts the declarations in the block first,
 * as `base/csp.ts` does for the page.
 */
function keepInlineStyle(element: HTMLElement): void {
  const text = element.getAttribute("style");
  if (!text?.includes(":") || element.style.length > 0) return;
  for (const declaration of scanDeclarations(text)) {
    if (declaration.colon === -1) continue;
    element.style.setProperty(declaration.name, plainValue(declaration), declaration.priority);
  }
}

/** Writes one inline property, or removes it for `""`, and only when that changes something. */
function write(element: HTMLElement, property: string, value: string): void {
  if (element.style.getPropertyValue(property) === value) return;
  if (value) element.style.setProperty(property, value);
  else element.style.removeProperty(property);
}

const inlineOf = (panel: HTMLElement): Inline => [panel.style.flexBasis, panel.style.flexGrow];

function writeInline(panel: HTMLElement, [basis, grow]: Inline): void {
  write(panel, "flex-basis", basis);
  write(panel, "flex-grow", grow);
}

/** Writes a size in the unit it is in. */
function writeSize(panel: HTMLElement, size: ResizableSize): void {
  const text = String(size);
  const sized = /[%x]$/.test(text);
  writeInline(panel, sized ? [text, ""] : ["", text]);
}

/**
 * Runs `read` with the styles a panel has when it is open and no panel is missing. Collapsed and
 * filling panels override their own, and `measuring` lifts that while the reads happen. Never in
 * the middle of a transition: lifting it there would restart the panel's.
 */
function unmasked<T>(panels: readonly HTMLElement[], read: () => T): T {
  const masked = panels.filter((panel) => isOn(panel, "collapsed") || hasState(panel, "filling"));
  for (const panel of masked) setState(panel, "measuring", true);
  const result = read();
  for (const panel of masked) setState(panel, "measuring", false);
  return result;
}

// --- Component ---

let nextId = 0;

/** Panels the script made inert. Shared: a navigation can carry a panel into a new group. */
const madeInert = new WeakSet<Element>();

type GroupHook = (group: UiResizable) => void;
const groupHooks: GroupHook[] = [];

/**
 * @description Runs `hook` for every group that starts from now on, once it is ready. For a
 * primitive that builds on the group, so that it works for markup a framework adds later.
 */
function onGroupReady(hook: GroupHook): void {
  groupHooks.push(hook);
}

/** @description The group: `<ui-resizable>`. */
class UiResizable extends ZazzElement {
  #resizes: ResizeObserver | null = null;
  #mutations: MutationObserver | null = null;
  #observed = new Set<Element>();
  /** Each live handle's own signal; aborting one ends its drag. */
  #handles = new Map<HTMLElement, AbortController>();
  /** The panels that were laid out at the last look, to notice one coming or going. */
  #shown: HTMLElement[] = [];
  /** Whether the group has had a size to measure. */
  #measured = false;
  #idle = 0;

  #drag: Drag | null = null;
  /** The handle a key moved, until the key is up. */
  #keyed: HTMLElement | null = null;
  /** Counts transitions, so an interrupted one doesn't finish the next. */
  #turn = 0;
  /** What to announce when the transition is over. */
  #due: { handle: HTMLElement | null } | null = null;

  #handledCommand: { source: Element | null; command: string } | null = null;
  /** The button that collapsed a panel, for focus to go back to. */
  #source: HTMLElement | null = null;
  #published = new Set<string>();
  /** What the script stamped, so it never takes the author's own. */
  #controls = new WeakMap<Element, string>();
  #ids = new WeakSet<Element>();
  /** The size each panel had in its own unit at the last look, for reads during a transition. */
  #sizes = new WeakMap<Element, ResizableSize>();
  /** Whether something changed on the page during a transition, to look at when it is over. */
  #stale = false;

  protected setup(signal: AbortSignal): void {
    keepInlineStyle(this);
    const panels = this.#panels();
    for (const panel of panels) keepInlineStyle(panel);
    this.#restore(panels);

    this.addEventListener("keydown", (event) => this.#onKeyDown(event), { signal });
    this.addEventListener("keyup", (event) => event.key !== "Shift" && this.#commitKeys(), {
      signal,
    });
    this.addEventListener("focusout", () => this.#commitKeys(), { signal });
    this.addEventListener("dblclick", (event) => this.#onDoubleClick(event), { signal });
    // these two don't bubble
    this.addEventListener("beforetoggle", (event) => this.#onBeforeToggle(event), {
      capture: true,
      signal,
    });
    this.addEventListener("toggle", () => this.#refresh(), { capture: true, signal });
    document.addEventListener("command", (event) => this.#onCommand(event as CommandEvent), {
      capture: true,
      signal,
    });

    this.#resizes = new ResizeObserver((entries) => this.#onResize(entries));
    this.#resizes.observe(this);
    this.#mutations = new MutationObserver((records) => this.#onMutations(records));
    this.#mutations.observe(this, {
      childList: true,
      attributes: true,
      attributeFilter: [
        "data-resizable-orientation",
        "data-resizable-disabled",
        "data-resizable-publish",
      ],
    });
    this.#refresh();
    setState(this, "ready", true);
    for (const hook of groupHooks) hook(this);
  }

  protected teardown(): void {
    if (this.#keyed) this.#save();
    this.#keyed = null;
    for (const controller of this.#handles.values()) controller.abort();
    this.#handles.clear();
    this.#resizes?.disconnect();
    this.#mutations?.disconnect();
    this.#observed.clear();
    this.#turn++;
    this.#due = null;
    this.#shown = [];
    this.#measured = false;
    window.clearTimeout(this.#idle);
    for (const token of ["ready", "settling", "dragging"]) setState(this, token, false);
    for (const panel of this.#panels()) setState(panel, "opening", false);
  }

  // --- Public methods ---

  /** @description Every panel's size in its own unit, and which are collapsed. */
  getLayout(): ResizableLayout {
    const panels = this.#panels();
    const sizes: ResizableLayout["sizes"] = {};
    const collapsed: ResizableLayout["collapsed"] = {};
    const read = () => {
      for (const panel of panels) {
        const id = this.#idOf(panel);
        if (!id) continue;
        sizes[id] = this.#sizeOf(panel);
        if (isOn(panel, "collapsible")) collapsed[id] = isOn(panel, "collapsed");
      }
    };
    if (hasState(this, "settling")) read();
    else unmasked(panels, read);
    return { v: 1, sizes, collapsed };
  }

  /**
   * @description Applies sizes and collapsed states by panel id. Panels it doesn't name keep
   * theirs, and each panel's minimum and maximum still hold.
   */
  setLayout(layout: ResizableLayout): void {
    this.#interrupt();
    const now = this.getLayout();
    this.#change(() => {
      for (const panel of this.#panels()) this.#applySaved(panel, layout, now);
    });
  }

  /**
   * @description Sizes one panel at the expense of its neighbors, within everyone's limits.
   *
   * @param panel - The panel, or its id.
   * @param size - `"20rem"`, `"300px"`, or `"30%"`; or a number, a share, for a panel that has one.
   */
  resize(panel: string | HTMLElement, size: string | number): void {
    const element = this.#panel(panel);
    if (!element || !isShown(element)) return;
    this.#interrupt();
    const measured = this.#measure();
    const index = measured.panels.indexOf(element);
    const model = measured.models[index];
    if (!model) return;
    if (typeof size === "number") {
      if (model.unit !== "share" || !isSize(size)) return;
      this.#change(() => {
        element.removeAttribute(COLLAPSED);
        writeSize(element, size);
      });
      return;
    }
    const wanted = toPixels(size, measured.available);
    if (wanted === null) return;
    const target = Math.min(model.max, Math.max(model.min, wanted));

    // from either edge, whichever gets closer
    let best: { sizes: number[]; before: number } | null = null;
    for (const before of [index, index - 1]) {
      const after = before + 1;
      if (before < 0 || after >= measured.panels.length) continue;
      const delta = (target - model.size) * (before === index ? 1 : -1);
      const sizes = moveHandle(measured.models, before, after, delta);
      const miss = Math.abs(sizes[index] - target);
      if (!best || miss < Math.abs(best.sizes[index] - target) - EPS) best = { sizes, before };
    }
    if (!best) return;
    const run = this.#run(measured, best.before, best.before + 1, null);
    const { sizes } = best;
    if (sizes.some((value, at) => Math.abs(value - run.models[at].size) > EPS)) {
      this.#change(() => this.#apply(run, sizes));
    }
  }

  /** @description Collapses a collapsible panel. Returns false when nothing changed. */
  collapse(panel: string | HTMLElement): boolean {
    return this.#toggle(panel, true);
  }

  /** @description Restores a collapsed panel to its last size. Returns false when nothing changed. */
  expand(panel: string | HTMLElement): boolean {
    return this.#toggle(panel, false);
  }

  /**
   * @description Returns panels to the sizes in the markup, opens them, and forgets what was saved.
   *
   * @param handle - Reset only the two panels it sits between. Default: every panel.
   */
  reset(handle?: HTMLElement): void {
    const beside = handle && this.#beside(handle);
    if (handle && !beside) return;
    const panels = beside ?? this.#panels();
    this.#change(
      () => {
        for (const panel of panels) {
          writeInline(panel, ["", ""]);
          panel.removeAttribute(COLLAPSED);
        }
      },
      handle ?? null,
      () => this.#forget(panels),
    );
  }

  // --- The group's parts ---

  get #vertical(): boolean {
    return this.getAttribute("data-resizable-orientation") === "vertical";
  }

  #slot(name: string): HTMLElement[] {
    return [...this.children].filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && child.matches(`[data-resizable-slot~="${name}"]`),
    );
  }

  #panels(): HTMLElement[] {
    return this.#slot("panel");
  }

  /** One of the group's own panels, by id or element. */
  #panel(panel: string | HTMLElement): HTMLElement | null {
    return (
      this.#panels().find((own) =>
        typeof panel === "string" ? own.id === panel : own === panel,
      ) ?? null
    );
  }

  /** The id the author gave a panel. One the script stamped for `aria-controls` isn't stable. */
  #idOf(panel: Element): string {
    return this.#ids.has(panel) ? "" : panel.id;
  }

  /** The visible panels a handle separates; null when it has none on one side. */
  #beside(
    handle: Element,
    shown = this.#panels().filter(isShown),
  ): [HTMLElement, HTMLElement] | null {
    if (handle.parentElement !== this) return null;
    const follows = (panel: Element) =>
      Boolean(handle.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING);
    const after = shown.find(follows);
    const before = shown.filter((panel) => !follows(panel)).at(-1);
    return before && after ? [before, after] : null;
  }

  /** Whether a handle has something to move. */
  #isLive(handle: Element, shown: readonly HTMLElement[]): boolean {
    if (isOn(this, "disabled") || isOn(handle, "disabled")) return false;
    const beside = this.#beside(handle, [...shown]);
    if (!beside) return false;
    const at = shown.indexOf(beside[0]);
    const free = (panel: Element) => !isOn(panel, "disabled");
    return shown.slice(0, at + 1).some(free) && shown.slice(at + 1).some(free);
  }

  /**
   * The panel a handle measures: the one before it, unless only the one after is collapsible, or
   * neither is and only the one after has a fixed size. An authored `aria-controls` decides.
   */
  #primary(handle: Element, [before, after]: readonly [HTMLElement, HTMLElement]): HTMLElement {
    const authored = handle.getAttribute("aria-controls");
    if (authored && authored !== this.#controls.get(handle)) {
      if (authored === after.id) return after;
      if (authored === before.id) return before;
    }
    const [collapsesBefore, collapsesAfter] = [before, after].map((panel) =>
      isOn(panel, "collapsible"),
    );
    if (collapsesBefore !== collapsesAfter) return collapsesAfter ? after : before;
    if (collapsesBefore) return before;
    const [sharesBefore, sharesAfter] = unmasked([before, after], () =>
      [before, after].map((panel) => px(getComputedStyle(panel).flexGrow) > 0),
    );
    return sharesBefore && !sharesAfter ? after : before;
  }

  // --- Measuring ---

  /** A panel's rendered size along the group's axis, transforms aside. */
  #pixels(panel: Element): number {
    const { width, height } = getComputedStyle(panel);
    return px(this.#vertical ? height : width);
  }

  /** What a panel's size is now, in its own unit. Call it `unmasked()`, except in a transition. */
  #sizeOf(panel: HTMLElement): ResizableSize {
    if (hasState(this, "settling")) {
      const [basis, grow] = inlineOf(panel);
      const inline = basis || Number(grow);
      return isSize(inline) ? inline : (this.#sizes.get(panel) ?? 1);
    }
    const { flexGrow, flexBasis } = getComputedStyle(panel);
    let size: ResizableSize = px(flexGrow);
    if (!size) size = isSize(flexBasis) ? flexBasis : `${Number(this.#pixels(panel).toFixed(2))}px`;
    this.#sizes.set(panel, size);
    return size;
  }

  /** The group's inner size along its axis. */
  #available(): number {
    const style = getComputedStyle(this);
    return this.#vertical
      ? px(style.height) -
          px(style.paddingBlockStart) -
          px(style.paddingBlockEnd) -
          px(style.borderBlockStartWidth) -
          px(style.borderBlockEndWidth)
      : px(style.width) -
          px(style.paddingInlineStart) -
          px(style.paddingInlineEnd) -
          px(style.borderInlineStartWidth) -
          px(style.borderInlineEndWidth);
  }

  /**
   * A panel's minimum or maximum in px. `calc()` and keywords come back from the computed style
   * as they were written, so those are measured: the size a panel takes when asked for nothing,
   * or for everything.
   */
  #limit(panel: HTMLElement, value: string, available: number, end: "min" | "max"): number {
    if (value === "none") return Infinity;
    const plain = toPixels(value, available);
    if (plain !== null) return plain;
    const properties = ["flex-basis", "flex-grow", "flex-shrink"] as const;
    const inline = properties.map((name) => panel.style.getPropertyValue(name));
    const probe = [end === "min" ? "0px" : `${FAR}px`, "0", "0"];
    properties.forEach((name, at) => panel.style.setProperty(name, probe[at], "important"));
    const measured = this.#pixels(panel);
    properties.forEach((name, at) => {
      if (inline[at]) panel.style.setProperty(name, inline[at]);
      else panel.style.removeProperty(name);
    });
    return measured;
  }

  /** Measures every panel that shows. */
  #measure(): Measured {
    const vertical = this.#vertical;
    const panels = this.#panels().filter(isShown);
    const available = this.#available();
    const sizes = panels.map((panel) => this.#pixels(panel));
    const models = unmasked(panels, () =>
      panels.map((panel, index): PanelModel => {
        this.#sizeOf(panel);
        const style = getComputedStyle(panel);
        const weight = px(style.flexGrow);
        const basis = style.flexBasis;
        const collapsible = isOn(panel, "collapsible");
        const rail = style.getPropertyValue("--ui-resizable-collapsed-size");
        const collapsed = collapsible ? this.#limit(panel, rail, available, "min") : 0;
        const [least, most] = vertical
          ? [style.minHeight, style.maxHeight]
          : [style.minWidth, style.maxWidth];
        // with no minimum of its own, a panel dragged all the way shut collapses
        const min = Math.max(
          this.#limit(panel, least, available, "min"),
          collapsible ? collapsed + 1 : 0,
        );
        return {
          size: sizes[index],
          min,
          max: hasState(panel, "filling")
            ? Infinity
            : Math.max(min, this.#limit(panel, most, available, "max")),
          collapsed,
          collapsible,
          disabled: isOn(panel, "disabled"),
          unit: weight > 0 ? "share" : /^[\d.]+%$/.test(basis) ? "%" : "px",
          weight,
        };
      }),
    );
    return { panels, models, available, moving: false };
  }

  /** Starts a change from what is measured. */
  #run(measured: Measured, before: number, after: number, handle: HTMLElement | null): Run {
    return {
      ...measured,
      start: measured.panels.map(inlineOf),
      sizes: measured.models.map((model) => model.size),
      before,
      after,
      handle,
    };
  }

  // --- Writing ---

  /**
   * Writes the sizes that changed. A panel back at its starting size gets its starting style back,
   * so only what a person moved is pinned and saved. A collapsed one keeps its starting style too,
   * which is what it opens to. Returns whether one collapsed or opened, and `#states()` is due.
   */
  #apply(run: Run, sizes: number[]): boolean {
    const { panels, models, start } = run;
    const next = models.map((model, index) => ({ ...model, size: sizes[index] }));
    const open = next.map((_, index) => index).filter((index) => !isShut(next[index]));
    let flipped = false;
    next.forEach((model, index) => {
      const panel = panels[index];
      const shut = isShut(model);
      if (shut) writeInline(panel, start[index]);
      if (isOn(panel, "collapsed") === shut) return;
      flipped = true;
      if (shut) this.#rememberSize(panel, models[index].size);
      if (shut) panel.setAttribute(COLLAPSED, "true");
      else panel.removeAttribute(COLLAPSED);
    });
    const flex = toFlex(
      open.map((index) => next[index]),
      open.map((index) => sizes[index]),
      run.available,
    );
    open.forEach((index, at) => {
      const model = models[index];
      const same =
        model.unit === "share"
          ? Math.abs(Number(flex[at]) - model.weight) < 1e-4
          : Math.abs(sizes[index] - model.size) < EPS;
      if (same && !run.moving) writeInline(panels[index], start[index]);
      else writeSize(panels[index], flex[at]);
    });
    run.sizes = sizes;
    return flipped;
  }

  /** The width content can hold while its panel slides shut. */
  #rememberSize(panel: HTMLElement, size: number): void {
    if (size > 0) write(panel, "--ui-resizable-expanded-size", `${Number(size.toFixed(2))}px`);
  }

  /**
   * Marks the panels that fill the group when the shares that are open don't: with none, the
   * sized panel nearest to a missing share, one with no maximum first; with a total under 1,
   * which CSS leaves space for, all of them.
   */
  #fill(shown: readonly HTMLElement[]): void {
    const all = this.#panels();
    const vertical = this.#vertical;
    const styles = unmasked(all, () =>
      all.map((panel) => {
        const { flexGrow, maxWidth, maxHeight } = getComputedStyle(panel);
        return { grow: px(flexGrow), capped: (vertical ? maxHeight : maxWidth) !== "none" };
      }),
    );
    const open = all.filter((panel) => shown.includes(panel) && !isOn(panel, "collapsed"));
    const growOf = (panel: HTMLElement) => styles[all.indexOf(panel)].grow;
    const total = open.reduce((sum, panel) => sum + growOf(panel), 0);
    let filling: HTMLElement[] = [];
    if (total > 0 && total < 1 - 1e-3) filling = open.filter((panel) => growOf(panel) > 0);
    if (total === 0) {
      const missing = all.map((_, index) => index).filter((index) => styles[index].grow > 0);
      const distance = (panel: HTMLElement) =>
        Math.min(...missing.map((index) => Math.abs(index - all.indexOf(panel)))) +
        (styles[all.indexOf(panel)].capped ? all.length : 0);
      const free = open.filter((panel) => !isOn(panel, "disabled"));
      const [nearest] = [...(free.length ? free : open)].sort((a, b) => distance(a) - distance(b));
      if (nearest) filling = [nearest];
    }
    for (const panel of all) {
      const on = filling.includes(panel);
      setState(panel, "filling", on);
      const part = on && filling.length > 1 ? String(growOf(panel) / total) : "";
      write(panel, "--_resizable-fill", part);
    }
  }

  /** Everything that follows from which panels are collapsed. The styles come first. */
  #states(): void {
    this.#fill(this.#panels().filter(isShown));
    this.#sync();
  }

  /** `inert`, focus, and the buttons. */
  #sync(): void {
    const shown = this.#panels().filter(isShown);
    for (const panel of this.#panels()) {
      const inGroup = shown.includes(panel);
      const collapsed = isOn(panel, "collapsed");
      const rail = getComputedStyle(panel).getPropertyValue("--ui-resizable-collapsed-size");
      this.#setInert(panel, inGroup && collapsed && px(rail) === 0);
      if (!inGroup || !panel.id || !isOn(panel, "collapsible")) continue;
      for (const button of this.#toggles(panel)) {
        if (button.getAttribute("aria-expanded") !== String(!collapsed)) {
          button.setAttribute("aria-expanded", String(!collapsed));
        }
      }
    }
  }

  #toggles(panel: Element): HTMLElement[] {
    const id = CSS.escape(panel.id);
    return [
      ...document.querySelectorAll<HTMLElement>(
        `[commandfor="${id}"][command="--resizable-toggle"]`,
      ),
    ];
  }

  /** Tab must not reach what can't be seen. Focus that was inside goes to what can bring it back. */
  #setInert(panel: HTMLElement, on: boolean): void {
    if (!on) {
      if (madeInert.delete(panel)) panel.inert = false;
      return;
    }
    if (panel.inert) return;
    if (panel.contains(document.activeElement)) {
      const handle = [...this.#handles.keys()].find((own) => this.#beside(own)?.includes(panel));
      // a button in the panel goes with it
      const outside = (button: Element | null) => button !== null && !panel.contains(button);
      const target =
        handle ??
        (this.#source?.isConnected && outside(this.#source) ? this.#source : null) ??
        this.#toggles(panel).find((button) => outside(button) && button.checkVisibility());
      target?.focus({ preventScroll: true });
    }
    madeInert.add(panel);
    panel.inert = true;
  }

  // --- Changes ---

  /** One change, from a command or a method: write, ease, save, announce. */
  #change(apply: () => void, handle: HTMLElement | null = null, saved?: () => void): void {
    this.#interrupt();
    this.#settle(apply);
    this.#commit(handle, saved);
  }

  #toggle(which: string | HTMLElement, collapse: boolean, handle?: HTMLElement): boolean {
    const panel = this.#panel(which);
    if (!panel || !isOn(panel, "collapsible") || !isShown(panel)) return false;
    if (isOn(panel, "collapsed") === collapse) return false;
    const apply = () => {
      if (collapse) panel.setAttribute(COLLAPSED, "true");
      else panel.removeAttribute(COLLAPSED);
      // until it is there, what is in it can keep the width it is opening to
      setState(panel, "opening", !collapse);
    };
    // on its way to the other state: it turns around where it is, and one change is announced
    const turning = hasState(this, "settling") && (!collapse || hasState(panel, "opening"));
    if (turning) {
      this.#settle(apply);
      if (!handle) this.#commit(null);
      return true;
    }
    this.#interrupt();
    if (collapse) this.#rememberSize(panel, this.#pixels(panel));
    // a key's change is over when the key is up
    if (handle) this.#settle(apply);
    else this.#change(apply);
    return true;
  }

  /** Lets the panels ease to the sizes `apply` writes. */
  #settle(apply: () => void): void {
    setState(this, "settling", true);
    apply();
    this.#states();
    const turn = ++this.#turn;
    const running = this.#transitions();
    if (running.length === 0) {
      this.#interrupt();
      return;
    }
    void Promise.allSettled(running.map((transition) => transition.finished)).then(() => {
      if (turn === this.#turn) this.#interrupt();
    });
  }

  /** The panels' size transitions that are running. */
  #transitions(): CSSTransition[] {
    return this.#panels()
      .flatMap((panel) => panel.getAnimations())
      .filter((animation) => animation instanceof CSSTransition)
      .filter(({ transitionProperty }) => /^(flex|min)-/.test(transitionProperty));
  }

  /** Ends a transition, at its end or before it, and announces the change it belonged to. */
  #interrupt(): void {
    if (!hasState(this, "settling")) return;
    this.#turn++;
    setState(this, "settling", false);
    for (const panel of this.#panels()) setState(panel, "opening", false);
    // one whose end value still holds would otherwise run on
    for (const transition of this.#transitions()) transition.cancel();
    const due = this.#due;
    this.#due = null;
    if (this.#stale) this.#refresh();
    if (due) this.#announce(due.handle);
  }

  /** Saves at once, and tells everyone when the panels are still. */
  #commit(handle: HTMLElement | null, saved?: () => void): void {
    this.#save();
    saved?.();
    if (hasState(this, "settling")) this.#due = { handle };
    else this.#announce(handle);
  }

  #announce(handle: HTMLElement | null): void {
    this.#describe();
    this.#publish();
    const pixels = Object.fromEntries(
      this.#panels()
        .filter((panel) => this.#idOf(panel))
        .map((panel) => [panel.id, isShown(panel) ? this.#pixels(panel) : 0]),
    );
    this.#emit("change", pixels, handle);
  }

  #emit(type: "resize" | "change", pixels: Record<string, number>, handle: HTMLElement | null) {
    this.dispatchEvent(
      new CustomEvent<ResizableDetail>(`zazz:resizable-${type}`, {
        bubbles: true,
        detail: { layout: this.getLayout(), pixels, handle },
      }),
    );
  }

  /** `zazz:resizable-resize`, with the sizes just written. */
  #emitResize(run: Run): void {
    const pixels: Record<string, number> = {};
    for (const panel of this.#panels()) {
      const id = this.#idOf(panel);
      if (id) pixels[id] = run.sizes[run.panels.indexOf(panel)] ?? 0;
    }
    this.#emit("resize", pixels, run.handle);
  }

  // --- Pointer ---

  /** Follows drags on the handles that can move, and stops following the rest. */
  #bindHandles(live: readonly HTMLElement[]): void {
    for (const [handle, controller] of this.#handles) {
      if (live.includes(handle)) continue;
      this.#handles.delete(handle);
      controller.abort();
    }
    for (const handle of live) if (!this.#handles.has(handle)) this.#bindHandle(handle);
  }

  #bindHandle(handle: HTMLElement): void {
    const controller = new AbortController();
    this.#handles.set(handle, controller);
    const toEnd = (offset: number) => (this.#reversed ? -offset : offset);
    trackDrag(handle, {
      axis: this.#vertical ? "y" : "x",
      lock: false,
      signal: controller.signal,
      onStart: () => this.#startDrag(handle),
      onMove: ({ offset }) => {
        const drag = this.#drag;
        if (!drag) return;
        drag.offset = toEnd(offset);
        drag.frame ||= requestAnimationFrame(() => this.#followDrag(drag));
      },
      onEnd: ({ offset }) => {
        if (!this.#drag) return;
        this.#drag.offset = toEnd(offset);
        this.#endDrag(this.#drag);
      },
      onCancel: () => this.#drag && this.#endDrag(this.#drag),
    });
  }

  /** Whether px to the right are px toward the group's start. */
  get #reversed(): boolean {
    return !this.#vertical && getComputedStyle(this).direction === "rtl";
  }

  #startDrag(handle: HTMLElement): void {
    this.#commitKeys();
    // caught in a transition: from the sizes on the screen, unless one is between shut and open
    const onScreen = hasState(this, "settling") ? this.#measure() : null;
    this.#interrupt();
    let measured = this.#measure();
    if (onScreen?.models.every(({ size, min, max }) => size > min - EPS && size < max + EPS)) {
      measured = { ...onScreen, moving: true };
    }
    const beside = this.#beside(handle, measured.panels);
    if (!beside) return;
    const [before, after] = beside.map((panel) => measured.panels.indexOf(panel));
    const run = this.#run(measured, before, after, handle);
    this.#drag = { ...run, handle, offset: 0, frame: 0, escaped: false };
    setState(this, "dragging", true);
    setState(handle, "dragging", true);
    // before anything else on the page takes Escape: a dialog around the group stays open
    document.addEventListener("keydown", this.#onEscape, { capture: true });
  }

  /** The latest move, once a frame. */
  #followDrag(drag: Drag): void {
    cancelAnimationFrame(drag.frame);
    drag.frame = 0;
    const sizes = moveHandle(drag.models, drag.before, drag.after, drag.offset);
    const same = sizes.every((size, index) => Math.abs(size - drag.sizes[index]) < EPS);
    if (same && !drag.moving) return;
    if (this.#apply(drag, sizes)) this.#states();
    if (!same) this.#emitResize(drag);
  }

  #onEscape = (event: KeyboardEvent): void => {
    const drag = this.#drag;
    if (event.key !== "Escape" || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    drag.escaped = true;
    // ends the drag through onCancel; the handle needs a new signal for the next one
    this.#handles.get(drag.handle)?.abort();
    this.#bindHandle(drag.handle);
  };

  #endDrag(drag: Drag): void {
    this.#drag = null;
    document.removeEventListener("keydown", this.#onEscape, { capture: true });
    if (drag.escaped) {
      cancelAnimationFrame(drag.frame);
      this.#apply(
        drag,
        drag.models.map((model) => model.size),
      );
      drag.panels.forEach((panel, index) => writeInline(panel, drag.start[index]));
      this.#states();
    } else {
      this.#followDrag(drag);
    }
    setState(this, "dragging", false);
    setState(drag.handle, "dragging", false);
    if (drag.escaped) return;
    const moved = drag.sizes.some((size, index) => Math.abs(size - drag.models[index].size) > EPS);
    if (!moved && !drag.moving) return;
    this.#unpin(drag);
    this.#snap(drag);
    this.#commit(drag.handle);
  }

  /**
   * After a drag collapsed a panel, a neighbor may only be as large as it is because it took the
   * space. If the group looks the same with the neighbor's old size, that is the one to keep:
   * then opening the panel gives both their places back.
   */
  #unpin(run: Run): void {
    const next = run.models.map((model, index) => ({ ...model, size: run.sizes[index] }));
    if (!next.some((model, index) => isShut(model) && !isShut(run.models[index]))) return;
    run.panels.forEach((panel, index) => writeInline(panel, run.start[index]));
    const same = run.panels.every(
      (panel, index) => Math.abs(this.#pixels(panel) - run.sizes[index]) < 0.5,
    );
    if (!same) this.#apply(run, run.sizes);
  }

  /** The stops of the panel before a handle, or of the one after it. */
  #stops(run: Run): { index: number; stops: number[] } | null {
    for (const index of [run.before, run.after]) {
      const stops = (run.panels[index].getAttribute("data-resizable-snap") ?? "")
        .split(/\s+/)
        .map((stop) => toPixels(stop, run.available))
        .filter((stop) => stop !== null);
      if (stops.length > 0) return { index, stops };
    }
    return null;
  }

  #snap(run: Run): void {
    const snap = this.#stops(run);
    if (!snap) return;
    const now = run.models.map((model, index) => ({ ...model, size: run.sizes[index] }));
    if (isShut(now[snap.index])) return;
    const sizes = snapHandle(now, run.before, run.after, snap.index, snap.stops);
    if (sizes.every((size, index) => Math.abs(size - run.sizes[index]) < EPS)) return;
    // the sizes on the screen have to be the ones the transition starts from
    this.#pixels(run.panels[0]);
    this.#settle(() => this.#apply(run, sizes));
  }

  #onDoubleClick(event: MouseEvent): void {
    const handle = this.#handleAt(event.target);
    if (!handle) return;
    event.preventDefault();
    this.reset(handle);
  }

  /** The live handle an event is on, if it is one of this group's. */
  #handleAt(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    for (const handle of this.#handles.keys()) if (handle.contains(target)) return handle;
    return null;
  }

  // --- Keys ---

  #onKeyDown(event: KeyboardEvent): void {
    const handle = this.#handleAt(event.target);
    if (!handle || event.target !== handle || this.#drag || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const [back, forward] = this.#vertical ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
    const { key } = event;
    if (key === "Enter") {
      event.preventDefault();
      this.#interrupt();
      if (!event.repeat) this.#toggleWithKey(handle);
      return;
    }
    if (![back, forward, "Home", "End"].includes(key)) return;
    event.preventDefault();

    this.#interrupt();
    const measured = this.#measure();
    const beside = this.#beside(handle, measured.panels);
    if (!beside) return;
    const [before, after] = beside.map((panel) => measured.panels.indexOf(panel));
    const run = this.#run(measured, before, after, handle);

    let step: { sizes: number[]; ease: boolean };
    if (key === "Home" || key === "End") {
      const outward = this.#primary(handle, beside) === beside[0] ? 1 : -1;
      const delta = (key === "End" ? FAR : -FAR) * outward;
      step = { sizes: moveHandle(run.models, before, after, delta), ease: true };
    } else {
      const direction = (key === forward ? 1 : -1) * (this.#reversed ? -1 : 1);
      step = this.#arrow(run, direction, event.shiftKey ? LARGE_STEP_PX : STEP_PX);
    }
    const { sizes, ease } = step;
    if (sizes.every((size, index) => Math.abs(size - run.sizes[index]) < EPS)) return;
    if (ease) this.#settle(() => this.#apply(run, sizes));
    else if (this.#apply(run, sizes)) this.#states();
    this.#keyed = handle;
    this.#emitResize(run);
  }

  /** Where one arrow press takes the line: to the next stop, open, shut, or `px` along. */
  #arrow(run: Run, direction: number, distance: number): { sizes: number[]; ease: boolean } {
    const { models, before, after } = run;
    const move = (delta: number) => moveHandle(models, before, after, delta * direction);
    const [growing, shrinking] =
      direction > 0 ? [models[before], models[after]] : [models[after], models[before]];
    // the midpoint rule is for a pointer; a key press asks for the whole step
    if (isShut(growing) && !growing.disabled) {
      return { sizes: move(growing.min - growing.size), ease: true };
    }
    const shut = () => ({ sizes: move(shrinking.size - shrinking.collapsed), ease: true });
    const canShut = shrinking.collapsible && !shrinking.disabled && !isShut(shrinking);

    const snap = this.#stops(run);
    if (snap && !isShut(models[snap.index])) {
      const { size } = models[snap.index];
      const sign = direction * (snap.index === before ? 1 : -1);
      const next = snap.stops
        .filter((stop) => (stop - size) * sign > 0.5)
        .sort((a, b) => (a - b) * sign)
        .map((stop) => ({ stop, sizes: move(Math.abs(stop - size)) }))
        .find(({ stop, sizes }) => Math.abs(sizes[snap.index] - stop) < 0.5);
      if (next) return { sizes: next.sizes, ease: true };
      return canShut ? shut() : { sizes: run.sizes, ease: false };
    }
    if (canShut && shrinking.size < shrinking.min + 0.5) return shut();
    return { sizes: move(distance), ease: false };
  }

  #toggleWithKey(handle: HTMLElement): void {
    const beside = this.#beside(handle);
    if (!beside) return;
    const panel = this.#primary(handle, beside);
    if (this.#toggle(panel, !isOn(panel, "collapsed"), handle)) this.#keyed = handle;
  }

  /** The key is up: the change is over. */
  #commitKeys(): void {
    const handle = this.#keyed;
    this.#keyed = null;
    if (handle) this.#commit(handle);
  }

  // --- Commands and popovers ---

  #onCommand(event: CommandEvent): void {
    const { command, source, target } = event;
    const move = /^--resizable-(collapse|expand|toggle)$/.exec(command ?? "")?.[1];
    if (!move || !(target instanceof HTMLElement) || !this.#panel(target)) return;
    // the invokers polyfill delivers a command twice where the browser has its own; drop the second
    const handled = this.#handledCommand;
    if (handled && handled.source === source && handled.command === command) return;
    this.#handledCommand = { source, command };
    window.setTimeout(() => (this.#handledCommand = null), 0);

    this.#source = source instanceof HTMLElement ? source : null;
    this.#toggle(target, move === "toggle" ? !isOn(target, "collapsed") : move === "collapse");
    this.#source = null;
    // a button added since the last change
    this.#sync();
  }

  /** A panel about to show as a popover is out of the group, so nothing in it may be inert. */
  #onBeforeToggle(event: Event): void {
    const { target } = event;
    if (!(target instanceof HTMLElement) || (event as ToggleEvent).newState !== "open") return;
    if (this.#panel(target)) this.#setInert(target, false);
  }

  // --- Keeping up with the page ---

  /** After panels, handles, or their attributes changed. */
  #refresh(): void {
    this.#stale = hasState(this, "settling");
    if (this.#stale) return;
    const panels = this.#panels();
    const parts = new Set<Element>([...panels, ...this.#slot("handle")]);
    for (const part of this.#observed) {
      if (parts.has(part)) continue;
      this.#observed.delete(part);
      this.#resizes?.unobserve(part);
    }
    for (const part of parts) {
      if (this.#observed.has(part)) continue;
      this.#observed.add(part);
      if (panels.includes(part as HTMLElement)) {
        this.#resizes?.observe(part, { box: "border-box" });
      }
      this.#mutations?.observe(part, {
        attributes: true,
        attributeFilter: [
          "hidden",
          "id",
          "aria-controls",
          "data-resizable-slot",
          COLLAPSED,
          "data-resizable-collapsible",
          "data-resizable-disabled",
        ],
      });
    }
    this.#shown = panels.filter(isShown);
    this.#bindHandles(this.#slot("handle").filter((handle) => this.#isLive(handle, this.#shown)));
    this.#states();
    this.#describe();
  }

  /** What each handle says about itself: focusable, what it controls, and how far along it is. */
  #describe(): void {
    // mid-change the sizes aren't final; this runs again when it is over
    if (this.#drag || this.#keyed || hasState(this, "settling")) return;
    const measured = this.#measured ? this.#measure() : null;
    for (const handle of this.#slot("handle")) {
      const beside = this.#handles.has(handle) ? this.#beside(handle) : null;
      if (!beside) {
        for (const name of ["tabindex", "aria-valuenow", "aria-valuemin", "aria-valuemax"]) {
          handle.removeAttribute(name);
        }
        if (handle.getAttribute("aria-controls") === this.#controls.get(handle)) {
          handle.removeAttribute("aria-controls");
        }
        continue;
      }
      const set = (name: string, value: string) => {
        if (handle.getAttribute(name) !== value) handle.setAttribute(name, value);
      };
      set("tabindex", "0");
      set("aria-orientation", this.#vertical ? "horizontal" : "vertical");
      const primary = this.#primary(handle, beside);
      if (!primary.id) {
        primary.id = `ui-resizable-panel-${++nextId}`;
        this.#ids.add(primary);
      }
      const authored = handle.getAttribute("aria-controls");
      if (!authored || authored === this.#controls.get(handle)) {
        this.#controls.set(handle, primary.id);
        set("aria-controls", primary.id);
      }
      if (!measured || measured.available <= 0) continue;
      const { panels, models, available } = measured;
      const [before, after] = beside.map((panel) => panels.indexOf(panel));
      const at = panels.indexOf(primary);
      const percent = (size: number) => String(Math.round((size / available) * 100));
      const outward = at === before ? FAR : -FAR;
      set("aria-valuenow", percent(models[at].size));
      set("aria-valuemin", percent(moveHandle(models, before, after, -outward)[at]));
      set("aria-valuemax", percent(moveHandle(models, before, after, outward)[at]));
    }
  }

  #onResize(entries: readonly ResizeObserverEntry[]): void {
    const hasSize = this.#available() > 0;
    const sizes = entries
      .map(({ target }) => target as HTMLElement)
      .filter((target) => this.#observed.has(target))
      .map((panel) => [panel, isShown(panel) ? this.#pixels(panel) : 0] as const);
    for (const [panel, size] of sizes) {
      write(panel, "--ui-resizable-size", `${Number(size.toFixed(2))}px`);
    }
    if (hasSize && !this.#measured) {
      this.#measured = true;
      this.#refresh();
      this.#publish();
      return;
    }
    if (this.getAttribute("data-resizable-publish") === "live") this.#publish();
    // a display utility or a breakpoint brought a panel in or took it out
    const shown = this.#panels().filter(isShown);
    if (shown.length !== this.#shown.length || shown.some((p, i) => p !== this.#shown[i])) {
      this.#refresh();
    }
    if (this.#drag || this.#keyed || hasState(this, "settling")) return;
    window.clearTimeout(this.#idle);
    this.#idle = window.setTimeout(() => {
      this.#describe();
      this.#publish();
    }, IDLE_MS);
  }

  #onMutations(records: readonly MutationRecord[]): void {
    const added = records
      .flatMap((record) => [...record.addedNodes])
      .filter((node): node is HTMLElement => this.#panels().includes(node as HTMLElement));
    for (const panel of added) keepInlineStyle(panel);
    this.#restore(added);
    this.#refresh();
  }

  /** `--ui-resizable-<panel id>-size` on the group. Inherited, so not while a drag is on. */
  #publish(): void {
    const names = new Set<string>();
    if (this.#measured && this.getAttribute("data-resizable-publish") !== "off") {
      for (const panel of this.#panels()) {
        const id = this.#idOf(panel);
        if (!id) continue;
        const name = `--ui-resizable-${id}-size`;
        const size = isShown(panel) ? this.#pixels(panel) : 0;
        names.add(name);
        write(this, name, `${Number(size.toFixed(2))}px`);
      }
    }
    for (const name of this.#published) if (!names.has(name)) this.style.removeProperty(name);
    this.#published = names;
  }

  // --- Saving ---

  /** Where the group saves; null when it doesn't. */
  get #store(): { read(): string | null; write(text: string): void } | null {
    const id = this.getAttribute("data-resizable-persist");
    if (!id) return null;
    if (this.getAttribute("data-resizable-persist-storage") === "cookie") {
      const name = layoutCookieName(id);
      return {
        read() {
          const pair = document.cookie.split("; ").find((entry) => entry.startsWith(`${name}=`));
          return pair ? decodeURIComponent(pair.slice(name.length + 1)) : null;
        },
        write(text) {
          document.cookie = `${name}=${encodeURIComponent(text)}; path=/; max-age=31536000; SameSite=Lax`;
        },
      };
    }
    const key = `zazz:resizable:${id}`;
    return {
      read: () => localStorage.getItem(key),
      write: (text) => localStorage.setItem(key, text),
    };
  }

  #load(): ResizableLayout | null {
    try {
      return parseLayout(this.#store?.read());
    } catch {
      return null; // storage is blocked, or the cookie isn't ours
    }
  }

  #keep(layout: ResizableLayout): void {
    try {
      this.#store?.write(serializeLayout(layout));
    } catch {
      // storage is blocked or full: the sizes last as long as the page
    }
  }

  /** Saves the sizes a person set. A panel that isn't in the group keeps the entry it had. */
  #save(): void {
    if (!this.hasAttribute("data-resizable-persist")) return;
    const layout = this.#load() ?? { v: 1, sizes: {}, collapsed: {} };
    for (const panel of this.#panels()) {
      const id = this.#idOf(panel);
      if (!id || !isShown(panel)) continue;
      const [basis, grow] = inlineOf(panel);
      const size = basis || (grow && Number(grow));
      if (isSize(size)) layout.sizes[id] = size;
      else delete layout.sizes[id];
      if (isOn(panel, "collapsible")) layout.collapsed[id] = isOn(panel, "collapsed");
      else delete layout.collapsed[id];
    }
    this.#keep(layout);
  }

  #forget(panels: readonly HTMLElement[]): void {
    const layout = this.#load();
    if (!layout) return;
    for (const panel of panels) {
      delete layout.sizes[panel.id];
      delete layout.collapsed[panel.id];
    }
    this.#keep(layout);
  }

  /** Puts back what was saved. The head script or a server may have done it already. */
  #restore(panels: readonly HTMLElement[]): void {
    const layout = panels.length > 0 ? this.#load() : null;
    if (!layout) return;
    const now = this.getLayout();
    for (const panel of panels) this.#applySaved(panel, layout, now);
  }

  /** A saved size is only used where the panel is still the same kind, a share or not, as `now`. */
  #applySaved(panel: HTMLElement, layout: ResizableLayout, now: ResizableLayout): void {
    const id = this.#idOf(panel);
    if (!id) return;
    if (Object.hasOwn(layout.sizes, id) && isSize(layout.sizes[id])) {
      const size = layout.sizes[id];
      const shares = typeof now.sizes[id] === "number";
      if (shares === /[%x]$/.test(String(size))) writeInline(panel, ["", ""]);
      else writeSize(panel, size);
    }
    if (Object.hasOwn(layout.collapsed, id) && isOn(panel, "collapsible")) {
      if (layout.collapsed[id]) panel.setAttribute(COLLAPSED, "true");
      else panel.removeAttribute(COLLAPSED);
    }
  }
}

defineZazzElement("ui-resizable", UiResizable);

export { UiResizable, onGroupReady };
export type { ResizableDetail, ResizableLayout, ResizableSize };
