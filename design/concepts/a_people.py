# Community, second go. The first was a question with strangers' answers under it: a
# quieter feed, but a feed. This is a circle: five people who stutter, the same five
# every time. The evidence is about groups, not posts, so a group is what it is.
#
#   The people      Five stones in the same water. A bright one has something new to hear.
#   The headline    The last thing one of them managed, the way Today opens on yours.
#   The talk        Once a week, twenty minutes, live. One person has the floor until they
#                   pass it on. Nobody can cut in or finish a word, and there's no timer.
#   Tell them       A voice note between talks. Only these people hear it.
#
# You get in with a code from people you know, or get matched with four others. Being
# small and closed is also what makes it safe to run: no public posts to police, and
# report, block and leave are one tap away.
#
# The other way (river) has no people in it at all: ready-made wins from everyone,
# drifting past. Nothing to check, nothing to fear, and not much of a community.
from kit import *
from a_flow import *
from voice import loud, voice, SAMPLE
import a_wins as win
from a_practice import sea_, rows

PEOPLE = [("Maya", 104, 262, 58, 1), ("Theo", 258, 250, 50, 0), ("Priya", 192, 374, 60, 1), ("Jo", 320, 356, 44, 0), ("You", 72, 404, 46, 0)]
SAID = {"Maya": "I said my own name on a work call", "Priya": "I have an interview on Friday", "Theo": "I ordered for the whole table", "Jo": "I told my barber I stutter"}
TOPIC = "What did you order this week"
TELL = "What do you want to tell them"
WAYS = [("Start one with people you know", "Send a code to a therapy group"), ("I have a code", "Someone already started one"), ("Match me with four others", "Adults who stutter, in your time zone"), ("Groups that meet in person", "National Stuttering Association")]
GROUPS = [("National Stuttering Association", "US adult groups, in person and online"), ("STAMMA", "The UK charity for people who stammer")]
RULES = [("Five people, the same five", "Nobody else can listen in"), ("First names only", "No photos, no profiles, no numbers"), ("Live talks aren’t recorded", "Voice notes go after a week"), ("No advice on how to talk", "Leave, report or block any time")]
DRIFT = [("Said their own name on a call", 30, 208, 1), ("Ordered without pointing", 112, 284, .8), ("Told a coworker they stutter", 24, 360, .92), ("Asked the first question", 128, 436, .72), ("Stayed with a word", 48, 512, .86), ("Made the call", 208, 588, .7)]


def strip(n, w=150, h=24):
    """A voice, small. Each one is different."""
    d, k_ = "", int(w / 1.5)
    for k in range(k_):
        t = .85 + n * .37 + k * 2.1 / k_
        y = h / 2 + (.82 if k % 2 else -1) * (h / 2 - 1) * max(.05, min(1, loud(t, SAMPLE[n % len(SAMPLE)]) * 1.15))
        d += f"{'L' if d else 'M'}{k * 1.5:.1f} {y:.1f}"
    return f'<svg aria-hidden="true" width="{w}" height="{h}" style="flex:none"><path d="{d}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>'


def person(c, n, ev="", new=None, live=""):
    name, x, y, r, fresh = PEOPLE[n]
    fresh = fresh if new is None else new
    skin = live or (f'background:{c["stone"]};color:{c["stoneink"]}' if fresh else f'background:{c["d3"]};color:#fff')
    shape = ("48% 52% 46% 54%/54% 48% 52% 46%", "54% 46% 50% 50%/48% 54% 46% 52%", "50% 50% 54% 46%/46% 54% 48% 52%")[n % 3]
    return f'<button {ev} aria-label="{name}{("{{ pn%d }}" % n) if live else ", something new" if fresh else ""}" style="position:absolute;left:{x-r}px;top:{y-r}px;width:{2*r}px;height:{2*r}px;border-radius:{shape};{skin};font-family:{DISP};font-size:{24 if r > 48 else 20}px;font-weight:600;letter-spacing:-.4px">{name}</button>'


def community(c, head="Maya spoke up<br>on a work call", evs=("",) * 8, going="I’ll be there", skins=("",) * 5):
    s = sea_(c) + at(24, 64, 342, f'<h1 style="margin:0;font-family:{DISP};font-size:38px;line-height:42px;font-weight:500;letter-spacing:-1px;color:{c["on"]};text-wrap:balance">{head}</h1>')
    s += "".join(person(c, n, evs[n], live=skins[n]) for n in range(5))
    inner = f'<span style="position:absolute;left:20px;top:0;height:108px;width:170px;display:flex;flex-direction:column;justify-content:center;gap:3px"><span style="font-family:{DISP};font-size:25px;line-height:28px;font-weight:500;letter-spacing:-.5px">Thursday at 7</span><span style="font-size:16px;line-height:21px">You all talk live, twenty minutes</span></span><span style="position:absolute;right:16px;top:33px;height:42px;padding:0 17px;border-radius:21px;background:{c["field"]};color:#fff;font-size:16px;line-height:42px;font-weight:600">{going}</span>'
    s += win.tile(c, 20, 548, 350, 108, inner, "Thursday at 7, you all talk live for twenty minutes", evs[5], True)
    return s + btn(20, 674, 350, 66, "Tell them something", c["btn"], c["btnink"], 22, "", evs[6]) + tabs(c, "Community")


def heard(c, who="Maya", ev=("",) * 4, more=False, k=0):
    """One of the five, playing. You know them, so you can say something back."""
    s = deep(c, [BTN], RUNFADE) + orb(16, 60, "Back to your circle", "back", c["on"], GON, ev[0]) + orb(330, 60, "Report, block or leave", "dots", c["on"], GON, ev[1])
    s += at(24, 120, 342, f'<h1 style="margin:0;font-family:{DISP};font-size:50px;line-height:54px;font-weight:500;letter-spacing:-1.3px;color:{c["on"]};text-wrap:balance">{SAID[who]}</h1><div style="margin-top:12px;font-size:19px;line-height:25px;color:{c["on2"]}">{who}, this morning</div>') + voice(2.6 + k * .4)
    s += btn(20, 676, 169, 100, "Same here", c["btn"], c["btnink"], 24, "", ev[2]) + btn(201, 676, 169, 100, "Say back", c["btn"], c["btnink"], 24, "", ev[3])
    return s + (menu(c, who) if more else "")


def menu(c, who, ev=""):
    it = lambda t, line=True: f'<button {ev} style="width:100%;height:52px;padding:0 20px;text-align:left;font-size:18px;color:{c["ink"]};{"border-bottom:1px solid " + c["rule"] if line else ""}">{t}</button>'
    return f'<div role="menu" style="position:absolute;left:134px;top:112px;width:240px;border-radius:28px;overflow:hidden;padding:4px 0;{glass(GDK if c["dark"] else "rgba(255,255,255,.94)", .95)}">{it("Report this")}{it("Block " + who)}{it("Leave the circle", False)}</div>'


def order(c, names, now, y=606):
    """Who's had the floor and who's next. A row, so nobody wonders when it's them."""
    s, w = "", 350 / len(names)
    for n, t in enumerate(names):
        on = n == now
        s += f'<div style="position:absolute;left:{20 + w * n + 3:.0f}px;top:{y}px;width:{w - 6:.0f}px;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;{"background:" + c["stone"] + ";color:" + c["stoneink"] if on else "color:#fff;" + win.GLASS_}">{t}</div>'
    return s


def table(c, ev=("", "")):
    """Someone else has the floor. There is nothing to press but your own turn."""
    s = deep(c, [BTN], RUNFADE) + at(24, 60, 270, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("spk", 24, 2)}Maya has the floor</div>') + orb(322, 60, "Leave quietly", "x", c["on"], GON, ev[0])
    return s + big(TOPIC, c["on"], 50, 54) + voice(3.1) + order(c, ["Maya", "Theo", "Priya", "Jo", "You"], 0) + btn(24, 676, 342, 100, "I’ll go next", c["btn"], c["btnink"], 32, "", ev[1])


def mine(c, still=True):
    s = deep(c, [BTN], RUNFADE) + at(24, 60, 270, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}You have the floor</div>') + orb(322, 60, "Leave quietly", "x", c["on"], GON)
    s += at(24, 128, 342, f'<h1 style="margin:0;font-family:{DISP};font-size:50px;line-height:54px;font-weight:500;letter-spacing:-1.3px;color:{c["on"]};text-wrap:balance">{TOPIC}</h1><div style="margin-top:14px;font-size:19px;line-height:26px;color:{c["on2"]}">It stays yours until you pass it on. Everyone else is muted</div>')
    return s + voice() + order(c, ["Maya", "You", "Theo", "Priya", "Jo"], 1) + btn(24, 676, 342, 100, "Pass it on", c["btn"], c["btnink"], 32)


def find(c, ev=("",) * 5):
    s = sea_(c) + big("Find your<br>circle", c["on"], 52, 55, y=64, w=290)
    s += at(24, 186, 342, f'<div style="font-size:19px;line-height:26px;color:{c["on2"]}">Five people who stutter, the same five every week</div>')
    return s + rows(c, WAYS, 262, 88, lambda n: ev[n]) + tabs(c, "Community")


def join(c, ev=""):
    s = sea_(c) + orb(322, 60, "Not now", "x", c["on"], GON, ev) + big("Before you<br>join", c["on"], 52, 55, y=64, w=290)
    return s + rows(c, RULES, 206, 84) + btn(24, 676, 342, 100, "I’m 18 or over, join", c["btn"], c["btnink"], 26)


def tell(c):
    s = deep(c, [BTN], RUNFADE) + at(24, 60, 240, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}Mic on</div>') + orb(322, 60, "Stop here", "x", c["on"], GON)
    return s + big(TELL, c["on"], 50, 54) + voice() + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32)


def share(c, ev=("", "")):
    """Nothing leaves the phone until this is tapped."""
    s = sea_(c) + orb(322, 60, "Close", "x", c["on"], GON, ev[1]) + big("Send it or<br>keep it", c["on"], 52, 55, y=64, w=290)
    disc = f'<span style="position:absolute;left:16px;top:24px;width:46px;height:46px;border-radius:23px;background:rgba(255,255,255,.94);color:{c["stoneink"]};display:flex;align-items:center;justify-content:center">{ic("play", 22)}</span><span style="position:absolute;left:80px;top:32px">{strip(1, 250, 30)}</span>'
    s += win.tile(c, 20, 216, 350, 94, disc, "Hear it first") + at(24, 334, 342, f'<div style="font-size:19px;line-height:26px;color:{c["on2"]}">Maya, Theo, Priya and Jo will hear it. Nobody else can, and it’s gone in a week</div>')
    return s + btn(24, 620, 342, 100, "Send it", c["btn"], c["btnink"], 32) + btn(24, 732, 342, 50, "Keep it to myself", "transparent", c["on"], 19, "", ev[0])


def groups(c, ev=""):
    s = sea_(c) + orb(16, 60, "Back", "back", c["on"], GON, ev) + big("Meet people<br>who stutter", c["on"], 48, 52, y=116)
    return s + rows(c, GROUPS, 248, 84) + at(24, 452, 342, f'<div style="font-size:18px;line-height:25px;color:{c["on2"]}">These open on their own websites. Nothing about you is sent</div>')


def river(c):
    """The other way: no people, no posts. Everyone's ready-made wins, drifting past."""
    s = sea_(c) + big("Everyone’s<br>little wins today", c["on"], 46, 50, y=64)
    for t, x, y, o in DRIFT:
        s += f'<div style="position:absolute;left:{x}px;top:{y}px;height:56px;padding:0 22px;border-radius:28px;display:flex;align-items:center;white-space:nowrap;font-size:18px;font-weight:600;color:#fff;opacity:{o};{win.GLASS_}">{t}</div>'
    return s + btn(20, 674, 350, 66, "Add yours", c["btn"], c["btnink"], 22) + tabs(c, "Community")
