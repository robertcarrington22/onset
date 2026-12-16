# Today. It used to open on "Eight lines", which is a workload. Now the largest words
# on it are the last little win, so the first thing they read is something they did.
#
#   Headline    The latest little win, in plain words. Changes every day.
#   One card    Today's practice, shown as the first line they'd say. Start is in it.
#   Two small   Something easier, for a low day. Add a little win, for one that happened.
#   Coming up   Only when they've set something up. Otherwise it offers a conversation.
#
# Once they've practiced, the card goes and the day's wins take its place.
from kit import *
from a_flow import *
import a_wins as win
import a_rise as a

LEVELS = [178, 196, 210, 372, 500, 640]
RISE_ = 70


def shore(c, start=700):
    return svg("".join(win.band(y, c[k], RISE_) for y, k in zip(LEVELS, ("s2", "s1", "field", "d1", "d2", "d3"))) + lines([past(v, []) for v in range(start, 850, 30)], .17, fade=(start, start + 60)))


def small(c, x, y, title, icon, ev="", h=84):
    return win.tile(c, x, y, 169, h, f'<span style="position:absolute;left:16px;top:0;height:{h}px;width:138px;display:flex;align-items:center;gap:10px;font-size:17px;line-height:21px;font-weight:600"><span style="display:flex;flex:none">{ic(icon, 24, 2)}</span>{title}</span>', title, ev)


def coming(c, ev="", y=642, what="Call the dentist", when="Tomorrow", do="Rehearse"):
    """Something real, with the rehearsal one tap away."""
    inner = f'<span style="position:absolute;left:18px;top:0;height:100px;display:flex;flex-direction:column;justify-content:center"><span style="font-size:18px;line-height:24px;font-weight:600">{what}</span><span style="font-size:16px;line-height:21px;color:{c["on2"]}">{when}</span></span><span style="position:absolute;right:16px;top:29px;height:42px;padding:0 18px;border-radius:21px;background:{c["btn"]};color:{c["btnink"]};font-size:16px;line-height:42px;font-weight:600">{do}</span>'
    return win.tile(c, 20, y, 350, 100, inner, f"{what}. {when}. {do}", ev)


def today(c, ev="", ev2="", f=True, evs=None, head="Yesterday you went back for “pick”", more=("", "")):
    s = shore(c) + orb(322, 60, "Settings", "gear", c["ink"], GL(c))
    s += at(24, 64, 284, f'<h1 style="margin:0;font-family:{DISP};font-size:44px;line-height:47px;font-weight:500;letter-spacing:-1.2px;color:{c["ink"]};text-wrap:balance">{head}</h1>')
    inner = f'<span style="position:absolute;left:20px;top:18px;font-size:17px;line-height:22px;font-weight:600">Ordering</span><span style="position:absolute;right:20px;top:18px;font-size:17px;line-height:22px;color:{c["on2"]}">3 minutes</span><span style="position:absolute;left:20px;top:48px;width:310px;font-family:{DISP};font-size:31px;line-height:36px;font-weight:500;letter-spacing:-.8px">“Can I get a large iced coffee”</span>'
    s += f'<div style="position:absolute;left:20px;top:310px;width:350px;height:216px;border-radius:30px;overflow:hidden;color:#fff;{win.GLASS_}">{inner}</div>'
    s += btn(34, 446, 322, 66, "Start", c["btn"], c["btnink"], 22, "", ev)
    s += small(c, 20, 542, "Something easier", "one", ev2, 84) + small(c, 201, 542, "Add a little win", "plus", more[0], 84)
    return s + coming(c, more[1]) + tabs(c, "Today", evs=evs)


def line_first(c):
    """The other way: the line is the page. Faster to start, but it's about the work."""
    s = water(c, 356, obs=[(195, 620, 176, 50)], first=700) + orb(322, 60, "Settings", "gear", c["ink"], GL(c))
    s += big("“Can I get<br>a large iced<br>coffee”", c["ink"], 54, 58, y=96) + at(24, 284, 200, f'<div style="font-size:20px;line-height:26px;color:{c["ink2"]}">Ordering, 3 minutes</div>')
    return s + btn(24, 572, 342, 92, "Start", c["btn"], c["btnink"], 30) + btn(24, 680, 342, 50, "Pick something else", "transparent", c["on"], 18) + tabs(c, "Today")


def done(c, head="Three little<br>wins today", items=(("You stayed with “coffee”", "In practice"), ("You ordered for yourself", "You added this"), ("You did four lines", "In practice")), next_={}, evs=("",) * 5):
    """After practice. Nothing more is asked for."""
    s = shore(c, 640) + orb(322, 60, "Settings", "gear", c["ink"], GL(c))
    s += at(24, 64, 284, f'<h1 style="margin:0;font-family:{DISP};font-size:44px;line-height:47px;font-weight:500;letter-spacing:-1.2px;color:{c["ink"]}">{head}</h1>')
    for n, (t, b) in enumerate(items):
        s += f'<div style="position:absolute;left:20px;top:{310+n*88}px;width:350px;height:78px;box-sizing:border-box;padding:0 20px;border-radius:28px;display:flex;flex-direction:column;justify-content:center;color:#fff;{win.GLASS_}"><span style="font-size:18px;line-height:24px;font-weight:600">{t}</span><span style="font-size:16px;line-height:21px;color:{c["on2"]}">{b}</span></div>'
    return s + small(c, 20, 576, "Say more", "mic", evs[0], h=56) + small(c, 201, 576, "Add another", "plus", evs[1], h=56) + coming(c, evs[2], **next_) + tabs(c, "Today")


a.today = today
