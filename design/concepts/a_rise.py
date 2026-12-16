# A. The rise. The voice curve is the edge of a teal field. The field rests low,
# covers the screen while the mic is on, and falls back to the shape of the start.
import re
from kit import *


def accessory(c):
    """iOS 26's bar above the tabs: the week's real thing, one tap from anywhere."""
    chip = "#062A31" if c["dark"] else "#FFFFFF"
    return f'<button style="position:absolute;left:21px;top:697px;width:348px;height:54px;box-sizing:border-box;padding:0 8px 0 20px;border-radius:27px;display:flex;align-items:center;justify-content:space-between;color:{c["ink"]};font-size:17px;{glass(GDK if c["dark"] else "rgba(255,255,255,.86)", .25 if c["dark"] else .9)}"><span>Call the dentist</span><span style="height:38px;padding:0 16px;border-radius:19px;background:{c["tint"]};color:{chip};font-size:15px;line-height:38px;font-weight:600">Rehearse</span></button>'


def steps(c, n):
    s = "".join(f'<div style="flex:1;height:5px;border-radius:3px;background:{c["tint"] if i < n else c["rule"]}"></div>' for i in range(8))
    return f'<div role="img" aria-label="Line {n} of 8" style="position:absolute;left:80px;top:80px;width:230px;display:flex;gap:4px">{s}</div>'


def today(c, ev="", ev2="", f=True):
    s = field(c, 270) if f else ""
    s += orb(322, 60, "Settings", "gear", c["ink"], GL(c))
    s += big("Eight<br>lines", c["ink"], 84, 82, y=116)
    s += at(24, 290, 200, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">On p, b and t</div>')
    s += btn(24, 506, 342, 84, "Start", c["btn"], c["btnink"], 28, "", ev)
    s += btn(24, 604, 342, 50, "Something easier", "transparent", c["on"], 17, "", ev2)
    return s + accessory(c) + tabs(c, "Today")


def ready(c, t="Bring the blue one instead", n=1, ev="", ev2="", f=True):
    s = field(c, 446) if f else ""
    s += orb(16, 60, "Leave practice", "x", c["ink"], GL(c), 'data-x="1"') + steps(c, n) + orb(330, 60, "Change this line", "more", c["ink"], GL(c), ev2)
    s += big(t, c["ink"])
    s += at(24, 350, 300, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">Light touch on the b</div>')
    return s + btn(24, 676, 342, 120, "Talk", c["btn"], c["btnink"], 36, "", ev)


def speak(c, t="Bring the blue one instead", fs=62, lh=64, ev="", ev2="", f=True):
    s = field(c, -230) if f else ""
    s += at(24, 60, 342, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}Mic on</div>')
    s += big(t, c["on"], fs, lh)
    return s + btn(24, 572, 342, 168, "Done", c["btn"], c["btnink"], 48, "", ev, 60) + btn(95, 756, 200, 50, "Let this one go", "transparent", c["on"], 17, "", ev2)


def heard(c, fast=True, ev="", ev2="", f=True, n=1, word="Bring", tip="Let air move first"):
    s = field(c, 262, FAST if fast else EASED, fast) if f else ""
    s += orb(16, 60, "Leave practice", "x", c["ink"], GL(c), 'data-x="1"') + steps(c, n)
    s += big(word, c["ink"])
    s += at(24, 198, 250, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">{"Started without easing in" if fast else "Eased in"}</div>')
    s += orb(310, 134, "Hear yourself", "play", c["ink"], GL(c), s=56, i=24)
    s += at(24, 300, 60, f'<div style="font-size:15px;line-height:20px;font-weight:600;color:{c["ink"]}">You</div>')
    if fast:
        s += at(236, 388, 100, f'<div style="font-size:15px;line-height:20px;font-weight:600;color:{c["on"]}">Eased</div>')
    s += at(24, 512, 342, f'<div style="font-size:28px;line-height:34px;font-weight:600;letter-spacing:-.4px;color:{c["on"]}">{tip}</div>')
    return s + btn(24, 676, 130, 120, "Again", GON, c["on"], 24, GON_CSS, ev2) + btn(166, 676, 200, 120, "Next", c["btn"], c["btnink"], 36, "", ev)


def easier(c, ev="", f=True):
    s = (today(c) if f else "") + '<div style="position:absolute;inset:0;background:rgba(4,22,26,.34)"></div>'
    inner = GRAB + f'<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0 14px 8px"><h2 style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.3px">Something easier</h2><button {ev} aria-label="Close" style="width:44px;height:44px;border-radius:22px;background:#DDE6E7;color:{c["ink"]};display:flex;align-items:center;justify-content:center">{ic("x", 20, 2.2)}</button></div>'
    inner += group(c, row(c, "One line", icon="one") + row(c, "No voice", icon="quiet") + row(c, "Talk, no notes", icon="talk") + row(c, "Nothing today", icon="moon", last=True))
    return s + f'<div role="dialog" aria-label="Something easier" style="position:absolute;left:8px;top:500px;width:374px;height:336px;box-sizing:border-box;padding:0 16px;border-radius:38px;background:#EEF3F3;color:{c["ink"]}">{inner}</div>'


def menu(c):
    def it(d, t, last=False, on=False):
        line = "" if last else "border-bottom:.5px solid rgba(16,38,43,.14);"
        return f'<button role="menuitem" style="width:100%;height:50px;padding:0 20px;display:flex;align-items:center;gap:14px;font-size:17px;color:{c["ink"]};{line}">{ic(d, 22)}<span style="flex:1;text-align:left">{t}</span>{ic("check", 20, 2.2) if on else ""}</button>'
    return ready(c) + f'<div role="menu" style="position:absolute;left:134px;top:112px;width:240px;border-radius:28px;overflow:hidden;padding:6px 0;{glass("rgba(255,255,255,.9)", .95)}">{it("swap", "Different line")}{it("short", "Shorter")}{it("long", "Longer")}{it("talk", "Say anything", True)}</div>'


def progress(c):
    """One finding leads. The rest are names and numbers, all the same size."""
    s = btn(300, 62, 74, 44, "Edit", GL(c), c["ink"], 17, glass(GL(c)))
    s += big("Holding<br>back less", c["ink"], 58, 59, y=116)
    s += at(24, 242, 300, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">In four weeks</div>')
    X = lambda i: 24 + i * 106
    V = [6, 5, 5, 3]
    Y = lambda v: 190 - v * 24
    d = "M" + " L".join(f"{X(i)} {Y(v)}" for i, v in enumerate(V))
    s += f'<svg role="img" aria-label="How much you held back each week: 6, 5, 5, then 3" style="position:absolute;left:0;top:262px" width="390" height="236" viewBox="0 0 390 236"><path d="M0 {Y(6)} L{d[1:]} L390 {Y(3)} V600 H0Z" fill="{c["field"]}"/><circle cx="{X(3)}" cy="{Y(3)}" r="9" fill="#fff"/><g font-family="{DISP}" font-weight="600"><text x="24" y="{Y(6)+40}" font-size="28" fill="{c["on"]}">6</text><text x="{X(3)}" y="{Y(3)+44}" font-size="28" text-anchor="middle" fill="{c["on"]}">3</text></g></svg>'
    s += at(0, 496, 390, "", f"height:348px;background:{c['field']}")
    s += at(16, 534, 358, group(c, row(c, "Said what you meant", "2 of 3") + row(c, "Real things", "2") + row(c, "Days this week", "2 of 4", last=True)))
    return s + tabs(c, "Progress")


HILL = f'<svg aria-hidden="true" style="position:absolute;left:0;top:0" width="390" height="844" viewBox="0 0 390 844"><rect width="390" height="844" fill="#BFDADF"/><circle cx="292" cy="372" r="46" fill="#FFF3D6"/><g transform="translate(0 330)"><path d="{EASED} L390 900 L0 900Z" fill="#6FA9B3"/></g><g transform="translate(390 470) scale(-1 1)"><path d="{EASED} L390 900 L0 900Z" fill="#2F7F8D"/></g><g transform="translate(0 600)"><path d="{EASED} L390 900 L0 900Z" fill="#0B5361"/></g></svg>'
CURVE = '<path d="M4 36 H12 C28 36 32 6 48 6 H60" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'
ICON = lambda s: f'<span style="width:{s}px;height:{s}px;border-radius:{s*.235:.0f}px;background:#0E6E7E;display:inline-flex;align-items:center;justify-content:center;flex:none"><svg aria-hidden="true" width="{s*.7:.0f}" height="{s*.5:.0f}" viewBox="0 0 64 42">{CURVE}</svg></span>'
SAY = "Hi, I'd like to book a cleaning"


def lock():
    s = HILL + at(0, 74, 390, f'<div style="text-align:center;color:#0B3A44"><div style="font-size:21px;line-height:26px;font-weight:600">Tuesday, December 15</div><div style="font-size:104px;line-height:104px;font-weight:600;letter-spacing:-3px;font-family:{DISP}">12:40</div></div>')
    s += f'<div style="position:absolute;left:14px;top:600px;width:362px;box-sizing:border-box;padding:16px 18px;border-radius:30px;color:#10262B;{glass("rgba(246,251,251,.84)", .9)}"><div style="font-family:{DISP};font-size:30px;line-height:33px;font-weight:500;letter-spacing:-.6px">{SAY}</div><button style="margin-top:12px;width:100%;height:46px;border-radius:23px;background:#0E6E7E;color:#fff;font-size:19px;font-weight:600">I called</button></div>'
    return s


def home():
    blank = '<span style="width:62px;height:62px;border-radius:15px;background:rgba(255,255,255,.34);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.6)"></span>'
    s = HILL
    s += f'<div style="position:absolute;left:24px;top:74px;width:164px;height:164px;border-radius:26px;overflow:hidden;background:#F2F6F6"><svg aria-hidden="true" style="position:absolute;left:0;top:74px" width="164" height="90" viewBox="0 0 164 90"><path d="M0 46H24C70 46 84 6 130 6H164V90H0Z" fill="#0E6E7E"/></svg><div style="position:absolute;left:16px;top:14px;font-family:{DISP};font-size:32px;line-height:33px;font-weight:500;letter-spacing:-.8px;color:#10262B">Eight<br>lines</div><div style="position:absolute;right:16px;bottom:12px;color:#fff;font-size:17px;line-height:22px;font-weight:600">Start</div></div>'
    s += f'<div style="position:absolute;left:202px;top:74px;width:164px;height:164px;box-sizing:border-box;padding:16px;border-radius:26px;background:#0E6E7E;color:#fff;font-family:{DISP};font-size:28px;line-height:31px;font-weight:500;letter-spacing:-.5px">Can I get a large coffee</div>'
    s += at(27, 276, 336, f'<div style="display:grid;grid-template-columns:repeat(4,62px);justify-content:space-between;row-gap:32px"><span style="position:relative">{ICON(62)}<span style="position:absolute;left:-10px;right:-10px;top:66px;text-align:center;font-size:13px;line-height:16px;font-weight:600;color:#0B3A44">Onset</span></span>{blank*7}</div>')
    s += f'<div style="position:absolute;left:14px;top:742px;width:362px;height:88px;border-radius:38px;box-sizing:border-box;padding:13px 18px;display:flex;justify-content:space-between;{glass("rgba(255,255,255,.28)", .6)}">{blank*4}</div>'
    return s


def island():
    s = HILL + f'<div style="position:absolute;left:12px;top:12px;width:366px;box-sizing:border-box;padding:48px 22px 18px;border-radius:44px;background:#000;color:#fff"><div style="font-family:{DISP};font-size:23px;line-height:28px;font-weight:500;letter-spacing:-.3px;white-space:nowrap">{SAY}</div><button style="margin-top:14px;width:100%;height:46px;border-radius:23px;background:#14707F;color:#fff;font-size:19px;font-weight:600">I called</button></div>'
    return s


LONG = "The meeting moved to Thursday, so I can pick up the kids. Tell your brother I'll call tonight about the trip."


def prototype():
    """One teal field that moves, with each screen's words over it."""
    c = L
    ev = lambda n: 'onClick="{{ ' + n + ' }}"'

    def show(flag, body, first="false"):
        return f'<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ {first} }}}}"><div class="words">{body}</div></sc-if>'
    bars = lambda s: re.sub(r'<div style="flex:1;height:5px.*?</div></div>', '<sc-for list="{{ bars }}" as="b" hint-placeholder-count="3"><div style="flex:1;height:5px;border-radius:3px;background:{{ b.c }}"></div></sc-for></div>', s, count=1)

    def holes(s):
        for a, b in (("Bring the blue one instead", "{{ line }}"), ("Line 1 of 8", "{{ stepLabel }}"), ("Light touch on the b", "{{ how }}"), (">Bring</h1>", ">{{ word }}</h1>"), ("Let air move first", "{{ tip }}"), ('data-x="1"', ev("home"))):
            s = s.replace(a, b)
        return bars(s)
    mv = f'<svg class="field" aria-hidden="true" style="position:absolute;left:0;top:0;transform:{{{{ lift }}}}" width="390" height="1300" viewBox="0 0 390 1300"><path d="{{{{ edge }}}}" fill="{c["field"]}"/><clipPath id="kk"><path d="M60 0H330V230H60Z"/></clipPath><path clip-path="url(#kk)" d="{EASED}" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="{{{{ ghost }}}}"/></svg>'
    done = big("That's it<br>for today", c["ink"], 72, 72, y=116) + btn(24, 676, 342, 120, "Done", c["btn"], c["btnink"], 36, "", ev("home"))
    body = mv + show("isToday", today(c, ev("start"), ev("easy"), False), "true") + show("isReady", holes(ready(c, ev=ev("talk"), f=False))) + show("isSpeaking", holes(speak(c, ev=ev("stop"), ev2=ev("again"), f=False)))
    body += show("isFast", holes(heard(c, True, ev("next"), ev("again"), False))) + show("isEased", holes(heard(c, False, ev("next"), ev("again"), False))) + show("isDone", done)
    body += f'<sc-if value="{{{{ isEasy }}}}" hint-placeholder-val="{{{{ false }}}}">{easier(c, ev("home"), False)}</sc-if>'
    state = '''state = { at: 'today', i: 0, easy: false };
go(at, i) { this.setState({ at, i: i ?? this.state.i, easy: false }); }'''
    script = f'''const lines = [
{{ line: 'Bring the blue one instead', word: 'Bring', how: 'Light touch on the b', fast: true, tip: 'Let air move first' }},
{{ line: 'Pick a table by the window', word: 'Pick', how: 'Light touch on the p', fast: false, tip: 'Your voice rose into it' }},
{{ line: 'Two tickets for tonight', word: 'Two', how: 'Light touch on the t', fast: true, tip: 'Let air move first' }},
];
const {{ at, i, easy }} = this.state; const l = lines[i];
const lift = {{ today: 270, ready: 446, speaking: -230, heard: 262, done: 270 }}[at];
const fast = at === 'heard' && l.fast;
return {{
line: l.line, word: l.word, how: l.how, tip: l.tip, stepLabel: 'Line ' + (i + 1) + ' of 3',
bars: lines.map((_, k) => ({{ c: k <= i ? '{c["tint"]}' : '{c["rule"]}' }})),
lift: 'translateY(' + lift + 'px)', ghost: fast ? 1 : 0, edge: (fast ? '{FAST}' : '{EASED}') + ' L390 1300 L0 1300Z',
isToday: at === 'today', isReady: at === 'ready', isSpeaking: at === 'speaking', isFast: fast, isEased: at === 'heard' && !l.fast, isDone: at === 'done', isEasy: easy,
start: () => this.go('ready', 0), talk: () => this.go('speaking'), stop: () => this.go('heard'), again: () => this.go('ready'), easy: () => this.setState({{ easy: true }}),
next: () => (i < lines.length - 1 ? this.go('ready', i + 1) : this.go('done')), home: () => this.go('today', 0),
}};'''
    css = ".field{transition:transform 460ms cubic-bezier(.22,1,.36,1)}.words{animation:in 260ms cubic-bezier(.22,1,.36,1)}@keyframes in{from{opacity:.2}to{opacity:1}}button:active{opacity:.75}@media (prefers-reduced-motion:reduce){.field{transition:none}.words{animation:none}}"
    return wrap("Tap through it", c["bg"], c["ink"], body, script=script, state=state, extra=css)
