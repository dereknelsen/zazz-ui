"use strict";

/**
 * @fileoverview The resizable group's arithmetic and its saved format, with no DOM.
 * @description `resizable.ts` measures the panels, calls `moveHandle()`, and writes the result
 * back as `toFlex()` gives it. A server imports the same file to read the cookie and paint the
 * saved sizes: `parseLayout()` checks the text, `layoutStyle()` turns one panel's entry into a
 * declaration that is safe to print in a `style` attribute.
 *
 * @example
 * import { layoutCookieName, layoutStyle, parseLayout } from "@zazz-ui/core/primitives/resizable/resizable-layout.js";
 * const layout = parseLayout(decodeURIComponent(cookies.get(layoutCookieName("workspace")) ?? ""));
 * const style = `--flex: 0 1 16rem; ${layoutStyle(layout, "workspace-files")}`;
 */

// --- Types ---

/** What a panel remembers: `"312px"`, `"24%"`, or a share. */
type ResizableSize = string | number;

/** The sizes and collapsed states of a group's panels, by panel id. */
interface ResizableLayout {
  /** The version of the format. */
  v: 1;
  sizes: Record<string, ResizableSize>;
  collapsed: Record<string, boolean>;
}

/** What the group's events carry in `detail`. */
interface ResizableDetail {
  /** Every panel's size in its own unit, and which are collapsed. */
  layout: ResizableLayout;
  /** The rendered sizes in px, by panel id. */
  pixels: Record<string, number>;
  /** The handle that was moved; null for a command or a method. */
  handle: HTMLElement | null;
}

/** One panel, measured. Sizes are in px, and `collapsed` is the collapsed size. */
interface PanelModel {
  size: number;
  min: number;
  max: number;
  collapsed: number;
  collapsible: boolean;
  disabled: boolean;
  unit: "px" | "%" | "share";
  /** The panel's `flex-grow`, when its unit is `share`. */
  weight: number;
}

// --- Moving a handle ---

/** Px under which two sizes are the same. */
const EPS = 0.01;

/** Whether a panel is at its collapsed size. */
function isShut(panel: PanelModel): boolean {
  return panel.collapsible && panel.size < panel.min - EPS;
}

/** The size a shrinking panel takes when asked for `target`. */
function settle(panel: PanelModel, target: number, collapse: boolean): number {
  if (panel.disabled) return panel.size;
  if (panel.collapsible && target < panel.min) {
    const middle = panel.collapsed + (panel.min - panel.collapsed) / 2;
    if (collapse && target < middle) return panel.collapsed;
    return panel.size < panel.min ? panel.collapsed : panel.min;
  }
  return Math.min(panel.max, Math.max(panel.min, target));
}

/** One try at moving `want` px from `shrink` to `grow` (nearest first); null when it doesn't fit. */
function attempt(
  panels: readonly PanelModel[],
  grow: readonly number[],
  shrink: readonly number[],
  want: number,
  collapse: boolean,
): number[] | null {
  const next = panels.map((panel) => panel.size);
  const nearest = panels[grow[0]];
  // a collapsed panel opens at its minimum, so it needs that much at once
  let gap = 0;
  if (!nearest.disabled && isShut(nearest)) {
    gap = nearest.min - nearest.size;
    if (want < gap / 2) return next;
    want = Math.max(want, gap);
  }
  const room = (index: number) => {
    const panel = panels[index];
    if (panel.disabled || (index !== grow[0] && isShut(panel))) return 0;
    return Math.max(0, panel.max - panel.size);
  };
  want = Math.min(
    want,
    grow.reduce((sum, index) => sum + room(index), 0),
  );
  if (want < gap - EPS) return null;

  let freed = 0;
  for (const index of shrink) {
    if (freed >= want - EPS) break;
    const { size } = panels[index];
    next[index] = Math.min(size, settle(panels[index], size - (want - freed), collapse));
    freed += size - next[index];
  }
  if (freed < gap - EPS) return null;
  for (const index of grow) {
    const take = Math.min(freed, room(index));
    next[index] += take;
    freed -= take;
  }
  return freed > EPS ? null : next;
}

/**
 * @description Moves the line between two panels. One side grows and the other shrinks, nearest
 * panel first: a panel at its minimum pushes the next one, a collapsible one asked to go below
 * the middle of its collapsed and minimum sizes collapses, and disabled ones are passed over.
 * Always call it with the sizes from the start of a drag and the whole distance, so dragging
 * back restores what was pushed.
 *
 * @param panels - The panels, in order.
 * @param before - Index of the panel before the handle.
 * @param after - Index of the panel after it.
 * @param delta - Px toward the end; negative moves toward the start.
 * @returns The new sizes in px. They total what they did before.
 */
function moveHandle(
  panels: readonly PanelModel[],
  before: number,
  after: number,
  delta: number,
): number[] {
  const start = panels.map((panel) => panel.size);
  if (Math.abs(delta) < EPS) return start;
  const left = Array.from({ length: before + 1 }, (_, index) => before - index);
  const right = Array.from({ length: panels.length - after }, (_, index) => after + index);
  const [grow, shrink] = delta > 0 ? [left, right] : [right, left];
  const want = Math.abs(delta);
  return (
    attempt(panels, grow, shrink, want, true) ?? attempt(panels, grow, shrink, want, false) ?? start
  );
}

/**
 * @description The sizes that put one panel on the nearest of its stops that the handle can
 * reach. Stops outside the panel's minimum and maximum never are.
 *
 * @param panels - The panels, in order.
 * @param before - Index of the panel before the handle.
 * @param after - Index of the panel after it.
 * @param index - Which of the two has the stops.
 * @param stops - Its stops in px.
 * @returns The new sizes in px, or the current ones when no stop can be reached.
 */
function snapHandle(
  panels: readonly PanelModel[],
  before: number,
  after: number,
  index: number,
  stops: readonly number[],
): number[] {
  const from = panels[index].size;
  const sign = index === before ? 1 : -1;
  let best: number[] | null = null;
  for (const stop of stops) {
    const next = moveHandle(panels, before, after, (stop - from) * sign);
    if (Math.abs(next[index] - stop) > EPS) continue;
    if (!best || Math.abs(stop - from) < Math.abs(best[index] - from)) best = next;
  }
  return best ?? panels.map((panel) => panel.size);
}

const round = (value: number, places: number) => Number(value.toFixed(places));

/**
 * @description Sizes in px as each panel's own unit: a length, a percentage of the group, or a
 * share. The shares keep their total, so a panel that joins later with `--flex: 1` still gets a
 * fair part.
 *
 * @param panels - The panels, in order.
 * @param sizes - Their new sizes in px.
 * @param available - The group's inner size in px.
 * @returns `flex-basis` strings and `flex-grow` numbers.
 */
function toFlex(
  panels: readonly PanelModel[],
  sizes: readonly number[],
  available: number,
): ResizableSize[] {
  let shared = 0;
  let weight = 0;
  panels.forEach((panel, index) => {
    if (panel.unit !== "share") return;
    shared += sizes[index];
    weight += panel.weight;
  });
  return panels.map((panel, index) => {
    if (panel.unit === "px") return `${round(sizes[index], 2)}px`;
    if (panel.unit === "%") return `${round((sizes[index] / available) * 100, 4)}%`;
    return shared > 0 ? round((sizes[index] / shared) * weight, 5) : panel.weight;
  });
}

// --- The saved format ---

const SIZE = /^\d+(\.\d+)?(px|%)?$/;

/** Whether a stored value is a size this file could have written. */
function isSize(value: unknown): value is ResizableSize {
  return (
    (typeof value === "string" || typeof value === "number") &&
    SIZE.test(String(value)) &&
    Number.parseFloat(String(value)) > 0
  );
}

/** `null` unless `value` is a plain object. */
function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * @description Reads a saved layout. The text is user input (a cookie, local storage), so
 * another version, broken JSON, and any value that isn't a positive number, px, or % are dropped.
 *
 * @param text - The stored text, already URI-decoded.
 * @returns The layout, or null when there is none to use.
 */
function parseLayout(text: string | null | undefined): ResizableLayout | null {
  if (!text) return null;
  let data: Record<string, unknown> | null;
  try {
    data = record(JSON.parse(text));
  } catch {
    return null;
  }
  if (data?.v !== 1) return null;
  const sizes = Object.entries(record(data.sizes) ?? {}).filter(([, size]) => isSize(size));
  const collapsed = Object.entries(record(data.collapsed) ?? {}).filter(
    ([, value]) => typeof value === "boolean",
  );
  return {
    v: 1,
    sizes: Object.fromEntries(sizes) as Record<string, ResizableSize>,
    collapsed: Object.fromEntries(collapsed) as Record<string, boolean>,
  };
}

/** @description A layout as the text `parseLayout()` reads. */
function serializeLayout(layout: ResizableLayout): string {
  return JSON.stringify(layout);
}

/** @description The cookie a group saves under with `data-resizable-persist-storage="cookie"`. */
function layoutCookieName(id: string): string {
  return `zazz-resizable-${id}`;
}

/**
 * @description One panel's saved size as a declaration, for a server to append to the panel's
 * `style` after its utilities. Anything but a size comes back empty.
 *
 * @param layout - What `parseLayout()` returned.
 * @param panelId - The panel's id.
 * @returns `flex-basis: 312px`, `flex-grow: 1.3`, or `""`.
 */
function layoutStyle(layout: ResizableLayout | null, panelId: string): string {
  const sizes = layout?.sizes;
  const size = sizes && Object.hasOwn(sizes, panelId) ? sizes[panelId] : null;
  if (!isSize(size)) return "";
  return `${/[%x]$/.test(String(size)) ? "flex-basis" : "flex-grow"}: ${size}`;
}

export {
  EPS,
  isShut,
  isSize,
  layoutCookieName,
  layoutStyle,
  moveHandle,
  parseLayout,
  serializeLayout,
  snapHandle,
  toFlex,
};
export type { PanelModel, ResizableDetail, ResizableLayout, ResizableSize };
