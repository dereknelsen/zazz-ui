"use strict";

/**
 * @fileoverview `<ui-multiselect>` in a form: a click on a reset button restores the trigger's
 * label and the rows. A real click matters: its microtasks run before the browser resets.
 */

import { expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { mount } from "../../../test/browser.ts";
import "./multiselect.ts";

it("a click on reset restores the label and the checked rows", async () => {
  const root = mount(`<form>
    <ui-multiselect>
      <select multiple name="fruit" data-ui="select">
        <option value="a" selected>Apple</option>
        <option value="b">Pear</option>
      </select>
    </ui-multiselect>
    <button type="reset">Reset</button>
  </form>`);
  const label = root.querySelector('[data-multiselect-slot~="label"]')!;
  const boxes = [
    ...root.querySelectorAll<HTMLInputElement>('ui-multiselect input[type="checkbox"]'),
  ];
  expect(label.textContent).toBe("Apple");
  boxes[0]!.click();
  boxes[1]!.click();
  await expect.poll(() => label.textContent).toBe("Pear");
  await userEvent.click(root.querySelector('button[type="reset"]')!);
  await expect.poll(() => label.textContent).toBe("Apple");
  expect(boxes.map((box) => box.checked)).toEqual([true, false]);
});
