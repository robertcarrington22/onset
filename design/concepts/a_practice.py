# Practice, built out. Seven ways in, in the order most people need them.
#
#   Sounds          All 26, as many as they like, then how long the line is. A word before a sentence.
#   Everyday        The things people say all week, by where they say them. Blanks are
#                   filled with their own words, and they can add their own.
#   Your name       The one word nobody can swap for an easier one, so it gets its own.
#   Words you swap  Comes from their own runs. Saying one for real reclaims it, and
#                   that is the bright tile on Progress.
#   Questions       Nothing to read. They answer in their own words, so it's closer to
#                   real talking than any line.
#   On purpose      Stuttering by choice. 206 adults who stutter said it helps most when
#                   it sounds like their own stutter (2016 survey), so it says so.
#   Telling people  One plain line, never an apology. Studies of listeners favour that.
#
# Every one ends the same way: a run, then a little win.
import json
from pathlib import Path
from kit import *
from a_flow import *
from a_tabs import ALL, R, SOUNDS, stone
import a_wins as win

SETS = {  # key: title, the one thing to know, its lines, and the little win it leaves
    "order": ("Ordering", "Fill the blanks with what you really get", ["Can I get a large iced coffee", "Could I have that with no onions", "For here, thanks", "Can I pay by card"], "You practiced your coffee order"),
    "phone": ("On the phone", "Start before you feel ready", ["Hi, this is Daniel", "Calling about my appointment", "Could you say that again", "Thanks, that’s everything"], "You practiced picking up the phone"),
    "meet": ("Meeting people", "You can take your time here", ["Hi, I’m Daniel", "I work in design", "How do you know Maya", "It was good to meet you"], "You practiced saying hello"),
    "name": ("Your name", "The one word you can’t swap", ["Daniel", "Daniel, with a D", "Table for two, under Daniel", "Hi, Daniel speaking"], "You said your name four times"),
    "swap": ("Words you swap", "Say it in a line and it’s yours again", ["Blue, please", "Order for pickup", "Thirty of them", "Tuesday works for me"], "You reclaimed “Tuesday”"),
    "open": ("Questions", "No script. Say whatever comes", ["What did you do this weekend", "What are you good at", "Where did you grow up", "What’s annoying you lately"], "You answered without a script"),
    "onpurpose": ("On purpose", "Make it sound like yours", ["Repeat it: D-D-Daniel", "Hold it: Ssssunday", "Stop before it, then go: Pick", "Any way you like"], "You stuttered on purpose"),
    "telling": ("Telling people", "Say it plainly. No sorry", ["Give me a second, I stutter", "Keep going, I stutter but I’m listening", "Heads up, I stutter", "I stutter, and I’ll get there"], "You practiced telling someone you stutter"),
}
KINDS = [("every", "Everyday", "“For here, thanks”"), ("name", "Your name", "“It’s Daniel”"), ("swap", "Words you swap", "blue, order, Tuesday"), ("open", "Questions", "“What are you good at”"), ("onpurpose", "On purpose", "“D-D-Daniel”"), ("telling", "Telling people", "“Heads up, I stutter”")]
PLACES = [("order", "Ordering", "“Could I have that with no onions”"), ("phone", "On the phone", "“Hi, this is Daniel”"), ("meet", "Meeting people", "“How do you know Maya”"), (None, "At work", "“Can I add something”"), (None, "Shops and returns", "“I’d like to return this”"), (None, "Asking for help", "“Do you know where this is”"), (None, "Doctors", "“It started on Monday”")]


# The real bank (server/bank), so the prototype says real lines.
BANK_ = json.loads((Path(__file__).resolve().parents[2] / "server" / "bank" / "bank.json").read_text(encoding="utf-8"))


def taste(n=9):
    """A few short lines per sound and size for the prototype to say, spread through the bank."""
    def some(ls, most):
        ls = [l[1:] for l in ls if len(l) <= most]
        return [ls[(k * len(ls)) // n] for k in range(min(n, len(ls)))]
    return {s: [some(ls[0], 13), some(ls[1], 22), some(ls[2], 38)] for s, ls in BANK_.items()}


def sea_(c):
    return svg(f'<rect width="390" height="844" fill="{c["field"]}"/>' + "".join(f'<path d="{shift(EASED, dy, -30)} V900 H-40Z" fill="{c[k]}"/>' for dy, k in ((90, "d1"), (330, "d2"), (560, "d3"))) + lines([past(v, []) for v in range(200, 850, 30)], .17, fade=(170, 230)))


def hub(c, ev=lambda k: ""):
    """Where practice starts. Each tile shows the words inside it, not a picture of them."""
    s = sea_(c) + big("What do you want<br>to work on", c["on"], 40, 43, y=62, w=342)
    mini = "".join(f'<span style="position:absolute;left:{14 + n * 54}px;top:{52 + (n % 2) * 5}px;width:52px;height:52px;border-radius:{"54% 46% 50% 50%/48% 54% 46% 52%" if n % 2 else "48% 52% 46% 54%/54% 48% 52% 46%"};display:flex;align-items:center;justify-content:center;background:{c["field"] if n in (0, 2) else "rgba(14,110,126,.14)"};color:{"#fff" if n in (0, 2) else c["stoneink"]};font-family:{DISP};font-size:20px;line-height:22px;font-weight:600">{t}</span>' for n, t in enumerate(("p", "s", "m", "a", "r", "ch")))
    s += win.tile(c, 20, 170, 350, 122, f'<span style="position:absolute;left:18px;top:16px;font-size:18px;line-height:24px;font-weight:600">Sounds</span><span style="position:absolute;right:20px;top:16px;font-size:17px;line-height:24px">All 26</span>{mini}', "Sounds. Pick the ones you want", ev("practice"), True)
    for n, (k, t, say) in enumerate(KINDS):
        body = f'<span style="position:absolute;left:18px;top:14px;font-size:17px;line-height:22px;font-weight:600">{t}</span><span style="position:absolute;left:18px;top:42px;width:136px;font-family:{DISP};font-size:20px;line-height:24px;font-weight:500;letter-spacing:-.3px;color:{c["on2"]}">{say}</span>'
        s += win.tile(c, 20 + n % 2 * 181, 304 + n // 2 * 122, 169, 110, body, f"{t}: {say}", ev(k))
    return s + btn(20, 674, 350, 66, "Mix it up", c["btn"], c["btnink"], 22) + tabs(c, "Practice")


def sounds(c, on=(0, 9), size=2, ev=("",) * 5, stones=True, left=""):
    """Every sound, as many as they like, then how much to say."""
    s = deep(c, [(SOUNDS[n][2], SOUNDS[n][3], R * 1.1, R * 1.1) for n in on], (190, 250)) + orb(16, 60, "Back to Practice", "back", c["on"], GON, ev[0])
    s += f'<button {ev[4]} style="position:absolute;right:16px;top:60px;width:112px;height:44px;border-radius:22px;font-size:17px;font-weight:600;color:#fff;{win.GLASS_}">{"{{ allSays }}" if size is None else "Pick all"}</button>'
    s += big("Pick your<br>sounds", c["on"], 52, 54, y=116)
    if stones:
        s += "".join(stone(c, n, n in on) for n in range(len(SOUNDS)))
    s += at(24, 522, 342, f'<div aria-live="polite" style="font-size:18px;line-height:25px;color:#fff;text-align:center">{left}</div>')
    s += f'<div role="radiogroup" aria-label="How much to say" style="position:absolute;left:20px;top:566px;width:350px;height:56px;box-sizing:border-box;padding:4px;border-radius:28px;display:flex;{win.GLASS_}">'
    for n, t in enumerate(("Words", "Phrases", "Sentences")):
        picked = f"background:{{{{ sz{n} }}}};color:{{{{ si{n} }}}}" if size is None else (f'background:{c["stone"]};color:{c["stoneink"]}' if n == size else "color:#fff")
        s += f'<button {ev[n + 1]} role="radio" aria-checked="{"true" if n == size else "false"}" style="flex:1;height:48px;border-radius:24px;font-size:17px;font-weight:600;{picked}">{t}</button>'
    return s + "</div>" + btn(24, 676, 342, 100, "Start", c["btn"], c["btnink"], 32)


def rows(c, items, y0=212, h=70, ev=lambda n: "", add="Add your own", addev=""):
    s = ""
    for n, (a, b) in enumerate(items):
        under = f'<span style="font-size:16px;line-height:21px;color:{c["on2"]}">{b}</span>' if b else ""
        s += f'<button {ev(n)} style="position:absolute;left:20px;top:{y0+n*(h+10)}px;width:350px;height:{h}px;box-sizing:border-box;padding:0 20px;border-radius:26px;display:flex;flex-direction:column;justify-content:center;text-align:left;color:#fff;{win.GLASS_}"><span style="font-size:18px;line-height:24px;font-weight:600">{a}</span>{under}</button>'
    return s


def every(c, ev=("",) * 4):
    """By where you'd say it, because that's how people think of it."""
    s = sea_(c) + orb(16, 60, "Back to Practice", "back", c["on"], GON, ev[0]) + orb(330, 60, "Add a place", "plus", c["on"], GON)
    s += big("Everyday", c["on"], 52, 56, y=116)
    return s + rows(c, [(t, b) for _, t, b in PLACES], 196, 72, lambda n: ev[n + 1] if n < 3 else "")


def opened(c, k, ev=""):
    """One set. The lines are shown before the mic is on, so nothing is a surprise."""
    t, note, ls, _ = SETS[k]
    s = sea_(c) + orb(16, 60, "Back", "back", c["on"], GON, ev) + orb(330, 60, "Add your own line", "plus", c["on"], GON)
    s += big(t, c["on"], 46, 54, y=116) + at(24, 180, 342, f'<div style="font-size:19px;line-height:25px;color:{c["on2"]}">{note}</div>')
    return s + rows(c, [(x, "") for x in ls], 232, 74) + btn(24, 676, 342, 100, "Start", c["btn"], c["btnink"], 32)
