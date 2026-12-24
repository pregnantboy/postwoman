import os, shutil, gzip
from PIL import Image, ImageDraw
from sheet import *
R='/Users/ian/Documents/postwoman/docs/rewrite/ux/redesign/flourish/logo'
S='/private/tmp/claude-502/s/961477808934/scratchpad/shots'
W='/Users/ian/Documents/postwoman'
for x in ('svg','screens'): os.makedirs(f'{R}/{x}',exist_ok=True)
SMILE=path('M452 806 C480 842 560 838 590 794 L614 812 C578 876 466 880 430 828 Z')
EYES=U(circ(380,690,54),circ(636,672,54))
def mark(k,mode):
    if k!='a': return layers(k+'m',mode)
    if mode in('paper','light'): return [(TILE,MARI),(a['face2'],'#ead9bc'),(U(EYES,SMILE),INK),(a['fcrown'],NAVY),(a['fpeak'],DEEP),(a['fbv'],CARD)]
    fg=CARD if mode=='card' else INK
    return [(D(a['face2'],EYES,SMILE,grow(U(a['fcap'],a['fb']),34)),fg),(D(U(a['fcap'],a['fb']),a['fbv']),fg)]
def favi(k):
    return [(TILE,MARI),(a['face2'],'#ead9bc'),(U(circ(380,700,72),circ(640,682,72)),INK),(a['fcap'],NAVY),(a['fb'],CARD)] if k=='a' else fav(k)
def write(name,ls,square=False):
    bs=[p.bounds for p,_ in ls]; x0,y0,x1,y1=min(b[0] for b in bs),min(b[1] for b in bs),max(b[2] for b in bs),max(b[3] for b in bs)
    w,h=round(x1-x0),round(y1-y0); ox,oy,VW,VH=-x0,-y0,w,h
    if square: VW=VH=max(w,h); ox+=(VW-w)/2; oy+=(VH-h)/2
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VW} {VH}">'+''.join(f'<path fill="{c}" d="{d(p,ox,oy)}"/>' for p,c in ls)+'</svg>\n'
    open(f'{R}/svg/{name}.svg','w').write(s); return len(gzip.compress(s.encode(),9)),VW/VH
ratio={}
for k in 'abc':
    for m in ('paper','light','card','mono'):
        z,r=write(f'{k}-logo-{m}',layers(k,m)); ratio[k]=r; z2,_=write(f'{k}-mark-{m}',mark(k,m)); print(k,m,'logo',z,'mark',z2,'ratio %.2f'%r)
    print(k,'favicon',write(f'{k}-favicon',favi(k),True)[0])
# screens: cover the old logo with the colour around it; lift the nav out so it can follow a wider logo, as the real bar does
def shot(src,name,crop,cover,nav=None):
    im=Image.open(src).convert('RGB'); dr=ImageDraw.Draw(im)
    if name=='list': im.crop((0,0,700,56)).save(f'{R}/screens/current-bar.png')
    if nav: im.crop(nav).save(f'{R}/screens/{name}-nav.png'); dr.rectangle((nav[0],nav[1],nav[2]-1,nav[3]-1),fill=im.getpixel((40,10)))
    dr.rectangle(cover,fill=im.getpixel((cover[0]-3,cover[1]-1))); im=im.crop(crop); im.quantize(255,dither=0).save(f'{R}/screens/{name}.png',optimize=True)
shot('src/list-1280.png','list',(0,0,1280,470),(44,12,160,44),(190,0,540,56))
shot('src/sent-1280.png','sent',(0,0,1280,640),(44,12,160,44),(190,0,540,56))
shot('src/email-1280.png','signin',(0,0,1280,724),(86,270,242,306))
shot('src/landing-fold-1280.png','landing',(0,0,1280,800),(44,48,176,80))
shutil.copy(f'{W}/apps/web/node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2',f'{R}/bricolage.woff2')
