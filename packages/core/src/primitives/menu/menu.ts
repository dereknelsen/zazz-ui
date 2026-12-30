"use strict";

/**
 * @fileoverview `<ui-menu>`: HTML web component for keyboard-enhanced menus.
 * @description Light-DOM custom element that augments the CSS-only menu
 * pattern (trigger + anchored `[data-menu-slot~="popover"]` panel) with
 * arrow-key navigation. The attribute form `[data-ui~="menu"]` stays fully functional
 * without JavaScript: the Popover API provides open/close, light dismiss,
 * and focus return on its own.
 *
 * Every menu:
 * - ArrowDown / ArrowUp on the closed trigger open the panel and focus the
 *   first / last item.
 * - ArrowDown / ArrowUp inside the open panel move focus between items,
 *   wrapping around and skipping disabled and hidden items. Links, buttons,
 *   checkboxes, and radios are items; moving onto a radio does not check it.
 * - Home / End jump to the first / last item.
 * - Escape and light dismiss are native Popover API behavior (no code here).
 * - A `<ui-menu>` in an item is a submenu. Its button is an item of the outer
 *   menu: ArrowRight opens it and focuses its first item, ArrowLeft closes it and
 *   returns to the button. They swap in RTL.
 *
 * By default the menu keeps the honest disclosure posture: items are plain links
 * and buttons, each a Tab stop, and no `role="menu"` is claimed.
 *
 * `data-menu-pattern="actions"` is the full ARIA menu contract, for a panel where
 * every item is an action or a choice. A submenu follows the menu it is in, and
 * `<ui-context-menu>` always uses it. The script writes the roles, because without
 * it the keys they promise don't work. It adds:
 * - Letters go to the next item that starts with what was typed.
 * - Enter and Space activate the item and close the whole menu. On a checkbox or
 *   radio, Space and a click leave it open, and Enter closes it.
 *   `data-menu-select-behavior="close | persist"` on the item decides otherwise.
 * - Tab closes the menu and moves on from where focus was before it opened.
 * - Opened by keyboard, the first item takes focus; opened by pointer, the list.
 * - A mouse moves focus with it, so there is one highlighted item. Resting on a
 *   submenu's button opens it, and it stays open while the pointer heads for it.
 *
 * The key handling is the shared list navigation behavior
 * (`behaviors/list-navigation.ts`).
 *
 * @example
 * <ui-menu>
 *   <button data-ui="button" type="button" popovertarget="m1">Open</button>
 *   <div id="m1" data-menu-slot="popover" popover="auto">
 *     <menu>
 *       <li><a href="/docs" data-ui="button" data-button-variant="ghost" style="--justify: start">Docs</a></li>
 *     </menu>
 *   </div>
 * </ui-menu>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";
import {
  isDisabledItem,
  type ListStep,
  listStep,
  stepIndex,
  typeAhead,
} from "../../behaviors/list-navigation.ts";

const MENU = 'ui-menu, ui-context-menu, [data-ui~="menu"]';
const PANEL = '[data-menu-slot~="popover"]';
const CHECKABLE = 'input:is([type="checkbox"], [type="radio"])';
const ITEM = `a[href], button, ${CHECKABLE}`;

/** A shortcut shown in an item. */
const KEYS = 'kbd, ui-kbd-group, [data-ui~="kbd-group"]';

/** How long after a letter the next one still adds to it, in ms. */
const TYPING = 500;
/** How long a mouse stays on a submenu's button before it opens, in ms. */
const HOVER = 100;
/** How long a mouse may rest on its way to an open submenu, in ms. */
const AIM = 300;
/** How far the way to a submenu is widened around the point it starts from, in px. */
const SLACK = 5;

/** Where focus goes when a panel opens. */
type MenuEntry = "first" | "last" | "list";

interface Point {
  x: number;
  y: number;
}

/** @description Whether an element is the button of a menu root: its direct child. */
function isTriggerOf(node: Element, root: Element): boolean {
  return (
    node.parentElement === root &&
    (node.hasAttribute("popovertarget") || node.hasAttribute("interestfor"))
  );
}

/** @description The menu whose panel a menu root sits in, or null for one that isn't a submenu. */
function parentMenu(root: Element): UiMenu | null {
  const panel = root.parentElement?.closest(PANEL);
  const parent = panel?.parentElement?.closest(MENU);
  return parent instanceof UiMenu ? parent : null;
}

/** @description Writes an attribute only when it changes, so a stamped menu isn't touched again. */
function write(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

let idCounter = 0;

/** @description The element's id, made up when it has none. */
function idOf(node: Element): string {
  if (!node.id) {
    idCounter += 1;
    node.id = `ui-menu-${idCounter}`;
  }
  return node.id;
}

/**
 * @description Whether a point is in the triangle from `apex` to the two ends of a vertical edge.
 *
 * @param point - The point to test.
 * @param apex - Where the triangle starts.
 * @param x - The edge's position.
 * @param top - Where the edge starts.
 * @param bottom - Where the edge ends.
 * @returns True on or inside the triangle.
 */
function inTriangle(point: Point, apex: Point, x: number, top: number, bottom: number): boolean {
  const along = (point.x - apex.x) / (x - apex.x);
  if (!(along >= 0 && along <= 1)) return false;
  const from = apex.y + (top - apex.y) * along;
  const to = apex.y + (bottom - apex.y) * along;
  return point.y >= from && point.y <= to;
}

class UiMenu extends ZazzElement {
  /** Where focus goes once the panel opens; null leaves it alone. */
  #entry: MenuEntry | null = null;
  #typed: { text: string; time: number } | null = null;
  #hoverTimer = 0;
  #aimTimer = 0;
  /** Where the mouse last was on the button of the open submenu. */
  #aim: Point | null = null;
  #mouse: Point | null = null;
  /** Whether the keys moved focus last, and not the mouse. */
  #keys = false;

  protected setup(signal: AbortSignal): void {
    this.addEventListener("keydown", (event) => this.#onKeydown(event), { signal });
    this.addEventListener("beforetoggle", (event) => this.#onBeforeToggle(event), {
      signal,
      capture: true,
    });
    this.addEventListener("toggle", (event) => this.#onToggle(event), { signal, capture: true });
    this.addEventListener("click", (event) => this.#onOpenerClick(event), {
      signal,
      capture: true,
    });
    this.addEventListener("click", (event) => this.#onItemClick(event), { signal });
    this.addEventListener("focusin", (event) => this.#onFocusin(event), { signal });
    this.addEventListener("pointermove", (event) => this.#onPointermove(event), { signal });
    this.addEventListener("pointerleave", (event) => this.#onPointerleave(event), {
      signal,
      capture: true,
    });
    signal.addEventListener("abort", () => this.#clearTimers(), { once: true });

    if (!this.actions) return;
    this.#stamp();
    if (parentMenu(this)) return;
    // items added later get their roles too, in submenus as well; the observer doesn't see
    // attributes, so stamping never runs it again
    const observer = new MutationObserver(() => this.#stamp());
    observer.observe(this, { childList: true, subtree: true });
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  }

  // --- Parts ---

  /**
   * @description Whether this menu follows the ARIA menu contract. A submenu follows the menu it
   * is in.
   */
  protected get actions(): boolean {
    return parentMenu(this)?.actions ?? this.getAttribute("data-menu-pattern") === "actions";
  }

  /**
   * @description The menu's own panel: a direct child so nested menus keep
   * their panels to themselves.
   *
   * @returns The panel element, or null when the markup is incomplete.
   */
  protected panel(): HTMLElement | null {
    const panel = this.querySelector(`:scope > ${PANEL}`);
    return panel instanceof HTMLElement ? panel : null;
  }

  /** @description The list in the panel, or the panel itself when it has none. */
  protected list(panel: HTMLElement): HTMLElement {
    const lists = panel.querySelectorAll<HTMLElement>("menu, ul");
    return Array.from(lists).find((list) => list.closest(PANEL) === panel) ?? panel;
  }

  /** @description Whether an element is a button that opens this menu's panel. */
  protected opens(node: Element): boolean {
    return isTriggerOf(node, this);
  }

  /** @description Names the list when its author did not: by default, after its button. */
  protected nameList(list: HTMLElement): void {
    const button = this.#button();
    if (button) list.setAttribute("aria-labelledby", idOf(button));
  }

  /** @description The menu's own button, a direct child. */
  #button(): HTMLElement | null {
    for (const child of this.children) {
      if (child instanceof HTMLElement && isTriggerOf(child, this)) return child;
    }
    return null;
  }

  /**
   * @description Whether an element is this menu's item: in its panel, and not in a nested menu's,
   * except for the button that opens one.
   */
  #owns(node: Element): boolean {
    const root = node.closest(MENU);
    if (root === this) return true;
    return root !== null && isTriggerOf(node, root) && parentMenu(root) === this;
  }

  /**
   * @description Focusable items inside the panel, in DOM order.
   *
   * @param panel - The menu panel.
   * @returns Enabled links, buttons, checkboxes, and radios the arrow keys move between.
   */
  protected items(panel: HTMLElement): HTMLElement[] {
    return Array.from(panel.querySelectorAll<HTMLElement>(ITEM)).filter(
      (item) => !isDisabledItem(item) && !item.closest("[hidden]") && this.#owns(item),
    );
  }

  /** @description The submenus directly inside the panel that are open. */
  #openSubmenus(panel: HTMLElement): UiMenu[] {
    return Array.from(panel.querySelectorAll("ui-menu")).filter(
      (menu): menu is UiMenu =>
        menu instanceof UiMenu && parentMenu(menu) === this && menu.isOpen(),
    );
  }

  // --- Open and close ---

  /** @description Whether the panel is open. */
  protected isOpen(): boolean {
    return this.panel()?.matches(":popover-open") ?? false;
  }

  /** @description Closes this menu's panel, and every submenu in it. */
  protected hide(): void {
    if (this.isOpen()) this.panel()?.hidePopover();
  }

  /** @description Closes the outermost menu this one is in. */
  #hideAll(): void {
    const parent = parentMenu(this);
    if (parent) parent.#hideAll();
    else this.hide();
  }

  /** @description Opens a submenu beside its button. Without an entry, focus stays there. */
  #openSubmenu(entry?: MenuEntry): void {
    const panel = this.panel();
    const button = this.#button();
    if (!panel || !button || isDisabledItem(button)) return;
    this.#clearTimers();
    if (!this.isOpen())
      panel.showPopover({ source: button } as Parameters<typeof panel.showPopover>[0]);
    if (entry) this.enter(panel, entry);
  }

  /** @description Moves focus into the open panel. */
  protected enter(panel: HTMLElement, entry: MenuEntry): void {
    const items = this.items(panel);
    const item = entry === "first" ? items[0] : entry === "last" ? items.at(-1) : undefined;
    (item ?? this.list(panel)).focus({ preventScroll: item === undefined });
  }

  /** @description What takes focus back when the browser doesn't return it. */
  protected get returnsTo(): HTMLElement | null {
    return this.#button();
  }

  #onBeforeToggle(event: Event): void {
    const panel = this.panel();
    if (!panel || event.target !== panel) return;
    this.#clearTimers();
    this.#typed = null;
    if ((event as ToggleEvent).newState === "open") {
      this.#keys = false;
      panel.removeAttribute("data-menu-state");
      if (this.actions) this.#stamp();
      return;
    }
    // the browser returns focus from the outermost popover only; from one inside it, focus would
    // stay on an item nobody can see
    if (this.closest("[popover]") && panel.contains(document.activeElement)) {
      this.returnsTo?.focus({ preventScroll: true });
      // the mouse may be where the submenu was, which chooses nothing
      parentMenu(this)?.keepFocus();
    }
  }

  #onToggle(event: Event): void {
    const panel = this.panel();
    if (!panel || event.target !== panel || !this.actions) return;
    const entry = this.#entry;
    this.#entry = null;
    if ((event as ToggleEvent).newState !== "open" || !entry) return;
    if (this.isOpen() && !panel.contains(document.activeElement)) this.enter(panel, entry);
  }

  /** @description Notes how a button is opening the panel, before the browser does it. */
  #onOpenerClick(event: MouseEvent): void {
    if (!this.actions || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>("[popovertarget]");
    if (!button || !this.opens(button) || isDisabledItem(button)) return;
    // a key press clicks with no detail
    const keyboard = event.detail === 0;
    // Safari doesn't focus a button on click, and then has nowhere to return to
    if (document.activeElement !== button) button.focus({ preventScroll: true });
    if (parentMenu(this)) {
      // the browser would close a submenu that hovering had already opened
      event.preventDefault();
      this.#openSubmenu(keyboard ? "first" : undefined);
      return;
    }
    this.#entry = this.isOpen() ? null : keyboard ? "first" : "list";
  }

  // --- Activation ---

  #onItemClick(event: MouseEvent): void {
    const panel = this.panel();
    if (!panel || !this.actions || !(event.target instanceof Element)) return;
    // a click on a label is followed by one on its input, which is the one that counts
    const item = event.target.closest<HTMLElement>(ITEM);
    if (!item || !panel.contains(item) || item.closest(MENU) !== this) return;
    if (isDisabledItem(item)) {
      event.preventDefault();
      return;
    }
    const otherwise = item.matches(CHECKABLE) ? "persist" : "close";
    if ((this.#selectBehavior(item) ?? otherwise) === "close") this.#hideAll();
  }

  /** @description What the author wrote on the item, or on the label around it. */
  #selectBehavior(item: Element): string | null {
    const name = "data-menu-select-behavior";
    return item.closest(`label[${name}], [${name}]:is(${ITEM})`)?.getAttribute(name) ?? null;
  }

  // --- Keyboard ---

  /**
   * @description Routes key presses: opens the panel from the trigger, or moves
   * focus between items inside the open panel.
   *
   * @param event - The keydown event.
   */
  #onKeydown(event: KeyboardEvent): void {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
    // Ignore keys that belong to a nested ui-menu, but for the button of a submenu
    if (!this.#owns(target)) return;
    const panel = this.panel();
    if (!panel) return;
    if (this.actions && (event.ctrlKey || event.metaKey || event.altKey)) return;

    const step = listStep(event.key);
    const open = panel.matches(":popover-open");
    const parent = parentMenu(this);
    const rtl = getComputedStyle(panel).direction === "rtl";

    if (this.opens(target)) {
      if (parent) {
        if (event.key !== (rtl ? "ArrowLeft" : "ArrowRight")) return;
        event.preventDefault();
        parent.keepFocus();
        this.#openSubmenu("first");
      } else if (step === "next" || step === "previous") {
        if (open && !this.actions) return;
        event.preventDefault();
        this.#openFrom(target, panel, step === "next" ? "first" : "last");
      }
      return;
    }

    if (!open || !panel.contains(target)) return;
    if (parent && event.key === (rtl ? "ArrowRight" : "ArrowLeft") && !this.#keepsKeys(target)) {
      event.preventDefault();
      this.hide();
      return;
    }
    if (this.actions) this.#onActionKey(event, panel, target, step);
    else if (step) this.#step(event, panel, target, step);
  }

  /** @description Marks the keys as in charge, so the item under a still mouse isn't lit as well. */
  protected keepFocus(): void {
    this.#keys = true;
    const panel = this.panel();
    if (panel) write(panel, "data-menu-state", "no-hover");
  }

  /** @description Whether an element in the panel uses the keys itself: a text field, say. */
  #keepsKeys(target: HTMLElement): boolean {
    return target.matches(`input:not(${CHECKABLE}), textarea, select`) || target.isContentEditable;
  }

  #step(event: KeyboardEvent, panel: HTMLElement, target: HTMLElement, step: ListStep): void {
    const items = this.items(panel);
    if (items.length === 0) return;
    event.preventDefault();
    items[stepIndex(items.indexOf(target), step, items.length)]!.focus();
  }

  /** @description Opens the panel from its button, or enters it when it is open. */
  #openFrom(button: HTMLElement, panel: HTMLElement, entry: MenuEntry): void {
    if (!panel.matches(":popover-open")) {
      if (this.actions && button.hasAttribute("popovertarget")) {
        // the one way a button opens it, so it is anchored and announced alike
        button.click();
        this.#entry = panel.matches(":popover-open") ? entry : null;
        return;
      }
      panel.showPopover();
    }
    this.enter(panel, entry);
  }

  #onActionKey(
    event: KeyboardEvent,
    panel: HTMLElement,
    target: HTMLElement,
    step: ListStep | null,
  ): void {
    if (event.key === "Tab") {
      // focus goes back to where it was, and the browser moves on from there
      this.#hideAll();
      return;
    }
    if (this.#keepsKeys(target)) return;
    if (step) {
      this.keepFocus();
      this.#step(event, panel, target, step);
      return;
    }
    const isInput = target.matches(CHECKABLE);
    // in a radio group the browser would move the choice
    if (isInput && event.key.startsWith("Arrow")) event.preventDefault();
    if (event.key === "Enter") {
      // a held key would run the item it has just moved to
      if (event.repeat) event.preventDefault();
      else if (isInput) {
        event.preventDefault();
        target.click();
        if (this.#selectBehavior(target) !== "persist") this.#hideAll();
      }
      return;
    }
    if (event.key === " ") {
      // the browser presses a button and checks an input, but scrolls on a link
      if (!target.matches("a")) return;
      event.preventDefault();
      if (!event.repeat) target.click();
      return;
    }
    if (Array.from(event.key).length === 1) this.#type(event, panel, target);
  }

  /** @description Adds a letter to what is being typed and focuses the item it leads to. */
  #type(event: KeyboardEvent, panel: HTMLElement, target: HTMLElement): void {
    event.preventDefault();
    if (event.repeat) return;
    const going =
      this.#typed && event.timeStamp - this.#typed.time < TYPING ? this.#typed.text : "";
    this.#typed = { text: going + event.key, time: event.timeStamp };
    const items = this.items(panel);
    const lang = panel.closest("[lang]")?.getAttribute("lang") || undefined;
    const labels = items.map((item) => this.#labelOf(item));
    const index = typeAhead(labels, items.indexOf(target), this.#typed.text, lang);
    if (index < 0) return;
    this.keepFocus();
    items[index]!.focus();
  }

  /** @description The item's text, without its shortcut. */
  #labelOf(item: HTMLElement): string {
    const label = item.matches(CHECKABLE) ? (item.closest("label") ?? item) : item;
    return Array.from(label.childNodes)
      .filter((node) => !(node instanceof Element && node.matches(KEYS)))
      .map((node) => node.textContent ?? "")
      .join("")
      .trim();
  }

  // --- Focus and the mouse ---

  /** @description Closes the submenus of the other items when one takes focus. */
  #onFocusin(event: FocusEvent): void {
    const panel = this.panel();
    const target = event.target;
    if (!panel || !(target instanceof Element) || !panel.contains(target)) return;
    if (!target.matches(ITEM) || !this.#owns(target)) return;
    for (const menu of this.#openSubmenus(panel)) {
      if (menu.#button() !== target) menu.hide();
    }
  }

  /** @description The item under a point of the panel: a label counts as its input. */
  #itemAt(target: Element, panel: HTMLElement): HTMLElement | null {
    const node = target.closest<HTMLElement>(`${ITEM}, label`);
    const item = node instanceof HTMLLabelElement ? node.control : node;
    return item && panel.contains(item) && this.items(panel).includes(item) ? item : null;
  }

  #onPointermove(event: PointerEvent): void {
    const panel = this.panel();
    if (!panel || event.pointerType === "touch" || !this.actions) return;
    if (!(event.target instanceof Element) || !panel.contains(event.target)) return;
    if (event.target.closest(PANEL) !== panel) {
      // it got to the submenu
      window.clearTimeout(this.#aimTimer);
      return;
    }
    const at = { x: event.clientX, y: event.clientY };
    const before = this.#mouse;
    this.#mouse = at;
    // the browser repeats the last move when what is under a still pointer changes
    if (before && before.x === at.x && before.y === at.y) return;
    this.#keys = false;

    const item = this.#itemAt(event.target, panel);
    const submenu = this.#openSubmenus(panel)[0];
    if (submenu) {
      if (submenu.#button() === item) this.#aim = at;
      else if (this.#isAiming(submenu, before, at)) {
        window.clearTimeout(this.#aimTimer);
        this.#aimTimer = window.setTimeout(() => this.#point(item, panel), AIM);
        // the items it crosses aren't being chosen
        write(panel, "data-menu-state", "no-hover");
        return;
      }
    }
    this.#point(item, panel);
  }

  /** @description Whether the mouse is on its way from a submenu's button to its panel. */
  #isAiming(submenu: UiMenu, before: Point | null, at: Point): boolean {
    const box = submenu.panel()?.getBoundingClientRect();
    const from = this.#aim;
    if (!box || !from || !before) return false;
    const toRight = box.left >= from.x;
    // below its button there is no way across
    if (!toRight && box.right > from.x) return false;
    const x = toRight ? box.left : box.right;
    if (Math.abs(x - at.x) > Math.abs(x - before.x)) return false;
    const apex = { x: from.x + (toRight ? -SLACK : SLACK), y: from.y };
    return inTriangle(at, apex, x, box.top - SLACK, box.bottom + SLACK);
  }

  /** @description Moves focus to the item the mouse is on, and opens its submenu if it has one. */
  #point(item: HTMLElement | null, panel: HTMLElement): void {
    window.clearTimeout(this.#aimTimer);
    panel.removeAttribute("data-menu-state");
    const active = document.activeElement;
    if (!item) {
      window.clearTimeout(this.#hoverTimer);
      if (this.#openSubmenus(panel).length === 0 && active !== this.list(panel)) {
        this.list(panel).focus({ preventScroll: true });
      }
      return;
    }
    if (active === item) return;
    window.clearTimeout(this.#hoverTimer);
    // the mouse is the reason, so no ring
    item.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    const root = item.closest(MENU);
    if (root === this || !(root instanceof UiMenu) || root.isOpen()) return;
    this.#hoverTimer = window.setTimeout(() => {
      if (document.activeElement !== item || !this.isOpen()) return;
      this.#aim = this.#mouse;
      root.#openSubmenu();
    }, HOVER);
  }

  #onPointerleave(event: PointerEvent): void {
    const panel = this.panel();
    if (!panel || event.target !== panel || event.pointerType === "touch") return;
    if (!this.actions || !this.isOpen()) return;
    this.#mouse = null;
    if (this.#keys || !panel.contains(document.activeElement)) return;
    this.#point(null, panel);
  }

  #clearTimers(): void {
    window.clearTimeout(this.#hoverTimer);
    window.clearTimeout(this.#aimTimer);
    this.#aim = null;
  }

  // --- Roles ---

  /** @description Writes the contract's roles and names on what is in the panel now. */
  #stamp(): void {
    const panel = this.panel();
    if (!panel) return;
    const list = this.list(panel);
    write(list, "role", "menu");
    write(list, "tabindex", "-1");
    if (!list.hasAttribute("aria-label") && !list.hasAttribute("aria-labelledby")) {
      this.nameList(list);
    }

    for (const node of panel.querySelectorAll("li, menu, ul")) {
      if (node === list || node.closest(MENU) !== this) continue;
      const isGroup = node.matches('[data-menu-slot~="group"]');
      write(node, "role", isGroup ? "group" : "none");
      const label = isGroup && node.querySelector('[data-menu-slot~="label"]');
      if (label && !node.hasAttribute("aria-label")) write(node, "aria-labelledby", idOf(label));
    }
    for (const item of panel.querySelectorAll(ITEM)) {
      if (!this.#owns(item)) continue;
      const kind = item instanceof HTMLInputElement ? item.type : "";
      write(item, "role", `menuitem${kind}`);
      write(item, "tabindex", "-1");
    }
    for (const keys of panel.querySelectorAll(KEYS)) {
      if (this.#owns(keys)) write(keys, "aria-hidden", "true");
    }
    for (const menu of panel.querySelectorAll("ui-menu")) {
      if (menu instanceof UiMenu && parentMenu(menu) === this) menu.#stamp();
    }
    if (!panel.id) return;
    const openers = document.querySelectorAll(`[popovertarget="${CSS.escape(panel.id)}"]`);
    for (const button of openers) write(button, "aria-haspopup", "menu");
  }
}

defineZazzElement("ui-menu", UiMenu);

export { UiMenu };
export type { MenuEntry };
