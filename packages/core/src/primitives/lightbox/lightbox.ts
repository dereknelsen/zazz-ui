"use strict";

/**
 * @fileoverview `<ui-lightbox>` — HTML web component that opens content in a fullscreen stage.
 * @description Wrap any layout in it (a grid, an article, a carousel). Every
 * `data-lightbox-slot="trigger"` inside opens the stage, a `<dialog>` that is
 * also inside, at that trigger's target. Everything else is left alone.
 *
 * Slots:
 * - `trigger`: A `<button type="button">`, or an `<a href>` that still works without the script
 * - `stage`: The `<dialog data-ui="dialog">`, with or without a carousel in its content
 * - `target`: What a trigger opens; in a carousel it is also the `slide`
 * - `content`: Inside a target, a box for the media beside other content (optional)
 * - `prev` / `next` / `thumbnails` / `close` / `counter`: The stage's controls (optional)
 *
 * A trigger's target, first match wins:
 * - `data-lightbox-target-id="<id>"`: That target, already in the stage
 * - `data-lightbox-target-src="<url>"`: An image or a video to load. The file extension says
 *   which; `data-lightbox-target-type="image"` or `"video"` settles a URL without one
 * - The trigger's own `<img>` or `<picture>`, shown at full size
 * - An inert copy of the trigger: no links, buttons, scripts, or ids
 *
 * The last three are created on the first press and placed in the triggers'
 * order. Targets in the markup never move. A target added or a trigger removed
 * later is picked up on the next press.
 *
 * Stage:
 * - With a carousel, every target is a slide, and thumbnails come from the triggers' images.
 *   With one target, the previous and next buttons and the thumbnails are hidden.
 * - Without a carousel, only the pressed trigger's target shows.
 * - On close, a carousel that holds the triggers moves to the last target seen. Any other
 *   page stays where it is, and focus returns to the trigger that was pressed.
 *
 * The script opens the stage. Add `command="show-modal"` and `commandfor` to a
 * button that must also open it without the script.
 *
 * State (`data-lightbox-state` tokens, set by script): `single` on a stage whose
 * carousel has one target, `active` on the target shown without a carousel, and
 * `generated` on a target the script made.
 *
 * @example
 * <ui-lightbox>
 *   <button type="button" data-lightbox-slot="trigger"><img src="peak.jpg" alt="Peak" /></button>
 *   <button type="button" data-lightbox-slot="trigger" data-lightbox-target-src="tour.mp4">
 *     <img src="tour.jpg" alt="Tour" />
 *   </button>
 *   <dialog data-ui="dialog" data-lightbox-slot="stage" aria-label="Photos" closedby="any">
 *     <div data-dialog-slot="content">
 *       <ui-carousel>
 *         <div data-carousel-slot="viewport"><div data-carousel-slot="container"></div></div>
 *       </ui-carousel>
 *     </div>
 *   </dialog>
 * </ui-lightbox>
 */

import { Carousel } from "../../base/carousel.ts";
import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";
// the stage's <ui-carousel>
import "../carousel/carousel.ts";

const LIGHTBOX = ':is(ui-lightbox, [data-ui~="lightbox"])';
const CAROUSEL = ':is(ui-carousel, [data-ui~="carousel"])';
const TRIGGER = '[data-lightbox-slot~="trigger"]';
const STAGE = 'dialog[data-lightbox-slot~="stage"]';
const TARGET = '[data-lightbox-slot~="target"]';
const SLIDE = '[data-carousel-slot~="slide"]';

// --- State tokens ---

/**
 * @description Adds or removes one token of an element's `data-lightbox-state` list.
 * @private
 */
function setState(node: Element, token: string, on: boolean): void {
  const tokens = new Set((node.getAttribute("data-lightbox-state") ?? "").split(/\s+/));
  tokens.delete("");
  if (tokens.has(token) === on) return;
  if (on) tokens.add(token);
  else tokens.delete(token);
  if (tokens.size) node.setAttribute("data-lightbox-state", [...tokens].join(" "));
  else node.removeAttribute("data-lightbox-state");
}

// --- Media ---

/**
 * @description Whether a `data-lightbox-target-src` is an image or a video.
 *
 * @param src - The URL, with or without a query and a hash.
 * @param type - `data-lightbox-target-type`, which wins over the extension.
 */
function mediaType(src: string, type?: string | null): "image" | "video" {
  if (type === "image" || type === "video") return type;
  return /\.(?:mp4|m4v|mov|ogv|webm)$/i.test(src.split(/[?#]/)[0]!) ? "video" : "image";
}

/**
 * @description What a trigger is called: its image's `alt`, else its
 * `aria-label`, else its text.
 * @private
 */
function triggerName(trigger: Element): string {
  return (
    trigger.querySelector("img")?.alt.trim() ||
    trigger.getAttribute("aria-label")?.trim() ||
    trigger.textContent?.replace(/\s+/g, " ").trim() ||
    ""
  );
}

/** The image a trigger shows now, for its thumbnail and a video's poster. */
function triggerImage(trigger: Element): string | null {
  const image = trigger.querySelector("img");
  return image?.currentSrc || image?.getAttribute("src") || null;
}

/** @description Loads a trigger's `data-lightbox-target-src`. @private */
function sourceMedia(trigger: Element, src: string): HTMLElement {
  const name = triggerName(trigger);
  if (mediaType(src, trigger.getAttribute("data-lightbox-target-type")) === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    // a drag on the video scrubs it, and must not move the carousel
    video.dataset.draggable = "false";
    const poster = triggerImage(trigger);
    if (poster) video.poster = poster;
    if (name) video.setAttribute("aria-label", name);
    video.src = src;
    return video;
  }
  const image = document.createElement("img");
  image.loading = "lazy";
  image.decoding = "async";
  image.alt = name;
  image.src = src;
  return image;
}

/**
 * @description The trigger's own picture, sized for the stage: the sources stay,
 * so the browser can load a larger one, and the page's styles don't come along.
 * @private
 */
function imageCopy(image: HTMLImageElement, name: string): HTMLElement {
  const KEPT = ["src", "srcset", "crossorigin", "referrerpolicy"];
  const copy = document.createElement("img");
  copy.loading = "lazy";
  copy.decoding = "async";
  copy.alt = name;
  if (image.srcset) copy.sizes = "100vw";
  const sources = image.parentElement?.matches("picture")
    ? [...image.parentElement.querySelectorAll("source")]
    : [];
  const picture = sources.length ? document.createElement("picture") : null;
  for (const source of sources) {
    const twin = source.cloneNode() as HTMLSourceElement;
    if (source.sizes) twin.sizes = "100vw";
    picture!.append(twin);
  }
  if (picture && sources.some((source) => source.sizes)) copy.sizes = "100vw";
  picture?.append(copy);
  // last, so the browser picks a file once, with every source in place
  for (const attribute of KEPT) {
    const value = image.getAttribute(attribute);
    if (value != null) copy.setAttribute(attribute, value);
  }
  return picture ?? copy;
}

// --- Inert copy ---

/** Elements that load or run something, or that only show when opened. */
const LEFT_OUT = "script, iframe, object, embed, template, noscript, dialog, [popover]";
/** Attributes that act, name, or point: none mean anything on a copy. */
const ACTING =
  /^(?:on.*|id|name|for|href|target|download|ping|action|method|command.*|popover.*|interest.*|form.*|autofocus|autoplay|tabindex|accesskey|contenteditable|draggable|aria-(?:controls|expanded|haspopup|pressed|current)|data-(?:lightbox|carousel|navigation|reveal|toaster)(?:-.*)?)$/;
const CONTROLS = new Set(["input", "select", "textarea"]);
/** Interactive elements that hold text, copied as a `<span>`. */
const INLINE = new Set(["a", "button", "label"]);
/** Interactive elements that hold blocks, copied as a `<div>`. */
const BLOCK = new Set(["form", "details", "summary"]);

/**
 * @description Copies an element's look and text without anything that acts:
 * links, buttons, and custom elements become plain elements, form controls are
 * disabled, and scripts, frames, ids, and handlers are left out. It has no
 * `inert` attribute, which would hide it from screen readers.
 *
 * @param source - The element to copy.
 * @param tag - A tag to use for the copy itself.
 * @returns The copy, or null for an element that is left out.
 */
function inertCopy(source: Element, tag?: string): Element | null {
  if (source.matches(LEFT_OUT)) return null;
  const name = source.localName;
  const svg = source.namespaceURI === "http://www.w3.org/2000/svg";
  const custom = !svg && name.includes("-");
  const plain = tag ?? (INLINE.has(name) ? "span" : BLOCK.has(name) || custom ? "div" : null);

  let copy: Element;
  if (svg) {
    copy =
      name === "a"
        ? document.createElementNS(source.namespaceURI, "g")
        : (source.cloneNode() as Element);
  } else copy = plain ? document.createElement(plain) : (source.cloneNode() as Element);

  for (const { name: attribute, value } of source.attributes) {
    // <use href="#icon"> draws from the page; only a link's href acts
    const drawn = svg && name !== "a" && /^(?:xlink:)?href$/.test(attribute);
    // a role goes with the tag it was written for
    const role = plain !== null && attribute === "role";
    if (role || (!drawn && (ACTING.test(attribute) || attribute === "xlink:href"))) {
      copy.removeAttribute(attribute);
    } else if (plain) copy.setAttribute(attribute, value);
  }
  // what a button or a link looks like says it can be pressed
  const identities = (copy.getAttribute("data-ui") ?? "")
    .split(/\s+/)
    .filter((token) => token && token !== "button" && token !== "link");
  if (custom && name.startsWith("ui-")) identities.unshift(name.slice(3));
  if (identities.length) copy.setAttribute("data-ui", identities.join(" "));
  else copy.removeAttribute("data-ui");

  if (CONTROLS.has(name)) copy.setAttribute("disabled", "");
  // it no longer plays on its own
  if (name === "video" || name === "audio") copy.setAttribute("controls", "");
  if (source instanceof HTMLCanvasElement && source.width && source.height) {
    // a clone of a canvas is blank
    (copy as HTMLCanvasElement).getContext("2d")?.drawImage(source, 0, 0);
  }
  for (const child of source.childNodes) {
    const part = child instanceof Element ? inertCopy(child) : child.cloneNode();
    if (part && part.nodeType !== Node.COMMENT_NODE) copy.append(part);
  }
  return copy;
}

// --- Element ---

/** A target the script made, and what it was made from. */
interface Generated {
  target: HTMLElement;
  source: string;
}

class UiLightbox extends ZazzElement {
  /** Generated targets, by URL for a `src` (its triggers share one) and by trigger otherwise. */
  #generated = new Map<string | Element, Generated>();
  /** Every trigger's target, as of the last press. */
  #targets = new Map<Element, HTMLElement>();
  /** Targets that got a thumbnail from their trigger. */
  #thumbnailed = new Set<Element>();
  #opener: Element | null = null;

  protected setup(signal: AbortSignal): void {
    this.addEventListener("click", (event) => this.#onClick(event), { signal });
    // the event doesn't bubble, so it is caught on the way down
    this.addEventListener(
      "zazz:carousel-select",
      (event) => {
        const carousel = event.target;
        if (!(carousel instanceof Element) || carousel !== this.#carousel(this.#stage())) return;
        this.#pause(this.#slides(carousel)[(event as CustomEvent<{ index: number }>).detail.index]);
      },
      { signal, capture: true },
    );
    this.addEventListener(
      "zazz:dialog-close",
      (event) => {
        if (event.target === this.#stage()) this.#onClose();
      },
      { signal },
    );
  }

  protected teardown(): void {
    for (const { target } of this.#generated.values()) target.remove();
    for (const target of this.#thumbnailed) target.removeAttribute("data-carousel-thumbnail-src");
    this.#generated.clear();
    this.#thumbnailed.clear();
    this.#targets.clear();
    this.#opener = null;
  }

  // --- Parts ---

  /** @returns The matches that belong to this lightbox, not to one nested in it. */
  #own<T extends Element>(selector: string): T[] {
    return [...this.querySelectorAll<T>(selector)].filter((el) => el.closest(LIGHTBOX) === this);
  }

  #stage(): HTMLDialogElement | null {
    return this.#own<HTMLDialogElement>(STAGE)[0] ?? null;
  }

  /** @returns The carousel that shows the targets, or null for a stage without one. */
  #carousel(stage: Element | null): Element | null {
    // not one that is part of a target
    return [...(stage?.querySelectorAll(CAROUSEL) ?? [])].find((el) => !el.closest(TARGET)) ?? null;
  }

  /** @returns The element that holds the targets. */
  #host(stage: Element): Element {
    return (
      this.#carousel(stage)?.querySelector('[data-carousel-slot~="container"]') ??
      stage.querySelector('[data-dialog-slot~="content"]') ??
      stage
    );
  }

  /** @returns A carousel's slides, in the order its indexes count. */
  #slides(carousel: Element): Element[] {
    const container = carousel.querySelector('[data-carousel-slot~="container"]');
    return [...(container?.children ?? [])].filter((el) => el.matches(SLIDE));
  }

  // --- Opening ---

  #onClick(event: MouseEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const trigger = event.target.closest(TRIGGER);
    const stage = this.#stage();
    if (!trigger || !stage || trigger.closest(LIGHTBOX) !== this || stage.contains(trigger)) return;
    if (trigger.getAttribute("aria-disabled") === "true") return;
    const link = trigger.matches("a[href]");
    // a new tab, a new window, or a download, as the reader asked
    if (link && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;

    this.#index(stage);
    this.#opener = trigger;
    this.#show(stage, trigger);
    if (link) event.preventDefault();
    // the browser opens it after this click
    const invoked =
      trigger instanceof HTMLButtonElement &&
      trigger.getAttribute("command")?.toLowerCase() === "show-modal" &&
      trigger.commandForElement === stage;
    if (!invoked && !stage.open) stage.showModal();
  }

  /**
   * @description Finds or creates every trigger's target, so the stage holds
   * them all before it opens.
   */
  #index(stage: HTMLDialogElement): void {
    const carousel = this.#carousel(stage);
    const host = this.#host(stage);
    const before = [...host.children];
    const placed = new Set<HTMLElement>();
    const used = new Set<string | Element>();
    this.#targets.clear();
    let previous: HTMLElement | null = null;

    for (const trigger of this.#own(TRIGGER)) {
      if (stage.contains(trigger)) continue;
      const id = trigger.getAttribute("data-lightbox-target-id");
      const authored = id
        ? stage.querySelector(`#${CSS.escape(id)}`)?.closest<HTMLElement>(TARGET)
        : null;
      const target = authored ?? this.#generate(trigger, carousel !== null, used);
      if (!authored && !placed.has(target)) {
        // after the previous trigger's target, wherever the markup has that one
        if (previous ? previous.nextElementSibling !== target : host.firstElementChild !== target) {
          if (previous) previous.after(target);
          else host.prepend(target);
        }
        placed.add(target);
      }
      const thumbnail = triggerImage(trigger);
      if (carousel && thumbnail && !target.hasAttribute("data-carousel-thumbnail-src")) {
        target.setAttribute("data-carousel-thumbnail-src", thumbnail);
        this.#thumbnailed.add(target);
      }
      this.#targets.set(trigger, target);
      previous = target;
    }

    for (const [key, { target }] of this.#generated) {
      if (used.has(key)) continue;
      target.remove();
      this.#generated.delete(key);
    }
    const now = [...host.children];
    if (carousel && (before.length !== now.length || now.some((el, i) => el !== before[i]))) {
      // it reads its slides once, when it starts; opening the stage starts it again
      Carousel.destroyRoot(carousel);
    }
    setState(stage, "single", carousel !== null && this.#slides(carousel).length < 2);
  }

  /**
   * @returns The target made for a trigger, created again when what it was made from changed.
   */
  #generate(trigger: Element, slide: boolean, used: Set<string | Element>): HTMLElement {
    const src = trigger.getAttribute("data-lightbox-target-src");
    const image = trigger.querySelector("img");
    const key = src ?? trigger;
    const source = src
      ? (trigger.getAttribute("data-lightbox-target-type") ?? "")
      : image
        ? (image.closest("picture") ?? image).outerHTML
        : trigger.innerHTML;
    const made = this.#generated.get(key);
    // the first trigger with a URL speaks for the others
    if (made && (used.has(key) || made.source === source)) {
      used.add(key);
      return made.target;
    }
    made?.target.remove();
    used.add(key);

    const target = document.createElement("div");
    target.dataset.lightboxSlot = "target";
    if (slide) target.dataset.carouselSlot = "slide";
    setState(target, "generated", true);
    const content = src
      ? sourceMedia(trigger, src)
      : image
        ? imageCopy(image, triggerName(trigger))
        : inertCopy(trigger, "div");
    if (content) target.append(content);
    this.#generated.set(key, { target, source });
    return target;
  }

  /** @description Points the stage at a trigger's target, before it opens. */
  #show(stage: HTMLDialogElement, trigger: Element): void {
    const target = this.#targets.get(trigger)!;
    const carousel = this.#carousel(stage);
    if (!carousel) {
      for (const other of stage.querySelectorAll(TARGET))
        setState(other, "active", other === target);
      return;
    }
    const index = String(Math.max(0, this.#slides(carousel).indexOf(target)));
    // base/carousel.ts goes there when the dialog opens. The trigger's own copy
    // is for its `commandfor` handler, which would otherwise pick an index.
    carousel.setAttribute("data-carousel-start-index", index);
    if (trigger.hasAttribute("commandfor")) trigger.setAttribute("data-carousel-start", index);
  }

  // --- Leaving ---

  /** @description Pauses the stage's media, except in the target now showing. */
  #pause(except?: Element): void {
    for (const media of this.#stage()?.querySelectorAll<HTMLMediaElement>("video, audio") ?? []) {
      if (!except?.contains(media)) media.pause();
    }
  }

  #onClose(): void {
    this.#pause();
    const carousel = this.#carousel(this.#stage());
    if (!carousel?._carousel) return;
    const last = this.#slides(carousel)[carousel._carousel.selectedSlide()];
    const opener = this.#opener;
    const trigger =
      opener && this.#targets.get(opener) === last
        ? opener
        : [...this.#targets].find(([, target]) => target === last)?.[0];
    const slide = trigger?.closest(SLIDE);
    const root = slide?.closest(CAROUSEL);
    if (!slide || !root?._carousel) return;
    // instant: the dialog is still fading over it
    root._carousel.goToSlide(this.#slides(root).indexOf(slide), true);
    if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
  }
}

defineZazzElement("ui-lightbox", UiLightbox);

export { UiLightbox, inertCopy, mediaType };
