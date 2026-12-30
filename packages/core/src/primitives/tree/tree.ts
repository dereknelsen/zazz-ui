"use strict";

/**
 * @fileoverview Keys, expand all, collapse all, and reveal for trees.
 * @description The tree (`[data-ui~="tree"]`) is a nested list of native
 * `<details>`, and works without this script: Tab reaches every row and
 * action, and Enter or Space toggles a branch. The script adds:
 *
 * - ArrowDown / ArrowUp: the next or previous visible row, stopping at the
 *   ends. Home / End: the first or last. On a radio row they move focus and
 *   leave the choice alone.
 * - Enter: checks the row's radio or checkbox, without submitting the form.
 * - ArrowRight: opens a closed branch. On an open one, or a leaf, it steps into
 *   the row's actions, then through them; an open branch with none steps to its
 *   first child row.
 * - ArrowLeft: steps back through the actions to the row; closes an open
 *   branch; otherwise moves to the parent row. Right and Left swap in RTL.
 * - Typing a name moves to the next visible row that starts with it. `*` opens
 *   every branch beside the row's own.
 * - Where rows are checkboxes: Shift with an up or down arrow moves and toggles,
 *   Shift+Space selects from the last one selected to this one, Ctrl+Shift+Home
 *   and End select to an end, and Ctrl+A (Cmd+A on Apple platforms) selects all,
 *   or clears all. They change visible, enabled checkboxes only, each with a
 *   click, so `input` and `change` fire for the ones that changed.
 * - `command="--tree-expand-all"` and `"--tree-collapse-all"` on a button with
 *   `commandfor="<tree id>"`.
 * - After an in-page navigation that keeps the tree, the branches around the
 *   new current page open. First paint is the markup's job: write `open` there.
 *
 * The keys are the ARIA tree view's, with the treegrid's step into a row's
 * controls. Space is always the browser's: it toggles a summary or a checkbox,
 * checks a radio, and presses a button. No `role="tree"` is claimed, as with the
 * menu, so every row stays a Tab stop, where people who were never told about the
 * arrows expect it.
 *
 * The listeners are delegated from the document, so a tree that arrives later
 * needs no setup. The vertical keys are the shared list navigation behavior's
 * (`behaviors/list-navigation.ts`), without its wrapping.
 *
 * @example
 * <button data-ui="button" type="button" commandfor="files" command="--tree-expand-all">Expand all</button>
 * <ul data-ui="tree" id="files" role="list" aria-label="Files">
 *   <li data-tree-slot="item">
 *     <details>
 *       <summary><svg data-tree-slot="marker">…</svg><span data-tree-slot="label">src</span></summary>
 *       <ul role="list">
 *         <li data-tree-slot="item"><a href="#"><span data-tree-slot="label">a.ts</span></a></li>
 *       </ul>
 *     </details>
 *     <div data-tree-slot="actions"><button type="button" aria-label="Rename src">…</button></div>
 *   </li>
 * </ul>
 */

import { registerRefresh } from "../../base/zazz-element.ts";
import { isApplePlatform } from "../../behaviors/hotkeys.ts";
import { isDisabledItem, listStep, type ListStep } from "../../behaviors/list-navigation.ts";

const TREE = '[data-ui~="tree"]';
const ITEM = '[data-tree-slot~="item"]';
const CURRENT = '[aria-current]:not([aria-current="false"])';

/** Controls that use these keys themselves, unless they are the row. */
const OWN_KEYS =
  'input:not([type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"])';

// --- Keys ---

/** What a key does in a tree. */
type TreeMove =
  | ListStep
  | "open"
  | "close"
  | "open-siblings"
  | "select"
  | "parent"
  | "first-child"
  | "next-action"
  | "previous-action";

/** Where the key was pressed. */
interface TreePosition {
  /** Whether the tree's writing direction is right to left. */
  rtl: boolean;
  /** The state of the row's branch; null for a leaf. */
  branch: "open" | "closed" | null;
  /** Whether focus is on one of the row's actions instead of the row. */
  onAction: boolean;
  /** Whether the row has an action to move to. */
  hasActions: boolean;
  /** Whether the row is a radio or a checkbox. */
  selects: boolean;
}

/**
 * @description Maps a key to a move, from the row or action that has focus.
 *
 * @param key - The `KeyboardEvent.key` pressed.
 * @param at - Where focus is.
 * @returns The move, or null when the tree does not use the key.
 */
function treeMove(key: string, at: TreePosition): TreeMove | null {
  const step = listStep(key);
  if (step) return step;
  if (key === "*") return at.onAction ? null : "open-siblings";
  if (key === "Enter") return at.selects && !at.onAction ? "select" : null;
  if (key !== "ArrowRight" && key !== "ArrowLeft") return null;
  const forward = (key === "ArrowRight") !== at.rtl;
  if (at.onAction) return forward ? "next-action" : "previous-action";
  if (!forward) return at.branch === "open" ? "close" : "parent";
  if (at.branch === "closed") return "open";
  return at.branch === "open" && !at.hasActions ? "first-child" : "next-action";
}

/** What a key does to the checkboxes in a tree. */
type TreeCheck =
  | "toggle-next"
  | "toggle-previous"
  | "check-range"
  | "check-to-first"
  | "check-to-last"
  | "check-all";

/**
 * @description Maps a key and its modifiers to a change to several checkboxes.
 *
 * @param press - The key press.
 * @param apple - Whether Cmd selects all, instead of Ctrl.
 * @returns The change, or null when the press is not one.
 */
function treeCheck(
  press: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
  apple: boolean,
): TreeCheck | null {
  const { key, altKey, ctrlKey, metaKey, shiftKey } = press;
  if (altKey) return null;
  if (!shiftKey) {
    const all = apple ? metaKey && !ctrlKey : ctrlKey && !metaKey;
    return all && key.toLowerCase() === "a" ? "check-all" : null;
  }
  if (metaKey) return null;
  if (ctrlKey) {
    if (key === "Home") return "check-to-first";
    return key === "End" ? "check-to-last" : null;
  }
  if (key === " ") return "check-range";
  if (key === "ArrowDown") return "toggle-next";
  return key === "ArrowUp" ? "toggle-previous" : null;
}

/**
 * @description The label that typed text goes to: the next one that starts with it, past the end
 * and round to the start. Case and accents count only where the language says they make another
 * letter.
 *
 * @param labels - The rows' labels, in order.
 * @param current - The index of the row that has focus.
 * @param typed - What was typed. One letter, repeated, goes to the next match each time; a longer
 *   text stays where it is while the current label still matches.
 * @param locale - The language of the labels. Defaults to the browser's.
 * @returns The label's index, or -1 when none matches.
 */
function typeAhead(
  labels: readonly string[],
  current: number,
  typed: string,
  locale?: string,
): number {
  const letters = Array.from(typed.normalize("NFC"));
  const same = letters.every((letter) => letter === letters[0]);
  const text = same ? (letters[0] ?? "") : letters.join("");
  if (!text) return -1;
  const { compare } = new Intl.Collator(locale, { sensitivity: "base" });
  for (let i = same ? 1 : 0; i <= labels.length; i += 1) {
    const index = (current + i) % labels.length;
    const start = (labels[index] ?? "").normalize("NFC").slice(0, text.length);
    if (start && compare(start, text) === 0) return index;
  }
  return -1;
}

// --- Parts ---

/** @description The tree an element belongs to: the nearest, so nested trees keep to themselves. */
function treeOf(node: Element): Element | null {
  return node.closest(TREE);
}

/** @description The item's branch, or null for a leaf. */
function branchOf(item: Element): HTMLDetailsElement | null {
  return item.querySelector<HTMLDetailsElement>(":scope > details");
}

/**
 * @description The element that takes focus for an item: its link or button, the input in its
 * label, or its summary. On a split row that is the link or the input, not the toggle, unless it
 * is disabled: the branch can still open.
 *
 * @param item - The tree item.
 * @returns The row's focusable element, or null for plain text.
 * @private
 */
function rowOf(item: Element): HTMLElement | null {
  const own = item.querySelector<HTMLElement>(":scope > :is(a[href], button, label)");
  const row = own instanceof HTMLLabelElement ? own.control : own;
  if (row && !isDisabledItem(row)) return row;
  return item.querySelector<HTMLElement>(":scope > details > summary") ?? row;
}

/** @description The items a user can see, in order: none in a closed branch, or hidden by the page. */
function visibleItems(tree: Element): Element[] {
  return Array.from(tree.querySelectorAll(ITEM)).filter(
    (item) =>
      treeOf(item) === tree && !item.closest("details:not([open])") && item.checkVisibility(),
  );
}

/**
 * @description The item's enabled actions that show, without the contents of a popover in the slot.
 * The tree itself can be in a popover.
 */
function actionsOf(item: Element): HTMLElement[] {
  return Array.from(
    item.querySelectorAll<HTMLElement>(
      ':scope > [data-tree-slot~="actions"] :is(a[href], button, input, select)',
    ),
  ).filter((action) => {
    const layer = action.closest("[popover]");
    return !isDisabledItem(action) && !(layer && item.contains(layer)) && action.checkVisibility();
  });
}

/**
 * @description The nearest enabled row in a direction, starting at an index.
 *
 * @param items - Items to look through.
 * @param from - The first index to try.
 * @param by - 1 for down, -1 for up.
 * @returns The row's focusable element, or null past the end.
 * @private
 */
function rowFrom(items: readonly Element[], from: number, by: 1 | -1): HTMLElement | null {
  for (let i = from; i >= 0 && i < items.length; i += by) {
    const row = rowOf(items[i]!);
    if (row && !isDisabledItem(row)) return row;
  }
  return null;
}

/** @description The item's text, as type-ahead reads it. */
function labelOf(item: Element): string {
  const row =
    item.querySelector(":scope > :is(a, button, label)") ??
    item.querySelector(":scope > details > summary");
  const label = row?.querySelector('[data-tree-slot~="label"]') ?? row;
  return (label?.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** @description The item's checkbox, where that is what its row is, and it can change. */
function checkboxOf(item: Element): HTMLInputElement | null {
  const row = rowOf(item);
  const checkbox = row instanceof HTMLInputElement && row.type === "checkbox" ? row : null;
  return checkbox && !isDisabledItem(checkbox) ? checkbox : null;
}

// --- Keyboard ---

/**
 * @description The element a move lands on, or null when there is nowhere to go.
 *
 * @param move - The move, other than opening or closing.
 * @param tree - The tree.
 * @param item - The item focus is in.
 * @param target - The focused element.
 * @returns The element to focus.
 * @private
 */
function destination(
  move: Exclude<TreeMove, "open" | "open-siblings" | "close" | "select">,
  tree: Element,
  item: Element,
  target: Element,
): HTMLElement | null {
  if (move === "next-action" || move === "previous-action") {
    const actions = actionsOf(item);
    const index = actions.findIndex((action) => action === target);
    if (move === "next-action") return actions[index + 1] ?? null;
    return actions[index - 1] ?? rowOf(item);
  }
  if (move === "parent") {
    const parent = item.parentElement?.closest(ITEM);
    return parent && treeOf(parent) === tree ? rowOf(parent) : null;
  }
  const items = visibleItems(tree);
  if (move === "first-child") {
    return rowFrom(
      items.filter((child) => child.parentElement?.closest(ITEM) === item),
      0,
      1,
    );
  }
  if (move === "first") return rowFrom(items, 0, 1);
  if (move === "last") return rowFrom(items, items.length - 1, -1);
  const index = items.indexOf(item);
  return move === "next" ? rowFrom(items, index + 1, 1) : rowFrom(items, index - 1, -1);
}

/** The checkbox last selected in each tree: where Shift+Space starts. */
const lastChecked = new WeakMap<Element, HTMLInputElement>();

/** @description Notes a row's checkbox as the last one selected in its tree. */
function onChange(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.checked) return;
  const item = input.closest(ITEM);
  const tree = item && treeOf(item);
  if (tree && checkboxOf(item) === input) lastChecked.set(tree, input);
}

/** @description Checks or clears checkboxes as a user would, leaving those already right. */
function setChecked(checkboxes: readonly (HTMLInputElement | null)[], checked: boolean): void {
  for (const checkbox of checkboxes) if (checkbox && checkbox.checked !== checked) checkbox.click();
}

/**
 * @description Changes several checkboxes in a tree, among those a user can see.
 *
 * @param move - What to change.
 * @param tree - The tree.
 * @param item - The item focus is in.
 * @param repeat - Whether the key is being held.
 * @returns Whether the tree uses the key: false where there is no checkbox to change.
 * @private
 */
function check(move: TreeCheck, tree: Element, item: Element, repeat: boolean): boolean {
  const items = visibleItems(tree);
  const checkboxes = items.map(checkboxOf);
  const at = items.indexOf(item);
  if (at < 0 || !checkboxes.some(Boolean)) return false;

  if (move === "toggle-next" || move === "toggle-previous") {
    const others =
      move === "toggle-next" ? checkboxes.slice(at + 1) : checkboxes.slice(0, at).reverse();
    const next = others.find(Boolean);
    next?.focus();
    next?.click();
    return true;
  }
  if (move === "check-all") {
    // held, it would select and clear in turn
    if (!repeat)
      setChecked(
        checkboxes,
        checkboxes.some((checkbox) => checkbox?.checked === false),
      );
    return true;
  }

  const here = checkboxes[at];
  let from = at;
  let to = at;
  if (move === "check-to-first") from = 0;
  else if (move === "check-to-last") to = items.length - 1;
  else {
    // elsewhere Space is the row's own, with Shift or without
    if (!here) return false;
    const last = lastChecked.get(tree);
    const start = last?.checked ? checkboxes.indexOf(last) : -1;
    if (start >= 0) [from, to] = start < at ? [start, at] : [at, start];
  }
  setChecked(checkboxes.slice(from, to + 1), true);
  if (here?.checked) lastChecked.set(tree, here);
  return true;
}

/** How long typed characters keep adding to one text, in milliseconds. */
const TYPING = 1000;

/** What is being typed, and the row it has reached. */
let typing: { text: string; row: Element; time: number } | null = null;

/**
 * @description Adds a character to what is being typed and focuses the row it leads to.
 *
 * @param event - The key press.
 * @param tree - The tree.
 * @param item - The item focus is in.
 * @param target - The focused element.
 * @private
 */
function onType(event: KeyboardEvent, tree: Element, item: Element, target: Element): void {
  const going =
    typing && typing.row === target && event.timeStamp - typing.time < TYPING ? typing.text : "";
  // a held key types its letter once, so it doesn't race through the matches
  const text = event.repeat ? going : going + event.key;
  typing = { text, row: target, time: event.timeStamp };
  if (event.repeat) {
    if (going) event.preventDefault();
    return;
  }
  const items = visibleItems(tree).filter((other) => {
    const row = rowOf(other);
    return other === item || (row !== null && !isDisabledItem(row));
  });
  const lang = tree.closest("[lang]")?.getAttribute("lang") || undefined;
  let index: number;
  const labels = items.map(labelOf);
  try {
    index = typeAhead(labels, items.indexOf(item), text, lang);
  } catch {
    // a lang that is not a language tag
    index = typeAhead(labels, items.indexOf(item), text);
  }
  if (index < 0) return;
  event.preventDefault();
  // from a split row's marker, its own row is not a move
  if (items[index] === item) return;
  const row = rowOf(items[index]!);
  row?.focus();
  if (row) typing.row = row;
}

/** @description Opens the closed branches at an item's level, its own included. */
function openSiblings(item: Element): void {
  for (const sibling of item.parentElement?.children ?? []) {
    const branch = sibling.matches(ITEM) ? branchOf(sibling) : null;
    if (branch && !branch.name) branch.open = true;
  }
}

/** @description Routes a key press in any tree. */
function onKeydown(event: KeyboardEvent): void {
  // a menu in the actions slot has already used its own arrows
  if (event.defaultPrevented || event.isComposing) return;
  const { altKey, ctrlKey, key, metaKey, repeat, shiftKey, target } = event;
  if (!(target instanceof Element)) return;
  const item = target.closest(ITEM);
  const tree = item && treeOf(item);
  if (!tree || treeOf(target) !== tree) return;
  const layer = target.closest("[popover], dialog");
  if (layer && tree.contains(layer)) return;

  const branch = branchOf(item);
  const row = rowOf(item);
  const input = target instanceof HTMLInputElement && target === row ? target : null;
  const radio = input?.type === "radio";
  if (!radio && target.matches(OWN_KEYS)) return;
  // a split row's marker is part of the row
  const onRow = target === row || (branch !== null && target.parentElement === branch);
  const apple = isApplePlatform();
  // the browser's own arrows would check another radio, with a modifier too, and even where there is
  // nowhere to go; Alt, or Cmd on Apple platforms, with a side arrow is the browser's Back
  const back = (apple ? metaKey : altKey) && (key === "ArrowLeft" || key === "ArrowRight");
  if (radio && key.startsWith("Arrow") && !back) event.preventDefault();

  if (onRow && !radio) {
    const change = treeCheck(event, apple);
    if (change && check(change, tree, item, repeat)) {
      event.preventDefault();
      return;
    }
  }
  if (altKey || ctrlKey || metaKey) return;
  if (key === " ") typing = null;
  else if (onRow && key !== "*" && Array.from(key).length === 1) {
    onType(event, tree, item, target);
    return;
  }
  // most layouts type * with Shift
  if (key === "*" ? !onRow : shiftKey) return;

  const move = treeMove(key, {
    rtl: getComputedStyle(tree).direction === "rtl",
    branch: branch && (branch.open ? "open" : "closed"),
    onAction: target.closest('[data-tree-slot~="actions"]') !== null,
    hasActions: actionsOf(item).length > 0,
    selects: input !== null && (radio || input.type === "checkbox"),
  });
  if (!move) return;

  if (move === "select") {
    event.preventDefault();
    if (!repeat) input?.click();
    return;
  }
  if (move === "open-siblings") {
    event.preventDefault();
    openSiblings(item);
    return;
  }
  if (move === "open" || move === "close") {
    if (!branch) return;
    event.preventDefault();
    branch.open = move === "open";
    return;
  }
  const next = destination(move, tree, item, target);
  if (!next || next === target) return;
  event.preventDefault();
  next.focus();
}

// --- Expand, collapse, reveal ---

/** @description The tree's branches, without a nested tree's. */
function branchesOf(tree: Element): HTMLDetailsElement[] {
  return Array.from(tree.querySelectorAll<HTMLDetailsElement>(`${ITEM} > details`)).filter(
    (branch) => treeOf(branch) === tree,
  );
}

/**
 * @description Opens the closed branches around a node, inside its tree.
 *
 * @param node - An item, or something in its row.
 * @returns The branches it opened, innermost first.
 * @private
 */
function openAround(node: Element): HTMLDetailsElement[] {
  const opened: HTMLDetailsElement[] = [];
  const tree = treeOf(node);
  let branch = node.parentElement?.closest("details");
  while (branch && tree?.contains(branch)) {
    if (!branch.open) {
      branch.open = true;
      opened.push(branch);
    }
    branch = branch.parentElement?.closest("details");
  }
  return opened;
}

/**
 * @description Opens every branch. One with a `name` is left alone: only one of
 * its group can be open.
 *
 * @param tree - The `[data-ui~="tree"]` element.
 */
function expandTree(tree: Element): void {
  for (const branch of branchesOf(tree)) if (!branch.name) branch.open = true;
}

/**
 * @description Closes every branch. Focus inside one moves to the top-level row
 * around it, so it is never lost.
 *
 * @param tree - The `[data-ui~="tree"]` element.
 */
function collapseTree(tree: Element): void {
  const active = tree.ownerDocument.activeElement;
  const from = active && tree.contains(active) ? active.closest(ITEM) : null;
  let top = from;
  for (let up = from; up && treeOf(up) === tree; up = up.parentElement?.closest(ITEM) ?? null) {
    top = up;
  }
  if (top && top !== from) rowOf(top)?.focus();
  for (const branch of branchesOf(tree)) branch.open = false;
}

/**
 * @description Focuses a row in a branch that has just been opened. Chromium keeps the content
 * hidden, and so unfocusable, for the first frame or two of its transition, so this tries again
 * until the row takes focus.
 *
 * @param row - The row's focusable element.
 * @param tries - How many frames to keep trying.
 * @private
 */
function focusOpening(row: HTMLElement, tries = 10): void {
  row.focus({ preventScroll: true });
  if (row.ownerDocument.activeElement === row || tries === 0) return;
  requestAnimationFrame(() => focusOpening(row, tries - 1));
}

/**
 * @description Opens the branches around an item, focuses its row, and scrolls
 * it into view once they have finished opening.
 *
 * @param item - The `[data-tree-slot~="item"]` element.
 */
function revealTreeItem(item: Element): void {
  const outermost = openAround(item).at(-1);
  const row = rowOf(item);
  if (row) focusOpening(row);
  const scroll = () => (row ?? item).scrollIntoView({ block: "nearest" });
  // a branch that is still opening clips its rows, so the position is not final
  const running = outermost?.getAnimations({ subtree: true }) ?? [];
  if (running.length === 0) scroll();
  else void Promise.allSettled(running.map((animation) => animation.finished)).then(scroll);
}

/** @description Runs a button's `--tree-*` command on the tree it points at. */
function onCommand(event: Event): void {
  const tree = event.target;
  if (!(tree instanceof Element) || !tree.matches(TREE)) return;
  const { command } = event as CommandEvent;
  if (command === "--tree-expand-all") expandTree(tree);
  else if (command === "--tree-collapse-all") collapseTree(tree);
}

// --- Current page ---

/** The current page each tree last had: a link's `href`, so replaced markup compares equal. */
const currentPages = new WeakMap<Element, string | Element | null>();

/**
 * @description Notes each tree's current page and, where a known tree has a new
 * one, opens the branches around it. A tree seen for the first time is only
 * noted: its markup already says what is open.
 *
 * @param scope - Root to scan; defaults to the whole document.
 */
function followCurrentPage(scope: ParentNode = document): void {
  for (const tree of scope.querySelectorAll(TREE)) {
    const current =
      Array.from(tree.querySelectorAll(CURRENT)).find((node) => treeOf(node) === tree) ?? null;
    const page = current?.getAttribute("href") ?? current;
    if (current && currentPages.has(tree) && currentPages.get(tree) !== page) openAround(current);
    currentPages.set(tree, page);
  }
}

// Auto-initialize when DOM is ready (only in browser environment)
if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => followCurrentPage());
  } else {
    followCurrentPage();
  }

  document.addEventListener("keydown", onKeydown);
  document.addEventListener("change", onChange);
  // command events do not bubble, hence capture
  document.addEventListener("command", onCommand, true);

  // navigation.ts moves aria-current inside a tree it keeps, before this runs
  registerRefresh(followCurrentPage);
}

export { treeMove, treeCheck, typeAhead, expandTree, collapseTree, revealTreeItem };
export type { TreeCheck, TreeMove, TreePosition };
