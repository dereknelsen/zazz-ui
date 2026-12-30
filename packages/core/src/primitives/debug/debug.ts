"use strict";

/**
 * @fileoverview `<ui-debug>`: audits utilities in `style` attributes.
 * @description Development only. On a listed domain the element walks every
 * element once, and again on mutation, and warns about the mistakes the
 * generated gates cannot report: an unknown utility, a wrong mode, a tier without
 * a base, a modifier the family lacks, a base utility that flattens a state a
 * primitive's hook covers, a scale number on a hook (in a stylesheet too), a raw property shadowing a utility, a
 * whitespace form the gates cannot match, and a `data-<name>-*` attribute
 * outside its identity. On an unlisted domain it removes itself and logs
 * {@link DEBUG_WARNING} once. Identities and hooks are read from the page's
 * stylesheets, so the audit needs no manifest. The checks live in
 * `audit-core.ts`, which the html lint rules (`@zazz-ui/eslint-plugin`) share.
 * @example
 * <ui-debug data-debug-domains="localhost, staging.example.com"></ui-debug>
 */

import { KIT_SELECTORS, TIER_BLOCKS, TIER_READS } from "../../base/kit-styling.ts";
import { ZazzElement, defineZazzElement } from "../../base/zazz-element.ts";
import {
  auditNode,
  auditPersistence,
  auditLightbox,
  auditMenu,
  auditResizable,
  auditSidebar,
  carriesIdentity,
  expandStyling,
  hookNumber,
  stateHooks,
  type AuditNode,
  type RuleId,
} from "./audit-core.ts";

export interface Warning {
  el: Element;
  message: string;
  rule: RuleId;
}

export interface AuditOptions {
  /** State-bearing hooks per identity as `<utility>--<state>` (`bg--hover`); default: the page's stylesheets. */
  hooks?: Record<string, string[]>;
  /** Identity tokens the kit declares (`button`, `field-group`); default: the page's stylesheets. */
  identities?: string[];
  /** Typography roles the kit styles (the values of `data-font`), or `null` when unknown; default: the page's stylesheets. */
  roles?: string[] | null;
}

/** A live element as the audit core reads it. */
function auditNodeOf(el: Element): AuditNode {
  return {
    tagName: el.tagName,
    getAttribute: (name) => el.getAttribute(name),
    getAttributeNames: () => el.getAttributeNames(),
    withinIdentity: (name, identities) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        if (carriesIdentity(node.tagName, node.getAttribute("data-ui"), name, identities))
          return true;
      }
      return false;
    },
    matches: (selector) => el.matches(selector),
  };
}

const READS = expandStyling(KIT_SELECTORS, TIER_READS);
const BLOCKS = expandStyling(KIT_SELECTORS, TIER_BLOCKS);

/**
 * Identity tokens, typography roles, and state-bearing hooks, read from the
 * page's stylesheets, `@import`ed ones included. `complete` is false when a
 * sheet could not be read (cross-origin without `crossorigin`): what it
 * declares is then unknown.
 */
function fromStylesheets(): {
  identities: string[];
  roles: string[];
  hooks: Record<string, string[]>;
  /** Messages for hooks a rule sets to a scale number. */
  numbers: string[];
  complete: boolean;
} {
  const identities = new Set<string>();
  const roles = new Set<string>();
  const texts: string[] = [];
  let complete = true;
  const seen = new Set<CSSStyleSheet>();
  const read = (sheet: CSSStyleSheet | null): void => {
    if (!sheet || seen.has(sheet)) return;
    seen.add(sheet);
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      complete = false;
      return;
    }
    for (const rule of rules) {
      // an @import's text is only its own line; its rules are in the sheet it loads
      if ("styleSheet" in rule) {
        read((rule as CSSImportRule).styleSheet);
        continue;
      }
      const text = rule.cssText;
      for (const m of text.matchAll(/\[data-ui~="([^"]+)"\]/g)) identities.add(m[1]!);
      for (const m of text.matchAll(/\[data-font="([^"]+)"\]/g)) roles.add(m[1]!);
      texts.push(text);
    }
  };
  for (const sheet of document.styleSheets) read(sheet);
  const css = texts.join("\n");
  const numbers = new Set<string>();
  for (const [, hook, value] of css.matchAll(/(--ui-[\w-]+)\s*:\s*([^;{}]*)/g)) {
    const number = hookNumber(hook!, value!.replace(/!\s*important\s*$/i, "").trim());
    if (number) numbers.add(`In a stylesheet: ${number.message}`);
  }
  return {
    identities: [...identities],
    roles: [...roles],
    hooks: stateHooks(css),
    numbers: [...numbers],
    complete,
  };
}

/** Audits every element under `root` (inclusive) and returns the findings. */
export function audit(root: Element, options: AuditOptions = {}): Warning[] {
  const sheets =
    options.hooks && options.identities && options.roles !== undefined ? null : fromStylesheets();
  const resolved: Required<AuditOptions> = {
    hooks: options.hooks ?? sheets!.hooks,
    identities: options.identities ?? sheets!.identities,
    // no role found and a sheet unread: font.css may be the one that was not read
    roles:
      options.roles !== undefined
        ? options.roles
        : sheets!.roles.length || sheets!.complete
          ? sheets!.roles
          : null,
  };
  const context = {
    ...resolved,
    reads: READS,
    blocks: BLOCKS,
    isColor: (value: string) => CSS.supports("color", value),
  };
  const found: Warning[] = (sheets?.numbers ?? []).map((message) => ({
    el: root,
    message,
    rule: "hook-number",
  }));
  const elements = [root, ...root.querySelectorAll("*")];
  for (const el of elements) {
    if (el.tagName === "UI-DEBUG") continue;
    for (const { message, rule } of auditNode(auditNodeOf(el), context))
      found.push({ el, message, rule });
  }
  const reader = {
    tagName: (el: Element) => el.tagName,
    attribute: (el: Element, name: string) => el.getAttribute(name),
    parent: (el: Element) => el.parentElement,
  };
  const groups = [
    ...auditResizable(elements, reader),
    ...auditSidebar(elements, reader),
    ...auditLightbox(elements, reader, true),
    ...auditMenu(elements, reader),
  ];
  for (const { el, message, rule } of groups) found.push({ el, message, rule });
  return found;
}

export interface Note {
  message: string;
  elements: Element[];
}

/**
 * Calls out what survives an in-page navigation: on a `data-navigation="swap"`
 * page, which `data-navigation-persist` elements are kept and which
 * (`data-navigation-persist-mode="scroll"`) carry only their scroll offset;
 * warnings for persistence that cannot work as written.
 */
export function navigationReport(doc: Document): { notes: Note[]; warnings: Warning[] } {
  const swap = doc.documentElement.getAttribute("data-navigation") === "swap";
  const SCROLL = '[data-navigation-persist-mode="scroll"]';
  const CARRIED = `[data-navigation-persist]:not(${SCROLL})`;
  const idOf = (el: Element) => el.getAttribute("data-navigation-persist") ?? "";
  const owner = (el: Element) => {
    const around = el.parentElement?.closest(CARRIED);
    return around ? idOf(around) : null;
  };
  const persisted = auditPersistence(swap, [...doc.querySelectorAll(CARRIED)], idOf, owner);
  const scrolled = auditPersistence(swap, [...doc.querySelectorAll(SCROLL)], idOf, owner, "scroll");
  const warnings = [...persisted.warnings, ...scrolled.warnings];
  if (!swap) return { notes: [], warnings };
  const kept = persisted.kept;
  const ids = (els: Element[]) => els.map((el) => `"${idOf(el)}"`).join(", ");
  const one = scrolled.kept.length === 1;
  const scroll = scrolled.kept.length
    ? ` ${scrolled.kept.length} element${one ? " comes" : "s come"} from the next page but keep${one ? "s its" : " their"} scroll offset (${ids(scrolled.kept)}).`
    : "";
  const notes: Note[] = [
    {
      message:
        (kept.length
          ? `In-page navigation is on. ${kept.length} element${kept.length === 1 ? " persists" : "s persist"} across navigations (${ids(kept)}); everything else is replaced by the next page.`
          : "In-page navigation is on, and nothing persists: every navigation replaces the whole body.") +
        scroll,
      elements: [...kept, ...scrolled.kept],
    },
  ];
  return { notes, warnings };
}

export const DEBUG_WARNING =
  'Style utility debug tools are still loaded in this domain, but not enabled. If this is intentional, you can ignore this warning by setting data-debug-warnings="false".';

let warnedOnce = false;

class UiDebug extends ZazzElement {
  protected setup(signal: AbortSignal): void {
    const domains = (this.getAttribute("data-debug-domains") ?? "")
      .split(",")
      .map((domain) => domain.trim())
      .filter(Boolean);
    if (!domains.includes(location.hostname)) {
      if (this.getAttribute("data-debug-warnings") !== "false" && !warnedOnce) {
        warnedOnce = true;
        console.warn(DEBUG_WARNING);
      }
      this.remove();
      return;
    }
    const reported = new WeakMap<Element, Set<string>>();
    const navigation = navigationReport(document);
    for (const { message, elements } of navigation.notes)
      console.info(`[ui-debug] ${message}`, ...elements);
    const report = () => {
      for (const { el, message } of [
        ...audit(document.body),
        ...navigationReport(document).warnings,
      ]) {
        const seen = reported.get(el) ?? new Set<string>();
        if (seen.has(message)) continue;
        seen.add(message);
        reported.set(el, seen);
        console.warn(`[ui-debug] ${message}`, el);
      }
    };
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        report();
      });
    });
    // The root, not <body>: swap navigation replaces the whole <body>, and a
    // persisted <ui-debug> would otherwise watch the old one. `report` reads
    // `document.body` on each run, so it always audits the current page.
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "data-ui"],
      childList: true,
      subtree: true,
    });
    signal.addEventListener("abort", () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    });
    report();
  }
}

defineZazzElement("ui-debug", UiDebug);

export { UiDebug };
