# Progress: little wins, then how the person is doing. Never about one big event.
#
#   Headline      How many little wins this week, and the latest one.
#   Widgets       Glass on moving water. Each one draws the thing it counts: their
#                 voice for lines, a drop for each day. Win count gets the one bright
#                 tile: every win there's ever been, with the last few beside it.
#   Scores        Speech and Mind, from the check-in. Eight questions, 0 to 10, each
#                 answered by dragging the water, up for better. Four make each half.
#   Add one       Most little wins happen away from the phone, so they can be put in
#                 by hand. One tap, no proof, nothing too small.
#
# The scoring lives in server/checkin.mjs, with its tests, so the app and this board
# run the same lines. The microphone has no say in it, and no question asks how much
# they stuttered.
#
# Achievements sit under the score, hardest first and largest. They never go away.
import json
import math
import subprocess
from pathlib import Path
from kit import *
from a_flow import *
from voice import loud

SPAN = 64  # the bands are gentler than a voice starting, so words fit on them


def band(y, col, rise=SPAN):
    p = []
    for i in range(80):
        x = -4 + 398 * i / 79
        u = max(0, min(1, (x - 60) / 250))
        p.append(f"{x:.0f} {y + 20 + rise * (1 - u*u*(3-2*u)):.1f}")
    return f'<path d="M{" L".join(p)} V900 H-4Z" fill="{col}"/>'


def bands(c, levels, rise=SPAN):
    return svg("".join(band(y, c[k], rise) for y, k in zip(levels, ("s2", "s1", "field", "d1", "d2", "d3"))) + lines([past(830, [])], .2))


RESULT = [222, 240, 254, 412, 425, 438]
HOLD = lambda y: [y - 54, y - 35, y - 20, y + 130, y + 270, y + 420]
ALLMIND = [-420, -400, -380, -360, -340, -320]


def bar_(c, text, do, ev=""):
    chip = "#062A31" if c["dark"] else "#FFFFFF"
    return f'<button {ev} style="position:absolute;left:21px;top:697px;width:348px;height:54px;box-sizing:border-box;padding:0 8px 0 20px;border-radius:27px;display:flex;align-items:center;justify-content:space-between;color:{c["ink"]};font-size:17px;{glass(GDK if c["dark"] else "rgba(255,255,255,.86)", .25 if c["dark"] else .9)}"><span>{text}</span><span style="height:38px;padding:0 16px;border-radius:19px;background:{c["tint"]};color:{chip};font-size:15px;line-height:38px;font-weight:600">{do}</span></button>'



HALVES = ("Speech", "Mind")
# The sample person's check-ins, oldest first. A null is a question they skipped.
SEEN = [[4, 4, 5, 6, 4, 5, 6, 6], [5, 5, 5, 6, 4, 5, 5, 6], [4, 5, 6, 5, 5, 6, 6, 7], [5, 5, 6, 7, 5, 6, 7, 7], [5, 8, 6, 7, 7, 7, 7, 7]]
HARD = [2, 6, 5, 5, 6, 7, 6, 8]  # the one after, on a harder week
CHECK = Path(__file__).resolve().parents[2] / "server" / "checkin.mjs"
_run = f"""import {{ ASKS, checkIn }} from {json.dumps(CHECK.as_uri())};
const seen = {json.dumps(SEEN)}, hard = {json.dumps(HARD)};
console.log(JSON.stringify({{ asks: ASKS, all: seen.map((one, i) => checkIn(one, seen.slice(0, i))), hard: checkIn(hard, seen) }}))"""
_out = json.loads(subprocess.run(["node", "--input-type=module", "-e", _run], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
ASKS = _out["asks"]
PAST = [[one[h]["score"] for one in _out["all"]] for h in ("speech", "mind")]
NOW_ = [(r["score"], r["says"]) for r in (_out["all"][-1][h] for h in ("speech", "mind"))]
HARD_ = [(r["score"], r["says"]) for r in (_out["hard"][h] for h in ("speech", "mind"))]
short = lambda r: (r[0], r[1].split(".")[0])


def trace(past, w, h, pad):
    """Where each score sits. At least 40 points tall, so a wobble looks like a wobble."""
    span = max(40, max(past) - min(past) + 8); lo = (max(past) + min(past) - span) / 2
    pt = [(pad + (w - 2 * pad) * i / max(1, len(past) - 1), h - pad - (h - 2 * pad) * (v - lo) / span) for i, v in enumerate(past)]
    return f"M{pt[0][0]:.0f} {pt[0][1]:.0f}" + "".join(f" C{(a[0]+b[0])/2:.0f} {a[1]:.0f} {(a[0]+b[0])/2:.0f} {b[1]:.0f} {b[0]:.0f} {b[1]:.0f}" for a, b in zip(pt, pt[1:])), f"{pt[-1][1]:.0f}"


def half(c, y, name, score, what, ev=""):
    chev = f'<span style="display:flex;margin-top:8px">{ic("go", 24, 2.4)}</span>' if ev is not None else ""
    n = f'<span style="margin-left:auto;font-size:60px;letter-spacing:-2px;font-variant-numeric:tabular-nums">{score}</span>' if score != "" else ""
    tag = "button" if ev is not None else "div"
    return f'<{tag} {ev or ""} style="position:absolute;left:0;top:{y}px;width:390px;height:150px;box-sizing:border-box;padding:0 24px;display:flex;flex-direction:column;justify-content:flex-start;text-align:left;color:#fff"><span style="display:flex;align-items:center;gap:6px;height:54px;font-family:{DISP};font-size:40px;line-height:50px;font-weight:500;letter-spacing:-1px">{name}{chev}{n}</span><span style="display:block;margin-top:4px;font-size:19px;line-height:25px;color:{c["on2"]};width:342px;text-wrap:balance">{what}</span></{tag}>'


# Lit from the top left, the way glass catches light. No glow and no colour of its own:
# what you see through it is the water.
GLASS_ = "background:rgba(255,255,255,.13);-webkit-backdrop-filter:blur(16px) saturate(125%);backdrop-filter:blur(16px) saturate(125%);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),inset 1px 1.5px .5px rgba(255,255,255,.4),inset -1px -1px .5px rgba(255,255,255,.14),0 10px 26px rgba(3,30,36,.14)"
BRIGHT = "background:rgba(246,252,251,.94);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:inset 1px 1.5px .5px #fff,0 10px 26px rgba(3,30,36,.16)"
WEEK = [("You said “blue” at the counter", "Today"), ("You went back for “pick”", "Today"), ("You asked a question at work", "Yesterday"), ("You stayed with “thirty”", "Yesterday"), ("You did one line on a rough day", "Sunday"), ("You checked in", "Sunday")]


def tile(c, x, y, w, h, inner, label, ev="", bright=False):
    ink = c["stoneink"] if bright else "#fff"
    return f'<button {ev} aria-label="{label}" style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;border-radius:30px;overflow:hidden;text-align:left;color:{ink};{BRIGHT if bright else GLASS_}">{inner}</button>'


# The sample person's wins by day, most of a year of them. The last week is WEEK above;
# a quiet stretch in August is left in, because everybody has one.
def _days():
    import datetime as dt
    import random
    rnd, end, out = random.Random(8), dt.date(2026, 12, 16), {}
    for back in range(300, 6, -1):
        d = end - dt.timedelta(back)
        often = .34 + .34 * (300 - back) / 300
        if dt.date(2026, 8, 6) <= d <= dt.date(2026, 8, 27): often = .04
        n = rnd.choice((1, 1, 1, 2, 2, 3)) if rnd.random() < often else 0
        if n: out[d.isoformat()] = n
    return out | {"2026-12-13": 2, "2026-12-15": 2, "2026-12-16": 2}


DAYS_, TODAY_ = _days(), "2026-12-16"
WINS_ = Path(__file__).resolve().parents[2] / "server" / "wins.mjs"
RANGES = (("week", "Week"), ("month", "Month"), ("3m", "3M"), ("6m", "6M"), ("year", "Year"), ("all", "All"))
_views = f"""import {{ RANGES, winView }} from {json.dumps(WINS_.as_uri())};
const days = {json.dumps(DAYS_)};
console.log(JSON.stringify(Object.fromEntries([...RANGES.map((r) => [r, winView(days, "{TODAY_}", r)]), ["picked", winView(days, "{TODAY_}", "month", 17)]])))"""
VIEWS = json.loads(subprocess.run(["node", "--input-type=module", "-e", _views], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
TOTAL = VIEWS["all"]["total"]


def counted(c, on="week", view=None, ev=("",) * 9, live=False, recent=WEEK[:3]):
    """Win count, opened. Pick a stretch, touch a bar. Empty days are left empty: no
    zeros, no average, no goal line, and no arrow saying last week was better."""
    v = view or VIEWS[on]
    s = svg(f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))))
    s += orb(16, 60, "Back to Progress", "back", c["on"], GON, ev[6]) + orb(330, 60, "Add a little win", "plus", c["on"], GON, ev[7])
    s += at(75, 60, 240, f'<div style="height:44px;line-height:44px;text-align:center;font-size:17px;font-weight:600;color:{c["on"]}">Win count</div>')
    n, says = ("{{cN}}", "{{ cSays }}") if live else (f'{v["n"]:,}', v["says"])
    s += at(24, 112, 342, f'<div aria-live="polite"><h1 style="margin:0;font-family:{DISP};font-size:80px;line-height:84px;font-weight:500;letter-spacing:-3px;color:{c["on"]};font-variant-numeric:tabular-nums">{n}</h1><div style="font-size:19px;line-height:25px;color:{c["on"]}">{says}</div></div>')
    s += f'<div role="radiogroup" aria-label="How far back" style="position:absolute;left:20px;top:240px;width:350px;height:48px;box-sizing:border-box;padding:4px;border-radius:24px;display:flex;{GLASS_}">'
    for k, (key, name) in enumerate(RANGES):
        paint = f"background:{{{{ rb{k} }}}};color:{{{{ ri{k} }}}}" if live else (f'background:{c["stone"]};color:{c["stoneink"]}' if key == on else "color:#fff")
        full = {"3m": "3 months", "6m": "6 months"}.get(key, name)
        s += f'<button {ev[k]} role="radio" aria-label="{full}" aria-checked="{("{{ rc%d }}" % k) if live else str(key == on).lower()}" style="flex:1;height:40px;border-radius:20px;font-size:15px;font-weight:600;{paint}">{name}</button>'
    s += "</div>"
    # the graph: 312 wide, two side marks, a line for the ground
    rest, lit, read = ("{{ cRest }}", "{{ cLit }}", "{{ cRead }}") if live else (v["rest"], v["lit"], v["read"])
    grow = 'style="transform-origin:0 190px;transform:{{ cGrow }};transition:{{ cMove }}"' if live else ""
    hold = 'onPointerDown="{{ cTouch }}" onPointerMove="{{ cSlide }}" onPointerUp="{{ cLift }}" onPointerCancel="{{ cLift }}" onKeyDown="{{ cKey }}" tabindex="0"' if live else ""
    rules = "".join(f'<path d="M0 {y}H312" stroke="#fff" stroke-opacity="{o}" stroke-width="1"/>' for y, o in ((.5, .16), (95, .16), (190, .34)))
    s += f'<div {hold} role="img" aria-label="Wins by day: {read}" style="position:absolute;left:24px;top:314px;width:312px;height:214px;touch-action:pan-y;cursor:pointer"><svg aria-hidden="true" width="312" height="192" viewBox="0 0 312 192" style="display:block;overflow:visible">{rules}<g {grow}><path d="{rest}" fill="#fff" fill-opacity=".5"/><path d="{lit}" fill="#fff"/></g></svg></div>'
    side = "position:absolute;left:342px;width:34px;font-size:13px;line-height:16px;font-variant-numeric:tabular-nums;color:%s" % c["on2"]
    top, mid = ("{{ cTop }}", "{{ cMid }}") if live else (v["top"], v["top"] // 2)
    s += f'<div aria-hidden="true" style="{side};top:306px">{top}</div><div aria-hidden="true" style="{side};top:401px">{mid}</div>'
    marks = [(f"{{{{ lx{k} }}}}", f"{{{{ lt{k} }}}}") for k in range(12)] if live else [(f"{24 + x:.0f}px", t) for x, t in v["labels"]]
    s += "".join(f'<div aria-hidden="true" style="position:absolute;left:{x};top:512px;width:40px;margin-left:-20px;text-align:center;font-size:13px;line-height:18px;color:{c["on2"]}">{t}</div>' for x, t in marks)
    for k, (what, when) in enumerate(recent):
        s += f'<div style="position:absolute;left:20px;top:{548+k*70}px;width:350px;height:62px;box-sizing:border-box;padding:0 20px;border-radius:24px;display:flex;flex-direction:column;justify-content:center;color:#fff;{GLASS_}"><span style="font-size:17px;line-height:22px;font-weight:600">{what}</span><span style="font-size:15px;line-height:20px;color:{c["on2"]}">{when}</span></div>'
    return s + f'<button {ev[8]} style="position:absolute;left:95px;top:766px;width:200px;height:44px;color:#fff;font-size:17px;font-weight:600">See every win</button>'


def figure(n, what):
    return f'<span style="position:absolute;left:18px;top:12px;display:flex;align-items:center;gap:7px"><span style="font-family:{DISP};font-size:42px;line-height:48px;font-weight:500;letter-spacing:-1.5px;font-variant-numeric:tabular-nums">{n}</span><span style="font-size:14px;line-height:16px">{what}</span></span>'


def wave():
    """The last line they said, as their voice drew it."""
    d, x = "", 0
    for k in range(112):
        t = .9 + k * .022
        y = 104 + (.82 if k % 2 else -1) * 33 * min(1, loud(t, SAMPLE[0]) * 1.1)
        d += f"{'L' if d else 'M'}{k * 1.53:.1f} {y:.1f}"
    return f'<svg aria-hidden="true" width="169" height="150" style="position:absolute;left:0;top:0"><path d="{d}" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>'


STONES_ = ("#EAF1EF", "#CFDEDD", "#DDE8E6", "#BCD1D1")  # dry stone, a little different each time


def drops(n):
    """One drop for each day, seven to a row, riding the current. The newest is the
    brightest. Days off leave no gap, because only days that happened are drawn."""
    per = 7 if n <= 21 else 10 if n <= 40 else 14
    step = 133 / (per - 1) if per > 1 else 0
    r, rows = min(7.2, step * .34), -(-n // per)
    s = ""
    for i in range(n):
        x, row = 18 + (i % per) * step, i // per
        y = 122 - (rows - 1 - row) * min(23, step + 1) + 4 * math.sin(x / 26 + row * .5)
        last = i == n - 1
        s += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r + (1.6 if last else 0):.1f}" fill="#fff" fill-opacity="{1 if last else .34 + .4 * i / n:.2f}"/>'
    return f'<svg aria-hidden="true" width="169" height="150" style="position:absolute;left:0;top:0">{s}</svg>'


def mini(past):
    d, y = past if isinstance(past, tuple) else trace(past, 74, 46, 6)
    return f'<svg aria-hidden="true" width="74" height="46" style="position:absolute;right:16px;bottom:20px"><path d="{d}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="68" cy="{y}" r="4.5" fill="#fff"/></svg>'


def gauge(c, x, name, n, note, past, ev=""):
    body = f'<span style="position:absolute;left:18px;top:16px;font-size:17px;line-height:22px;font-weight:600">{name}</span>'
    if n == "":
        body += f'<span style="position:absolute;left:18px;bottom:18px;width:130px;font-size:17px;line-height:22px">{note}</span>'
    else:
        body += f'<span style="position:absolute;left:17px;top:44px;font-family:{DISP};font-size:54px;line-height:58px;font-weight:500;letter-spacing:-2px;font-variant-numeric:tabular-nums">{n}</span><span style="position:absolute;left:18px;bottom:16px;font-size:17px;line-height:22px">{note}</span>' + mini(past)
    return tile(c, x, 508, 169, 150, body, f"{name}, {n or 'no score yet'}. {note}", ev)


def wins(c, head="Six little wins<br>this week", under="You said “blue” at the counter", lines_=(128, "lines<br>this month"), days=(14, "days<br>this month"), count=(TOTAL, ["You went back for “pick”", "You asked a question at work"]), speech=short(NOW_[0]), mind=short(NOW_[1]), past_=PAST, evs=("",) * 7, live=False):
    s = svg(f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))) + lines([past(v, []) for v in range(200, 850, 30)], .17, fade=(170, 230)))
    s += big(head, c["on"], 42, 44, y=62, w=300) + at(24, 154, 342, f'<div style="font-size:17px;line-height:22px;color:{c["on2"]}">{under}</div>')
    s += orb(330, 60, "Add a little win", "plus", c["on"], GON, evs[0])
    s += tile(c, 20, 190, 169, 150, figure(*lines_) + wave(), f"{lines_[0]} lines out loud this month", evs[1])
    s += tile(c, 201, 190, 169, 150, figure(*days) + drops(days[0]), f"{days[0]} days practiced this month", evs[2])
    n, recent = count
    body = f'<span style="position:absolute;left:18px;top:16px;font-size:17px;line-height:22px;font-weight:600">Win count</span><span style="position:absolute;left:17px;top:50px;font-family:{DISP};font-size:64px;line-height:70px;font-weight:500;letter-spacing:-3px;font-variant-numeric:tabular-nums">{n}</span>'
    body += '<span style="position:absolute;left:148px;right:16px;top:0;height:144px;display:flex;flex-direction:column;justify-content:center;gap:10px;font-size:17px;line-height:22px">' + "".join(f"<span>{one}</span>" for one in recent) + "</span>"
    s += tile(c, 20, 352, 350, 144, body, f"Win count, {n}. {'. '.join(recent)}", evs[3], True)
    s += gauge(c, 20, "Speech", *speech, past_[0], evs[4]) + gauge(c, 201, "Mind", *mind, past_[1], evs[5])
    return s + btn(20, 674, 350, 66, "Check in", c["btn"], c["btnink"], 22) + tabs(c, "Progress")


def little(c, items=WEEK, ev="", add=""):
    """The week's wins, newest first. A tiny one and a big one get the same row."""
    s = svg(f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))) + lines([past(v, []) for v in range(200, 850, 30)], .17, fade=(170, 230)))
    s += orb(16, 60, "Back to Progress", "back", c["on"], GON, ev) + orb(330, 60, "Add a little win", "plus", c["on"], GON, add)
    s += big("Little wins", c["on"], 52, 56, y=122)
    for n, (what, when) in enumerate(items):
        s += f'<div style="position:absolute;left:20px;top:{200+n*86}px;width:350px;height:76px;box-sizing:border-box;padding:0 20px;border-radius:26px;display:flex;flex-direction:column;justify-content:center;color:#fff;{GLASS_}"><span style="font-size:18px;line-height:24px;font-weight:600">{what}</span><span style="font-size:15px;line-height:20px;color:{c["on2"]}">{when}</span></div>'
    return s


ADD = ["Said my name", "Asked a question", "Ordered for myself", "Made the call", "Stayed with a word", "Let myself stutter", "Spoke up first", "Showed up anyway"]


DONE = ["You said your name", "You asked a question", "You ordered for yourself", "You made the call", "You stayed with a word", "You let yourself stutter", "You spoke up first", "You showed up anyway"]


def add(c, evs=("",) * 9):
    """One tap and it counts. The blank one is for everything this list can't guess."""
    s = svg(f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))) + lines([past(v, []) for v in range(200, 850, 30)], .17, fade=(170, 230)))
    s += orb(330, 60, "Close", "x", c["on"], GON, evs[8]) + big("What was<br>the win", c["on"], 56, 58, y=64, w=290)
    for n, t in enumerate(ADD):
        s += f'<button {evs[n]} style="position:absolute;left:{20+n%2*181}px;top:{220+n//2*96}px;width:169px;height:84px;box-sizing:border-box;padding:0 18px;border-radius:28px;text-align:left;font-size:18px;line-height:23px;font-weight:600;color:#fff;{GLASS_}">{t}</button>'
    return s + f'<button {evs[8]} style="position:absolute;left:20px;top:612px;width:350px;height:76px;box-sizing:border-box;padding:0 20px;border-radius:28px;text-align:left;font-size:20px;color:{c["ink2"] if not c["dark"] else "#43575C"};{BRIGHT}">In your own words</button>'


def spark(c, past, dates=("Nov 15", "Today")):
    """Their own scores over time, oldest first. The big number is the label for the last."""
    d, y = past if isinstance(past, tuple) else trace(past, 342, 96, 8)
    return f'<svg role="img" aria-label="Your check-ins over time" width="342" height="96" viewBox="0 0 342 96" style="display:block"><path d="{d}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><circle cx="334" cy="{y}" r="6" fill="#fff"/></svg><div style="display:flex;justify-content:space-between;font-size:15px;line-height:20px;color:{c["on2"]}"><span>{dates[0]}</span><span>{dates[1]}</span></div>'


def score(c, name, n, why, past, items, mind=False, ev=""):
    """The score and what moved it, then everything they've done, hardest first."""
    s = svg(f'<rect width="390" height="844" fill="{c["d3"]}"/>' if mind else f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))))
    s += orb(16, 60, "Back to Progress", "back", c["on"], GON, ev)
    s += at(75, 60, 240, f'<div style="height:44px;line-height:44px;text-align:center;font-size:17px;font-weight:600;color:{c["on"]}">{name}</div>')
    top = f'<h1 style="margin:0;font-family:{DISP};font-size:96px;line-height:92px;font-weight:500;letter-spacing:-3.4px;color:{c["on"]}">{n}</h1><div style="margin:8px 0 18px;font-size:20px;line-height:26px;color:{c["on"]};text-wrap:balance">{why}</div>' + spark(c, past)
    for k, (what, note) in enumerate(items):
        fs, lh, gap = ((32, 36, 34), (24, 28, 24), (24, 28, 22), (19, 24, 22), (19, 24, 18))[k]
        top += f'<div style="margin-top:{gap}px"><h2 style="margin:0;font-family:{DISP};font-size:{fs}px;line-height:{lh}px;font-weight:{500 if k < 3 else 600};letter-spacing:{-.022*fs if fs > 20 else -.1:.1f}px;color:{c["on"]};text-wrap:balance">{what}</h2><div style="margin-top:3px;font-size:17px;line-height:22px;color:{c["on2"]}">{note}</div></div>'
    return s + at(24, 120, 342, top)


SPEECH = [("You said the word you used to swap", "Blue, on Sunday"), ("You stayed with a stuck word", "6 times, last with Bring"), ("You went back for one", "4 times"), ("You eased into a start", "31 times")]
MIND = [("You did something you’d been dreading", "5 times"), ("You told someone you stutter", "Once"), ("You expected the worst and it didn’t come", "3 times"), ("You checked in on a hard week", "Once")]

ask_y = lambda v: 566 - v * 23  # where the water stands for each answer


def question(c, n, v=5, live=False):
    """One question. The water is the scale: drag it up for more."""
    q, low, high, when = (ASKS[n][k] for k in ("ask", "low", "high", "when"))
    s = bands(c, HOLD(ask_y(v)), 0) if not live else ""
    bits = "".join(f'<span style="flex:1;height:4px;border-radius:2px;background:{c["tint"] if k <= n else c["rule"]}"></span>' for k in range(8))
    s += at(24, 80, 284, f'<div role="img" aria-label="Question {n+1} of 8" style="display:flex;gap:5px">{bits}</div>')
    s += at(24, 116, 342, f'<h1 style="margin:0;font-family:{DISP};font-size:42px;line-height:45px;font-weight:500;letter-spacing:-1.1px;color:{c["ink"]};text-wrap:balance">{q}</h1><div style="margin-top:10px;font-size:19px;line-height:25px;color:{c["ink2"]}">{when}. 0 is {low}, 10 is {high}</div>')
    return s + ("" if live else handle(c, v) + orb(322, 60, "Stop the check-in", "x", c["ink"], GL(c)) + btn(24, 676, 342, 100, "Next", c["btn"], c["btnink"], 32) + skip(c))


def skip(c, ev=""):
    return f'<button {ev} style="position:absolute;left:95px;top:784px;width:200px;height:44px;color:#fff;font-size:17px;font-weight:600">Skip this one</button>'


def handle(c, v=5, live=False):
    top, word = ("{{ askTop }}", "{{ askSays }}") if live else (f"{ask_y(v)}px", v)
    on = 'onPointerDown="{{ grab }}" onPointerMove="{{ drag }}" onPointerUp="{{ letGo }}" onKeyDown="{{ nudge }}"' if live else ""
    grip = f'<div style="position:absolute;left:163px;top:-16px;width:64px;height:32px;border-radius:16px;background:#fff;color:{c["btnink"]};display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(4,32,38,.22)"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 9 4-4 4 4M8 15l4 4 4-4"/></svg></div>'
    num = f'<div style="position:absolute;left:24px;top:24px;width:342px;text-align:center;font-family:{DISP};font-size:{"{{ askSize }}" if live else "64px"};line-height:68px;font-weight:500;letter-spacing:-2px;color:#fff;font-variant-numeric:tabular-nums">{word}</div>'
    return f'<div {on} role="slider" tabindex="0" aria-label="Your answer" aria-valuemin="0" aria-valuemax="10" aria-valuenow="{word}" style="position:absolute;left:0;top:300px;width:390px;height:366px;touch-action:none;cursor:grab"><div style="position:absolute;left:0;top:calc({top} - 300px);width:390px">{grip}{num}</div></div>'


def result(c, a=NOW_[0], b=NOW_[1], live=False):
    s = bands(c, RESULT) if not live else ""
    s += big("Where you<br>are today", c["ink"], 58, 60, y=64)
    return s + half(c, 342, "Speech", *a, None) + half(c, 516, "Mind", *b, None) + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32)


# The scoring itself, as a class field, so the prototype runs the tested file.
JS = "check = (() => {" + CHECK.read_text(encoding="utf-8").replace("export ", "") + "return { checkIn }; })();" + """
curve(past, w, h, pad) {
  const span = Math.max(40, Math.max(...past) - Math.min(...past) + 8), lo = (Math.max(...past) + Math.min(...past) - span) / 2;
  const pt = past.map((v, i) => [pad + (w - 2 * pad) * i / Math.max(1, past.length - 1), h - pad - (h - 2 * pad) * (v - lo) / span]);
  return [pt.map(([x, y], i) => { if (!i) return 'M' + x + ' ' + y; const [a, b] = pt[i - 1], m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join(' '), pt[pt.length - 1][1]];
}"""
JS += "\nwinsOf = (() => {" + WINS_.read_text(encoding="utf-8").replace("export ", "") + "return { winView, winNear, RANGES }; })();"
