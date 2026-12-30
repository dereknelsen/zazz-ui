"use strict";

/**
 * @fileoverview The `starting` state: `--<utility>--starting` is the value in the
 * element's `@starting-style`, so a `--transition` animates from it to the
 * utility's usual value on first render and when the element leaves
 * `display: none`. A slow linear transition keeps the computed value near its
 * start while the test reads it.
 */

import { describe, expect, it } from "vite-plus/test";
import { entered, frame, mount, style, useKit } from "../../test/browser.ts";

const SLOW = "--transition: opacity 100s linear";

describe("starting state", () => {
  useKit();

  it("transitions from --<utility>--starting on first render", async () => {
    const el = mount(`<p style="--opacity--starting: 0; --opacity: 1; ${SLOW}">x</p>`);
    await entered();
    expect(Number(style(el, "opacity"))).toBeLessThan(0.05);
  });

  it("transitions toward the utility's default when there is no base", async () => {
    const el = mount(`<p style="--opacity--starting: 0; ${SLOW}">x</p>`);
    await entered();
    expect(Number(style(el, "opacity"))).toBeLessThan(0.05);
  });

  it("transitions again when the element leaves display: none", async () => {
    const el = mount(`<p hidden style="--opacity--starting: 0; --opacity: 1; ${SLOW}">x</p>`);
    await frame();
    el.hidden = false;
    await entered();
    expect(Number(style(el, "opacity"))).toBeLessThan(0.05);
  });

  it("is not the resting value: without a transition the element lands on its base", () => {
    const el = mount(`<p style="--opacity--starting: 0; --opacity: 0.5">x</p>`);
    expect(style(el, "opacity")).toBe("0.5");
  });

  it("leaves elements without a starting tier alone", () => {
    const el = mount(`<p style="--opacity: 0.5; ${SLOW}">x</p>`);
    expect(style(el, "opacity")).toBe("0.5");
  });

  // `@starting-style` covers a descendant whose ancestor leaves `display: none`, so a
  // child animates in with its group, and no --group-*--starting tier is needed
  const CHILD = `<p data-child style="--opacity--starting: 0; --opacity: 1; ${SLOW}">x</p>
    <p data-still style="--opacity: 1; ${SLOW}">x</p>`;
  /** The child is near its starting value and on its way; its sibling without a tier never moves. */
  async function expectEntering(root: HTMLElement): Promise<void> {
    await entered();
    const child = root.querySelector("[data-child]")!;
    expect(Number(style(child, "opacity"))).toBeLessThan(0.05);
    expect(child.getAnimations()).toHaveLength(1);
    expect(style(root.querySelector("[data-still]")!, "opacity")).toBe("1");
  }

  it.each([
    ["hidden", (el: HTMLElement, on: boolean) => (el.hidden = !on)],
    ["display: none", (el: HTMLElement, on: boolean) => (el.style.display = on ? "" : "none")],
  ])("a child enters with a group that leaves %s, every time", async (_, show) => {
    const group = mount(`<div data-ui="group">${CHILD}</div>`);
    for (let time = 0; time < 2; time++) {
      show(group, false);
      await frame();
      expect(group.querySelector("[data-child]")!.getAnimations()).toHaveLength(0);
      show(group, true);
      await expectEntering(group);
    }
  });

  it("children stagger with --transition-delay, and settle on their base", async () => {
    const child = (i: number) =>
      `<p style="--opacity--starting: 0; --opacity: 1; --transition: opacity 200ms linear; --transition-delay: ${i * 250}ms">x</p>`;
    const group = mount(`<div data-ui="group" hidden>${child(0)}${child(1)}${child(2)}</div>`);
    await frame();
    group.hidden = false;
    await entered();
    const children = [...group.children];
    expect(children.map((el) => Number(style(el, "opacity")) < 0.5)).toEqual([true, true, true]);
    const ends: number[] = [];
    await Promise.all(
      children.map((el, i) =>
        el.getAnimations()[0]!.finished.then(() => {
          ends.push(i);
        }),
      ),
    );
    expect(ends).toEqual([0, 1, 2]);
    expect(children.map((el) => style(el, "opacity"))).toEqual(["1", "1", "1"]);
  });

  it("a child enters with the popover that holds it", async () => {
    const popover = mount(`<div popover data-ui="group">${CHILD}</div>`);
    for (let time = 0; time < 2; time++) {
      await frame();
      popover.showPopover();
      await expectEntering(popover);
      popover.hidePopover();
      // the kit's popover stays rendered while it closes; the entry replays once it is gone
      await expect.poll(() => style(popover, "display")).toBe("none");
    }
  });

  it.each(["showModal", "show"] as const)(
    "a child enters with a dialog opened by %s()",
    async (open) => {
      const dialog = mount(`<dialog data-ui="dialog group">${CHILD}</dialog>`) as HTMLDialogElement;
      for (let time = 0; time < 2; time++) {
        await frame();
        dialog[open]();
        await expectEntering(dialog);
        dialog.close();
        await expect.poll(() => style(dialog, "display")).toBe("none");
      }
    },
  );
});
