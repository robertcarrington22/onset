# Writes the concept board into project/. Run from this folder: python build.py
import glob
import json
import os
from kit import L, wrap
import a_rise as a
import a_flow as w
import a_tabs as t
import a_wins as win
import a_practice as pc
import a_today as td
import a_people as pp
import a_takes as tk
import a_motion as m
import re
import subprocess

import bcd as b

scr = lambda name, body, c=L: (name, wrap(name, c["bg"], c["ink"], body), 390, 844)
F = {
    "A0-Try-it": ("Tap through it", m.prototype(), 390, 844),
    "Main": scr("Today", td.today(w.W1), w.W1),
    "A2-Speak": scr("In the current", w.run(w.W1, "Bring the blue one instead"), w.W1),
    "A30-Good": scr("Praise, for the line before", w.run(w.W1, "Two tickets for tonight") + t.good(w.W1), w.W1),
    "A31-Sayings": ("Ways to say good job", wrap("Ways to say good job", w.W1["bg"], w.W1["ink"], t.sayings(w.W1), 1250, 700), 1250, 700),
    "A4-Line": scr("Last, your own words", w.run(w.W1, "Tell me about your Sunday", last=True), w.W1),
    "A3-Heard": scr("After practice", tk.takes(w.W1), w.W1),
    "A75-Heard-Hard": scr("After a hard one", tk.takes(w.W1, "You finished<br>every line", tk.HARD, "“Can I pay by card”"), w.W1),
    "A76-Today-Use": scr("Today, with a line to use", td.done(w.W1, next_=dict(what="“For here, thanks”", when="Say it for real today", do="I said it")), w.W1),
    "A14-Word": scr("One word, up close", w.word(w.W1), w.W1),
    "A16-Practice": scr("Sounds", pc.sounds(w.W1), w.W1),
    "A61-Community": scr("Community: your circle", pp.community(w.W1), w.W1),
    "A62-Voice": scr("One of the five, playing", pp.heard(w.W1), w.W1),
    "A77-Find": scr("Before you have a circle", pp.find(w.W1), w.W1),
    "A63-Table": scr("The live talk: theirs", pp.table(w.W1), w.W1),
    "A64-Floor": scr("The live talk: yours", pp.mine(w.W1), w.W1),
    "A65-Tell": scr("A note between talks", pp.tell(w.W1), w.W1),
    "A78-Send": scr("Send it or keep it", pp.share(w.W1), w.W1),
    "A79-River": scr("The other way: no people, only wins", pp.river(w.W1), w.W1),
    "A66-Groups": scr("Meeting in real life", pp.groups(w.W1), w.W1),
    "A67-Join": scr("The first time", pp.join(w.W1), w.W1),
    "A68-Report": scr("Report, block or leave", pp.heard(w.W1, more=True), w.W1),
    "A69-Dark-Community": scr("Community, dark", pp.community(w.W2), w.W2),
    "A18-Them": scr("Their turn", t.them(w.W1), w.W1),
    "A19-You": scr("Your turn", t.you(w.W1), w.W1),
    "A20-Ended": scr("After the rehearsal", t.ended(w.W1), w.W1),
    "A24-After": scr("Reward: expected, then happened", t.after(w.W1), w.W1),
    "A25-After-Hard": scr("The same reward on a hard day", t.after(w.W1, True), w.W1),
    "A26-Before": scr("Reward: your words, when needed", t.before(w.W1), w.W1),
    "A5-Easier": scr("Something easier", a.easier(w.W1), w.W1),
    "A6-Menu": scr("Change this line", w.menu(w.W1), w.W1),
    "A8-Lock": ("Lock Screen, before the call", wrap("Lock Screen", "#C5E0E2", "#10262B", a.lock()), 390, 844),
    "A13-Island": ("Dynamic Island", wrap("Dynamic Island", "#C5E0E2", "#10262B", a.island()), 390, 844),
    "A9-Home": ("Widgets", wrap("Widgets", "#C5E0E2", "#10262B", w.home()), 390, 844),
    "A12-Longest": scr("Longest line", w.run(w.W1, a.LONG, 38, 46), w.W1),
    "A10-Dark-Today": scr("Today, dark", td.today(w.W2), w.W2),
    "A27-Dark-Practice": scr("Sounds, dark", pc.sounds(w.W2), w.W2),
    "A11-Dark-Heard": scr("After practice, dark", tk.takes(w.W2), w.W2),
    "A39-Wins": scr("Progress", win.wins(w.W1), w.W1),
    "A40-Speech": scr("Speech, opened", win.score(w.W1, "Speech", *win.NOW_[0], win.PAST[0], win.SPEECH), w.W1),
    "A41-Mind": scr("Mind, opened", win.score(w.W1, "Mind", *win.NOW_[1], win.PAST[1], win.MIND, True), w.W1),
    "A42-Ask": scr("Check-in, a Speech question", win.question(w.W1, 1, 7), w.W1),
    "A43-Ask-Mind": scr("Check-in, a Mind question", win.question(w.W1, 4, 6), w.W1),
    "A44-Result": scr("Your two scores", win.result(w.W1), w.W1),
    "A45-Result-Down": scr("A harder week, said plainly", win.result(w.W1, *win.HARD_), w.W1),
    "A70-Win-Count": scr("Win count, opened", win.counted(w.W1), w.W1),
    "A71-Win-Month": scr("A month, one day touched", win.counted(w.W1, "month", win.VIEWS["picked"]), w.W1),
    "A72-Win-Six": scr("Six months, by the week", win.counted(w.W1, "6m"), w.W1),
    "A73-Win-Year": scr("A year, by the month", win.counted(w.W1, "year"), w.W1),
    "A74-Dark-Count": scr("Win count, dark", win.counted(w.W2, "3m"), w.W2),
    "A49-Little": scr("All of this week's", win.little(w.W1), w.W1),
    "A50-Add": scr("Add one yourself", win.add(w.W1), w.W1),
    "A59-Today-Done": scr("Today, after practice", td.done(w.W1), w.W1),
    "A60-Today-Line": scr("Today, the other way: line first", td.line_first(w.W1), w.W1),
    "A51-Hub": scr("Practice", pc.hub(w.W1), w.W1),
    "A52-Everyday": scr("Everyday, by where you say it", pc.every(w.W1), w.W1),
    "A53-Ordering": scr("One set, before the mic", pc.opened(w.W1, "order"), w.W1),
    "A54-Name": scr("Your name", pc.opened(w.W1, "name"), w.W1),
    "A55-Swap": scr("Words you swap", pc.opened(w.W1, "swap"), w.W1),
    "A56-Questions": scr("Questions, no script", pc.opened(w.W1, "open"), w.W1),
    "A57-On-Purpose": scr("Stuttering on purpose", pc.opened(w.W1, "onpurpose"), w.W1),
    "A58-Telling": scr("Telling people", pc.opened(w.W1, "telling"), w.W1),
    "A46-Wins-First": scr("Progress on day one", win.wins(w.W1, "Your first<br>little win", "You said eight lines out loud", (8, "lines<br>this month"), (1, "day<br>this month"), (1, ["Add your own with the plus, however small"]), ("", "Check in for your first score"), ("", "Check in for this one too")), w.W1),
    "A48-Dark-Wins": scr("Progress, dark", win.wins(w.W2), w.W2),
    "B1-Open": ("Opens on your line", wrap("Opens on your line", b.dk, b.pale, b.b1()), 390, 844),
    "B2-Speak": ("Mic on, phone on its side", wrap("Mic on", b.pale, b.dk, b.b2(), 844, 390), 844, 390),
    "B3-Heard": ("What it heard", wrap("What it heard", b.dk, b.pale, b.b3(), 844, 390), 844, 390),
    "C1-Street": scr("Home", b.c1(), b.C),
    "C2-Rehearse": ("Rehearsing a call", wrap("Rehearsing a call", b.night, "#fff", b.c2()), 390, 844),
    "C3-Windows": scr("Places", b.c3(), b.C),
    "D1-Page": scr("Today's page", b.d1(), b.DD),
    "D2-Speak": scr("Mic on", b.d2(), b.DD),
    "D3-Past": scr("Last Tuesday", b.d3(), b.DD),
}
ROWS = [
    ("A. The current", [["A0-Try-it", "Main", "A59-Today-Done", "A60-Today-Line", "A2-Speak", "A30-Good", "A4-Line", "A3-Heard", "A14-Word", "A75-Heard-Hard", "A76-Today-Use"], ["A51-Hub", "A16-Practice", "A52-Everyday", "A53-Ordering", "A54-Name", "A55-Swap", "A56-Questions", "A57-On-Purpose", "A58-Telling"], ["A61-Community", "A77-Find", "A67-Join", "A62-Voice", "A63-Table", "A64-Floor", "A65-Tell", "A78-Send", "A66-Groups", "A68-Report", "A79-River"], ["A18-Them", "A19-You", "A20-Ended"], ["A26-Before", "A24-After", "A25-After-Hard"], ["A39-Wins", "A70-Win-Count", "A71-Win-Month", "A72-Win-Six", "A73-Win-Year", "A50-Add", "A49-Little", "A42-Ask", "A43-Ask-Mind", "A44-Result", "A45-Result-Down", "A40-Speech", "A41-Mind", "A46-Wins-First", "A48-Dark-Wins"], ["A8-Lock", "A13-Island", "A9-Home", "A5-Easier", "A6-Menu", "A12-Longest"], ["A31-Sayings"], ["A10-Dark-Today", "A27-Dark-Practice", "A69-Dark-Community", "A74-Dark-Count", "A11-Dark-Heard"]]),
    ("B. Across the room", [["B1-Open", "B2-Speak", "B3-Heard"]]),
    ("C. The street", [["C1-Street", "C2-Rehearse", "C3-Windows"]]),
    ("D. The daybook", [["D1-Page", "D2-Speak", "D3-Past"]]),
]
boards, order, notes, y = {}, [], {}, 0
for r, (name, rows) in enumerate(ROWS):
    notes[f"t{r}"] = {"x": 0, "y": y - 240, "text": name, "kind": "title1", "maxW": 1330}
    for ks in rows:
        x = 0
        for k in ks:
            title, _, bw, bh = F[k]
            boards[k + ".dc.html"] = {"x": x, "y": y, "w": bw, "h": bh, "title": title, "radius": 44, **({"is_interactive": True} if k == "A0-Try-it" else {})}
            order.append(k + ".dc.html")
            x += bw + 80
        y += 964
    y += 260
os.makedirs("project", exist_ok=True)
# The still screens show the same current as the prototype: one frame of the simulation each.
open("flow.gen.cjs", "w", encoding="utf-8").write("module.exports = class {\n" + m.engine(w.W1, m.screens(), [[x, y] for _, _, x, y in t.SOUNDS]) + "\n};\n")
FLOW = json.loads(subprocess.run(["node", "still.mjs"], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
STILL = {"Main": "today", "A59-Today-Done": "today", "A5-Easier": "today", "A10-Dark-Today": "today", "A16-Practice": "practice2", "A27-Dark-Practice": "practice2", "A3-Heard": "order", "A11-Dark-Heard": "order", "A14-Word": "bring", "A61-Community": "wins", "A69-Dark-Community": "wins", "A62-Voice": "run", "A63-Table": "run", "A64-Floor": "run", "A65-Tell": "run", "A78-Send": "order", "A77-Find": "little", "A79-River": "order", "A75-Heard-Hard": "order", "A76-Today-Use": "today", "A68-Report": "run", "A67-Join": "order", "A66-Groups": "little",
         "A18-Them": "them", "A19-You": "you", "A20-Ended": "ended", "A24-After": "after", "A25-After-Hard": "after", "A26-Before": "before", 
         "A39-Wins": "wins", "A46-Wins-First": "wins", "A51-Hub": "hub", "A52-Everyday": "little", **{k: "order" for k in ("A53-Ordering", "A54-Name", "A55-Swap", "A56-Questions", "A57-On-Purpose", "A58-Telling")}, "A49-Little": "little", "A50-Add": "little", "A48-Dark-Wins": "wins", "A42-Ask": "ask", "A43-Ask-Mind": "ask", "A44-Result": "result", "A45-Result-Down": "result",
         "A2-Speak": "run", "A4-Line": "run", "A6-Menu": "run", "A12-Longest": "run", "A30-Good": "run"}


def flowing(html, name):
    html = re.sub(r'<linearGradient id="g\d+".*?</linearGradient><mask.*?</mask><g mask="[^"]*">.*?</g>', "@FLOW@", html, count=1, flags=re.S)
    html = re.sub(r'(?:<path class="drift"[^>]*/>)+', "@FLOW@" if "@FLOW@" not in html else "", html)
    assert html.count("@FLOW@") == 1, (name, html.count("@FLOW@"))
    return html.replace("@FLOW@", f'<g fill="none" stroke="#fff" stroke-linejoin="round">{FLOW[name]}</g>')


for f in glob.glob("project/*.dc.html"):
    os.remove(f)
for k, (_, html, _, _) in F.items():
    html = flowing(html, STILL[k]) if k in STILL else html
    open(f"project/{k}.dc.html", "w", encoding="utf-8", newline="\n").write(html)
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-15T22:00:00Z"}, "title": "Onset UI concepts", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": notes, "designSystems": []}, open("project/canvas.json", "w", encoding="utf-8"), indent=1)
print(len(F), "screens")
