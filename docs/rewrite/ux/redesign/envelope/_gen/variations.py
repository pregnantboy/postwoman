"""Mascot variations (human, 2026-11-23: "variations of the postman mascot, not animals"). Option 1 is the current letter
carrier (mascot.py); options 2-5 are other takes on the same human postie, varying proportions, paper-cut technique, kit and
personality. One builder, many settings: every take is the same parts (legs, body, arms on shoulder pins, head, hat, satchel)
so each can be posed and animated like option 1. Envelope palette only; kraft-paper face and hands; decorative."""
from mascot import figure as carrier
from mascots_alt import K, K2, NAVY, DEEP, INK, INK2, PAPER, RED, PAPER3, p, c, e, s, rot, Q, LETTER, CLOSED, gz

# Filters and papers each take needs, beyond mascot.SHEET's #pc (kept once per page).
DEFS = f'''<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <filter id="torn" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="1.4" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n"/>
    <feDisplacementMap in="d" in2="n" scale="4" result="dd"/>
    <feFlood flood-color="{PAPER}"/><feComposite in2="dd" operator="in" result="fibre"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" result="g"/>
    <feMerge result="m"><feMergeNode in="fibre"/><feMergeNode in="g"/></feMerge>
    <feDropShadow in="m" dx="0" dy="1.6" stdDeviation="1.1" flood-color="{INK}" flood-opacity="0.3"/>
  </filter>
  <pattern id="ruled" width="8" height="7" patternUnits="userSpaceOnUse"><rect width="8" height="7" fill="{PAPER}"/><path d="M0 6.5h8" stroke="#b9c3df" stroke-width="1"/></pattern>
  <pattern id="airmail" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="{PAPER}"/><rect width="4" height="16" fill="{RED}"/><rect x="8" width="4" height="16" fill="{NAVY}"/></pattern>
  <pattern id="lining" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="{NAVY}"/><path d="M0 10L10 0M-2 2l4-4M8 12l4-4" stroke="{DEEP}" stroke-width="2.4"/></pattern>
</defs></svg>'''

BASE = dict(f='pc', cx=80, top=78, hip=124, sw=24, hw=26, ll=34, lw=12, lx=8, al=30, aw=12, hr=22, hy=50,
            jacket=NAVY, trousers=DEEP, shorts=False, sleeve='long', hat='cap', bag='plain', facets=False, bike=False, mouth='smile')
VARIANTS = {
    # 2. Chibi: a big head on a small body, the easiest to read at 64 px; cheerful
    'chibi': dict(top=96, hip=128, sw=19, hw=21, ll=22, lw=11, lx=7, al=22, aw=11, hr=34, hy=56, mouth='open'),
    # 3. Tall and slender in a sun hat and short sleeves, torn-edge paper; quietly proud
    'tall': dict(f='torn', top=74, hip=128, sw=19, hw=20, ll=38, lw=10, lx=6, al=34, aw=9, hr=18, hy=50, jacket=NAVY, trousers=K, shorts=True, sleeve='short', hat='sun', mouth='calm'),
    # 4. Chunky and rounded on a bicycle, collage papers; energetic
    'bike': dict(top=72, hip=118, sw=29, hw=31, ll=22, lw=14, lx=10, al=28, aw=14, hr=22, hy=46, jacket='url(#lining)', bag='airmail', bike=True, mouth='open'),
    # 5. Folded origami facets, a satchel overflowing with letters; calm and dependable
    'origami': dict(facets=True, bag='full', mouth='calm'),
}


def human(pose, key):
    v = {**BASE, **VARIANTS[key]}
    F, cx = v['f'], v['cx']
    L = lambda *x: f'<g filter="url(#{F})">{"".join(x)}</g>'
    seated = pose == 'rest' or v['bike']
    top, hip = v['top'], v['hip']
    if seated and not v['bike']:
        top, hip = top + 8, hip + 8
    ll = v['ll'] * (0.55 if seated else 1)
    angles = {'wave': (10, -150), 'carry': (-38, 38), 'puzzled': (10, -165), 'rest': (22, -22)}[pose]
    if v['bike'] and pose in ('wave', 'carry'):
        angles = (-40, -150) if pose == 'wave' else (-40, -40)  # hands on the bars, one waving
    tilt = {'puzzled': 12, 'wave': -4, 'rest': -5}.get(pose, 0)
    parts = []

    # props behind
    if pose == 'rest' and not v['bike']:
        parts.append(L(f'<rect x="{cx - 38}" y="{hip + 2}" width="76" height="40" rx="2" fill="{K2}"/>', f'<rect x="{cx - 38}" y="{hip - 4}" width="76" height="9" rx="2" fill="{K}"/>', f'<rect x="{cx - 5}" y="{hip - 4}" width="10" height="46" fill="#c8b48e"/>'))
    if v['bike']:
        wheel = lambda x: c(x, 146, 17, DEEP) + c(x, 146, 11, PAPER3) + c(x, 146, 3, NAVY)
        parts.append(L(wheel(36), wheel(124), s(f'M36 146L66 116h36l22 30M66 116l14 30h22M102 116l8-14', NAVY, 4), f'<rect x="64" y="112" width="20" height="6" rx="3" fill="{INK}"/>',
                       s('M104 102h14', INK, 4)))
        if pose == 'carry':
            parts.append(L(f'<rect x="112" y="104" width="30" height="16" rx="2" fill="{K2}"/>', LETTER(114, 96, -8, 18), LETTER(124, 94, 6, 18)))

    # legs
    lx, lw = v['lx'], v['lw']
    leg = lambda x, a=0: rot(a, x, hip, f'<rect x="{x - lw / 2}" y="{hip}" width="{lw}" height="{ll}" rx="{lw / 3}" fill="{v["trousers"]}"/>',
                             (f'<rect x="{x - lw / 2 - 1}" y="{hip}" width="{lw + 2}" height="{ll * .42:.1f}" rx="2" fill="{K2}"/>' if v['shorts'] else ''),
                             p(f'M{x - lw / 2 - 1} {hip + ll - 4}h{lw + 4}a4 4 0 0 1 4 4v2H{x - lw / 2 - 1}z', INK))
    la_leg = 34 if v['bike'] else 0
    parts.append(L(leg(cx - lx, la_leg), leg(cx + lx, -la_leg)))

    # back arm
    def arm(x, a):
        aw, al = v['aw'], v['al']
        if v['sleeve'] == 'short':
            limb = f'<rect x="{x - aw / 2}" y="{top - 2}" width="{aw}" height="{al}" rx="{aw / 2}" fill="{K}"/><rect x="{x - aw / 2 - 1}" y="{top - 4}" width="{aw + 2}" height="{al * .38:.1f}" rx="{aw / 2}" fill="{NAVY}"/>'
        else:
            limb = f'<rect x="{x - aw / 2}" y="{top - 4}" width="{aw}" height="{al}" rx="{aw / 2}" fill="{NAVY}"/><rect x="{x - aw / 2}" y="{top - 4}" width="{aw / 2}" height="{al}" rx="{aw / 4}" fill="{DEEP}" opacity="{.5 if v["facets"] else 0}"/>'
        return rot(a, x, top, limb, c(x, top - 4 + al, aw * .55, K))
    sx = v['sw'] + v['aw'] * .3
    parts.append(L(arm(cx - sx, angles[0])))

    # body
    sw, hw = v['sw'], v['hw']
    if v['facets']:
        body = (p(f'M{cx - sw} {top}L{cx} {top - 2}L{cx} {hip + 4}L{cx - hw} {hip + 4}z', v['jacket']) + p(f'M{cx} {top - 2}L{cx + sw} {top}L{cx + hw} {hip + 4}L{cx} {hip + 4}z', DEEP)
                + p(f'M{cx - 7} {top - 1}l7 12 7-12z', PAPER))
    else:
        body = (p(f'M{cx - sw + 4} {top}h{2 * sw - 8}q6 0 7 8l{hw - sw} {hip - top - 6}q1 6-5 6H{cx - hw + 2}q-6 0-5-6l{hw - sw} {-(hip - top - 6)}q1-8 7-8z', v['jacket'])
                + p(f'M{cx - 8} {top}l8 13 8-13z', PAPER))
        if v['sleeve'] == 'short':
            body += ''.join(c(cx + dx, top + dy, 1.5, col) for dx, dy, col in [(-10, 20, PAPER), (8, 26, K2), (-4, 36, PAPER), (12, 42, PAPER), (-12, 46, K2)])  # a tropical print, dots of the palette
    strap = p(f'M{cx - sw + 4} {top}l6-2 {sw * 2 - 6} {hip - top - 8}-6 4z', K2)
    bx, by = cx + hw - 8, hip - 22
    bag_fill = {'airmail': 'url(#airmail)'}.get(v['bag'], K)
    bag = f'<rect x="{bx}" y="{by}" width="28" height="22" rx="3" fill="{bag_fill}"/>' + p(f'M{bx} {by + 3}q0-3 3-3h22q3 0 3 3v7l-14 4-14-4z', K2) + c(bx + 14, by + 13, 2.2, RED)
    if v['bag'] == 'full':
        bag = LETTER(bx - 2, by - 12, -16, 18) + LETTER(bx + 8, by - 15, 10, 18) + LETTER(bx + 14, by - 9, 24, 16) + bag
    parts.append(L(body) + L(strap, bag))

    # head
    hx, hy, hr = cx, v['hy'] + (8 if seated and not v['bike'] else 0), v['hr']
    shut = pose == 'rest'
    ex = hr * .36
    eyes = (CLOSED(hx - ex, hy + 2) + CLOSED(hx + ex, hy + 2)) if shut else (c(hx - ex, hy + 2, hr * .11 + .3, INK) + c(hx + ex, hy + 2, hr * .11 + .3, INK))
    mouth = {'smile': s(f'M{hx - 6} {hy + hr * .45}q6 5 12 0', INK, 2), 'open': p(f'M{hx - 6} {hy + hr * .4}q6 9 12 0z', INK) + p(f'M{hx - 3} {hy + hr * .4 + 4}q3 2 6 0z', RED),
             'calm': s(f'M{hx - 4} {hy + hr * .45}q4 2.5 8 0', INK, 2)}[v['mouth']]
    if v['facets']:
        face = (p(f'M{hx - hr} {hy}L{hx - hr * .6} {hy - hr * .85}L{hx} {hy - hr}L{hx} {hy + hr}L{hx - hr * .6} {hy + hr * .85}z', K)
                + p(f'M{hx} {hy - hr}L{hx + hr * .6} {hy - hr * .85}L{hx + hr} {hy}L{hx + hr * .6} {hy + hr * .85}L{hx} {hy + hr}z', K2))
    else:
        face = c(hx, hy, hr, K)
    hair = p(f'M{hx - hr} {hy - 2}q{hr * .1} {-hr * .65} {hr} {-hr * .72} {hr * .9} {hr * .07} {hr} {hr * .72}q{-hr * .3} {-hr * .3} {-hr} {-hr * .3}t{-hr} {hr * .3}z', INK2)
    cheeks = c(hx - hr * .6, hy + hr * .3, hr * .14, RED + '" opacity=".35') + c(hx + hr * .6, hy + hr * .3, hr * .14, RED + '" opacity=".35')
    neck = f'<rect x="{hx - 5}" y="{hy + hr - 4}" width="10" height="{top - hy - hr + 6}" rx="3" fill="{K2}"/>'
    if v['hat'] == 'sun':
        hat = p(f'M{hx - hr - 12} {hy - hr * .55}h{2 * hr + 24}q4 0 0 4H{hx - hr - 12}q-4-4 0-4z', K2) + p(f'M{hx - hr * .75} {hy - hr * .55}q2-{hr * .9} {hr * .75}-{hr * .95} {hr * .7} {hr * .05} {hr * .75} {hr * .95}z', K) + f'<rect x="{hx - hr * .75}" y="{hy - hr * .78}" width="{hr * 1.5}" height="4" fill="{NAVY}"/>'
    else:
        hat = (p(f'M{hx - hr * .75} {hy - hr * .55}q1-{hr * .72} {hr * .75}-{hr * .77} {hr * .74} {hr * .05} {hr * .75} {hr * .77}z', NAVY)
               + p(f'M{hx - hr * .9} {hy - hr * .6}h{hr * 1.8}q3 0 3 2.5t-3 2.5H{hx - hr * .9}q-3 0-3-2.5t3-2.5z', DEEP)
               + f'<rect x="{hx - 4}" y="{hy - hr * 1.15:.1f}" width="8" height="7" rx="1" fill="{PAPER}"/><rect x="{hx - 2}" y="{hy - hr * 1.15 + 2:.1f}" width="4" height="3" fill="{RED}"/>')
    parts.append(L(rot(tilt, hx, hy + hr, neck, face, hair, eyes, cheeks, mouth, hat)))

    # front arm and props
    front = arm(cx + sx, angles[1])
    props = ''
    if pose == 'carry' and not v['bike']:
        props = LETTER(cx - 18, top + 20, -5, 22) + LETTER(cx - 8, top + 15, 4, 22)
    if pose == 'puzzled':
        props = Q(cx + hr + 6, max(4, hy - hr - 30), 1)
    parts.append(L(front, props))
    return f'<svg class="mascot" viewBox="0 0 160 170" aria-hidden="true" focusable="false">{"".join(parts)}</svg>'


def carrier_pose(pose):
    return carrier({'wave': 'wave', 'carry': 'walk', 'puzzled': 'puzzled', 'rest': 'sit'}[pose])


OPTIONS = [
    ('carrier', 'Current', carrier_pose, 'Calm and dependable: clean flat cut paper, cap and satchel, pinned at the joints.'),
    ('chibi', 'Chibi', lambda pose: human(pose, 'chibi'), 'Cheerful: a big head on a small body, the clearest at 64 px and the friendliest in an empty state.'),
    ('tall', 'Tall, sun hat', lambda pose: human(pose, 'tall'), 'Quietly proud: a slender figure in a sun hat and short sleeves for the tropics, cut from torn paper with a white fibre edge.'),
    ('bike', 'On a bicycle', lambda pose: human(pose, 'bike'), 'Energetic: a chunky, rounded postie on a bicycle, as posties ride here, in collage papers: a lined-envelope jacket and an airmail-stripe satchel.'),
    ('origami', 'Origami', lambda pose: human(pose, 'origami'), 'Steady: folded paper with light and shadow facets, and a satchel so full the letters stick out.'),
]
POSES4 = [('wave', 'Waving hello'), ('carry', 'Carrying letters'), ('puzzled', 'Puzzled'), ('rest', 'Resting')]
