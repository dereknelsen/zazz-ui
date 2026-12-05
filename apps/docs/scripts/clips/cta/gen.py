#!/usr/bin/env python3
"""Writes apps/docs/src/components/clips/SyntaxCtaClip.astro from template.astro.txt.

Run `vp run generate:clips` (every clip), or `python3 gen.py` from any folder;
an optional path argument writes there instead (for diffing). `astro dev`
reruns it when this file or the template changes (scripts/clips/generate.ts).

Times are seconds on the timeline (it plays once); `@@<sec>@@` in the template becomes its %.
Each typed segment's char count comes from its html, so ch widths always match.
A line can open (`a`) and fold away (`f`); a folded group keeps its first line,
which gains a fold chip and its closing tag. The preview's layout keyframes come
from STATES below, one state per change.
"""
import html
import os
import pathlib
import re
import sys

LOOP = 32.5  # the clip plays once; the last beat is at 32.4s
HERE = pathlib.Path(__file__).parent


def pct(sec):
    v = round(sec / LOOP * 100, 3)
    return f"{v:g}"


def P(t):
    return f'<span class="fc-ct-p">{html.escape(t, quote=False)}</span>'


def T(t):
    return f'<span class="fc-ct-t">{t}</span>'


def A(t):
    return f'<span class="fc-ct-a">{t}</span>'


def S(t):
    return f'<span class="fc-ct-s">{html.escape(t, quote=False)}</span>'


def V(t):
    return f'<span class="fc-ct-s">{t}</span>'


def H(t):
    return f'<span class="fc-ct-h">{t}</span>'


def text_len(h):
    return len(html.unescape(re.sub(r"<[^>]+>", "", h)))


rules = []


def rule(sel, **props):
    body = "\n".join(f"    --fc-ct-{k}: {v};" for k, v in props.items())
    rules.append(f"  .fc-ct-{sel} {{\n{body}\n  }}")


def seg(kid, s, e, c, inner):
    """Typed: one ch per character from s to e (seconds); the caret stays until c."""
    rule(kid, s=pct(s), e=pct(e), n=text_len(inner), c=pct(c))
    return (
        f'<span class="fc-ct-k fc-ct-{kid}"><span class="fc-ct-type">{inner}</span>'
        f'<span class="fc-ct-caret"></span></span>'
    )


def reveal(kid, s, c, inner):
    """Appears whole at s (a hint, an accepted completion, a fold); the caret stays until c."""
    rule(kid, s=pct(s), c=pct(c))
    return (
        f'<span class="fc-ct-k fc-ct-{kid}"><span class="fc-ct-reveal">{inner}</span>'
        f'<span class="fc-ct-caret"></span></span>'
    )


def gone(gid, g, inner):
    """Leaves at g: a start tag's `>` when its style block opens."""
    rule(gid, g=pct(g))
    return f'<span class="fc-ct-gone fc-ct-{gid}">{inner}</span>'


def folded(kid, f):
    """The fold chip and the closing tag, shown on a group's first line from f."""
    return reveal(kid, f, f, '<span class="fc-ct-fold">⋯</span>' + P("</") + T("div") + P(">"))


def U(name, value):
    return A(name) + P(":") + " " + V(value)


def Tier(name, tier, hint):
    return A(name) + H(f" {hint}") + P(":") + " "


rows = []  # (indent, html, open, fold, active (start, end) or None, tierline)


def row(indent, h, a=None, f=None, act=None, tier=False):
    rows.append((indent, h, a, f, act, tier))


# --- Times (seconds) ---
OUTER = 11.7  # the outer style block opens
TEXT_F = 11.35  # the text group folds (a stack as it is: the line-height spaces it)
ACT_S, ACT_F = 8.0, 11.0  # the actions group's style block opens; the group folds

# 4: the band's style block, line by line
row(0, P("<") + T("div") + gone("g0", OUTER, P(">")))
row(2, seg("k4a", 11.7, 12.15, 12.25, A("style") + P("=") + S('"')), a=OUTER, act=(11.7, 12.25))
row(4, seg("k4b", 12.25, 13.25, 13.3, U("--display", "flex-col") + P(";")), a=12.25, act=(12.25, 13.3))
row(4, seg("k4c", 13.3, 13.7, 13.75, U("--gap", "4"))
    + reveal("h4c", 13.75, 14.3, H(" ≈ 0.9–1rem") + P(";")), a=13.3, act=(13.3, 14.3))
row(4, seg("k4d", 14.3, 14.9, 15.9, A("--display--m"))
    + reveal("k4d-ok", 15.9, 15.95, A("d") + H(" ≥ 48rem") + P(":") + " ")
    + seg("k4e", 15.95, 16.3, 16.9, V("flex") + P(";")), a=14.3, act=(14.3, 16.9), tier=True)
row(4, seg("k4f", 16.9, 17.5, 17.55, A("--items--md"))
    + reveal("h4f", 17.5, 17.55, H(" ≥ 48rem") + P(":") + " ")
    + seg("k4g", 17.55, 17.9, 18.4, V("center") + P(";")), a=16.9, act=(16.9, 18.4), tier=True)
row(4, seg("k4h", 18.4, 19.6, 20.1, U("--justify", "space-between") + P(";")), a=18.4, act=(18.4, 20.1))
row(4, seg("k4i", 20.1, 21.25, 21.7, U("--bg", "var(--color-card)") + P(";")), a=20.1, act=(20.1, 21.7))
row(4, seg("k4m", 21.7, 22.15, 22.6, U("--border", "1") + P(";")), a=21.7, act=(21.7, 22.6))
row(4, seg("k4j", 22.6, 22.95, 23.0, U("--p", "4"))
    + reveal("h4j", 23.0, 23.5, H(" ≈ 0.9–1rem") + P(";")), a=22.6, act=(22.6, 23.5))
row(4, seg("k4k", 23.5, 24.05, 24.1, U("--radius", "4.5"))
    + reveal("h4k", 24.1, 24.65, H(" ≈ 1.012–1.125rem") + P(";")), a=23.5, act=(23.5, 24.65))
row(4, seg("k4n", 24.65, 25.25, 25.7, U("--elevation", "3") + P(";")), a=24.65, act=(24.65, 25.7))
row(2, seg("k4l", 25.7, 25.75, 26.0, S('"')), a=25.7, act=(25.7, 26.0))
row(0, P(">"), a=OUTER)

# 3: the text group, folded as it is: the heading's line-height spaces it
row(2, P("<") + T("div") + P(">") + folded("f1", TEXT_F))
row(4, P("<") + T("img") + " " + A("src") + P("=") + S('"/fieldnotes/dodo.webp"') + " " + A("alt") + P("=") + S('""')
    + " " + A("width") + P("=") + S('"32"') + " " + A("height") + P("=") + S('"32"') + " " + P("/>"), f=TEXT_F)
row(4, P("<") + T("h2") + P(">") + "Seen a dodo?" + P("</") + T("h2") + P(">"), f=TEXT_F)
row(4, P("<") + T("p") + P(">") + "Log it in ten seconds." + P("</") + T("p") + P(">"), f=TEXT_F)
row(2, P("</") + T("div") + P(">"), f=TEXT_F)

# 1 + 2: the links become buttons, with presets; then the group is a flex row, folded
row(2, P("<") + T("div") + gone("g2", ACT_S, P(">")) + folded("f2", ACT_F), act=(8.0, 10.7))
row(4, seg("k2a", 8.0, 8.45, 8.55, A("style") + P("=") + S('"')), a=ACT_S, f=ACT_F)
row(6, seg("k2b", 8.55, 9.3, 9.35, U("--display", "flex") + P(";")), a=8.55, f=ACT_F)
row(6, seg("k2c", 9.35, 9.75, 9.8, U("--gap", "2"))
    + reveal("h2c", 9.8, 10.4, H(" ≈ 0.45–0.5rem") + P(";")), a=9.35, f=ACT_F)
row(4, seg("k2d", 10.4, 10.45, 10.7, S('"')), a=10.4, f=ACT_F)
row(2, P(">"), a=ACT_S, f=ACT_F)
row(4, P("<") + T("a") + " " + A("href") + P("=") + S('"#"')
    + seg("k1a", 1.0, 1.8, 2.4, " " + A("data-ui") + P("=") + S('"button"'))
    + seg("k1b", 2.4, 3.5, 4.5, " " + A("data-button-variant") + P("=") + S('"pr'))
    + reveal("k1c", 4.5, 5.2, V('imary"'))
    + P(">") + "Log it" + P("</") + T("a") + P(">"), f=ACT_F, act=(1.0, 5.2))
row(4, P("<") + T("a") + " " + A("href") + P("=") + S('"#"')
    + seg("k1d", 5.4, 6.15, 6.25, " " + A("data-ui") + P("=") + S('"button"'))
    + seg("k1e", 6.25, 7.3, 7.8, " " + A("data-button-variant") + P("=") + S('"ghost"'))
    + P(">") + "Map" + P("</") + T("a") + P(">"), f=ACT_F, act=(5.4, 7.8))
row(2, P("</") + T("div") + P(">"), f=ACT_F)
row(0, P("</") + T("div") + P(">"))


def visible_row(i, t):
    """Where row i sits at time t: the rows above it that are open."""
    return sum(1 for _, _, a, f, _, _ in rows[:i] if (a is None or a <= t) and (f is None or t < f))


def row_of(snippet):
    return next(i for i, r in enumerate(rows) if snippet in r[1])


# The completion popups, as completion.ts returns them (label, detail), placed
# under the caret: (id, row, left ch, width ch, open, accept, items)
popups = [
    ("1", row_of("k1b"), 51, 30, 3.55, 4.5, [
        ("primary", "Preset or config of the button primitive."),
    ]),
    ("2", row_of("k4d"), 15, 41, 14.95, 15.9, [
        ("--display--md", "container ≥ 48rem"),
    ]),
]

# --- The window drag, and when it crosses 48rem -----------------------------
#
# The window (20.5em) is dragged to 13em on ease-in-out-cubic and back. The row
# fits down to a 19em window; 20em stands for 48rem, crossed early in the drag
# while the window is still slow, so the links stack before the narrowing
# window can pull them across the text. The layout changes where the eased drag
# crosses it, not at the drag's midpoint.
WIN, NARROW, AT = 20.5, 13.0, 20.0
DRAG = 1.2
DOWN, BACK = 27.5, 29.9  # each drag's start


def bezier_t(p, x1=0.645, y1=0.045, x2=0.355, y2=1):
    """The time fraction where a cubic-bezier's progress reaches p."""
    def at(s, a, b):
        return 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if at(mid, y1, y2) < p else (lo, mid)
    return at(lo, x1, x2)


p = (WIN - AT) / (WIN - NARROW)
CROSS1 = round(DOWN + DRAG * bezier_t(p), 2)
CROSS2 = round(BACK + DRAG * bezier_t(1 - p), 2)

# --- The preview's layout, one state per change -----------------------------
#
# Every part is placed in the band's content box, so every change morphs:
# (left, top, width, height); None leaves a property to the element. Lengths in
# the stage em; 100% is the content box's width. The image is 2em (32px) square
# and never moves; heading 1.4em tall, text 1.15em;
# the text block is TW wide. Bare links are inline text (1.4em lines, a 0.25em
# space; Log it 2.25em, Map 1.75em); as buttons they are 2em tall (--ui-field-h), Log it 3.25em and Map 2.85em
# wide (measured text plus --ui-field-px each side). --gap: 2 = 0.5em, --gap: 4 = 1em.
MORPH = 0.45
EASE = "cubic-bezier(0.645, 0.045, 0.355, 1)"  # one axis
LEAD = "cubic-bezier(0.25, 1, 0.5, 1)"  # the axis that goes first
LAG = "cubic-bezier(0.76, 0, 0.24, 1)"  # the axis that follows

TW = 7.7
B1, B2 = 3.25, 2.85
ACTIONS = B1 + 0.5 + B2
TALL = 4.55  # the text block: image 2 + heading 1.4 + text 1.15, no gap
ROW_X = TW + 1  # beside the text, after --gap: 4


def em(v):
    return f"{round(v, 3):g}em"


# (start, x curve, y curve, {part: (left, top, width, height)}, content height)
STATES = [
    (0, None, None, {
        "title": ("0em", "2em", None, None),
        "para": ("0em", "3.4em", None, None),
        "btn1": ("0em", "4.55em", "2.25em", "1.4em"),
        "btn2": ("2.5em", "4.55em", "1.75em", "1.4em"),
    }, "5.95em"),
    # data-ui="button" on Log it: the default button; Map rides its line box
    (1.85, EASE, EASE, {
        "btn1": ("0em", "4.55em", em(B1), "2em"),
        "btn2": (em(B1 + 0.25), "4.85em", "1.75em", "1.4em"),
    }, "6.55em"),
    # data-ui="button" on Map
    (6.2, EASE, EASE, {
        "btn2": (em(B1 + 0.25), "4.55em", em(B2), "2em"),
    }, "6.55em"),
    # --display: flex drops the space between them; --gap: 2 puts back 0.5em
    (9.35, EASE, EASE, {"btn2": (em(B1), "4.55em", em(B2), "2em")}, "6.55em"),
    (9.8, EASE, EASE, {"btn2": (em(B1 + 0.5), "4.55em", em(B2), "2em")}, "6.55em"),
    # the band: --gap: 4
    (13.75, EASE, EASE, {
        "btn1": ("0em", em(TALL + 1), em(B1), "2em"),
        "btn2": (em(B1 + 0.5), em(TALL + 1), em(B2), "2em"),
    }, em(TALL + 3)),
    # --display--md: flex: one row; the actions stretch to the text's height.
    # They rise past the text, so x leads harder than LEAD (ease-out-expo)
    (16.35, "cubic-bezier(0.16, 1, 0.3, 1)", LAG, {
        "btn1": (em(ROW_X), "0em", em(B1), em(TALL)),
        "btn2": (em(ROW_X + B1 + 0.5), "0em", em(B2), em(TALL)),
    }, em(TALL)),
    # --items--md: center
    (17.95, EASE, EASE, {
        "btn1": (em(ROW_X), em((TALL - 2) / 2), em(B1), "2em"),
        "btn2": (em(ROW_X + B1 + 0.5), em((TALL - 2) / 2), em(B2), "2em"),
    }, em(TALL)),
    # --justify: space-between
    (19.65, EASE, EASE, {
        "btn1": (f"calc(100% - {em(ACTIONS)})", em((TALL - 2) / 2), em(B1), "2em"),
        "btn2": (f"calc(100% - {em(B2)})", em((TALL - 2) / 2), em(B2), "2em"),
    }, em(TALL)),
    # the window under 48rem: both --md lines stop applying, the band stacks
    (CROSS1, LAG, LEAD, {
        "btn1": ("0em", em(TALL + 1), em(B1), "2em"),
        "btn2": (em(B1 + 0.5), em(TALL + 1), em(B2), "2em"),
    }, em(TALL + 3)),
    # back over 48rem
    (CROSS2, LEAD, LAG, {
        "btn1": (f"calc(100% - {em(ACTIONS)})", em((TALL - 2) / 2), em(B1), "2em"),
        "btn2": (f"calc(100% - {em(B2)})", em((TALL - 2) / 2), em(B2), "2em"),
    }, em(TALL)),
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


def track(part, axis):
    """The part's x (left, width) or y (top, height) through STATES."""
    steps, last = [], None
    for start, cx, cy, boxes, _ in STATES:
        if part in boxes:
            left, top, width, height = boxes[part]
            pair = (("left", left), ("width", width)) if axis == "x" else (("top", top), ("height", height))
            last = {k: v for k, v in pair if v is not None}
        steps.append((start, cx if axis == "x" else cy, dict(last)))
    # drop steps that change nothing, so a still part has no keyframe there
    kept = [steps[0]]
    for s in steps[1:]:
        if s[2] != kept[-1][2]:
            kept.append(s)
    return kept


frames = []
for part in ("title", "para", "btn1", "btn2"):
    for axis in ("x", "y"):
        steps = track(part, axis)
        if len(steps) > 1:
            frames.append(keyframes(f"fc-ct-{part}-{axis}", steps))
heights = [(s, cy, {"height": h}) for s, _, cy, _, h in STATES]
frames.append(keyframes("fc-ct-content", [heights[0]] + [h for i, h in enumerate(heights[1:], 1) if h[2] != heights[i - 1][2]]))

# --- Write ----------------------------------------------------------------------

ind = " " * 12
out = []
for i, (indent, h, a, f, act, tier) in enumerate(rows):
    cls = ["fc-ct-row"]
    if indent:
        cls.append(f"fc-ct-i{indent}")
    props = {}
    if a is not None:
        props["a"] = pct(a)
    if f is not None:
        props["f"] = pct(f)
    if act:
        props["ls"], props["le"] = pct(act[0]), pct(act[1])
        cls.append("fc-ct-active")
    if tier:
        cls.append("fc-ct-tierline")
    if props:
        rule(f"r{i}", **props)
        cls.append(f"fc-ct-r{i}")
    out.append(f'{ind}<span class="{" ".join(cls)}">{h}</span>')

pop_html = []
for pid, r, left, width, s, c, items in popups:
    rules.append(
        f"  .fc-ct-suggest-{pid} {{\n    --fc-ct-s: {pct(s)};\n    --fc-ct-c: {pct(c)};\n"
        f"    top: calc({visible_row(r, s) + 1} * 1.7em);\n    left: {left}ch;\n    width: {width}ch;\n  }}"
    )
    lines = [f'{ind}<span class="fc-ct-suggest fc-ct-suggest-{pid}">']
    for n, (label, detail) in enumerate(items):
        on = " fc-ct-item-on" if n == 0 else ""
        lines.append(
            f'{ind}  <span class="fc-ct-item{on}"><span class="fc-ct-icon"></span>'
            f'<span class="fc-ct-label">{label}</span><span class="fc-ct-detail">{detail}</span></span>'
        )
    lines.append(f"{ind}</span>")
    pop_html.append("\n".join(lines))

most = max(sum(1 for r in rows if (r[2] is None or r[2] <= t / 20) and (r[3] is None or t / 20 < r[3])) for t in range(0, int(LOOP * 20)))
lns = "\n".join(f"{' ' * 12}<span>{n}</span>" for n in range(1, most + 1))

t = (HERE / "template.astro.txt").read_text()
# A formatter (Prettier, on save as Astro) can move a space inside a token
# (`@@X @@- y`); put it back outside, where calc() needs it around `-`
t = re.sub(r"@@(\s*)([A-Za-z0-9_.+]+)(\s*)@@", r"\1@@\2@@\3", t)
t = t.replace("@@LNS@@", lns).replace("@@ROWS@@", "\n".join(out))
t = t.replace("@@POPUPS@@", "\n".join(pop_html)).replace("@@RULES@@", "\n\n".join(rules))
t = t.replace("@@LAYOUT_KEYFRAMES@@", "\n\n".join(frames))
t = t.replace("@@CROSS1@@", f"@@{CROSS1}@@").replace("@@CROSS2@@", f"@@{CROSS2}@@")
t = t.replace("@@CROSS1+0.2@@", f"@@{CROSS1 + 0.2}@@").replace("@@CROSS2+0.2@@", f"@@{CROSS2 + 0.2}@@")
t = t.replace("@@CROSS1S@@", f"{CROSS1}s").replace("@@CROSS2S@@", f"{CROSS2}s")
t = re.sub(r"@@([0-9.]+)@@", lambda m: pct(float(m.group(1))), t)
assert "@@" not in t, re.findall(r"@@[^@]*@@", t)
DEFAULT_DEST = HERE.parents[2] / "src/components/clips/SyntaxCtaClip.astro"
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DEST
dest.write_text(t)
longest = max(i + text_len(h) for i, h, *_ in rows)
print(f"wrote {os.path.relpath(dest)} (rows {len(rows)}, most open {most}, longest {longest}, "
      f"crosses at {CROSS1}s and {CROSS2}s)")
