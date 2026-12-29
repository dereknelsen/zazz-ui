"use strict";

/**
 * @fileoverview Checkbox: the bare native control takes a
 * dual-mode `--size` utility over its hook, fills with the primary color when
 * checked, and publishes its focus ring.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { commands, userEvent } from "vite-plus/test/browser/context";
import {
  lengthPx,
  mount,
  parkPointer,
  scale,
  style,
  tabTo,
  useCss,
  useKit,
} from "../../../test/browser.ts";

/** Vitest's `userEvent` can't hold a button down, and `:active` needs one (test/commands.ts). */
const held = commands as unknown as { mouseDown(): Promise<void>; mouseUp(): Promise<void> };

describe("checkbox", () => {
  useKit();
  beforeEach(parkPointer);
  useCss(`input { transition: none; }`);

  it("sizes from the hook or a --size utility and fills when checked", () => {
    const root = mount(`<div>
      <input type="checkbox" data-default />
      <input type="checkbox" data-utility style="--size: 8" />
      <input type="checkbox" data-checked checked />
      <div data-primary style="--bg: var(--color-primary)"></div>
    </div>`);
    const at = (selector: string) => root.querySelector(selector)!;
    expect(Number.parseFloat(style(at("[data-default]"), "inline-size"))).toBeCloseTo(
      lengthPx("var(--ui-checkbox-size)"),
      1,
    );
    expect(Number.parseFloat(style(at("[data-utility]"), "inline-size"))).toBeCloseTo(scale(8), 1);
    expect(style(at("[data-checked]"), "background-color")).toBe(
      style(at("[data-primary]"), "background-color"),
    );
  });

  it("hovering or pressing a checked one keeps its look until its hooks are set", async () => {
    const theme = `--ui-checkbox-bg--checked-hover: rgb(1, 1, 1); --ui-checkbox-border-color--checked-hover: rgb(2, 2, 2); --ui-checkbox-bg--checked-active: rgb(3, 3, 3); --ui-checkbox-border-color--checked-active: rgb(4, 4, 4)`;
    const root = mount(`<div>
      <input type="checkbox" data-unset checked />
      <input type="checkbox" data-own checked style="--ui-checkbox-bg--checked: rgb(8, 8, 8)" />
      <input type="checkbox" data-set checked style="${theme}" />
      <input type="checkbox" data-off style="${theme}" />
      <input type="checkbox" data-reference />
      <input type="checkbox" data-disabled checked disabled style="${theme}" />
      <input type="checkbox" data-partial checked style="--ui-checkbox-bg--checked-hover: rgb(1, 1, 1)" />
    </div>`);
    const at = (selector: string) => root.querySelector<HTMLInputElement>(selector)!;
    const colors = (selector: string) => [
      style(at(selector), "background-color"),
      style(at(selector), "border-block-start-color"),
    ];
    const checked = colors("[data-unset]");
    expect(colors("[data-set]")).toEqual(checked);
    for (const state of ["hover", "active"] as const) {
      const over = async (selector: string) => {
        await userEvent.hover(at(selector));
        if (state === "active") await held.mouseDown();
        const seen = colors(selector);
        // moving off before the release leaves the checked state alone
        await userEvent.hover(document.body);
        if (state === "active") await held.mouseUp();
        return seen;
      };
      expect(await over("[data-unset]"), state).toEqual(checked);
      expect((await over("[data-own]"))[0], state).toBe("rgb(8, 8, 8)");
      expect(await over("[data-set]"), state).toEqual(
        state === "hover" ? ["rgb(1, 1, 1)", "rgb(2, 2, 2)"] : ["rgb(3, 3, 3)", "rgb(4, 4, 4)"],
      );
      expect(await over("[data-off]"), state).toEqual(await over("[data-reference]"));
      expect(await over("[data-disabled]"), state).toEqual(checked);
      // pressed with only the hover hook set: the hovered look holds
      expect(await over("[data-partial]"), state).toEqual(["rgb(1, 1, 1)", checked[1]]);
    }
  });

  it("an indeterminate checkbox takes the checked-hover hooks too", async () => {
    const el = mount(
      `<input type="checkbox" style="--ui-checkbox-bg--checked-hover: rgb(1, 1, 1)" />`,
    ) as HTMLInputElement;
    el.indeterminate = true;
    expect(style(el, "background-color")).not.toBe("rgb(1, 1, 1)");
    await userEvent.hover(el);
    expect(style(el, "background-color")).toBe("rgb(1, 1, 1)");
    await userEvent.unhover(el);
  });

  it("the focus ring survives a --shadow utility", async () => {
    const el = mount(`<input type="checkbox" style="--shadow: 0 4px 8px rgba(0, 0, 0, 0.2)" />`);
    const ring = `0px 0px 0px ${lengthPx("calc(var(--ring-offset-width) + var(--ring-width))")}px`;
    await tabTo(el);
    expect(style(el, "box-shadow")).toContain(ring);
    expect(style(el, "box-shadow")).toContain("0px 4px 8px");
  });
});
