"use strict";

/**
 * @fileoverview The resizable group's arithmetic (`resizable-layout.ts`): moving a handle, stops,
 * units, and the saved format.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  isShut,
  layoutCookieName,
  layoutStyle,
  moveHandle,
  parseLayout,
  serializeLayout,
  snapHandle,
  toFlex,
  type PanelModel,
} from "./resizable-layout.ts";

function panel(size: number, options: Partial<PanelModel> = {}): PanelModel {
  return {
    size,
    min: 0,
    max: Infinity,
    collapsed: 0,
    collapsible: false,
    disabled: false,
    unit: "px",
    weight: 1,
    ...options,
  };
}

const total = (sizes: readonly number[]) => sizes.reduce((sum, size) => sum + size, 0);

/** A repeatable random source (mulberry32). */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("moveHandle", () => {
  it("moves the line between two panels", () => {
    expect(moveHandle([panel(200), panel(800)], 0, 1, 50)).toEqual([250, 750]);
    expect(moveHandle([panel(200), panel(800)], 0, 1, -50)).toEqual([150, 850]);
  });

  it("stops at a minimum and a maximum", () => {
    const panels = [panel(200, { min: 150, max: 300 }), panel(800, { min: 100 })];
    expect(moveHandle(panels, 0, 1, 500)).toEqual([300, 700]);
    expect(moveHandle(panels, 0, 1, -500)).toEqual([150, 850]);
  });

  it("pushes the next panel once the nearest is at its minimum", () => {
    const panels = [panel(400), panel(300, { min: 250 }), panel(300, { min: 100 })];
    expect(moveHandle(panels, 0, 1, 150)).toEqual([550, 250, 200]);
  });

  it("collapses past the midpoint and holds the minimum before it", () => {
    const panels = [panel(200, { min: 200, collapsible: true, collapsed: 40 }), panel(800)];
    expect(moveHandle(panels, 0, 1, -79)).toEqual([200, 800]);
    expect(moveHandle(panels, 0, 1, -81)).toEqual([40, 960]);
  });

  it("opens a collapsed panel at its minimum once the drag covers half the gap", () => {
    const panels = [panel(0, { min: 200, collapsible: true }), panel(1000)];
    expect(moveHandle(panels, 0, 1, 99)).toEqual([0, 1000]);
    expect(moveHandle(panels, 0, 1, 101)).toEqual([200, 800]);
    expect(moveHandle(panels, 0, 1, 260)).toEqual([260, 740]);
  });

  it("does not collapse a panel whose freed space has nowhere to go", () => {
    const panels = [panel(200, { min: 200, collapsible: true }), panel(300, { max: 350 })];
    expect(moveHandle(panels, 0, 1, -150)).toEqual([200, 300]);
  });

  it("passes over a disabled panel", () => {
    const panels = [panel(300), panel(300, { disabled: true }), panel(400)];
    expect(moveHandle(panels, 0, 1, 100)).toEqual([400, 300, 300]);
  });

  it("keeps the total, every range, and disabled panels over random groups", () => {
    const next = random(17);
    const upTo = (n: number) => Math.floor(next() * n);
    const broken: unknown[] = [];
    for (let round = 0; round < 40_000; round++) {
      const panels = Array.from({ length: 2 + upTo(4) }, () => {
        const min = upTo(2) ? 20 + upTo(200) : 0;
        const max = upTo(3) ? Infinity : min + upTo(300);
        const collapsible = min > 0 && upTo(3) === 0;
        const collapsed = collapsible && upTo(2) ? upTo(min) : 0;
        const size = collapsible && upTo(3) === 0 ? collapsed : Math.min(max, min + upTo(300));
        return panel(size, { min, max, collapsible, collapsed, disabled: upTo(6) === 0 });
      });
      const before = upTo(panels.length - 1);
      const delta = (next() - 0.5) * 1600;
      const sizes = moveHandle(panels, before, before + 1, delta);
      const sound =
        Math.abs(total(sizes) - total(panels.map((p) => p.size))) < 0.001 &&
        sizes.every((size, index) => {
          const { min, max, collapsed, collapsible, disabled, size: was } = panels[index]!;
          if (disabled && size !== was) return false;
          const shut = collapsible && Math.abs(size - collapsed) < 0.02;
          if ((!shut && size < min - 0.02) || size > max + 0.02) return false;
          const grows = index <= before === delta > 0;
          return grows ? size >= was - 0.02 : size <= was + 0.02;
        });
      // one assertion each is too slow for this many
      if (!sound) broken.push({ panels, before, delta, sizes });
    }
    expect(broken).toEqual([]);
  });
});

describe("snapHandle", () => {
  it("picks the nearest stop", () => {
    const panels = [panel(230, { min: 100 }), panel(770)];
    expect(snapHandle(panels, 0, 1, 0, [150, 250, 500])).toEqual([250, 750]);
  });

  it("reads the stops of the panel after the handle", () => {
    const panels = [panel(700), panel(300, { min: 100 })];
    expect(snapHandle(panels, 0, 1, 1, [200, 340])).toEqual([660, 340]);
  });

  it("ignores stops outside the range, and keeps the sizes without one", () => {
    const panels = [panel(230, { min: 200, max: 400 }), panel(770)];
    expect(snapHandle(panels, 0, 1, 0, [180, 390, 500])).toEqual([390, 610]);
    expect(snapHandle(panels, 0, 1, 0, [180, 500])).toEqual([230, 770]);
  });
});

describe("toFlex", () => {
  it("keeps each panel's unit and the total of the shares", () => {
    const panels = [
      panel(200),
      panel(200, { unit: "%" }),
      panel(300, { unit: "share", weight: 1 }),
      panel(300, { unit: "share", weight: 2 }),
    ];
    expect(toFlex(panels, [250, 150, 450, 150], 1000)).toEqual(["250px", "15%", 2.25, 0.75]);
  });

  it("leaves shares alone when none has a size", () => {
    expect(toFlex([panel(0, { unit: "share", weight: 2 })], [0], 0)).toEqual([2]);
  });
});

describe("isShut", () => {
  it("is only true for a collapsible panel under its minimum", () => {
    expect(isShut(panel(0, { min: 100, collapsible: true }))).toBe(true);
    expect(isShut(panel(0, { min: 100 }))).toBe(false);
    expect(isShut(panel(100, { min: 100, collapsible: true }))).toBe(false);
  });
});

describe("the saved format", () => {
  it("round-trips", () => {
    const layout = {
      v: 1 as const,
      sizes: { a: "312px", b: 1.3, c: "24%" },
      collapsed: { a: true },
    };
    expect(parseLayout(serializeLayout(layout))).toEqual(layout);
  });

  it("rejects another version, broken JSON, and nothing", () => {
    expect(parseLayout('{"v":2,"sizes":{}}')).toBeNull();
    expect(parseLayout("{")).toBeNull();
    expect(parseLayout("null")).toBeNull();
    expect(parseLayout("[]")).toBeNull();
    expect(parseLayout("")).toBeNull();
    expect(parseLayout(undefined)).toBeNull();
  });

  it("drops the values it could not have written", () => {
    const text = JSON.stringify({
      v: 1,
      sizes: { a: "312px; color: red", b: -1, c: "20rem", d: 0, e: "10px", f: null },
      collapsed: { a: "yes", e: true },
    });
    expect(parseLayout(text)).toEqual({ v: 1, sizes: { e: "10px" }, collapsed: { e: true } });
    expect(parseLayout('{"v":1,"sizes":7}')).toEqual({ v: 1, sizes: {}, collapsed: {} });
  });

  it("prints a declaration only for a real size", () => {
    const layout = (size: string | number) => ({
      v: 1 as const,
      sizes: { a: size },
      collapsed: {},
    });
    expect(layoutStyle(layout("312px"), "a")).toBe("flex-basis: 312px");
    expect(layoutStyle(layout("24.5%"), "a")).toBe("flex-basis: 24.5%");
    expect(layoutStyle(layout(1.3), "a")).toBe("flex-grow: 1.3");
    expect(layoutStyle(layout("312px; color: red"), "a")).toBe("");
    expect(layoutStyle(layout("1px"), "b")).toBe("");
    expect(layoutStyle(layout("1px"), "toString")).toBe("");
    expect(layoutStyle(null, "a")).toBe("");
    expect(layoutCookieName("app")).toBe("zazz-resizable-app");
  });
});
