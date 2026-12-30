"use strict";

/**
 * @fileoverview Custom browser commands for the claims register. Vitest's
 * `userEvent` has no held-button primitive, and `:active` needs one.
 */

import type { BrowserCommand } from "vite-plus/test/node";

/** The slice of the Playwright command context that reads and drives the whole window. */
interface WithPage {
  page: import("playwright").Page;
}

/**
 * Lets Firefox paint. It finds what is under the mouse from its last painted frame, so a press
 * right after a change lands on what was there before.
 */
async function painted(page: WithPage["page"]): Promise<void> {
  if (page.context().browser()?.browserType().name() !== "firefox") return;
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

export const mouseDown: BrowserCommand<[]> = async (context) => {
  const page = (context as unknown as WithPage).page;
  await painted(page);
  await page.mouse.down();
};

export const mouseUp: BrowserCommand<[]> = async (context) => {
  const page = (context as unknown as WithPage).page;
  await painted(page);
  await page.mouse.up();
};

/**
 * Moves the mouse to the window's right edge, halfway down: off the test frame, or at its very
 * edge when the frame fills the window. A raw move, because `hover()` first waits for its element
 * to be on screen and still, and under load that wait has run out.
 */
export const parkMouse: BrowserCommand<[]> = async (context) => {
  const page = (context as unknown as WithPage).page;
  const { width, height } = page.viewportSize() ?? { width: 1024, height: 800 };
  await page.mouse.move(width - 1, height / 2);
};

/**
 * Emulates a touch-only device (Chromium CDP), so `(hover: hover)` is false.
 * Emulation overrides end with their session, so the
 * session stays open for the page's life.
 */
const cdpSessions = new WeakMap<object, Promise<import("playwright").CDPSession>>();

export const emulateTouch: BrowserCommand<[enabled: boolean]> = async (context, enabled) => {
  const page = (context as unknown as WithPage).page;
  let session = cdpSessions.get(page);
  if (!session) {
    session = page.context().newCDPSession(page);
    cdpSessions.set(page, session);
  }
  const cdp = await session;
  const { width, height } = page.viewportSize() ?? { width: 1024, height: 800 };
  if (enabled) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  } else {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp.send("Emulation.clearDeviceMetricsOverride");
  }
};

/** Emulates forced colors (Windows High Contrast). Chromium only: WebKit has no such mode. */
export const emulateForcedColors: BrowserCommand<[enabled: boolean]> = async (context, enabled) => {
  const page = (context as unknown as WithPage).page;
  await page.emulateMedia({ forcedColors: enabled ? "active" : "none" });
};

/** Holds a finger at a point of the window for `ms`, then lifts it (Chromium CDP). */
export const touchHold: BrowserCommand<[x: number, y: number, ms: number]> = async (
  context,
  x,
  y,
  ms,
) => {
  const page = (context as unknown as WithPage).page;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await new Promise((resolve) => setTimeout(resolve, ms));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
};
