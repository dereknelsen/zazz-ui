"use strict";

/**
 * @fileoverview `<ui-embed>`: HTML web component that loads an iframe on request, or runs your
 * own controls on a `<video>`.
 * @description Light-DOM custom element around an iframe and its cover. The iframe carries
 * its address in `data-embed-src` and has no `src`, so the browser asks the other site for
 * nothing. Pressing the cover copies the address to `src`, hides the cover, and moves focus
 * to the iframe, where the reader's next key belongs.
 *
 * The cover is a link to the same content. Without JavaScript it opens that page, and with it
 * a press with a modifier key or the middle button still does, as on any link.
 *
 * Only `http:` and `https:` addresses load. With any other scheme the cover stays a link.
 *
 * An iframe with a `src` and no cover needs none of this; the element is then only the frame.
 *
 * **Video.** Around a `<video controls>` with a `controls` slot, the script takes the `controls`
 * attribute off and shows the slot instead. The buttons, toggles, and range input in it work by
 * slot, and each one is optional. Pressing the picture plays or pauses, the left and right arrows on
 * the seek bar move five seconds, and the bar fades while the video plays and the pointer rests.
 * A control the browser or the video can't back (picture in picture, captions with no track)
 * gets `hidden`. An iframe from another site keeps that site's controls.
 *
 * Configuration:
 * - `data-embed-src` (on the iframe): The address to load. A provider's own options go in it,
 *   such as `?autoplay=1`: it loads after a press, so a video may start with sound.
 *
 * Slots (`data-embed-slot`):
 * - `cover`: a direct child of the element, with an optional `icon` and `caption` in it.
 * - `controls`: a direct child, holding `play` (a button with `playing` and `paused` icons
 *   inside), `mute` and `captions` (toggles: a label around a checkbox), `time`, `seek` (a range
 *   input), `remaining`, `pip`, and `fullscreen` (buttons).
 *
 * State (`data-embed-state` on the element): `loaded` once the cover was pressed. For a video,
 * `playing` or `paused`, plus `muted`, and `idle` while the controls are faded.
 *
 * @example
 * <ui-embed>
 *   <a data-embed-slot="cover" href="https://example.com/watch/1">Play the tour</a>
 *   <iframe data-embed-src="https://example.com/embed/1" title="A tour of the house"></iframe>
 * </ui-embed>
 */

import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";

/**
 * @description The address an iframe may load: absolute, over http or https.
 *
 * @param value - The `data-embed-src` as written, relative or absolute.
 * @param base - The page's base URL.
 * @returns The absolute URL, or null when it can't be read or has another scheme
 * (`javascript:`, `data:`, `file:`).
 */
function embedUrl(value: string | null, base: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * @description A time as a player shows it.
 *
 * @param seconds - Any number; one that isn't finite (a stream, no metadata yet) reads as zero.
 * @returns `m:ss`, or `h:mm:ss` from an hour up.
 */
function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const pad = (n: number): string => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** How long the pointer rests before the controls of a playing video fade. */
const IDLE_MS = 2500;
/** What an arrow key on the seek bar moves, in seconds. */
const SEEK_STEP = 5;

/** iPhones without element fullscreen can still open the video alone. */
type PhoneVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

class UiEmbed extends ZazzElement {
  protected setup(signal: AbortSignal): void {
    this.addEventListener("click", (event) => this.#load(event), { signal });
    const video = this.querySelector<HTMLVideoElement>(":scope > video");
    const controls = this.querySelector<HTMLElement>(':scope > [data-embed-slot~="controls"]');
    if (video && controls) this.#control(video, controls, signal);
  }

  #control(video: PhoneVideo, controls: HTMLElement, signal: AbortSignal): void {
    const slot = <T extends HTMLElement>(name: string): T | null =>
      controls.querySelector<T>(`[data-embed-slot~="${name}"]`);
    const on = (
      target: EventTarget | null,
      types: string,
      listener: (event: Event) => void,
    ): void => {
      for (const type of types.split(" ")) target?.addEventListener(type, listener, { signal });
    };
    const box = (name: string): HTMLInputElement | null =>
      slot(name)?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;
    const seek = slot<HTMLInputElement>("seek");
    const [mute, captionsOn] = [box("mute"), box("captions")];
    const [time, remaining] = [slot("time"), slot("remaining")];
    const [captions, pip, fullscreen] = [slot("captions"), slot("pip"), slot("fullscreen")];
    const tracks = (): TextTrack[] =>
      [...video.textTracks].filter((t) => t.kind === "captions" || t.kind === "subtitles");

    let idle = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Where a seek asked for before the length was known, as a share of the bar. */
    let pending: number | undefined;

    const render = (): void => {
      const state = [video.paused ? "paused" : "playing"];
      const muted = video.muted || video.volume === 0;
      if (muted) state.push("muted");
      if (mute) mute.checked = muted;
      if (idle && !video.paused) state.push("idle");
      const next = state.join(" ");
      if (this.getAttribute("data-embed-state") !== next)
        this.setAttribute("data-embed-state", next);
    };
    const renderTime = (): void => {
      if (!Number.isFinite(video.duration)) return;
      const now = formatTime(video.currentTime);
      if (time) time.textContent = now;
      if (remaining)
        remaining.textContent = `-${formatTime(Math.ceil(video.duration) - Math.floor(video.currentTime))}`;
      if (!seek) return;
      seek.max = String(video.duration);
      seek.value = String(video.currentTime);
      seek.setAttribute("aria-valuetext", `${now} of ${formatTime(video.duration)}`);
    };
    const renderTracks = (): void => {
      if (!captions) return;
      captions.hidden = tracks().length === 0;
      if (captionsOn) captionsOn.checked = tracks().some((t) => t.mode === "showing");
    };
    /** Shows the controls, and fades them again if the video plays on untouched. */
    const wake = (): void => {
      clearTimeout(timer);
      idle = false;
      render();
      if (video.paused) return;
      timer = setTimeout(() => {
        idle = true;
        render();
      }, IDLE_MS);
    };
    const toggle = (): void => {
      // a refused or interrupted play leaves the video paused, and the button says so
      if (video.paused) video.play().catch(render);
      else video.pause();
    };

    on(video, "play pause ended", wake);
    on(video, "volumechange", render);
    on(video, "timeupdate durationchange seeking", renderTime);
    on(video, "loadedmetadata", () => {
      if (pending !== undefined) video.currentTime = pending * video.duration;
      pending = undefined;
      renderTime();
    });
    on(video, "click", (event) => {
      // on touch the first tap only brings the controls back
      if (idle && (event as PointerEvent).pointerType === "touch") wake();
      else toggle();
    });
    on(this, "pointermove pointerdown focusin keydown", (event) => {
      // the click that follows has to see the idle state itself
      if (event.type === "pointerdown" && event.target === video) return;
      if ((event as PointerEvent).pointerType === "touch" && event.target === video) return;
      wake();
    });

    on(slot("play"), "click", toggle);
    on(mute, "change", () => {
      const muted = mute!.checked;
      if (!muted && video.volume === 0) video.volume = 1;
      video.muted = muted;
    });
    if (seek) {
      seek.step = "any";
      on(seek, "input", () => {
        if (Number.isFinite(video.duration)) {
          video.currentTime = seek.valueAsNumber;
          return;
        }
        pending = seek.valueAsNumber / (Number(seek.max) || 100);
        video.preload = "metadata";
      });
      on(seek, "keydown", (event) => {
        const { key } = event as KeyboardEvent;
        const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[key];
        if (!step || !Number.isFinite(video.duration)) return;
        event.preventDefault();
        video.currentTime = Math.min(
          video.duration,
          Math.max(0, video.currentTime + step * SEEK_STEP),
        );
      });
    }

    on(captionsOn, "change", () => {
      const [first] = tracks();
      if (!captionsOn!.checked) {
        for (const track of tracks()) if (track.mode === "showing") track.mode = "disabled";
      } else if (first) first.mode = "showing";
    });
    on(video.textTracks, "addtrack removetrack change", renderTracks);

    if (pip) {
      pip.hidden = !document.pictureInPictureEnabled || video.disablePictureInPicture;
      on(pip, "click", () => {
        const done =
          document.pictureInPictureElement === video
            ? document.exitPictureInPicture()
            : video.requestPictureInPicture();
        // refused until the video has loaded: nothing to undo
        void Promise.resolve(done).catch(() => {});
      });
    }
    if (fullscreen) {
      fullscreen.hidden = !document.fullscreenEnabled && !video.webkitEnterFullscreen;
      const mark = (): void =>
        fullscreen.setAttribute("aria-pressed", String(document.fullscreenElement === this));
      mark();
      on(document, "fullscreenchange", mark);
      on(fullscreen, "click", () => {
        if (!document.fullscreenEnabled) video.webkitEnterFullscreen?.();
        else
          void (
            document.fullscreenElement === this
              ? document.exitFullscreen()
              : this.requestFullscreen()
          ).catch(() => {});
      });
    }

    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    video.controls = false;
    render();
    renderTime();
    renderTracks();
  }

  #load(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0) return;
    // a new tab, a new window, a download: the link's own business
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const cover = event.target.closest('[data-embed-slot~="cover"]');
    if (cover?.parentElement !== this) return;
    const frame = this.querySelector<HTMLIFrameElement>(":scope > iframe[data-embed-src]");
    const url = embedUrl(frame?.getAttribute("data-embed-src") ?? null, document.baseURI);
    if (!frame || !url) return;

    event.preventDefault();
    frame.src = url;
    this.setAttribute("data-embed-state", "loaded");
    // the cover had focus and is gone now
    frame.focus({ preventScroll: true });
  }
}

defineZazzElement("ui-embed", UiEmbed);

export { UiEmbed, embedUrl, formatTime };
