"use strict";

/**
 * @fileoverview Combobox: `data-combobox-slot` parts, the
 * multiselect variant wrapping the control, the highlighted item state, and a read-only field.
 */

import { describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { frame, lengthPx, mount, style, useCss, useKit } from "../../../test/browser.ts";
import "./combobox.ts";

const PARTS = `<div data-combobox-slot="control"><input role="combobox" /><button data-combobox-slot="trigger" type="button"></button></div>
  <div data-combobox-slot="panel" popover="manual">
    <ul role="listbox" data-combobox-slot="list">
      <li role="option" data-combobox-slot="item" data-ui="button" data-button-variant="ghost" data-plain>a</li>
      <li role="option" data-combobox-slot="item" data-ui="button" data-button-variant="ghost" data-combobox-state="highlighted" data-hot>b</li>
    </ul>
  </div>`;

describe("combobox", () => {
  useKit();
  useCss(`[data-ui~="button"], [data-combobox-slot] { transition: none; }`);

  it("sizes the control from the field height and highlights the active item", () => {
    const root = mount(`<div>
      <ui-combobox data-tag>${PARTS}</ui-combobox>
      <div data-ui="combobox" data-attr>${PARTS}</div>
    </div>`);
    for (const selector of ["[data-tag]", "[data-attr]"]) {
      const control = root.querySelector(`${selector} [data-combobox-slot='control']`)!;
      expect(Number.parseFloat(style(control, "block-size")), selector).toBeCloseTo(
        lengthPx("var(--ui-field-h)"),
        1,
      );
      const panel = root.querySelector(`${selector} [data-combobox-slot='panel']`) as HTMLElement;
      panel.showPopover();
      expect(style(panel.querySelector("[data-hot]")!, "background-color"), selector).not.toBe(
        style(panel.querySelector("[data-plain]")!, "background-color"),
      );
      panel.hidePopover();
    }
  });

  it("the multiselect variant lets the control wrap", () => {
    const root = mount(`<ui-combobox data-combobox-variant="multiselect">${PARTS}</ui-combobox>`);
    expect(style(root.querySelector("[data-combobox-slot='control']")!, "flex-wrap")).toBe("wrap");
  });

  it.each(["", `data-combobox-variant="multiselect"`])(
    "never opens or changes while read-only (%s)",
    async (attrs) => {
      mount(
        `<ui-combobox ${attrs}><input type="hidden" data-combobox-slot="value" />${PARTS.replace(
          `role="combobox"`,
          `role="combobox" readonly aria-label="Letter"`,
        ).replace("data-plain", `aria-selected="true" data-plain`)}</ui-combobox>`,
      );
      const field = document.querySelector<HTMLInputElement>('[role="combobox"]')!;
      const value = document.querySelector<HTMLInputElement>('[type="hidden"]')!;
      const panel = document.querySelector("[popover]")!;
      const open = async () => {
        await frame();
        return panel.matches(":popover-open");
      };
      const before = value.value;
      await userEvent.click(field);
      expect(await open()).toBe(false);
      await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
      // not a real key press: WebKit goes back a page on Backspace in a read-only field
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }));
      expect(await open()).toBe(false);
      document.querySelector<HTMLElement>('[data-combobox-slot="trigger"]')!.click();
      expect(await open()).toBe(false);
      document.querySelector<HTMLElement>("[data-hot]")!.click();
      document.querySelector<HTMLElement>('[data-combobox-slot~="tag-remove"]')?.click();
      expect(value.value).toBe(before);
      expect(before).toBe("a");
      field.readOnly = false;
      await userEvent.keyboard("{ArrowDown}");
      expect(await open()).toBe(true);
    },
  );
});
