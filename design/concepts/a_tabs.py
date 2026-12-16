# A. The current: the Practice, Talk and Progress tabs, and what a person gets back.
#
# Praise comes first. "Good job" always arrives with the thing it is for:
#   - they eased into a sound they picked, or
#   - they stayed with a stuck word, said the word they meant, or went again.
# It never mentions fluency, and never fires on a guess: if the app is not sure,
# it stays quiet. In a run it is one small line, about one time in three, never
# twice in a row, and it fades by itself while the next line is already up.
#
# Behind it, three quieter things, and none pays for how speech sounded:
#   1. The water. Everything said out loud widens it: spring, creek, river, lake,
#      sea. It never narrows, and the next size is never advertised.
#   2. The proof. What they expected beforehand, beside what happened.
#   3. Their own words back, right before the next real thing.
# Going counts the same when it went badly.
import math
from kit import *
from a_flow import *
import a_rise as a
from praise import BANK

CH = '<svg aria-hidden="true" width="9" height="15" viewBox="0 0 9 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-left:10px;flex:none"><path d="m1.5 1.5 6 6-6 6"/></svg>'
more = lambda v: f'<span style="display:inline-flex;align-items:center">{v}{CH}</span>'
sup = lambda x, y, w, t, col, fs=20: at(x, y, w, f'<div style="font-size:{fs}px;line-height:{fs+7}px;color:{col}">{t}</div>')

def good(c, what="Good job easing into Pick", cls=""):
    """One quiet line above the button, about the line before. It fades in as the
    next line arrives and fades out by itself. Nothing waits for it."""
    return at(24, 634, 342, f'<div role="status" class="{cls}" style="text-align:center;font-size:17px;line-height:22px;color:{c["on2"]}">{what}</div>')


def sayings(c):
    """The whole bank on one sheet, to cross out and add to."""
    out = ""
    for n, (when, said) in enumerate(BANK):
        ls = "".join(f'<div style="font-size:21px;line-height:34px;color:{c["ink"]}">{t.replace("{w}", "Bring" if n else "Pick")}</div>' for t in said)
        out += at(56 + n % 3 * 400, 190 + n // 3 * 300, 370, f'<h2 style="margin:0 0 12px;font-family:{DISP};font-size:26px;line-height:32px;font-weight:600;letter-spacing:-.4px;color:{c["tint"]}">{when}</h2>{ls}')
    return big("What it can say", c["ink"], 62, 64, 56, 72, 900) + out


# ---------- Practice: six stones, one for each family of sounds ----------
# Every starting sound in English, the way speech therapy groups them, a row each:
# plosives, fricatives, nasals with liquids and glides, then affricates with vowels.
_ROWS = ["p b t d k g", "f v th s z sh h", "m n l r w y", "ch j a e i o u"]
R = 24
SOUNDS = []
for _r, _row in enumerate(_ROWS):
    _ss = _row.split(); _p = 342 / len(_ss)
    SOUNDS += [(_t, "Sound", round(24 + _p * (_n + .5)), 272 + _r * 70 + (5 if _n % 2 else -4)) for _n, _t in enumerate(_ss)]
ALL = [t for t, *_ in SOUNDS]


def stone(c, n, on, ev=""):
    t, name, x, y = SOUNDS[n]
    skin = f'background:{c["stone"]};color:{c["stoneink"]}' if on else f'background:{c["d3"]};color:#fff'
    return f'<button {ev} role="checkbox" aria-checked="{"true" if on else "false"}" aria-label="{name} {t}" style="position:absolute;left:{x-R}px;top:{y-R}px;width:{2*R}px;height:{2*R}px;border-radius:{"54% 46% 50% 50%/48% 54% 46% 52%" if n % 2 else "48% 52% 46% 54%/54% 48% 52% 46%"};{skin};font-family:{DISP};font-size:23px;line-height:28px;font-weight:600;letter-spacing:-.3px">{t}</button>'


# ---------- Rehearsing a call, opened from Today
ASK = "Thanks for calling. What can I do for you?"


def them(c, ev="", ev2=""):
    """Their turn: the water is low. It waits as long as you like."""
    s = water(c, 470, obs=[(195, 726, 171, 50)], first=640)
    s += orb(16, 60, "Leave the call", "x", c["ink"], GL(c), ev2) + orb(330, 60, "Hear it again", "spk", c["ink"], GL(c))
    return s + big(ASK, c["ink"], 50, 55) + btn(24, 676, 342, 100, "Talk", c["btn"], c["btnink"], 36, "", ev)


def you(c, ev="", ev2=""):
    """Your turn: all water. What they asked stays put, in case it slips."""
    s = deep(c, [BTN], (410, 500))
    s += at(24, 60, 240, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}Mic on</div>')
    return s + orb(322, 60, "Stop here", "x", c["on"], GON, ev2) + big(ASK, c["on"], 50, 55) + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32, "", ev)


def ended(c, ev="", ev2=""):
    s = deep(c, [(195, 692, 180, 90)], (230, 330)) + big("You booked<br>a cleaning", c["on"], 62, 64)
    return s + btn(24, 620, 342, 100, "Now the real one", c["btn"], c["btnink"], 32, "", ev) + btn(24, 732, 342, 50, "Another day", "transparent", c["on"], 17, "", ev2)


# ---------- Progress: the water so far ----------
def stream(c, y0, k=110, label="", grow=False, x0=345):
    """One body of water from its source down. It only ever widens."""
    ys = [y0 + i * (860 - y0) / 90 for i in range(91)]

    def mid(y):
        u = max(0, min(1, (y - y0) / 420))
        return x0 - (x0 - 195) * u * u * (3 - 2 * u) + 9 * math.sin((y - y0) / 46) * (1 - u)
    half = lambda y: min(3 * math.exp((y - y0) / k), 900)

    def body(scale, add):
        l = [(mid(y) - half(y) * scale - add * min(1, half(y) / 24), y) for y in ys]
        r = [(mid(y) + half(y) * scale + add * min(1, half(y) / 24), y) for y in reversed(ys)]
        return "M" + " L".join(f"{x:.0f} {y:.0f}" for x, y in l + r) + "Z"
    i = "".join(f'<path d="{body(q, d)}" fill="{c[col]}"/>' for q, d, col in ((1, 26, "s2"), (1, 11, "s1"), (1, 0, "field"), (.6, 0, "d1"), (.3, 0, "d2")))
    i += lines(["M" + " L".join(f"{mid(y)+half(y)*q:.0f} {y:.0f}" for y in ys if 9 < half(y) < 250) for q in (-.82, -.64, -.46, -.28, -.1, .1, .28, .46, .64, .82)], .2)
    return svg(f'<g class="grow">{i}</g>' if grow else i, label=label)


def progress(c, ev="", evs=None, ev2="", grow=False):
    s = stream(c, 112, label="Your water, from a spring to a creek to a river", grow=grow, x0=430)
    s += big("Now a<br>river", c["ink"], 84, 82, y=72) + orb(322, 60, "Choose what shows here", "gear", c["ink"], GL(c))
    s += sup(24, 246, 200, "128 times out loud", c["ink2"])
    s += at(16, 560, 358, group(c, row(c, "Better than you expected", more("3 of 5"), ev=ev) + row(c, "Holding back", more("6 to 3"), ev=ev2) + row(c, "This week", "2 of 4 days", last=True)))
    return s + tabs(c, "Progress", evs=evs)


PROOF = (("Call the dentist", "They’ll hang up on me", "Didn’t happen"), ("Order at the counter", "I’ll block on my name", "Handled it"), ("Ask for directions", "They’ll walk off", "Didn’t happen"), ("Talk in the meeting", "Everyone will stare", "Some of it"), ("Return the shoes", "I’ll give up halfway", "It was hard"))


def proof(c, ev=""):
    """Every one is here, with the hard ones. A list with those missing proves nothing."""
    rows = "".join(f'<div style="padding-left:20px"><div style="min-height:72px;padding-right:20px;display:flex;align-items:center;justify-content:space-between;gap:12px;{"" if n == 4 else "border-bottom:.5px solid " + c["rule"]}"><span><span style="display:block;font-size:17px;line-height:22px;font-weight:600">{w}</span><span style="display:block;font-size:15px;line-height:20px;color:{c["ink2"]}">“{e}”</span></span><span style="font-size:17px;line-height:22px;white-space:nowrap;color:{c["tint"]};font-weight:600">{h}</span></div></div>' for n, (w, e, h) in enumerate(PROOF))
    s = water(c, 300, first=700) + orb(16, 60, "Back to Progress", "back", c["ink"], GL(c), ev)
    s += big("Better than<br>you expected", c["ink"], 54, 56, y=120) + sup(24, 242, 200, "3 of 5 times", c["ink2"])
    return s + at(16, 300, 358, group(c, rows))


def holding(c, ev=""):
    s = big("Holding<br>back less", c["ink"], 62, 64, y=120) + sup(24, 258, 300, "In four weeks", c["ink2"])
    knots = [(-40, 338), (24, 338), (130, 378), (236, 378), (342, 458), (430, 458)]

    def surface(dy):
        d = f"M{knots[0][0]} {knots[0][1]+dy}"
        for (x0, y0), (x1, y1) in zip(knots, knots[1:]):
            m = (x0 + x1) / 2
            d += f" C{m} {y0+dy} {m} {y1+dy} {x1} {y1+dy}"
        return d
    i = "".join(f'<path d="{surface(dy)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((-26, "s2"), (-12, "s1"), (0, "field"), (120, "d1"), (250, "d2"), (370, "d3")))
    i += lines([surface(v) for v in range(90, 520, 30)], .18)
    i += f'<circle cx="342" cy="458" r="9" fill="#fff"/><g font-family="{DISP}" font-weight="600" font-size="34" fill="#fff"><text x="24" y="390">6</text><text x="342" y="510" text-anchor="middle">3</text></g>'
    return svg(i, label="How much you held back each week, out of ten: 6, 5, 5, then 3") + s + orb(16, 60, "Back to Progress", "back", c["ink"], GL(c), ev)


# ---------- What a person gets back ----------
def widened(c, ev="", grow=False):
    """Comes unannounced, the day the water reaches a new size. Most sessions end without it."""
    s = stream(c, 8, 104, "A stream widening into a river", grow)
    s += big("120 lines<br>out loud", c["on"], 62, 64, y=456) + sup(24, 594, 300, "All of them yours", c["on"])
    return s + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32, "", ev)


def after(c, hard=False, ev=""):
    """What they expected stays on the bank. What happened is the water."""
    s = water(c, 262, obs=[(195, 726, 171, 50)], first=620)
    s += big("“They’ll hang<br>up on me”", c["ink2"], 38, 44, y=92)
    s += big("It happened.<br>You handled it" if hard else "That didn’t<br>happen", c["on"], 56 if hard else 68, 62 if hard else 70, y=476)
    return s + btn(24, 676, 342, 100, "Keep it", c["btn"], c["btnink"], 32, "", ev)


def before(c, ev="", ev2=""):
    """Their own kept line, on the day they need it."""
    s = water(c, 250, obs=[(195, 700, 176, 92)], first=600)
    s += orb(16, 60, "Back", "back", c["ink"], GL(c), ev2) + big("You’ve done<br>this before", c["ink"], 58, 60, y=120)
    s += at(24, 462, 342, f'<div style="font-family:{DISP};font-size:30px;line-height:37px;font-weight:500;letter-spacing:-.5px;color:{c["on"]};text-wrap:balance">“She asked me to spell it. I spelled it. That was all.”</div>')
    return s + btn(24, 620, 342, 100, "I called", c["btn"], c["btnink"], 32, "", ev) + btn(24, 732, 342, 50, "Rehearse first", "transparent", c["on"], 17, "", ev2)
