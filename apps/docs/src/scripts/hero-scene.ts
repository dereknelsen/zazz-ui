/**
 * `<hero-scene>`: the home hero's Unicorn Studio backdrop (components/HeroScene.astro).
 * One scene holds both color schemes and is driven by two variables:
 *
 * - `nightProgress`: 0 is day, about 0.45 sunset, 1 night. It starts at the
 *   page's scheme and eases to the other end when the scheme changes. The
 *   scheme is dark when `<html>` pins `data-theme="dark"`, or pins nothing and
 *   the OS prefers dark. Scrolling down shifts the sky toward sunset by
 *   `SCROLL_SHIFT` (day 0 to 0.44, night 1 to 0.56), complete `SCROLL_END` of
 *   the way to the hero scrolling away: a parallax that tracks the scroll, at
 *   the `--lg` breakpoint (64rem) and up only.
 * - `abductProgress`: 0 to 1 plays the UFO's tractor beam lifting a cow; the
 *   scene draws neither at 0 or at 1. It plays once each time the mouse comes
 *   to rest over the scene for a second or two, at night only (the UFO is not
 *   in the day sky).
 *
 * - `particleVisibility`: shows the birds and the UFO. Off on touch-only
 *   devices (no mouse or trackpad attached), where the UFO has nothing to
 *   follow; the abduction never plays there either.
 *
 * With `prefers-reduced-motion: reduce` the sky changes in one step, does not
 * follow the scroll, and the abduction never plays.
 *
 * A custom element because the site navigates by swapping `<body>`
 * (`data-navigation="swap"`), and a swapped-in page's scripts never run:
 * the element sets up on every connect and destroys its scene on disconnect.
 * HeroScene.astro loads this module on its own page and scripts/islands.ts
 * loads it after a swap. The SDK and scene URLs come from `data-sdk` and
 * `data-scene` (content-hashed, lib/unicorn.ts); the home page starts both
 * loading from `<head>`, so they are usually ready by the time this runs.
 * Until the scene draws, the element shows its sky (`.hero-scene` in
 * site.css), which also stays if the scene fails to load.
 */
import { ZazzElement, defineZazzElement } from "@zazz-ui/core/base/zazz-element.ts";
import { loadSdk, nextFrame, type Scene } from "./unicorn-sdk.ts";

/**
 * The scene's canvas: hidden until it has drawn, then faded in over the sky,
 * slowly enough that the sun, moon, and clouds arrive rather than pop in.
 */
const LAYER = `
  --position: absolute;
  --inset: 0;
  --opacity: 0;
  --transition: var(--default-transition-property-effects);
  --transition-duration: 1s;
`;
/** A full day-to-night change; a change caught halfway takes half as long. */
const NIGHT_MS = 2400;
/**
 * How far toward sunset the sky moves as the page scrolls. Linear in the
 * scroll, since the reader's scrolling is the motion.
 */
const SCROLL_SHIFT = 0.44;
/**
 * The share of the hero's scroll-away distance (top of the page to its bottom
 * edge at the viewport top) by which the shift is complete.
 */
const SCROLL_END = 0.7;
/**
 * How long the sky takes to catch up with the scroll, in seconds: the smooth
 * time of a critically damped spring, which carries the sun and moon past
 * each wheel step instead of jumping with it.
 */
const SCROLL_LAG_S = 0.45;
const ABDUCT_MS = 4500;
/** How long the mouse rests before the beam: a random time in this range. */
const REST_MS = [1000, 2000] as const;

const root = document.documentElement;
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
/**
 * Touch-only devices: no birds, no UFO. `any-` tests every input, so a touch
 * laptop or a tablet with a trackpad keeps them.
 */
const noParticles = matchMedia("not ((any-pointer: fine) and (any-hover: hover))");
/**
 * Below the `--lg` breakpoint (64rem) the hero is short and stacked over the
 * page, and the sky ignores the scroll.
 */
const wide = matchMedia("(width >= 64rem)");
/** The sky ignores the scroll: reduced motion or below `--lg`. */
const scrollStill = () => reducedMotion.matches || !wide.matches;

/** The `nightProgress` of the page's color scheme. */
function night(): 0 | 1 {
  const { theme } = root.dataset;
  if (theme === "dark" || theme === "light") return theme === "dark" ? 1 : 0;
  return prefersDark.matches ? 1 : 0;
}

/** `nightProgress` for a scheme (0 day, 1 night) and a scroll progress. */
const skyAt = (scheme: number, scroll: number) =>
  SCROLL_SHIFT * scroll + (1 - 2 * SCROLL_SHIFT * scroll) * scheme;

/** A gentle ease for the scroll shift: slow off the top, settling at the end. */
const easeInOutSine = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Calls `frame` with the progress (0 to 1) of a `ms` long animation on every
 * animation frame, ending on exactly 1, then `done`. Returns a cancel.
 */
function animate(ms: number, frame: (t: number) => void, done?: () => void): () => void {
  let id = 0;
  let start: number | undefined;
  const tick = (now: number) => {
    start ??= now;
    const t = ms > 0 ? Math.min((now - start) / ms, 1) : 1;
    frame(t);
    if (t < 1) id = requestAnimationFrame(tick);
    else done?.();
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

class HeroScene extends ZazzElement {
  protected setup(signal: AbortSignal): void {
    // A failed load leaves the hero without its backdrop.
    void this.#run(signal).catch(() => {});
  }

  async #run(signal: AbortSignal): Promise<void> {
    const { sdk: sdkUrl, scene: sceneUrl } = this.dataset;
    if (!sdkUrl || !sceneUrl) return;
    const layer = document.createElement("div");
    layer.setAttribute("style", LAYER);
    this.append(layer);
    signal.addEventListener("abort", () => layer.remove(), { once: true });

    let scheme: number = night();
    this.#measure();
    let scroll = scrollStill() ? 0 : this.#scrolled();
    const sdk = await loadSdk(sdkUrl);
    if (signal.aborted) return;
    const scene = await sdk.addScene({
      element: layer,
      filePath: sceneUrl,
      // Only changes where a project id's scene is fetched from; set for production builds regardless.
      production: import.meta.env.PROD,
      initialVariables: {
        nightProgress: skyAt(scheme, scroll),
        abductProgress: 0,
        particleVisibility: !noParticles.matches,
      },
    });
    if (signal.aborted) {
      scene.destroy();
      return;
    }

    const apply = () => scene.setVariable("nightProgress", skyAt(scheme, scroll));
    const stopSky = this.#followScheme(scheme, signal, (value) => {
      scheme = value;
      apply();
    });
    const stopScroll = this.#followScroll(signal, (value) => {
      scroll = value;
      apply();
    });
    const stopBeam = this.#abductAtRest(scene, signal, () => scheme === 1 && !noParticles.matches);
    // A mouse or trackpad connected to, or removed from, a tablet.
    noParticles.addEventListener(
      "change",
      () => scene.setVariable("particleVisibility", !noParticles.matches),
      { signal },
    );
    signal.addEventListener(
      "abort",
      () => {
        stopSky();
        stopScroll();
        stopBeam();
        scene.destroy();
      },
      { once: true },
    );

    // Let the scene draw before it shows.
    await nextFrame();
    await nextFrame();
    layer.style.setProperty("--opacity", "1");
  }

  /**
   * Eases the scheme (0 day, 1 night) to the page's whenever it changes, from
   * wherever the last change left it. `report` hears every value.
   */
  #followScheme(from: number, signal: AbortSignal, report: (value: number) => void): () => void {
    let value = from;
    let target = from;
    let cancel = () => {};
    const set = (next: number) => {
      value = next;
      report(next);
    };
    const render = () => {
      const next = night();
      if (next === target) return;
      target = next;
      cancel();
      if (reducedMotion.matches) return set(next);
      const start = value;
      cancel = animate(NIGHT_MS * Math.abs(next - start), (t) =>
        set(start + (next - start) * easeInOut(t)),
      );
    };

    // The scheme may have changed while the scene loaded.
    render();
    prefersDark.addEventListener("change", render, { signal });
    const observer = new MutationObserver(render);
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => {
      observer.disconnect();
      cancel();
    };
  }

  /** The scroll position at which the shift is complete (`#measure`). */
  #end = 0;

  /** Reads the hero's box: on connect and when it resizes, never per scroll. */
  #measure(): void {
    this.#end = (this.getBoundingClientRect().bottom + scrollY) * SCROLL_END;
  }

  /**
   * The shift's eased progress: 0 at the top of the page, 1 at `#end`. Reads
   * only `scrollY`, so a scroll frame forces no layout.
   */
  #scrolled(): number {
    const t = this.#end > 0 ? Math.min(Math.max(scrollY / this.#end, 0), 1) : 1;
    return easeInOutSine(t);
  }

  /**
   * Springs toward `#scrolled()` while the page scrolls with the hero on
   * screen, reporting once a frame until it settles; past the hero, the
   * spring settles on 0 or 1. The first value, and any while `scrollStill()`
   * (always 0, and no listening), are reported without the spring.
   */
  #followScroll(signal: AbortSignal, report: (value: number) => void): () => void {
    let value = -1;
    let velocity = 0;
    let frame = 0;
    let last = 0;
    let visible = false;
    const step = (now: number) => {
      frame = 0;
      const still = scrollStill();
      const goal = still ? 0 : this.#scrolled();
      let next = goal;
      if (value >= 0 && !still) {
        // A critically damped spring (Game Programming Gems 4, 1.10): eases
        // in and out of each change, frame-rate independent.
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
        const omega = 2 / SCROLL_LAG_S;
        const x = omega * dt;
        const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
        const offset = value - goal;
        const push = (velocity + omega * offset) * dt;
        velocity = (velocity - omega * push) * decay;
        next = goal + (offset + push) * decay;
      }
      const settled = Math.abs(next - goal) < 1e-4 && Math.abs(velocity) < 1e-3;
      if (settled) {
        next = goal;
        velocity = 0;
        last = 0;
      } else {
        last = now;
        frame = requestAnimationFrame(step);
      }
      if (next === value) return;
      value = next;
      report(next);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(step);
    };
    const listen = () => {
      const on = visible && !scrollStill();
      if (on) addEventListener("scroll", schedule, { passive: true });
      else removeEventListener("scroll", schedule);
      schedule();
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      listen();
    });
    observer.observe(this);
    // The hero's height changes with the viewport; layout is clean here.
    const resized = new ResizeObserver(() => {
      this.#measure();
      schedule();
    });
    resized.observe(this);
    reducedMotion.addEventListener("change", listen, { signal });
    wide.addEventListener("change", listen, { signal });
    return () => {
      observer.disconnect();
      resized.disconnect();
      removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }

  /**
   * Plays `abductProgress` once each time the mouse comes to rest over the
   * element while `ready()` holds. The element takes no pointer events (the
   * hero's text sits on top), so the document's are tested against its box.
   */
  #abductAtRest(scene: Scene, signal: AbortSignal, ready: () => boolean): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel: (() => void) | undefined;

    const play = () => {
      if (cancel || !ready() || reducedMotion.matches) return;
      cancel = animate(
        ABDUCT_MS,
        (t) => scene.setVariable("abductProgress", t),
        () => {
          // 1 draws the same as 0: the beam has closed and the cow is gone.
          scene.setVariable("abductProgress", 0);
          cancel = undefined;
        },
      );
    };
    const rest = (event: PointerEvent) => {
      clearTimeout(timer);
      if (event.pointerType === "touch") return;
      const box = this.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      if (!inside) return;
      const [min, max] = REST_MS;
      timer = setTimeout(play, min + Math.random() * (max - min));
    };

    document.addEventListener("pointermove", rest, { signal, passive: true });
    // The mouse left the window: it is not resting over the scene.
    root.addEventListener("pointerleave", () => clearTimeout(timer), { signal });
    return () => {
      clearTimeout(timer);
      cancel?.();
    };
  }
}

defineZazzElement("hero-scene", HeroScene);
