#!/usr/bin/env python3
"""Writes apps/docs/src/components/clips/SyntaxClip.astro from template.astro.txt.

Run `vp run generate:clips` (every clip), or `python3 gen.py` from any folder;
an optional path argument writes there instead (for diffing). `astro dev`
reruns it when this file or the template changes (scripts/clips/generate.ts).

Times are seconds on a 32s loop; `@@<sec>@@` in the template becomes its loop %.
Each typed segment's char count comes from its html, so ch widths always match.
"""
import html
import os
import pathlib
import re
import sys

LOOP = 32.0
HERE = pathlib.Path(__file__).parent


def pct(sec):
    v = round(sec / LOOP * 100, 3)
    return f"{v:g}"


def P(t):
    return f'<span class="fc-sx-p">{html.escape(t, quote=False)}</span>'


def T(t):
    return f'<span class="fc-sx-t">{t}</span>'


def A(t):
    return f'<span class="fc-sx-a">{t}</span>'


def S(t):
    return f'<span class="fc-sx-s">{html.escape(t, quote=False)}</span>'


def V(t):
    return f'<span class="fc-sx-s">{t}</span>'


def H(t):
    return f'<span class="fc-sx-h">{t}</span>'


def text_len(h):
    return len(html.unescape(re.sub(r"<[^>]+>", "", h)))


rules = []
windows = {}  # row id -> [start, end] of typing activity


def rule(sel, **props):
    body = "\n".join(f"    --fc-sx-{k}: {v};" for k, v in props.items())
    rules.append(f"  .fc-sx-{sel} {{\n{body}\n  }}")


def seg(kid, s, e, c, inner):
    """Typed: one ch per character from s to e (seconds); the caret stays until c."""
    rule(kid, s=pct(s), e=pct(e), n=text_len(inner), c=pct(c))
    return (
        f'<span class="fc-sx-k fc-sx-{kid}"><span class="fc-sx-type">{inner}</span>'
        f'<span class="fc-sx-caret"></span></span>'
    )


def reveal(kid, s, c, inner):
    """Appears whole at s (a hint, or an accepted completion); the caret stays until c."""
    rule(kid, s=pct(s), c=pct(c))
    return (
        f'<span class="fc-sx-k fc-sx-{kid}"><span class="fc-sx-reveal">{inner}</span>'
        f'<span class="fc-sx-caret"></span></span>'
    )


def new(rid, a):
    rule(rid, a=pct(a))
    return f"fc-sx-new fc-sx-{rid}"


def active(rid, ls, le):
    rule(f"{rid}-line", ls=pct(ls), le=pct(le))
    return f"fc-sx-active fc-sx-{rid}-line"


def U(name, value):
    return A(name) + P(":") + " " + V(value)


rows = [
    # 1: identity, then the preset's value from the completion popup
    (0, active("r1", 1.2, 6.0), P("<") + T("article")
        + seg("k1a", 1.2, 2.1, 2.9, " " + A("data-ui") + P("=") + S('"card"'))
        + seg("k1c", 2.9, 4.1, 5.1, " " + A("data-card-variant") + P("=") + S('"'))
        + reveal("k1b", 5.1, 6.0, V('floating"'))
        + P(">")),
    (2, "", P("<") + T("img")),
    (4, "", A("src") + P("=") + S('"observer.webp"')),
    (4, "", A("alt") + P("=") + S('""')),
    # 2: the photo's style block
    (4, new("r5", 6.4) + " " + active("r5", 6.4, 6.95), seg("k2a", 6.4, 6.85, 6.95, A("style") + P("=") + S('"'))),
    (6, new("r6", 6.95) + " " + active("r6", 6.95, 8.6),
        seg("k2b", 6.95, 7.6, 7.65, U("--size", "16"))
        + reveal("h2b", 7.65, 8.6, H(" ≈ 3.6–4rem") + P(";"))),
    (6, new("r7", 8.6) + " " + active("r7", 8.6, 10.4),
        seg("k2c", 8.6, 9.45, 9.5, U("--radius", "full"))
        + reveal("h2c", 9.5, 10.4, H(" = var(--radius-full)") + P(";"))),
    (4, new("r8", 10.4) + " " + active("r8", 10.4, 10.9), seg("k2d", 10.4, 10.45, 10.9, S('"'))),
    (2, "", P("/>")),
    # 3: the row opens up; its `>` drops to its own line
    (2, "", P("<") + T("div") + '<span class="fc-sx-gone">' + P(">") + "</span>"),
    (4, new("r11", 11.0) + " " + active("r11", 11.0, 11.55), seg("k3a", 11.0, 11.45, 11.55, A("style") + P("=") + S('"'))),
    (6, new("r12", 11.55) + " " + active("r12", 11.55, 12.95), seg("k3b", 11.55, 12.75, 12.95, U("--display", "flex-col") + P(";"))),
    (6, new("r13", 12.95) + " " + active("r13", 12.95, 15.9) + " fc-sx-tierline",
        seg("k3c", 12.95, 13.6, 14.6, A("--display--"))
        + reveal("k3c-ok", 14.6, 14.65, A("sm") + H(" ≥ 40rem") + P(":") + " ")
        + seg("k3c2", 14.65, 14.95, 15.9, V("flex") + P(";"))),
    (6, new("r14", 15.9) + " " + active("r14", 15.9, 18.3), seg("k3d", 15.9, 17.4, 18.3, U("--justify", "space-between") + P(";"))),
    (6, new("r15", 18.3) + " " + active("r15", 18.3, 20.2) + " fc-sx-tierline",
        seg("k3e", 18.3, 18.95, 19.0, A("--items--sm"))
        + reveal("k3e-hint", 19.0, 19.05, H(" ≥ 40rem") + P(":") + " ")
        + seg("k3e2", 19.05, 19.45, 20.2, V("center") + P(";"))),
    (6, new("r16", 20.2) + " " + active("r16", 20.2, 21.0),
        seg("k3f", 20.2, 20.7, 20.75, U("--gap", "3"))
        + reveal("h3f", 20.75, 21.0, H(" ≈ 0.675–0.75rem") + P(";"))),
    (4, new("r17", 21.0) + " " + active("r17", 21.0, 21.4), seg("k3g", 21.0, 21.05, 21.4, S('"'))),
    (2, new("r18", 11.0), P(">")),
    (4, "", P("<") + T("div") + P(">")),
    (6, "", P("<") + T("h3") + P(">") + "Field observer" + P("</") + T("h3") + P(">")),
    (6, "", P("<") + T("p") + P(">") + "Life list: 4 species" + P("</") + T("p") + P(">")),
    (4, "", P("</") + T("div") + P(">")),
    # 4: the button's identity and preset
    (4, active("r23", 21.5, 25.3), P("<") + T("button")
        + seg("k4", 21.5, 24.3, 25.3, " " + A("data-ui") + P("=") + S('"button"') + " "
              + A("data-button-variant") + P("=") + S('"primary"'))
        + P(">") + "Follow" + P("</") + T("button") + P(">")),
    (2, "", P("</") + T("div") + P(">")),
    (0, "", P("</") + T("article") + P(">")),
]

# The completion popups, as completion.ts returns them (label, detail), placed
# under the caret: (id, row index, left ch, width ch, open, accept, items)
popups = [
    ("1", 0, 39, 38, 4.15, 5.1, [
        ("floating", "Preset or config of the card primitive."),
        ("muted", ""),
        ("outline", ""),
    ]),
    ("2", 12, 17, 41, 13.65, 14.6, [
        ("--display--sm", "container ≥ 40rem"),
        ("--display--md", "container ≥ 48rem"),
        ("--display--lg", "container ≥ 64rem"),
        ("--display--xl", "container ≥ 80rem"),
        ("--display--2xl", "container ≥ 96rem"),
    ]),
]

ind = " " * 12
out = []
for i, cls, h in rows:
    classes = " ".join(c for c in ["fc-sx-row", f"fc-sx-i{i}" if i else "", cls] if c)
    out.append(f'{ind}<span class="{classes}">{h}</span>')

pop_html = []
for pid, row, left, width, s, c, items in popups:
    rules.append(
        f"  .fc-sx-suggest-{pid} {{\n    --fc-sx-s: {pct(s)};\n    --fc-sx-c: {pct(c)};\n"
        f"    top: calc({row + 1} * 1.7em);\n    left: {left}ch;\n    width: {width}ch;\n  }}"
    )
    lines = [f'{ind}<span class="fc-sx-suggest fc-sx-suggest-{pid}">']
    for n, (label, detail) in enumerate(items):
        on = " fc-sx-item-on" if n == 0 else ""
        lines.append(
            f'{ind}  <span class="fc-sx-item{on}"><span class="fc-sx-icon"></span>'
            f'<span class="fc-sx-label">{label}</span><span class="fc-sx-detail">{detail}</span></span>'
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
t = t.replace("@@ROWCOUNT@@", str(len(rows)))
t = re.sub(r"@@([0-9.]+)@@", lambda m: pct(float(m.group(1))), t)
assert "@@" not in t, re.findall(r"@@[^@]*@@", t)
DEFAULT_DEST = HERE.parents[2] / "src/components/clips/SyntaxClip.astro"
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DEST
dest.write_text(t)
longest = max(i + text_len(h) for i, _, h in rows)
print(f"wrote {os.path.relpath(dest)} (rows {len(rows)}, longest {longest})")
