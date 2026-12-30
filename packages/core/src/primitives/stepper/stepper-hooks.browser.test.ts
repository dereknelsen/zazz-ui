"use strict";

/**
 * @fileoverview How a stepper looks, from its markup alone: connectors that end a gap from both
 * markers in every layout, statuses from the current step, the switch to compact, the hooks,
 * forced colors, and touch.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { commands, server } from "vite-plus/test/browser/context";
import {
  at,
  atWidth,
  below,
  frame,
  lengthPx,
  mount,
  scale,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const held = commands as unknown as { emulateForcedColors(enabled: boolean): Promise<void> };

interface Step {
  li?: string;
  trigger?: string;
  marker?: string;
  title?: string;
  description?: string;
}

const step = ({ li = "", trigger = "", marker = "", title = "Step", description }: Step): string =>
  `<li ${li}><a data-stepper-slot="trigger" href="/page" ${trigger}>
    <span data-stepper-slot="marker" aria-hidden="true">${marker}</span>
    <span data-stepper-slot="title">${title}</span>
    <span data-stepper-slot="complete-label">, completed</span>
    <span data-stepper-slot="error-label">, needs attention</span></a>
    ${description ? `<span data-stepper-slot="description">${description}</span>` : ""}</li>`;

const SUMMARY = `<p data-stepper-slot="summary" aria-hidden="true">Step <span data-stepper-slot="summary-index"></span> of <span data-stepper-slot="summary-total"></span></p>`;

const stepper = (steps: Step[], attributes = ""): string =>
  `<nav data-ui="stepper" aria-label="Progress" ${attributes}><ol data-stepper-slot="list" role="list">${steps.map(step).join("")}</ol>${SUMMARY}</nav>`;

/** Four steps with `current` marked, and any one of them changed. */
const four = (current: number, changes: Record<number, Step> = {}): Step[] =>
  ["Cart", "Address", "Payment", "Review"].map((title, i) => ({
    title,
    trigger: i === current ? `aria-current="step"` : "",
    ...changes[i],
  }));

const part = (root: Element, name: string) => [
  ...root.querySelectorAll<HTMLElement>(`[data-stepper-slot="${name}"]`),
];
const box = (el: Element) => el.getBoundingClientRect();
const middle = (el: Element) => {
  const { left, right, top, bottom } = box(el);
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
};

const color = (value: string): string => {
  const probe = document.createElement("i");
  probe.style.cssText = `forced-color-adjust: none; color: ${value}`;
  document.body.append(probe);
  const computed = style(probe, "color");
  probe.remove();
  return computed;
};

/**
 * Where an item's connector starts and ends, in px along the line from its marker's middle, found
 * by hit testing: a pseudo-element answers as its element, and the test's CSS lets only the
 * marked item's answer.
 */
function connector(li: HTMLElement, vertical: boolean): { start: number; end: number } {
  li.setAttribute("data-hit", "");
  const { x, y } = middle(li.querySelector(`[data-stepper-slot="marker"]`)!);
  const sign = !vertical && style(li, "direction") === "rtl" ? -1 : 1;
  const hit = (d: number) =>
    document.elementFromPoint(vertical ? x : x + sign * d, vertical ? y + d : y) === li;
  let start = 0;
  while (!hit(start) && start < 2000) start += 0.25;
  let end = start;
  while (hit(end)) end += 0.25;
  li.removeAttribute("data-hit");
  return { start, end };
}

/**
 * What each connector leaves at its two ends, from its used size and margins. Hit testing rounds to
 * whole pixels, which is too coarse here.
 */
function gaps(root: Element, { vertical = false, beside = false } = {}): [number, number][] {
  const items = [...root.querySelectorAll<HTMLElement>("ol > li")];
  const px = (li: Element, property: string) => Number.parseFloat(style(li, property, "::before"));
  return items.slice(0, -1).map((li, i) => {
    const marker = box(part(li, "marker")[0]!);
    const next = box(part(items[i + 1]!, "marker")[0]!);
    if (vertical) {
      const top = box(li).top + px(li, "margin-top");
      return [top - marker.bottom, next.top - (top + px(li, "height"))];
    }
    const rtl = style(li, "direction") === "rtl";
    const width = px(li, "width");
    // beside, it fills the item's second column, which ends where the item does
    const start = beside
      ? Math.abs(box(li)[rtl ? "left" : "right"] - box(li)[rtl ? "right" : "left"]) - width
      : px(li, rtl ? "margin-right" : "margin-left");
    const edge = beside ? box(part(li, "title")[0]!) : marker;
    const from = Math.abs(edge[rtl ? "left" : "right"] - box(li)[rtl ? "right" : "left"]);
    const to = Math.abs(next[rtl ? "right" : "left"] - box(li)[rtl ? "right" : "left"]);
    return [start - from, to - (start + width)];
  });
}

const LONG = "Shipping and delivery preferences";
const LAYOUTS = [
  ["under", "", {}],
  ["beside", `data-stepper-label-side="end"`, { beside: true }],
  ["vertical", `data-stepper-orientation="vertical"`, { vertical: true }],
  ["compact", `style="--w: 380px" data-stepper-compact="lg"`, {}],
] as const;

describe("stepper layout", () => {
  useKit();
  useCss(`* { transition: none !important; pointer-events: none !important; }
    li[data-hit]::before { pointer-events: auto !important; } body { margin: 20px; }`);
  afterEach(() => document.documentElement.removeAttribute("dir"));

  describe.each(["ltr", "rtl"])("%s", (dir) => {
    it.each(LAYOUTS)("%s: every connector ends a gap from both markers", async (_, attrs, how) => {
      for (const width of [at("lg") - 60, 1440]) {
        await atWidth(width);
        document.documentElement.dir = dir;
        const root = mount(
          stepper(
            four(2, { 1: { title: LONG, description: "Where it goes and how fast" } }),
            attrs,
          ),
        );
        await frame();
        const gap = lengthPx("var(--ui-stepper-marker-gap)");
        for (const [start, end] of gaps(root, how)) {
          expect(Math.abs(start! - gap), `${width} start`).toBeLessThanOrEqual(1);
          expect(Math.abs(end! - gap), `${width} end`).toBeLessThanOrEqual(1);
        }
      }
    });

    it("the connector is level with the markers, whatever its thickness", async () => {
      await atWidth(1200);
      document.documentElement.dir = dir;
      for (const [name, attrs] of LAYOUTS) {
        const vertical = name === "vertical";
        const root = mount(stepper(four(1), attrs));
        for (const hook of ["connector-border", "connector-complete-border"])
          root.style.setProperty(`--ui-stepper-${hook}`, "10px solid red");
        const li = root.querySelector<HTMLElement>("li")!;
        const { start, end } = connector(li, vertical);
        const { x, y } = middle(part(li, "marker")[0]!);
        const along = ((start + end) / 2) * (dir === "rtl" && !vertical ? -1 : 1);
        li.setAttribute("data-hit", "");
        const covers = (across: number) =>
          document.elementFromPoint(
            vertical ? x + across : x + along,
            vertical ? y + along : y + across,
          ) === li;
        let before = 0;
        let after = 0;
        while (covers(-before - 0.25)) before += 0.25;
        while (covers(after + 0.25)) after += 0.25;
        expect(before + after, name).toBeGreaterThan(8);
        expect(Math.abs(before - after), name).toBeLessThanOrEqual(1);
      }
    });
  });

  it("follows the size and gap hooks, set on one stepper", async () => {
    await atWidth(1200);
    for (const [, attrs, how] of LAYOUTS.slice(0, 3)) {
      const root = mount(stepper(four(1), attrs));
      document.documentElement.style.setProperty("--ui-stepper-marker-size", "60px");
      document.documentElement.style.setProperty("--ui-stepper-marker-gap", "20px");
      expect(box(part(root, "marker")[0]!).width).toBe(60);
      for (const pair of gaps(root, how))
        for (const gap of pair) expect(Math.abs(gap - 20)).toBeLessThanOrEqual(1);
      // the check, and so its stroke, stays the size it was
      expect(
        Number.parseFloat(style(part(root, "marker")[0]!, "inline-size", "::before")),
      ).toBeCloseTo(scale(4), 0);
      document.documentElement.removeAttribute("style");
    }
  });

  it("centers a wrapped label's first line on its marker when they are side by side", async () => {
    await atWidth(1200);
    for (const attrs of [
      `data-stepper-label-side="end" style="--w: 700px"`,
      `data-stepper-orientation="vertical" style="--w: 180px"`,
    ]) {
      const root = mount(stepper(four(1, { 1: { title: `${LONG} ${LONG}` } }), attrs));
      const range = document.createRange();
      range.selectNodeContents(part(root, "title")[1]!);
      const lines = [...range.getClientRects()];
      expect(new Set(lines.map((line) => line.top)).size).toBeGreaterThan(1);
      const first = (lines[0]!.top + lines[0]!.bottom) / 2;
      expect(Math.abs(first - middle(part(root, "marker")[1]!).y)).toBeLessThanOrEqual(1);
    }
  });

  it("keeps its own look inside prose", async () => {
    await atWidth(1200);
    const plain = mount(stepper(four(1)));
    const look = (root: Element) =>
      ["ol", "li + li", "a", "li + li [data-stepper-slot='title']"].map((selector) => {
        const el = root.querySelector(selector)!;
        return [
          style(el, "margin-top"),
          style(el, "padding-left"),
          style(el, "text-decoration-line"),
          style(el, "font-size"),
          style(el, "color"),
          Math.round(box(el).height * 100) / 100,
        ];
      });
    const expected = look(plain);
    const prose = mount(`<div data-ui="prose"><p>Text</p>${stepper(four(1))}</div>`);
    expect(look(prose)).toEqual(expected);
  });
});

describe("stepper status", () => {
  useKit();
  useCss(`* { transition: none !important; }`);

  const looks = (root: Element) =>
    [...root.querySelectorAll("ol > li")].map((li) => {
      const marker = part(li, "marker")[0]!;
      const bg = style(marker, "background-color");
      const label = (name: string) => style(part(li, name)[0]!, "display") !== "none";
      const says = [label("complete-label") && "complete", label("error-label") && "error"];
      const border = style(marker, "border-top-color");
      return [
        ...says.filter(Boolean),
        bg === color("var(--color-primary)") && "filled",
        bg === color("var(--color-destructive)") && "red",
        style(marker, "border-top-width") === "2px" &&
          border === color("var(--color-primary)") &&
          "ring",
      ]
        .filter(Boolean)
        .join(" ");
    });
  const DONE = "complete filled";

  it("follows aria-current when it moves", () => {
    const root = mount(stepper(four(2)));
    expect(looks(root)).toEqual([DONE, DONE, "ring", ""]);
    const triggers = part(root, "trigger");
    triggers[2]!.removeAttribute("aria-current");
    triggers[1]!.setAttribute("aria-current", "step");
    expect(looks(root)).toEqual([DONE, "ring", "", ""]);
  });

  it("the attribute wins over the state, and the state over the order", () => {
    const upcoming = `data-stepper-status="upcoming" data-stepper-state="complete"`;
    const root = mount(
      stepper(
        four(1, {
          0: { li: upcoming },
          2: { li: `data-stepper-state="complete"` },
          3: { li: `data-stepper-state="complete" data-stepper-status="error"` },
        }),
      ),
    );
    expect(looks(root)).toEqual(["", "ring", DONE, "error red"]);
  });

  it("in any order, a step before the current one is complete only when something says so", () => {
    const root = mount(
      stepper(
        four(3, { 1: { li: `data-stepper-status="complete"` } }),
        `data-stepper-linear="false"`,
      ),
    );
    expect(looks(root)).toEqual(["", DONE, "", "ring"]);
  });

  it("a current step in error keeps its mark and gains the ring", () => {
    const root = mount(
      stepper(
        four(1, { 1: { li: `data-stepper-status="error"`, trigger: `aria-current="step"` } }),
      ),
    );
    expect(looks(root)[1]).toBe("error red ring");
  });

  it("a complete step that is current shows its number, and its line stays complete", () => {
    const root = mount(
      stepper(
        four(1, { 1: { li: `data-stepper-state="complete"`, trigger: `aria-current="step"` } }),
      ),
    );
    expect(looks(root)[1]).toBe("ring");
    const line = (i: number) =>
      style(root.querySelectorAll("li")[i]!, "border-top-color", "::before");
    expect(line(1)).toBe(color("var(--color-primary)"));
    expect(line(2)).toBe(color("var(--color-border)"));
  });

  it("an icon takes the number's place, and a check takes the icon's", () => {
    const icon = `<svg viewBox="0 0 24 24"></svg>`;
    const root = mount(stepper(four(1, { 0: { marker: icon }, 2: { marker: icon } })));
    const [done, , upcoming] = part(root, "marker");
    expect(style(done!.firstElementChild!, "display")).toBe("none");
    expect(style(done!, "mask-image", "::before")).toContain("svg");
    expect(style(upcoming!.firstElementChild!, "display")).toBe("block");
    expect(style(upcoming!, "content", "::before")).toBe("none");
  });

  it("each status color comes from its hook", () => {
    const steps = four(1, { 3: { li: `data-stepper-status="error"` } });
    const root = mount(stepper(steps));
    const [done, current, upcoming, error] = part(root, "marker");
    const [, currentTitle, title] = part(root, "title");
    const cases: [hook: string, el: Element, property: string][] = [
      ["marker-bg", upcoming!, "background-color"],
      ["marker-bg--current", current!, "background-color"],
      ["marker-text", upcoming!, "color"],
      ["marker-text--current", current!, "color"],
      ["marker-border-color", upcoming!, "border-top-color"],
      ["marker-border-color--current", current!, "border-top-color"],
      ["marker-complete-bg", done!, "background-color"],
      ["marker-complete-text", done!, "color"],
      ["marker-error-bg", error!, "background-color"],
      ["marker-error-text", error!, "color"],
      ["title-text", title!, "color"],
      ["title-text--current", currentTitle!, "color"],
    ];
    for (const [hook, el, property] of cases) {
      root.style.setProperty(`--ui-stepper-${hook}`, "rgb(1, 2, 3)");
      expect(style(el, property), hook).toBe("rgb(1, 2, 3)");
      root.style.removeProperty(`--ui-stepper-${hook}`);
    }
  });

  it("--gap on the root is the space between its parts", async () => {
    await atWidth(1200);
    const parts = `<div>a</div><div>b</div>`;
    const root = mount(`<ui-stepper>${parts}</ui-stepper>`);
    expect(Number.parseFloat(style(root, "row-gap"))).toBeCloseTo(lengthPx("var(--space-md)"), 1);
    root.setAttribute("style", "--gap: 3");
    expect(Number.parseFloat(style(root, "row-gap"))).toBeCloseTo(scale(3), 1);
    root.setAttribute("style", "--gap: 5px");
    expect(style(root, "row-gap")).toBe("5px");
  });
});

describe("compact", () => {
  useKit();
  useCss(`body { margin: 0; }`);

  const isCompact = (root: Element) => style(part(root, "summary")[0]!, "display") !== "none";

  it("follows data-stepper-compact, and only when horizontal", async () => {
    const cases = [
      ["", "sm"],
      [`data-stepper-compact="md"`, "md"],
      [`data-stepper-compact="lg" data-stepper-label-side="end"`, "lg"],
    ] as const;
    for (const [attrs, tier] of cases) {
      const root = mount(stepper(four(1), attrs));
      await atWidth(at(tier));
      expect(isCompact(root), `${attrs} at ${tier}`).toBe(false);
      await atWidth(below(tier));
      expect(isCompact(root), `${attrs} below ${tier}`).toBe(true);
    }
    await atWidth(360);
    for (const attrs of [`data-stepper-compact="none"`, `data-stepper-orientation="vertical"`]) {
      expect(isCompact(mount(stepper(four(1), attrs))), attrs).toBe(false);
    }
  });

  it("runs from edge to edge, so the first marker is over the start of the title", async () => {
    await atWidth(360);
    for (const dir of ["ltr", "rtl"]) {
      const root = mount(stepper(four(1), `dir="${dir}"`));
      const ends = [part(root, "marker")[0]!, part(root, "marker").at(-1)!].map(box);
      if (dir === "rtl") ends.reverse();
      expect(ends[0]!.left).toBeCloseTo(box(root).left, 1);
      expect(ends[1]!.right).toBeCloseTo(box(root).right, 1);
    }
  });

  it("shows the current title and the count, and keeps the other titles for a screen reader", async () => {
    await atWidth(360);
    const root = mount(stepper(four(1, { 1: { title: `${LONG} ${LONG}` } })));
    const titles = part(root, "title");
    const list = box(root.querySelector("ol")!);
    const current = box(titles[1]!);
    expect(current.width).toBeCloseTo(list.width, 0);
    expect(current.bottom).toBeCloseTo(list.bottom, 0);
    expect(current.top).toBeGreaterThan(box(part(root, "marker")[0]!).bottom);
    expect(titles[1]!.scrollWidth).toBeGreaterThan(titles[1]!.clientWidth);
    for (const title of [titles[0]!, titles[2]!]) {
      expect(style(title, "display")).toBe("block");
      expect(style(title, "visibility")).toBe("visible");
      expect(box(title).width).toBe(1);
    }
    expect(style(part(root, "summary-index")[0]!, "content", "::before")).toBe(
      "counter(stepper-index)",
    );
    // the summary is right under the title, whatever the root's gap is
    root.style.setProperty("--gap", "20");
    await frame();
    expect(Math.abs(box(part(root, "summary")[0]!).top - box(titles[1]!).bottom)).toBeLessThan(1);
    expect(root.scrollWidth).toBeLessThanOrEqual(360);
  });

  it("nothing moves on its way when the layout switches, or when a step changes", async () => {
    await atWidth(1000);
    const host = mount(`<div style="--container-type: inline-size">${stepper(four(1))}</div>`);
    const parts = [...part(host, "marker"), ...part(host, "title"), ...part(host, "summary")];
    const read = () => parts.map((el) => JSON.stringify(box(el)));
    const triggers = part(host, "trigger");
    const go = (to: number) => {
      for (const [i, trigger] of triggers.entries()) {
        if (i === to) trigger.setAttribute("aria-current", "step");
        else trigger.removeAttribute("aria-current");
      }
    };
    for (const change of [
      () => host.style.setProperty("--w", "360px"),
      () => go(2),
      () => host.style.setProperty("--w", "900px"),
      () => go(1),
    ]) {
      change();
      await frame();
      const first = read();
      const running = host.getAnimations({ subtree: true }) as CSSTransition[];
      for (const { transitionProperty } of running) {
        expect(transitionProperty).toMatch(/color|shadow|fill|stroke/);
      }
      for (const animation of running) animation.finish();
      await frame();
      expect(read()).toEqual(first);
    }
  });
});

describe("touch", () => {
  useKit();
  useCss(`* { transition: none !important; }`);
  afterEach(() => document.documentElement.removeAttribute("style"));

  it("a marker keeps its size, and takes a tap across the floor", async () => {
    await atWidth(500);
    document.documentElement.style.setProperty("--_touch-min", "44px");
    const root = mount(`<div style="--p: 10">${stepper(four(1))}</div>`);
    for (const marker of part(root, "marker")) {
      expect(box(marker).height).toBeCloseTo(scale(8), 1);
      const { x, y } = middle(marker);
      const trigger = marker.closest("a");
      for (const [dx, dy] of [
        [-21.5, 0],
        [21.5, 0],
        [0, -21.5],
        [0, 21.5],
      ]) {
        const hit = document.elementFromPoint(x + dx!, y + dy!);
        expect(trigger!.contains(hit), `${dx}, ${dy}`).toBe(true);
      }
    }
  });
});

describe.runIf(server.browser === "chromium")("forced colors", () => {
  useKit();
  useCss(`* { transition: none !important; }`);
  afterEach(() => held.emulateForcedColors(false));

  it("complete, current, and upcoming markers differ, and the connectors stay", async () => {
    await atWidth(1000);
    await held.emulateForcedColors(true);
    const root = mount(stepper(four(1, { 3: { li: `data-stepper-status="error"` } })));
    const [done, current, upcoming, error] = part(root, "marker");
    const canvas = color("Canvas");
    expect(style(done!, "background-color")).toBe(color("CanvasText"));
    expect(style(done!, "background-color", "::before")).toBe(canvas);
    expect(style(current!, "background-image")).toContain(color("Highlight"));
    expect(style(current!, "color")).toBe(color("HighlightText"));
    expect(style(upcoming!, "background-color")).toBe(canvas);
    expect(style(upcoming!, "border-top-color")).toBe(color("CanvasText"));
    expect(style(error!, "content", "::before")).toBe('"!"');
    for (const li of [...root.querySelectorAll("li")].slice(0, 3)) {
      expect(style(li, "border-top-width", "::before")).toBe("2px");
      expect(style(li, "border-top-color", "::before")).not.toBe(canvas);
    }
  });
});
