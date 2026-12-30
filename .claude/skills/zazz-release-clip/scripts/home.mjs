// Checks one home page clip on the review page of a running docs dev server.
// Run from the repo root:
//
//   vp node .claude/skills/zazz-release-clip/scripts/home.mjs \
//     --clip utilities --out <scratchpad>/clips --frames 0,3,6,9,13.9 \
//     --hits "9.5:.hc-utilities__handle" --apart ".a|.b"
//
// --clip     the slug in apps/docs/src/lib/home-clips.ts
// --layouts  wide,tall (default: both)
// --frames   seconds to photograph and measure (dense: every 0.25s is measured anyway)
// --hits     second:selector pairs; the pointer's tip against the target's center, 2px
// --apart    a|b selector pairs whose boxes must never overlap while both are visible
// --engines  chromium,webkit,firefox (default: chromium)
// --base     default http://localhost:4321
//
// Writes <clip>-<layout>-<theme>.png per engine, a contact sheet of the frames.
// Fails on: anything wider than the stage, code under 11px at 390px (tall),
// text clipped by its pane, a missed target, an overlap, or, under reduced
// motion, a running animation or a visible pointer.

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import * as playwright from "playwright";

/** @type {Record<string, string>} */
const args = {};
process.argv.slice(2).forEach((arg, i, all) => {
  const next = all[i + 1];
  if (arg.startsWith("--")) args[arg.slice(2)] = next && !next.startsWith("--") ? next : "true";
});
const { clip, out, base = "http://localhost:4321" } = args;
if (!clip || !out) throw new Error("--clip and --out are required");
const layouts = (args.layouts ?? "wide,tall").split(",");
const frames = (args.frames ?? "0,3,6,9,12").split(",").map(Number);
const hits = (args.hits ?? "")
  .split(",")
  .filter(Boolean)
  .map((hit) => [Number(hit.split(":")[0]), hit.slice(hit.indexOf(":") + 1)]);
const apart = (args.apart ?? "")
  .split(",")
  .filter(Boolean)
  .map((pair) => pair.split("|"));
await mkdir(out, { recursive: true });

const problems = new Set();
const SIZE = { wide: { width: 1280, height: 480 }, tall: { width: 361, height: 520 } };

/** Runs in the page: what's wrong at `at` seconds. */
const measure = ([at, pairs, tall]) => {
  for (const animation of document.querySelector(".hc").getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = at * 1000;
  }
  const found = [];
  const stage = document.querySelector(".hc-stage").getBoundingClientRect();
  const seen = (el) => {
    for (let node = el; node && !node.matches(".hc-stage"); node = node.parentElement)
      if (Number(getComputedStyle(node).opacity) < 0.05) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  for (const el of document.querySelectorAll(".hc-preview *")) {
    if (el.closest(".hc-cursor") || el.closest("style") || !seen(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.right > stage.right + 1 || box.left < stage.left - 1 || box.bottom > stage.bottom + 1)
      found.push(`${el.className} leaves the stage`);
  }
  const code = document.querySelector(".hc-lines");
  if (code) {
    const pane = document.querySelector(".hc-editor").getBoundingClientRect();
    for (const row of code.children)
      if (row.scrollWidth > row.clientWidth + 1) found.push(`"${row.textContent}" is cut off`);
    if (code.getBoundingClientRect().bottom > pane.bottom + 1) found.push("the code is cut off");
    const size = parseFloat(getComputedStyle(code).fontSize);
    if (tall && size < 11) found.push(`code is ${size.toFixed(1)}px on a phone`);
  }
  for (const [a, b] of pairs) {
    const boxes = (s) =>
      [...document.querySelectorAll(s)].filter(seen).map((el) => el.getBoundingClientRect());
    if (
      boxes(a).some((p) =>
        boxes(b).some(
          (q) =>
            p.left < q.right - 1 &&
            q.left < p.right - 1 &&
            p.top < q.bottom - 1 &&
            q.top < p.bottom - 1,
        ),
      )
    )
      found.push(`${a} overlaps ${b}`);
  }
  return found;
};

for (const engine of (args.engines ?? "chromium").split(",")) {
  const browser = await playwright[engine].launch();
  const open = async (layout, options) => {
    const page = await browser.newPage({ viewport: SIZE[layout], ...options });
    page.on("pageerror", (error) => problems.add(`${engine} ${layout}: ${error.message}`));
    await page.goto(`${base}/home-clips/review/?frame&at=0&clip=${clip}&layout=${layout}`);
    await page.waitForSelector("[data-clips-review=ready]", { state: "attached" });
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  const run = async (layout, colorScheme) => {
    const page = await open(layout, { colorScheme });
    const figure = page.locator(".hc");
    if (!(await figure.count())) throw new Error(`no ${layout} composition for "${clip}"`);
    const shots = [];
    for (const at of frames) {
      await page.evaluate(measure, [at, [], false]);
      shots.push([at, (await figure.screenshot()).toString("base64")]);
    }
    if (colorScheme === "light") {
      const length = await page.evaluate(
        () =>
          document.querySelector(".hc-preview").getAnimations()[0].effect.getComputedTiming()
            .duration / 1000,
      );
      for (let at = 0; at <= length; at += 0.25)
        for (const problem of await page.evaluate(measure, [at, apart, layout === "tall"]))
          problems.add(`${engine} ${layout}: ${problem}`);
      for (const [at, target] of hits) {
        await page.evaluate(measure, [at, [], false]);
        const [x, y] = await page.evaluate((target) => {
          const tip = document.querySelector(".hc-cursor").getBoundingClientRect();
          const box = document.querySelector(target).getBoundingClientRect();
          return [tip.left - box.left - box.width / 2, tip.top - box.top - box.height / 2];
        }, target);
        const miss = Math.abs(x) > 2 || Math.abs(y) > 2;
        const line = `${engine} ${layout}: pointer at ${at}s is ${x.toFixed(1)}, ${y.toFixed(1)}px from ${target}`;
        if (miss) problems.add(line);
        else console.log("ok  ", line);
      }
    }
    // The contact sheet
    const wide = layout === "wide";
    await page.setViewportSize({ width: wide ? 1500 : 1480, height: 600 });
    await page.setContent(
      `<body style="margin:0;padding:8px;background:#888;font:12px system-ui;display:grid;gap:8px;grid-template-columns:repeat(${wide ? 2 : 4},1fr)">${shots
        .map(
          ([at, png]) =>
            `<div>${at}s<img style="width:100%;display:block" src="data:image/png;base64,${png}"></div>`,
        )
        .join("")}`,
    );
    const path = join(out, `${clip}-${layout}-${colorScheme}-${engine}.png`);
    await page.screenshot({ path, fullPage: true });
    console.log("sheet", path);
    await page.close();
  };
  const reduced = async (layout) => {
    const page = await open(layout, { reducedMotion: "reduce" });
    const { running, pointer } = await page.evaluate(() => ({
      running: document.querySelector(".hc").getAnimations({ subtree: true }).length,
      pointer: [...document.querySelectorAll(".hc-cursor")].some(
        (el) => getComputedStyle(el).display !== "none",
      ),
    }));
    if (running) problems.add(`${engine} ${layout}: ${running} animations under reduced motion`);
    if (pointer) problems.add(`${engine} ${layout}: a pointer under reduced motion`);
    await page
      .locator(".hc")
      .screenshot({ path: join(out, `${clip}-${layout}-reduced-${engine}.png`) });
    await page.close();
  };
  await Promise.all(
    layouts.flatMap((layout) => [run(layout, "light"), run(layout, "dark"), reduced(layout)]),
  );
  await browser.close();
}
for (const problem of problems) console.log("FAIL ", problem);
console.log(problems.size ? "Some checks failed." : "All clip checks passed.");
process.exitCode = problems.size ? 1 : 0;
