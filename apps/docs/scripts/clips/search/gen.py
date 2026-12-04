#!/usr/bin/env python3
"""Writes apps/docs/src/components/clips/SyntaxSearchClip.astro from template.astro.txt.

Run `vp run generate:clips` (every clip), or `python3 gen.py` from any folder;
an optional path argument writes there instead (for diffing). `astro dev`
reruns it when this file or the template changes (scripts/clips/generate.ts).

Times are seconds on a 24s loop; `@@<sec>@@` in the template becomes its loop %.
Each typed segment's char count comes from its html, so ch widths always match.
The preview's layout keyframes come from STATES below, one state per change.
"""
import html
import os
import pathlib
import re
import sys

LOOP = 24.0
HERE = pathlib.Path(__file__).parent


def pct(sec):
    v = round(sec / LOOP * 100, 3)
    return f"{v:g}"


def P(t):
    return f'<span class="fc-sq-p">{html.escape(t, quote=False)}</span>'


def T(t):
    return f'<span class="fc-sq-t">{t}</span>'


def A(t):
    return f'<span class="fc-sq-a">{t}</span>'


def S(t):
    return f'<span class="fc-sq-s">{html.escape(t, quote=False)}</span>'


def V(t):
    return f'<span class="fc-sq-s">{t}</span>'


def H(t):
    return f'<span class="fc-sq-h">{t}</span>'


def text_len(h):
    return len(html.unescape(re.sub(r"<[^>]+>", "", h)))


rules = []


def rule(sel, **props):
    body = "\n".join(f"    --fc-sq-{k}: {v};" for k, v in props.items())
    rules.append(f"  .fc-sq-{sel} {{\n{body}\n  }}")


def seg(kid, s, e, c, inner):
    """Typed: one ch per character from s to e (seconds); the caret stays until c."""
    rule(kid, s=pct(s), e=pct(e), n=text_len(inner), c=pct(c))
    return (
        f'<span class="fc-sq-k fc-sq-{kid}"><span class="fc-sq-type">{inner}</span>'
        f'<span class="fc-sq-caret"></span></span>'
    )


def reveal(kid, s, c, inner):
    """Appears whole at s (a hint, or an accepted completion); the caret stays until c."""
    rule(kid, s=pct(s), c=pct(c))
    return (
        f'<span class="fc-sq-k fc-sq-{kid}"><span class="fc-sq-reveal">{inner}</span>'
        f'<span class="fc-sq-caret"></span></span>'
    )


def new(rid, a):
    rule(rid, a=pct(a))
    return f"fc-sq-new fc-sq-{rid}"


def active(rid, ls, le):
    rule(f"{rid}-line", ls=pct(ls), le=pct(le))
    return f"fc-sq-active fc-sq-{rid}-line"


def U(name, value):
    return A(name) + P(":") + " " + V(value)


def both(*cls):
    return " ".join(cls)


rows = [
    # 5: the form's style block opens; its `>` drops to its own line
    (0, "", P("<") + T("form") + " " + A("role") + P("=") + S('"search"')
        + '<span class="fc-sq-gone">' + P(">") + "</span>"),
    (2, both(new("r2", 9.1), active("r2", 9.1, 9.65)), seg("k5a", 9.1, 9.55, 9.65, A("style") + P("=") + S('"'))),
    (4, both(new("r3", 9.65), active("r3", 9.65, 11.4)), seg("k5b", 9.65, 10.75, 11.4, U("--display", "flex-col") + P(";"))),
    (4, both(new("r4", 11.4), active("r4", 11.4, 14.3), "fc-sq-tierline"),
        seg("k6a", 11.4, 12.0, 13.0, A("--display--"))
        + reveal("k6a-ok", 13.0, 13.05, A("sm") + H(" ≥ 40rem") + P(":") + " ")
        + seg("k6b", 13.05, 13.4, 14.3, V("flex") + P(";"))),
    (4, both(new("r5", 14.3), active("r5", 14.3, 15.5)),
        seg("k7", 14.3, 14.75, 14.8, U("--gap", "2"))
        + reveal("h7", 14.8, 15.5, H(" ≈ 0.45–0.5rem") + P(";"))),
    (2, both(new("r6", 15.5), active("r6", 15.5, 15.9)), seg("k8", 15.5, 15.55, 15.9, S('"'))),
    (0, new("r7", 9.1), P(">")),
    # 1: the field's identity
    (2, active("r8", 1.0, 2.4), P("<") + T("input")
        + seg("k1", 1.0, 1.75, 2.4, " " + A("data-ui") + P("=") + S('"input"'))
        + " " + A("name") + P("=") + S('"species"') + " " + A("placeholder") + P("=") + S('"Species"')
        + " " + P("/>")),
    # 2: the select's identity
    (2, active("r9", 2.6, 4.0), P("<") + T("select")
        + seg("k2", 2.6, 3.4, 4.0, " " + A("data-ui") + P("=") + S('"select"'))
        + " " + A("name") + P("=") + S('"region"') + P(">")),
    (4, "", P("<") + T("option") + P(">") + "Any region" + P("</") + T("option") + P(">")),
    (2, "", P("</") + T("select") + P(">")),
    # 3 + 4: the button's identity, then its preset from the completion popup
    (2, active("r12", 4.4, 8.9), P("<") + T("button")
        + seg("k3", 4.4, 5.25, 5.9, " " + A("data-ui") + P("=") + S('"button"'))
        + seg("k4a", 5.9, 7.0, 8.0, " " + A("data-button-variant") + P("=") + S('"p'))
        + reveal("k4b", 8.0, 8.9, V('rimary"'))
        + P(">") + "Search" + P("</") + T("button") + P(">")),
    (0, "", P("</") + T("form") + P(">")),
]

# The completion popups, as completion.ts returns them (label, detail), placed
# under the caret: (id, visible row, left ch, width ch, open, accept, items).
# The visible row counts only the lines open at that time.
popups = [
    ("1", 5, 46, 32, 7.05, 8.0, [
        ("primary", "Preset or config of the button primitive."),
    ]),
    ("2", 3, 15, 41, 12.05, 13.0, [
        ("--display--sm", "container ≥ 40rem"),
        ("--display--md", "container ≥ 48rem"),
        ("--display--lg", "container ≥ 64rem"),
        ("--display--xl", "container ≥ 80rem"),
        ("--display--2xl", "container ≥ 96rem"),
    ]),
]

# --- The preview's layout, one state per change ---------------------------
#
# Each control is absolutely placed in the form, so every change morphs:
# (left, top, width, height). Lengths in the stage em; 100% is the form's width.
# Bare: the reset leaves each control as inline text on one line, measured from
# the real elements (field 8.9em, select 4.2em, button 2.75em, 0.25em spaces,
# 1.4em tall). Field height --ui-field-h = 2em; --gap: 2 = 0.5em; the button
# with its identity is 4em wide.
MORPH = 0.45
EASE = "cubic-bezier(0.645, 0.045, 0.355, 1)"  # one axis
LEAD = "cubic-bezier(0.25, 1, 0.5, 1)"  # the axis that goes first
LAG = "cubic-bezier(0.76, 0, 0.24, 1)"  # the axis that follows

ROW_W = "calc((100% - 4em) / 2)"
GAP_W = "calc((100% - 5em) / 2)"

# (start, x curve, y curve, {control: (left, top, width, height)}, form height)
STATES = [
    (0, None, None, {
        "input": ("0em", "0em", "8.9em", "1.4em"),
        "select": ("9.15em", "0em", "4.2em", "1.4em"),
        "button": ("13.6em", "0em", "2.75em", "1.4em"),
    }, "1.4em"),
    # data-ui="input": 100% wide, so the others wrap under it (down, then left)
    (1.8, LAG, LEAD, {
        "input": ("0em", "0em", "100%", "2em"),
        "select": ("0em", "2em", "4.2em", "1.4em"),
        "button": ("4.45em", "2em", "2.75em", "1.4em"),
    }, "3.4em"),
    # data-ui="select": 100% too, and the button wraps again
    (3.45, LAG, LEAD, {
        "select": ("0em", "2em", "100%", "2em"),
        "button": ("0em", "4em", "2.75em", "1.4em"),
    }, "5.4em"),
    # data-ui="button": the default button
    (5.3, EASE, EASE, {
        "button": ("0em", "4em", "4em", "2em"),
    }, "6em"),
    # --display: flex-col: the button stretches
    (10.8, EASE, EASE, {
        "button": ("0em", "4em", "100%", "2em"),
    }, "6em"),
    # --display--sm: flex: one row (across, then up)
    (13.45, LEAD, LAG, {
        "input": ("0em", "0em", ROW_W, "2em"),
        "select": (ROW_W, "0em", ROW_W, "2em"),
        "button": ("calc(100% - 4em)", "0em", "4em", "2em"),
    }, "2em"),
    # --gap: 2
    (14.8, EASE, EASE, {
        "input": ("0em", "0em", GAP_W, "2em"),
        "select": (f"calc({GAP_W[5:-1]} + 0.5em)", "0em", GAP_W, "2em"),
    }, "2em"),
    # the window under 40rem: --sm stops applying, a stacked column with the gap
    (17.8, LAG, LEAD, {
        "input": ("0em", "0em", "100%", "2em"),
        "select": ("0em", "2.5em", "100%", "2em"),
        "button": ("0em", "5em", "100%", "2em"),
    }, "7em"),
    # back over 40rem: the row again
    (20.2, LEAD, LAG, {
        "input": ("0em", "0em", GAP_W, "2em"),
        "select": (f"calc({GAP_W[5:-1]} + 0.5em)", "0em", GAP_W, "2em"),
        "button": ("calc(100% - 4em)", "0em", "4em", "2em"),
    }, "2em"),
]


def keyframes(name, steps):
    """steps: [(start, curve, {prop: value})], the first at 0; each morphs over MORPH."""
    blocks = []
    for n, (start, _, props) in enumerate(steps):
        sel = "0%" if n == 0 else f"{pct(start + MORPH)}%"
        if n + 1 < len(steps):
            sel += f",\n    {pct(steps[n + 1][0])}%"
            curve = steps[n + 1][1]
        else:
            sel += ",\n    100%"
            curve = None
        body = "".join(f"      {k}: {v};\n" for k, v in props.items())
        if curve:
            body += f"      animation-timing-function: {curve};\n"
        blocks.append(f"    {sel} {{\n{body}    }}")
    return f"  @keyframes {name} {{\n" + "\n\n".join(blocks) + "\n  }"


def track(control, axis):
    """The control's x (left, width) or y (top, height) through STATES."""
    steps, last = [], None
    for start, cx, cy, boxes, _ in STATES:
        if control in boxes:
            left, top, width, height = boxes[control]
            last = {"left": left, "width": width} if axis == "x" else {"top": top, "height": height}
        steps.append((start, cx if axis == "x" else cy, dict(last)))
    return steps


frames = []
for control in ("input", "select", "button"):
    for axis in ("x", "y"):
        frames.append(keyframes(f"fc-sq-{control}-{axis}", track(control, axis)))
frames.append(keyframes("fc-sq-form", [(s, cy, {"height": h}) for s, _, cy, _, h in STATES]))

ind = " " * 12
out = []
for i, cls, h in rows:
    classes = " ".join(c for c in ["fc-sq-row", f"fc-sq-i{i}" if i else "", cls] if c)
    out.append(f'{ind}<span class="{classes}">{h}</span>')

pop_html = []
for pid, row, left, width, s, c, items in popups:
    rules.append(
        f"  .fc-sq-suggest-{pid} {{\n    --fc-sq-s: {pct(s)};\n    --fc-sq-c: {pct(c)};\n"
        f"    top: calc({row + 1} * 1.7em);\n    left: {left}ch;\n    width: {width}ch;\n  }}"
    )
    lines = [f'{ind}<span class="fc-sq-suggest fc-sq-suggest-{pid}">']
    for n, (label, detail) in enumerate(items):
        on = " fc-sq-item-on" if n == 0 else ""
        lines.append(
            f'{ind}  <span class="fc-sq-item{on}"><span class="fc-sq-icon"></span>'
            f'<span class="fc-sq-label">{label}</span><span class="fc-sq-detail">{detail}</span></span>'
        )
    lines.append(f"{ind}</span>")
    pop_html.append("\n".join(lines))

lns = "\n".join(f"{' ' * 12}<span>{n}</span>" for n in range(1, len(rows) + 1))

t = (HERE / "template.astro.txt").read_text()
# A formatter (Prettier, on save as Astro) can move a space inside a token
# (`@@X @@- y`); put it back outside, where calc() needs it around `-`
t = re.sub(r"@@(\s*)([A-Za-z0-9_.+]+)(\s*)@@", r"\1@@\2@@\3", t)
t = t.replace("@@LNS@@", lns).replace("@@ROWS@@", "\n".join(out))
t = t.replace("@@POPUPS@@", "\n".join(pop_html)).replace("@@RULES@@", "\n\n".join(rules))
t = t.replace("@@LAYOUT_KEYFRAMES@@", "\n\n".join(frames))
t = re.sub(r"@@([0-9.]+)@@", lambda m: pct(float(m.group(1))), t)
assert "@@" not in t, re.findall(r"@@[^@]*@@", t)
DEFAULT_DEST = HERE.parents[2] / "src/components/clips/SyntaxSearchClip.astro"
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DEST
dest.write_text(t)
longest = max(i + text_len(h) for i, _, h in rows)
print(f"wrote {os.path.relpath(dest)} (rows {len(rows)}, longest {longest})")
