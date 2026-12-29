"use strict";

/**
 * @fileoverview `trackDrag()` in a real engine: which first movement starts a drag, with and
 * without the axis lock, and where `offset` counts from.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { mount } from "../../test/browser.ts";
import { pointerUp } from "../../test/pointer.ts";
import { trackDrag, type DragOptions } from "./gesture.ts";

let controller = new AbortController();

/** Tracks a new element and records every report. */
function track(options: Partial<DragOptions>) {
  controller = new AbortController();
  const target = mount(`<div style="width: 100px; height: 100px"></div>`);
  const log: string[] = [];
  trackDrag(target, {
    axis: "y",
    signal: controller.signal,
    onStart: ({ offset }) => log.push(`start ${offset}`),
    onMove: ({ offset }) => log.push(`move ${offset}`),
    onEnd: ({ offset }) => log.push(`end ${offset}`),
    onCancel: () => log.push("cancel"),
    ...options,
  });
  return { target, log };
}

function fire(target: EventTarget, type: string, x: number, y: number, pointerType = "touch") {
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      isPrimary: true,
      pointerType,
      button: 0,
      clientX: x,
      clientY: y,
      bubbles: true,
    }),
  );
}

describe("trackDrag", () => {
  afterEach(() => controller.abort());

  it("keeps a drag whose first touch movement wobbles across the axis", () => {
    const { target, log } = track({ axis: "y" });
    fire(target, "pointerdown", 50, 50);
    fire(document, "pointermove", 52, 50);
    fire(document, "pointermove", 52, 58);
    fire(document, "pointermove", 52, 70);
    pointerUp({ x: 52, y: 70 }, "touch");
    expect(log).toEqual(["start 0", "move 12", "end 12"]);
  });

  it("leaves a movement that keeps going across the axis to the browser", () => {
    const { target, log } = track({ axis: "y" });
    fire(target, "pointerdown", 50, 50);
    fire(document, "pointermove", 53, 50);
    fire(document, "pointermove", 57, 51);
    fire(document, "pointermove", 57, 90);
    pointerUp({ x: 57, y: 90 }, "touch");
    expect(log).toEqual([]);
  });

  it("claims a touch along the axis at once, and waits out a mouse's wobble", () => {
    const touch = track({ axis: "y" });
    fire(touch.target, "pointerdown", 50, 50);
    fire(document, "pointermove", 50, 51);
    expect(touch.log).toEqual(["start 0"]);
    controller.abort();
    const mouse = track({ axis: "y" });
    fire(mouse.target, "pointerdown", 50, 50, "mouse");
    fire(document, "pointermove", 50, 55, "mouse");
    expect(mouse.log).toEqual([]);
    fire(document, "pointermove", 50, 56, "mouse");
    expect(mouse.log).toEqual(["start 0"]);
  });

  it("without the lock, starts at any first movement and measures from the press", () => {
    const across = track({ axis: "x", lock: false });
    fire(across.target, "pointerdown", 50, 50, "mouse");
    fire(document, "pointermove", 50, 52, "mouse");
    fire(document, "pointermove", 60, 52, "mouse");
    pointerUp({ x: 60, y: 52 });
    expect(across.log).toEqual(["start 0", "move 0", "move 10", "end 10"]);

    controller.abort();
    const fast = track({ axis: "x", lock: false });
    fire(fast.target, "pointerdown", 50, 50, "mouse");
    fire(document, "pointermove", 75, 50, "mouse");
    pointerUp({ x: 75, y: 50 });
    expect(fast.log).toEqual(["start 25", "move 25", "end 25"]);
  });

  it("without the lock, a press that never moves is still a click", () => {
    const { target, log } = track({ axis: "x", lock: false });
    fire(target, "pointerdown", 50, 50, "mouse");
    fire(document, "pointermove", 50, 50, "mouse");
    pointerUp({ x: 50, y: 50 });
    expect(log).toEqual([]);
  });

  it("cancels a drag in flight when its signal aborts", () => {
    const { target, log } = track({ axis: "x", lock: false });
    fire(target, "pointerdown", 50, 50, "mouse");
    fire(document, "pointermove", 60, 50, "mouse");
    controller.abort();
    fire(document, "pointermove", 90, 50, "mouse");
    expect(log).toEqual(["start 10", "move 10", "cancel"]);
  });
});
