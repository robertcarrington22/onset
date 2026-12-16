# A. The current. Flow as water and as a state of mind.
#
# Water: the voice curve is the water's edge. Lines in the water are real
# streamlines (potential flow past a round obstacle), so they part around a
# button or a stone and close again behind it. A stuck word is a stone: the
# water goes round it and keeps going. Nothing here says smooth is better.
#
# State of mind: one goal, no counter, no clock, and no verdict between lines.
# The next line arrives when you tap, and what was heard waits downstream.
import math
from kit import *
import a_rise as a
from voice import voice, SAMPLE

W1 = dict(L, bg="#EEF5F5", s2="#C5E0E2", s1="#6FB2BB", field="#0E6E7E", d1="#0B6271", d2="#085463", d3="#064653", stone="#E9F0EE", stoneink="#10262B")
W2 = dict(D, bg="#061113", s2="#12343B", s1="#17505B", field="#0D4F5C", d1="#0A4450", d2="#083943", d3="#062E37", stone="#C9D6D6", stoneink="#0B1E22")


def shift(path, dy, dx=0):
    """The same edge, moved, for the bands above and below the surface."""
    out = []
    for pt in path[1:].split(" L"):
        x, y = map(float, pt.split())
        out.append(f"{x+dx:.0f} {y+dy:.1f}")
    return "M-40 " + out[0].split()[1] + " L" + " L".join(out) + " L430 " + out[-1].split()[1]


def past(y0, obs, n=66):
    """One streamline, left to right, parting round each obstacle (cx, cy, rx, ry)."""
    pts, y = [], y0
    for i in range(n + 1):
        x = -20 + 430 * i / n
        for _ in range(14):
            f, g = y - y0, 1.0
            for cx, cy, rx, ry in obs:
                X, Y = (x - cx) * ry / rx, y - cy
                r2 = max(X * X + Y * Y, ry * ry * .98)
                f -= ry * ry * Y / r2
                g -= ry * ry * (r2 - 2 * Y * Y) / (r2 * r2)
            y -= max(-14, min(14, f / (g if abs(g) > .25 else .25)))
        pts.append((x, y))
    return "M" + " L".join(f"{p:.0f} {q:.1f}" for p, q in pts)


def down(x0, stones, top=0, bot=844, n=110):
    """One streamline, top to bottom, parting round round stones (cx, cy, r)."""
    pts, x = [], x0
    for i in range(n + 1):
        y = top - 20 + (bot - top + 40) * i / n
        for _ in range(14):
            f, g = x - x0, 1.0
            for cx, cy, r in stones:
                X, Y = x - cx, y - cy
                r2 = max(X * X + Y * Y, r * r * .98)
                f -= r * r * X / r2
                g -= r * r * (r2 - 2 * X * X) / (r2 * r2)
            x -= max(-12, min(12, f / (g if abs(g) > .25 else .25)))
        pts.append((x, y))
    return "M" + " L".join(f"{p:.1f} {q:.0f}" for p, q in pts)


def lines(ds, op=.2, w=1.5, fade=None):
    """Long dashes that drift along each streamline, in the prototype, at one fixed pace.
    `fade` (top, bottom) clears the lines from behind the words above them."""
    s = "".join(f'<path class="drift" d="{d}" fill="none" stroke="#FFFFFF" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round" stroke-dasharray="{150+(i*37)%90} {60+(i*23)%40}" stroke-dashoffset="{(i*61)%200}"/>' for i, d in enumerate(ds))
    if not fade:
        return s
    t, b = fade
    return f'<linearGradient id="g{t}" gradientUnits="userSpaceOnUse" x1="0" y1="{t}" x2="0" y2="{b}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="m{t}" maskUnits="userSpaceOnUse" x="-40" y="0" width="480" height="900"><rect x="-40" width="480" height="900" fill="url(#g{t})"/></mask><g mask="url(#m{t})">{s}</g>'


def svg(inner, h=844, css="", label=""):
    who = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return f'<svg {who} style="position:absolute;left:0;top:0;{css}" width="390" height="{h}" viewBox="0 0 390 {h}">{inner}</svg>'


def water(c, y, path=EASED, ghost=False, obs=(), first=None):
    """The water from its edge down. `y` is where the edge sits on the screen."""
    s = f'<path d="{shift(path, y-34, 22)} V900 H-40Z" fill="{c["s2"]}"/><path d="{shift(path, y-15, 10)} V900 H-40Z" fill="{c["s1"]}"/><path d="{shift(path, y)} V900 H-40Z" fill="{c["field"]}"/>'
    s += f'<path d="{shift(EASED, y+150, -30)} V900 H-40Z" fill="{c["d1"]}"/><path d="{shift(EASED, y+300, -70)} V900 H-40Z" fill="{c["d2"]}"/>'
    start = first if first is not None else y + 226
    s += lines([past(v, list(obs)) for v in range(int(start), 850, 30)], fade=(int(start), int(start) + 70))
    if ghost:
        s += f'<clipPath id="k"><path d="M60 {y}H330V{y+230}H60Z"/></clipPath><path clip-path="url(#k)" d="{shift(EASED, y)}" fill="none" stroke="#FFFFFF" stroke-width="3"/>'
    return svg(s)


def deep(c, obs=(), fade=(400, 500)):
    """All water: the screen while the mic is on."""
    s = f'<rect width="390" height="844" fill="{c["field"]}"/>'
    for dy, k in ((90, "d1"), (330, "d2"), (560, "d3")):
        s += f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>'
    s += lines([past(v, list(obs)) for v in range(-6, 860, 30)], .17, fade=fade)
    return svg(s)


BTN = (195, 726, 171, 50)
RUNFADE = (650, 700)  # keeps the lines clear of the praise above the button


def today(c, ev="", ev2="", f=True, evs=None):
    s = water(c, 288, obs=[(195, 580, 176, 84)], first=520) if f else ""
    s += orb(322, 60, "Settings", "gear", c["ink"], GL(c))
    s += at(24, 274, 216, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">Yesterday you went back for “pick”</div>')
    s += big("Eight<br>lines", c["ink"], 84, 82, y=100)
    s += btn(24, 506, 342, 84, "Start", c["btn"], c["btnink"], 28, "", ev)
    s += btn(24, 604, 342, 50, "Something easier", "transparent", c["on"], 17, "", ev2)
    return s + a.accessory(c) + tabs(c, "Today", evs=evs)


def run(c, t, fs=62, lh=64, ev="", ev2="", f=True, last=False):
    """Mic on. Tapping carries straight into the next line, and the mic stays on."""
    s = deep(c, [BTN], RUNFADE) + voice(3.5 if last else 3.7, SAMPLE[3 if last else 0]) if f else ""
    s += at(24, 60, 240, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}Mic on</div>')
    s += orb(322, 60, "Stop here", "x", c["on"], GON, ev2)
    s += big(t, c["on"], fs, lh)
    return s + btn(24, 676, 342, 100, "Done" if last else "Next", c["btn"], c["btnink"], 32, "", ev)


STONES = [(126, 318, 66, "Bring"), (276, 506, 52, "Two")]


def blob(cx, cy, r, k=0):
    p = []
    for i in range(48):
        t = 2 * math.pi * i / 48
        q = r * (1 + .05 * math.sin(2 * t + 1 + k) + .035 * math.sin(3 * t + 2 * k))
        p.append(f"{cx+q*math.cos(t):.1f} {cy+q*math.sin(t)*.94:.1f}")
    return "M" + " L".join(p) + "Z"


def river(c, ev=("", ""), ev2="", f=True, stones=STONES, good="Good job staying with Bring", names=None):
    if names:
        stones = [(x, y, r, t) for (x, y, r, _), t in zip(stones, names)]
    """The whole session as one stretch of water, read top to bottom. The praise
    names one true thing, and staying in a stuck word is the first pick."""
    obs = [(x, y, r * 1.1) for x, y, r, _ in stones]
    s = ""
    if f:
        i = f'<rect width="390" height="844" fill="{c["field"]}"/>'
        for dy, k in ((90, "d1"), (330, "d2"), (560, "d3")):
            i += f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>'
        i += lines([down(x, obs) for x in range(6, 396, 18)], .26, fade=(218, 280))
        i += "".join(f'<path class="surface" d="{blob(x, y, r, n)}" fill="{c["stone"]}"/>' for n, (x, y, r, _) in enumerate(stones))
        s = svg(i, label="Your session as a stream. The water parts around two stones, Bring and Two, and carries on.")
    s += big("You kept<br>going", c["on"], 56, 58, y=64) + at(24, 188, 340, f'<div style="font-size:17px;line-height:22px;color:{c["on2"]}">{good}</div>')
    for n, (x, y, r, t) in enumerate(stones):
        s += f'<button {ev[n]} aria-label="{t}, hear it" style="position:absolute;left:{x-r}px;top:{y-r}px;width:{2*r}px;height:{2*r}px;border-radius:{r}px;color:{c["stoneink"]};font-family:{DISP};font-size:{30 if r > 60 else 26}px;font-weight:600;letter-spacing:-.5px">{t}</button>'
    return s + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32, "", ev2)


def word(c, t="Bring", sub="Started without easing in", tip="Let air move first", ev="", ev2="", f=True):
    s = water(c, 262, FAST, True, [(195, 726, 171, 50)], 580) if f else ""
    s += orb(16, 60, "Back to the session", "x", c["ink"], GL(c), ev2)
    s += big(t, c["ink"])
    s += at(24, 194, 250, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">{sub}</div>')
    s += orb(310, 134, "Hear yourself", "play", c["ink"], GL(c), s=56, i=24)
    s += at(236, 388, 100, f'<div style="font-size:15px;line-height:20px;font-weight:600;color:{c["on"]}">Eased</div>')
    s += at(24, 512, 342, f'<div style="font-size:28px;line-height:34px;font-weight:600;letter-spacing:-.4px;color:{c["on"]}">{tip}</div>')
    return s + btn(24, 676, 342, 100, "Say it again", c["btn"], c["btnink"], 32, "", ev)


def feel(c, ev=("", "", "")):
    """Challenge against skill, asked once. It sets how long tomorrow's lines are."""
    i = f'<path d="{shift(EASED, 148)} V900 H-40Z" fill="{c["s1"]}"/><path d="{shift(EASED, 352, -20)} V900 H-40Z" fill="{c["field"]}"/><path d="{shift(EASED, 556, -40)} V900 H-40Z" fill="{c["d3"]}"/>'
    i += lines([shift(EASED, v, -20) for v in (382, 520, 540)], .2) + lines([shift(EASED, v, -40) for v in (586, 600, 730, 752, 774, 796)], .24)
    s = svg(i) + big("How was<br>that", c["ink"], 62, 64, y=72)
    for n, (t, y, h, col) in enumerate((("Easy", 216, 156, "#0A2A30"), ("Okay", 400, 170, "#fff"), ("Hard", 600, 200, "#fff"))):
        s += f'<button {ev[n]} style="position:absolute;left:0;top:{y}px;width:390px;height:{h}px;box-sizing:border-box;padding:0 32px;text-align:right;color:{col};font-family:{DISP};font-size:48px;line-height:54px;font-weight:500;letter-spacing:-1.2px">{t}</button>'
    return s


def wallpaper(c, stone=(292, 404, 58)):
    stones = [stone]
    i = f'<rect width="390" height="844" fill="{c["s2"]}"/><path d="{shift(EASED, 240, 20)} V900 H-40Z" fill="{c["s1"]}"/><path d="{shift(EASED, 330, -20)} V900 H-40Z" fill="#2F8593"/><path d="{shift(EASED, 450, 10)} V900 H-40Z" fill="{c["field"]}"/><path d="{shift(EASED, 590, -50)} V900 H-40Z" fill="{c["d2"]}"/>'
    i += lines([past(v, [(*stone, stone[2])]) for v in range(250, 850, 24)], .3)
    return svg(i + f'<path d="{blob(*stones[0])}" fill="{c["stone"]}"/>')


a.HILL = wallpaper(W1)
a.today = today


def home():
    """The stone moves down, clear of the app icons."""
    a.HILL = wallpaper(W1, (266, 584, 58))
    s = a.home()
    a.HILL = wallpaper(W1)
    return s


def menu(c):
    base = run(c, "Bring the blue one instead").replace(I["x"], I["more"], 1)
    sheet = a.menu(c)
    return base + sheet[sheet.index('<div role="menu"'):]
