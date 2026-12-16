# The end of a practice. It used to say "You kept going" over two words on stones,
# which told an adult nothing they didn't know. Now it gives back what only the phone
# has: their own voice, line by line, with the place something happened lit up.
#
#   Headline   One measured thing, with its numbers. Only ever something they did.
#              If nothing was measured for sure, it says what's certain: all four, said.
#   Takes      Each line as their voice drew it. Tap to hear it, and say it again.
#              Getting stuck and finishing is written as plainly as easing in.
#   Use one    The point of the practice: one of these lines, in real life, today. It
#              goes onto Today, and saying it for real is a little win.
from kit import *
from a_flow import *
from voice import loud, SAMPLE
import a_wins as win
from a_practice import sea_

TAKES = [("Can I get a large iced coffee", "Eased into Can", (.32, .5)), ("Could I have that with no onions", "Stuck on have, then finished it", (.30, .62)), ("For here, thanks", "Eased into For", (.02, .26)), ("Can I pay by card", "Eased into Can", (.02, .22))]

HARD = [("Can I get a large iced coffee", "Stuck on Can, then finished it", (.0, .34)), ("Could I have that with no onions", "Stuck on have, then finished it", (.30, .62)), ("For here, thanks", "Said it twice, and kept it", (.02, .4)), ("Can I pay by card", "Eased into Can", (.02, .22))]


def trace(n, mark, w=262, h=26):
    """Their voice. The part the note is about is bright, the rest steps back."""
    whole = lit = ""
    count = int(w / 1.5)
    for k in range(count):
        t = .85 + n * .41 + k * 2.6 / count
        y = h / 2 + (.82 if k % 2 else -1) * (h / 2 - 1) * max(.05, min(1, loud(t, SAMPLE[n % len(SAMPLE)]) * 1.2))
        pt = f"{k * 1.5:.1f} {y:.1f}"
        whole += f"{'L' if whole else 'M'}{pt}"
        if mark[0] <= k / count <= mark[1]: lit += f"{'L' if lit else 'M'}{pt}"
    return f'<svg aria-hidden="true" width="{w}" height="{h}" style="display:block"><path d="{whole}" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="1.3" stroke-linejoin="round"/><path d="{lit}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/></svg>'


def takes(c, head="You eased into<br>three of four starts", items=TAKES, use="“For here, thanks”", used="Use it today", evs=("",) * 5, ev=""):
    s = sea_(c) + big(head, c["on"], 40, 43, y=62)
    for n, (line, note, mark) in enumerate(items):
        inner = f'<span style="position:absolute;left:16px;top:26px;width:38px;height:38px;border-radius:19px;background:rgba(255,255,255,.94);color:{c["stoneink"]};display:flex;align-items:center;justify-content:center">{ic("play", 18)}</span><span style="position:absolute;left:68px;top:9px;width:270px"><span style="display:block;font-size:17px;line-height:21px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{line}</span>{trace(n, mark)}<span style="display:block;font-size:15px;line-height:19px;color:{c["on2"]}">{note}</span></span>'
        s += win.tile(c, 20, 162 + n * 98, 350, 90, inner, f"Hear {line}. {note}", evs[n])
    inner = f'<span style="position:absolute;left:20px;top:0;height:92px;width:178px;display:flex;align-items:center;font-family:{DISP};font-size:22px;line-height:26px;font-weight:500;letter-spacing:-.4px">{use}</span><span style="position:absolute;right:16px;top:25px;height:42px;padding:0 17px;border-radius:21px;background:{c["field"]};color:#fff;font-size:16px;line-height:42px;font-weight:600">{used}</span>'
    s += win.tile(c, 20, 560, 350, 92, inner, f"Use {use} today", evs[4], True)
    return s + btn(24, 676, 342, 100, "Done", c["btn"], c["btnink"], 32, "", ev)
