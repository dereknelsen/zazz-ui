"use strict";

/**
 * @fileoverview Shared typeahead engine for autocomplete, combobox, and command.
 * @description The common runtime behind the filter-as-you-type family: a
 * query signal fed by the input, score-based ranking of real DOM items
 * (`commandScore`), active-item keyboard navigation with
 * `aria-activedescendant` (focus never leaves the input; the steps are the
 * list navigation behavior's, `behaviors/list-navigation.ts`), and, for form
 * controls whose panel sits outside the input, ownership of a
 * `popover="manual"` panel with outside-pointerdown and Escape close paths.
 *
 * Subclasses (`UiAutocomplete`, `UiCombobox`, `UiCommand`) declare their slot
 * prefix and commit semantics; everything else lives here. Filtering only
 * writes `hidden` and (when ranking) inline `order`: the DOM is never
 * restructured, so forms, focus, and progressive enhancement stay untouched.
 * Groups and empty states hide with CSS `:has()`, not code.
 *
 * Item facts come from the markup: the match/commit text is `data-<prefix>-value`
 * (falling back to text content) and `data-<prefix>-keywords` adds extra match
 * targets. `data-<prefix>-sort="score"` on the root re-ranks visually via `order`;
 * `data-<prefix>-filter="none"` leaves filtering to another source (a search
 * index) and only navigates, highlights, and announces. `"typing"` is for a
 * field that holds a value and not a search: the panel opens with every item on
 * focus, a click, or an arrow key, and only typing filters them. Items added to
 * or removed from the list after the query are ranked like typed input.
 *
 * A `readonly` input keeps its panel closed and takes no pick.
 */

import { commandScore } from "./command-score.ts";
import { ZazzElement } from "../base/zazz-element.ts";
import { computed, effect, state } from "../base/signals.ts";
import { listStep, stepIndex } from "./list-navigation.ts";

// --- Pure ranking and navigation ---

/** What the ranker needs to know about one item. */
interface ItemFacts {
  /** The text scored and committed: `data-<prefix>-value` ?? trimmed text content. */
  value: string;
  /** Extra match targets from `data-<prefix>-keywords`. */
  keywords: string[];
}

/** The ranker's verdict for one item, in input order. */
interface RankedItem {
  /** The item's index in the input array. */
  index: number;
  /** `commandScore` result, 0 to 1; 1 for every item when the query is empty. */
  score: number;
  /** Whether the item should be hidden. */
  hidden: boolean;
}

/**
 * @description Scores every item against the query. An empty query leaves all
 * items visible with a neutral score.
 *
 * @param query - What the user typed.
 * @param items - Facts for each item, in DOM order.
 * @param minScore - Hides items that score less. Letters found in a row score 0.15 or more,
 * and letters scattered through the text 0.03 or less.
 * @returns One verdict per item, same order as the input.
 */
function rankItems(query: string, items: readonly ItemFacts[], minScore = 0): RankedItem[] {
  const trimmed = query.trim();
  return items.map((item, index) => {
    const score = trimmed === "" ? 1 : commandScore(item.value, trimmed, item.keywords);
    return { index, score, hidden: score <= 0 || score < minScore };
  });
}

/**
 * @description Reducer for active-item keyboard navigation. ArrowDown from
 * nothing highlights the first item, ArrowUp from nothing the last; both wrap.
 * The steps are the shared list navigation behavior's
 * (`behaviors/list-navigation.ts`); a key that is not a step keeps the index.
 *
 * @param current - The currently active index, -1 for none.
 * @param key - The `KeyboardEvent.key` pressed.
 * @param count - How many items are visible.
 * @returns The next active index, -1 when there is nothing to highlight.
 */
function nextActiveIndex(current: number, key: string, count: number): number {
  if (count === 0) return -1;
  const step = listStep(key);
  return step ? stepIndex(current, step, count) : current;
}

// --- Element base ---

let typeaheadIdCounter = 0;

/** The `typing` filter's lowest score: no `primary` for "red" because its letters are in there. */
const TYPING_MIN_SCORE = 0.1;

/**
 * @description Base class for the typeahead family. Subclasses set the slot
 * prefix and commit behavior; the base owns query state, ranking, keyboard
 * navigation, ARIA wiring, and (when `managesPanel`) the manual popover.
 */
abstract class TypeaheadElement extends ZazzElement {
  /** Slot prefix: `"autocomplete"` finds `autocomplete-panel`, `-list`, `-item`. */
  protected abstract readonly slotPrefix: string;

  /** @description Selector for a part: `data-<prefix>-slot~="<name>"`. */
  protected partSelector(name: string): string {
    return `[data-${this.slotPrefix}-slot~="${name}"]`;
  }

  /** @description A root config attribute: `data-<prefix>-<key>`. */
  protected config(key: string): string | null {
    return this.getAttribute(`data-${this.slotPrefix}-${key}`);
  }
  /** Whether this element opens/closes its own `popover="manual"` panel. */
  protected readonly managesPanel: boolean = true;
  /**
   * Whether focusing the input opens the panel. Combobox opts out: its input
   * holds a committed display value, so tabbing through a form must not pop
   * the list open, any more than tabbing to a select opens its picker.
   */
  protected readonly openOnFocus: boolean = true;
  /** Whether ranking also re-orders visually via inline `order`. */
  protected get sortByScore(): boolean {
    return this.config("sort") === "score";
  }
  /** Whether filtering auto-highlights the best item (command palettes do). */
  protected readonly autoHighlight: boolean = false;
  /**
   * @description Whether the engine filters and scores the items itself.
   * `data-<prefix>-filter="none"` opts out for a list another source already
   * filtered (a search index, a server): every item stays visible in document
   * order, and keyboard navigation, highlight, and ARIA still run.
   */
  protected get filtersItems(): boolean {
    return this.config("filter") !== "none";
  }

  /**
   * @description Whether the field holds a value and not a search
   * (`data-<prefix>-filter="typing"`). The panel opens with every item, only the
   * user's own typing filters them, scattered matches stay hidden, a panel with
   * nothing to show closes, and Escape never empties the field.
   */
  protected get filtersTyping(): boolean {
    return this.config("filter") === "typing";
  }

  /** @description Whether the field is `readonly`: the panel stays closed and nothing is picked. */
  protected get locked(): boolean {
    return this.searchInput?.readOnly ?? false;
  }

  /** @description Whether visible items are re-ordered by score (never for an unfiltered list). */
  protected get ordersByScore(): boolean {
    return this.sortByScore && this.filtersItems;
  }

  /**
   * Applies a committed item: fill the input, sync a value, activate.
   * `source` indicates how the commit happened: a pointer commit has already run
   * the item native activation (link, invoker command); a keyboard commit
   * has not.
   */
  protected abstract commit(item: HTMLElement, source: "keyboard" | "pointer"): void;

  protected searchInput: HTMLInputElement | null = null;
  protected panel: HTMLElement | null = null;

  protected readonly query = state("");
  protected readonly open = state(false);
  protected readonly activeIndex = state(-1);
  /** Bumped when items are added or removed, so the ranking effect re-runs. */
  protected readonly itemsVersion = state(0);
  /** Whether the panel shows: `open`, less a `typing` panel with nothing in it. */
  readonly #shown = computed(
    () => this.open.get() && !(this.filtersTyping && this.#nothingToShow(this.query.get())),
  );

  protected setup(signal: AbortSignal): void {
    const prefix = this.slotPrefix;
    const panel = this.querySelector(this.partSelector("panel"));
    const input =
      this.querySelector<HTMLInputElement>('input[role="combobox"]') ??
      this.querySelector<HTMLInputElement>(this.partSelector("input"));
    if (!(panel instanceof HTMLElement) || !(input instanceof HTMLInputElement)) return;
    this.panel = panel;
    this.searchInput = input;

    const list = panel.querySelector(this.partSelector("list"));
    if (list instanceof HTMLElement) {
      list.id ||= `ui-${prefix}-list-${++typeaheadIdCounter}`;
      input.setAttribute("aria-controls", list.id);
    }

    // Items that arrive or leave after the query (an async result source) are
    // ranked like typed input: re-run the output effect and, for a palette,
    // highlight the new best match. Only an added or removed *item* counts: a
    // text swap inside an item or a result counter next to the list must not
    // reset the highlight. The effect's own writes are attributes, so it never
    // observes itself.
    const itemSelector = this.partSelector("item");
    const touchesItem = (node: Node): boolean =>
      node instanceof Element &&
      (node.matches(itemSelector) || node.querySelector(itemSelector) !== null);
    const itemsObserver = new MutationObserver((records) => {
      if (!records.some((r) => [...r.addedNodes, ...r.removedNodes].some(touchesItem))) return;
      this.itemsVersion.set(this.itemsVersion.get() + 1);
      if (this.autoHighlight) this.activeIndex.set(0);
    });
    itemsObserver.observe(list ?? panel, { childList: true, subtree: true });
    signal.addEventListener("abort", () => itemsObserver.disconnect(), { once: true });

    // Input adapters: DOM events only write signals
    input.addEventListener(
      "input",
      (event) => {
        // a script that writes the value and says so is not someone typing
        if (this.filtersTyping && !event.isTrusted) return;
        this.query.set(input.value);
        this.activeIndex.set(this.autoHighlight ? 0 : -1);
        if (this.managesPanel && !this.#inlinePanel()) {
          this.open.set(input.value.length >= this.#minLength());
        }
      },
      { signal },
    );

    input.addEventListener("keydown", (event) => this.#onKeydown(event), { signal });

    if (this.#inlinePanel()) {
      // Inline variant: a panel without [popover] renders in flow and is
      // always open; there is nothing to show, hide, or light-dismiss
      this.open.set(true);
      input.setAttribute("aria-expanded", "true");
    } else if (this.managesPanel) {
      if (this.openOnFocus) {
        input.addEventListener(
          "focus",
          () => {
            if (this.locked) return;
            if (this.filtersTyping) this.query.set("");
            if (this.filtersTyping || input.value.length >= this.#minLength()) this.open.set(true);
          },
          { signal },
        );
        // after a pick or Escape the field still has focus, so a click asks for the list again
        input.addEventListener(
          "click",
          () => {
            if (!this.filtersTyping || this.locked || this.open.get()) return;
            this.query.set("");
            this.open.set(true);
          },
          { signal },
        );
      }

      // Outside pointerdown closes; inside the panel it must not steal focus
      document.addEventListener(
        "pointerdown",
        (event) => {
          if (!(event.target instanceof Node)) return;
          if (this.contains(event.target)) return;
          this.open.set(false);
        },
        { signal },
      );

      this.addEventListener(
        "focusout",
        (event) => {
          const next = event.relatedTarget;
          if (next instanceof Node && this.contains(next)) return;
          this.open.set(false);
        },
        { signal },
      );
    } else if (panel instanceof HTMLDialogElement) {
      // Native <dialog> surface: mirror the dialog-lifecycle events
      this.addEventListener(
        "zazz:dialog-open",
        (event) => {
          if (event.target !== panel) return;
          this.open.set(true);
          input.focus();
        },
        { signal },
      );
      this.addEventListener(
        "zazz:dialog-close",
        (event) => {
          if (event.target !== panel) return;
          this.open.set(false);
        },
        { signal },
      );
    } else {
      // Native popover="auto" surface owns open/close; mirror it
      panel.addEventListener(
        "toggle",
        (event) => {
          const opened = (event as ToggleEvent).newState === "open";
          this.open.set(opened);
          if (opened) input.focus();
        },
        { signal },
      );
    }

    // Keep focus in the input. List rows are not focusable, so a mousedown on
    // one blurs the input, and the resulting focusout closes the panel (and, in
    // combobox, reverts the query) *before* the click that commits, and the
    // commit's own input.focus() then re-fires the focus handler that reopens
    // it. mousedown, not pointerdown: preventing pointerdown would also cancel
    // touch panning inside the scrollable panel. Scoped to the list rather than
    // the whole panel so native scrollbar dragging and header text selection
    // survive. Suppressing focus transfer does not suppress the click, so link
    // and invoker items still activate.
    panel.addEventListener(
      "mousedown",
      (event) => {
        if (!(event.target instanceof Element)) return;
        if (event.target.closest("input, textarea, select, [contenteditable]")) return;
        if (!event.target.closest(this.partSelector("list"))) return;
        event.preventDefault();
      },
      { signal },
    );

    // Item click = commit (the mousedown guard above keeps focus in the input,
    // so no focusout races the click)
    panel.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Element)) return;
        const item = event.target.closest<HTMLElement>(this.partSelector("item"));
        if (item && !item.hidden && !this.locked) this.commit(item, "pointer");
      },
      { signal },
    );

    // Output adapter 1: panel visibility and expanded state (the inline
    // variant is unconditionally open, so it binds no visibility effect)
    if (this.#inlinePanel()) {
      // Nothing to drive
    } else if (this.managesPanel) {
      effect(
        () => {
          const opened = this.#shown.get();
          input.setAttribute("aria-expanded", String(opened));
          if (opened && !this.#panelOpen()) panel.showPopover();
          else if (!opened && this.#panelOpen()) panel.hidePopover();
          if (!opened) this.activeIndex.set(-1);
        },
        { signal },
      );
    } else {
      effect(
        () => {
          input.setAttribute("aria-expanded", String(this.open.get()));
        },
        { signal },
      );
    }

    // Output adapter 2: ranking, visibility, highlight, activedescendant.
    // All three signals are read up front so every run tracks the same set;
    // `open` both gates and subscribes.
    effect(
      () => {
        const open = this.#shown.get();
        const query = this.query.get();
        const active = this.activeIndex.get();

        // Re-filtering the list while the popover is still fading out is the
        // visible "flash on close": committing or reverting clears the query,
        // and the rows collapse or re-expand mid-transition. While a
        // self-managed panel is closed nothing is written: the rows keep their
        // last filter state and highlight through the exit transition, and
        // reopening re-ranks in the same microtask drain as showPopover(), so
        // both land before one paint. The inline variant has no panel to fade,
        // and a panel owned by a native surface (command) can become visible
        // before its `toggle` task mirrors `open`, so neither is gated.
        if (!open && this.managesPanel && !this.#inlinePanel()) {
          input.removeAttribute("aria-activedescendant");
          return;
        }

        const { items, ranked, visible } = this.#rank(query);
        const sort = this.ordersByScore;
        for (const verdict of ranked) {
          const item = items[verdict.index];
          item.hidden = verdict.hidden;
          if (sort) item.style.order = String(-Math.round(verdict.score * 1000));
          else if (item.style.order) item.style.removeProperty("order");
        }

        visible.forEach((item, index) => {
          item.id ||= `ui-${prefix}-item-${++typeaheadIdCounter}`;
          if (index === active) item.setAttribute(`data-${this.slotPrefix}-state`, "highlighted");
          else item.removeAttribute(`data-${this.slotPrefix}-state`);
        });

        const highlighted = active >= 0 ? visible[active] : undefined;
        if (highlighted) {
          input.setAttribute("aria-activedescendant", highlighted.id);
          highlighted.scrollIntoView({ block: "nearest" });
        } else {
          input.removeAttribute("aria-activedescendant");
        }
      },
      { signal },
    );
  }

  /**
   * @description The panel's items, in DOM order.
   *
   * @returns Every `<prefix>-item` element in the panel.
   */
  protected items(): HTMLElement[] {
    const panel = this.panel;
    if (!panel) return [];
    return Array.from(panel.querySelectorAll<HTMLElement>(this.partSelector("item"))).filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );
  }

  /**
   * @description The visible items in visual order: score order when
   * `data-<prefix>-sort="score"`, DOM order otherwise, so arrow keys always follow
   * what the user sees.
   *
   * @param items - All items, DOM order.
   * @param ranked - The ranker's verdicts for those items.
   * @returns Visible items in visual order.
   */
  protected visibleItems(
    items: readonly HTMLElement[],
    ranked: readonly RankedItem[],
  ): HTMLElement[] {
    const visible = ranked.filter((verdict) => !verdict.hidden);
    if (this.ordersByScore) visible.sort((a, b) => b.score - a.score || a.index - b.index);
    return visible.map((verdict) => items[verdict.index]);
  }

  /**
   * @description Ranks every item against a query without touching the DOM.
   * Keyboard navigation must not read `item.hidden`: the output effect above
   * deliberately leaves those flags stale while the panel is closed, so a fresh
   * ranking is the only trustworthy filter state.
   *
   * @param query - What the user typed.
   * @returns The items in DOM order, their verdicts, and the visible subset in
   * visual order.
   * @private
   */
  #rank(query: string): {
    items: HTMLElement[];
    ranked: RankedItem[];
    visible: HTMLElement[];
  } {
    this.itemsVersion.get();
    const items = this.items();
    const ranked = rankItems(
      this.filtersItems ? query : "",
      items.map((item) => ({
        value: this.itemValue(item),
        keywords: (item.getAttribute(`data-${this.slotPrefix}-keywords`) ?? "")
          .split(/\s+/)
          .filter(Boolean),
      })),
      this.filtersTyping ? TYPING_MIN_SCORE : 0,
    );
    return { items, ranked, visible: this.visibleItems(items, ranked) };
  }

  /**
   * @description Whether a query leaves the panel empty: no item, and no `empty` slot to say so.
   *
   * @param query - What the user typed.
   * @returns True when there is nothing to open the panel for.
   * @private
   */
  #nothingToShow(query: string): boolean {
    if (this.panel?.querySelector(this.partSelector("empty"))) return false;
    return this.#rank(query).visible.length === 0;
  }

  /**
   * @description The text an item matches and commits with. The text-content
   * fallback excludes `<kbd>` shortcut hints, which are presentation, not
   * value ("Go to docs ⇧⌘D" matches and announces as "Go to docs").
   *
   * @param item - The item element.
   * @returns `data-<prefix>-value` when present, trimmed hint-free text otherwise.
   */
  protected itemValue(item: HTMLElement): string {
    const explicit = item.getAttribute(`data-${this.slotPrefix}-value`);
    if (explicit !== null) return explicit;
    if (!item.querySelector("kbd, ui-kbd-group")) return item.textContent?.trim() ?? "";
    const clone = item.cloneNode(true) as HTMLElement;
    for (const hint of clone.querySelectorAll("kbd, ui-kbd-group")) hint.remove();
    return clone.textContent?.trim() ?? "";
  }

  /**
   * @description Escape with the panel already closed. Autocomplete and command
   * empty the field; combobox overrides this, because its input carries a
   * committed display value rather than the filter.
   */
  protected clearQuery(): void {
    const input = this.searchInput;
    if (!input) return;
    input.value = "";
    this.query.set("");
  }

  /**
   * @description Minimum query length before the panel opens (`data-<prefix>-min-length`).
   *
   * @returns The threshold, 0 by default.
   * @private
   */
  #minLength(): number {
    const raw = Number(this.config("min-length"));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }

  /**
   * @description Whether the panel is the inline variant: rendered in flow
   * without `[popover]`, and therefore always open.
   *
   * @returns True for an inline panel.
   * @private
   */
  #inlinePanel(): boolean {
    return this.managesPanel && this.panel !== null && !this.panel.hasAttribute("popover");
  }

  /**
   * @description Whether the panel popover is currently shown (polyfill-aware).
   *
   * @returns True when open.
   * @private
   */
  #panelOpen(): boolean {
    return this.panel?.matches(":popover-open") ?? false;
  }

  /**
   * @description Keyboard contract on the search input: arrows/Home/End move
   * the highlight, Enter commits it, Escape closes then clears (only when the
   * element manages its own panel: native surfaces own Escape themselves). A
   * `typing` field holds a value, so a second Escape is left to the page.
   *
   * @param event - The keydown event.
   * @private
   */
  #onKeydown(event: KeyboardEvent): void {
    const input = this.searchInput;
    if (!input) return;

    if (event.key === "Escape" && this.managesPanel) {
      // The inline variant has no panel to close: Escape only clears
      if (this.#shown.get() && !this.#inlinePanel()) {
        event.preventDefault();
        this.open.set(false);
      } else if (input.value && !this.filtersTyping && !this.locked) {
        event.preventDefault();
        this.clearQuery();
      }
      return;
    }

    if (this.locked) return;

    const step = listStep(event.key);
    if (step) {
      // Home/End belong to the text caret unless an item is already active
      if ((step === "first" || step === "last") && this.activeIndex.get() < 0) return;
      event.preventDefault();
      if (this.managesPanel && !this.#shown.get()) {
        if (this.filtersTyping) this.query.set("");
        this.open.set(true);
      }
      const count = this.#rank(this.query.get()).visible.length;
      this.activeIndex.set(nextActiveIndex(this.activeIndex.get(), event.key, count));
      return;
    }

    if (event.key === "Enter") {
      const active = this.activeIndex.get();
      const item = active >= 0 ? this.#rank(this.query.get()).visible[active] : undefined;
      if (item) {
        event.preventDefault();
        this.commit(item, "keyboard");
      } else if (this.filtersTyping && !this.#inlinePanel()) {
        // the typed text is the answer
        this.open.set(false);
      }
    }
  }
}

export { TypeaheadElement, rankItems, nextActiveIndex };
export type { ItemFacts, RankedItem };
