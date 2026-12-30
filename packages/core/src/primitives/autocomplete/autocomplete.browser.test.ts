"use strict";

/**
 * @fileoverview Autocomplete: `data-autocomplete-slot` parts in
 * tag and attribute form, the highlighted item state, the panel height hook, the `typing` filter,
 * and a read-only field.
 */

import { describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { frame, lengthPx, mount, scale, style, useCss, useKit } from "../../../test/browser.ts";
import "./autocomplete.ts";

const PARTS = `<input data-ui="input" role="combobox" />
  <div data-autocomplete-slot="panel" popover="manual">
    <ul role="listbox" data-autocomplete-slot="list">
      <li role="option" data-autocomplete-slot="item" data-ui="button" data-button-variant="ghost" data-plain>a</li>
      <li role="option" data-autocomplete-slot="item" data-ui="button" data-button-variant="ghost" data-autocomplete-state="highlighted" data-hot>b</li>
    </ul>
  </div>`;

describe("autocomplete", () => {
  useKit();
  useCss(`[data-ui~="button"] { transition: none; }`);

  it("takes a scale number on a tier-only --max-h on the panel", () => {
    const root = mount(`<div style="container-type: inline-size; inline-size: 1200px">
      <ui-autocomplete>
        <input data-ui="input" role="combobox" />
        <div data-autocomplete-slot="panel" popover="manual" style="--max-h--sm: 40"></div>
      </ui-autocomplete>
    </div>`);
    const panel = root.querySelector('[data-autocomplete-slot~="panel"]')!;
    expect(Number.parseFloat(style(panel, "max-block-size"))).toBeCloseTo(scale(40), 1);
  });

  it("styles the panel and the highlighted item in tag and attribute form", () => {
    const root = mount(`<div>
      <ui-autocomplete data-tag>${PARTS}</ui-autocomplete>
      <div data-ui="autocomplete" data-attr>${PARTS}</div>
    </div>`);
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const panel = root.querySelector(
        `${selector} [data-autocomplete-slot='panel']`,
      ) as HTMLElement;
      panel.showPopover();
      expect(Number.parseFloat(style(panel, "max-block-size")), selector).toBeCloseTo(
        lengthPx("var(--ui-autocomplete-panel-max-h)"),
        1,
      );
      expect(style(panel.querySelector("[data-hot]")!, "background-color"), selector).not.toBe(
        style(panel.querySelector("[data-plain]")!, "background-color"),
      );
      panel.hidePopover();
    }
  });

  /** A field that holds a value, over a list of names. */
  const names = ["primary", "primary-foreground", "background", "tertiary"];
  const typeahead = (attrs = "", { input = "", empty = false } = {}) => {
    mount(`<form><ui-autocomplete ${attrs}>
      <input data-ui="input" role="combobox" name="color" aria-label="Color" value="#0ea5e9" ${input} />
      <div data-autocomplete-slot="panel" popover="manual">
        <ul role="listbox" data-autocomplete-slot="list" aria-label="Swatches">
          ${names.map((name) => `<li role="option" data-ui="button" data-button-variant="ghost" data-autocomplete-slot="item">${name}</li>`).join("")}
        </ul>${empty ? `<p data-autocomplete-slot="empty">No results.</p>` : ""}
      </div>
    </ui-autocomplete><button>After</button></form>`);
    const field = document.querySelector("input")!;
    field.form!.addEventListener("submit", (event) => event.preventDefault());
    const panel = document.querySelector<HTMLElement>("[popover]")!;
    const items = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    return {
      field,
      items,
      open: () => {
        const shown = panel.matches(":popover-open");
        expect(field.getAttribute("aria-expanded")).toBe(String(shown));
        return shown;
      },
      shown: () => items.filter((item) => !item.hidden).map((item) => item.textContent),
    };
  };
  const TYPING = `data-autocomplete-filter="typing"`;

  describe("the typing filter", () => {
    it("opens with every item, whatever the field holds, and filters only what is typed", async () => {
      const { field, open, shown } = typeahead(TYPING);
      await userEvent.click(field);
      await frame();
      expect(open()).toBe(true);
      expect(shown()).toEqual(names);
      await userEvent.fill(field, "prim");
      await frame();
      expect(shown()).toEqual(["primary", "primary-foreground"]);
      // closed on a pick, and open again with every item
      await userEvent.keyboard("{ArrowDown}{Enter}");
      await frame();
      expect(open()).toBe(false);
      await userEvent.click(field);
      await frame();
      expect(shown()).toEqual(names);
      await userEvent.keyboard("{Escape}");
      await frame();
      expect(field.value).toBe("primary");
      expect(open()).toBe(false);
      await userEvent.keyboard("{ArrowDown}");
      await frame();
      expect(open()).toBe(true);
      expect(shown()).toEqual(names);
    });

    it("closes while nothing matches, and hides scattered matches", async () => {
      const { field, open, shown } = typeahead(TYPING);
      await userEvent.click(field);
      for (const text of ["#0ea", "red", "rebeccapurple"]) {
        await userEvent.fill(field, text);
        await frame();
        expect(open(), text).toBe(false);
      }
      await userEvent.fill(field, "tert");
      await frame();
      expect(open()).toBe(true);
      expect(shown()).toEqual(["tertiary"]);
      // an arrow key opens it again where nothing matched
      await userEvent.fill(field, "#0ea");
      await userEvent.keyboard("{ArrowDown}");
      await frame();
      expect(open()).toBe(true);
      expect(shown()).toEqual(names);
    });

    it("stays open with nothing to show when there is an empty slot", async () => {
      const { field, open } = typeahead(TYPING, { empty: true });
      await userEvent.click(field);
      await userEvent.fill(field, "#0ea");
      await frame();
      expect(open()).toBe(true);
    });

    it("ignores a script's input event", async () => {
      const { field, open } = typeahead(TYPING);
      field.value = "prim";
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await frame();
      expect(open()).toBe(false);
    });

    it("closes on Enter with nothing highlighted, and Escape keeps the text", async () => {
      const { field, open } = typeahead(TYPING);
      await userEvent.click(field);
      await userEvent.fill(field, "prim");
      await userEvent.keyboard("{Enter}");
      await frame();
      expect(open()).toBe(false);
      expect(field.value).toBe("prim");
      await userEvent.keyboard("{ArrowDown}{Escape}");
      await frame();
      expect(open()).toBe(false);
      const seen: boolean[] = [];
      document.addEventListener("keydown", (event) => seen.push(event.defaultPrevented), {
        once: true,
      });
      await userEvent.keyboard("{Escape}");
      expect(field.value).toBe("prim");
      expect(seen).toEqual([false]);
    });
  });

  it("without it, filters by the field's text and a second Escape empties the field", async () => {
    const { field, open, shown } = typeahead();
    await userEvent.click(field);
    await userEvent.fill(field, "red");
    await frame();
    expect(open()).toBe(true);
    expect(shown().length).toBeGreaterThan(0);
    field.value = "prim";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await frame();
    expect(shown()).toEqual(["primary", "primary-foreground"]);
    await userEvent.keyboard("{Enter}");
    await userEvent.fill(field, "#0ea");
    await frame();
    expect(open()).toBe(true);
    await userEvent.keyboard("{Escape}{Escape}");
    expect(field.value).toBe("");
  });

  it.each(["", TYPING])("never opens or takes a pick while read-only (%s)", async (attrs) => {
    const { field, items, open } = typeahead(attrs, { input: "readonly" });
    await userEvent.click(field);
    await frame();
    expect(open()).toBe(false);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}{Escape}{Escape}");
    await frame();
    expect(open()).toBe(false);
    items[0]!.click();
    expect(field.value).toBe("#0ea5e9");
    // and again once it isn't
    field.readOnly = false;
    await userEvent.keyboard("{ArrowDown}");
    await frame();
    expect(open()).toBe(true);
  });
});
