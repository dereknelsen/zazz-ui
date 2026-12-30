/**
 * `<home-clips>`: plays the home page's clips in a carousel
 * (components/HomeClips.astro).
 *
 * - **Loading.** A clip is a fragment at `/home-clips/<slug>/<wide|tall>/`,
 *   fetched when it's needed: the first once the carousel is near and the page
 *   is idle, each next one halfway through the clip before it. It fades in over
 *   its slide's placeholder. Once a slide has arrived, only its clip and the
 *   next one stay in the document.
 * - **Playing.** A clip is CSS animations on one timeline (lib/clip-player.ts).
 *   It starts when its slide has arrived and steps the carousel when it ends.
 *   It runs only while the carousel is playing, on screen, in a visible tab, and
 *   not being dragged.
 * - **The carousel's autoplay** supplies the pause button and the `playing`
 *   state. Its delay is longer than any clip and restarts on every settle, so it
 *   only steps past a clip that never arrived.
 * - **Reduced motion.** Nothing plays by itself, and a clip shows its last frame.
 *
 * A custom element because the site navigates by swapping `<body>`; see
 * hero-scene.ts and islands.ts.
 */
import type { CarouselApi } from "@zazz-ui/core/base/carousel-scroll.ts";
import { ZazzElement, defineZazzElement } from "@zazz-ui/core/base/zazz-element.ts";
import type { UiCarouselElement } from "@zazz-ui/core/primitives/carousel/carousel.ts";
import { clipPlayer, type ClipPlayer } from "../lib/clip-player.ts";
import { clipUrl, type ClipLayout } from "../lib/home-clips.ts";

/** Wide compositions need the room the hero has from its `--lg` breakpoint. */
const wide = matchMedia("(width >= 64rem)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const LAYER = `
  --position: absolute;
  --inset: 0;
  --opacity: 1;
  --opacity--starting: 0;
  --transition: opacity;
  --transition-duration: 0.4s;
`;

/** How far below the screen the carousel is when the first clip is fetched. */
const NEAR = "300px";
/** After a failed fetch, how long the placeholder shows before the next clip. */
const FAILED_MS = 5000;

/** Fetched markup, kept for the page's life; a failed fetch is tried again. */
const cache = new Map<string, Promise<string>>();

function fetchClip(slug: string, layout: ClipLayout): Promise<string> {
  const url = clipUrl(slug, layout);
  let html = cache.get(url);
  if (!html) {
    html = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return response.text();
    });
    html.catch(() => cache.delete(url));
    cache.set(url, html);
  }
  return html;
}

interface Mounted {
  layer: HTMLElement;
  player: ClipPlayer;
}

const hasState = (el: Element, state: string) => el.matches(`[data-carousel-state~="${state}"]`);

class HomeClips extends ZazzElement {
  protected setup(signal: AbortSignal): void {
    const carousel = this.querySelector<UiCarouselElement>("ui-carousel");
    const viewport = carousel?.querySelector('[data-carousel-slot="viewport"]');
    if (!carousel || !viewport) return;
    const slides = [...carousel.querySelectorAll<HTMLElement>("[data-home-clip]")];
    const names = [...this.querySelectorAll<HTMLElement>("[data-home-clips-name]")];

    const mounted = new Map<number, Mounted>();
    let api: CarouselApi | null = null;
    let current = 0;
    let arrived = false;
    let onScreen = false;
    let fill: Animation | null = null;
    let timers: number[] = [];

    const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const clearTimers = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const following = () => (current + 1) % slides.length;

    /** Puts a clip in its slide, stopped at its first frame. */
    const mount = async (index: number): Promise<void> => {
      const slide = slides[index]!;
      if (mounted.has(index)) return;
      const layout = wide.matches ? "wide" : "tall";
      const html = await fetchClip(slide.dataset.homeClip!, layout);
      // The page may have moved on, or changed width, while it loaded
      const wanted = index === current || index === following();
      if (signal.aborted || !wanted || mounted.has(index)) return;
      if (layout !== (wide.matches ? "wide" : "tall")) return mount(index);
      const layer = document.createElement("div");
      layer.setAttribute("style", LAYER);
      layer.innerHTML = html;
      slide.append(layer);
      const player = clipPlayer(layer);
      player.onEnd(() => {
        if (index === current) api?.goToNext();
      });
      mounted.set(index, { layer, player });
      sync();
    };

    const unmount = (index: number) => {
      mounted.get(index)?.layer.remove();
      mounted.delete(index);
    };

    /** Runs the current clip, or holds it, to match what should be happening. */
    const sync = () => {
      clearTimers();
      const wanted = hasState(carousel, "playing");
      const run =
        wanted && arrived && onScreen && !document.hidden && !hasState(viewport, "dragging");
      for (const [index, { player }] of mounted) if (index !== current) player.pause();
      const player = mounted.get(current)?.player;
      if (!player?.duration) {
        fill?.cancel();
        fill = null;
        return;
      }
      const { duration } = player;
      fill ??=
        names[current]
          ?.querySelector(".home-clips__fill")
          ?.animate({ scale: ["0 1", "1 1"] }, { duration, fill: "both" }) ?? null;
      const last = duration - 1;
      if (run) {
        // Stopped on its last frame (below): from the top
        if (player.time >= last) player.time = 0;
        player.play();
        const left = duration / 2 - player.time;
        after(Math.max(0, left), () => void mount(following()).catch(() => {}));
      } else {
        player.pause();
        // Paused by the reader: a clip they step to shows how it ends
        if (!wanted && arrived && !player.time) player.time = last;
      }
      if (fill) {
        fill.currentTime = player.time;
        if (run) fill.play();
        else fill.pause();
      }
    };

    /** The current slide's clip from its first frame; its fetch may fail. */
    const show = () => {
      fill?.cancel();
      fill = null;
      const player = mounted.get(current)?.player;
      if (player) player.time = 0;
      names.forEach((name, index) => {
        if (index === current) name.setAttribute("aria-current", "true");
        else name.removeAttribute("aria-current");
      });
      const index = current;
      mount(index).then(sync, () => {
        clearTimers();
        after(FAILED_MS, () => {
          if (index === current && api?.isPlaying()) api.goToNext();
        });
      });
    };

    const start = () => {
      carousel.addEventListener(
        "zazz:carousel-select",
        (event) => {
          current = (event as CustomEvent<{ index: number }>).detail.index;
          show();
        },
        { signal },
      );

      // A slide has arrived once it fills the viewport, whatever moved it there
      const arrival = new IntersectionObserver(
        (entries) => {
          for (const { target, intersectionRatio } of entries) {
            const index = slides.indexOf(target as HTMLElement);
            if (index === current) arrived = intersectionRatio > 0.98;
            if (intersectionRatio === 0 && index !== current && index !== following()) {
              unmount(index);
            }
          }
          sync();
        },
        { root: viewport, threshold: [0, 0.99] },
      );
      slides.forEach((slide) => arrival.observe(slide));

      const states = new MutationObserver(sync);
      for (const node of [carousel, viewport]) {
        states.observe(node, { attributeFilter: ["data-carousel-state"] });
      }
      document.addEventListener("visibilitychange", sync, { signal });
      const remount = () => {
        for (const index of mounted.keys()) unmount(index);
        if (reducedMotion.matches) api?.stop();
        show();
      };
      wide.addEventListener("change", remount, { signal });
      reducedMotion.addEventListener("change", remount, { signal });

      names.forEach((name, index) =>
        name.addEventListener(
          "click",
          () => {
            // Choosing a clip plays it, also after a pause
            if (!reducedMotion.matches) api?.play();
            api?.interact();
            if (index === current) show();
            else api?.goToSlide(index);
          },
          { signal },
        ),
      );
      signal.addEventListener("abort", () => {
        arrival.disconnect();
        states.disconnect();
      });

      if (!reducedMotion.matches) api?.play();
      show();
    };

    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        void customElements.whenDefined("ui-carousel").then(() => {
          const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200));
          idle(
            () => {
              api = carousel.api;
              if (!signal.aborted && api) start();
            },
            { timeout: 2000 },
          );
        });
      },
      { rootMargin: NEAR },
    );
    near.observe(this);

    const screen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false;
        if (api) sync();
      },
      { threshold: 0.2 },
    );
    screen.observe(carousel);

    signal.addEventListener("abort", () => {
      near.disconnect();
      screen.disconnect();
      clearTimers();
      fill?.cancel();
      for (const index of mounted.keys()) unmount(index);
    });
  }
}

defineZazzElement("home-clips", HomeClips);
