"use strict";

/**
 * @fileoverview The stepper as a wizard: moving, checking one step at a time, Enter and submit in
 * one form, reach, the event, methods, commands, focus, and pages that change around it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser/context";
import { atWidth, frame, kitCss, mount, style, useKit } from "../../../test/browser.ts";
import { swapBody } from "../../base/navigation.ts";
import type { StepperChangeDetail, UiStepper } from "./stepper.ts";
import "./stepper.ts";

const NAMES = ["address", "shipping", "payment", "review"];

interface Options {
  current?: number;
  root?: string;
  li?: Record<number, string>;
  trigger?: Record<number, string>;
  panels?: Record<number, string>;
  inline?: boolean;
  form?: string;
  after?: string;
}

const field = (name: string, attrs = "required") =>
  `<div data-ui="field"><label data-field-slot="label" for="${name}">${name}</label>
    <input data-ui="input" id="${name}" name="${name}" ${attrs} />
    <div data-field-slot="description"><span data-field-slot="error">Fill in ${name}.</span></div></div>`;

/** Four steps in a form. The first three each hold one required field, the last none. */
function wizard({
  current = 0,
  root = "",
  li = {},
  trigger = {},
  panels = {},
  inline = false,
  form = "",
  after = "",
}: Options = {}): string {
  const panel = (name: string, i: number) =>
    `<section id="${name}" data-stepper-slot="panel" aria-label="${name}">${panels[i] ?? (i < 3 ? field(`${name}-field`) : "<p>Check it.</p>")}</section>`;
  const steps = NAMES.map(
    (name, i) => `<li ${li[i] ?? ""}><a data-stepper-slot="trigger"
      ${trigger[i] ?? `href="#${name}"`} ${i === current ? `aria-current="step"` : ""}>
      <span data-stepper-slot="marker" aria-hidden="true"></span><span data-stepper-slot="title">${name}</span>
      <span data-stepper-slot="complete-label">, completed</span></a>${inline ? panel(name, i) : ""}</li>`,
  );
  return `<form ${form}><ui-stepper id="wizard" role="group" aria-label="Checkout" ${root}>
    <ol data-stepper-slot="list" role="list">${steps.join("")}</ol>
    ${inline ? "" : NAMES.map(panel).join("")}
    <div><button data-ui="button" type="button" data-stepper-slot="previous">Back</button>
    <button data-ui="button" type="button" data-stepper-slot="next">Next</button>
    <button data-ui="button" type="submit" data-stepper-slot="submit">Order</button></div>
    </ui-stepper>${after}</form>`;
}

const el = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const stepper = () => el<UiStepper>("ui-stepper");
const slot = (name: string) => el(`[data-stepper-slot="${name}"]`);
const link = (i: number) =>
  document.querySelectorAll<HTMLElement>(`[data-stepper-slot="trigger"]`)[i]!;
const items = () => [...document.querySelectorAll("ol > li")];
const input = (name: string) => el<HTMLInputElement>(`#${name}-field`);
const complete = () =>
  items().flatMap((li, i) => (li.matches(`[data-stepper-state~="complete"]`) ? [i] : []));
const shownPanels = () =>
  [...document.querySelectorAll<HTMLElement>(`[data-stepper-slot="panel"]`)]
    .filter((panel) => panel.checkVisibility())
    .map((panel) => panel.id);
const invalid = () => NAMES.slice(0, 3).filter((name) => input(name).matches(":user-invalid"));
const fill = (...names: string[]) => names.forEach((name) => (input(name).value = name));

describe("stepper", () => {
  useKit();
  let submits: string[][];
  let changes: (StepperChangeDetail & { cancelable: boolean })[];
  let cancel = false;

  beforeEach(async () => {
    submits = [];
    changes = [];
    cancel = false;
    await atWidth(1000);
  });
  afterEach(() => vi.restoreAllMocks());

  document.addEventListener("submit", (event) => {
    event.preventDefault();
    submits.push([...new FormData(event.target as HTMLFormElement).values()] as string[]);
  });
  document.addEventListener("zazz:stepper-change", (event) => {
    const { detail, cancelable } = event as CustomEvent<StepperChangeDetail>;
    changes.push({ ...detail, cancelable });
    if (cancel) event.preventDefault();
  });

  const press = (i: number | string) => userEvent.click(typeof i === "number" ? link(i) : slot(i));

  describe("checking a step", () => {
    it.each([false, true])(
      "Next on an empty field stays, focuses it, and shows only its error (inline: %s)",
      async (inline) => {
        mount(wizard({ inline }));
        await press("next");
        expect(stepper().current).toBe("address");
        expect(document.activeElement).toBe(input("address"));
        expect(invalid()).toEqual(["address"]);
        const error = input("address").parentElement!.querySelector(`[data-field-slot="error"]`)!;
        await expect.poll(() => error.checkVisibility({ visibilityProperty: true })).toBe(true);
        expect(complete()).toEqual([]);
        expect(changes).toEqual([]);

        fill("address");
        await press("next");
        expect(shownPanels()).toEqual(["shipping"]);
        expect(document.activeElement).toBe(el("#shipping"));
        expect(invalid()).toEqual([]);
        expect(complete()).toEqual([0]);
      },
    );

    it("leaves no trace: form attributes, forms, choices, and submits", async () => {
      mount(
        wizard({
          panels: {
            0: `${field("address-field")}<input id="outside" name="o" form="other" required value="x" />
              <input type="radio" name="speed" value="1" checked required /><input type="radio" name="speed" value="2" required />
              <select name="s"><option>a</option><option selected>b</option></select><textarea name="t">text</textarea>`,
          },
        }),
      );
      const forms = document.forms.length;
      const seen = () =>
        [...stepper().querySelectorAll("input, select, textarea, button")].map((control) => [
          control.getAttribute("form"),
          (control as HTMLInputElement).form,
          (control as HTMLInputElement).value,
          (control as HTMLInputElement).checked,
        ]);
      const before = seen();
      await press("next");
      expect(seen()).toEqual(before);
      input("address").value = "x";
      const filled = seen();
      await press("next");
      expect(stepper().current).toBe("shipping");
      expect(seen()).toEqual(filled);
      expect(document.forms.length).toBe(forms);
      expect(document.querySelector("#zazz-stepper-check")).toBeNull();
      expect(submits).toEqual([]);
    });

    it("respects setCustomValidity and novalidate, and works with no form", async () => {
      mount(wizard());
      fill("address");
      input("address").setCustomValidity("Taken");
      await press("next");
      expect(stepper().current).toBe("address");
      input("address").setCustomValidity("");
      await press("next");
      expect(stepper().current).toBe("shipping");

      mount(wizard({ form: "novalidate" }));
      await press("next");
      expect(stepper().current).toBe("shipping");

      mount(`<div>${wizard().replace(/<\/?form[^>]*>/g, "")}</div>`);
      await press("next");
      expect(stepper().current).toBe("address");
      expect(invalid()).toEqual(["address"]);
      fill("address");
      await press("next");
      expect(stepper().current).toBe("shipping");
    });

    it("checks a step link forward, and neither Back nor a link back", async () => {
      mount(wizard({ current: 1, li: { 2: `data-stepper-status="complete"` } }));
      await press(3);
      expect(stepper().current).toBe("shipping");
      expect(invalid()).toEqual(["shipping"]);
      await press(0);
      expect(stepper().current).toBe("address");
      await press(1);
      expect(stepper().current).toBe("address");
      fill("address");
      await press(1);
      expect(stepper().current).toBe("shipping");
      await press("previous");
      expect(stepper().current).toBe("address");
    });
  });

  describe("one form", () => {
    it("Enter in a field is Next until the last step, then submits once with everything", async () => {
      mount(wizard({ panels: { 3: field("review-field") } }));
      for (const [i, name] of ["address", "shipping", "payment"].entries()) {
        await userEvent.fill(input(name), name);
        await userEvent.keyboard("{Enter}");
        expect(stepper().current).toBe(NAMES[i + 1]);
        expect(document.activeElement).toBe(el(`#${NAMES[i + 1]}`));
        expect(submits).toEqual([]);
      }
      await userEvent.fill(el("#review-field"), "review");
      await userEvent.keyboard("{Enter}");
      expect(submits).toEqual([["address", "shipping", "payment", "review"]]);
      expect(changes.length).toBe(3);
    });

    it("Enter in a textarea is a new line", async () => {
      mount(wizard({ panels: { 0: `<textarea id="note" name="note"></textarea>` } }));
      await userEvent.click(el("#note"));
      await userEvent.keyboard("a{Enter}b");
      expect(el<HTMLTextAreaElement>("#note").value).toBe("a\nb");
      expect(stepper().current).toBe("address");
    });

    it("a submit with an invalid field in a hidden panel opens it and focuses the field", async () => {
      mount(wizard({ current: 3 }));
      fill("address", "payment");
      await press("submit");
      expect(stepper().current).toBe("shipping");
      expect(document.activeElement).toBe(input("shipping"));
      expect(input("shipping").matches(":user-invalid")).toBe(true);
      expect(submits).toEqual([]);
      expect(changes).toEqual([{ from: "review", to: "shipping", cancelable: false }]);

      fill("shipping");
      await press("next");
      await press("next");
      await press("submit");
      expect(submits).toEqual([["address", "shipping", "payment"]]);
    });

    it("does the same for a submit button outside the stepper", async () => {
      mount(wizard({ current: 2, after: `<button id="send">Send</button>` }));
      fill("address", "payment");
      await userEvent.click(el("#send"));
      expect(stepper().current).toBe("shipping");
      expect(document.activeElement).toBe(input("shipping"));
      expect(submits).toEqual([]);
    });

    it("a formnovalidate button submits from any step", async () => {
      mount(wizard({ after: `<button id="draft" formnovalidate>Save draft</button>` }));
      await userEvent.click(el("#draft"));
      expect(submits.length).toBe(1);
      expect(stepper().current).toBe("address");
      expect(changes).toEqual([]);
    });
  });

  describe("status and reach", () => {
    it("a finished step keeps its check on the way back, and an error clears", async () => {
      mount(wizard({ li: { 1: `data-stepper-status="error"` } }));
      fill("address", "shipping");
      await press("next");
      expect(items()[1]!.getAttribute("data-stepper-status")).toBe("error");
      await press("next");
      expect(items()[1]!.hasAttribute("data-stepper-status")).toBe(false);
      await press(0);
      expect(complete()).toEqual([0, 1]);
      await press(1);
      await press(0);
      expect(complete()).toEqual([0, 1]);
      expect(style(link(1).querySelector("[data-stepper-slot='complete-label']")!, "display")).toBe(
        "block",
      );
      // past a finished step, straight back to where they were
      await press(2);
      expect(stepper().current).toBe("payment");
    });

    it("a step out of reach takes focus, says so, and ignores a click", async () => {
      mount(wizard());
      const disabled = () => NAMES.map((_, i) => link(i).getAttribute("aria-disabled"));
      expect(disabled()).toEqual([null, null, "true", "true"]);
      link(2).focus();
      expect(document.activeElement).toBe(link(2));
      fill("address");
      link(2).click();
      expect(stepper().current).toBe("address");
      await userEvent.keyboard("{Enter}");
      expect(stepper().current).toBe("address");
      expect(location.hash).toBe("");
      await press("next");
      expect(disabled()).toEqual([null, null, null, "true"]);
      stepper().setAttribute("data-stepper-linear", "false");
      await frame();
      expect(disabled()).toEqual([null, null, null, null]);
    });

    it("keeps up when the page sets a status or adds a step", async () => {
      mount(wizard());
      items()[1]!.setAttribute("data-stepper-status", "complete");
      await frame();
      expect(link(2).hasAttribute("aria-disabled")).toBe(false);
      const li = document.createElement("li");
      li.innerHTML = `<a data-stepper-slot="trigger" href="#extra"></a>`;
      const panel = document.createElement("section");
      panel.id = "extra";
      panel.setAttribute("data-stepper-slot", "panel");
      stepper().append(panel);
      el("ol").append(li);
      await frame();
      expect(link(4).getAttribute("aria-disabled")).toBe("true");
      expect(stepper().goTo("extra")).toBe(true);
      expect(shownPanels()).toEqual(["extra"]);
    });

    it("Next, Back, and the links skip a disabled step", async () => {
      mount(wizard({ trigger: { 1: `role="link" aria-disabled="true"` } }));
      fill("address", "payment");
      link(1).focus();
      expect(document.activeElement).not.toBe(link(1));
      expect(link(2).hasAttribute("aria-disabled")).toBe(false);
      await press("next");
      expect(stepper().current).toBe("payment");
      expect(link(1).getAttribute("aria-disabled")).toBe("true");
      await press("previous");
      expect(stepper().current).toBe("address");
      link(1).click();
      expect(stepper().current).toBe("address");
      expect(stepper().goTo("shipping")).toBe(false);
    });

    it("any order: every step opens without a check, and only Next finishes one", async () => {
      mount(wizard({ root: `data-stepper-linear="false"` }));
      await press(2);
      expect(stepper().current).toBe("payment");
      expect(complete()).toEqual([]);
      fill("payment");
      await press("next");
      expect(complete()).toEqual([2]);
    });

    it("marks the first enabled step when the page marks none", () => {
      mount(wizard({ current: -1, trigger: { 0: `role="link" aria-disabled="true"` } }));
      expect(stepper().current).toBe("shipping");
      expect(shownPanels()).toEqual(["shipping"]);
    });

    it("leaves a modified click and a link to a page to the browser", () => {
      mount(wizard({ trigger: { 0: `href="/address"` }, current: 1 }));
      const click = (i: number, init: MouseEventInit = {}) => {
        const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
        let prevented = false;
        document.addEventListener(
          "click",
          () => {
            prevented = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        link(i).dispatchEvent(event);
        return prevented;
      };
      expect(click(0)).toBe(false);
      expect(click(2, { metaKey: true })).toBe(false);
      expect(stepper().current).toBe("shipping");
      expect(click(3)).toBe(true);
    });
  });

  describe("event, methods, and commands", () => {
    it("fires before a move; canceled it stays, and next() goes on without a second one", async () => {
      mount(wizard());
      fill("address");
      cancel = true;
      await press("next");
      expect(changes).toEqual([{ from: "address", to: "shipping", cancelable: true }]);
      expect(stepper().current).toBe("address");
      expect(complete()).toEqual([]);
      expect(stepper().next()).toBe(true);
      expect(stepper().current).toBe("shipping");
      expect(complete()).toEqual([0]);
      expect(changes.length).toBe(1);
    });

    it("a listener may move the stepper itself", async () => {
      mount(wizard());
      fill("address");
      stepper().addEventListener("zazz:stepper-change", () => stepper().goTo("review"));
      await press("next");
      expect(stepper().current).toBe("review");
    });

    it("methods check nothing, and say whether they moved", () => {
      mount(wizard());
      expect(stepper().previous()).toBe(false);
      expect(stepper().goTo("nowhere")).toBe(false);
      expect(stepper().goTo("address")).toBe(false);
      expect(stepper().goTo("review")).toBe(true);
      expect(stepper().next()).toBe(false);
      expect(stepper().previous()).toBe(true);
      expect(stepper().current).toBe("payment");
      expect(changes).toEqual([]);
    });

    it("the commands behave like the slots, from anywhere", async () => {
      mount(
        `<div>${wizard()}<button id="out-next" type="button" commandfor="wizard" command="--stepper-next">Go</button>
        <button id="out-back" type="button" commandfor="wizard" command="--stepper-previous">Back</button></div>`,
      );
      await userEvent.click(el("#out-next"));
      expect(stepper().current).toBe("address");
      expect(invalid()).toEqual(["address"]);
      fill("address");
      await userEvent.click(el("#out-next"));
      expect(stepper().current).toBe("shipping");
      expect(document.activeElement).toBe(el("#shipping"));
      await userEvent.click(el("#out-back"));
      expect(stepper().current).toBe("address");
      expect(changes.map(({ to }) => to)).toEqual(["shipping", "address"]);
    });

    it("a slot with a command moves once", async () => {
      mount(wizard());
      fill("address", "shipping");
      slot("next").setAttribute("commandfor", "wizard");
      slot("next").setAttribute("command", "--stepper-next");
      await press("next");
      expect(stepper().current).toBe("shipping");
    });
  });

  describe("focus", () => {
    it("goes to the new panel, with no ring, and Tab goes on into it", async () => {
      mount(wizard());
      fill("address");
      slot("next").focus();
      await userEvent.keyboard("{Enter}");
      const panel = el("#shipping");
      expect(document.activeElement).toBe(panel);
      expect(panel.getAttribute("tabindex")).toBe("-1");
      expect(style(panel, "outline-style")).toBe("none");
      await userEvent.tab();
      expect(document.activeElement).toBe(input("shipping"));
      await press(0);
      expect(document.activeElement).toBe(el("#address"));
    });

    it("a method leaves focus alone, unless what had it is hidden now", () => {
      mount(`<div><button id="elsewhere">a</button>${wizard()}</div>`);
      el("#elsewhere").focus();
      stepper().goTo("shipping");
      expect(document.activeElement).toBe(el("#elsewhere"));
      link(1).focus();
      stepper().goTo("payment");
      expect(document.activeElement).toBe(link(1));
      input("payment").focus();
      stepper().goTo("review");
      expect(document.activeElement).toBe(el("#review"));
      slot("submit").focus();
      stepper().goTo("payment");
      expect(document.activeElement).toBe(el("#payment"));
      slot("previous").focus();
      stepper().goTo("address");
      expect(document.activeElement).toBe(el("#address"));
    });

    it("scrolls to the panel only when its top is out of view", async () => {
      const tall = `<div style="--h: 1500px"></div>`;
      mount(`<div>${wizard({ panels: { 0: tall, 1: tall, 2: tall } })}</div>`);
      document.documentElement.style.scrollBehavior = "auto";
      const scroll = (y: number) => scrollTo(0, y);
      const top = () => el(`#${stepper().current}`).getBoundingClientRect().top;
      scroll(0);
      slot("next").click();
      await frame();
      expect(scrollY).toBe(0);
      scroll(1200);
      slot("next").click();
      expect(stepper().current).toBe("payment");
      expect(Math.abs(top())).toBeLessThan(1);
      // under a sticky header
      el("#shipping").style.setProperty("--scroll-m", "80px");
      scroll(1200);
      slot("previous").click();
      expect(Math.abs(top() - 80)).toBeLessThan(1);
      scroll(0);
      document.documentElement.removeAttribute("style");
    });
  });

  it("the buttons change at once: Next and submit are never side by side", () => {
    mount(wizard({ current: 2 }));
    const buttons = () =>
      ["previous", "next", "submit"].filter((name) =>
        slot(name).checkVisibility({ visibilityProperty: true }),
      );
    expect(buttons()).toEqual(["previous", "next"]);
    stepper().goTo("review");
    expect(buttons()).toEqual(["previous", "submit"]);
    stepper().goTo("address");
    expect(buttons()).toEqual(["next"]);
  });

  it("works under a strict Content Security Policy", async () => {
    const host = document.createElement("iframe");
    host.style.cssText = "inline-size: 900px; block-size: 700px";
    // the origin by name: Firefox doesn't match 'self' in a srcdoc page
    const policy = `default-src 'none'; script-src ${location.origin}; style-src 'nonce-kit'; img-src data:; form-action 'none'`;
    const script = new URL("./stepper.ts", import.meta.url).href;
    host.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}">
      <style nonce="kit">${kitCss()}</style><script type="module" src="${script}"></script></head>
      <body>${wizard()}</body></html>`;
    document.body.replaceChildren(host);
    await expect
      .poll(() => host.contentDocument?.querySelector("ui-stepper")?.matches(":defined"))
      .toBe(true);
    const doc = host.contentDocument!;
    const violations: string[] = [];
    doc.addEventListener("securitypolicyviolation", (event) =>
      violations.push(event.violatedDirective),
    );
    const root = doc.querySelector<UiStepper>("ui-stepper")!;
    const next = doc.querySelector<HTMLElement>(`[data-stepper-slot="next"]`)!;
    next.click();
    expect(root.current).toBe("address");
    expect(doc.querySelector("#address-field")!.matches(":user-invalid")).toBe(true);
    doc.querySelector<HTMLInputElement>("#address-field")!.value = "x";
    next.click();
    expect(root.current).toBe("shipping");
    expect(doc.querySelector<HTMLElement>("#address")!.checkVisibility()).toBe(false);
    await frame();
    expect(violations).toEqual([]);
  });

  it("starts over in a page that a swap navigation brings, and leaves the old one clean", async () => {
    mount(`<main>${wizard()}</main>`);
    const old = stepper();
    const page = new DOMParser().parseFromString(
      `<!doctype html><body><main>${wizard({ current: 1 })}</main></body>`,
      "text/html",
    );
    swapBody(page.body);
    expect(stepper()).not.toBe(old);
    expect(stepper().current).toBe("shipping");
    expect(old.querySelectorAll("a[href][aria-disabled]").length).toBe(0);
    fill("address", "shipping");
    await press("next");
    expect(stepper().current).toBe("payment");
  });
});
