"""Direction C art: the approved pop-up postie (envelope/_gen/mascot_r2.py, imported, never edited) in new, larger poses.
Adds a bending elbow, a gaze, a head turn and separate layers, so an arm can lie over an edge. Run: python3 _gen.py"""
import gzip, math, os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../envelope/_gen'))
import mascot_r2 as m
from mascot_r2 import KRAFT, KRAFT2, KRAFT3, CREAM, INK, INK2, NAVY, DEEP, RED, BLUSH, BROWN, BROWN2, blob, ring, box, n, darker

D = m.DIRS['c']
GOLD, LEAF, SKY, CORAL, GREEN = '#f0b13a', '#9dbb66', '#9cc5dc', '#ee8a66', '#1c5a3d'
S = lambda i: ord('c') * 131 + i
P, F = D.piece, D.flat
half = lambda d, o=.16: f'<path d="{d}" fill="{INK}" opacity="{o}"/>'
g = lambda t, s, c='': f'<g{f" class={chr(34)}{c}{chr(34)}" if c else ""} transform="{t}">{s}</g>'


def poly(pts, fill, op=None):
    return '<path d="M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in pts) + f'z" fill="{fill}"' + (f' opacity="{op}"' if op else '') + '/>'


def card(pts, fill, depth=(1.3, 1.7), f='s'):
    """A straight-cut piece of card: crisp corners, the cut face, the long shadow. For props and big shapes."""
    d = 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in pts) + 'z'
    body = f'<path d="{d}" fill="{darker(fill, .7)}" transform="translate({depth[0]} {depth[1]})"/><path d="{d}" fill="{fill}"/>'
    if D.baked:
        return f'<g><path d="{d}" fill="{INK}" opacity=".2" transform="translate(3 4.5)"/>{body}</g>'
    return f'<g filter="url(#{f})">{body}</g>'


rect = lambda x, y, w, h: [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def arm(sx, sy, a1, a2=0, up=15, fore=15, hold='', cls='', behind=''):
    """Shoulder pin at sx,sy. a1 turns the whole arm (0 hangs, + goes to screen left), a2 bends the elbow."""
    hand = P(ring(0, fore, 6.5, 6.5, 8), KRAFT, S(22))
    f = P(box(-5, -4, 10, fore + 2, 5), KRAFT, S(20)) + half(f'M0 -3h5v{fore}H0z') + behind + hand + hold
    s = (P(box(-5, 0, 10, up + 4, 5), KRAFT, S(24)) + half(f'M0 0h5v{up}H0z') + g(f'translate(0 {up}) rotate({a2})', f)
         + F(ring(0, up, 3, 2.6, 7), KRAFT2, S(21)) + P(box(-8, -6, 16, 17, 6), NAVY, S(23)))
    return g(f'translate({sx} {sy})', g(f'rotate({a1})', s, cls))


def leg(x, y, a1, a2=0, up=17, fore=15, side=1):
    foot = 1 if side else -1
    shin = (P(box(-5.5, -4, 11, fore, 5), KRAFT, S(10 + side)) + half(f'M0 -3h5.5v{fore - 2}H0z')
            + F(box(-5.5, fore - 9, 11, 6, 2), CREAM, S(14 + side))
            + P([(-7 - foot, fore - 4), (5 + foot * 3, fore - 4), (8 + foot * 6, fore - 1), (8 + foot * 6, fore + 3), (-7, fore + 3)], INK2, S(16 + side)))
    s = P(box(-5.5, -4, 11, up + 8, 5), KRAFT, S(12 + side)) + half(f'M0 -3h5.5v{up}H0z') + g(f'translate(0 {up}) rotate({a2})', shin) + F(ring(0, up, 3.6, 3, 7), KRAFT2, S(13 + side))
    return g(f'translate({x} {y})', g(f'rotate({a1})', s))


def torso(bag=True, shorts=True):
    b = P(box(56, 130, 48, 20, 4), KRAFT3, S(30)) if shorts else ''
    t = [(60, 90), (100, 90), (114, 138), (46, 138)]
    b += P(t, NAVY, S(31)) + f'<clipPath id="k"><path d="{blob(t, S(31), .3)}"/></clipPath><path clip-path="url(#k)" d="M80 88h40v52H80z" fill="{INK}" opacity=".22"/>'
    b += f'<path d="M80 90V138" stroke="{DEEP}" stroke-width=".8"/>' + F([(72, 90), (80, 103), (88, 90)], CREAM, S(32))
    b += P([(58, 90), (65, 89), (110, 130), (105, 134)], BROWN, S(40))
    if bag:
        b += P(box(98, 118, 30, 26, 4), KRAFT2, S(41)) + P([(97, 118), (129, 118), (129, 129), (113, 133), (97, 129)], KRAFT3, S(42)) + f'<circle cx="113" cy="130" r="2.4" fill="{RED}"/>'
    return b


def head(tilt=0, face='smile', gaze=(0, 0), turn=0, dx=0, dy=0, top='', cap=True):
    """turn slides the features across the face (paper-doll head turn); gaze moves the pupils' glint and the eyes a little."""
    hx, hy, rx, ry = 80, 56, 32, 30
    t = turn
    h = P(ring(hx - rx + 1 + max(0, t) * .5, hy + 4, 6, 7, 7), KRAFT, S(50)) + P(ring(hx + rx - 1 + min(0, t) * .5, hy + 4, 6, 7, 7), KRAFT, S(51))
    h += P(box(hx - rx, hy - ry, 64, 60, 17), KRAFT, S(52))
    h += half(f'M{n(80 + t)} 26C{n(121.6 + t * .2)} 26 {n(121.6 + t * .2)} 86 {n(80 + t)} 86z', .08)
    h += P([(50, 50), (52, 38), (74 + t * .5, 28), (72 + t * .5, 44), (58, 50)], INK2, S(53)) + P([(110, 50), (108, 38), (86 + t * .5, 28), (88 + t * .5, 44), (102, 50)], INK2, S(54))
    ex, ey, cx = 10, 58 + gaze[1] * .6, hx + t + gaze[0] * .6
    if face in ('sleep', 'glad'):
        q = 3 if face == 'sleep' else -5
        h += ''.join(f'<path d="M{n(cx + s * ex - 4)} {n(ey + (0 if q > 0 else 2))}q4 {q} 8 0" fill="none" stroke="{INK}" stroke-width="2" stroke-linecap="round"/>' for s in (-1, 1))
    else:
        r = 3.6 if face == 'o' else 2.9
        for s, i in ((-1, 55), (1, 56)):
            h += f'<path d="{blob(ring(cx + s * ex, ey, r, r + .6, 6), S(i), .2)}" fill="{INK}"/>'
            h += f'<circle cx="{n(cx + s * ex + 1 + gaze[0] * .25)}" cy="{n(ey - 1.2 + gaze[1] * .3)}" r="1" fill="{CREAM}"/>'
    h += F(ring(cx - ex - 7, 67, 5, 3.6, 7), BLUSH, S(57)) + F(ring(cx + ex + 7, 67, 5, 3.6, 7), BLUSH, S(58))
    my = 67
    if face in ('smile', 'glad'):
        h += f'<path d="{blob([(cx - 9, my - 1), (cx + 9, my - 1), (cx + 6, my + 8), (cx, my + 10), (cx - 6, my + 8)], S(59), .2)}" fill="{INK2}"/><path d="{blob(ring(cx, my + 6, 4.5, 2.4, 6), S(60), .2)}" fill="{BLUSH}"/>'
    elif face == 'o':
        h += f'<path d="{blob(ring(cx + 1, my + 4, 3.2, 3.8, 7), S(59), .2)}" fill="{INK2}"/><path d="M{n(cx - ex - 5)} {n(ey - 8)}l8 -2.5M{n(cx + ex - 3)} {n(ey - 10.5)}l8 2.5" stroke="{INK2}" stroke-width="2" stroke-linecap="round"/>'
    else:
        h += f'<path d="M{n(cx - 5)} {my + 2}q5 4.5 10 0" fill="none" stroke="{INK2}" stroke-width="2" stroke-linecap="round"/>'
    if cap:
        h += P([(49, 42), (52, 24), (80, 17), (108, 24), (111, 42)], NAVY, S(61)) + P(box(45, 38, 70, 7, 3.5), DEEP, S(62))
        h += P([(64 + t, 43), (96 + t, 43), (92 + t, 49), (68 + t, 49)], DEEP, S(63))
        h += F(box(74 + t * .8, 25, 12, 9, 1), CREAM, S(64)) + f'<path d="M{n(75 + t * .8)} 26L{n(80 + t * .8)} 30L{n(85 + t * .8)} 26" fill="none" stroke="{BROWN}" stroke-width="1"/>'
    return g(f'translate({dx} {dy}) rotate({tilt} {hx} 92)', h + top)


def envelope(x, y, a, w, stamp=RED, face=CREAM, flap=KRAFT2, cls=''):
    """A big envelope: card face, a folded flap with its own shadow, a perforated-edge stamp and two address lines."""
    h = w * .64
    X, Y = -w / 2, -h / 2
    s = card(rect(X, Y, w, h), face)
    s += poly([(X, Y + h), (-w * .08, Y + h * .45), (w * .08, Y + h * .45), (X + w, Y + h)], INK, '.05')
    s += card([(X, Y), (X + w, Y), (0, Y + h * .56)], flap, (.6, 1.1), 't')
    s += f'<circle cx="0" cy="{n(Y + h * .5)}" r="{n(w * .055)}" fill="{stamp}"/>'
    return g(f'translate({x} {y}) rotate({a})', s, cls)


def front(x, y, a, w, cls=''):
    """The address side: stamp, postmark waves, address bars."""
    h = w * .64
    X, Y, u = -w / 2, -h / 2, w / 100
    s = card(rect(X, Y, w, h), CREAM)
    s += f'<rect x="{n(X + 74 * u)}" y="{n(Y + 7 * u)}" width="{n(18 * u)}" height="{n(21 * u)}" fill="{RED}"/><rect x="{n(X + 77 * u)}" y="{n(Y + 10 * u)}" width="{n(12 * u)}" height="{n(15 * u)}" fill="{CREAM}" opacity=".9"/>'
    s += ''.join(f'<path d="M{n(X + 46 * u)} {n(Y + (11 + i * 6) * u)}q{n(4 * u)} {n(-4 * u)} {n(8 * u)} 0t{n(8 * u)} 0t{n(8 * u)} 0" fill="none" stroke="{NAVY}" stroke-width="{n(max(1, 1.6 * u))}" stroke-linecap="round"/>' for i in range(3))
    s += ''.join(f'<rect x="{n(X + 10 * u)}" y="{n(Y + (34 + i * 9) * u)}" width="{n(v * u)}" height="{n(max(1.5, 4 * u))}" rx="{n(2 * u)}" fill="{c}"/>' for i, (v, c) in enumerate(((44, INK2), (34, KRAFT3), (39, KRAFT3))))
    return g(f'translate({x} {y}) rotate({a})', s, cls)


def out(name, vb, body, style='', still=False):
    x, y, w, h = vb
    if style:
        style = f'<style>{style}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>'
    s = m.root(f'{x} {y} {w} {h}', w, h, style, '' if D.baked else D.filters) + body + '</svg>'
    open(f'{HERE}/{name}.svg', 'w').write(s)
    print(f'{name:16}{len(gzip.compress(s.encode(), 9)):6} B gzip')


def both(name, vb, draw, css):
    """An animated file (baked shadows) and its still twin (soft shadows)."""
    out(name + '-still', vb, draw())
    D.baked = True
    out(name, vb, draw(), css)
    D.baked = False


# ---------------------------------------------------------------- poses
def hero():
    """Landing: huge, cropped at the waist, holding a letter up high and waving it; a full satchel."""
    letters = envelope(141, 113, 16, 30) + front(120, 110, -9, 28)
    return (g('rotate(-3 80 140)', letters + torso() + arm(58, 97, 44, 74, 18, 19) + head(-6, 'smile', (3, -2), 4))
            + arm(105, 96, -134, -6, 24, 24, hold=front(6, 30, 150, 66), cls='ra'))


def offer():
    """Sign in: leans in from the right edge and hands a letter across."""
    return g('rotate(-9 80 150)', arm(105, 97, -30, 20) + torso() + head(-4, 'small', (-5, 2), -7)) + arm(50, 105, 78, 14, 20, 20, hold=envelope(-2, 32, -88, 56))


def lean():
    """List: elbows on the table's top edge (the bottom of the picture), looking down at the rows."""
    return (g('rotate(-6 80 140)', torso(bag=False, shorts=False) + head(-9, 'small', (-6, 6), -7, -3, 9))
            + arm(108, 104, -8, 88, 20, 27) + arm(52, 107, 12, -92, 18, 28))


def clip(shape, body, i):
    return f'<clipPath id="{i}"><path d="{shape}"/></clipPath><g clip-path="url(#{i})">{body}</g>'


def peek():
    """Compose: round the sheet's edge, which runs down x 46. Cut off there, so one picture sits on top of the sheet and
    only the fingers cross on to it (into the sheet's 40 px margin)."""
    b = g('translate(-27 0) rotate(12 80 150)', leg(69, 146, -4, 0, 17, 17, 0) + leg(91, 146, -14, 0, 17, 17, 1) + torso() + arm(105, 97, -20, 24) + head(3, 'small', (-6, 2), 11))
    return clip('M46 -20h90v240h-90z', b, 'e') + ''.join(P(ring(45, 118 + i * 9.5, 8.5, 5.4, 8), KRAFT, 71 + i) for i in range(3))


def sit():
    """Send: sits on the sheet's edge at y 146, one shin swung out, a letter on the lap."""
    return (torso(shorts=True) + leg(69, 142, 14, -8, 12, 24, 0) + leg(91, 142, -16, 10, 12, 24, 1)
            + arm(57, 97, 34, -62, 16, 18) + arm(104, 97, -40, 86, 17, 18, hold='') + envelope(80, 126, -5, 34) + P(ring(63, 128, 6, 5.5, 8), KRAFT, 74) + P(ring(97, 125, 6, 5.5, 8), KRAFT, 75)
            + head(5, 'smile', (-4, 5), -4))


def hold():
    """Sent: behind the giant letter, whose top edge runs along y 116. Cut off there; only the fingers cross on to it."""
    b = arm(56, 99, 52, -14, 16, 18) + arm(104, 99, -52, 14, 16, 18) + torso(bag=False, shorts=False) + head(-5, 'glad')
    return clip('M-20 -20h200v136h-200z', b, 'e') + ''.join(P(ring(x + i * 9.5, 116, 5.4, 8.5, 8), KRAFT, 80 + x + i) for x in (21, 120) for i in range(3))


def feet():
    s = lambda x, f, i: (P(box(x - 6, -16, 12, 24, 4), KRAFT, 100 + i) + F(box(x - 6, 0, 12, 8, 2), CREAM, 102 + i)
                         + P([(x - 8 - (f < 0) * 8, 8), (x + 8 + (f > 0) * 8, 8), (x + 10 + (f > 0) * 9, 13), (x + 10 + (f > 0) * 9, 19), (x - 10 - (f < 0) * 9, 19), (x - 10 - (f < 0) * 9, 13)], INK2, 104 + i))
    return s(60, -1, 0) + s(100, 1, 1)


def parcel():
    """No campaigns: half inside a big open parcel, a flap on each side, letters spilling."""
    back = card([(-6, 128), (166, 128), (150, 112), (10, 112)], KRAFT3) + poly([(4, 128), (156, 128), (148, 116), (12, 116)], INK2, '.55')
    fig = g('translate(0 2)', arm(56, 98, 38, -8, 15, 16) + torso(bag=False, shorts=False) + head(-5, 'smile', (-6, 3), -5) + arm(105, 97, -132, -6, 21, 21, hold=front(4, 26, 150, 48)))
    fr = card(rect(-6, 128, 172, 112), KRAFT) + poly([(80, 128), (166, 128), (166, 240), (80, 240)], INK, '.07')
    fr += card([(-6, 128), (80, 128), (66, 158), (-34, 154)], KRAFT2) + card([(80, 128), (166, 128), (196, 152), (96, 159)], KRAFT2)
    fr += poly(rect(70, 160, 20, 80), GOLD) + poly(rect(80, 160, 10, 80), INK, '.08')
    fr += g('translate(128 200) rotate(-6)', card(rect(-21, -14, 42, 28), CREAM, f='t') + f'<path d="M-15 -6h22M-15 0h16M-15 6h19" stroke="{KRAFT3}" stroke-width="2.4" stroke-linecap="round"/><rect x="10" y="-9" width="7" height="8" fill="{RED}"/>')
    return back + fig + fr + P(ring(35, 128, 6.5, 7, 8), KRAFT, 76)


def index():
    """No mailing lists: behind a long card-index drawer, lifting one card out."""
    cards = ''
    cols = (CREAM, SKY, CREAM, GOLD, CREAM, CORAL, CREAM)
    fig = torso(bag=False, shorts=False) + head(4, 'small', (6, -3), 6) + arm(58, 97, 24, -36, 16, 14)
    lifted = arm(105, 96, -112, -30, 25, 22, hold=g('translate(6 26) rotate(138)', card([(-24, -15), (-22, -15), (-20, -21), (-4, -21), (-2, -15), (24, -15), (24, 17), (-24, 17)], CREAM) + f'<path d="M-17 -6h26M-17 1h32M-17 8h20" stroke="{KRAFT3}" stroke-width="2.6" stroke-linecap="round"/>'), cls='')
    for i, c in enumerate(cols):
        x, y = -20 + i * 5, 112 + i * 3.4
        tab = x + 12 + (i * 47) % 128
        cards += card([(x, y), (tab, y), (tab + 3, y - 8), (tab + 25, y - 8), (tab + 28, y), (x + 170, y), (x + 170, y + 40), (x, y + 40)], c)
    fr = card([(-22, 140), (182, 140), (182, 214), (-22, 214)], BROWN) + poly([(80, 140), (182, 140), (182, 214), (80, 214)], INK, '.12')
    fr += card(rect(46, 156, 68, 26), CREAM, f='t') + f'<path d="M56 165h48M56 173h30" stroke="{KRAFT3}" stroke-width="3" stroke-linecap="round"/>' + P(ring(80, 197, 12, 5, 10), KRAFT2, 110)
    return fig + cards + fr + lifted


def lost():
    """Not found: a hand over the eyes, searching hard to the right; the lost letter is on the cap."""
    top = envelope(76, 9, -7, 40)
    return (leg(69, 146, 8, 0, 17, 17, 0) + leg(91, 146, -10, 0, 17, 17, 1) + arm(57, 97, 26, -70, 16, 16) + torso()
            + head(5, 'o', (7, 1), 4, 1, 0, top=top) + arm(105, 97, -124, -78, 29, 33))


def tray():
    """Landing, recipients: a big sorting rack with letters in its holes, the postie in front of it posting one."""
    fr = card(rect(0, 0, 330, 226), BROWN) + poly(rect(165, 0, 165, 226), INK, '.1')
    for r in range(3):
        for c in range(4):
            x, y = 9 + c * 79, 9 + r * 71
            fr += poly(rect(x, y, 74, 66), INK2) + poly([(x, y), (x + 74, y), (x + 74, y + 9), (x + 9, y + 9), (x + 9, y + 66), (x, y + 66)], INK, '.45')
            k = (r * 4 + c)
            if k in (0, 1, 2, 4, 5, 6, 8, 9):
                for i in range(1 + (k * 5) % 3):
                    fr += g(f'translate({n(x + 38 + i * 2)} {n(y + 53 - i * 11)}) rotate({(-3, 2, -1)[i]})', card(rect(-27, -10, 54, 20), (CREAM, SKY, KRAFT)[(k + i) % 3], f='t') + (f'<rect x="15" y="-6" width="7" height="9" fill="{RED}"/>' if (k + i) % 3 != 2 else ''))
    T = 'translate(228 -34) scale(1.42)'
    fig = g(T, leg(69, 146, 4, 0, 17, 17, 0) + leg(91, 146, -6, 0, 17, 17, 1) + arm(105, 97, -20, 34) + torso() + head(-4, 'small', (-6, 0), -8))
    return fr + fig + g(T, arm(57, 97, 96, 6, 20, 22, hold=front(0, 28, -96, 40)))


def boxes():
    """Landing, tracking: a bank of void-deck letterboxes, most with a letter in the slot, one door open."""
    s = card(rect(-8, -8, 396, 214), INK2) + ''
    cols = (CORAL, GOLD, SKY, LEAF)
    for r in range(3):
        for c in range(6):
            x, y, k = c * 64, r * 68, r * 6 + c
            col = (KRAFT, KRAFT2)[(r + c) % 2] if k not in (3, 7, 16) else cols[(3, 7, 16).index(k)]
            if k == 8:
                s += poly(rect(x, y, 60, 64), '#120f0b') + front(x + 30, y + 40, 4, 44) + card([(x, y), (x - 26, y + 7), (x - 26, y + 71), (x, y + 64)], KRAFT)
                continue
            s += card(rect(x, y, 60, 64), col, f='t') + poly(rect(x + 30, y, 30, 64), INK, '.06') + f'<rect x="{x + 9}" y="{y + 16}" width="42" height="6" rx="1" fill="{INK}"/><circle cx="{x + 30}" cy="{y + 46}" r="3.6" fill="{INK2}"/>'
            if k in (0, 2, 4, 6, 9, 11, 13, 15, 17):
                s += card([(x + 13, y + 3), (x + 47, y + 1), (x + 47, y + 18), (x + 13, y + 18)], CREAM, f='t') + f'<rect x="{x + 37}" y="{y + 5}" width="6" height="7" fill="{RED}"/>'
    return s


def round_():
    """Landing, sending: the approved cycling postie with a stack of parcels on the rack and letters blowing off behind."""
    st = card(rect(12, 116, 54, 34), KRAFT) + poly(rect(34, 116, 9, 34), CORAL) + card(rect(20, 88, 42, 28), SKY) + poly(rect(37, 88, 7, 28), CREAM) + g('rotate(-4 40 80)', card(rect(24, 70, 32, 18), GOLD) + poly(rect(38, 70, 5, 18), NAVY))
    rack = P(m.tube(10, 152, 74, 152, 2), INK2, 120) + P(m.tube(30, 180, 26, 152, 1.6), INK2, 121)
    lets = front(-36, 64, -14, 38) + envelope(-92, 104, 12, 32) + front(-150, 60, 9, 28) + envelope(-196, 112, -10, 22)
    return lets + rack + st + m.far_side(D, 30) + m.bicycle(D) + m.figure(D, 'ride', ground=False)


def field():
    """One tone-on-tone shape for every colour field: a giant envelope flap and a cropped postmark, in ink at low strength."""
    s = f'<path fill="{INK}" opacity=".07" d="M60 0H800V300L430 370z"/><g fill="none" stroke="{INK}" opacity=".09"><circle cx="610" cy="300" r="190" stroke-width="16"/><circle cx="610" cy="300" r="150" stroke-width="5"/>'
    return s + ''.join(f'<path stroke-width="14" stroke-linecap="round" d="M100 {y}q40 -36 80 0t80 0t80 0t80 0"/>' for y in (230, 300, 370)) + '</g>'


if __name__ == '__main__':
    both('hero', (4, -14, 184, 164), hero, '.ra{animation:w 1.6s ease-in-out .4s 2 both}@keyframes w{0%,100%{transform:rotate(-134deg)}50%{transform:rotate(-122deg)}}')
    out('offer', (-34, 4, 158, 150), offer())
    out('lean', (24, 10, 118, 126), lean())
    out('peek', (34, 6, 104, 206), peek())
    out('sit', (24, 8, 116, 182), sit())
    out('hold', (12, 8, 140, 120), hold())
    out('feet', (34, -20, 96, 46), feet())
    out('parcel', (-40, -10, 246, 254), parcel())
    out('index', (-30, -10, 234, 228), index())
    out('lost', (20, -18, 128, 166), lost())
    out('tray', (-6, -10, 426, 254), tray())
    out('boxes', (-14, -14, 410, 230), boxes())
    out('round', (-220, 8, 420, 204), round_())
    out('field', (0, 0, 800, 520), field())
