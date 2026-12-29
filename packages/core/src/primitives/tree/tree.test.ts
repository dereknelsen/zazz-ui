"use strict";

/**
 * @fileoverview What each key means in a tree (`treeMove`, `treeCheck`) and which row typed text goes
 * to (`typeAhead`), without a page.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  treeCheck,
  treeMove,
  typeAhead,
  type TreeCheck,
  type TreeMove,
  type TreePosition,
} from "./tree.ts";

const LEAF: TreePosition = {
  rtl: false,
  branch: null,
  onAction: false,
  hasActions: true,
  selects: false,
};
const CLOSED: TreePosition = { ...LEAF, branch: "closed" };
const OPEN: TreePosition = { ...LEAF, branch: "open" };

describe("treeMove", () => {
  it.each<[key: string, move: TreeMove]>([
    ["ArrowDown", "next"],
    ["ArrowUp", "previous"],
    ["Home", "first"],
    ["End", "last"],
  ])("%s is %s wherever focus is, in both directions", (key, move) => {
    for (const branch of [null, "open", "closed"] as const) {
      for (const onAction of [false, true]) {
        for (const rtl of [false, true]) {
          expect(treeMove(key, { ...LEAF, branch, onAction, rtl })).toBe(move);
        }
      }
    }
  });

  it.each<[at: string, position: TreePosition, forward: TreeMove, back: TreeMove]>([
    ["a leaf", LEAF, "next-action", "parent"],
    ["a closed branch with actions", CLOSED, "open", "parent"],
    ["a closed branch without", { ...CLOSED, hasActions: false }, "open", "parent"],
    ["an open branch with actions", OPEN, "next-action", "close"],
    ["an open branch without", { ...OPEN, hasActions: false }, "first-child", "close"],
    ["a leaf's action", { ...LEAF, onAction: true }, "next-action", "previous-action"],
    ["a closed branch's action", { ...CLOSED, onAction: true }, "next-action", "previous-action"],
    ["an open branch's action", { ...OPEN, onAction: true }, "next-action", "previous-action"],
  ])("the side arrows on %s, mirrored in RTL", (_, position, forward, back) => {
    expect(treeMove("ArrowRight", position)).toBe(forward);
    expect(treeMove("ArrowLeft", position)).toBe(back);
    expect(treeMove("ArrowLeft", { ...position, rtl: true })).toBe(forward);
    expect(treeMove("ArrowRight", { ...position, rtl: true })).toBe(back);
  });

  it("* opens the branches at the row's level, and nothing from an action", () => {
    for (const position of [LEAF, CLOSED, OPEN]) {
      expect(treeMove("*", position)).toBe("open-siblings");
      expect(treeMove("*", { ...position, onAction: true })).toBeNull();
    }
  });

  it("Enter selects where the row is a radio or checkbox, and nowhere else", () => {
    for (const position of [LEAF, CLOSED, OPEN]) {
      expect(treeMove("Enter", { ...position, selects: true })).toBe("select");
      expect(treeMove("Enter", position)).toBeNull();
      expect(treeMove("Enter", { ...position, selects: true, onAction: true })).toBeNull();
    }
  });

  it.each([" ", "Tab", "Escape", "a", "PageDown", "F2", "Delete"])("leaves %j alone", (key) => {
    for (const position of [LEAF, CLOSED, OPEN]) {
      for (const selects of [false, true]) {
        expect(treeMove(key, { ...position, selects })).toBeNull();
      }
    }
  });
});

describe("treeCheck", () => {
  const press = (keys: string) => {
    const parts = keys.split("+");
    return {
      key: parts.at(-1)!.replace("Space", " "),
      altKey: parts.includes("Alt"),
      ctrlKey: parts.includes("Ctrl"),
      metaKey: parts.includes("Meta"),
      shiftKey: parts.includes("Shift"),
    };
  };

  it.each<[keys: string, change: TreeCheck | null]>([
    ["Shift+ArrowDown", "toggle-next"],
    ["Shift+ArrowUp", "toggle-previous"],
    ["Shift+Space", "check-range"],
    ["Ctrl+Shift+Home", "check-to-first"],
    ["Ctrl+Shift+End", "check-to-last"],
    ["ArrowDown", null],
    ["Space", null],
    ["a", null],
    ["Shift+A", null],
    ["Shift+Home", null],
    ["Shift+ArrowRight", null],
    ["Ctrl+Home", null],
    ["Ctrl+Space", null],
    ["Ctrl+Shift+ArrowDown", null],
    ["Alt+Shift+ArrowDown", null],
    ["Meta+Shift+ArrowDown", null],
  ])("%s is %s on every platform", (keys, change) => {
    for (const apple of [false, true]) expect(treeCheck(press(keys), apple)).toBe(change);
  });

  it("selects all with Cmd on Apple platforms and Ctrl elsewhere, Caps Lock or not", () => {
    for (const key of ["a", "A"]) {
      expect(treeCheck(press(`Ctrl+${key}`), false)).toBe("check-all");
      expect(treeCheck(press(`Meta+${key}`), true)).toBe("check-all");
      expect(treeCheck(press(`Ctrl+${key}`), true)).toBeNull();
      expect(treeCheck(press(`Meta+${key}`), false)).toBeNull();
      expect(treeCheck(press(`Ctrl+Shift+${key}`), false)).toBeNull();
      expect(treeCheck(press(`Ctrl+Meta+${key}`), true)).toBeNull();
    }
  });
});

describe("typeAhead", () => {
  const FILES = ["src", "Button", "band", "badge", "Émile", "read me"];
  const at = (current: string, typed: string, locale?: string) =>
    FILES[typeAhead(FILES, FILES.indexOf(current), typed, locale)];

  it("goes to the next match, past the end and round to the start", () => {
    expect(at("src", "b")).toBe("Button");
    expect(at("Button", "b")).toBe("band");
    expect(at("read me", "b")).toBe("Button");
    expect(at("src", "s")).toBe("src");
    expect(at("src", "x")).toBeUndefined();
    expect(typeAhead([], -1, "a")).toBe(-1);
    expect(typeAhead(["", "a"], 0, "")).toBe(-1);
  });

  it("one letter repeated goes through its matches; a longer text keeps a row that still matches", () => {
    expect(at("Button", "bb")).toBe("band");
    expect(at("band", "bbb")).toBe("badge");
    expect(at("band", "ba")).toBe("band");
    expect(at("band", "bad")).toBe("badge");
    expect(at("src", "bu")).toBe("Button");
  });

  it("ignores case and accents, composed or not, except where the language counts them", () => {
    expect(at("src", "e")).toBe("Émile");
    expect(at("src", "É")).toBe("Émile");
    expect(at("src", "e\u0301m")).toBe("Émile");
    expect(typeAhead(["x", "ö"], 0, "o", "de")).toBe(1);
    expect(typeAhead(["x", "ö"], 0, "o", "sv")).toBe(-1);
    expect(typeAhead(["x", "İstanbul"], 0, "i", "tr")).toBe(1);
  });
});
