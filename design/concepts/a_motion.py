# A. The current, moving. One body of water, one button and one tab bar stay on
# screen the whole time. Going somewhere moves them; only the words change.
#
# Motion rules:
#   - Water leads, words follow. Nothing pops, bounces or flashes.
#   - The water is one simulation (water.py). Words take about 500 ms. A tap answers at once.
#   - The edge carries meaning: a hard start makes it steep, an eased one is the long curve.
#   - The water never moves because of sound, so it can't look like it's judging. Only
#     the voice line does (voice.py), and it copies, it doesn't grade. Praise waits for
#     a tap: a ripple off the button, then a line.
#   - Reduce Motion turns all of it off and every screen still reads the same.
import json
import re
from kit import *
from a_flow import *
from a_tabs import *
from praise import BANK
from voice import voice, JS
import a_wins as win
import a_practice as pc
import a_today as td
import a_people as pp
import a_takes as tk
from water import engine
import a_rise as a

KEYS = ("s2", "s1", "field", "d1", "d2", "d3")
at_level = lambda y: [y - 34, y - 15, y, y + 150, y + 300, y + 620]
DEEP, GONE = [-320, -300, -280, 90, 330, 560], [900] * 6
# screen: water levels, button (top, height, text size, label, where it goes), tab
S = {
    "today": (td.LEVELS, (446, 66, 22, "Start", "start"), 0),
    "practice": (DEEP, (676, 100, 32, "Start", "start"), None),
    "hub": (DEEP, (674, 66, 22, "Mix it up", "start"), 1),
    "every": (DEEP, None, None),
    **{k: (DEEP, (676, 100, 32, "Start", "start"), None) for k in pc.SETS},
    "comm": (DEEP, (674, 66, 22, "Tell them something", "sayit"), 2),
    "join": (DEEP, (676, 100, 26, "I’m 18 or over, join", "comm"), None),
    "heard": (DEEP, None, None),
    "say": (DEEP, (676, 100, 32, "Done", "share"), None),
    "share": (DEEP, (620, 100, 32, "Send it", "shared"), None),
    "groups": (DEEP, None, None),
    "run": (DEEP, (676, 100, 32, "Next", "next"), None),
    "takes": (DEEP, (676, 100, 32, "Done", "finish"), None),
    "done": (td.LEVELS, None, 0),
    "find": (DEEP, None, 2),
    "table": (DEEP, (676, 100, 32, "I’ll go next", "mine"), None),
    "mine": (DEEP, (676, 100, 32, "Pass it on", "passed"), None),
    "bring": (at_level(262), (676, 100, 32, "Say it again", "redo"), None),
    "them": (at_level(470), (676, 100, 36, "Talk", "reply"), None),
    "you": (DEEP, (676, 100, 32, "Done", "ended"), None),
    "ended": (DEEP, (620, 100, 32, "Now the real one", "before"), None),
    "before": (at_level(250), (620, 100, 32, "I called", "after"), None),
    "after": (at_level(262), (676, 100, 32, "Keep it", "wins"), None),
    "wins": (DEEP, (674, 66, 22, "Check in", "checkin"), 3),
    "little": (DEEP, None, None),
    "count": (DEEP, None, None),
    "add": (DEEP, None, None),
    "vox": (DEEP, None, None),
    "mind": (win.ALLMIND, None, None),
    "ask": (win.HOLD(win.ask_y(5)), (676, 100, 32, "Next", "answer"), None),
    "result": (win.RESULT, (676, 100, 32, "Done", "wins"), None),
}
RISE = {"today": td.RISE_, "done": td.RISE_, "result": win.SPAN, "ask": 0}
LABELS = ["Start", "Next", "Done", "Say it again", "Talk", "Now the real one", "I called", "Keep it", "Check in", "Mix it up", "Tell them something", "I’m 18 or over, join", "Send it", "I’ll go next", "Pass it on"]


# Where the streaks may show (they fade in between the two heights, clear of the words),
# the button they part round, and the stream's source, spread and starting x.
OVAL = (195, 726, 171, 50)
CLEAR = {"today": (560, 640), **{k: (180, 240) for k in ("hub", "every", *pc.SETS)}, "practice": (200, 260), **{k: (180, 240) for k in ("comm", "join", "share", "groups", "find", "takes")}, "done": (560, 640), "table": (650, 705), "mine": (650, 705), "heard": (650, 705), "say": (650, 705), "progress": (900, 960), "run": (650, 705), "river": (218, 290), "bring": (570, 640), "two": (570, 640), "feel": (742, 800),
         "widened": (900, 960), "them": (630, 700), "you": (410, 500), "ended": (230, 330), "before": (560, 640), "after": (620, 690), "proof": (680, 750), "holding": (540, 620), "count": (780, 830), "wins": (180, 240), "little": (180, 240), "add": (180, 240), "vox": (700, 780), "mind": (700, 780), "ask": (600, 670), "result": (650, 710)}
ROCK = {**{k: OVAL for k in pc.SETS}, **{k: OVAL for k in ("join", "heard", "say", "takes", "table", "mine")}, "share": (195, 670, 171, 50), "comm": (195, 707, 175, 33), "hub": (195, 707, 175, 33), "practice": OVAL, "today": (195, 479, 161, 33), "run": OVAL, "bring": OVAL, "two": OVAL, "them": OVAL, "you": OVAL, "after": OVAL, "ask": OVAL, "result": OVAL, "wins": (195, 707, 175, 33), "ended": (195, 692, 180, 90), "before": (195, 700, 176, 92)}
STREAM = {"widened": (8, 104, 345, 360), "progress": (112, 110, 430, 520)}


def screens():
    out = {}
    for k, v in S.items():
        out[k] = {"w": v[0], "clear": CLEAR[k], "rock": ROCK.get(k), "stream": STREAM.get(k), "steep": .184 if k in ("bring", "two") else 0, "chart": k == "holding", "rise": RISE.get(k, 180)}
    return out


def sea():
    return '<canvas ref="{{ cv }}" aria-hidden="true" width="780" height="1688" style="position:absolute;left:0;top:0;width:390px;height:844px"></canvas>'


def bare(c, html):
    """A screen's words and buttons without its drawn water. The canvas is the water."""
    for k in KEYS + ("stone",):
        html = re.sub(r'<(?:path|rect)[^>]*fill="' + c[k] + r'"[^>]*/>', "", html)
    html = re.sub(r'<path class="drift"[^>]*/>', "", html)
    html = re.sub(r'<linearGradient id="g\d+".*?</linearGradient><mask.*?</mask><g mask="[^"]*"></g>', "", html, flags=re.S)
    html = re.sub(r'<svg (?:role="img" aria-label="[^"]*"|aria-hidden="true") style="position:absolute;left:0;top:0;"[^>]*>(?:<g class="grow"></g>)?</svg>', "", html)
    html = html.replace("<svg ", '<svg class="lines" ', 1) if html.lstrip().startswith("<svg") else html
    i = html.find('<div style="position:absolute;left:21px;top:761px')
    return html[:i] if i > 0 else html


def drop(html, label):
    out, n = re.subn(r"<button (?:(?!<button).)*?>" + label + "</button>", "", html, flags=re.S)
    assert n == 1, (label, n)
    return out


def flow_in(html, base=180):
    """The heading arrives a word at a time, carried in from the right."""
    def words(m):
        n, parts = 0, []
        for w in re.split(r"(<br>| )", m[2]):
            if w in ("<br>", " ", ""):
                parts.append(w)
            else:
                parts.append(f'<span class="word" style="animation-delay:{base+n*65}ms">{w}</span>')
                n += 1
        return m[1] + "".join(parts) + "</h1>"
    return re.sub(r"(<h1[^>]*>)(.*?)</h1>", words, html, count=1, flags=re.S)


def prototype():
    c = W1
    ev = lambda n: 'onClick="{{ ' + n + ' }}"'

    def show(flag, body, first="false"):
        return f'<sc-if value="{{{{ {flag} }}}}" hint-placeholder-val="{{{{ {first} }}}}">{body}</sc-if>'

    late = ("bring", "two", "them", "before", "after")  # the water has to fall before dark words can land

    def page(name, html, label=None):
        html = bare(c, html)
        html = flow_in(drop(html, label) if label else html, 340 if name in late else 180)
        html = f'<div class="wait">{html}</div>' if name in late else html
        return show("is" + name.capitalize(), html, "true" if name == "today" else "false")

    pages = page("today", td.today(c, "", ev("easy"), head="{{todayHead}}", more=(ev("addwin"), ev("call"))), "Start")
    pages += page("practice", pc.sounds(c, size=None, ev=(ev("hub"), ev("size0"), ev("size1"), ev("size2"), ev("pickAll")), stones=False, left="{{ leftSays }}"), "Start")
    pages += page("hub", pc.hub(c, ev), "Mix it up") + page("every", pc.every(c, (ev("hub"), ev("order"), ev("phone"), ev("meet"))))
    for k in pc.SETS:
        pages += page(k, pc.opened(c, k, ev("every" if k in ("order", "phone", "meet") else "hub")), "Start")
    for n in range(len(SOUNDS)):
        pages += show(f"on{n}", stone(c, n, True, ev(f"pick{n}") + ' class="settle"')) + show(f"off{n}", stone(c, n, False, ev(f"pick{n}") + ' class="settle"'))
    pages += page("comm", pp.community(c, evs=tuple(ev(k) for k in ("hear0", "hear1", "hear2", "hear3", "sayit", "goTalk")) + ("",), going="{{ going }}", skins=tuple(f"background:{{{{ pb{n} }}}};color:{{{{ pc{n} }}}}" for n in range(5))), "Tell them something")
    pages += page("find", pp.find(c, (ev("join"), ev("join"), ev("join"), ev("groups"))))
    pages += page("join", pp.join(c, ev("find")), "I’m 18 or over, join") + page("groups", pp.groups(c, ev("people"))) + page("table", pp.table(c, (ev("comm"), "")), "I’ll go next")
    for n, (who, *_) in enumerate(pp.PEOPLE[:4]):
        pages += show(f"heard{n}", flow_in(bare(c, pp.heard(c, who, (ev("comm"), ev("dots"), ev("comm"), ev("sayit")), k=n)), 180))
        pages += show(f"dots{n}", f'<div class="soft">{pp.menu(c, who, ev("comm"))}</div>')
    pages += page("share", pp.share(c, (ev("comm"), ev("comm"))), "Send it")
    pages += page("takes", tk.takes(c, "{{takesHead}}", [(f"{{{{ t{n} }}}}", f"{{{{ note{n} }}}}", m) for n, (_, _, m) in enumerate(tk.TAKES)], "{{ useLine }}", "{{ useSays }}", tuple(ev(f"take{n}") for n in range(4)) + (ev("useIt"),)), "Done")
    pages += page("done", td.done(c, "{{doneHead}}", [("{{ latest }}", "{{ latestFrom }}"), ("{{ winA }}", "{{ fromA }}"), ("{{ winB }}", "{{ fromB }}")], dict(what="{{ nextWhat }}", when="{{ nextWhen }}", do="{{ nextDo }}"), (ev("start"), ev("addwin"), ev("nextGo"))))
    pages += page("bring", word(c, "{{wO}}", "{{ subO }}", ev2=ev("takes")).replace('fill="none" stroke="#FFFFFF" stroke-width="3"', 'class="draw" pathLength="1" fill="none" stroke="#FFFFFF" stroke-width="3"'), "Say it again")
    pages += page("ended", ended(c, "", ev("home")), "Now the real one")
    pages += page("before", before(c, "", ev("call")), "I called") + page("after", after(c), "Keep it")
    pages += page("wins", win.wins(c, "{{winsHead}}", "{{ latest }}", count=("{{ winCount }}", ["{{ winA }}", "{{ winB }}"]), speech=("{{ speech }}", "{{ speechUp }}"), mind=("{{ mindful }}", "{{ mindUp }}"), past_=(("{{ sD }}", "{{ sY }}"), ("{{ mD }}", "{{ mY }}")), evs=(ev("addwin"), ev("little"), ev("little"), ev("count"), ev("vox"), ev("mind"), "")), "Check in")
    pages += page("little", win.little(c, [("{{ latest }}", "Today")] + win.WEEK[1:], ev("littleBack"), ev("addwin")))
    pages += page("count", win.counted(c, live=True, ev=tuple(ev(f"range{k}") for k in range(6)) + (ev("wins"), ev("addwin"), ev("little")), recent=[("{{ latest }}", "Today"), ("{{ winA }}", "{{ whenA }}"), ("{{ winB }}", "Yesterday")]))
    pages += page("add", win.add(c, tuple(ev(f"won{n}") for n in range(8)) + (ev("wins"),)))
    pages += page("vox", win.score(c, "Speech", "{{speech}}", "{{ speechWhy }}", ("{{ sDD }}", "{{ sYY }}"), win.SPEECH, ev=ev("wins"))) + page("mind", win.score(c, "Mind", "{{mindful}}", "{{ mindWhy }}", ("{{ mDD }}", "{{ mYY }}"), win.MIND, True, ev=ev("wins")))
    for n in range(8):
        pages += show(f"ask{n}", flow_in(win.question(c, n, live=True), 120))
    pages += page("result", win.result(c, ("{{ speech }}", "{{ speechWhy }}"), ("{{ mindful }}", "{{ mindWhy }}"), True), "Done")
    pages = f'<div style="opacity:{{{{ pageOp }}}};transition:opacity 170ms linear">{pages}</div>'

    mic = at(24, 60, 240, f'<div role="status" style="display:flex;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{c["on"]}">{ic("mic", 24, 2)}Mic on</div>')
    # the run: the mic, the button and the water hold still while lines pass through
    run_ = show("isRun", bare(c, deep(c, [BTN], RUNFADE)) + voice(ref='ref="{{ voice }}"') + f'<div class="soft">{mic}{orb(322, 60, "Stop here", "x", c["on"], GON, ev("stop"))}</div>')
    LN = {"mix": ["Bring the blue one instead", "Pick a table by the window", "Two tickets for tonight", "Tell me about your Sunday"], **{k: v[2] for k, v in pc.SETS.items()}}
    run_ += show("isSay", bare(c, deep(c, [BTN], RUNFADE)) + voice(ref='ref="{{ voice }}"') + f'<div class="soft">{mic}{orb(322, 60, "Stop here", "x", c["on"], GON, ev("comm"))}</div>' + flow_in(big(pp.TELL, c["on"], 50, 54)))
    run_ += show("isMine", flow_in(bare(c, pp.mine(c).replace(btn(24, 676, 342, 100, "Pass it on", c["btn"], c["btnink"], 32), "").replace(voice(), "@V@"))).replace("@V@", voice(ref='ref="{{ voice }}"')))
    ls = "".join(show(f"{k}x{n}", flow_in(big(t, c["on"]))) for k, v in LN.items() for n, t in enumerate(v))
    ls += "".join(show(f"pk{n}", flow_in(big(" ".join(f"{{{{l{n}w{k}}}}}" for k in range(9)), c["on"]))) for n in range(4))
    run_ = f'<div style="opacity:{{{{ runOp }}}};transition:opacity 170ms linear">{run_}<div style="opacity:{{{{ lineOp }}}};transform:{{{{ lineX }}}};transition:{{{{ lineT }}}}">{ls}</div>{show("praised", good(c, "{{ said }}", "quiet"))}</div>'
    # the call: their question stays put, and the water rises round it when it's your turn
    ask = show("isAsk", flow_in(big(ASK, "{{ askCol }}", 50, 55)).replace("<h1 style=\"", '<h1 style="transition:color 420ms linear;'))
    ask += show("isThem", f'<div class="soft">{orb(16, 60, "Leave the call", "x", c["ink"], GL(c), ev("home"))}{orb(330, 60, "Hear it again", "spk", c["ink"], GL(c))}</div>')
    ask += show("isYou", bare(c, deep(c, [BTN], (410, 500))) + f'<div class="soft">{mic}{orb(322, 60, "Stop here", "x", c["on"], GON, ev("home"))}</div>')
    ask = f'<div style="opacity:{{{{ askOp }}}};transition:opacity 170ms linear">{ask}</div>'

    labels = "".join(show(f"lab{n}", f'<span class="soft">{t}</span>', "true" if n == 0 else "false") for n, t in enumerate(LABELS))
    one = f'<button {ev("primary")} style="position:absolute;left:{{{{ bL }}}};top:{{{{ bTop }}}};width:{{{{ bW }}}};height:{{{{ bH }}}};border-radius:60px;background:{c["btn"]};color:{c["btnink"]};font-size:{{{{ bFs }}}};font-weight:600;opacity:{{{{ bOp }}}};visibility:{{{{ bVis }}}};transition:left 620ms cubic-bezier(.3,.75,.2,1),width 620ms cubic-bezier(.3,.75,.2,1),top 620ms cubic-bezier(.3,.75,.2,1),height 620ms cubic-bezier(.3,.75,.2,1),font-size 620ms cubic-bezier(.3,.75,.2,1),opacity 260ms linear,visibility 260ms">{labels}</button>'
    names = [("Today", "today", "home"), ("Practice", "wave", "hub"), ("Community", "people", "people"), ("Progress", "bars", "wins")]
    tb = "".join(f'<button {ev(h)} style="position:relative;flex:1;height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:11px;line-height:13px;font-weight:600;color:{{{{ t{n} }}}};transition:color 300ms linear">{ic(d)}{t}</button>' for n, (t, d, h) in enumerate(names))
    bar = f'<div style="position:absolute;left:21px;top:761px;width:348px;height:62px;box-sizing:border-box;padding:4px;border-radius:31px;display:flex;opacity:{{{{ barOp }}}};visibility:{{{{ barVis }}}};transform:{{{{ barY }}}};transition:opacity 260ms linear,visibility 260ms,transform 520ms cubic-bezier(.3,.75,.2,1);{glass("rgba(255,255,255,.86)", .9)}"><div style="position:absolute;left:4px;top:4px;width:85px;height:54px;border-radius:27px;background:rgba(16,38,43,.09);transform:{{{{ pill }}}};transition:transform 520ms cubic-bezier(.3,.75,.2,1)"></div>{tb}</div>'
    sheet = a.easier(c, ev("home"), False).replace('<div style="position:absolute;inset:0', '<div class="soft" style="position:absolute;inset:0', 1).replace('<div role="dialog"', '<div class="sheet" role="dialog"', 1)
    drag = show("isAsking", win.handle(c, live=True) + orb(322, 60, "Stop the check-in", "x", c["ink"], GL(c), ev("wins")) + win.skip(c, ev("skipAsk")))
    body = sea() + pages + run_ + ask + drag + one + bar + show("isEasy", sheet)

    js = lambda v: repr(v).replace("None", "null").replace("(", "[").replace(")", "]")
    table = "{" + ", ".join(f"{k}: {js(list(v))}" for k, v in S.items()) + "}"
    bank = repr([BANK[0][1], BANK[1][1], BANK[3][1]])
    import re as _re
    firsts = {k: [_re.sub(r"[^\w’-]", "", v[n].split(": ")[-1].split()[0]) for n in (0, 1, 2)] for k, v in LN.items()}
    leaves = {k: v[3] for k, v in pc.SETS.items()} | {"mix": "You went back for a word", "pick": "You practiced your sounds"}
    state = f"""S = {table};
state = {{ at: 'today', to: 'today', i: 0, ni: 0, out: false, easy: false, word: 0, again: false, redid: false, runs: 0, held: 5, done: false, added: 0, set: 'mix', size: 2, round: -1, range: 0, bar: null, grown: true, from: 'wins', joined: false, dots: false, ears: [], there: false, mine: false, use: '', practiced: false, feed: ['You went back for “pick”', 'You asked a question at work'], latest: 'You said “blue” at the counter', seen: {json.dumps(win.SEEN)}, touched: false, draft: [], on: {json.dumps([k in (0, 9) for k in range(len(SOUNDS))])} }};
TASTE = {json.dumps(pc.taste(), ensure_ascii=False)}; LINES = {json.dumps(LN, ensure_ascii=False)}; ALL = {json.dumps(ALL)};
DAILY = {json.dumps(win.DAYS_)};
BANK = {bank}; FIRST = {firsts}; LEAVES = {leaves};
go(to, i = 0, more = {{}}) {{
  this.setState({{ to, ni: i, out: true, easy: false }});
  clearTimeout(this.move);  // a new tap mid-move takes over
  this.move = setTimeout(() => this.setState({{ at: to, i, out: false, again: false, ...more }}), 180);
}}
// Dragging the water answers the question. It follows the finger, then settles.
holdTo(e) {{
  const box = e.currentTarget.getBoundingClientRect(), y = (e.clientY - box.top) * 366 / box.height + 300;
  const held = Math.max(0, Math.min(10, (566 - y) / 23)); this.setState({{ held, touched: true }}); if (this.sea) this.sea.stand(566 - held * 23);
}}
win(n) {{
  const latest = {win.DONE}[n]; this.go('wins', 0, {{ added: this.state.added + 1, latest, feed: [this.state.latest, ...this.state.feed] }}); if (this.sea) this.sea.ring(195, 120, 120, 40, .5);
}}
answer(skip) {{
  const {{ i, held, touched, seen }} = this.state; if (!skip && !touched) return;
  const draft = [...this.state.draft.slice(0, i), skip ? null : Math.round(held)], clear = {{ held: 5, touched: false, draft }};
  if (i < 7) {{ this.go('ask', i + 1, clear); if (this.sea) this.sea.stand(566 - 5 * 23); }}
  else {{ this.setState({{ seen: [...seen, draft] }}); this.go('result', 0, clear); }}
}}
{win.JS}
daily() {{ return {{ ...this.DAILY, '{win.TODAY_}': this.DAILY['{win.TODAY_}'] + this.state.added }}; }}
// A new stretch of time: the bars drop and grow back, so it reads as a new graph.
stretch(k) {{ this.setState({{ range: k, bar: null, grown: false }}); clearTimeout(this.growing); this.growing = setTimeout(() => this.setState({{ grown: true }}), 40); }}
point(e) {{ const box = e.currentTarget.getBoundingClientRect(); this.setState({{ bar: this.winsOf.winNear(this.daily(), '{win.TODAY_}', this.winsOf.RANGES[this.state.range], (e.clientX - box.left) * 312 / box.width) }}); }}
pick(n) {{ this.setState({{ on: this.state.on.map((v, k) => (k === n ? !v : v)) }}); }}
{JS}
""" + engine(c, screens(), [[x, y] for _, _, x, y in SOUNDS])
    plain = [k for k in S if k not in ("run", "say", "heard", "mine")]
    flags = ", ".join(f"is{p.capitalize()}: at === '{p}'" for p in plain)
    sounds = ", ".join(f"on{n}: at === 'practice' && on[{n}], off{n}: at === 'practice' && !on[{n}], pick{n}: () => this.pick({n})" for n in range(len(SOUNDS)))
    script = f"""const {{ at, to, i, ni, out, easy, word, on, again, redid, runs, held, touched, seen, feed, joined, dots, ears, there, use, mine, added, latest, set }} = this.state;
const mine_ = this.ALL.filter((_, k) => on[k]), size = this.state.size, round_ = this.state.round;
const picked = [0, 1, 2, 3].map((n) => {{ const s = mine_[(n + round_ * 4) % Math.max(1, mine_.length)]; if (!s) return ''; const ls = this.TASTE[s][size]; return ls[(round_ * 4 + Math.floor(n / Math.max(1, mine_.length)) + n) % ls.length]; }});
const head = (n) => (picked[n] || '').split(' ')[0].replace(/[^\\w’-]/g, '');
const [wA, wC, wB] = set === 'pick' ? [head(0), head(1), head(2)] : this.FIRST[set];
const all = seen.map((one, k) => this.check.checkIn(one, seen.slice(0, k))), now = all[all.length - 1];
const past = (h) => all.map((r) => r[h].score).filter((v) => v !== null).slice(-6);
const [s1, m1, s2, m2] = [[past('speech'), 74, 46, 6], [past('mind'), 74, 46, 6], [past('speech'), 342, 96, 8], [past('mind'), 342, 96, 8]].map((p) => this.curve(...p));
const lit = (n) => (n === 4 ? mine : [1, 0, 1, 0][n] && !ears.includes(n));
const said_ = set === 'pick' ? picked : this.LINES[set], firsts = set === 'pick' ? [0, 1, 2, 3].map(head) : this.LINES[set].map((t) => t.split(': ').pop().split(' ')[0].replace(/[^\\w’-]/g, ''));
const range = this.state.range, wv = (r, b) => this.winsOf.winView(this.daily(), '{win.TODAY_}', r, b), cv_ = wv(this.winsOf.RANGES[range], this.state.bar);
const turn = (list, n) => list[n % list.length];
const quiet = runs % 4 === 3;
const [, b, tab] = this.S[to];
const ask = (p) => p === 'them' || p === 'you';
const line = (n) => at === 'run' && i === n;
const go = (p) => () => this.go(p);
const label = b && (to === 'run' && ni === 3 ? 'Done' : b[3]);
const lab = (t) => label === t;
const away = (group) => (out && !(group(at) && group(to)) ? 0 : 1);
const btn = b || [676, 100, 32];
const moves = {{
  start: () => at === 'practice' && !mine_.length ? null : this.go('run', 0, {{ redid: false, set: at === 'practice' ? 'pick' : at in this.LEAVES ? at : at === 'today' ? 'order' : 'mix', round: at === 'practice' ? round_ + 1 : round_ }}), finish: () => this.go('done', 0, {{ practiced: true, redid: false, runs: runs + 1, added: added + 1, latest: this.LEAVES[set], feed: [latest, ...feed] }}), reply: go('you'), answer: () => this.answer(), mine: go('mine'), passed: () => this.go('comm', 0, {{ added: added + 1, latest: 'You talked with your circle', feed: [latest, ...feed] }}), sayit: go('say'), share: go('share'), comm: () => this.go('comm', 0, {{ joined: true }}), shared: () => this.go('comm', 0, {{ mine: true, added: added + 1, latest: 'You told your circle something', feed: [latest, ...feed] }}), checkin: () => this.go('ask', 0, {{ held: 5, touched: false, draft: [] }}), wins: go('wins'), ended: go('ended'), before: go('before'), after: go('after'),
  next: () => (again ? this.go('takes', 0, {{ redid: true }}) : i < 3 ? this.go('run', i + 1) : this.go('takes')),
  redo: () => this.go('run', word, {{ again: true }}),
}};
return {{
cv: this.cv, voice: this.voice, ...moves, primary: () => !out && b && moves[b[4]](),
{flags}, isRun: at === 'run', isAsk: ask(at), isEasy: easy,
{", ".join(f"{k}x{n}: line({n}) && set === {k!r}" for k in LN for n in range(4))},
wA, wB, sz0: this.state.size === 0 ? '#E9F0EE' : 'transparent', sz1: this.state.size === 1 ? '#E9F0EE' : 'transparent', sz2: this.state.size === 2 ? '#E9F0EE' : 'transparent', si0: this.state.size === 0 ? '#10262B' : '#fff', si1: this.state.size === 1 ? '#10262B' : '#fff', si2: this.state.size === 2 ? '#10262B' : '#fff', size0: () => this.setState({{ size: 0 }}), size1: () => this.setState({{ size: 1 }}), size2: () => this.setState({{ size: 2 }}),
hub: go('hub'), every: go('every'), {", ".join(f"{k}: go({k!r})" for k in pc.SETS)},
praised: line(2) && !again, said: quiet ? '' : turn(this.BANK[0], runs).replace('{{w}}', wC), praise: (redid ? turn(this.BANK[2], runs) : turn(this.BANK[1], runs)).replace('{{w}}', redid && word ? wB : wA),
{sounds},
pageOp: out ? 0 : 1, runOp: away((p) => p === 'run' || p === 'say' || p === 'mine'), askOp: away(ask), askCol: to === 'you' ? '#FFFFFF' : '{c["ink"]}',
lineOp: out ? 0 : 1, lineX: out ? 'translateX(-18px)' : 'none', lineT: out ? 'opacity 170ms linear, transform 180ms ease-in' : 'none',
bL: (to === 'today' ? 34 : ['hub', 'wins', 'comm'].includes(to) ? 20 : 24) + 'px', bW: (to === 'today' ? 322 : ['hub', 'wins', 'comm'].includes(to) ? 350 : 342) + 'px', bTop: btn[0] + 'px', bH: btn[1] + 'px', bFs: btn[2] + 'px', bOp: !b ? 0 : to === 'ask' && !touched ? .5 : 1, bVis: b ? 'visible' : 'hidden',
{", ".join(f"lab{n}: lab({t!r})" for n, t in enumerate(LABELS))},
barOp: tab === null ? 0 : 1, barVis: tab === null ? 'hidden' : 'visible', barY: tab === null ? 'translateY(26px)' : 'none', pill: 'translateX(' + (tab || 0) * 85 + 'px)',
{", ".join(f"t{n}: tab === {n} ? '{c['tint']}' : '{c['ink']}'" for n in range(4))},
stop: go('takes'), takes: go('takes'), {", ".join(f"take{n}: () => this.go('bring', 0, {{{{ word: {n} }}}})".replace("{{", "{").replace("}}", "}") for n in range(4))},
takesHead: redid ? 'You went back for ' + firsts[word] : 'You eased into three of four starts', {", ".join(f"t{n}: said_[{n}], note{n}: {'`Stuck on ${firsts[1]}, then finished it`' if n == 1 else '`Eased into ${firsts[' + str(n) + ']}`'}" for n in range(4))},
wO: firsts[word], subO: word === 1 ? 'It stuck here, and you finished' : 'You eased in here', useLine: '“' + said_[2] + '”', useSays: use ? 'On Today' : 'Use it today', useIt: () => this.setState({{ use: use ? '' : said_[2] }}),
doneHead: ['One little win', 'Two little wins', 'Three little wins', 'Four little wins', 'Five little wins', 'Six little wins'][Math.min(5, added + 1)] + ' today', latestFrom: 'Today', fromA: added > 1 ? 'Today' : 'Earlier today', fromB: added > 1 ? 'Earlier today' : 'Yesterday',
nextWhat: use ? '“' + use + '”' : 'Call the dentist', nextWhen: use ? 'Say it for real today' : 'Tomorrow', nextDo: use ? 'I said it' : 'Rehearse', nextGo: () => {{ if (!use) return this.go('them'); this.setState({{ use: '', added: added + 1, latest: 'You said “' + use + '” for real', feed: [latest, ...feed] }}); if (this.sea) this.sea.ring(195, 348, 170, 40, .5); }},
find: go('find'), join: go('join'), goTalk: () => (there ? this.go('table') : this.setState({{ there: true }})), going: there ? 'Join in' : 'I’ll be there',
{", ".join(f"hear{n}: () => this.go('heard', {n}, {{{{ ears: [...ears, {n}] }}}})".replace("{{", "{").replace("}}", "}") for n in range(4))}, {", ".join(f"pn{n}: lit({n}) ? ', something new' : ''" for n in range(5))}, {", ".join(f"pb{n}: lit({n}) ? '{c['stone']}' : '{c['d3']}', pc{n}: lit({n}) ? '{c['stoneink']}' : '#fff'" for n in range(5))}, isMine: at === 'mine',
home: () => this.go(this.state.practiced ? 'done' : 'today'), easy: () => this.setState({{ easy: true }}), practice: go('practice'), people: go(this.state.joined ? 'comm' : 'find'), comm: () => this.go('comm', 0, {{ joined: true, dots: false }}), groups: go('groups'), dots: () => this.setState({{ dots: !this.state.dots }}),
{", ".join(f"heard{n}: at === 'heard' && i === {n}, dots{n}: at === 'heard' && i === {n} && dots && !out" for n in range(4))},
isSay: at === 'say',
 call: go('them'), vox: go('vox'), mind: go('mind'),
skipAsk: () => this.answer(true), nudge: (e) => {{ const d = {{ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }}[e.key]; if (!d) return; e.preventDefault(); const to = Math.max(0, Math.min(10, Math.round(held) + d)); this.setState({{ held: to, touched: true }}); if (this.sea) this.sea.stand(566 - to * 23); }},
grab: (e) => {{ e.currentTarget.setPointerCapture(e.pointerId); this.holding = true; this.holdTo(e); }}, drag: (e) => this.holding && this.holdTo(e), letGo: () => {{ this.holding = false; }},
isAsking: at === 'ask', askTop: 566 - held * 23 + 'px', askSays: touched ? Math.round(held) : 'Drag the water', askSize: touched ? '64px' : '30px', {", ".join(f"ask{n}: at === 'ask' && i === {n}" for n in range(8))},
pickAll: () => this.setState({{ on: on.map(() => !on.every(Boolean)) }}), allSays: on.every(Boolean) ? 'Clear all' : 'Pick all', leftSays: mine_.length ? '' : 'Pick at least one',
{", ".join(f"pk{n}: line({n}) && set === 'pick'" for n in range(4))}, {", ".join(f"l{n}w{k}: (picked[{n}] || '').split(' ')[{k}] || ''" for n in range(4) for k in range(9))},
winCount: wv('all').total, cN: cv_.n.toLocaleString('en-US'), cSays: cv_.says, cRest: cv_.rest, cLit: cv_.lit, cRead: cv_.read, cTop: cv_.top, cMid: cv_.top / 2,
cGrow: this.state.grown ? 'scaleY(1)' : 'scaleY(0)', cMove: this.state.grown ? 'transform 620ms cubic-bezier(.22,.8,.3,1)' : 'none',
{", ".join(f"rb{k}: range === {k} ? '{c['stone']}' : 'transparent', ri{k}: range === {k} ? '{c['stoneink']}' : '#fff', rc{k}: range === {k} ? 'true' : 'false', range{k}: () => this.stretch({k})" for k in range(6))},
{", ".join(f"lx{k}: (cv_.labels[{k}] ? 24 + cv_.labels[{k}][0] : -60) + 'px', lt{k}: cv_.labels[{k}] ? cv_.labels[{k}][1] : ''" for k in range(12))},
cTouch: (e) => {{ this.sliding = true; this.point(e); }}, cSlide: (e) => this.sliding && this.point(e), cLift: () => {{ this.sliding = false; }},
cKey: (e) => {{ const d = {{ ArrowLeft: -1, ArrowRight: 1 }}[e.key]; if (!d) return; e.preventDefault(); const had = this.winsOf.winView(this.daily(), '{win.TODAY_}', this.winsOf.RANGES[range]).read; if (!had) return; this.setState({{ bar: this.winsOf.winNear(this.daily(), '{win.TODAY_}', this.winsOf.RANGES[range], (((this.state.bar ?? 99) + .5 + d * 1.1)) * 312 / {{ 0: 7, 1: 30, 2: 13, 3: 26 }}[range] || 0) }}); }},
count: () => {{ this.go('count', 0, {{ range: 0, bar: null, grown: false, from: 'count' }}); setTimeout(() => this.setState({{ grown: true }}), 420); }}, littleBack: () => (this.state.from === 'count' ? this.go('count') : this.go('wins')),
whenA: added ? 'Today' : 'Today', winA: feed[0], winB: feed[1],
little: go('little'), addwin: go('add'), latest, todayHead: added ? latest : 'Yesterday you went back for “pick”', winsHead: ['Six', 'Seven', 'Eight', 'Nine', 'Ten'][Math.min(4, added)] + ' little wins this week',
{", ".join(f"won{n}: () => this.win({n})" for n in range(8))}, speechUp: now.speech.says.split('.')[0], mindUp: now.mind.says.split('.')[0],
speech: now.speech.score ?? '', mindful: now.mind.score ?? '', speechWhy: now.speech.says, mindWhy: now.mind.says,
sD: s1[0], sY: s1[1], mD: m1[0], mY: m1[1], sDD: s2[0], sYY: s2[1], mDD: m2[0], mYY: m2[1],
}};"""
    ease = "cubic-bezier(.22,.8,.3,1)"
    css = (".lines{animation:show 900ms linear 260ms both}.soft{animation:show 420ms linear 160ms both}.late{animation-delay:640ms}.later{animation-delay:1750ms}.wait{animation:show 360ms linear 300ms both}@keyframes show{from{opacity:0}to{opacity:1}}"
           f".word{{display:inline-block;animation:word 620ms {ease} both}}@keyframes word{{from{{opacity:0;transform:translateX(22px)}}to{{opacity:1;transform:none}}}}"
           f".settle{{transform-box:fill-box;transform-origin:center;animation:settle 760ms {ease} 120ms both}}@keyframes settle{{from{{opacity:0;transform:translateY(12px) scale(.95)}}to{{opacity:1;transform:none}}}}"
           f".draw{{stroke-dasharray:1;animation:draw 1300ms {ease} 700ms both}}@keyframes draw{{from{{stroke-dashoffset:1}}to{{stroke-dashoffset:0}}}}"
           f".sheet{{animation:sheet 520ms {ease} both}}@keyframes sheet{{from{{transform:translateY(350px)}}to{{transform:none}}}}"
           ".enter{animation:enter 900ms cubic-bezier(.22,.8,.3,1) 320ms both}@keyframes enter{from{opacity:0;clip-path:inset(0 0 0 100%)}to{opacity:1;clip-path:inset(0)}}"
           ".quiet{animation:quiet 4200ms ease-in-out 700ms both}@keyframes quiet{0%,100%{opacity:0}18%,76%{opacity:1}}"
           "@media (prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}")
    return wrap("Tap through it", c["bg"], c["ink"], body, script=script, state=state, extra=css)
