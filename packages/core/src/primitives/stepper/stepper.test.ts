"use strict";

/** @fileoverview `canReach`: which steps a person can open, and from where. */

import { describe, expect, it } from "vite-plus/test";
import { canReach, type StepInfo } from "./stepper.ts";

const steps = (...kinds: ("open" | "done" | "off")[]): StepInfo[] =>
  kinds.map((kind) => ({ complete: kind === "done", disabled: kind === "off" }));

describe("canReach", () => {
  it("always goes back, and always stays", () => {
    const all = steps("open", "open", "open");
    expect(canReach(all, 2, 0, true)).toBe(true);
    expect(canReach(all, 2, 1, true)).toBe(true);
    expect(canReach(all, 1, 1, true)).toBe(true);
  });

  it("goes on to the next step, and past complete and disabled ones", () => {
    expect(canReach(steps("open", "open", "open"), 0, 1, true)).toBe(true);
    expect(canReach(steps("open", "done", "off", "done", "open"), 0, 4, true)).toBe(true);
  });

  it("stops at a step in between that isn't complete", () => {
    expect(canReach(steps("open", "open", "open"), 0, 2, true)).toBe(false);
    expect(canReach(steps("open", "done", "open", "done"), 0, 3, true)).toBe(false);
  });

  it("opens any step when the steps have no order", () => {
    expect(canReach(steps("open", "open", "open", "open"), 0, 3, false)).toBe(true);
  });

  it("never opens a disabled step, or one that isn't there", () => {
    for (const linear of [true, false]) {
      expect(canReach(steps("open", "off"), 0, 1, linear)).toBe(false);
      expect(canReach(steps("off", "open"), 1, 0, linear)).toBe(false);
      expect(canReach(steps("open"), 0, 1, linear)).toBe(false);
      expect(canReach(steps("open"), 0, -1, linear)).toBe(false);
    }
  });
});
