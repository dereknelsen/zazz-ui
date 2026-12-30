"use strict";

/**
 * @fileoverview Rich text: a frame that matches the other fields, with the content's focus,
 * validity, and disabled state drawn on it, and heights from one line to a tall area.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import {
  mount,
  parkPointer,
  roundPx,
  scale,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";
import example from "./rich-text.html?raw";
import line from "./rich-text-line.html?raw";

const field = (attrs = "", rootStyle = "", content = "<p>Text</p>") =>
  `<div data-ui="rich-text" style="${rootStyle}">
    <div data-rich-text-slot="toolbar"><button type="button" data-ui="button">Bold</button></div>
    <div data-ui="prose" data-rich-text-slot="content" contenteditable="true" role="textbox"
      aria-label="Notes" ${attrs}>${content}</div></div>`;
const contentOf = (root: Element) =>
  root.querySelector<HTMLElement>("[data-rich-text-slot~='content']")!;

describe("rich text", () => {
  useKit();
  beforeEach(parkPointer);
  useCss(`[data-ui~="rich-text"], [data-ui~="textarea"] { transition: none !important; }`);

  it("draws the same surface, border, and radius as a textarea", () => {
    const root = mount(`<div>${field()}<textarea data-ui="textarea"></textarea></div>`);
    const frame = root.querySelector("[data-ui~='rich-text']")!;
    const area = root.querySelector("textarea")!;
    for (const property of [
      "background-color",
      "color",
      "border-top-color",
      "border-top-width",
      "border-top-left-radius",
    ])
      expect(style(frame, property), property).toBe(style(area, property));
    for (const property of ["font-size", "line-height", "padding-top", "padding-left"])
      expect(roundPx(style(contentOf(frame), property)), property).toBe(
        roundPx(style(area, property)),
      );
  });

  it("rings the frame for the text's focus, and leaves a toolbar control to its own", async () => {
    const root = mount(field());
    const rest = style(root, "border-top-color");
    const shadow = style(root, "box-shadow");
    root.querySelector("button")!.focus();
    await settled(root);
    expect(style(root, "border-top-color")).toBe(rest);
    expect(style(root, "box-shadow")).toBe(shadow);
    contentOf(root).focus();
    await settled(root);
    expect(style(root, "border-top-color")).not.toBe(rest);
    expect(style(root, "box-shadow")).not.toBe(shadow);
    expect(style(contentOf(root), "outline-style")).toBe("none");
  });

  it('follows aria-invalid="true" and aria-disabled="true" on the content', () => {
    const plain = mount(field('aria-invalid="false" aria-disabled="false"'));
    const [bg, border] = [style(plain, "background-color"), style(plain, "border-top-color")];
    expect(style(plain, "opacity")).toBe("1");
    const invalid = mount(field('aria-invalid="true"'));
    expect(style(invalid, "background-color")).not.toBe(bg);
    expect(style(invalid, "border-top-color")).not.toBe(border);
    expect(style(mount(field('aria-disabled="true"')), "opacity")).toBe("0.5");
  });

  it("shows the field's error in place of the hint while the content is invalid", async () => {
    const root = mount(`<div data-ui="field">
      <span data-field-slot="label">Notes</span>
      ${field('aria-invalid="false"')}
      <div data-field-slot="description">
        <span data-field-slot="hint">Hint</span><span data-field-slot="error">Error</span>
      </div>
    </div>`);
    const [hint, error] = ["hint", "error"].map((slot) =>
      root.querySelector<HTMLElement>(`[data-field-slot="${slot}"]`)!,
    );
    expect([style(hint!, "visibility"), style(error!, "visibility")]).toEqual([
      "visible",
      "hidden",
    ]);
    root.querySelector("[data-rich-text-slot='content']")!.setAttribute("aria-invalid", "true");
    await settled(hint!);
    await settled(error!);
    expect([style(hint!, "visibility"), style(error!, "visibility")]).toEqual([
      "hidden",
      "visible",
    ]);
  });

  it("is as high as an input for one line, and grows from --ui-rich-text-min-h", () => {
    const root = mount(`<div>${line}<input data-ui="input" /></div>`);
    const height = (el: Element) => el.getBoundingClientRect().height;
    expect(height(root.querySelector("[data-ui~='rich-text']")!)).toBeCloseTo(
      height(root.querySelector("input")!),
      0,
    );
    const tall = mount(field("", "--ui-rich-text-min-h: calc(var(--spacing) * 40)"));
    expect(height(contentOf(tall))).toBeCloseTo(scale(40) - 2, 0);
    const capped = mount(field("", "--ui-rich-text-max-h: 100px", "<p>x</p>".repeat(20)));
    expect(height(contentOf(capped))).toBeCloseTo(100, 0);
    expect(contentOf(capped).scrollHeight).toBeGreaterThan(100);
  });

  it("composes with prose: spaced blocks, and a bare line stays inline", () => {
    const root = mount(field("", "", "<p>One</p><p>Two</p>"));
    expect(
      Number.parseFloat(style(root.querySelector("p + p")!, "margin-block-start")),
    ).toBeGreaterThan(0);
    const bare = contentOf(mount(field("", "", "one <b>two</b> three")));
    expect(style(bare, "display")).toBe("block");
    expect(bare.innerText).toBe("one two three");
  });

  it("keeps typed text inside the frame", async () => {
    const root = mount(`<div style="width: 200px">${field("", "", "")}</div>`);
    const content = contentOf(root);
    content.focus();
    await userEvent.keyboard("a".repeat(80));
    expect(content.textContent).toContain("aaa");
    expect(root.scrollWidth).toBeLessThanOrEqual(200);
  });

  it("rounds the toolbar's controls concentrically with the frame", () => {
    const root = mount(example);
    const frame = root.querySelector("[data-ui~='rich-text']")!;
    const radius = (el: Element) => Number.parseFloat(style(el, "border-start-start-radius"));
    const toolbar = root.querySelector("[data-rich-text-slot='toolbar']")!;
    const inset =
      Number.parseFloat(style(frame, "border-top-width")) +
      Number.parseFloat(style(toolbar, "padding-top"));
    for (const first of [
      "select",
      "ui-button-group",
      "ui-button-group > button",
      "ui-toggle-group",
      "ui-toggle-group > label",
    ])
      expect(radius(toolbar.querySelector(first)!), first).toBeCloseTo(radius(frame) - inset, 1);
  });

  it("puts the divider between a toolbar and the content on either side", () => {
    const root = mount(field());
    const toolbar = root.querySelector("[data-rich-text-slot='toolbar']")!;
    expect(style(toolbar, "border-bottom-width")).toBe("1px");
    root.append(toolbar);
    expect(style(toolbar, "border-top-width")).toBe("1px");
    expect(style(toolbar, "border-bottom-width")).toBe("0px");
  });
});
