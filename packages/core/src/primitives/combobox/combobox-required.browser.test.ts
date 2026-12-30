"use strict";

/**
 * @fileoverview A required combobox: the visible input is valid only while something is
 * selected, in both variants. The form never submits free text, the field shows its error
 * after interaction only, and the message is the browser's own.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";
import { frame, mount, style, useCss, useKit } from "../../../test/browser.ts";
import type { UiCombobox } from "./combobox.ts";
import "./combobox.ts";

interface Options {
  /** Attributes for the visible input. */
  input?: string;
  /** The rows that start selected. */
  selected?: string[];
}

/** A form holding one combobox, and the parts the tests touch. */
function form(variant: "single" | "multiselect", { input = "required", selected = [] }: Options) {
  const rows = ["Apple", "Banana", "Cherry"]
    .map(
      (name) => `<li role="option" data-combobox-slot="item" data-ui="button"
        data-combobox-value="${name.toLowerCase()}"
        ${selected.includes(name) ? `aria-selected="true"` : ""}>${name}</li>`,
    )
    .join("");
  const root = mount(`<form>
    <fieldset>
      <div data-ui="field">
        <label data-field-slot="label" for="cb">Fruit</label>
        <ui-combobox ${variant === "multiselect" ? `data-combobox-variant="multiselect"` : ""}>
          <input type="hidden" name="fruit" data-combobox-slot="value" />
          <div data-combobox-slot="control">
            <input id="cb" type="text" role="combobox" autocomplete="off" ${input} />
          </div>
          <div data-combobox-slot="panel" popover="manual">
            <ul role="listbox" data-combobox-slot="list">${rows}</ul>
          </div>
        </ui-combobox>
        <div data-field-slot="description">
          <span data-field-slot="error">Pick a fruit.</span>
        </div>
      </div>
    </fieldset>
    <button type="submit">Send</button>
    <button type="reset">Reset</button>
  </form>`) as HTMLFormElement;
  const submits: string[][] = [];
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    submits.push(new FormData(root).getAll("fruit") as string[]);
  });
  return {
    root,
    submits,
    combobox: root.querySelector("ui-combobox") as UiCombobox,
    fieldset: root.querySelector("fieldset")!,
    input: root.querySelector<HTMLInputElement>("#cb")!,
    error: () => style(root.querySelector("[data-field-slot='error']")!, "visibility"),
    item: (name: string) =>
      [...root.querySelectorAll<HTMLElement>("[data-combobox-slot='item']")].find(
        (row) => row.textContent === name,
      )!,
    send: () => userEvent.click(page.getByRole("button", { name: "Send" })),
    reset: () => userEvent.click(page.getByRole("button", { name: "Reset" })),
  };
}

/**
 * Closes the browser's own validation message by taking focus off its field. Firefox's covers
 * what is under the field, the list or the next test's page, and takes the clicks there.
 */
function closeMessage(): void {
  (document.activeElement as HTMLElement | null)?.blur();
}
afterEach(closeMessage);

/** The text this browser gives an empty required field, in its own language. */
function browserMessage(): string {
  const probe = document.createElement("input");
  probe.required = true;
  return probe.validationMessage;
}

describe.each(["single", "multiselect"] as const)("a required %s combobox", (variant) => {
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);

  it("blocks an empty submit, focuses the visible input, and shows the field error", async () => {
    const { submits, input, error, send } = form(variant, {});
    expect(input.matches(":user-invalid"), "before interaction").toBe(false);
    expect(error()).toBe("hidden");
    await send();
    expect(submits).toEqual([]);
    expect(document.activeElement).toBe(input);
    expect(input.matches(":user-invalid")).toBe(true);
    expect(error()).toBe("visible");
    expect(input.validationMessage).toBe(browserMessage());
  });

  it("does not submit uncommitted text on Enter", async () => {
    const { submits, input } = form(variant, {});
    await userEvent.click(input);
    await userEvent.keyboard("App{Enter}");
    expect(submits).toEqual([]);
    expect(input.validationMessage).toBe(browserMessage());
  });

  it("submits once something is picked, and the error clears", async () => {
    const { submits, input, item, error, send } = form(variant, {});
    await send();
    closeMessage();
    await userEvent.click(input);
    await userEvent.click(item("Banana"));
    expect(input.validationMessage).toBe("");
    expect(error()).toBe("hidden");
    // the multiselect panel stays open over the button
    await userEvent.keyboard("{Escape}");
    await send();
    expect(submits).toEqual([["banana"]]);
  });

  it("is valid from the start with a selection in the markup", () => {
    const { root, input } = form(variant, { selected: ["Cherry"] });
    expect(root.checkValidity()).toBe(true);
    expect(input.matches(":user-invalid")).toBe(false);
  });

  it("follows the value property", () => {
    const { root, combobox } = form(variant, {});
    combobox.value = "apple";
    expect(root.checkValidity()).toBe(true);
    combobox.value = "nothing";
    expect(root.checkValidity()).toBe(false);
  });

  it("follows a form reset, to an empty and to a filled default", async () => {
    const empty = form(variant, {});
    empty.combobox.value = "apple";
    await empty.reset();
    await frame();
    expect(empty.root.checkValidity()).toBe(false);
    const filled = form(variant, { selected: ["Cherry"] });
    filled.combobox.value = "";
    expect(filled.root.checkValidity()).toBe(false);
    await filled.reset();
    await frame();
    expect(filled.root.checkValidity()).toBe(true);
    expect(filled.input.value).toBe(variant === "single" ? "Cherry" : "");
    expect(new FormData(filled.root).getAll("fruit")).toEqual(["cherry"]);
  });

  it("leaves a disabled fieldset out of validation", () => {
    const { root, fieldset } = form(variant, {});
    fieldset.disabled = true;
    expect(root.checkValidity()).toBe(true);
    fieldset.disabled = false;
    expect(root.checkValidity()).toBe(false);
  });

  it("follows required being switched on and off later", async () => {
    const { root, input } = form(variant, { input: "" });
    expect(root.checkValidity()).toBe(true);
    input.required = true;
    await frame();
    expect(root.checkValidity()).toBe(false);
    expect(input.validationMessage).toBe(browserMessage());
    input.required = false;
    await frame();
    expect(root.checkValidity()).toBe(true);
    expect(input.hasAttribute("aria-required")).toBe(false);
  });

  it("keeps an error message a script set on the input", () => {
    const { combobox, input } = form(variant, {});
    input.setCustomValidity("Out of stock");
    combobox.value = "apple";
    expect(input.validationMessage).toBe("Out of stock");
  });

  it("puts the input back as authored when the element leaves", () => {
    const { combobox, input } = form(variant, { selected: ["Cherry"] });
    combobox.replaceWith(input);
    expect(input.required).toBe(true);
    expect(input.hasAttribute("aria-required")).toBe(false);
    input.value = "typed";
    expect(input.validationMessage).toBe("");
  });
});

describe("a required multiselect combobox", () => {
  useKit();
  useCss(`*, *::before, *::after { transition: none !important; }`);

  it("still tells assistive technology it is required once something is picked", () => {
    const { input, combobox } = form("multiselect", {});
    expect(input.getAttribute("aria-required")).toBe("true");
    combobox.value = "apple";
    expect(input.getAttribute("aria-required")).toBe("true");
  });

  it("turns invalid again when the last tag is removed", async () => {
    const { root, input, submits, send } = form("multiselect", { selected: ["Apple", "Banana"] });
    await userEvent.click(root.querySelector("[data-combobox-slot~='tag-remove']")!);
    expect(root.checkValidity()).toBe(true);
    await userEvent.keyboard("{Backspace}");
    expect(root.checkValidity()).toBe(false);
    await send();
    expect(submits).toEqual([]);
    expect(input.matches(":user-invalid")).toBe(true);
  });

  it("switches required off through the element while something is selected", () => {
    const { root, input, combobox } = form("multiselect", { selected: ["Apple"] });
    expect(combobox.required).toBe(true);
    combobox.required = false;
    combobox.value = "";
    expect(root.checkValidity()).toBe(true);
    expect(input.required).toBe(false);
    combobox.required = true;
    expect(root.checkValidity()).toBe(false);
  });

  it.each(["single", "multiselect"] as const)(
    "%s: the control takes the invalid border after a failed submit",
    async (variant) => {
      const parts = form(variant, {});
      const control = document.querySelector("[data-combobox-slot='control']")!;
      const rest = style(control, "border-top-color");
      await userEvent.click(document.querySelector("button[type='submit']")!);
      await frame();
      expect(parts).toBeTruthy();
      await expect.poll(() => style(control, "border-top-color")).not.toBe(rest);
      expect(style(control, "border-top-color")).toBe(
        style(document.querySelector("[data-field-slot='error']")!, "color"),
      );
    },
  );
});
