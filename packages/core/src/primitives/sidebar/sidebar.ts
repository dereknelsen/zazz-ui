"use strict";

/**
 * @fileoverview One trigger for the column and the sheet, and the icon rail's tooltip and keys.
 * @description The sidebar (`[data-ui~="sidebar"]` in a `<ui-resizable data-ui="sidebar-layout">`)
 * is a column where there is room and a popover below the layout's breakpoint. CSS decides which,
 * in `--ui-sidebar-mode`; this script reads that and never a width of its own. Without it the
 * column shows and the trigger opens the sheet. Outside a layout, as in a mobile menu
 * (`data-ui="sidebar mobile-menu"`), it is always a sheet. The script adds:
 *
 * - **One trigger.** You write `command="toggle-popover"`. In the column the script makes it
 *   `--resizable-toggle`, so `<ui-resizable>` collapses the column, saves that, and keeps
 *   `aria-expanded` right.
 * - **The sheet.** Opening focuses the sidebar and makes everything outside it `inert`. Escape, a
 *   tap outside, the close button, the trigger, or a click on a link closes it, and focus goes
 *   back to the trigger.
 * - **The rail** (`data-sidebar-collapse="icon"`, collapsed). A tooltip shows each row's label. A
 *   click, Enter, Space, or the arrow that opens a branch expands the sidebar with the branch
 *   open. `*` expands it with every branch beside the row's own open. The arrow that closes one
 *   does nothing, because every branch looks closed. The tree's other keys work as they do
 *   everywhere (`primitives/tree/tree.ts`).
 * - **A shortcut**, only where `data-sidebar-hotkey="mod+b"` asks for one. It leaves
 *   `contenteditable` alone, where the same keys format text (`behaviors/hotkeys.ts`).
 *
 * It has no events of its own: `zazz:resizable-change` on the layout reports the column, and the
 * native `beforetoggle` and `toggle` on the sidebar report the sheet.
 *
 * @example
 * <ui-resizable data-ui="sidebar-layout" data-resizable-publish="off">
 *   <aside id="app-sidebar" data-ui="sidebar" data-resizable-slot="panel"
 *     data-resizable-collapsible="true" popover="auto" aria-label="Sidebar">…</aside>
 *   <div data-resizable-slot="handle" role="separator" aria-label="Sidebar"></div>
 *   <main data-resizable-slot="panel">
 *     <button data-ui="button" type="button" commandfor="app-sidebar" command="toggle-popover">
 *       Sidebar
 *     </button>
 *   </main>
 * </ui-resizable>
 */

import { registerRefresh } from "../../base/zazz-element.ts";
import {
  isApplePlatform,
  isBareKey,
  isEditableTarget,
  matchesHotkey,
  parseHotkey,
} from "../../behaviors/hotkeys.ts";
import { onGroupReady, UiResizable } from "../resizable/resizable.ts";

const SIDEBAR = '[data-ui~="sidebar"]';
const LAYOUT = '[data-ui~="sidebar-layout"]';
const ITEM = '[data-tree-slot~="item"]';
const CURRENT = '[aria-current]:not([aria-current="false"])';
const LABEL = '[data-tree-slot~="label"], [data-sidebar-slot~="label"]';

/** How the trigger is written, and what it is while the sidebar is a column. */
const TOGGLE_SHEET = "toggle-popover";
const TOGGLE_COLUMN = "--resizable-toggle";

/** Whether the sidebar is beside the page or opens over it. */
type SidebarMode = "column" | "sheet";

interface CommandEvent extends Event {
  readonly command: string;
  readonly source: Element | null;
}

// --- State ---

/**
 * @description Whether a sidebar is a column or a sheet now. It reads `--ui-sidebar-mode`, so the
 * script and the stylesheet can't disagree.
 *
 * @param sidebar - The `[data-ui~="sidebar"]` element.
 * @returns The mode.
 */
function sidebarMode(sidebar: HTMLElement): SidebarMode {
  // asked of the layout: Safari can leave an open popover with the mode from before a resize
  const source = sidebar.closest(LAYOUT) ?? sidebar;
  const mode = getComputedStyle(source).getPropertyValue("--ui-sidebar-mode").trim();
  return mode === "sheet" ? "sheet" : "column";
}

const isOpen = (sidebar: Element) => sidebar.matches(":popover-open");
const isCollapsible = (sidebar: Element) =>
  sidebar.getAttribute("data-resizable-collapsible") === "true";
const isCollapsed = (sidebar: Element) =>
  isCollapsible(sidebar) && sidebar.getAttribute("data-resizable-collapsed") === "true";
const isRail = (sidebar: HTMLElement) =>
  sidebar.getAttribute("data-sidebar-collapse") === "icon" &&
  isCollapsed(sidebar) &&
  sidebarMode(sidebar) === "column";

/** @description The sidebar an element is in, or null for what is in a popover inside one. */
function sidebarOf(node: Element): HTMLElement | null {
  const layer = node.closest<HTMLElement>("[popover]");
  return layer?.matches(SIDEBAR) ? layer : null;
}

function groupOf(sidebar: HTMLElement): UiResizable | null {
  const group = sidebar.parentElement;
  return group instanceof UiResizable ? group : null;
}

function sidebarsIn(scope: ParentNode): HTMLElement[] {
  return [...scope.querySelectorAll<HTMLElement>(SIDEBAR)];
}

/** @description Collapses or expands the column. */
function setCollapsed(sidebar: HTMLElement, collapsed: boolean): void {
  hideTip();
  if (collapsed) groupOf(sidebar)?.collapse(sidebar);
  else groupOf(sidebar)?.expand(sidebar);
}

/**
 * @description Does what the trigger does: collapses or expands the column, or opens or closes the
 * sheet.
 *
 * @param sidebar - The `[data-ui~="sidebar"]` element.
 */
function toggleSidebar(sidebar: HTMLElement): void {
  if (sidebarMode(sidebar) === "column") {
    setCollapsed(sidebar, !isCollapsed(sidebar));
    return;
  }
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && !sidebar.contains(active)) {
    openers.set(sidebar, active);
  }
  sidebar.togglePopover();
}

// --- The trigger ---

function triggersOf(sidebar: Element): HTMLElement[] {
  if (!sidebar.id) return [];
  return [
    ...document.querySelectorAll<HTMLElement>(
      `[commandfor="${CSS.escape(sidebar.id)}"]:is([command="${TOGGLE_SHEET}"], [command="${TOGGLE_COLUMN}"])`,
    ),
  ];
}

/** @description Writes an attribute, or removes it for null, only when that changes something. */
function write(element: Element, name: string, value: string | null): void {
  if (element.getAttribute(name) === value) return;
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

/**
 * @description Points the triggers at what they toggle now. A `toggle-popover` button that is
 * canceled in the column would look right, but Chromium reports such a button from its popover and
 * ignores `aria-expanded`: "collapsed", beside an open column.
 */
function syncTriggers(sidebar: HTMLElement): void {
  const sheet = sidebarMode(sidebar) === "sheet";
  const column = !sheet && isCollapsible(sidebar);
  const expanded = sheet ? isOpen(sidebar) : column ? !isCollapsed(sidebar) : null;
  const shortcut = shortcutOf(sidebar.getAttribute("data-sidebar-hotkey"));
  for (const trigger of triggersOf(sidebar)) {
    write(trigger, "command", column ? TOGGLE_COLUMN : TOGGLE_SHEET);
    write(trigger, "aria-expanded", expanded === null ? null : String(expanded));
    if (shortcut) write(trigger, "aria-keyshortcuts", shortcut);
  }
}

/** The button that opened each sheet. Safari doesn't focus one on click. */
const openers = new WeakMap<Element, HTMLElement>();

/** The press the invokers polyfill may deliver a second time. */
let handled: Element | null = null;

function onCommand(event: Event): void {
  const { target } = event;
  if (!(target instanceof HTMLElement) || !target.matches(SIDEBAR)) return;
  const { command, source } = event as CommandEvent;
  hideTip();
  if (command !== TOGGLE_SHEET && command !== "show-popover") return;
  if (source instanceof HTMLElement) openers.set(target, source);
  if (command !== TOGGLE_SHEET || sidebarMode(target) === "sheet") return;
  // a trigger that is new, or that a framework has written again
  event.preventDefault();
  if (source && handled === source) return;
  handled = source;
  window.setTimeout(() => (handled = null), 0);
  watch(target.parentElement);
  setCollapsed(target, !isCollapsed(target));
  syncTriggers(target);
}

// --- The sheet ---

/** What each open sheet made inert, and the observer that lets go if the sheet is removed. */
const holds = new WeakMap<Element, { made: HTMLElement[]; removed: MutationObserver }>();

/** @description Makes everything outside the sheet inert, as a modal dialog would. */
function hold(sidebar: HTMLElement): void {
  release(sidebar);
  const made: HTMLElement[] = [];
  let node: Element = sidebar;
  while (node.parentElement && node !== document.body) {
    for (const sibling of node.parentElement.children) {
      if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert) continue;
      if (/^(?:SCRIPT|STYLE|TEMPLATE|LINK)$/.test(sibling.tagName)) continue;
      sibling.inert = true;
      made.push(sibling);
    }
    node = node.parentElement;
  }
  // a popover that is removed fires nothing
  const removed = new MutationObserver(() => {
    if (!isOpen(sidebar)) release(sidebar);
  });
  removed.observe(document, { childList: true, subtree: true });
  holds.set(sidebar, { made, removed });
}

function release(sidebar: Element): void {
  const held = holds.get(sidebar);
  if (!held) return;
  holds.delete(sidebar);
  held.removed.disconnect();
  for (const element of held.made) element.inert = false;
}

/** @description Focuses the button that opened the sheet, or another that shows. */
function focusTrigger(sidebar: HTMLElement): void {
  const opener = openers.get(sidebar);
  const others = document.querySelectorAll<HTMLElement>(
    `:is([commandfor="${CSS.escape(sidebar.id)}"], [popovertarget="${CSS.escape(sidebar.id)}"])`,
  );
  const target = [opener, ...others].find(
    (button) => button?.isConnected && !sidebar.contains(button) && button.checkVisibility(),
  );
  target?.focus({ preventScroll: true });
}

function onBeforeToggle(event: Event): void {
  const { target } = event;
  if (!(target instanceof HTMLElement) || !target.matches(SIDEBAR)) return;
  const { newState, source } = event as ToggleEvent & { readonly source?: Element | null };
  if (newState === "closed") release(target);
  // the column is never lifted off the page
  else if (sidebarMode(target) === "column") event.preventDefault();
  // a `popovertarget` button sends no command
  else if (source instanceof HTMLElement) openers.set(target, source);
}

function onToggle(event: Event): void {
  const { target } = event;
  if (!(target instanceof HTMLElement) || !target.matches(SIDEBAR)) return;
  if (isOpen(target)) {
    hold(target);
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    // unless something in it asked for focus
    if (!target.contains(document.activeElement)) target.focus({ preventScroll: true });
    target.querySelector(CURRENT)?.scrollIntoView({ block: "nearest" });
  } else {
    const { activeElement } = document;
    // the browser leaves focus alone after a tap outside
    const inside = target.contains(activeElement) && !shows(target);
    if (inside || !activeElement || activeElement === document.body) focusTrigger(target);
  }
  syncTriggers(target);
}

/** @description Whether what is in the sidebar can be reached: it is a column that isn't collapsed to nothing. */
function shows(sidebar: HTMLElement): boolean {
  return sidebarMode(sidebar) === "column" && (!isCollapsed(sidebar) || isRail(sidebar));
}

// --- The rail ---

/**
 * @description Expands the sidebar when a branch in the rail is pressed. Enter and Space on a
 * summary arrive here too, as the browser's click.
 */
function onClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;

  const plain = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  const sheet = event.target.closest("a[href]")?.closest<HTMLElement>(SIDEBAR);
  if (sheet && plain && isOpen(sheet)) {
    // a router may have prevented the click; the page changes all the same
    sheet.hidePopover();
    return;
  }

  const summary = event.target.closest("summary");
  const sidebar = summary && sidebarOf(summary);
  if (!sidebar || event.defaultPrevented || !isRail(sidebar)) return;
  // an open one stays open: its list only looked closed
  if ((summary.parentElement as HTMLDetailsElement).open) event.preventDefault();
  setCollapsed(sidebar, false);
}

/** @description Handles the tree keys that would open or close a branch no one can see. */
function onRailKey(event: KeyboardEvent, sidebar: HTMLElement, target: Element): void {
  const { key } = event;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const item = target.closest(ITEM);
  if (!item || isEditableTarget(target)) return;
  if (key === "*") {
    // the tree opens them, right after this
    if (item.parentElement?.querySelector(`:scope > ${ITEM} > details`)) {
      setCollapsed(sidebar, false);
    }
    return;
  }
  const branch = item.querySelector<HTMLDetailsElement>(":scope > details");
  if (!branch || event.shiftKey || (key !== "ArrowRight" && key !== "ArrowLeft")) return;
  event.preventDefault();
  if ((key === "ArrowRight") === (getComputedStyle(item).direction === "rtl")) return;
  branch.open = true;
  setCollapsed(sidebar, false);
}

// --- The rail's tooltip ---

const TIP_ANCHOR = "--_sidebar-tip";

/** How long the pointer has to get from a row to its tooltip, in milliseconds. */
const TIP_GRACE = 150;

let tip: HTMLElement | null = null;
/** The row the tooltip is for. */
let tipRow: HTMLElement | null = null;
let tipTimer = 0;

/** @description The row or button in a rail that an element is in, if its label is hidden. */
function railRowOf(node: Element): HTMLElement | null {
  const row = node.closest<HTMLElement>("a, button, summary, label");
  const sidebar = row && sidebarOf(row);
  if (!sidebar || !isRail(sidebar) || !row.querySelector(LABEL)) return null;
  // its menu is open, and says more
  const menu = (row as HTMLButtonElement).popoverTargetElement;
  return menu?.matches(":popover-open") ? null : row;
}

function showTip(row: HTMLElement): void {
  window.clearTimeout(tipTimer);
  if (tipRow === row) return;
  hideTip();
  if (!CSS.supports("position-anchor", TIP_ANCHOR)) return;
  if (!tip) {
    const wrapper = document.createElement("ui-tooltip");
    // the row already has this name
    wrapper.setAttribute("aria-hidden", "true");
    tip = document.createElement("div");
    tip.setAttribute("data-tooltip-slot", "content");
    tip.popover = "manual";
    tip.style.setProperty("position-anchor", TIP_ANCHOR);
    wrapper.append(tip);
  }
  const sidebar = sidebarOf(row)!;
  const side = sidebar.getAttribute("data-sidebar-side") === "right" ? "left" : "right";
  tip.setAttribute("data-popover-side", side);
  tip.textContent = (row.querySelector(LABEL)?.textContent ?? "").replace(/\s+/g, " ").trim();
  if (tip.parentElement!.parentElement !== sidebar) sidebar.append(tip.parentElement!);
  row.style.setProperty("anchor-name", TIP_ANCHOR);
  tipRow = row;
  tip.showPopover();
}

function hideTip(): void {
  window.clearTimeout(tipTimer);
  if (!tipRow) return;
  tipRow.style.removeProperty("anchor-name");
  tipRow = null;
  if (tip?.isConnected && tip.matches(":popover-open")) tip.hidePopover();
}

function onPointerOver(event: PointerEvent): void {
  if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
  if (tip?.contains(event.target)) {
    window.clearTimeout(tipTimer);
    return;
  }
  const row = railRowOf(event.target);
  if (row) showTip(row);
  else leaveTip();
}

/** @description The pointer is off the row: hides the tooltip, unless it gets there in time. */
function leaveTip(): void {
  if (!tipRow || tipRow.matches(":focus-visible")) return;
  window.clearTimeout(tipTimer);
  tipTimer = window.setTimeout(hideTip, TIP_GRACE);
}

function onFocusIn(event: FocusEvent): void {
  focusedIn = event.target instanceof Element ? event.target.closest(SIDEBAR) : null;
  const row = event.target instanceof Element ? railRowOf(event.target) : null;
  if (row?.matches(":focus-visible")) showTip(row);
  else hideTip();
}

// --- The shortcut ---

/** @description A hotkey spec as `aria-keyshortcuts` writes it: `mod+b` is `Meta+B` on a Mac. */
function shortcutOf(spec: string | null): string | null {
  const hotkey = spec ? parseHotkey(spec) : null;
  if (!hotkey) return null;
  const apple = isApplePlatform();
  const key = hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key;
  return [
    (hotkey.ctrl || (hotkey.mod && !apple)) && "Control",
    hotkey.alt && "Alt",
    hotkey.shift && "Shift",
    (hotkey.meta || (hotkey.mod && apple)) && "Meta",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

/** @description Toggles the sidebar whose shortcut was pressed. */
function onHotkey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.repeat) return;
  const { target } = event;
  // the same keys are bold there, and in every editor built on it
  if (target instanceof HTMLElement && target.isContentEditable) return;
  for (const sidebar of document.querySelectorAll<HTMLElement>(`${SIDEBAR}[data-sidebar-hotkey]`)) {
    const hotkey = parseHotkey(sidebar.getAttribute("data-sidebar-hotkey") ?? "");
    if (!hotkey || !matchesHotkey(event, hotkey)) continue;
    if (isBareKey(hotkey) && isEditableTarget(target)) continue;
    // under a modal dialog the sidebar is out of reach
    if (document.querySelector("dialog:modal")) return;
    if (sidebarMode(sidebar) === "column" && !isCollapsible(sidebar)) continue;
    event.preventDefault();
    toggleSidebar(sidebar);
    return;
  }
}

/** @description Runs before the tree's own listener, so the rail's keys are taken first. */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") hideTip();
  if (event.defaultPrevented || event.isComposing || !(event.target instanceof Element)) return;
  const sidebar = sidebarOf(event.target);
  if (sidebar && isRail(sidebar)) onRailKey(event, sidebar, event.target);
}

// --- Keeping up with the page ---

const layouts = new Set<Element>();
const modes = new WeakMap<Element, SidebarMode>();
/** The column focus is in, or was in when the browser hid it. */
let focusedIn: Element | null = null;
let resizes: ResizeObserver | null = null;

/** @description After a layout crossed its breakpoint: closes the sheet, or moves focus out of the column. */
function onModeChange(sidebar: HTMLElement, mode: SidebarMode): void {
  modes.set(sidebar, mode);
  hideTip();
  if (mode === "column" && isOpen(sidebar)) sidebar.hidePopover();
  // by now the browser may have dropped the focus of what it hid
  const { activeElement } = document;
  const lost = !activeElement || activeElement === document.body;
  if (mode === "sheet" && (lost ? focusedIn === sidebar : sidebar.contains(activeElement))) {
    focusTrigger(sidebar);
  }
}

/** @description Follows a layout's mode. The layout is a container's width wide, so its own tells. */
function watch(layout: Element | null): void {
  if (!layout?.matches(LAYOUT) || layouts.has(layout)) return;
  layouts.add(layout);
  resizes ??= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      for (const sidebar of sidebarsIn(target)) {
        const mode = sidebarMode(sidebar);
        if (modes.get(sidebar) === mode) continue;
        onModeChange(sidebar, mode);
        syncTriggers(sidebar);
      }
    }
  });
  resizes.observe(layout);
}

/**
 * @description Finds the layouts on the page and sets their triggers. Safe to run again.
 *
 * @param scope - Root to scan; defaults to the whole document.
 */
function initSidebars(scope: ParentNode = document): void {
  for (const layout of layouts) {
    if (layout.isConnected) continue;
    layouts.delete(layout);
    resizes?.unobserve(layout);
  }
  if (scope instanceof Element && scope.matches(LAYOUT)) watch(scope);
  for (const layout of scope.querySelectorAll(LAYOUT)) watch(layout);
  // a trigger can be new where its sidebar was carried over
  for (const sidebar of sidebarsIn(document)) {
    modes.set(sidebar, sidebarMode(sidebar));
    syncTriggers(sidebar);
  }
}

// Auto-initialize when DOM is ready (only in browser environment)
if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initSidebars());
  } else {
    initSidebars();
  }

  // these three don't bubble, hence capture
  document.addEventListener("command", onCommand, true);
  document.addEventListener("beforetoggle", onBeforeToggle, true);
  document.addEventListener("toggle", onToggle, true);

  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKeydown, true);
  document.addEventListener("keydown", onHotkey);
  document.addEventListener("pointerover", onPointerOver);
  document.documentElement.addEventListener("pointerleave", leaveTip);
  document.addEventListener("pointerdown", hideTip);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("focusout", () => {
    hideTip();
    if (focusedIn?.checkVisibility()) focusedIn = null;
  });

  registerRefresh(initSidebars);
  // markup a framework adds later
  onGroupReady((group) => {
    if (group.matches(LAYOUT)) initSidebars(group);
  });
}

export { sidebarMode, toggleSidebar };
export type { SidebarMode };
