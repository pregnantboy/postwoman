"""Pop-up town: the paper-cut kit. Every piece is a face over a darker cut edge; every depth layer casts one long soft
shadow, as the approved postie does (envelope/_gen/mascot_r2.py, direction c). No lettering, no logos, no national symbols."""
import math, random

# paper colours: the ten new tokens in flourish.css, plus their shades
SKY, SKY2, CLOUD = '#a9d9e8', '#c9e8ee', '#fffcf6'
LEAF, LEAF2, LEAF3 = '#4c8a4f', '#2f6440', '#8dbb5f'
TERRA, TERRA2, BLUSH = '#cf6b45', '#a64e2f', '#f2b8a0'
SUN, LIT = '#f5c04e', '#ffdf86'
DUSK, DUSK2 = '#f6ab72', '#e98a5b'
MINT, BUTTER, STONE, CREAM = '#a9d6c0', '#f7dc93', '#e9e2d6', '#fffcf6'
KRAFT, KRAFT2, KRAFT3, BARK, BARK2 = '#ead9bc', '#dfc9a4', '#c8b48e', '#7a5a3c', '#5b4130'
NAVY, RED, INK2, GLASS, RECESS = '#1f2f5c', '#c8402a', '#3a3229', '#dcebee', '#7d7263'
ROAD, KERB = '#8a8073', '#d8cfbf'


def n(v):
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def mix(c, d, f):
    a = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(d[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * f):02x}' for x, y in zip(a, b))


def dk(c, f=.28):
    return mix(c, '#221d17', f)


def R(x, y, w, h):
    return f'M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}z'


def P(*pts):
    return 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in pts) + 'z'


def f(d, c, o=None):
    return f'<path d="{d}" fill="{c}"' + (f' opacity="{o}"' if o else '') + '/>'


def pc(d, c, t=1.5):
    """A piece of card: its cut edge, then its face."""
    return f'<path d="{d}" fill="{dk(c)}" transform="translate({n(t)} {n(t * 1.25)})"/>' + f(d, c)


def st(d, c, w, cap='round'):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{n(w)}" stroke-linecap="{cap}" stroke-linejoin="round"/>'


def sh(s, k='s'):
    return f'<g filter="url(#{k})">{s}</g>'


def at(x, y, s, k=1):
    return f'<g transform="translate({n(x)} {n(y)})' + (f' scale({n(k) if k > .3 else k})' if k != 1 else '') + f'">{s}</g>'


def svg(w, h, body, defs=''):
    ds = lambda i, a, b, c, o: (f'<filter id="{i}" x="-15%" y="-15%" width="135%" height="140%" color-interpolation-filters="sRGB">'
                                f'<feDropShadow dx="{a}" dy="{b}" stdDeviation="{c}" flood-color="#221d17" flood-opacity="{o}"/></filter>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>'
            + ds('s', 3, 4.5, 2.4, .3) + ds('l', 7, 9, 6, .26) + defs + f'</defs>{body}</svg>')


# ---------- planting
def dome(cx, by, rx, ry, k, seed, low=.22):
    """A scalloped umbrella: k lobes over the top, flatter lobes under. The rain tree's crown."""
    r = random.Random(seed)
    top = [(cx - rx * math.cos(math.pi * i / k), by - ry * math.sin(math.pi * i / k) ** .8 * r.uniform(.93, 1.05)) for i in range(k + 1)]
    m = max(3, k - 2)
    bot = [(cx + rx * math.cos(math.pi * i / m), by + ry * low * math.sin(math.pi * i / m)) for i in range(1, m)]
    pts = top + bot
    d = f'M{n(pts[0][0])} {n(pts[0][1])}'
    for i in range(1, len(pts) + 1):
        a, b = pts[i - 1], pts[i % len(pts)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        d += f'A{n(L * .58)} {n(L * .58)} 0 0 1 {n(b[0])} {n(b[1])}'
    return d + 'z'


def raintree(x, by, h, rx, seed=1, c=(LEAF2, LEAF, LEAF3)):
    """A rain tree: a wide flat umbrella on a forked trunk."""
    t = h * .035
    y = -h * .62
    def br(tx, ty, w):
        return st(f'M0 {n(-h * .24)}Q{n(tx * .25)} {n(ty * .72)} {n(tx)} {n(ty)}', BARK, w)
    tr = pc(f'M{n(-t * 2)} 0Q{n(-t)} {n(-h * .1)} {n(-t)} {n(-h * .34)}h{n(t * 2)}Q{n(t)} {n(-h * .1)} {n(t * 2)} 0z', BARK)
    tr += br(-rx * .62, y, t * 1.1) + br(rx * .62, y, t * 1.1) + br(-rx * .24, y - 4, t * 1.3) + br(rx * .26, y - 4, t * 1.3)
    ry = h * .27
    return at(x, by, sh(pc(dome(0, y, rx, ry, 11, seed, .16), c[0]), 'l') + sh(tr)
              + sh(pc(dome(-rx * .45, y - h * .055, rx * .5, ry * .72, 7, seed + 1, .14), c[1]) + pc(dome(rx * .46, y - h * .04, rx * .48, ry * .66, 7, seed + 2, .14), c[1]))
              + sh(pc(dome(rx * .03, y - h * .125, rx * .52, ry * .66, 7, seed + 3, .14), c[2])))


def bush(x, by, w, h, c=LEAF, seed=3, k=6):
    return at(x, by, pc(dome(0, 0, w / 2, h, k, seed, .02), c))


def bloom(x, by, w, h, c, seed=5):
    """Bougainvillea: a bush with paper dots."""
    r = random.Random(seed)
    s = bush(x, by, w, h, LEAF, seed)
    return s + ''.join(f'<circle cx="{n(x + r.uniform(-.4, .4) * w)}" cy="{n(by - r.uniform(.15, .85) * h)}" r="{n(r.uniform(2.4, 4))}" fill="{c}"/>' for _ in range(int(w / 6)))


def palm(x, by, h, c=LEAF, lean=8):
    top = (lean, -h)
    s = pc(f'M-4 0Q-2 {n(-h * .5)} {n(top[0] - 2.5)} {n(top[1])}h5Q5 {n(-h * .5)} 5 0z', '#b08a5e')
    L = h * .42
    fr = ''
    for a, k, col in ((200, .95, dk(c, .22)), (-22, .95, dk(c, .22)), (232, 1, c), (-54, 1, c), (170, .8, c), (8, .8, c), (268, .75, LEAF3)):
        q = math.radians(a)
        ex, ey = top[0] + L * k * math.cos(q), top[1] + L * k * math.sin(q) * .7 + L * .32
        mx, my = top[0] + L * k * .55 * math.cos(q), top[1] + L * k * .8 * math.sin(q) - 4
        fr += pc(f'M{n(top[0])} {n(top[1])}Q{n(mx)} {n(my - 7)} {n(ex)} {n(ey)}Q{n(mx)} {n(my + 9)} {n(top[0])} {n(top[1])}z', col, 1)
    return at(x, by, sh(s + fr))


def hill(pts, by, c, w=2000):
    d = f'M0 {n(pts[0])}'
    k = len(pts) - 1
    for i in range(k):
        x0, x1 = w * i / k, w * (i + 1) / k
        m = (x0 + x1) / 2
        d += f'C{n(m)} {n(pts[i])} {n(m)} {n(pts[i + 1])} {n(x1)} {n(pts[i + 1])}'
    return sh(f(d + f'V{by}H0z', c), 'l')


# ---------- sky
def cloud(x, y, k=1, c=CLOUD):
    return at(x, y, sh(pc('M0 0A15 15 0 0 1 6-27A24 24 0 0 1 48-40A30 30 0 0 1 100-32A19 19 0 0 1 126-3Q126 0 120 0z', c, 1.2)), k)


def sun(x, y, r=26, c=SUN):
    return sh(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/><circle cx="{x}" cy="{y}" r="{n(r * .72)}" fill="{mix(c, CREAM, .3)}"/>')


# ---------- buildings
def pat_hdb(i, door, glass=GLASS, recess=RECESS):
    return (f'<pattern id="{i}" width="38" height="22" patternUnits="userSpaceOnUse">' + f(R(0, 3, 38, 11), recess)
            + f(R(4, 4.5, 6, 9.5), door) + f(R(15, 5, 14, 6.5), glass) + f(R(21.5, 5, 1, 6.5), recess) + f(R(0, 14, 38, 1.4), '#221d17', .16) + '</pattern>')


def hdb(x, by, w, fl, wall, col, pat='h1', wash=1, side=1, seed=1):
    """An HDB slab: corridors with parapets, a painted lift core, void deck columns, washing on poles."""
    h = fl * 22 + 30
    core = 30
    cx = 0 if side > 0 else w - core
    s = pc(R(0, 0, w, h), wall, 2.2)
    s += f(R(0, h - 26, w, 26), dk(wall, .55)) + ''.join(f(R(i, h - 26, 7, 26), wall) for i in range(0, int(w) - 6, 27)) + f(R(w - 7, h - 26, 7, 26), wall)
    bx = core + 6 if side > 0 else 6
    bw = int((w - core - 8) // 38 * 38)
    s += at(bx, 4, f(R(0, 0, bw, fl * 22 - 6), f'url(#{pat})'))
    s += f(R(w / 2, 0, w / 2, h), '#221d17', .07)
    s += f(R(-3, -5, w + 6, 6), dk(wall, .14))
    s += pc(R(cx, -16, core, h - 10), col, 1.6) + ''.join(f(R(cx + 8, 4 + i * 22, 14, 5), mix(col, CREAM, .6)) for i in range(fl))
    s += pc(R(w * .55, -15, 26, 10), dk(wall, .1), 1)
    r = random.Random(seed)
    for _ in range(wash):
        px, py = bx + r.randrange(0, max(1, bw // 38)) * 38 + 20, 4 + r.randrange(1, max(2, fl - 1)) * 22 + 12
        s += st(f'M{px} {py}l24-7', BARK2, 1.4) + ''.join(pc(f'M{px + 3 + j * 7} {n(py - 1 - j * 2)}l6-1.7v{9 + (j % 2) * 3}l-6 1.7z', cc, .7) for j, cc in enumerate(r.sample([TERRA, SUN, CREAM, MINT, SKY, BLUSH], 3)))
    return at(x, by - h, sh(s, 'l'))


def roof(w, h, c=TERRA, inset=7):
    s = pc(P((-5, 0), (inset, -h), (w - inset, -h), (w + 5, 0)), c, 1.6)
    for j in range(1, 4):
        y = -h * j / 4
        k = (inset + 5) * j / 4
        a, b = -5 + k + 2, w + 5 - k - 2
        m = max(4, round((b - a) / 9))
        q = (b - a) / m
        s += st(f'M{n(a)} {n(y)}' + f'q{n(q / 2)} 5 {n(q)} 0' * m, dk(c, .3), 1.3)
    return s + f(R(inset - 2, -h - 3, w - inset * 2 + 4, 4), dk(c, .2))


def shophouse(x, by, w, h, wall, trim, shut, awn=None, lit=0, k=3):
    """A two-storey shophouse: tiled roof, three louvred windows with fanlights, a five-foot way."""
    g = h * .4
    up = h - g
    s = pc(R(0, 0, w, h), wall, 2)
    s += at(0, 0, roof(w, h * .2))
    s += f(R(0, 0, w, 5), trim) + f(R(0, 7, w, 1.6), dk(wall, .2))
    q = (w - 12) / k
    gl = LIT if lit else dk(shut, .55)
    for i in range(k):
        a = 6 + i * q + q * .14
        ww = q * .72
        y0 = 18 + ww / 2
        y1 = up - 14
        s += f(f'M{n(a - 2)} {n(y1 + 2)}V{n(y0)}a{n(ww / 2 + 2)} {n(ww / 2 + 2)} 0 0 1 {n(ww + 4)} 0V{n(y1 + 2)}z', trim)
        s += f(f'M{n(a)} {n(y0 - 1)}a{n(ww / 2)} {n(ww / 2)} 0 0 1 {n(ww)} 0z', gl)
        s += f(R(a, y0 + 1, ww, y1 - y0 - 1), shut)
        s += st(''.join(f'M{n(a + 1.5)} {n(y)}h{n(ww - 3)}' for y in [y0 + 4 + j * 4 for j in range(int((y1 - y0 - 4) // 4))]), dk(shut, .3), 1, 'butt')
        s += f(R(a + ww / 2 - .7, y0 + 1, 1.4, y1 - y0 - 1), dk(shut, .5))
    s += f(R(0, up - 6, w, 3), trim) + ''.join(f'<circle cx="{n(6 + (w - 12) * (i + .5) / 7)}" cy="{n(up + 3)}" r="2" fill="{trim}"/>' for i in range(7))
    gy = up + 9
    s += f(R(6, gy, w - 12, h - gy), dk(wall, .62) if not lit else mix(LIT, TERRA, .35))
    dw = w * .24
    s += f(R(w / 2 - dw / 2, gy + 9, dw, h - gy - 9), shut) + f(R(w / 2 - .7, gy + 9, 1.4, h - gy - 9), dk(shut, .4))
    for a in (w * .13, w * .69):
        s += f(R(a, gy + 11, w * .18, (h - gy) * .45), LIT if lit else GLASS) + f(R(a + w * .09 - .6, gy + 11, 1.2, (h - gy) * .45), shut)
        s += f(R(a, gy + 11 + (h - gy) * .45, w * .18, h - gy - 11 - (h - gy) * .45), dk(shut, .12))
    s += pc(R(0, gy, 7, h - gy), wall, 1) + pc(R(w - 7, gy, 7, h - gy), wall, 1)
    s += f(R(w / 2, 0, w / 2, h), '#221d17', .07)
    if awn:
        s += sh(awning(-1, gy - 3, w + 2, 17, awn))
    return at(x, by - h, sh(s, 'l'))


def awning(x, y, w, h, c, c2=CREAM, k=None):
    k = k or max(5, round(w / 13))
    q = w / k
    s = ''
    for i in range(k):
        a = x + i * q
        s += f(f'M{n(a)} {n(y)}h{n(q)}v{n(h)}a{n(q / 2)} {n(q / 2)} 0 0 1 {n(-q)} 0z', c if i % 2 == 0 else c2)
    return f(R(x, y - 3, w, 4), dk(c)) + s


def hawker(x, by, w, h=74, lit=0):
    """A hawker centre: two stacked pitched roofs on posts, a stall counter with a striped awning, round tables."""
    s = f(R(12, -h + 26, w - 24, h - 26), dk(MINT, .55) if not lit else mix(LIT, TERRA, .25))
    s += ''.join(f(R(22 + i * 34, -h + 34, 26, 13), LIT if i % 2 or lit else BUTTER) for i in range(int((w - 40) // 34)))
    s += sh(pc(R(16, -26, w - 32, 26), CREAM, 1) + awning(14, -36, w - 28, 9, TERRA))
    for i in (6, w / 2 - 4, w - 14):
        s += pc(R(i, -h + 24, 8, h - 24), CREAM, 1)
    s += sh(pc(P((-12, -h + 28), (18, -h + 6), (w - 18, -h + 6), (w + 12, -h + 28)), TERRA, 2) + st(''.join(f'M{n(18 + i * 12)} {-h + 8}l{n((i * 12 + 18 - w / 2) * .14)} 18' for i in range(int((w - 36) // 12) + 1)), dk(TERRA, .25), 1.2))
    s += sh(pc(P((w * .18, -h + 6), (w * .3, -h - 11), (w * .7, -h - 11), (w * .82, -h + 6)), TERRA2, 1.6))
    return at(x, by, sh(s, 'l'))


def table(x, by, c=CREAM):
    s = pc(R(-2, -14, 4, 14), KRAFT3, .8) + pc(f'M-17-17h34v3q-17 5-34 0z', c, 1)
    return at(x, by, sh(''.join(pc(f'M{a - 5} -9h10v2h-3V0h-4v-7h-3z', SUN, .8) for a in (-24, 24)) + s))


# ---------- the MRT
def viaduct(y, h, x0=0, x1=2000, step=210, off=60, c=STONE):
    s = ''
    x = x0 + off
    while x < x1:
        s += pc(f'M{n(x - 24)} {y + 12}h48l-9 13h-8V{y + h}h-14V{y + 25}h-8z', dk(c, .06), 1.6)
        x += step
    return sh(s + pc(R(x0, y, x1 - x0, 13), c, 2) + f(R(x0, y, x1 - x0, 3), dk(c, .18)), 'l')


def train(x, y, cars=3, stripe=LEAF, lit=0):
    s = ''
    L = 112
    for i in range(cars):
        a = i * (L + 3)
        d = R(a, -27, L, 25) if i else f'M{a + 14}-27h{L - 14}v25h{-L}v-9q0-14 14-16z'
        s += pc(d, CREAM, 1.4) + f(R(a + (2 if not i else 0), -10, L - (2 if not i else 0), 4), stripe)
        s += ''.join(f(R(a + 20 + j * 23, -22, 13, 9), LIT if lit else '#6d94a3') for j in range(4))
        if not i:
            s += f(f'M{a + 4}-14q3-7 9-8v8z', LIT if lit else '#6d94a3')
    return at(x, y, sh(s))


# ---------- street things
def road(y, h, w=2000):
    s = f(R(0, y - 13, w, 14), KERB) + f(R(0, y - 1, w, 3), dk(KERB, .25)) + f(R(0, y + 2, w, h), ROAD)
    return sh(s) + st(f'M0 {n(y + h * .5)}H{w}', CREAM, 3, 'butt').replace('fill="none"', 'fill="none" stroke-dasharray="34 26"')


def pillar(x, by, k=1):
    """A round street letterbox in terracotta. Not SingPost's: no name, no logo, no red."""
    s = pc('M-23 0v-8h46v8z', INK2, 1.6) + pc('M-20-8V-82h40V-8z', TERRA, 2) + f('M4-8V-82h16V-8z', '#221d17', .15)
    s += pc('M-25-80q0-20 25-23q25 3 25 23z', TERRA, 1.8) + f('M3-102.500q22 3 22 22.500H3z', '#221d17', .15) + pc(R(-26, -82, 52, 6), TERRA2, 1.2)
    s += f(R(-13, -68, 26, 7), INK2) + f(R(-15, -71, 30, 3), dk(TERRA, .35))
    s += pc(R(-12, -52, 24, 28), CREAM, 1) + f('M-8-43h16v11h-16z', KRAFT2) + st('M-8-43l8 6 8-6', BARK, 1.2)
    return at(x, by, sh(s), k)


def lamp(x, by, h=110, lit=0):
    s = pc(R(-2, -h, 4, h), INK2, 1) + pc(R(-5, -7, 10, 7), INK2, 1) + st(f'M0 {-h + 2}q2-9 24-9', INK2, 3)
    return at(x, by, sh(s + pc(f'M17 {-h - 9}h18l4 6h-26z', LIT if lit else CREAM, 1)))


def bench(x, by):
    return at(x, by, sh(pc(R(-30, -15, 60, 5), '#b08a5e', 1) + pc(R(-30, -28, 60, 5), '#b08a5e', 1) + ''.join(pc(R(a, -30, 4, 30), INK2, .8) for a in (-24, 20))))


def cat(x, by, c='#d98f4e', k=1):
    s = st('M10-3q12 0 10-12', dk(c, .2), 4)
    s += pc('M-9 0q-2-16 3-23q3-3 8 0q9 8 9 23z', c, 1) + pc('M-9-22l-1-11 6 4h5l6-4-1 11q-7 7-15 0z', c, 1)
    return at(x, by, sh(s + f('M-5 0q-1-10 3-14q5 4 5 14z', CREAM) + '<circle cx="-5" cy="-24" r="1.2"/><circle cx="2" cy="-24" r="1.2"/>'), k)


def mynah(x, by, k=1):
    s = pc('M-10-8q6-9 14-7q2-5 7-5q5 1 5 5q-2 8-8 10q-8 3-18 0l-10 1z', INK2, .8)
    return at(x, by, sh(s + f('M15-16l7 2-6 2z', SUN) + '<circle cx="12" cy="-15.500" r="1.200" fill="#fffcf6"/>' + f('M-4-8q5-3 8 0q-4 4-10 3z', CREAM) + st('M2-3v3M6-3v3', SUN, 1.4)), k)


def env(x, y, w=26, a=0, seal=TERRA, c=CREAM):
    h = w * .66
    s = pc(R(0, 0, w, h), c, 1) + st(f'M1 1L{n(w / 2)} {n(h * .58)}L{n(w - 1)} 1', KRAFT3, 1.3) + f(R(w * .72, h * .62, w * .17, h * .24), seal)
    return f'<g transform="translate({n(x)} {n(y)}) rotate({a})">{s}</g>'


def bank(x, y, cols, rows, cw=46, ch=34, body=NAVY, door=None, full=(), mail=.35, seed=2, shade=0):
    """The void-deck letterbox wall."""
    door = door or ['#d6e6e8', '#e4efef', '#c9dfe2']
    r = random.Random(seed)
    W, H = cols * cw + 12, rows * ch + 12
    s = pc(R(0, 0, W, H), body, 2.5)
    let = ''
    for j in range(rows):
        for i in range(cols):
            a, b = 8 + i * cw, 8 + j * ch
            s += f(R(a, b, cw - 4, ch - 4), door[r.randrange(len(door))]) + f(R(a + 7, b + 6, cw - 18, 4), INK2) + f'<circle cx="{n(a + cw - 11)}" cy="{n(b + ch * .58)}" r="1.900" fill="{RECESS}"/>'
            if r.random() < mail:
                q = r.choice([CREAM, KRAFT, BLUSH, BUTTER, CREAM])
                lw = cw - 22
                let += f'<g transform="rotate({r.choice([-5, -3, 3, 5])} {n(a + cw / 2)} {n(b + 8)})">' + pc(R(a + 9, b - 6, lw, 15), q, 1) + f(R(a + 9 + lw - 7, b - 3.5, 4.5, 5), TERRA) + '</g>' + f(R(a + 7, b + 8.5, cw - 18, 2), INK2)
    return at(x, y, sh(s, 'l') + (sh(let) if let else ''))


def signpost(x, by, h=230):
    """Blank arrows pointing every way."""
    def arm(y, w, c, d, a):
        t = 26
        p = P((-10, 0), (w, 0), (w + 15, t / 2), (w, t), (-10, t)) if d > 0 else P((10, 0), (-w, 0), (-w - 15, t / 2), (-w, t), (10, t))
        lines = st(f'M{(14 if d > 0 else -w + 6)} 10h{n(w * .62)}M{(14 if d > 0 else -w + 6)} 17h{n(w * .4)}', dk(c, .3), 3)
        return f'<g transform="translate(0 {y}) rotate({a})">' + sh(pc(p, c, 2) + lines) + '</g>'
    s = sh(pc(R(-5, -h, 10, h), BARK, 2) + pc(f'M-9 {-h}L0 {-h - 12}L9 {-h}z', BARK2, 1.5))
    return at(x, by, s + arm(-h + 14, 96, BUTTER, 1, -5) + arm(-h + 48, 84, MINT, -1, 4) + arm(-h + 84, 78, BLUSH, 1, 7) + arm(-h + 118, 70, SKY2, -1, -6))


# ---------- the desk
def pot(x, by, k=1, c=TERRA):
    lv = ''
    for a, L, col in ((-58, 40, LEAF2), (52, 42, LEAF2), (-30, 54, LEAF), (24, 56, LEAF), (-6, 62, LEAF3)):
        lv += f'<g transform="translate(0 -26) rotate({a})">' + pc(f'M0 0C-12 {-L * .35:.0f} -9 {-L * .8:.0f} 0 {-L}C9 {-L * .8:.0f} 12 {-L * .35:.0f} 0 0z', col, 1) + st(f'M0-4V{-L + 8}', dk(col, .25), 1) + '</g>'
    return at(x, by, sh(lv) + sh(pc('M-17-26h34l-5 26h-24z', c, 1.6) + pc(R(-20, -32, 40, 8), dk(c, .1), 1.2)), k)


def books(x, by):
    s, y = '', 0
    for w, h, c, o in ((78, 12, TERRA, 0), (68, 10, MINT, 5), (72, 13, BUTTER, -2)):
        y -= h
        s += pc(R(o, y, w, h - 1), c, 1.4) + f(R(o + w - 9, y + 2, 9, h - 5), CREAM) + f(R(o + 8, y, 4, h - 1), dk(c, .2))
    return at(x, by, sh(s))


def cup(x, by):
    s = ''.join(f'<g transform="rotate({a} {b} -20)">' + pc(R(b - 2.5, -62 + e, 5, 44), c, .8) + f(P((b - 2.5, -62 + e), (b, -69 + e), (b + 2.5, -62 + e)), KRAFT) + '</g>' for a, b, e, c in ((-9, -6, 4, SUN), (2, 0, 0, TERRA), (10, 6, 6, LEAF)))
    return at(x, by, sh(s) + sh(pc('M-14-30h28l-2 30h-24z', SKY, 1.5) + f(R(-13, -22, 26, 4), CREAM)))


def desklamp(x, by, k=1):
    s = pc('M-22 0q0-8 22-8q22 0 22 8z', LEAF2, 1.4) + st('M0-6L-14-54L24-92', dk(LEAF2, .1), 5) + '<circle cx="-14" cy="-54" r="5" fill="#2f6440"/>'
    return at(x, by, f(P((22, -84), (52, -84), (92, 0), (-6, 0)), LIT, .35) + sh(s + pc('M14-90q10-22 34-14l12 18-44 6z', LEAF, 1.6)), k)


def inkpad(x, by):
    s = pc(R(0, -10, 50, 10), INK2, 1.4) + f(R(4, -13, 42, 4), TERRA)
    s += pc(R(60, -9, 26, 9), BARK, 1.2) + pc('M68-9q1-12-1-17q0-9 6-9q6 0 6 9q-2 5-1 17z', '#b08a5e', 1)
    return at(x, by, sh(s))


def window(x, y, w, h, inner, frame=CREAM):
    """A window onto the street."""
    i = f'w{int(x)}'
    c = f'<clipPath id="{i}"><path d="{R(0, 0, w, h)}"/></clipPath>'
    s = f'<g clip-path="url(#{i})">{f(R(0, 0, w, h), SKY)}{inner}</g>'
    fr = ''.join(pc(R(*q), frame, 1.6) for q in ((-9, -9, w + 18, 9), (-9, 0, 9, h), (w, 0, 9, h), (w / 2 - 3, 0, 6, h), (0, h * .42, w, 5)))
    return c + at(x, y, s + sh(fr + pc(R(-16, h, w + 32, 10), frame, 2)))
