"use strict";

/**
 * @fileoverview List: markers by tag and preset, the item gap and indent, native numbering,
 * nested lists that keep their own marker, and lists inside prose.
 */

import { describe, expect, it } from "vite-plus/test";
import { lengthPx, mount, scale, style, useKit } from "../../../test/browser.ts";

const ITEMS = "<li>One</li><li>Two</li><li>Three</li>";
const marker = (el: Element) => style(el.querySelector("li")!, "list-style-type");
const gapOf = (el: Element) => {
  const [first, second] = [...el.children].map((li) => li.getBoundingClientRect());
  return second!.top - first!.bottom;
};

describe("list", () => {
  useKit();

  it("defaults to discs on ul and menu, and numbers on ol", () => {
    expect(marker(mount(`<ul data-ui="list">${ITEMS}</ul>`))).toBe("disc");
    expect(marker(mount(`<menu data-ui="list">${ITEMS}</menu>`))).toBe("disc");
    expect(marker(mount(`<ol data-ui="list">${ITEMS}</ol>`))).toBe("decimal");
    expect(marker(mount(`<ul>${ITEMS}</ul>`)), "no identity: the reset holds").toBe("none");
  });

  it("maps each preset to a list-style-type, on either tag", () => {
    for (const tag of ["ul", "ol"]) {
      for (const [preset, expected] of [
        ["disc", "disc"],
        ["dash", '"–\u2002"'],
        ["check", '"✓\u2002"'],
        ["decimal", "decimal"],
        ["letters", "lower-alpha"],
        ["roman", "lower-roman"],
        ["none", "none"],
      ]) {
        const list = mount(`<${tag} data-ui="list" data-list-marker="${preset}">${ITEMS}</${tag}>`);
        expect(marker(list), `${tag} ${preset}`).toBe(expected);
        expect(style(list.querySelector("li")!, "display")).toBe("list-item");
        expect(style(list, "padding-inline-start") === "0px", `${tag} ${preset}`).toBe(
          preset === "none",
        );
      }
    }
  });

  it("indents and spaces its items like prose", () => {
    const root = mount(`<div style="width: 400px">
      <ul data-ui="list">${ITEMS}</ul><div data-ui="prose"><ul>${ITEMS}</ul></div></div>`);
    const [list, prose] = root.querySelectorAll("ul");
    expect(style(list!, "padding-inline-start")).toBe(style(prose!, "padding-inline-start"));
    expect(gapOf(list!)).toBeCloseTo(gapOf(prose!), 1);
    expect(gapOf(list!)).toBeGreaterThan(0);
  });

  it("takes --gap and --pl utilities and the hooks", () => {
    const list = mount(`<ul data-ui="list" style="--gap: 4; --pl: 8">${ITEMS}</ul>`);
    expect(gapOf(list)).toBeCloseTo(scale(4), 1);
    expect(Number.parseFloat(style(list, "padding-inline-start"))).toBeCloseTo(scale(8), 1);
    const hooked = mount(
      `<ul data-ui="list" style="--ui-list-gap: 3px; --ui-list-pl: 50px">${ITEMS}</ul>`,
    );
    expect(gapOf(hooked)).toBeCloseTo(3, 1);
    expect(style(hooked, "padding-inline-start")).toBe("50px");
  });

  it("colors the marker, not the text", () => {
    const list = mount(
      `<ul data-ui="list" style="--ui-list-marker-color: rgb(255, 0, 0)">${ITEMS}</ul>`,
    );
    const item = list.querySelector("li")!;
    expect(getComputedStyle(item, "::marker").color).toBe("rgb(255, 0, 0)");
    expect(style(item, "color")).not.toBe("rgb(255, 0, 0)");
  });

  it("a nested list keeps its own marker, whatever the outer preset", () => {
    const list = mount(`<ul data-ui="list" data-list-marker="check"><li>One
      <ul data-ui="list">${ITEMS}</ul><ol data-ui="list">${ITEMS}</ol><ul>${ITEMS}</ul></li></ul>`);
    const nested = [...list.querySelectorAll("li > :is(ul, ol)")];
    expect(nested.map(marker)).toEqual(["disc", "decimal", "none"]);
    expect(Number.parseFloat(style(nested[0]!, "margin-block-start"))).toBeCloseTo(
      lengthPx("0.5lh"),
      1,
    );
  });

  it("inside prose keeps its preset, gap, and indent, and prose's space above it", () => {
    const root = mount(`<div data-ui="prose"><p>Text</p>
      <ul data-ui="list" data-list-marker="check" style="--ui-list-gap: 3px; --ui-list-pl: 50px">${ITEMS}</ul>
      <ul>${ITEMS}</ul></div>`);
    const [list, plain] = root.querySelectorAll("ul");
    expect(marker(list!)).toBe('"✓\u2002"');
    expect(style(list!, "padding-inline-start")).toBe("50px");
    expect(gapOf(list!)).toBeCloseTo(3, 1);
    expect(style(list!, "margin-block-start")).toBe(style(plain!, "margin-block-start"));
    expect(Number.parseFloat(style(list!, "margin-block-start"))).toBeGreaterThan(0);
  });
});
