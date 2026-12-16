# B. Across the room, C. The street, D. The daybook.
from kit import *

# ---------- B. Across the room: the line is the screen ----------
dk, pale, mid, amb = "#0B3A42", "#EAF4F2", "#B4D3D3", "#FFC86B"


def b1():
    s = orb(16, 60, "Today", "x", pale, GON) + orb(330, 60, "Change this line", "more", pale, GON)
    s += big("Bring<br>the blue<br>one<br>instead", pale, 88, 86, x=22, y=124, w=360, wt=600)
    s += btn(24, 520, 342, 200, "Talk", pale, dk, 64, "", "", 72)
    return s + btn(95, 744, 200, 52, "Something easier", "transparent", pale)


def wide(first, col):
    return big(f"{first} the<br>blue one<br>instead", col, 100, 97, x=60, y=76, w=520, wt=600)


def b2():
    return wide("Bring", dk) + at(62, 24, 300, f'<div role="status" style="display:flex;align-items:center;gap:10px;font-size:24px;line-height:40px;font-weight:600;color:#0B5C69">{ic("mic", 28, 2)}Mic on</div>') + btn(592, 24, 228, 270, "Done", dk, pale, 60, "", "", 64) + btn(592, 308, 228, 58, "Let this one go", "transparent", dk)


def b3():
    s = wide(f'<span style="color:{amb}">Bring</span>', pale) + at(62, 24, 500, f'<div style="font-size:24px;line-height:40px;font-weight:600;color:{amb}">Started without easing in</div>')
    return s + btn(592, 24, 228, 216, "Next", pale, dk, 60, "", "", 64) + btn(592, 254, 162, 112, "Again", GON, pale, 26, GON_CSS) + orb(764, 282, "Hear yourself", "play", pale, GON, s=56, i=24)


# ---------- C. The street: real life leads, practice serves it ----------
sky, night, lit = "#B9D3E6", "#1D2E48", "#FFD166"
C = dict(bg="#EEF2F7", ink="#14233A", ink2="#46556E", rule="#CBD5E2", tint="#1F55BE", card="#FFFFFF", dark=False)
CT = (("Street", "today"), ("Practice", "wave"), ("Talk", "talk"), ("Places", "bars"))


def house(x, w, h, fill, dark, name, wins, base, door=False):
    top = base - h
    s = f'<rect x="{x}" y="{top}" width="{w}" height="{h}" fill="{fill}"/>'
    cols = 2 if w < 100 else 3
    gap = (w - cols * 20) / (cols + 1)
    k = 0
    for r in range(max(1, int((h - 84) // 40))):
        for c in range(cols):
            s += f'<rect x="{x+gap+c*(20+gap):.1f}" y="{top+18+r*40}" width="20" height="26" rx="3" fill="{lit if k < wins else dark}"/>'
            k += 1
    s += f'<rect x="{x}" y="{base-66}" width="{w}" height="22" fill="{dark}"/><text x="{x+w/2}" y="{base-50}" text-anchor="middle" font-size="13" font-weight="600" fill="#fff" font-family="Inter,sans-serif">{name}</text>'
    glow = lit if wins or door else "#8FA3BC"
    s += f'<rect x="{x+w/2-12}" y="{base-38}" width="24" height="38" fill="{lit if door else dark}"/><rect x="{x+8}" y="{base-36}" width="{w/2-27:.1f}" height="24" rx="2" fill="{glow}"/><rect x="{x+w/2+19}" y="{base-36}" width="{w/2-27:.1f}" height="24" rx="2" fill="{glow}"/>'
    return s


def street(wins, door, air, top=0):
    h, base = 560, 474
    s = f'<rect width="390" height="{h}" fill="{air}"/>'
    s += house(0, 90, 178, "#D9694F", "#8C3524", "Coffee", wins[0], base) + house(90, 88, 222, "#3E7C6E", "#1F4A40", "Pharmacy", wins[1], base)
    s += house(178, 116, 186, "#F1E3C6", "#6A5326", "Dentist", wins[2], base, door) + house(294, 96, 258, "#4F6C9C", "#2A3F64", "Office", wins[3], base)
    s += f'<rect y="{base}" width="390" height="90" fill="#5C6B80"/><rect y="{base}" width="390" height="10" fill="#C9D2DC"/>'
    return f'<svg role="img" aria-label="A street with a coffee shop, a pharmacy, a dentist and an office. Each lit window is a time you went." style="position:absolute;left:0;top:0" width="390" height="{h}" viewBox="0 0 390 {h}">{s}</svg>'


def sheet(y, inner):
    return f'<div style="position:absolute;left:0;top:{y}px;width:390px;height:{844-y}px;box-sizing:border-box;padding:0 16px;border-radius:38px 38px 0 0;background:#F5F7FB;box-shadow:0 -6px 30px rgba(12,28,52,.18)">{GRAB}{inner}</div>'


def c1():
    s = street([4, 5, 0, 6], True, sky) + big("The dentist<br>is next", C["ink"], 48, 50, y=64, w=290) + orb(322, 60, "Settings", "gear", C["ink"], "rgba(255,255,255,.5)")
    i = f'<div style="padding:14px 8px 0;font-size:20px;line-height:26px;color:{C["ink2"]}">Book a cleaning, after lunch</div>'
    i += f'<button style="width:100%;height:84px;margin-top:16px;border-radius:42px;background:{C["tint"]};color:#fff;font-size:28px;font-weight:600">Rehearse</button>'
    i += f'<button style="width:100%;height:50px;margin-top:6px;color:{C["tint"]};font-size:17px;font-weight:600">I called</button>'
    return s + sheet(496, i) + tabs(C, "Street", CT)


def c2():
    s = at(0, 72, 390, '<div style="text-align:center;color:#C3D0E2;font-size:20px;line-height:26px;font-weight:600">Dana, Park Street Dental</div>')
    s += big("What name<br>is the<br>appointment<br>under?", "#fff", 50, 55, y=136)
    s += btn(24, 430, 342, 176, "Done", "#FFFFFF", "#14233A", 52, "", "", 64)

    def call(x, d, t):
        return f'<div style="position:absolute;left:{x}px;top:646px;width:100px;text-align:center;color:#fff"><button aria-label="{t}" style="width:76px;height:76px;border-radius:38px;display:inline-flex;align-items:center;justify-content:center;color:#fff;{GON_CSS}">{ic(d, 30)}</button><div style="margin-top:8px;font-size:15px;line-height:20px">{t}</div></div>'
    return s + call(24, "spk", "Voice") + call(145, "swap", "Let it go") + call(266, "x", "End")


def c3():
    s = street([4, 5, 1, 6], False, night) + big("You went<br>16 times", "#fff", 48, 50, y=64, w=290) + orb(322, 60, "Add a place", "pen", "#fff", GON)
    i = '<div style="height:14px"></div>' + group(C, row(C, "Office", "6", h=54) + row(C, "Pharmacy", "5", h=54) + row(C, "Coffee", "4", h=54) + row(C, "Dentist", "1", last=True, h=54))
    return s + sheet(496, i) + tabs(C, "Places", CT)


# ---------- D. The daybook: your words, on a dated page ----------
blue, blue2, rl = "#1C2F66", "#4D5C87", "#CAD6EC"
DD = dict(bg="#EDF1F8", ink=blue, ink2=blue2, rule=rl, tint="#1F4FC4", card="#FFFFFF", dark=False)
PG = "rgba(255,255,255,.8)"
LINES = ["Pick a table by the window", "Two tickets for tonight", "Put it on my card", 'Can you check my <span style="box-shadow:inset 0 -3px 0 #F0B43C">order</span>', "Bags go by the back door", "Please spell that for me", "Today works better"]


def week(sel, done):
    o = ""
    for a, n in zip("MTWTFSS", range(14, 21) if sel > 13 else range(7, 14)):
        on, dn = n == sel, n in done
        o += f'<button aria-label="December {n}" style="width:44px;height:44px;border-radius:22px;background:{blue if on else "#D3DEF2" if dn else "transparent"};color:{"#fff" if on else blue};font-size:18px;line-height:44px;font-weight:600;text-align:center">{n}</button>'
    return at(20, 120, 350, f'<div style="display:flex;justify-content:space-between">{o}</div>')


def paper(y, h, inner, n):
    rules = "".join(f'<div aria-hidden="true" style="position:absolute;left:0;right:0;top:{44*(k+1)+6}px;height:1px;background:{rl}"></div>' for k in range(n))
    return f'<div style="position:absolute;left:16px;top:{y}px;width:358px;height:{h}px;border-radius:26px;background:#FFFFFF;overflow:hidden;box-shadow:0 2px 14px rgba(28,47,102,.08)">{rules}{inner}</div>'


def ink(k, t, fs=20, col=blue, span=1):
    return f'<div style="position:absolute;left:20px;right:12px;top:{44*k+6}px;font-family:{LIT};font-size:{fs}px;line-height:{44*span}px;letter-spacing:{-0.02*fs if fs > 30 else 0:.1f}px;color:{col}">{t}</div>'


def toolbar(main):
    return orb(20, 752, "Calendar", "cal", blue, PG, s=64) + btn(96, 752, 198, 64, main, blue, "#fff", 22) + orb(306, 752, "Write a line", "pen", blue, PG, s=64)


def d1():
    s = big("Tuesday", blue, 44, 46, y=60, w=280, fam=LIT) + orb(322, 60, "Settings", "gear", blue, PG) + week(15, {14})
    s += paper(184, 410, ink(0, "Bring the blue<br>one instead", 38) + "".join(ink(2 + k, t, 20, blue2) for k, t in enumerate(LINES)), 9)
    s += at(16, 618, 358, f'<div style="display:flex;justify-content:space-between;align-items:center;height:72px;box-sizing:border-box;padding:0 12px 0 20px;border-radius:26px;background:#fff;font-size:17px"><span>Call the dentist</span><button style="height:46px;padding:0 20px;border-radius:23px;background:#DCE6F8;color:{blue};font-size:17px;font-weight:600">Rehearse</button></div>')
    return s + toolbar("Start")


def d2():
    s = at(0, 60, 390, f'<div role="status" style="display:flex;justify-content:center;align-items:center;gap:8px;height:44px;font-size:20px;font-weight:600;color:{blue}">{ic("mic", 24, 2)}Mic on</div>')
    s += paper(124, 412, f'<h1 style="margin:0;position:absolute;left:20px;right:8px;top:20px;font-family:{LIT};font-size:68px;line-height:88px;font-weight:500;letter-spacing:-1.800px;color:{blue}">Bring<br>the blue<br>one<br>instead</h1>', 8)
    return s + btn(24, 564, 342, 168, "Done", blue, "#fff", 48, "", "", 60) + btn(95, 750, 200, 50, "Let this one go", "transparent", blue)


def d3():
    s = big("Last Tuesday", blue, 44, 46, y=60, w=290, fam=LIT) + orb(322, 60, "Share this page", "more", blue, PG) + week(8, {7, 8, 10, 12})
    s += paper(184, 542, f'<h2 style="margin:0;position:absolute;left:20px;right:12px;top:6px;font-family:{LIT};font-size:40px;line-height:44px;font-weight:500;letter-spacing:-1px;color:{blue}">She asked me to spell it. I spelled it.</h2>' + ink(4, "At the coffee counter", 20, blue2) + ink(6, "Eight lines", 20, blue2) + ink(7, 'Took back <span style="box-shadow:inset 0 -3px 0 #F0B43C">order</span>', 20, blue2), 12)
    return s + toolbar("Today")
