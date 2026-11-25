"""Mascot round 2 (UX-69, D-172, D-173): the letter carrier built like real cut paper, in three directions.

  a  Kraft cut:   chunky child proportions, smooth hand-cut pieces, each with a soft offset shadow, kraft-and-cream palette,
                  a slate-blue uniform, fibre-speck grain on the still parts.
  b  Torn collage: every big piece torn by hand with a white fibre core along the tear, printed papers on the uniform
                  (pinstripe shirt, dotted trousers, airmail satchel) and a pinking-shear hem. No grain filter.
  c  Pop-up:      sculptural, a folded-card body with a crease, visible card thickness under every piece and a long, strong
                  shadow, standing on a pop-up tab.

Every direction shares one rig (limbs turn on pins at the shoulders and hips, like mascot.py), so poses and motion carry
over, but each has its own silhouette, edge treatment and shadow. The face and hands are kraft paper, not a skin tone (as
round 1: nobody is singled out). Original: a cap, short-sleeved uniform and satchel; no SingPost red or logo, no existing
mascot, nothing from the stock reference beyond the technique (cut pieces, soft shadows, torn strips) and a warm palette.

Every pose is a self-contained SVG for <img alt="">; animated poses get a still twin (FE-142: reduced motion is not honoured
inside an <img> in Chromium, so the page swaps with <picture>). Coordinates are seeded, so a rerun is byte-identical.

Run: python3 mascot_r2.py   (writes ../mascot/round-2/<dir>/poses/*.svg and prints gzip sizes)"""
import gzip
import math
import os
import random
import re

# ---- palette. Envelope tokens first; the rest are proposed tokens, named in the README.
KRAFT, KRAFT2, KRAFT3 = '#ead9bc', '#dfc9a4', '#c8b48e'      # kraft, kraft rule, kraft deep (cut-face shade)
CREAM, CREAM2 = '#fffcf6', '#f4ead6'                          # paper, cream (proposed)
BROWN, BROWN2 = '#7a5a3c', '#5b4130'                          # proposed: bark, bark deep
INK, INK2 = '#221d17', '#3a3229'
SLATE, SLATE2 = '#5d7186', '#465a6f'                          # proposed: the one cool accent, blue-grey
NAVY, DEEP = '#1f2f5c', '#142045'
RED = '#c8402a'
BLUSH = '#e7a487'                                             # proposed: cheek paper

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mascot', 'round-2')


def n(v):
    # half a unit in a 160-unit box: below a pixel at any size the app uses, and about a quarter off the gzip
    s = f'{round(v * 2) / 2:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def blob(pts, seed, j=0.6):
    """A hand-cut shape: a smooth closed curve through the midpoints of a jittered polygon (corners come out rounded,
    edges slightly uneven, never a perfect vector curve)."""
    r = random.Random(seed)
    P = [(x + r.uniform(-j, j), y + r.uniform(-j, j)) for x, y in pts]
    k = len(P)
    M = [((P[i][0] + P[(i + 1) % k][0]) / 2, (P[i][1] + P[(i + 1) % k][1]) / 2) for i in range(k)]
    d = f'M{n(M[-1][0])} {n(M[-1][1])}'
    for i in range(k):
        d += f'Q{n(P[i][0])} {n(P[i][1])} {n(M[i][0])} {n(M[i][1])}'
    return d + 'z'


def ring(cx, cy, rx, ry=None, k=10, a0=0):
    ry = ry or rx
    return [(cx + rx * 1.05 * math.cos(a0 + 2 * math.pi * i / k), cy + ry * 1.05 * math.sin(a0 + 2 * math.pi * i / k)) for i in range(k)]


def box(x, y, w, h, c=3):
    """Rounded-rectangle control points (two per corner so the sides stay straight-ish)."""
    return [(x + c, y), (x + w - c, y), (x + w, y + c), (x + w, y + h - c), (x + w - c, y + h), (x + c, y + h), (x, y + h - c), (x, y + c)]


def tear(pts, seed, amp=1.1, step=3.2, grow=0):
    """A torn outline: the polygon walked in short steps with a little sideways noise, as straight segments (paper tears
    are jagged, not curved). grow pushes it outwards from the centroid (for the white fibre core under the colour)."""
    r = random.Random(seed)
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    out = []
    k = len(pts)
    for i in range(k):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % k]
        L = math.hypot(x2 - x1, y2 - y1)
        m = max(1, int(L / step))
        nx, ny = (y2 - y1) / (L or 1), -(x2 - x1) / (L or 1)
        for t in range(m):
            f = t / m
            a = r.uniform(-amp, amp)
            x, y = x1 + (x2 - x1) * f + nx * a, y1 + (y2 - y1) * f + ny * a
            if grow:
                dx, dy = x - cx, y - cy
                dl = math.hypot(dx, dy) or 1
                g = grow * r.uniform(0.4, 1.6)
                x, y = x + dx / dl * g, y + dy / dl * g
            out.append((round(x), round(y)) if step >= 3 else (round(x * 2) / 2, round(y * 2) / 2))
    d = 'M' + ' '.join(f'{n(x)} {n(y)}' for x, y in out[:1])
    d += 'L' + ' '.join(f'{n(x)} {n(y)}' for x, y in out[1:])
    return d + 'z'


def smooth_ring(cx, cy, rx, ry=None, k=14):
    return ring(cx, cy, rx, ry, k)


def shadows(dx, dy, blur, col, op):
    """Two copies of the piece shadow. The filter region is a share of each piece's own box, so a small piece (a shoe,
    the dot of the question mark, a letter) needs a far bigger share than the body to hold the same shadow; one big
    region for all (or a whole-canvas user-space region) costs 3 to 5 times the render time."""
    ds = f'<feDropShadow dx="{dx}" dy="{dy}" stdDeviation="{blur}" flood-color="{col}" flood-opacity="{op}"/></filter>'
    return (f'<filter id="s" x="-25%" y="-25%" width="160%" height="160%" color-interpolation-filters="sRGB">{ds}'
            f'<filter id="t" x="-120%" y="-120%" width="360%" height="360%" color-interpolation-filters="sRGB">{ds}')


def fid(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return 's' if min(max(xs) - min(xs), max(ys) - min(ys)) >= 22 else 't'


def darker(hexc, f=0.78):
    v = [int(hexc[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{max(0, int(c * f)):02x}' for c in v)


# ======================================================================== the three directions' treatments
class Kraft:
    """a: smooth hand-cut pieces, a soft offset shadow on each, light from top-left."""
    key, name = 'a', 'Kraft cut'
    head = dict(c=(80, 60), rx=35, ry=32)
    sh = dict(y=100, x=(58, 102))
    hip = dict(y=150, x=(70, 90))
    leg_len, arm_len = 36, 32
    uniform, uniform2, lower = SLATE, SLATE2, BROWN
    filters = (shadows(1.2, 1.8, 1.3, BROWN2, .38) +
               # grain: a few warm specks in the paper, applied once to the still part of the figure (never to a moving limb)
               '<filter id="g" x="-5%" y="-5%" width="115%" height="115%" color-interpolation-filters="sRGB">'
               '<feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="1" seed="3"/>'
               '<feColorMatrix values="0 0 0 0 .36 0 0 0 0 .27 0 0 0 0 .18 2.6 0 0 0 -2"/>'
               '<feComposite in2="SourceAlpha" operator="in"/>'
               '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge></filter>')
    grain = True

    def piece(self, pts, fill, seed, big=False, f=None):
        f = f or fid(pts)
        return f'<path d="{blob(pts, seed)}" fill="{fill}" filter="url(#{f})"/>'

    def flat(self, pts, fill, seed):  # a detail glued flat on a piece: no shadow of its own
        return f'<path d="{blob(pts, seed, .4)}" fill="{fill}"/>'


class Torn(Kraft):
    """b: torn edges with a white fibre core; printed papers; pinking hem; tight shadows."""
    key, name = 'b', 'Torn collage'
    head = dict(c=(80, 48), rx=24, ry=28)
    sh = dict(y=86, x=(61, 99))
    hip = dict(y=136, x=(72, 88))
    leg_len, arm_len = 50, 40
    uniform, uniform2, lower = 'url(#pin)', SLATE2, 'url(#dot)'
    filters = (shadows(.8, 1.3, .8, INK, .33) +
               f'<pattern id="pin" width="5" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="{SLATE}"/><path d="M2.5 0v10" stroke="{CREAM2}" stroke-opacity=".45" stroke-width=".7"/></pattern>'
               f'<pattern id="dot" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="{KRAFT3}"/><circle cx="1.5" cy="1.5" r=".9" fill="{BROWN}"/><circle cx="4.5" cy="4.5" r=".9" fill="{BROWN}"/></pattern>'
               f'<pattern id="air" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="{CREAM}"/><rect width="3" height="12" fill="{RED}"/><rect x="6" width="3" height="12" fill="{SLATE2}"/></pattern>')
    grain = False

    def piece(self, pts, fill, seed, big=False, f=None):
        f = f or fid(pts)
        if not big:
            return f'<path d="{blob(pts, seed)}" fill="{fill}" filter="url(#{f})"/>'
        # the fibre core shows on the torn side: a cream tear a little bigger than the colour, under it
        return (f'<g filter="url(#{f})"><path d="{tear(pts, seed + 50, 1.0, 3.4, 1.5)}" fill="{CREAM}"/>'
                f'<path d="{tear(pts, seed, .9, 3.4)}" fill="{fill}"/></g>')


class PopUp(Kraft):
    """c: card with thickness (a darker cut face under every piece) and a long, strong shadow; folded-card body."""
    key, name = 'c', 'Pop-up'
    head = dict(c=(80, 56), rx=32, ry=30)
    sh = dict(y=96, x=(56, 104))
    hip = dict(y=144, x=(69, 91))
    leg_len, arm_len = 36, 34
    uniform, uniform2, lower = NAVY, DEEP, KRAFT3
    filters = shadows(3, 4.5, 2.2, INK, .32)
    grain = False
    baked = False   # set while drawing an animated file (see svg())

    def piece(self, pts, fill, seed, big=False, f=None):
        f = f or fid(pts)
        d = blob(pts, seed, .3)
        edge = darker(fill, .7) if fill.startswith('#') else DEEP
        # thickness: the same cut, nudged down-right, in the paper's darker cut face
        card = f'<path d="{d}" fill="{edge}" transform="translate(1.3 1.7)"/><path d="{d}" fill="{fill}"/>'
        if self.baked:
            # An animated SVG in <img> re-rasterises whole every frame, so the moving files carry no filters: the shadow
            # is the same cut again, offset like the blurred one and unblurred, in ink at low opacity (fullstack-engineer)
            return f'<g><path d="{d}" fill="{INK}" opacity=".2" transform="translate(3 4.5)"/>{card}</g>'
        return f'<g filter="url(#{f})">{card}</g>'

    def flat(self, pts, fill, seed):
        return f'<path d="{blob(pts, seed, .2)}" fill="{fill}"/>'


DIRS = {'a': Kraft(), 'b': Torn(), 'c': PopUp()}

# ======================================================================== the rig
POSES = {
    #         left arm, right arm (degrees, 0 = hanging), legs, head tilt, body lift, face, extras
    'hero':    dict(la=58, ra=-152, ll=18, rl=-22, tilt=-5, lift=-4, face='smile', extra='hero'),
    'wave':    dict(la=12, ra=-150, ll=0, rl=0, tilt=-4, face='smile', move='wave'),
    'carry':   dict(la=22, ra=-34, ll=16, rl=-14, tilt=3, lift=-2, face='smile', extra='bundle', move='carry'),
    'puzzled': dict(la=10, ra=-158, ll=0, rl=4, tilt=11, face='o', extra='q'),
    'rest':    dict(la=10, ra=-10, ll=0, rl=0, tilt=-7, face='sleep', extra='parcel', sit=True),
    # D-195: on the bicycle, hands on the bars, legs on the pedals (only inside arrive.svg, never a file of its own)
    'ride':    dict(la=-40, ra=-62, ll=-20, rl=15, tilt=5, face='smile'),
}
MOTION = {
    'wave': '.ra{animation:w 2.4s ease-in-out .3s both}@keyframes w{0%,100%{transform:rotate(-150deg)}20%,60%{transform:rotate(-120deg)}40%,80%{transform:rotate(-150deg)}}',
    # each leg swings from its own rest angle (ll 16, rl -14) and back, so nothing jumps at the start or end; the body
    # rises at each step from its rest lift of -2
    'carry': '.ll{animation:s .8s ease-in-out 4}.rl{animation:t .8s ease-in-out 4}.bob{animation:b .4s ease-in-out 8}'
             '@keyframes s{0%,100%{transform:rotate(16deg)}50%{transform:rotate(-14deg)}}'
             '@keyframes t{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(16deg)}}'
             '@keyframes b{0%,100%{transform:translateY(-2px)}50%{transform:translateY(-6px)}}',
}


def letter(x, y, a, w=22, seed=0, D=None):
    """A cut-paper envelope: cream card, kraft flap, a red stamp."""
    h = w * .66
    body = D.piece(box(-w / 2, -h / 2, w, h, 1.5), CREAM, 900 + seed)
    flap = f'<path d="M{n(-w/2+1)} {n(-h/2+1)}L0 {n(h*.1)}L{n(w/2-1)} {n(-h/2+1)}z" fill="{KRAFT2}"/>'
    stamp = f'<rect x="{n(w*.18)}" y="{n(-h/2+2)}" width="{n(w*.2)}" height="{n(w*.2)}" fill="{RED}"/>'
    return f'<g transform="translate({n(x)} {n(y)}) rotate({a})">{body}{flap}{stamp}</g>'


def limb(px, py, angle, inner, cls):
    return f'<g transform="translate({px} {py})"><g class="{cls}" transform="rotate({angle})">{inner}</g></g>'


def figure(D, pose, arm_apart=False, ground=True, crank=None):
    P = POSES[pose]
    ground_on = ground
    hx, hy = D.head['c']
    rx, ry = D.head['rx'], D.head['ry']
    sx0, sx1 = D.sh['x']
    sy = D.sh['y']
    hx0, hx1 = D.hip['x']
    hipy = D.hip['y']
    sit = P.get('sit')
    lift = P.get('lift', 0)
    k = D.key
    S = lambda i: ord(k) * 131 + i   # stable seeds per direction and part

    # ---- legs: kraft leg with a darker knee patch, cream sock, brown shoe. Sitting: thighs come forward, legs read short.
    L = 22 if sit else D.leg_len

    def leg(side):
        foot = 1 if side else -1
        shoe_col = BROWN2 if k != 'c' else INK2
        if k == 'b':   # trousers to the shin with a cream turn-up, then sock and shoe
            inner = (D.piece(box(-7, -4, 14, L - 9, 4), D.lower, S(10 + side), big=False)
                     + D.flat(box(-7.5, L - 15, 15, 5, 1.5), CREAM2, S(12 + side)))
        else:
            inner = D.piece(box(-5.5, -4, 11, L - 6, 5), KRAFT, S(10 + side))
            inner += D.flat(ring(0, L * .45, 3.6, 3, 7), KRAFT2, S(12 + side))      # knee patch
        inner += D.flat(box(-5.5, L - 11, 11, 6, 2), CREAM, S(14 + side))           # sock
        if k == 'c':   # each limb is a folded strip: the far half in shade
            inner += f'<path d="M0 -4h5.5v{L - 6}H0z" fill="{INK}" opacity=".16"/>'
        inner += D.piece([(-7 + foot * -1, L - 6), (5 + foot * 3, L - 6), (8 + foot * 6, L - 3), (8 + foot * 6, L + 1),
                          (-7, L + 1)], shoe_col, S(16 + side))
        return inner

    # ---- arms: a sleeve of their own, a kraft forearm with an elbow patch, a round hand
    def arm(hold=''):
        a = D.arm_len
        inner = D.piece(box(-5, 2, 10, a - 8, 5), KRAFT, S(20))
        inner += D.flat(ring(0, a * .42, 3, 2.6, 7), KRAFT2, S(21))
        if k == 'c':
            inner += f'<path d="M0 2h5v{a - 8}H0z" fill="{INK}" opacity=".16"/>'
        inner += D.piece(ring(0, a - 4, 6.5, 6.5, 8), KRAFT, S(22))
        sleeve_col = D.uniform if k != 'b' else 'url(#pin)'
        inner += D.piece(box(-8, -6, 16, 17, 6), sleeve_col, S(23), big=(k == 'b'))
        return inner + hold

    held_r = ''
    held_l = ''
    if P.get('extra') == 'hero':
        held_l = letter(0, D.arm_len + 2, 90 - 58, 22, 1, D)
    if P.get('extra') == 'bundle':   # a bundle of letters in the front hand, in front of the body
        held_r = letter(-4, D.arm_len - 1, 30, 24, 2, D) + letter(-1, D.arm_len - 5, 14, 24, 3, D)

    parts = []
    # back leg and arm first, so the body covers their pins
    if sit:
        parts.append(D.piece(box(40, 158, 80, 34, 3), KRAFT2, S(60)))                # the parcel to sit on
        parts.append(D.flat(box(76, 158, 8, 34, 1), KRAFT3, S(61)))
        parts.append(f'<path d="M48 166h22M48 171h16" stroke="{BROWN}" stroke-width="1.3" stroke-linecap="round"/>')
    body = []
    if pose == 'ride':   # D-198: thighs swing from the hip, shins bend at the knee, feet on the pedals
        # D-199: only the near leg is part of the figure; the far leg goes behind the frame (far_side())
        body.append(ride_leg(D, 1, (hx1, hipy), CRANK_END if crank is None else crank, S))
    else:
        body.append(limb(hx0, hipy, P['ll'], leg(0), 'll'))
        body.append(limb(hx1, hipy, P['rl'], leg(1), 'rl'))
    body.append(limb(sx0, sy, P['la'], arm(held_l), 'la'))

    # ---- torso
    if k == 'a':   # a boxy short-sleeved shirt over brown shorts
        body.append(D.piece(box(hx0 - 14, hipy - 16, hx1 - hx0 + 28, 22, 6), D.lower, S(30)))
        body.append(D.piece([(sx0 + 2, sy - 6), (sx1 - 2, sy - 6), (sx1 + 4, sy + 4), (sx1 + 6, hipy - 8), (sx0 - 6, hipy - 8), (sx0 - 4, sy + 4)], D.uniform, S(31)))
        body.append(D.flat([(72, sy - 6), (80, sy + 6), (88, sy - 6)], CREAM, S(32)))           # collar
        body.append(D.flat(box(84, sy + 10, 11, 9, 2), SLATE2, S(33)))                          # pocket
    elif k == 'b':  # a longer tunic with a pinking-shear hem over dotted trousers
        body.append(D.piece(box(hx0 - 12, hipy - 14, hx1 - hx0 + 24, 20, 5), D.lower, S(30), big=True))
        hem = []
        for i in range(11):
            x = sx0 - 8 + i * (sx1 - sx0 + 16) / 10
            hem += [(x, hipy - 2 + (3 if i % 2 else 0))]
        tunic = [(sx0 + 3, sy - 6), (sx1 - 3, sy - 6), (sx1 + 5, sy + 6), (sx1 + 8, hipy - 3)] + hem[::-1] + [(sx0 - 8, hipy - 3), (sx0 - 5, sy + 6)]
        body.append(f'<g filter="url(#s)"><path d="{tear(tunic[:4] + tunic[-2:], S(31) + 50, .9, 3.4, 1.4)}" fill="{CREAM}"/>'
                    f'<path d="M' + ' L'.join(f'{n(x)} {n(y)}' for x, y in tunic) + f'z" fill="url(#pin)"/></g>')
        body.append(D.flat([(73, sy - 6), (80, sy + 8), (87, sy - 6)], CREAM, S(32)))
    else:           # c: a folded card, light panel and shaded panel meeting at a crease
        body.append(D.piece(box(hx0 - 13, hipy - 14, hx1 - hx0 + 26, 20, 4), D.lower, S(30)))
        torso = [(sx0 + 4, sy - 6), (sx1 - 4, sy - 6), (sx1 + 10, hipy - 6), (sx0 - 10, hipy - 6)]
        body.append(D.piece(torso, D.uniform, S(31)))
        body.append(f'<path d="M80 {sy - 6}L{sx1 - 4} {sy - 6}L{sx1 + 10} {hipy - 6}L80 {hipy - 6}z" fill="{INK}" opacity=".22"/>')  # the shaded half
        body.append(f'<path d="M80 {sy - 6}V{hipy - 6}" stroke="{DEEP}" stroke-width=".8"/>')                                    # crease
        body.append(D.flat([(72, sy - 6), (80, sy + 7), (88, sy - 6)], CREAM, S(32)))
    # ---- strap and satchel (the carrier's identity)
    bag = 'url(#air)' if k == 'b' else KRAFT2
    body.append(D.piece([(sx0 + 2, sy - 6), (sx0 + 9, sy - 7), (sx1 + 6, hipy - 14), (sx1 + 1, hipy - 10)], KRAFT3 if k != 'c' else BROWN, S(40)))
    bx, by = sx1 - 6, hipy - 26
    body.append(D.piece(box(bx, by, 30, 26, 4), bag, S(41), big=(k == 'b')))
    body.append(D.piece([(bx - 1, by), (bx + 31, by), (bx + 31, by + 11), (bx + 15, by + 15), (bx - 1, by + 11)], KRAFT3 if k != 'b' else KRAFT2, S(42)))
    body.append(f'<circle cx="{bx + 15}" cy="{by + 12}" r="2.4" fill="{RED}"/>')

    # ---- head: ears, face, hair tufts under the cap, cap with an envelope badge
    head = []
    head.append(D.piece(ring(hx - rx + 1, hy + 4, 6, 7, 7), KRAFT, S(50)))
    head.append(D.piece(ring(hx + rx - 1, hy + 4, 6, 7, 7), KRAFT, S(51)))
    head.append(D.piece(box(hx - rx, hy - ry, 2 * rx, 2 * ry, 17) if k == 'c' else ring(hx, hy, rx, ry, 14), KRAFT, S(52), big=(k == 'b')))
    if k == 'c':   # the fold down the face: the far half a shade darker
        head.append(f'<path d="M80 {hy - ry}C{hx + rx * 1.3} {hy - ry} {hx + rx * 1.3} {hy + ry} 80 {hy + ry}z" fill="{INK}" opacity=".08"/>')
    hair = BROWN2 if k != 'c' else INK2
    head.append(D.piece([(hx - rx + 2, hy - 6), (hx - rx + 4, hy - 18), (hx - 6, hy - ry + 2), (hx - 8, hy - 12), (hx - rx + 10, hy - 6)], hair, S(53)))
    head.append(D.piece([(hx + rx - 2, hy - 6), (hx + rx - 4, hy - 18), (hx + 6, hy - ry + 2), (hx + 8, hy - 12), (hx + rx - 10, hy - 6)], hair, S(54)))
    ex, ey = 10, hy + 2
    face = P['face']
    if face == 'sleep':
        head.append(f'<path d="M{hx - ex - 4} {ey}q4 3 8 0M{hx + ex - 4} {ey}q4 3 8 0" fill="none" stroke="{INK}" stroke-width="2" stroke-linecap="round"/>')
    else:
        head.append(f'<path d="{blob(ring(hx - ex, ey, 2.9, 3.4, 6), S(55), .2)}" fill="{INK}"/><path d="{blob(ring(hx + ex, ey, 2.9, 3.4, 6), S(56), .2)}" fill="{INK}"/>')
        head.append(f'<circle cx="{hx - ex + 1}" cy="{ey - 1.2}" r=".9" fill="{CREAM}"/><circle cx="{hx + ex + 1}" cy="{ey - 1.2}" r=".9" fill="{CREAM}"/>')
    head.append(D.flat(ring(hx - ex - 7, ey + 9, 5, 3.6, 7), BLUSH, S(57)))
    head.append(D.flat(ring(hx + ex + 7, ey + 9, 5, 3.6, 7), BLUSH, S(58)))
    my = ey + 9
    if face == 'smile':   # a wide open smile: a dark cut with a tongue piece
        head.append(f'<path d="{blob([(hx - 9, my - 1), (hx + 9, my - 1), (hx + 6, my + 8), (hx, my + 10), (hx - 6, my + 8)], S(59), .2)}" fill="{INK2}"/>')
        head.append(f'<path d="{blob(ring(hx, my + 6, 4.5, 2.4, 6), S(60), .2)}" fill="{BLUSH}"/>')
    elif face == 'o':
        head.append(f'<path d="{blob(ring(hx + 2, my + 3, 3.4, 4, 7), S(59), .2)}" fill="{INK2}"/>')
        head.append(f'<path d="M{hx - ex - 5} {ey - 9}l8 -2M{hx + ex - 2} {ey - 11}l7 3" stroke="{INK2}" stroke-width="2" stroke-linecap="round"/>')
    else:
        head.append(f'<path d="M{hx - 5} {my + 1}q5 4 10 0" fill="none" stroke="{INK2}" stroke-width="2" stroke-linecap="round"/>')
    # cap: crown, band, visor, badge
    cap_col, band = (D.uniform if k != 'b' else SLATE), (D.uniform2 if k != 'c' else DEEP)
    top = hy - ry
    if k == 'b':   # a flat cap with a wide visor, torn
        head.append(D.piece([(hx - rx - 4, top + 14), (hx - rx + 2, top - 4), (hx + rx - 2, top - 6), (hx + rx + 6, top + 12)], cap_col, S(61), big=True))
        head.append(D.piece(box(hx - rx - 8, top + 10, 2 * rx + 16, 7, 3.5), band, S(62)))
    else:
        head.append(D.piece([(hx - rx + 1, top + 16), (hx - rx + 4, top - 2), (hx, top - 9), (hx + rx - 4, top - 2), (hx + rx - 1, top + 16)], cap_col, S(61)))
        head.append(D.piece(box(hx - rx - 3, top + 12, 2 * rx + 6, 7, 3.5), band, S(62)))
        head.append(D.piece([(hx - 16, top + 17), (hx + 16, top + 17), (hx + 12, top + 23), (hx - 12, top + 23)], band, S(63)))   # visor
    head.append(D.flat(box(hx - 6, top - 1, 12, 9, 1), CREAM, S(64)))
    head.append(f'<path d="M{hx - 5} {top}L{hx} {top + 4}L{hx + 5} {top}" fill="none" stroke="{BROWN}" stroke-width="1"/>')

    body.append(f'<g class="head" transform="rotate({P["tilt"]} {hx} {sy - 4})">{"".join(head)}</g>')
    if not arm_apart:
        body.append(limb(sx1, sy, P['ra'], arm(held_r), 'ra'))

    if P.get('extra') == 'q':   # a cut-paper question mark
        parts_after = D.piece([(118, 34), (122, 22), (134, 18), (144, 26), (140, 38), (132, 42), (131, 50), (124, 50), (124, 40), (134, 32), (130, 26), (124, 30)], KRAFT2 if k != 'c' else CREAM, S(70))
        parts_after += D.piece(ring(128, 58, 3.6, 3.6, 7), KRAFT2 if k != 'c' else CREAM, S(71))
    elif P.get('extra') == 'hero':  # letters fluttering up from the satchel
        parts_after = letter(132, 52, 18, 18, 5, D) + letter(144, 82, -12, 14, 6, D)
    elif pose == 'rest':  # a cut "z"
        parts_after = D.piece([(116, 30), (128, 30), (119, 40), (128, 40), (128, 43), (114, 43), (123, 33), (116, 33)], SLATE if k != 'c' else CREAM, S(72))
    else:
        parts_after = ''

    dy = 14 if sit else lift
    cls = ' class="bob"' if P.get('move') == 'carry' else ''
    fig = f'<g{cls} transform="translate(0 {dy})">' + ''.join(body) + '</g>'
    ground = ''
    if k == 'c' and ground_on:   # the pop-up tab the figure stands on
        ground = D.piece([(34, 190), (126, 190), (136, 198), (24, 198)], KRAFT2, S(80))
    if k == 'a' and not sit:   # a torn kraft scrap underfoot
        ground = f'<g filter="url(#s)"><path d="{tear([(30, 188), (130, 186), (132, 196), (28, 197)], S(81) + 50, .8, 3.4, 1.2)}" fill="{CREAM}"/><path d="{tear([(30, 188), (130, 186), (132, 196), (28, 197)], S(81), .8, 3.4)}" fill="{KRAFT2}"/></g>'
    return ground + ''.join(parts) + fig + parts_after


def front_arm(D, pose):
    """The waving arm alone, in the body's place (for drawing it outside the grain filter)."""
    full = figure(D, pose)
    i = full.index(f'<g transform="translate({D.sh["x"][1]} {D.sh["y"]})"><g class="ra"')
    P = POSES[pose]
    dy = 14 if P.get('sit') else P.get('lift', 0)
    # the arm's own nested groups close with its last two </g>; find them by walking the depth
    depth, j = 0, i
    while True:
        o, c = full.find('<g', j), full.find('</g>', j)
        if o != -1 and o < c:
            depth += 1; j = o + 2
        else:
            depth -= 1; j = c + 4
            if depth == 0:
                break
    return f'<g transform="translate(0 {dy})">{full[i:j]}</g>'


def root(vb, w, h, style, defs):
    # width and height give the <img> an intrinsic size before CSS sizes it (fullstack-engineer)
    d = f'<defs>{defs}</defs>' if defs else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}">{style}{d}'


def svg(D, pose, still=False):
    motion = '' if still else MOTION.get(POSES[pose].get('move'), '')
    if D.key == 'c' and motion:
        D.baked = True
    inner = figure(D, pose)
    style = f'<style>{motion}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>' if motion else ''
    g = inner
    if D.grain:
        # Grain is one filter pass over the figure, never over anything that moves (a filtered ancestor of a moving part
        # is re-run every frame). Wave: the waving arm is drawn outside the filtered group. Carry: the whole body bobs,
        # so the moving file has no grain and its still twin does; at app sizes the specks are below notice.
        if not motion:
            g = f'<g filter="url(#g)">{inner}</g>'
        elif POSES[pose]['move'] == 'wave':
            g = f'<g filter="url(#g)">{figure(D, pose, arm_apart=True)}</g>{front_arm(D, pose)}'
    if D.key != 'c':   # a and b are frozen as committed at e2d0b8f (D-175 picked c), byte for byte
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">{style}<defs>{D.filters}</defs>{g}</svg>'
    out = root('0 0 160 200', 160, 200, style, '' if D.baked else D.filters) + g + '</svg>'
    D.baked = False
    return out


def send_svg(D, still=False):
    """The sending moment: the postie walks with the bundle while six letters orbit and settle into an arc overhead
    (Headway's orbiting cards, as cut paper). Finite: done by 4 s; the still twin is the end state."""
    if D.key == 'c' and not still:
        D.baked = True
    fig = figure(D, 'carry')
    r = 100
    letters = ''.join(letter(80 + r * math.cos(math.radians(a)), 112 + r * .98 * math.sin(math.radians(a)), round((a - 270) * .5), 20, 10 + i, D)
                      for i, a in enumerate((196, 224, 252, 288, 316, 344)))
    motion = '' if still else (MOTION['carry'] + '.orb{transform-origin:80px 112px;animation:o 3.6s cubic-bezier(.2,.7,.2,1) .1s both}'
                               '@keyframes o{from{transform:rotate(-300deg) scale(.4);opacity:0}25%{opacity:1}}')
    style = f'<style>{motion}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>' if motion else ''
    if D.key != 'c':
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -8 220 208">{style}<defs>{D.filters}</defs>'
                f'{fig}<g class="orb">{letters}</g></svg>')
    out = root('-30 -8 220 208', 220, 208, style, '' if D.baked else D.filters) + f'{fig}<g class="orb">{letters}</g></svg>'
    D.baked = False
    return out


# ---- D-198: pedalling. The crank turns about CRANK; each foot sits on a pedal on the crank circle; thigh and shin angles
# come from two-link inverse kinematics (knee forward), the far leg half a turn behind the near one.
CRANK, CR = (86, 176), 9         # crank centre and arm length, in the rider's 160 x 200 box
THIGH, SHIN = 21, 21
CRANK_END = 30                   # the crank's angle when the bicycle stops (degrees, clockwise from 3 o'clock)


def pedal(deg):
    a = math.radians(deg)
    return CRANK[0] + CR * math.cos(a), CRANK[1] + CR * math.sin(a)


def leg_ik(hip, deg):
    """(thigh rotation, shin rotation relative to the thigh) in degrees, as rotate() on a limb that hangs down at 0."""
    px, py = pedal(deg)
    dx, dy = px - hip[0], py - hip[1]
    d = min(math.hypot(dx, dy), THIGH + SHIN - .01)
    base = math.atan2(dy, dx)
    alpha = math.acos(max(-1, min(1, (THIGH ** 2 + d ** 2 - SHIN ** 2) / (2 * THIGH * d))))
    t = base - alpha                                      # knee forward (towards +x, the way the bicycle goes)
    kx, ky = hip[0] + THIGH * math.cos(t), hip[1] + THIGH * math.sin(t)
    sphi = math.atan2(py - ky, px - kx)
    return math.degrees(t) - 90, math.degrees(sphi - t)


def ride_leg(D, side, hip, crank, S):
    """One leg on the pedal: side 1 is the near leg (on the crank angle), side 0 the far leg (half a turn on), which is
    drawn behind the frame and a shade darker, as the far side (D-199)."""
    th, sh = leg_ik(hip, crank + (0 if side else 180))
    K, K2, CR_ = (KRAFT, KRAFT2, CREAM) if side else (darker(KRAFT, .84), darker(KRAFT2, .84), darker(CREAM, .84))
    thigh = D.piece(box(-5.5, -4, 11, THIGH + 6, 5), K, S(10 + side)) + f'<path d="M0 -4h5.5v{THIGH + 6}H0z" fill="{INK}" opacity=".16"/>'
    shin = (D.piece(box(-5, -3, 10, SHIN + 1, 5), K, S(30 + side)) + D.flat(ring(0, 0, 3.6, 3, 7), K2, S(12 + side))
            + D.flat(box(-5, SHIN - 9, 10, 5, 2), CR_, S(14 + side)) + f'<path d="M0 -3h5v{SHIN + 1}H0z" fill="{INK}" opacity=".16"/>'
            + D.piece([(-6, SHIN - 4), (6, SHIN - 4), (10, SHIN - 1), (10, SHIN + 3), (-6, SHIN + 3)], INK2, S(16 + side)))
    return (f'<g transform="translate({n(hip[0])} {n(hip[1])})"><g class="th{side}" transform="rotate({th:.1f})">{thigh}'
            f'<g transform="translate(0 {THIGH})"><g class="sh{side}" transform="rotate({sh:.1f})">{shin}</g></g></g></g>')


def crank_svg(D, deg, near=True):
    """One crank arm and its pedal about CRANK, turned to deg (class crank, for the motion). The near arm points along deg
    and sits in front of the frame; the far arm points the other way and sits behind it, a shade darker (D-199)."""
    x, col, i = (CR, INK2, 0) if near else (-CR, darker(INK2, .8), 1)
    arm = (f'<path d="{blob(tube(0, 0, x, 0, 1.6), 4300 + i, .1)}" fill="{col}"/>'
           f'<path d="{blob(box(x - 4, -1.6, 8, 3.2, 1.2), 4310 + i, .1)}" fill="{col}"/>')   # the pedal
    return f'<g transform="translate({CRANK[0]} {CRANK[1]})"><g class="crank" transform="rotate({deg})">{arm}</g></g>'


def far_side(D, crank):
    """What sits behind the frame: the far crank arm and pedal, and the far leg on it (D-199)."""
    S = lambda i: ord(D.key) * 131 + i
    return crank_svg(D, crank, near=False) + ride_leg(D, 0, (D.hip['x'][0], D.hip['y']), crank, S)


def leg_keyframes(name, side, hip, angles, times=None):
    """@keyframes for one leg's thigh and shin following the crank through angles (times: 0..1 for each, default even)."""
    times = times or [i / (len(angles) - 1) for i in range(len(angles))]
    kt, ks = '', ''
    for t, a in zip(times, angles):
        th, sh = leg_ik(hip, a + (0 if side else 180))
        kt += f'{t * 100:.2f}%{{transform:rotate({th:.1f}deg)}}'
        ks += f'{t * 100:.2f}%{{transform:rotate({sh:.1f}deg)}}'
    return f'@keyframes {name}t{side}{{{kt}}}@keyframes {name}s{side}{{{ks}}}'


def tube(x1, y1, x2, y2, w=2.3, c=1.0):
    """A strip of card from one point to another (a bicycle tube), as eight points so its sides stay straight."""
    L = math.hypot(x2 - x1, y2 - y1)
    nx, ny = -(y2 - y1) / L * w, (x2 - x1) / L * w
    P = [(x1 + nx, y1 + ny), (x2 + nx, y2 + ny), (x2 - nx, y2 - ny), (x1 - nx, y1 - ny)]
    out = []
    for i, (px, py) in enumerate(P):
        for qx, qy in (P[i - 1], P[(i + 1) % 4]):
            d = math.hypot(qx - px, qy - py)
            out.append((px + (qx - px) * c / d, py + (qy - py) * c / d))
    return [out[1], out[2], out[3], out[4], out[5], out[6], out[7], out[0]]


def bicycle(D, crank=CRANK_END):
    """A cut-card bicycle in the rider's own coordinates (the figure's 160 x 200 box): wheels at y 180, seat under the hips,
    bars at the right hand. Each wheel's spokes are a group of their own (class spin) so they can turn."""
    S = lambda i: 4000 + i
    out = []
    for i, cx in enumerate((34, 140)):
        out.append(D.piece(ring(cx, 183, 25, 25, 18), INK2, S(i)))
        out.append(D.piece(ring(cx, 183, 19.5, 19.5, 16), KRAFT, S(10 + i)))
        spokes = ''.join(f'<path d="{blob(tube(cx - 18 * math.cos(a), 183 - 18 * math.sin(a), cx + 18 * math.cos(a), 183 + 18 * math.sin(a), 1), S(20 + i * 3 + j), .1)}" fill="{BROWN}"/>'
                         for j, a in enumerate((0, math.pi / 3, 2 * math.pi / 3)))
        out.append(f'<g class="spin">{spokes}<circle cx="{cx}" cy="183" r="3.4" fill="{BROWN}"/></g>')
    for j, (a, b) in enumerate([((34, 183), (78, 150)), ((78, 150), (86, 176)), ((86, 176), (34, 183)), ((86, 176), (124, 134)),
                                ((78, 150), (124, 134)), ((124, 134), (140, 183)), ((124, 134), (128, 114)), ((120, 114), (138, 111))]):
        out.append(D.piece(tube(*a, *b), BROWN if j < 6 else INK2, S(40 + j)))
    out.append(D.piece(box(66, 145, 22, 6, 3), INK2, S(60)))   # the seat
    out.append(D.piece(ring(CRANK[0], CRANK[1], 7, 7, 12), BROWN2, S(70)))   # the chainring, in the frame's plane
    out.append(crank_svg(D, crank))
    return ''.join(out)


# D-195, simplified by D-196 and D-197: the postie cycles in and stays on the bicycle. Seconds: rides in 0.5-2.6 and stops on
# the road; an envelope leaves the satchel every 0.25 s while it rides (0.7-2.45) and none after it stops; each flies an arc
# for 1.2 s and fades away in the air. Everything ends by 3.65 s; the still twin is the end frame: the postie on the bicycle.
RIDE = (0.5, 2.1, -330)            # start, duration, start offset in px
EASE = (.2, .7, .25, 1)            # the ride's cubic-bezier
STOP_X = 150                       # where the bicycle stops (its group's x)
SATCHEL = (113 + STOP_X, 131 + 4)  # the satchel on the stopped bicycle
EMIT = [0.7 + i * 0.25 for i in range(8)]
ARCS = [(78, 66, -20), (96, 52, -8), (70, 80, -26), (104, 60, 4), (86, 46, -12), (64, 74, -30), (100, 58, -16), (82, 70, 2)]   # back, arc top y, end y offset


def ease_at(p):
    """Progress of the ride's cubic-bezier at time fraction p (solved for x by bisection)."""
    x1, y1, x2, y2 = EASE
    bez = lambda t, a, b: 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if bez(mid, x1, x2) < p else (lo, mid)
    return bez((lo + hi) / 2, y1, y2)


def ease_inv(y):
    """Time fraction at which the ride's ease reaches progress y (so the legs, keyed in time, follow the eased crank)."""
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if ease_at(mid) < y else (lo, mid)
    return (lo + hi) / 2


TURNS = 3   # crank turns while riding in


def satchel_at(t):
    start, dur, off = RIDE
    p = min(1, max(0, (t - start) / dur))
    return SATCHEL[0] + off * (1 - ease_at(p)), SATCHEL[1]


def flights():
    """Each envelope (D-197): start (the satchel when it leaves), arc top, end, end angle, fades out (always). Every one flies
    up out of the satchel and fades away in the air; none lands or stays."""
    out = []
    for i, t in enumerate(EMIT):
        sx, sy = satchel_at(t)
        # D-200: every envelope arcs back, away from the way the bicycle goes, so the stream trails behind the rider;
        # each arc a little different (how far back, how high, where it fades) so the stream doesn't look mechanical
        back, high, fall = ARCS[i]
        top = (sx - back * .45, high)
        end = (sx - back, high + fall)
        out.append((t, (round(sx), round(sy)), (round(top[0]), round(top[1])), (round(end[0]), round(end[1])), (-14, 9, -6, 12, -10, 15, -4, 8)[i], True))
    return out


def arrive_svg(D, still=False):
    """The postie cycles in and stops on the bicycle; envelopes stream from the satchel while it rides and fade away
    (D-196, D-197). One file,
    one timeline; no filters in the moving file (baked shadows, D-174)."""
    D.baked = not still
    rider = f'<g class="rb">{figure(D, "ride", ground=False)}</g>'
    ride = f'<g transform="translate({STOP_X} 4)"><g class="ride">{far_side(D, CRANK_END)}{bicycle(D)}{rider}</g></g>'
    lets = ''
    F = flights()
    for i, (t, st, top, (x, y), a, drift) in enumerate(F):
        if still and drift:
            continue
        lets += f'<g class="l{i}" transform="translate({x} {y}) rotate({a})">{letter(0, 0, 0, 18, 30 + i, D)}</g>'
    D.baked = False
    if still:
        return root('0 0 380 214', 380, 214, '', D.filters) + lets + ride + '</svg>'
    start, dur, off = RIDE
    ease = 'cubic-bezier(' + ','.join(f'{v:g}' for v in EASE) + ')'
    kf = ''
    for i, (t, (sx, sy), (mx, my), (x, y), a, drift) in enumerate(F):
        kf += (f'.l{i}{{animation:l{i} 1.2s ease-in-out {t:.2f}s both}}'
               f'@keyframes l{i}{{0%{{transform:translate({sx}px,{sy}px) scale(.4);opacity:0}}12%{{opacity:1}}'
               f'50%{{transform:translate({mx}px,{my}px) rotate({-a * 3}deg)}}'
               f'60%{{opacity:1}}100%{{transform:translate({x}px,{y}px) rotate({a}deg);opacity:0}}}}')
    css = (f'.ride{{animation:in {dur}s {ease} {start}s both}}@keyframes in{{from{{transform:translateX({off}px)}}}}'
           f'.spin{{transform-box:fill-box;transform-origin:center;animation:sp {dur}s {ease} {start}s both}}@keyframes sp{{from{{transform:rotate(-1000deg)}}}}'
           # D-198: the crank turns TURNS times on the ride's own ease; each leg is keyed 12 times a turn at the moments the
           # eased crank reaches those angles, so the feet stay on the pedals the whole way (linear between keys)
           f'.crank{{animation:cr {dur}s {ease} {start}s both}}@keyframes cr{{from{{transform:rotate({CRANK_END - 360 * TURNS}deg)}}}}'
           + ''.join(f'.th{sd}{{animation:at{sd} {dur}s linear {start}s both}}.sh{sd}{{animation:as{sd} {dur}s linear {start}s both}}' for sd in (0, 1))
           + ''.join(leg_keyframes('a', sd, hip, [CRANK_END - 360 * TURNS + 360 * TURNS * k / (12 * TURNS) for k in range(12 * TURNS + 1)],
                                   [ease_inv(k / (12 * TURNS)) for k in range(12 * TURNS + 1)]) for sd, hip in ((0, (D.hip['x'][0], D.hip['y'])), (1, (D.hip['x'][1], D.hip['y']))))
           + kf)
    style = f'<style>{css}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>'
    # envelopes in front: they come out of the satchel, which is in front of the body (D-197: none stays)
    return root('0 0 380 214', 380, 214, style, '') + ride + lets + '</svg>'


def ride_loop_svg(D, still=False):
    """D-198: the status page's sending animation. The postie rides in place (wheels and crank turning, legs pedalling,
    feet on the pedals) while envelopes stream from the satchel and fade, as on the landing. It loops for as long as the
    page shows it moving; the page swaps to the still twin to pause it (the officer's Pause, a failed refresh, Sent) and
    for reduced motion. No filters in the moving file (baked shadows, D-174)."""
    D.baked = not still
    rider = figure(D, 'ride', ground=False, crank=0)
    envs = '' if still else ''.join(f'<g class="e{i}" transform="translate(113 131) scale(.4)" opacity="0">{letter(0, 0, 0, 18, 50 + i, D)}</g>' for i in range(4))
    body = far_side(D, 0) + bicycle(D, crank=0) + rider + envs
    D.baked = False
    vb = '-110 10 290 200'
    if still:
        return root(vb, 290, 200, '', D.filters) + body + '</svg>'
    T = 0.8   # one crank turn, and one wheel turn
    hips = ((0, (D.hip['x'][0], D.hip['y'])), (1, (D.hip['x'][1], D.hip['y'])))
    css = (f'.crank{{animation:cl {T}s linear infinite}}@keyframes cl{{to{{transform:rotate(360deg)}}}}'
           f'.spin{{transform-box:fill-box;transform-origin:center;animation:sp {T}s linear infinite}}@keyframes sp{{to{{transform:rotate(360deg)}}}}'
           + ''.join(f'.th{sd}{{animation:lt{sd} {T}s linear infinite}}.sh{sd}{{animation:ls{sd} {T}s linear infinite}}' for sd, _ in hips)
           + ''.join(leg_keyframes('l', sd, hip, [30 * k for k in range(13)]) for sd, hip in hips))
    ends = [((10, 84), (-80, 46)), ((-10, 66), (-100, 22)), ((20, 100), (-70, 80)), ((-20, 80), (-104, 60))]   # arc top, end: all back, behind the rider
    durs, delays = (2.0, 2.3, 1.8, 2.15), (0, -.6, -1.1, -1.55)   # D-200: uneven, so the stream doesn't look mechanical
    for i, ((mx, my), (x, y)) in enumerate(ends):
        css += (f'.e{i}{{animation:f{i} {durs[i]:g}s ease-out {delays[i]:g}s infinite}}'
                f'@keyframes f{i}{{0%{{transform:translate(113px,131px) scale(.4);opacity:0}}12%{{opacity:1}}'
                f'50%{{transform:translate({mx}px,{my}px) rotate({(-1) ** i * 30}deg)}}60%{{opacity:1}}'
                f'100%{{transform:translate({x}px,{y}px) rotate({(-1) ** i * 12}deg);opacity:0}}}}')
    style = f'<style>{css}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>'
    return root(vb, 290, 200, style, '') + body + '</svg>'


def gz(s):
    return len(gzip.compress(s.encode(), 9))


def write():
    sizes = {}
    for k, D in DIRS.items():
        if k != 'c':   # D-175: the human picked c; a and b stay as committed (e2d0b8f) for history
            continue
        out = f'{OUT}/{k}/poses'
        os.makedirs(out, exist_ok=True)
        for pose in POSES:
            if pose == 'ride':
                continue
            s = svg(D, pose)
            open(f'{out}/{pose}.svg', 'w').write(s)
            sizes[f'{k}/{pose}'] = gz(s)
            if POSES[pose].get('move'):
                st = svg(D, pose, still=True)
                open(f'{out}/{pose}-still.svg', 'w').write(st)
                sizes[f'{k}/{pose}-still'] = gz(st)
        for still in (False, True):
            t = send_svg(D, still)
            name = 'send-still' if still else 'send'
            open(f'{out}/{name}.svg', 'w').write(t)
            sizes[f'{k}/{name}'] = gz(t)
        for still in (False, True):
            t = ride_loop_svg(D, still)
            name = 'ride-loop-still' if still else 'ride-loop'
            open(f'{out}/{name}.svg', 'w').write(t)
            sizes[f'{k}/{name}'] = gz(t)
        for still in (False, True):
            t = arrive_svg(D, still)
            name = 'arrive-still' if still else 'arrive'
            open(f'{out}/{name}.svg', 'w').write(t)
            sizes[f'{k}/{name}'] = gz(t)
        sizes[f'{k}/filters'] = gz(D.filters)
    return sizes


if __name__ == '__main__':
    for k, v in write().items():
        print(f'{k:16} {v:5} B gzip')
