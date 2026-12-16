# Progress, three ways. Each answers a different question.
#
#   Places    Where has my voice been? A map. Every real thing is a bend in the river,
#             newest by the sea. The hard ones look the same as the rest.
#   Expected  Was I right to worry? Two banks: what they thought, what happened.
#   Words     What did it feel like? One line they kept, filling the screen.
#
# From the app's own data: `what`, `went`, `happened` and `on` from reports, `tries`,
# kept lines, and times out loud. No share, no target, no missed day. "Expected"
# needs one thing the app doesn't keep yet: `predicted`, on the report.
import math
from kit import *
from a_flow import *
from a_tabs import PROOF, sup, stream

DONE = [("Order at the counter", 1), ("Ask for directions", 1), ("Talk in the meeting", 1), ("Return the shoes", 1), ("Call the dentist", 1)]
MONTHS = [("Order in a café", 9), ("Speak in meetings", 6), ("Phone interview", 1)]


def meander(stops):
    """A river's own curve through each stop, where it runs straight down: the
    sine-generated curve, which is how real rivers bend. Returns evenly spaced
    (x, y, direction, distance)."""
    out, far = [], 0.0
    for (x0, y0), (x1, y1) in zip(stops, stops[1:]):
        want = abs(x1 - x0) / (y1 - y0)
        lo, hi = 0.0, 2.2
        for _ in range(40):  # how hard it has to swing to get across in that drop
            w = (lo + hi) / 2
            ang = [w * math.sin(math.pi * (i + .5) / 80) for i in range(80)]
            dn, side = sum(map(math.cos, ang)) / 80, sum(map(math.sin, ang)) / 80
            lo, hi = (w, hi) if side < want * dn else (lo, w)
        size, sign = (y1 - y0) / dn, 1 if x1 > x0 else -1
        x, y = x0, y0
        for q in ang:
            out.append((x, y, q * sign, far))
            x += math.sin(q) * sign * size / 80
            y += math.cos(q) * size / 80
            far += size / 80
    return out


def river_map(c, stops, w0, w1, sea, spring=True):
    """The river down to the sea. w0 and w1 are its half widths, across the flow."""
    line = meander(stops)
    end = line[-1][3]

    def half(d, mouth=True):
        h = w0 * (w1 / w0) ** (d / end) + (46 * math.exp((d - end) / 9) if mouth else 0)
        return h * math.sin(min(1, d / 70) * math.pi / 2) if spring else h

    def off(p, e):
        x, y, q, _ = p
        return x - e * math.cos(q), y + e * math.sin(q)

    def body(q, add):
        e = lambda d: half(d, q == 1) * q + add * min(1, half(d) / 12)
        return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in [off(p, e(p[3])) for p in line] + [off(p, -e(p[3])) for p in reversed(line)]) + "Z"

    def shore(d):
        return f"M-4 {sea+d+8} C90 {sea+d+2} 130 {sea+d-4} 195 {sea+d-4} S310 {sea+d+4} 394 {sea+d-2} V860 H-4Z"
    s = "".join(f'<path d="{body(1, a)}" fill="{c[k]}"/><path d="{shore(-a)}" fill="{c[k]}"/>' for a, k in ((14, "s2"), (6.5, "s1"), (0, "field")))
    s += f'<path d="{body(.5, 0)}" fill="{c["d1"]}"/>'
    for dy, k in ((4, "d1"), (110, "d2")):
        s += f'<path d="M-4 {sea+dy+30} C120 {sea+dy+30} 180 {sea+dy} 394 {sea+dy} V860 H-4Z" fill="{c[k]}"/>'
    # Streaks fade in and out along their own length, and keep to their own lane.
    for n in range(40):
        lane, a = ((n * .618034) % 1) * 1.4 - .7, int(((n * .754878) % 1) * len(line))
        run = line[a:a + 26 + n * 7 % 16]
        if len(run) < 20 or half(run[0][3]) < 6 or run[-1][3] > end - 26:
            continue
        pts = [off(p, half(p[3]) * lane) for p in run]
        s += "".join(f'<path d="M{p[0]:.1f} {p[1]:.1f}L{r[0]:.1f} {r[1]:.1f}" stroke="#fff" stroke-width="1.4" stroke-opacity="{.4*math.sin(math.pi*(i+.5)/len(pts)):.2f}"/>' for i, (p, r) in enumerate(zip(pts, pts[1:])))
    return s, lambda y: half(min(line, key=lambda p: abs(p[1] - y))[3])


def places(c, things, w0, w1, title="You did<br>these", line="128 times out loud", go="Somewhere new", more=False, ev=""):
    """`more` is a long river: it comes in from above, and the page scrolls up to the rest."""
    n, sea, swing = len(things), 634, 70
    top, low = (330 if n > 4 else 342), 562
    ys = [top + i * (low - top) / max(1, n - 1) for i in range(n)] or [420, 530]
    turns = [(195 + (swing if i % 2 == 0 else -swing), y) for i, y in enumerate(ys)]
    stops = [(338, -20 if more else 196)] + turns + [(turns[-1][0] + (-34 if turns[-1][0] > 195 else 34), sea + 12)]
    i, half = river_map(c, stops, w0, w1, sea, not more)
    if things:
        i += "".join(f'<circle cx="{x}" cy="{y:.1f}" r="6" fill="#fff" stroke="{c["field"]}" stroke-width="3"/>' for x, y in turns)
    s = svg(i, label="Your river, from its source to the sea. Each bend is something you did.")
    s += big(title, c["ink"], 76, 76, y=72) + (sup(24, 232, 220, line, c["ink2"]) if line else "")
    s += orb(322, 60, "Your numbers", "more", c["ink"], GL(c))
    for (t, k), (x, y) in zip(things, turns):
        e = half(y) + 14
        left, w = (24, x - e - 34) if x > 195 else (x + e + 12, 366 - x - e - 12)
        again = f'<span style="display:block;font-family:{UI};font-size:15px;line-height:20px;font-weight:400;letter-spacing:0;color:{c["ink2"]}">{k} times</span>' if k > 1 else ""
        s += f'<button {ev} style="position:absolute;left:{left:.0f}px;top:{y-24:.0f}px;width:{w:.0f}px;height:48px;display:flex;align-items:center;text-align:left;color:{c["ink"]};font-family:{DISP};font-size:21px;line-height:24px;font-weight:600;letter-spacing:-.3px"><span>{t}{again}</span></button>'
    return s + btn(24, 664, 342, 76, go, c["btn"], c["btnink"], 28) + tabs(c, "Progress")


def first_day(c):
    """A spring and nothing else. No empty chart, no row of zeros."""
    cx, cy = 195, 420
    i = "".join(f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r*.62:.0f}" fill="none" stroke="{c["s1"]}" stroke-width="1.5" stroke-opacity="{o}"/>' for r, o in ((84, .75), (116, .45), (150, .22)))
    i += f'<ellipse cx="{cx}" cy="{cy}" rx="58" ry="36" fill="{c["s2"]}"/><ellipse cx="{cx}" cy="{cy}" rx="50" ry="31" fill="{c["s1"]}"/><ellipse cx="{cx}" cy="{cy}" rx="42" ry="26" fill="{c["field"]}"/>'
    s = svg(i, label="A small spring") + big("It starts<br>here", c["ink"], 76, 76, y=72) + sup(24, 232, 300, "The first one can be small", c["ink2"])
    return s + btn(24, 664, 342, 76, "Pick your first", c["tint"], "#062A31" if c["dark"] else "#fff", 28) + tabs(c, "Progress")


def opened(c):
    """A bend, tapped. This is the hard one, and it gets the same screen as the others."""
    s = water(c, 262, obs=[(195, 726, 171, 50)], first=620) + orb(16, 60, "Back to the river", "back", c["ink"], GL(c))
    s += big("“I’ll give up<br>halfway”", c["ink2"], 38, 44, y=124)
    s += big("It was hard.<br>You went", c["on"], 56, 62, y=470) + sup(24, 606, 342, "Return the shoes, December 8", c["on2"])
    return s + btn(24, 676, 342, 100, "Go again", c["btn"], c["btnink"], 32)


def expected(c):
    """Two banks. Their worry stays where it was; what happened is the water."""
    # The shore opens out at the foot, so the button always sits on water.
    def edge_(y, d=0):
        return max(-30, 196 + d + 15 * math.sin(y / 88 + .6) + 5 * math.sin(y / 37) - 220 * math.exp((y - 648) / 15 if y < 700 else 4))
    shore = lambda d: "M" + " L".join(f"{edge_(y, d):.1f} {y}" for y in range(-4, 861, 8)) + " L394 860 L394 -4Z"
    i = "".join(f'<path d="{shore(d)}" fill="{c[k]}"/>' for d, k in ((-18, "s2"), (-8, "s1"), (0, "field")))
    for d, k in ((84, "d1"), (150, "d2")):
        i += "<path d=\"M" + " L".join(f"{196+d+15*math.sin(y/88+.6)+5*math.sin(y/37):.1f} {y}" for y in range(-4, 861, 8)) + f" L394 860 L394 -4Z\" fill=\"{c[k]}\"/>"
    for n in range(30):
        x, a, length = 40 + ((n * .618034) % 1) * 190, ((n * .754878) % 1) * 480, 60 + 60 * ((n * .37) % 1)
        ys = [a + length * j / 12 for j in range(13)]
        i += "".join(f'<path d="M{edge_(p, x):.1f} {p:.1f}L{edge_(r, x):.1f} {r:.1f}" stroke="#fff" stroke-width="1.5" stroke-opacity="{.2*math.sin(math.pi*(j+.5)/12):.2f}"/>' for j, (p, r) in enumerate(zip(ys, ys[1:])))
    s = svg(i, label="")
    s += big("You<br>thought", c["ink"], 42, 44, y=76, w=170) + big("Then", c["on"], 42, 44, x=226, y=120, w=150)
    said = {"Didn’t happen": "It didn’t happen", "Handled it": "You handled it", "Some of it": "Some of it happened", "It was hard": "It was hard, and you went"}
    for n, (what, fear, got) in enumerate(PROOF):
        y = 182 + n * 88
        s += f'<button aria-label="{what}" style="position:absolute;left:0;top:{y}px;width:390px;height:84px;text-align:left"><span style="position:absolute;left:24px;top:0;width:140px;height:84px;display:flex;align-items:center;font-size:17px;line-height:22px;color:{c["ink2"]}">“{fear}”</span><span style="position:absolute;left:226px;top:0;width:146px;height:84px;display:flex;align-items:center;font-family:{DISP};font-size:22px;line-height:26px;font-weight:600;letter-spacing:-.3px;color:{c["on"]}">{said[got]}</span></button>'
    return s + btn(24, 664, 342, 76, "Somewhere new", c["btn"], c["btnink"], 28) + tabs(c, "Progress")


def words(c):
    """Nothing but what they wrote, the day they wrote it. Tap for another."""
    s = water(c, 366, first=780) + orb(322, 60, "Your numbers", "more", c["ink"], GL(c))
    s += big("“She asked me to spell it. I spelled it. That was all.”", c["ink"], 50, 55, y=124)
    s += at(24, 592, 342, f'<div style="font-size:20px;line-height:26px;font-weight:600;color:{c["on"]}">Call the dentist</div><div style="font-size:17px;line-height:24px;color:{c["on2"]}">December 11</div>')
    return s + btn(24, 664, 342, 76, "Another one", c["btn"], c["btnink"], 28) + tabs(c, "Progress")
