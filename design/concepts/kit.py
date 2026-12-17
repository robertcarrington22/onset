# Shared pieces for the Onset concepts, drawn to iOS 26 conventions.
# Text rule for every screen: one thing to read, one thing to do, and at most one
# supporting line. Four text steps only: read (display), do (button), support (17
# to 20), quiet (15). Glass is for controls that float, never for content.
UI = "-apple-system,'SF Pro Text',Inter,system-ui,sans-serif"
DISP = "'Hanken Grotesk',-apple-system,sans-serif"
LIT = "Literata,'New York',Georgia,serif"

L = dict(bg="#F2F6F6", ink="#10262B", ink2="#43575C", field="#0E6E7E", on="#FFFFFF", on2="#E1F0F1", btn="#FFFFFF", btnink="#0A4A56", rule="#C3D0D2", tint="#0E6E7E", card="#FFFFFF", dark=False)
D = dict(bg="#071113", ink="#EAF2F2", ink2="#A9BABD", field="#0F5260", on="#FFFFFF", on2="#D3E7E9", btn="#EAF5F5", btnink="#0A3A44", rule="#2A3C40", tint="#86D3DD", card="#16262A", dark=True)
GON = "rgba(255,255,255,.18)"  # glass over a deep colour
GDK = "rgba(20,38,43,.62)"


def glass(tint="rgba(255,255,255,.62)", hi=.8):
    return (f"background:{tint};backdrop-filter:blur(22px) saturate(190%);-webkit-backdrop-filter:blur(22px) saturate(190%);"
            f"box-shadow:inset 0 0 0 .5px rgba(255,255,255,{hi*.6:.2f}),inset 0 1px 1px rgba(255,255,255,{hi}),0 8px 28px rgba(4,32,38,.18);")


GON_CSS = glass(GON, .35).replace("saturate(190%)", "saturate(105%)")
GL = lambda c: GDK if c["dark"] else "rgba(255,255,255,.7)"


def at(x, y, w, inner, css=""):
    return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;{css}">{inner}</div>'


def btn(x, y, w, h, t, bg, fg, fs=17, css="", ev="", r=None):
    return f'<button {ev} style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;border-radius:{r or h/2:.0f}px;background:{bg};color:{fg};font-size:{fs}px;font-weight:600;{css}">{t}</button>'


I = dict(
    x='<path d="M6 6l12 12M18 6 6 18"/>', more='<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>', go='<path d="m9 6 6 6-6 6"/>',
    plus='<path d="M12 5v14M5 12h14"/>', back='<path d="m14.5 5-7 7 7 7"/>',
    gear='<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    today='<path d="M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 8.5v-4M5.2 10.7l1.7 1.7M18.8 10.7l-1.7 1.7M8 21h8"/>', wave='<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>',
    people='<circle cx="9" cy="8" r="3.4"/><path d="M3 19.5c.4-3.6 2.7-5.6 6-5.6s5.600 2 6 5.600M16 5.200a3.200 3.200 0 0 1 0 5.800M17.600 14.300c2 .7 3.200 2.500 3.400 5.200"/>', dots='<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/>',
    talk='<path d="M4 5h16v11H10l-4 4v-4H4z"/>', bars='<path d="M5 20v-5M12 20V9M19 20V4"/>',
    mic='<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    swap='<path d="M4 8h13l-3-3M20 16H7l3 3"/>', short='<path d="M4 9h8M4 15h5"/>', long='<path d="M4 7h16M4 12h16M4 17h10"/>',
    check='<path d="m5 12 5 5 9-10"/>', quiet='<path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/>', moon='<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
    one='<path d="M4 12h16"/>', play='<path d="M8 5v14l11-7z" fill="currentColor"/>', cal='<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    pen='<path d="M4 20l1-4L16 5l3 3L8 19z"/>', spk='<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>')


def ic(n, s=24, w=1.8):
    return f'<svg aria-hidden="true" width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round">{I[n]}</svg>'


def orb(x, y, label, icon, col, g, ev="", s=44, i=22):
    return f'<button {ev} aria-label="{label}" style="position:absolute;left:{x}px;top:{y}px;width:{s}px;height:{s}px;border-radius:{s//2}px;display:flex;align-items:center;justify-content:center;color:{col};{GON_CSS if g == GON else glass(g)}">{ic(icon, i)}</button>'


TABS = (("Today", "today"), ("Practice", "wave"), ("Progress", "bars"))


def tabs(c, on, names=TABS, evs=None):
    """`evs` maps a tab name to its handler, for the prototype."""
    e = evs or {}
    pill = "rgba(255,255,255,.14)" if c["dark"] else "rgba(16,38,43,.09)"
    b = "".join(f'<button {e.get(n, "")} {"aria-current=page" if n == on else ""} style="flex:1;height:54px;border-radius:27px;background:{pill if n == on else "transparent"};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:11px;line-height:13px;font-weight:600;color:{c["tint"] if n == on else c["ink"]}">{ic(d)}{n}</button>' for n, d in names)
    return f'<div style="position:absolute;left:21px;top:761px;width:348px;height:62px;box-sizing:border-box;padding:4px;border-radius:31px;display:flex;{glass(GDK if c["dark"] else "rgba(255,255,255,.86)", .25 if c["dark"] else .9)}">{b}</div>'


def edge(x0, rise, top=20, base=200):
    """A voice starting: flat, a rise that takes `rise` px, then level."""
    p = []
    for i in range(79):
        x = 390 * i / 78
        u = (x - x0) / rise
        s = 0 if u <= 0 else 1 if u >= 1 else u * u * (3 - 2 * u)
        p.append(f"{x:.0f} {base-(base-top)*s:.1f}")
    return "M" + " L".join(p)


EASED, FAST = edge(60, 250), edge(60, 46)


def field(c, y, path=EASED, ghost=False):
    g = f'<clipPath id="k"><path d="M60 0H330V230H60Z"/></clipPath><path clip-path="url(#k)" d="{EASED}" fill="none" stroke="#FFFFFF" stroke-width="3"/>' if ghost else ""
    return f'<svg aria-hidden="true" style="position:absolute;left:0;top:0;transform:translateY({y}px)" width="390" height="1300" viewBox="0 0 390 1300"><path d="{path} L390 1300 L0 1300Z" fill="{c["field"]}"/>{g}</svg>'


def big(t, col, fs=62, lh=64, x=24, y=128, w=342, fam=DISP, wt=500):
    ls = -0.026 * fs if fs > 40 else -0.3
    return at(x, y, w, f'<h1 style="margin:0;font-family:{fam};font-size:{fs}px;line-height:{lh}px;font-weight:{wt};letter-spacing:{ls:.1f}px;color:{col};text-wrap:balance">{t}</h1>')


def group(c, rows):
    return f'<div style="background:{c["card"]};border-radius:26px;overflow:hidden">{rows}</div>'


def row(c, t, right="", icon="", last=False, ev="", h=56):
    """One list row: a name on the left and, at most, one value on the right."""
    i = f'<span style="color:{c["tint"]};width:24px;height:24px">{ic(icon)}</span>' if icon else ""
    b = "" if last else f"border-bottom:.5px solid {c['rule']};"
    return f'<button {ev} style="width:100%;display:flex;align-items:center;gap:14px;padding-left:20px;text-align:left;color:{c["ink"]}">{i}<span style="flex:1;min-height:{h}px;display:flex;align-items:center;justify-content:space-between;padding-right:20px;font-size:17px;line-height:22px;{b}"><span>{t}</span><span style="color:{c["ink2"]}">{right}</span></span></button>'


GRAB = '<div style="width:36px;height:5px;border-radius:3px;background:#A9B7BA;margin:6px auto 0"></div>'


def wrap(title, bg, ink, body, w=390, h=844, script="return {};", state="", extra=""):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@500;600&family=Inter:wght@400;500;600;700&family=Literata:opsz,wght@7..72,400;7..72,500&display=swap">
<style>
body{{margin:0}}
a{{color:{ink}}}a:hover{{color:{ink}}}
button{{font-family:inherit;border:0;background:none;padding:0;cursor:pointer}}
button:focus-visible{{outline:3px solid #F2B45C;outline-offset:2px}}
{extra}
</style>
</helmet>
<div style="position:relative;width:{w}px;height:{h}px;overflow:hidden;background:{bg};color:{ink};font-family:{UI};font-size:17px;line-height:24px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
{state}
renderVals() {{ {script} }}
}}
</script>
</body>
</html>
'''
