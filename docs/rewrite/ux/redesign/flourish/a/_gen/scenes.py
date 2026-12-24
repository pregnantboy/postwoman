"""Pop-up town scenes. Run: python3 scenes.py  (writes ../art/*.svg and prints gzip sizes)"""
import gzip, os
from kit import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
H1, H2 = pat_hdb('h1', TERRA), pat_hdb('h2', LEAF)


def save(name, w, h, body, defs=''):
    s = svg(w, h, body, defs)
    open(os.path.join(OUT, name + '.svg'), 'w').write(s)
    print(f'{name:12} {len(s):7} raw {len(gzip.compress(s.encode(), 9)):6} gz')


FAR = mix(LEAF3, SKY, .5)
GRASS, GRASS2, WOOD, WOOD2, TILE, SAND = '#cfe0a4', '#a5c272', '#e6bd8e', '#cf9f6b', '#f0d3bb', '#efb98f'  # the calm grounds under the working cards


# list: morning street, the postie sets off
def morning():
    b = 188
    s = sun(1112, 50, 28) + cloud(845, 74, .8) + cloud(1330, 44, .6) + cloud(1790, 60, .9) + cloud(180, 70, .8)
    s += hill([150, 128, 150, 142, 140, 138, 126, 150, 150], 252, FAR)
    s += hdb(1110, b, 152, 6, CREAM, TERRA, 'h1', 2, 1, 4) + hdb(1600, b, 190, 6, BUTTER, LEAF, 'h2', 2, 1, 7) + hdb(60, b, 190, 5, CREAM, TERRA, 'h2', 2)
    s += viaduct(118, 80, 1010, 2000, 190, 40) + train(1290, 117, 3)
    s += sh(bush(330, b, 90, 26, LEAF2) + bush(420, b, 120, 20, LEAF, 4) + bush(560, b, 130, 24, LEAF2, 6) + bloom(690, b, 90, 20, '#e58aa0', 8) + bush(800, b, 120, 26, LEAF, 9) + bush(900, b, 70, 18, LEAF3, 2))
    s += shophouse(1406, b, 84, 116, MINT, CREAM, LEAF2, TERRA) + shophouse(1490, b, 84, 116, BLUSH, CREAM, '#3f7f86')
    s += raintree(1010, b, 158, 122, 5) + lamp(1360, b, 96) + sh(bush(1590, b, 70, 20, LEAF, 5)) + palm(1660, b, 120) + sh(bush(1840, b, 160, 26, LEAF, 5))
    s += road(b + 4, 60) + f(R(0, 244, 2000, 8), KERB) + f(R(0, 242, 2000, 2), dk(KERB, .3))
    save('morning', 2000, 252, s, H1 + H2)


# landing hero: the whole street
def street():
    b = 540
    s = sun(1150, 100, 40) + cloud(1330, 74, 1.1) + cloud(1800, 150, 1.2) + cloud(120, 130, 1.2)
    s += hill([420, 380, 420, 430, 400, 330, 360, 330, 400], 640, FAR) + hill([470, 440, 470, 480, 470, 420, 440, 420, 460], 640, mix(LEAF, SKY, .4))
    s += hdb(1050, b, 176, 15, CREAM, TERRA, 'h1', 5, 1, 4) + hdb(1250, b, 152, 12, BUTTER, LEAF, 'h2', 3, 1, 9) + hdb(1440, b, 214, 17, CREAM, '#5fa5b5', 'h1', 6, -1, 7)
    s += hdb(1690, b, 190, 13, BLUSH, TERRA, 'h2', 4, 1, 3) + hdb(60, b, 214, 12, CREAM, LEAF, 'h2', 4, -1, 2)
    s += viaduct(376, 180, 930, 2000, 220, 60) + train(1190, 375, 4)
    s += raintree(985, b, 250, 205, 5)
    s += hawker(500, b, 300, 84) + sh(bush(400, b, 130, 34, LEAF2) + bush(340, b, 90, 26, LEAF, 5)) + palm(462, b, 140) + palm(838, b, 128, LEAF, -8)
    s += shophouse(1300, b, 104, 160, MINT, CREAM, LEAF2, TERRA) + shophouse(1404, b, 104, 160, BLUSH, CREAM, '#3f7f86') + shophouse(1508, b, 104, 160, BUTTER, CREAM, TERRA2, LEAF) + shophouse(1612, b, 104, 160, SKY2, CREAM, LEAF)
    s += lamp(1252, b, 130) + sh(bush(1770, b, 150, 40, LEAF, 5) + bloom(1870, b, 130, 30, '#e58aa0', 8)) + palm(1730, b, 170) + sh(bloom(1130, b, 110, 26, '#e58aa0', 8) + bush(880, b, 80, 24, LEAF3, 3))
    s += road(b + 5, 100)
    s += pillar(1216, b + 16, .95) + cat(1462, b + 5) + mynah(870, b + 8) + mynah(906, b + 9, .85) + ''.join(table(x, b + 6) for x in (560, 640, 760))
    save('street', 2000, 640, s, H1 + H2)


# sign in: a row of shophouses, the card stands on the pavement in front
def shops():
    b = 372
    s = cloud(470, 70, 1) + cloud(980, 50, .9) + cloud(1480, 80, 1.1) + sun(1300, 66, 32)
    s += hdb(760, b, 176, 13, CREAM, '#5fa5b5', 'h2', 3, 1, 4) + hdb(1050, b, 176, 12, BUTTER, TERRA, 'h1', 3, -1, 8) + hdb(180, b, 190, 11, CREAM, TERRA, 'h1', 3, -1, 8) + hdb(1640, b, 190, 11, CREAM, LEAF, 'h1', 3, 1, 8)
    s += raintree(1000, b, 300, 250, 9)
    c = [(MINT, LEAF2, TERRA), (BUTTER, TERRA2, None), (BLUSH, '#3f7f86', LEAF), (SKY2, LEAF, None)]
    for i, x in enumerate([20, 152, 284, 416, 548, 1320, 1452, 1584, 1716, 1848]):
        w, q, a = c[i % 4]
        s += shophouse(x, b, 132, 214 if i % 2 else 202, w, CREAM, q, a)
    s += sh(bloom(745, b, 130, 34, '#e58aa0', 8) + bush(850, b, 160, 40, LEAF, 5) + bush(1150, b, 160, 40, LEAF2, 6) + bloom(1260, b, 120, 34, '#e58aa0', 4)) + lamp(700, b, 150)
    s += road(b + 5, 60)
    s += cat(520, b + 5, k=1.1) + pillar(1330, b + 18, 1.15)
    save('shops', 2000, 440, s, H1 + H2)


# no campaigns yet: noon, he naps under the rain tree by an empty letterbox
def nap():
    b = 268
    s = cloud(900, 72, .8) + cloud(400, 96, .8) + cloud(1650, 60, 1) + cloud(110, 80, 1)
    s += hill([200, 170, 210, 200, 190, 160, 180, 160, 200], 340, FAR)
    s += hdb(1560, b, 176, 8, CREAM, LEAF, 'h2', 3, 1, 4) + hdb(1770, b, 176, 7, BUTTER, TERRA, 'h1', 3) + hdb(120, b, 176, 7, CREAM, TERRA, 'h1', 3) + hdb(585, b, 176, 8, BLUSH, LEAF, 'h2', 3, 1, 5)
    s += hill([252, 240, 256, 250, 236, 228, 236, 246, 250], 340, mix(LEAF3, CREAM, .12))
    s += sh(bush(380, b, 130, 30, LEAF2) + bush(500, b, 110, 22, LEAF, 5) + bloom(620, b, 90, 20, '#e58aa0', 8))
    s += raintree(1250, b + 10, 262, 250, 5) + bench(1392, b + 14)
    s += palm(1520, b + 4, 150) + sh(bush(1590, b + 6, 110, 28, LEAF, 5))
    s += f(R(0, b + 14, 2000, 70), GRASS) + f(R(0, b + 14, 2000, 2.5), GRASS2)
    s += pillar(1060, b + 24, 1.1) + mynah(1105, b + 26) + mynah(1450, b + 24, .85)
    save('nap', 2000, 340, s, H1 + H2)


# mailing lists and API keys: the void deck's letterbox wall
def letterboxes():
    b = 276
    s = f(R(0, 0, 2000, 340), SKY) + hill([190, 160, 190, 180, 170, 150, 170, 180, 190], 340, FAR) + hdb(560, b, 176, 8, CREAM, TERRA, 'h1', 3) + hdb(1640, b, 190, 8, BUTTER, LEAF, 'h2', 3) + hdb(60, b, 190, 8, BUTTER, LEAF, 'h2', 3)
    s += raintree(470, b, 170, 130, 5) + sh(bush(640, b, 130, 34, LEAF2) + bush(770, b, 150, 28, LEAF, 4) + bush(1560, b, 150, 34, LEAF, 4) + bloom(1700, b, 100, 26, '#e58aa0', 8)) + palm(1770, b, 150)
    col = lambda x: sh(pc(R(x, 30, 46, b - 26), STONE, 2.4) + f(R(x + 24, 30, 22, b - 26), '#221d17', .07) + f(R(x, b - 50, 46, 8), TERRA), 'l')
    s += sh(f(R(900, 30, 640, b - 26), BUTTER) + f(R(900, b - 46, 640, 50), mix(BUTTER, TERRA, .55)), 'l')
    s += f(R(0, b + 3, 2000, 70), TILE) + ''.join(f(R(0, b + 3 + y, 2000, 1.4), '#dcb496') for y in (14, 34)) + st(''.join(f'M{x} {b + 3}L{x + (x - 1000) * .09:.0f} 340' for x in range(20, 2000, 70)), '#dcb496', 1.2)
    s += bank(944, 62, 10, 5, 46, 36, NAVY, None, (), .42, 11)
    s += ''.join(col(x) for x in (300, 854, 1480, 1880))
    s += sh(pc(R(-10, -10, 2020, 34), MINT, 2.4), 'l') + f(R(0, 17, 2000, 7), dk(MINT, .2)) + sh(''.join(pc(R(x, 26, 90, 6), LIT, 1) for x in (560, 1180, 1660)))
    s += pot(1452, b + 22, .9) + pot(830, b + 26, 1) + cat(806 - 50, b + 26, k=1.1)
    save('letterboxes', 2000, 340, s, H1 + H2)


# compose: the quiet desk
def desk():
    b = 132
    s = window(1262, 14, 190, 84, hill([70, 56, 66, 60], 110, FAR, 190) + hdb(108, 96, 74, 3, CREAM, TERRA, 'h1', 0) + raintree(46, 100, 78, 52, 5))
    s += sh(pc(R(1500, 36, 150, 7), '#b08a5e', 1.4)) + at(1512, 36, books(0, 0), .8) + pot(1618, 37, .5)
    s += sh(f(R(0, b - 1, 2000, 60), WOOD) + f(R(0, b - 1, 2000, 3), WOOD2), 'l')
    s += desklamp(1010, b + 3, 1.05) + cup(1118, b + 4) + inkpad(1470, b + 4) + pot(1612, b + 4, 1.1)
    s += sh(env(858, b - 35, 58, -3) + env(866, b - 49, 58, 2, TERRA, BUTTER) + env(860, b - 64, 58, -4, LEAF))
    s += pot(300, b + 4, 1) + books(1700, b + 4) + pot(1840, b + 4, 1.2) + books(210, b + 8)
    save('desk', 2000, 176, s, H1 + H2)


# landing: the sorting shelf
def sorting():
    b = 372
    s = ''
    cols, rows, cw, ch = 9, 5, 84, 62
    x0, y0 = 880, 40
    back = pc(R(x0 - 14, y0 - 14, cols * cw + 28, rows * ch + 26), '#b08a5e', 3)
    r = random.Random(4)
    let = ''
    for j in range(rows):
        for i in range(cols):
            a, c = x0 + i * cw + 4, y0 + j * ch
            back += f(R(a, c, cw - 8, ch - 8), '#6d5138') + f(R(a, c, cw - 8, 7), '#4f3a28')
            m = r.choice([0, 1, 2, 3, 3])
            for q in range(m):
                e = 40 + r.randrange(0, 14)
                let += env(a + r.randrange(2, cw - 8 - e - 2), c + ch - 8 - e * .66 - q * 5, e, r.choice([-3, 0, 0, 2]), r.choice([TERRA, LEAF, NAVY]), r.choice([CREAM, KRAFT, BLUSH, BUTTER, MINT]))
    s += sh(back, 'l') + sh(let)
    s += sh(f(R(0, b, 2000, 70), WOOD) + f(R(0, b, 2000, 3), WOOD2), 'l')
    s += sh(''.join(env(x, b - 10 - k * 13, 74, r.choice([-2, 1, 0]), TERRA, q) for x, m in ((760, 3), (1290, 2), (1480, 4)) for k, q in zip(range(m), [CREAM, BUTTER, BLUSH, CREAM])))
    s += pot(700, b + 6, 1.2) + cup(1420, b + 10) + desklamp(1660, b + 8, 1.3) + pot(300, b + 8, 1.2) + books(420, b + 8)
    save('sorting', 2000, 430, s)


# send: the pillar box, beside the sheet's title
def post():
    b = 122
    s = cloud(335, 44, .5) + cloud(600, 34, .5) + hill([104, 96, 108, 88, 92], 150, FAR, 800)
    s += sh(bush(330, b, 90, 20, LEAF2) + bloom(420, b, 90, 18, '#e58aa0', 8)) + hdb(660, b, 114, 3, CREAM, LEAF, 'h2', 1) + raintree(600, b, 108, 74, 5) + sh(bush(770, b, 80, 20, LEAF))
    s += road(b + 4, 30, 800) + pillar(540, b + 12, 1.02)
    save('post', 800, 150, s, H2)


# sending: from the post office end to the flats. The road is the page's progress bar, so it isn't drawn here
def route():
    b = 196
    s = cloud(1190, 74, .8) + cloud(1420, 50, .7) + cloud(150, 70, 1) + cloud(1800, 60, 1)
    s += hill([156, 130, 160, 150, 140, 150, 130, 150, 160], 250, FAR)
    s += hdb(1390, b, 152, 6, BUTTER, LEAF, 'h2', 2, -1, 5) + hdb(1552, b, 170, 7, CREAM, TERRA, 'h1', 3, 1, 4) + hdb(1750, b, 152, 5, BLUSH, LEAF, 'h2', 2, -1, 5)
    s += viaduct(128, 80, 1090, 1470, 170, 60) + raintree(1100, b, 142, 116, 5) + raintree(1330, b, 118, 84, 8)
    s += sh(bush(330, b, 120, 30, LEAF2) + bush(440, b, 130, 24, LEAF, 5) + bloom(560, b, 110, 22, '#e58aa0', 8) + bush(690, b, 130, 26, LEAF, 9) + bush(810, b, 110, 20, LEAF3, 2) + bush(930, b, 120, 26, LEAF2, 7) + bush(1220, b, 110, 22, LEAF, 7)) + palm(1500, b, 116)
    s += f(R(0, b - 1, 2000, 60), GRASS) + f(R(0, b - 1, 2000, 2.5), GRASS2) + pillar(1528, b + 6, .7)
    save('route', 2000, 250, s, H1 + H2)


# sent: evening, lights on, a letter in every letterbox
EV = dict(b=226, blocks=((1066, 152, 7, KRAFT, TERRA, 1), (1470, 176, 8, BLUSH, LEAF2, -1), (1670, 190, 7, KRAFT, TERRA, 1), (70, 190, 6, KRAFT, TERRA, 1)))


def evening():
    b = EV['b']
    p = pat_hdb('n1', TERRA2, '#8b6a5c', '#5a4a44')
    s = sun(1346, 92, 38, '#ffe3a0') + cloud(1236, 70, .8, '#fbd3ac') + cloud(1780, 70, 1, '#fbd3ac') + cloud(180, 70, 1, '#fbd3ac')
    s += hill([200, 186, 200, 196, 184, 176, 160, 170, 190], 290, '#d98d62') + hill([214, 204, 214, 210, 200, 204, 190, 196, 212], 290, '#8f8a57')
    for x, w, fl, c, a, d in EV['blocks']:
        s += hdb(x, b, w, fl, c, a, 'n1', 1, d, 4)
    g = ('#234d3a', '#2f6440', '#4c7a48')
    s += sh(bush(330, b, 120, 30, g[0]) + bush(440, b, 130, 24, g[1], 5) + bush(570, b, 120, 28, g[0], 8) + bush(690, b, 120, 22, g[2], 3) + bush(800, b, 110, 28, g[1], 9) + bush(910, b, 130, 22, g[2], 4))
    s += raintree(1042, b, 124, 88, 5, g)
    s += sh(bush(1654, b, 70, 22, g[1], 5)) + palm(1446, b, 130, g[2])
    s += f(R(0, b - 1, 2000, 70), SAND) + f(R(0, b - 1, 2000, 2.5), '#cf9f6b')
    s += bank(1254, b - 82, 4, 2, 40, 32, NAVY, None, (), 1, 3) + lamp(1238, b + 4, 118, 1)
    save('evening', 2000, 290, s, p)


def lights():
    """The lit windows alone, laid over evening.svg and faded in once by the page."""
    b, r, s = EV['b'], random.Random(6), ''
    for x, w, fl, c, a, d in EV['blocks']:
        h = fl * 22 + 30
        bx = x + (36 if d > 0 else 6)
        for j in range(fl):
            for i in range(int((w - 38) // 38)):
                if r.random() < .72:
                    s += f(R(bx + i * 38 + 15, b - h + 4 + j * 22 + 5, 14, 6.5), LIT if r.random() < .8 else '#ffb95e')
        s += f(R(x + 8, b - 23, w - 16, 3), LIT)
    s += f(P((1256, b - 109), (1280, b - 109), (1322, b + 4), (1218, b + 4)), LIT, .22)
    save('lights', 2000, 290, s)


# not found: lost at the signpost
def lost():
    b = 356
    s = sun(720, 110, 36) + cloud(900, 90, 1) + cloud(1400, 70, 1.1) + cloud(1750, 120, .9) + cloud(180, 100, 1.2) + cloud(480, 60, .7)
    s += hill([240, 180, 230, 250, 200, 150, 200, 170, 230], 440, mix(LEAF3, SKY, .6)) + hill([290, 270, 300, 310, 280, 230, 250, 260, 290], 440, mix(LEAF, SKY, .3))
    s += raintree(1590, 330, 210, 170, 5) + raintree(300, 340, 150, 120, 8) + raintree(1800, 330, 150, 110, 3)
    s += hill([330, 320, 336, 340, 326, 310, 318, 326, 336], 440, GRASS)
    pth = f'M1160 440C1180 400 1230 380 1300 {b - 16}C1400 {b - 40} 1500 {b - 24} 1620 {b - 44}l12 6C1510 {b - 12} 1430 {b - 14} 1350 {b + 6}C1320 400 1330 420 1340 440z'
    s += f(pth, '#e7d2a4') + f(f'M1300 {b - 16}C1240 {b - 40} 1150 {b - 40} 1060 {b - 52}l-14 5C1130 {b - 24} 1200 {b - 18} 1262 {b + 6}z', '#e7d2a4')
    s += palm(1040, 336, 170) + sh(bush(960, 350, 130, 34, LEAF, 5) + bloom(1440, 352, 130, 32, '#e58aa0', 8) + bush(1530, 356, 110, 28, LEAF2, 4) + bush(560, 360, 150, 34, LEAF, 5) + bloom(700, 364, 110, 26, '#e58aa0', 8))
    s += signpost(1290, b + 26, 262) + sh(bush(1290, b + 32, 66, 14, LEAF2, 5)) + mynah(1284, b - 247, 1.1)
    save('lost', 2000, 440, s)


# landing footer: the estate at night fall, by the reservoir
def night():
    b = 250
    p = pat_hdb('n2', '#d98f4e', LIT, '#4a4440')
    g = ('#1f4334', '#2b5a40', '#4c7a48')
    s = sun(1360, 84, 38, '#ffe9b8') + cloud(560, 96, 1.1, '#fbc79a') + cloud(1040, 66, .9, '#fbc79a') + cloud(1640, 100, 1.2, '#fbc79a') + cloud(90, 80, 1, '#fbc79a')
    s += hill([200, 160, 190, 180, 150, 180, 150, 170, 200], 420, '#cf7f57') + hill([230, 214, 240, 226, 206, 226, 206, 220, 236], 420, '#8c7a4f')
    for x, w, fl, c, d in ((420, 176, 7, KRAFT, 1), (620, 150, 5, BLUSH, -1), (1480, 152, 6, KRAFT, -1), (1650, 190, 8, BLUSH, 1), (80, 190, 6, BLUSH, 1)):
        s += hdb(x, b, w, fl, c, TERRA2 if d > 0 else g[1], 'n2', 2, d, x)
    s += viaduct(196, 60, 780, 1500, 180, 60, '#c9a88a') + train(980, 195, 4, TERRA, 1)
    s += sh(bush(400, b, 130, 30, g[0]) + bush(800, b, 130, 34, g[1], 5) + bush(1460, b, 120, 30, g[0], 8) + bush(1860, b, 160, 34, g[1], 3) + bush(280, b, 130, 26, g[1], 3))
    s += hawker(900, b, 260, 76, 1) + raintree(1290, b, 190, 150, 5, g) + palm(1160, b, 140, g[2])
    s += f(R(0, b - 1, 2000, 200), '#5f7d47') + sh(f(R(0, b - 1, 2000, 4), '#3f5c34')) + ''.join(table(x, b + 10) for x in (950, 1040, 1120))
    s += sh(f(f'M0 316C300 286 520 330 860 312S1500 290 2000 318V420H0z', '#7fb3b5'), 'l') + st('M240 352h120M420 376h90M760 344h140M1010 372h180M1330 346h110M1530 380h170M620 398h120M1220 404h90M90 392h100M1760 356h130', '#a9d9e8', 3)
    s += sh(f('M0 330C180 322 330 344 470 420H0zM2000 326C1800 320 1640 344 1500 420H2000z', '#3f6b3f'), 'l')
    s += raintree(150, 366, 260, 200, 8, g) + raintree(1850, 366, 280, 220, 3, g) + sh(bush(320, 390, 160, 30, g[1], 5) + bush(1660, 390, 150, 30, g[0], 5))
    save('night', 2000, 420, s, p)


# a scalloped shop awning, tiled along the top of the landing's first section
def awn():
    s = svg(104, 40, sh(awning(0, 3, 104, 24, TERRA, CREAM, 4)))
    open(os.path.join(OUT, 'awning.svg'), 'w').write(s)
    print('awning', len(gzip.compress(s.encode(), 9)), 'gz')


if __name__ == '__main__':
    for k, v in list(globals().items()):
        if callable(v) and getattr(v, '__module__', '') == '__main__' and k != 'save':
            v()
