"use strict";

/**
 * @fileoverview Which handle of `<ui-slider>` a press belongs to
 * (`primitives/slider/slider.ts`).
 */

import { describe, expect, it } from "vite-plus/test";
import { pickHandle } from "./slider.ts";

describe("pickHandle", () => {
  const GRAB = 0.05;

  it("picks the nearest handle", () => {
    expect(pickHandle(0, 0.2, 0.8, GRAB)).toBe("start");
    expect(pickHandle(0.45, 0.2, 0.8, GRAB)).toBe("start");
    expect(pickHandle(0.55, 0.2, 0.8, GRAB)).toBe("end");
    expect(pickHandle(1, 0.2, 0.8, GRAB)).toBe("end");
  });

  it("splits a pair at one value by side", () => {
    expect(pickHandle(0.2, 0.5, 0.5, GRAB)).toBe("start");
    expect(pickHandle(0.8, 0.5, 0.5, GRAB)).toBe("end");
  });

  it("leaves a press on the pair itself undecided", () => {
    expect(pickHandle(0.5, 0.5, 0.5, GRAB)).toBeNull();
    expect(pickHandle(0.47, 0.5, 0.5, GRAB)).toBeNull();
    expect(pickHandle(0.98, 1, 1, GRAB)).toBeNull();
  });
});
