"""Draws computer.svg: the postie typing at an old CRT computer, for the API keys page (D-234). The app's copy is
apps/web/src/assets/postie/computer.svg. Uses the approved rig (_gen.py beside this file), imported, never edited.
Run: python3 _computer.py <output folder>"""
import sys
sys.dont_write_bytecode = True
import _gen as a
from _gen import *
a.HERE = sys.argv[1]
SHELL, SIDE, WELL, GLASS, GLOW = '#f4ead6', '#cdbb97', '#a8977a', '#1c3b3a', '#a9e0b4'

def quad(pts, fill, op=None): return poly(pts, fill, op)

def monitor():
    # base unit: front, then the side in shade
    s = card([(104, 121), (112, 115), (180, 115), (188, 119), (188, 137), (160, 139.5), (104, 139.5)], SHELL)
    s += poly([(160, 121.5), (188, 119), (188, 137), (160, 139.5)], SIDE) + poly([(104, 121), (112, 115), (180, 115), (188, 119), (160, 121.5)], KRAFT)
    s += card([(124, 108), (170, 108), (174, 117), (160, 119), (120, 118)], WELL, f='t')   # swivel foot
    s += f'<path d="M122 127.500h28" stroke="{INK2}" stroke-width="2.6" stroke-linecap="round"/><path d="M122 134h13" stroke="{SIDE}" stroke-width="2.4" stroke-linecap="round"/><circle cx="149" cy="134" r="2" fill="{RED}"/>'
    # deep back, stepping in behind the casing
    s += card([(170, 49), (191, 58), (191, 97), (170, 107)], WELL)
    s += card([(108, 46), (160, 41), (175, 45), (175, 109), (160, 114), (108, 108)], SHELL)
    s += poly([(160, 41), (175, 45), (175, 109), (160, 114)], SIDE)
    s += ''.join(f'<path d="M164 {y}l7 .5" stroke="{WELL}" stroke-width="2" stroke-linecap="round"/>' for y in (56, 62, 68, 74))
    s += ''.join(f'<path d="M179 {y}l8 {d}" stroke="{INK2}" opacity=".45" stroke-width="2" stroke-linecap="round"/>' for y, d in ((66, 1), (73, .5), (80, 0), (87, -.5)))
    # recess, rounded glass, the glow, one hard reflection
    s += f'<path d="{blob([(118, 52), (150, 49), (155, 54), (155, 97), (150, 102), (118, 100), (114, 96), (114, 56)], 7, .2)}" fill="{WELL}"/>'
    g_ = blob([(120, 55), (148, 52), (152.5, 58), (152.5, 94), (148, 99), (120, 97), (117, 92), (117, 60)], 8, .2)
    s += f'<path d="{g_}" fill="{GLASS}"/><clipPath id="g"><path d="{g_}"/></clipPath><path clip-path="url(#g)" d="M112 50h18L116 100h-6z" fill="{CREAM}" opacity=".12"/>'
    s += f'<path d="M125 68L147 66.500V86L125 85zM125 68L136 78L147 66.500" fill="none" stroke="{GLOW}" stroke-width="2.600" stroke-linejoin="round"/>'
    s += f'<circle cx="152" cy="107" r="2" fill="{LEAF}"/><path d="M116 104.500l10 .5" stroke="{SIDE}" stroke-width="2.400" stroke-linecap="round"/>'
    return s

def keyboard():
    s = card([(46, 121), (108, 121), (115, 134), (115, 140), (39, 140), (39, 134)], SHELL)
    s += poly([(39, 134), (115, 134), (115, 140), (39, 140)], SIDE)
    for y, x0, x1, k in ((124, 48.500, 106, 10), (127.500, 46.500, 108, 10), (131, 45, 109.500, 9)):
        w = (x1 - x0) / k
        s += f'<path d="M{n(x0)} {y}H{n(x1)}" stroke="{WELL}" stroke-width="2.400" stroke-dasharray="{w - 1.6:.1f} 1.6"/>'
    return s

def computer():
    fig = torso(bag=False, shorts=False) + head(-4, 'smile', (3, 3), 6, -3, 3)
    arms = arm(56, 99, 20, -78, 15, 14) + arm(103, 99, -20, 78, 15, 14)
    return monitor() + fig + keyboard() + arms

out('computer', (37, 15, 163, 126), computer())
