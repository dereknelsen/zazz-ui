"use strict";

/**
 * @fileoverview Timeline: connectors that reach the next marker in every layout and both
 * directions, markers on the first line of text, statuses from the current item, variants,
 * the narrow fallback, and timelines inside prose and inside each other.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  at,
  atWidth,
  below,
  frame,
  lengthPx,
  mount,
  scale,
  settled,
  style,
  useCss,
  useKit,
} from "../../../test/browser.ts";

const LONG = "A longer line of text that wraps onto a second and a third line. ".repeat(3);
const CHECK = `<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M40 144l56 56 128-128" /></svg>`;
const AVATAR = `<span data-ui="avatar"><span data-avatar-slot="fallback">JD</span></span>`;
const VARIANTS = ["info", "success", "warning", "destructive"] as const;

interface Item {
  li?: string;
  marker?: string;
  variant?: string;
  time?: string;
  body?: string;
}

const item = ({ li = "", marker = "", variant, time = "Nov 1", body = "" }: Item = {}): string =>
  `<li ${li}><span data-timeline-slot="marker" aria-hidden="true" ${variant ? `data-timeline-variant="${variant}"` : ""}>${marker}</span>
    ${time ? `<time data-timeline-slot="time" datetime="2026-11-01">${time}</time>` : ""}
    <div data-timeline-slot="content"><h3 data-font="md">Title</h3>${body}</div></li>`;

const timeline = (items: Item[], attributes = ""): string =>
  `<ol role="list" data-ui="timeline" ${attributes}>${items.map(item).join("")}</ol>`;

/** Uneven heights and time widths. */
const UNEVEN: Item[] = [
  { time: "2:32 PM", body: `<p>${LONG}</p>` },
  { time: "Yesterday, 2:20 PM" },
  { time: "May 3", body: `<p>One line.</p>` },
  { time: "May 2" },
];

const LAYOUTS = {
  start: "",
  split: `data-timeline-align="split"`,
  alternate: `data-timeline-align="alternate"`,
  horizontal: `data-timeline-orientation="horizontal"`,
} as const;
type LayoutName = keyof typeof LAYOUTS;
const LAYOUT_NAMES = Object.keys(LAYOUTS) as LayoutName[];

const markersOf = (list: Element) =>
  [...list.children].map((li) => li.querySelector<HTMLElement>(":scope > [data-timeline-slot]")!);
const part = (li: Element, slot: string) =>
  li.querySelector<HTMLElement>(`:scope > [data-timeline-slot="${slot}"]`)!;

const middle = (el: Element) => {
  const box = el.getBoundingClientRect();
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
};

/** The middle of an element's first line of text. */
const lineMiddle = (el: Element) => {
  const range = document.createRange();
  range.selectNodeContents(el);
  const box = [...range.getClientRects()].find((rect) => rect.width > 0)!;
  return (box.top + box.bottom) / 2;
};

/**
 * Where a marker's connector ends, found by hit testing: a pseudo-element answers as its
 * element, and the test's CSS lets only the marked marker answer. Walks from the marker's
 * middle, so a break in the line ends it too.
 */
const connectorEnd = (marker: HTMLElement, horizontal: boolean): number => {
  marker.setAttribute("data-hit", "");
  const { x, y } = middle(marker);
  const sign = horizontal && style(marker, "direction") === "rtl" ? -1 : 1;
  const hit = (d: number) =>
    document.elementFromPoint(horizontal ? x + sign * d : x, horizontal ? y : y + d) === marker;
  let distance = 0;
  while (hit(distance + 0.5)) distance += 0.5;
  marker.removeAttribute("data-hit");
  return distance;
};

/** How far each connector ends from the next marker's middle, in px. */
const misses = (list: Element, horizontal = false): number[] => {
  const markers = markersOf(list).filter((marker) => marker.getClientRects().length > 0);
  return markers.slice(0, -1).map((marker, i) => {
    const from = middle(marker);
    const to = middle(markers[i + 1]!);
    const apart = horizontal ? Math.abs(to.x - from.x) : to.y - from.y;
    return Math.abs(connectorEnd(marker, horizontal) - apart);
  });
};

/** What a marker looks like: enough to tell every status apart. */
const look = (marker: Element) => ({
  bg: style(marker, "background-color"),
  text: style(marker, "color"),
  border: style(marker, "border-top-color"),
  dot: style(marker, "border-top-width", "::before"),
});

const probe = (color: string): string => {
  const el = document.createElement("i");
  el.style.color = color;
  document.body.append(el);
  const value = style(el, "color");
  el.remove();
  return value;
};

describe("timeline", () => {
  useKit();
  useCss(`* { pointer-events: none !important; } [data-hit] { pointer-events: auto !important; }
    body { margin: 0; }`);

  describe.each(["ltr", "rtl"])("%s", (dir) => {
    it.each(LAYOUT_NAMES)("%s: each connector ends at the next marker's middle", async (name) => {
      await atWidth(at("sm"));
      const root = mount(`<div dir="${dir}">${timeline(UNEVEN, LAYOUTS[name])}</div>`);
      const found = misses(root.querySelector("ol")!, name === "horizontal");
      expect(found).toHaveLength(3);
      for (const miss of found) expect(miss).toBeLessThanOrEqual(1);
    });
  });

  it("draws no connector after the last item shown", async () => {
    await atWidth(at("sm"));
    const list = mount(timeline([{}, {}, { li: "hidden" }, { li: "hidden" }]));
    const contents = () => markersOf(list).map((marker) => style(marker, "content", "::after"));
    expect(contents()[0]).not.toBe("none");
    expect(contents()[1]).toBe("none");
    list.children[2]!.removeAttribute("hidden");
    expect(contents()[1]).not.toBe("none");
    expect(contents()[2]).toBe("none");
    expect(misses(list).every((miss) => miss <= 1)).toBe(true);
  });

  it.each([
    ["a dot", ""],
    ["an icon", CHECK],
    ["a number", "3"],
    ["an avatar", AVATAR],
  ])("centers %s on the first line of text", async (_, marker) => {
    await atWidth(at("sm"));
    for (const attributes of [
      "",
      `style="--ui-timeline-marker-size: calc(var(--spacing) * 12)"`,
      LAYOUTS.split,
    ]) {
      const list = mount(timeline([{ marker }, { marker, time: "" }], attributes));
      for (const li of list.children) {
        const first = part(li, "time") ?? li.querySelector("h3")!;
        const off = middle(part(li, "marker")).y - lineMiddle(first);
        expect(Math.abs(off), attributes).toBeLessThanOrEqual(2);
      }
    }
  });

  it("fills the marker with an avatar", () => {
    const list = mount(
      timeline(
        [{ marker: AVATAR }],
        `style="--ui-timeline-marker-size: calc(var(--spacing) * 10)"`,
      ),
    );
    const avatar = list.querySelector("[data-ui=avatar]")!.getBoundingClientRect();
    expect(avatar.width).toBeCloseTo(scale(10), 1);
    expect(avatar.height).toBeCloseTo(scale(10), 1);
  });

  it("takes complete and upcoming from the current item, and swaps them when reversed", () => {
    const items: Item[] = [{}, { li: `aria-current="step"` }, {}];
    const explicit = mount(
      timeline([
        { li: `data-timeline-status="complete"` },
        { li: `data-timeline-status="upcoming"` },
        {},
      ]),
    );
    const [complete, upcoming, none] = markersOf(explicit).map(look);
    expect(new Set([complete, upcoming, none].map((l) => JSON.stringify(l))).size).toBe(3);

    const [first, current, last] = markersOf(mount(timeline(items))).map(look);
    expect([first, last]).toEqual([complete, upcoming]);
    for (const other of [complete, upcoming, none]) expect(current).not.toEqual(other);

    const swapped = markersOf(mount(timeline(items, "reversed"))).map(look);
    expect(swapped).toEqual([upcoming, current, complete]);
  });

  it("colors the line between complete items and up to the current one, in either order", () => {
    const items: Item[] = [{}, {}, { li: `aria-current="step"` }, {}, {}];
    const lines = (attributes: string) =>
      markersOf(mount(timeline(items, attributes)))
        .slice(0, -1)
        .map((marker) => style(marker, "border-inline-start-color", "::after"));
    const done = probe("var(--color-primary)");
    const rest = probe("var(--color-border)");
    expect(lines("")).toEqual([done, done, rest, rest]);
    expect(lines("reversed")).toEqual([rest, rest, done, done]);
  });

  it("ignores aria-current=false, and ranks position, status, then aria-current", () => {
    const plain = look(markersOf(mount(timeline([{}])))[0]!);
    for (const marker of markersOf(mount(timeline([{}, { li: `aria-current="false"` }, {}])))) {
      expect(look(marker)).toEqual(plain);
    }
    const [complete, upcoming, current] = markersOf(
      mount(
        timeline([
          { li: `data-timeline-status="complete"` },
          { li: `data-timeline-status="upcoming"` },
          { li: `aria-current="step"` },
        ]),
      ),
    ).map(look);
    const ranked = markersOf(
      mount(
        timeline([
          { li: `data-timeline-status="upcoming"` },
          { li: `aria-current="step" data-timeline-status="complete"` },
          { li: `data-timeline-status="complete"` },
        ]),
      ),
    ).map(look);
    expect(ranked).toEqual([upcoming, current, complete]);
  });

  it.each(VARIANTS)("%s looks like the matching badge, whatever the status", (variant) => {
    const states = ["", `aria-current="step"`, `data-timeline-status="complete"`];
    const root = mount(`<div><span data-ui="badge" data-badge-variant="${variant}">b</span>
      ${states
        .map((li) =>
          timeline([
            { li, variant, marker: "1" },
            { li, variant },
          ]),
        )
        .join("")}</div>`);
    const badge = root.querySelector("[data-ui=badge]")!;
    for (const list of root.querySelectorAll("ol")) {
      const [filled, dot] = markersOf(list);
      expect(style(filled!, "background-color")).toBe(style(badge, "background-color"));
      expect(style(filled!, "color")).toBe(style(badge, "color"));
      expect(style(dot!, "border-top-color", "::before")).toBe(style(badge, "color"));
    }
  });

  it("split lines every marker up, whatever the length of its time", async () => {
    await atWidth(at("sm"));
    const list = mount(timeline(UNEVEN, LAYOUTS.split));
    const xs = markersOf(list).map((marker) => middle(marker).x);
    for (const x of xs) expect(x).toBeCloseTo(xs[0]!, 1);
    for (const li of list.children) {
      expect(part(li, "time").getBoundingClientRect().right).toBeLessThan(
        middle(part(li, "marker")).x,
      );
      expect(part(li, "content").getBoundingClientRect().left).toBeGreaterThan(
        middle(part(li, "marker")).x,
      );
    }
  });

  it("alternate switches sides, and hidden items don't count", async () => {
    await atWidth(at("sm"));
    const list = mount(timeline([{}, { li: "hidden" }, {}, {}], LAYOUTS.alternate));
    const sides = [...list.children]
      .filter((li) => !li.hasAttribute("hidden"))
      .map((li) => Math.sign(middle(part(li, "content")).x - middle(part(li, "marker")).x));
    expect(sides).toEqual([1, -1, 1]);
    const box = list.getBoundingClientRect();
    expect(middle(markersOf(list)[0]!).x).toBeCloseTo((box.left + box.right) / 2, 0);
  });

  it.each(["split", "alternate", "horizontal"] as const)(
    "%s is the plain vertical layout below sm",
    async (name) => {
      await atWidth(below("sm"));
      const boxes = (attributes: string) => {
        const list = mount(timeline(UNEVEN, attributes));
        return [...list.querySelectorAll("li, [data-timeline-slot]")].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        });
      };
      const plain = boxes("");
      expect(boxes(LAYOUTS[name])).toEqual(plain);
      await atWidth(at("sm"));
      expect(boxes(LAYOUTS[name])).not.toEqual(boxes(""));
    },
  );

  it("follows its nearest container, not the window", async () => {
    await atWidth(at("md"));
    const root = mount(
      `<div style="--container-type: inline-size; --w: 80">${timeline(UNEVEN, LAYOUTS.horizontal)}</div>`,
    );
    const [first, second] = root.querySelectorAll("li");
    expect(second!.getBoundingClientRect().top).toBeGreaterThan(first!.getBoundingClientRect().top);
  });

  it("horizontal items keep their minimum width, and the wrapper scrolls instead of the page", async () => {
    await atWidth(at("sm"));
    const root = mount(
      `<div data-ui="scroll-fade" data-scroll-fade-axis="x" tabindex="0" role="region" aria-label="r"
        style="--overflow-x: auto">${timeline([...UNEVEN, ...UNEVEN], LAYOUTS.horizontal)}</div>`,
    );
    for (const li of root.querySelectorAll("li")) {
      expect(li.getBoundingClientRect().width).toBeGreaterThanOrEqual(scale(40) - 0.5);
    }
    expect(root.scrollWidth).toBeGreaterThan(root.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);

    const wide = mount(timeline(UNEVEN.slice(0, 2), LAYOUTS.horizontal));
    expect(wide.scrollWidth).toBeLessThanOrEqual(wide.clientWidth);
  });

  it("horizontal lines up times and contents, with or without a time", async () => {
    await atWidth(at("sm"));
    const list = mount(timeline([{ time: LONG }, { time: "" }, {}], LAYOUTS.horizontal));
    const tops = [...list.children].map((li) => part(li, "content").getBoundingClientRect().top);
    for (const top of tops) expect(top).toBeCloseTo(tops[0]!, 1);
  });

  it.each(LAYOUT_NAMES)("%s: --gap and the hook give the same layout", async (name) => {
    await atWidth(at("sm"));
    const boxes = (css: string) => {
      const list = mount(timeline(UNEVEN, `${LAYOUTS[name]} style="${css}"`));
      for (const miss of misses(list, name === "horizontal")) expect(miss).toBeLessThanOrEqual(1);
      return [...list.querySelectorAll("[data-timeline-slot]")].map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height].map((n) => Math.round(n * 10) / 10);
      });
    };
    const utility = boxes("--gap: 3");
    expect(utility).toEqual(boxes("--ui-timeline-gap: calc(var(--spacing) * 3)"));
    expect(utility).not.toEqual(boxes(""));
  });

  it("spaces items by the gap, and the content from the marker by its own hook", () => {
    const list = mount(timeline([{}, {}], `style="--gap: 3; --ui-timeline-marker-gap: 30px"`));
    const [first, second] = [...list.children].map((li) => li.getBoundingClientRect());
    expect(second!.top - first!.bottom).toBeCloseTo(scale(3), 1);
    const li = list.children[0]!;
    expect(
      part(li, "content").getBoundingClientRect().left -
        part(li, "marker").getBoundingClientRect().right,
    ).toBeCloseTo(30, 1);
  });

  it("--gap-y sets the vertical gap, and the connector follows it", () => {
    const list = mount(timeline(UNEVEN, `style="--gap-y: 20"`));
    const [first, second] = [...list.children].map((li) => li.getBoundingClientRect());
    expect(second!.top - first!.bottom).toBeCloseTo(scale(20), 1);
    for (const miss of misses(list)) expect(miss).toBeLessThanOrEqual(1);
  });

  it("a nested timeline keeps its own statuses and layout, and its lines stay in its item", async () => {
    await atWidth(at("sm"));
    const nested = timeline([{}, { li: `aria-current="step"` }, {}]);
    const outer = mount(timeline([{ body: nested }, { li: `aria-current="step"` }], LAYOUTS.split));
    const inner = outer.querySelector("ol")!;
    const alone = markersOf(mount(nested)).map(look);
    document.body.replaceChildren(outer);
    expect(markersOf(inner).map(look)).toEqual(alone);
    expect(style(inner, "grid-template-columns").split(" ")).toHaveLength(2);
    for (const miss of [...misses(inner), ...misses(outer)]) expect(miss).toBeLessThanOrEqual(1);
    expect(inner.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      outer.children[0]!.getBoundingClientRect().bottom + 0.5,
    );
  });

  it("inside prose, items take no margin or indent from it", () => {
    const root = mount(`<div><div data-ui="prose"><p>Text</p>${timeline(UNEVEN)}</div></div>`);
    const list = root.querySelector("ol")!;
    expect(style(list, "padding-inline-start")).toBe("0px");
    expect(style(list, "list-style-type")).toBe("none");
    for (const li of list.children) expect(style(li, "margin-block-start")).toBe("0px");
    for (const miss of misses(list)) expect(miss).toBeLessThanOrEqual(1);
  });

  it("a connector grows with details opened in its item", async () => {
    const list = mount(
      timeline([{ body: `<details><summary>More</summary><p>${LONG}</p></details>` }, {}]),
    );
    const marker = markersOf(list)[0]!;
    const before = connectorEnd(marker, false);
    list.querySelector("details")!.open = true;
    await frame();
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    await settled(list);
    expect(connectorEnd(marker, false)).toBeGreaterThan(before + lengthPx("1lh"));
    expect(misses(list)[0]).toBeLessThanOrEqual(1);
  });
});
