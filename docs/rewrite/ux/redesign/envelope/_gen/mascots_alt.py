"""Mascot alternatives (human, 2026-11-23): the letter carrier (option 1) against four other paper-cut characters, each in the
same four working poses (wave, carry, puzzled, rest), at large and 64 px, with a sketch of each in a landing hero scene.
Same build rules as mascot.py: flat cut shapes in layer groups, each layer with the one paper filter (#pc, from mascot.SHEET),
Envelope palette only, decorative (aria-hidden). Poses are the same parts turned or swapped, so each can be animated later."""
import gzip
import re
from mascot import figure as carrier

K, K2, NAVY, DEEP, INK, INK2, PAPER, RED, PAPER3 = '#ead9bc', '#dfc9a4', '#1f2f5c', '#142045', '#221d17', '#3a3229', '#fffcf6', '#c8402a', '#efe8da'
L = lambda *parts: f'<g filter="url(#pc)">{"".join(parts)}</g>'          # one cut layer
p = lambda d, f, extra='': f'<path d="{d}" fill="{f}"{extra}/>'
c = lambda x, y, r, f: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}"/>'
e = lambda x, y, rx, ry, f, extra='': f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{f}"{extra}/>'
s = lambda d, col, w=2: f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>'
rot = lambda a, x, y, *parts: f'<g transform="rotate({a} {x} {y})">{"".join(parts)}</g>'
Q = lambda x, y, sc=1: f'<g transform="translate({x} {y}) scale({sc})">{p("M3 9q0-8 8-8t8 7q0 5-6 8-2 1-2 5h-5q0-6 4-8 4-2 4-5 0-3-3-3t-3 4z", NAVY)}{c(9, 27, 3, NAVY)}</g>'
LETTER = lambda x, y, a=0, w=26: rot(a, x + w / 2, y + w * .33, f'<rect x="{x}" y="{y}" width="{w}" height="{w * .66:.1f}" rx="1.5" fill="{PAPER}"/>',
                                     s(f'M{x + 1} {y + 1}l{w / 2 - 1} {w * .36:.1f} {w / 2 - 1} {-w * .36:.1f}', '#8a7e6b', 1), f'<rect x="{x + w * .7:.1f}" y="{y + 2}" width="{w * .2:.1f}" height="{w * .2:.1f}" fill="{RED}"/>')
CLOSED = lambda x, y: s(f'M{x - 3} {y}q3 2.5 6 0', INK, 2)


def wrap(inner, vb='0 0 160 160'):
    return f'<svg class="mascot" viewBox="{vb}" aria-hidden="true" focusable="false">{inner}</svg>'


# ---------------------------------------------------------------- 2. Otter
def otter(pose):
    tail_up = pose in ('carry',)
    tail = p('M84 124q36 4 58 -16q-14 26 -56 30z' if tail_up else 'M80 126q34 4 60 22q-32 2 -62 -12z', INK2)
    legs = e(66, 146, 10, 6, INK2) + e(92, 146, 10, 6, INK2)
    body = e(79, 108, 27, 35, INK2) + e(79, 116, 17, 25, K)
    strap = p('M58 86l6-3 38 46-6 4z', K2)
    bag = f'<rect x="92" y="114" width="26" height="20" rx="3" fill="{K}"/>' + p('M92 117q0-3 3-3h20q3 0 3 3v6l-13 4-13-4z', K2) + c(105, 125, 2.2, RED)
    eyes = (CLOSED(70, 58) + CLOSED(88, 58)) if pose == 'rest' else (c(70, 58, 2.8, INK) + c(88, 58, 2.8, INK))
    head = (c(79, 64, 23, INK2) + c(60, 47, 6, INK2) + c(98, 47, 6, INK2) + c(60, 47, 3, K2) + c(98, 47, 3, K2) + e(79, 73, 14, 10, K)
            + e(79, 67, 4.5, 3.2, INK) + s('M73 75q6 4 12 0', INK, 1.8) + eyes + s('M65 72h-10M65 75l-9 2M93 72h10M93 75l9 2', K2, 1.2))
    cap = p('M62 46q2-14 17-15 15 1 17 15z', NAVY) + p('M58 45h46q3 0 3 2.5t-3 2.5H58q-3 0-3-2.5t3-2.5z', DEEP) + f'<rect x="75" y="35" width="8" height="7" rx="1" fill="{PAPER}"/><rect x="77" y="37" width="4" height="3" fill="{RED}"/>'
    arm = lambda x, a: rot(a, x, 92, f'<rect x="{x - 6}" y="92" width="12" height="26" rx="6" fill="{INK2}"/>')
    tilt = {'puzzled': 12, 'wave': -5, 'rest': 0}.get(pose, 0)
    if pose == 'rest':  # floating on its back, a letter on its belly: the otter's own resting pose
        inner = (L(p('M0 132q20-8 40 0t40 0 40 0 40 0V160H0z', NAVY)) +
                 L(e(80, 120, 44, 18, INK2), e(80, 114, 32, 10, K)) +
                 L(c(36, 112, 18, INK2), c(30, 96, 5, INK2), c(30, 96, 2.5, K2), e(28, 116, 10, 7, K), e(22, 112, 3.5, 2.6, INK), CLOSED(36, 104), CLOSED(44, 110)) +
                 L(p('M122 118q20-4 30 4q-14 4 -30 2z', INK2), LETTER(66, 100, -6, 30)) +
                 L(p('M0 140q20-8 40 0t40 0 40 0 40 0V160H0z', DEEP)))
        return wrap(inner)
    la, ra = {'wave': (14, -150), 'carry': (-50, 50), 'puzzled': (14, -160)}[pose]
    front = arm(60, la) + arm(98, ra)
    props = ''
    if pose == 'carry':
        props = LETTER(62, 96, -4) + LETTER(66, 90, 3)
    if pose == 'puzzled':
        props = Q(108, 8, 1)
    inner = L(tail) + L(legs) + L(body) + L(strap, bag) + L(rot(tilt, 79, 86, head, cap)) + L(front, props)
    return wrap(inner)


# ---------------------------------------------------------------- 3. Kingfisher
def kingfisher(pose):
    eye = CLOSED(92, 58) if pose == 'rest' else c(92, 57, 3.2, INK) + c(93, 56, 1, PAPER)
    head = c(86, 60, 24, NAVY) + p('M66 70q18 12 36 0q-2 8-18 10-16-2-18-10z', PAPER) + c(101, 55, 3, PAPER) + p('M100 60l34 5-34 7z', INK) + eye
    body = p('M84 80q24 4 24 30t-24 30q-24-4-24-30t24-30z', NAVY) + p('M88 88q14 4 14 22t-14 22q-12-2-12-22t12-22z', PAPER)
    tail = p('M66 130l-18 12 8 6 16-10z', DEEP)
    feet = p('M74 144h8v6h-8zM88 144h8v6h-8z', K2)
    strap = p('M72 84l6-2 30 44-6 3z', K2)
    bag = f'<rect x="96" y="116" width="24" height="18" rx="3" fill="{K}"/>' + p('M96 119q0-3 3-3h18q3 0 3 3v5l-12 4-12-4z', K2) + c(108, 125, 2, RED)
    wing = lambda a: rot(a, 70, 90, p('M70 90q-18 24 -2 50q18-16 14-48z', DEEP))
    tilt = {'puzzled': 14, 'rest': 6}.get(pose, 0)
    if pose == 'carry':  # flying, a letter in the beak
        inner = (L(rot(-14, 80, 100, p('M60 110q-30-34-50-30q20 18 36 40z', DEEP))) +
                 L(rot(-14, 80, 100, tail, body, strap, bag)) +
                 L(rot(-14, 80, 100, head), LETTER(118, 52, 8, 24)) +
                 L(rot(-14, 80, 100, p('M86 104q34-40 60-40q-18 24-44 52z', DEEP))))
        return wrap(inner)
    perch = L(f'<rect x="20" y="148" width="120" height="6" rx="3" fill="{INK2}"/>') if pose == 'rest' else ''
    w = {'wave': -120, 'puzzled': -150, 'rest': 0}[pose]
    props = Q(110, 6, 1) if pose == 'puzzled' else ''
    lean = lambda *x: rot(14, 84, 146, *x)
    inner = perch + L(lean(tail), feet) + L(lean(body)) + L(lean(strap, bag)) + L(lean(rot(tilt, 84, 80, head))) + L(lean(wing(w)), props)
    return wrap(inner)


# ---------------------------------------------------------------- 4. Envelope
def envelope(pose):
    eyes = (CLOSED(68, 92) + CLOSED(92, 92)) if pose == 'rest' else (c(68, 92, 3.4, INK) + c(92, 92, 3.4, INK))
    open_flap = pose in ('wave', 'carry')
    legs = f'<rect x="62" y="122" width="9" height="24" rx="4" fill="{NAVY}"/><rect x="89" y="122" width="9" height="24" rx="4" fill="{NAVY}"/>' + p('M58 142h16v6H56zM86 142h16v6H84z', INK)
    arm = lambda x, a: rot(a, x, 96, f'<rect x="{x - 4}" y="96" width="8" height="28" rx="4" fill="{NAVY}"/>', c(x, 124, 5, K2))
    body = f'<rect x="40" y="70" width="80" height="56" rx="5" fill="{K}"/>' + p('M40 122l40-26 40 26', 'none', f' stroke="{K2}" stroke-width="2"')
    cheeks = c(60, 100, 4, RED + '"' + ' opacity=".3') + c(100, 100, 4, RED + '"' + ' opacity=".3')
    stamp = f'<rect x="100" y="74" width="14" height="16" rx="1" fill="{PAPER}"/><rect x="103" y="77" width="8" height="10" fill="{RED}"/>'
    flap = (p('M40 72l40-30 40 30z', K2) + s('M70 106q10 8 20 0', INK, 2.2)) if open_flap else p('M40 72l40 32 40-32z', K2)
    peek = (LETTER(56, 56, -10, 24) + LETTER(80, 54, 8, 24)) if pose == 'carry' else ''
    if pose == 'rest':  # lying flat, eyes shut
        inner = (L(f'<rect x="22" y="112" width="116" height="38" rx="5" fill="{K}"/>', p('M22 114l58 20 58-20z', K2), f'<rect x="118" y="116" width="12" height="13" rx="1" fill="{PAPER}"/><rect x="121" y="118" width="6" height="8" fill="{RED}"/>') +
                 L(CLOSED(62, 138), CLOSED(96, 138), c(54, 142, 3, RED + '"' + ' opacity=".3'), c(104, 142, 3, RED + '"' + ' opacity=".3')) +
                 L(f'<rect x="10" y="150" width="140" height="4" rx="2" fill="{K2}"/>'))
        return wrap(inner)
    la, ra = {'wave': (20, -150), 'carry': (24, -24), 'puzzled': (20, -165)}[pose]
    tilt = 10 if pose == 'puzzled' else 0
    props = Q(112, 18, 1) if pose == 'puzzled' else ''
    inner = L(legs) + L(arm(40, la)) + L(rot(tilt, 80, 120, peek, body, flap, eyes, cheeks, stamp)) + L(arm(120, ra), props)
    return wrap(inner)


# ---------------------------------------------------------------- 5. Paper plane
def plane(pose):
    eye = CLOSED(118, 74) if pose == 'rest' else c(118, 73, 3.4, INK) + c(119, 72, 1.1, PAPER)
    body = (p('M30 70l112 6-112 34z', PAPER) + p('M30 70l112 6-70 6z', PAPER3) + s('M30 86l112-10', K2, 1.2)
            + p('M30 110l42-28 8 4-36 30z', NAVY) + eye + c(112, 82, 3, RED + '"' + ' opacity=".35'))
    trail = lambda d: s(d, '#8a7e6b', 2) .replace('stroke-linecap', 'stroke-dasharray="3 6" stroke-linecap')
    if pose == 'rest':
        inner = L(f'<rect x="8" y="140" width="144" height="5" rx="2.5" fill="{K2}"/>') + L(f'<g transform="translate(0 34) rotate(6 86 90)">{body}</g>')
        return wrap(inner)
    if pose == 'wave':
        inner = L(trail('M4 120q20-16 26-30')) + L(rot(-12, 86, 90, body, p('M72 82l30-34 6 4-26 34z', NAVY)))
    elif pose == 'carry':
        inner = L(trail('M30 92q-8 20 -10 30')) + L(LETTER(4, 120, -8, 30)) + L(rot(-4, 86, 90, body))
    else:
        inner = L(trail('M40 120q-30 0-30-26t26-24q30 4 20 30')) + L(rot(14, 86, 90, body)) + L(Q(124, 20, 1))
    return wrap(inner)


def carrier_pose(pose):
    return carrier({'wave': 'wave', 'carry': 'walk', 'puzzled': 'puzzled', 'rest': 'sit'}[pose])


OPTIONS = [
    ('carrier', 'Letter carrier', carrier_pose, 'The current mascot: a calm, pinned-together postie in navy who does the job by the book, which is what Postman promises.'),
    ('otter', 'Otter postie', otter, 'A local otter in a postie’s cap: friendly, quick and a little cheeky, and it rests floating on its back with a letter on its belly.'),
    ('kingfisher', 'Kingfisher courier', kingfisher, 'A collared kingfisher, seen all over Singapore, sharp and direct: it flies the letter straight to the right address.'),
    ('envelope', 'Envelope', envelope, 'The letter itself, with a flap that opens like a smile; the most literal, and it ties straight into the app’s envelope look.'),
    ('plane', 'Paper plane', plane, 'An origami plane that folds into the paper world: fast and light, with no person or animal to read anything into.'),
]
POSES4 = [('wave', 'Waving hello'), ('carry', 'Carrying letters'), ('puzzled', 'Puzzled'), ('rest', 'Resting')]


def gz(svg):
    return len(gzip.compress(re.sub(r'\s+', ' ', svg).encode(), 9))
