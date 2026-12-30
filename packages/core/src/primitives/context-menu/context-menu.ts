"use strict";

/**
 * @fileoverview `<ui-context-menu>`: HTML web component for a menu that opens at the pointer.
 * @description Light-DOM custom element around content and one menu panel, a direct child. Every
 * element with `data-context-menu-slot="trigger"` in it opens that panel, so a table has one menu
 * for all of its rows.
 *
 * It opens on:
 * - A right click, and Ctrl+click on macOS, at the pointer.
 * - The Menu key and Shift+F10, at the focused element.
 * - A touch held for half a second. Moving 10px or a second finger ends it.
 * - Any button in it that names the panel in `popovertarget`, beside that button. Each trigger
 *   should have one, because nothing shows that a context menu is there.
 *
 * The browser keeps its own menu over fields, links in a trigger, and selected text, where people
 * need Paste, Open in new tab, and Copy. `data-context-menu-native` lists where, on the root or on a
 * trigger: any of `field link selection`, or `none`. Shift+right click always gets the
 * browser's menu.
 *
 * Before the panel shows, the trigger fires `zazz:context-menu-open` with `{ trigger, target,
 * source }`. Change the items there. Canceling it keeps the menu closed, and a right click then
 * gets the browser's. While an item's click handler runs, `trigger` says which row it is for.
 *
 * In the panel it is a `<ui-menu>` with `data-menu-pattern="actions"` (`menu.ts`): the ARIA menu
 * roles, the keys, checkable items, and submenus. It also closes when the page is scrolled with a
 * wheel or a finger, and when the window is resized or loses focus.
 *
 * Without JavaScript a right click gets the browser's menu, and the buttons still open the panel.
 *
 * @example
 * <ui-context-menu>
 *   <article data-context-menu-slot="trigger">
 *     Report.pdf
 *     <button data-ui="button" type="button" popovertarget="file-menu">Actions</button>
 *   </article>
 *   <div id="file-menu" data-menu-slot="popover" popover="auto">
 *     <menu aria-label="File actions">
 *       <li><button data-ui="button" data-button-variant="ghost" type="button" name="rename">Rename</button></li>
 *     </menu>
 *   </div>
 * </ui-context-menu>
 */

import { defineZazzElement } from "../../base/zazz-element.ts";
import { isEditableTarget } from "../../behaviors/hotkeys.ts";
import { type MenuEntry, UiMenu } from "../menu/menu.ts";

const TRIGGER = '[data-context-menu-slot~="trigger"]';
const STATE = "data-context-menu-state";

/** How long a finger holds a trigger to open the menu, in ms. */
const HOLD = 500;
/** How far a finger may move before it is no longer holding, in px. */
const SLOP = 10;

/** What opened the menu. */
type ContextMenuSource = "pointer" | "touch" | "keyboard" | "button" | "script";

/** The detail of `zazz:context-menu-open`. */
interface ContextMenuOpenDetail {
  trigger: HTMLElement;
  /** The innermost element that was pressed or focused. */
  target: Element;
  source: ContextMenuSource;
}

/** The box the panel opens beside, in client coordinates. */
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The last press on the content: a mouse button or a finger going down. */
interface Press {
  id: number;
  x: number;
  y: number;
  touch: boolean;
  down: boolean;
  /** Whether the menu opened during it. */
  held: boolean;
  /** Whether the browser closed the menu because this press ended. */
  dismissed: boolean;
  /** Whether the text under it was selected already. */
  onSelection: boolean;
  /** Whether nothing at all was selected. */
  unselected: boolean;
}

/** @description Whether the page's selection covers part of an element. */
function hasSelection(node: Element): boolean {
  const selection = getSelection();
  return selection !== null && !selection.isCollapsed && selection.containsNode(node, true);
}

/** @description A box without a size, at a point. */
function boxAt(x: number, y: number): Box {
  return { left: x, right: x, top: y, bottom: y };
}

class UiContextMenu extends UiMenu {
  #trigger: HTMLElement | null = null;
  /** What had focus before the menu opened. */
  #focused: HTMLElement | null = null;
  #press: Press | null = null;
  #pressing: AbortController | null = null;
  #holdTimer = 0;
  /** The last button in the menu that was clicked, for a browser without `event.source`. */
  #clicked: HTMLElement | null = null;
  /** Whether this script is opening the panel, and not a button. */
  #placing = false;
  /** Whether this script is closing the panel, and not the browser. */
  #hiding = false;
  /** What closes the menu, for as long as it is open. */
  #open: AbortController | null = null;

  protected override setup(signal: AbortSignal): void {
    super.setup(signal);
    this.addEventListener("contextmenu", (event) => this.#onContextMenu(event), { signal });
    this.addEventListener("keydown", (event) => this.#onMenuKey(event), { signal });
    this.addEventListener("pointerdown", (event) => this.#onPointerdown(event), { signal });
    // While the finger that opened the menu is down the page must not scroll under it, and
    // lifting it must not be a tap on the trigger, which would also take focus from the menu
    const keepTouch = (event: TouchEvent) => {
      if (this.#press?.held && event.cancelable) event.preventDefault();
    };
    this.addEventListener("touchmove", keepTouch, { signal, passive: false });
    this.addEventListener("touchend", keepTouch, { signal, passive: false });
    this.addEventListener("click", (event) => this.#onButton(event), { signal, capture: true });
    this.addEventListener("beforetoggle", (event) => this.#onPanelToggle(event), {
      signal,
      capture: true,
    });
  }

  protected override teardown(): void {
    this.#endPress();
    this.#endOpen();
  }

  // --- API ---

  /** The trigger the menu is open for, or was last open for. */
  get trigger(): HTMLElement | null {
    return this.#trigger;
  }

  /**
   * Opens the menu for a trigger.
   *
   * @param trigger - The element the actions are for.
   * @param point - Where to open it, in client coordinates. Without one it opens at the trigger's
   *   box and focuses the first item.
   */
  openAt(trigger: HTMLElement, point?: { x: number; y: number }): void {
    const box = point ? boxAt(point.x, point.y) : trigger.getBoundingClientRect();
    this.#show(trigger, trigger, "script", box, point ? "list" : "first");
  }

  /** Closes the menu and its submenus. */
  close(): void {
    this.hide();
  }

  // --- What menu asks ---

  protected override hide(): void {
    this.#hiding = true;
    super.hide();
    this.#hiding = false;
  }

  protected override get actions(): boolean {
    return true;
  }

  protected override get returnsTo(): HTMLElement | null {
    return this.#focused;
  }

  protected override opens(node: Element): boolean {
    const id = this.panel()?.id;
    return Boolean(id) && node.getAttribute("popovertarget") === id;
  }

  protected override nameList(list: HTMLElement): void {
    list.setAttribute("aria-label", "Context menu");
  }

  // --- Which trigger, and whether the browser keeps its menu ---

  /** @description The nearest trigger around an element, if it is this menu's. */
  #triggerOf(node: Element): HTMLElement | null {
    const trigger = node.closest<HTMLElement>(TRIGGER);
    const root = trigger?.parentElement?.closest('ui-context-menu, [data-ui~="context-menu"]');
    return root === this ? trigger : null;
  }

  /** @description Whether the browser's own menu is kept for an element. */
  #isNative(target: Element, trigger: HTMLElement, onSelection: boolean): boolean {
    const name = "data-context-menu-native";
    const value = trigger.getAttribute(name) ?? this.getAttribute(name) ?? "field link selection";
    const kept = value.split(/\s+/);
    if (kept.includes("selection") && onSelection) return true;
    if (kept.includes("link")) {
      const link = target.closest("a[href], area[href]");
      if (link && link !== trigger && trigger.contains(link)) return true;
    }
    if (!kept.includes("field")) return false;
    const field = target.closest("input, textarea, select") ?? target;
    // there is nothing to paste into these
    const isPressed = field.matches(
      'input:is([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="file"])',
    );
    return isEditableTarget(field) && !isPressed;
  }

  // --- Opening ---

  #onContextMenu(event: MouseEvent): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof Element)) return;
    if (this.panel()?.contains(target)) {
      event.preventDefault();
      return;
    }
    const trigger = this.#triggerOf(target);
    if (!trigger) return;
    // A key fires it as well, with no button and no pointer. A finger has no button either, and
    // some browsers name no pointer for it, so nothing is a key while a press is down.
    const { pointerType } = event as PointerEvent;
    const isKey =
      !this.#press?.down &&
      pointerType !== "touch" &&
      pointerType !== "pen" &&
      (event.button === -1 || pointerType === "");
    const press = isKey ? null : this.#press;
    if (press?.held) {
      // Android fires it for the hold that has already opened the menu
      event.preventDefault();
      return;
    }
    if (event.shiftKey && !isKey) return;
    const onSelection = press ? press.onSelection : hasSelection(target);
    if (this.#isNative(target, trigger, onSelection)) return;

    const touch = press?.touch ?? (event as PointerEvent).pointerType === "touch";
    const source = isKey ? "keyboard" : touch ? "touch" : "pointer";
    const box = isKey ? target.getBoundingClientRect() : boxAt(event.clientX, event.clientY);
    if (this.#show(trigger, target, source, box, isKey ? "first" : "list")) event.preventDefault();
  }

  /** @description The Menu key and Shift+F10. Safari has no `contextmenu` event for either. */
  #onMenuKey(event: KeyboardEvent): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof Element)) return;
    if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
    if (this.panel()?.contains(target)) {
      event.preventDefault();
      return;
    }
    const trigger = this.#triggerOf(target);
    if (!trigger || this.#isNative(target, trigger, hasSelection(target))) return;
    const box = target.getBoundingClientRect();
    if (this.#show(trigger, target, "keyboard", box, "first")) event.preventDefault();
  }

  /**
   * @description Asks the trigger, then opens the panel beside a box.
   *
   * @returns Whether it opened.
   */
  #show(
    trigger: HTMLElement,
    target: Element,
    source: ContextMenuSource,
    box: Box,
    entry: MenuEntry,
  ): boolean {
    // closed first: an open panel would keep the side it had flipped to
    this.hide();
    if (!this.#announce(trigger, target, source)) return false;
    const panel = this.panel();
    if (!panel) return false;
    const focused = document.activeElement;
    this.#focused = focused instanceof HTMLElement ? focused : null;
    this.#place(panel, box);
    this.#placing = true;
    panel.showPopover();
    this.#placing = false;
    if (!this.isOpen()) return false;
    this.#clamp(panel);
    this.#keepOpen(panel);
    this.enter(panel, entry);
    return true;
  }

  /** @description Fires the event. False when it was canceled. */
  #announce(trigger: HTMLElement, target: Element, source: ContextMenuSource): boolean {
    const before = this.#trigger;
    this.#trigger = trigger;
    const isWanted = trigger.dispatchEvent(
      new CustomEvent<ContextMenuOpenDetail>("zazz:context-menu-open", {
        bubbles: true,
        cancelable: true,
        detail: { trigger, target, source },
      }),
    );
    if (!isWanted) this.#trigger = before;
    return isWanted;
  }

  #onButton(event: Event): void {
    const button = event.target instanceof Element && event.target.closest("[popovertarget]");
    this.#clicked = button instanceof HTMLElement ? button : null;
  }

  #onPanelToggle(event: Event): void {
    const panel = this.panel();
    if (!panel || event.target !== panel) return;
    if ((event as ToggleEvent).newState !== "open") {
      const press = this.#press;
      if (press?.down && press.held && !this.#hiding) press.dismissed = true;
      this.#endOpen();
      return;
    }
    if (!this.#placing) {
      const source = (event as ToggleEvent & { source?: Element | null }).source ?? this.#clicked;
      const button = source instanceof HTMLElement ? source : null;
      const triggers = Array.from(this.querySelectorAll<HTMLElement>(TRIGGER)).filter(
        (trigger) => this.#triggerOf(trigger) === trigger,
      );
      const only = triggers.length === 1 ? triggers[0]! : null;
      const trigger = (button && this.#triggerOf(button)) ?? only ?? button;
      if (trigger && !this.#announce(trigger, button ?? trigger, "button")) {
        event.preventDefault();
        return;
      }
      if (!trigger) this.#trigger = null;
      this.#focused = button;
      panel.removeAttribute(STATE);
    }
    this.#clicked = null;
    if (this.#trigger?.matches(TRIGGER)) this.#trigger.setAttribute(STATE, "open");
    this.#closeOnLeaving(panel);
  }

  // --- Placement ---

  #place(panel: HTMLElement, box: Box): void {
    const width = document.documentElement.clientWidth;
    const rtl = getComputedStyle(panel).direction === "rtl";
    const set = (name: string, value: number) =>
      panel.style.setProperty(`--_context-menu-${name}`, `${value}px`);
    set("inline-start", rtl ? width - box.right : box.left);
    set("inline-end", rtl ? width - box.left : box.right);
    set("block-start", box.top);
    set("block-end", box.bottom);
    panel.setAttribute(STATE, "placed");
  }

  /** @description Keeps the panel in the window where CSS can't flip it. */
  #clamp(panel: HTMLElement): void {
    if (CSS.supports("position-try-fallbacks: --x")) return;
    const held = (name: string, room: number) => {
      const value = Number.parseFloat(panel.style.getPropertyValue(`--_context-menu-${name}`));
      panel.style.setProperty(`--_context-menu-${name}`, `${Math.max(0, Math.min(value, room))}px`);
    };
    held("inline-start", document.documentElement.clientWidth - panel.offsetWidth);
    held("block-end", window.innerHeight - panel.offsetHeight);
  }

  // --- Closing ---

  /** @description Closes the menu when the window or the page moves away from the point. */
  #closeOnLeaving(panel: HTMLElement): void {
    this.#open?.abort();
    this.#open = new AbortController();
    const { signal } = this.#open;
    const onScroll = (event: Event) => {
      if (this.#press?.down && this.#press.held) return;
      if (!(event.target instanceof Node && panel.contains(event.target))) this.hide();
    };
    window.addEventListener("wheel", onScroll, { signal, capture: true, passive: true });
    window.addEventListener("touchmove", onScroll, { signal, capture: true, passive: true });
    window.addEventListener("resize", () => this.hide(), { signal });
    window.addEventListener("blur", () => this.hide(), { signal });
  }

  #endOpen(): void {
    this.#open?.abort();
    this.#open = null;
    if (this.#trigger?.getAttribute(STATE) === "open") this.#trigger.removeAttribute(STATE);
  }

  // --- The press ---

  /** @description Follows a press: a finger may be holding, and a mouse button opens on the way down. */
  #onPointerdown(event: PointerEvent): void {
    const target = event.target;
    this.#endPress();
    // a press on an item is its own, not the one that opened the menu
    this.#press = null;
    if (!(target instanceof Element) || this.panel()?.contains(target)) return;
    const touch = event.pointerType === "touch";
    if (touch && !event.isPrimary) return;
    const press: Press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      touch,
      down: true,
      held: false,
      dismissed: false,
      // read now: macOS selects the word under a right click before `contextmenu`
      onSelection: hasSelection(target),
      unselected: getSelection()?.isCollapsed ?? true,
    };
    this.#press = press;
    this.#pressing = new AbortController();
    const { signal } = this.#pressing;
    const onEnd = (end: PointerEvent) => {
      if (end.pointerId !== press.id) return;
      press.down = false;
      this.#endPress();
      if (press.dismissed) this.#reopen();
    };
    window.addEventListener("pointerup", onEnd, { signal, capture: true });
    window.addEventListener("pointercancel", onEnd, { signal, capture: true });
    if (!touch) return;

    const trigger = this.#triggerOf(target);
    if (!trigger || this.#isNative(target, trigger, press.onSelection)) return;
    this.#holdTimer = window.setTimeout(() => {
      const box = boxAt(press.x, press.y);
      this.#show(trigger, target, "touch", box, "list");
    }, HOLD);
    window.addEventListener(
      "pointermove",
      (move) => {
        if (Math.hypot(move.clientX - press.x, move.clientY - press.y) > SLOP) this.#endHold();
      },
      { signal, capture: true, passive: true },
    );
    // a second finger is a pinch
    window.addEventListener("pointerdown", () => this.#endHold(), { signal, capture: true });
  }

  /** @description Lets the menu outlive the press that opened it. */
  #keepOpen(panel: HTMLElement): void {
    this.#endHold();
    const press = this.#press;
    if (!press?.down) return;
    press.held = true;
    // nobody asked for the word that macOS selected under the pointer
    if (press.unselected) getSelection()?.removeAllRanges();
    // The browser closes a popover when a press begins and ends outside it, and this one began
    // before the panel was there. Captured, it ends inside.
    try {
      panel.setPointerCapture(press.id);
    } catch {
      // the pointer has gone already
    }
  }

  /**
   * @description Undoes a close that came from lifting the finger that opened the menu. Safari on
   * iOS notices the pointer capture only when the finger has moved, so a still one ends outside the
   * panel. It closes the panel just before `pointerup`, so nothing of it is painted.
   */
  #reopen(): void {
    const panel = this.panel();
    if (!panel || this.isOpen()) return;
    this.#placing = true;
    panel.showPopover();
    this.#placing = false;
    if (this.isOpen()) this.enter(panel, "list");
  }

  #endHold(): void {
    window.clearTimeout(this.#holdTimer);
  }

  #endPress(): void {
    this.#endHold();
    this.#pressing?.abort();
    this.#pressing = null;
  }
}

defineZazzElement("ui-context-menu", UiContextMenu);

export { UiContextMenu };
export type { ContextMenuOpenDetail, ContextMenuSource };
