from opts import *
def svg(layers,h,pad=0,extra=''):
    bs=[p.bounds for p,_ in layers]; x0=min(b[0] for b in bs)-pad;y0=min(b[1] for b in bs)-pad;x1=max(b[2] for b in bs)+pad;y1=max(b[3] for b in bs)+pad
    W,H=round(x1-x0),round(y1-y0)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" height="{h}" {extra}>'+''.join(f'<path fill="{c}" d="{d(p,-x0,-y0)}"/>' for p,c in layers)+'</svg>'
a,b,c=A(),B(),C()
def layers(t,mode):   # paper: full colour; light: on the light fields; card: white, on green; mono: one colour
    fg={'paper':INK,'light':INK,'card':CARD,'mono':INK}[mode]
    if t[0]=='a':
        L=a['letters'] if t=='a' else a['face']
        return [(L,fg)]+([(a['crown'],NAVY),(a['peak'],DEEP),(a['badge'],CARD)] if mode in('paper','light') else [(a['cap'],fg)])
    if t=='b':
        return {'paper':[(b['f1'],NAVY),(b['f2'],MARI),(b['l1'],CARD),(b['l2'],INK)],'light':[(b['f1'],NAVY),(b['f2'],CARD),(b['l1'],CARD),(b['l2'],INK)]}.get(mode,[(b['s1'],fg),(b['s2'],fg)])
    if t=='bm':
        return {'paper':[(b['fm'],NAVY),(b['p'],MARI)],'light':[(b['fm'],NAVY),(b['p'],CARD)]}.get(mode,[(b['mark'],fg)])
    P_=[(c['p'],RED if mode=='paper' else fg)]+([(c['flap'],CARD)] if mode in('paper','light') else [])
    return P_+([(c['rest'],fg)] if t=='c' else [])
TILE=P((0,0),(1000,0),(1000,1000),(0,1000))
def fav(k):
    if k=='a2': return [(TILE,MARI),(a['face2'],'#ead9bc'),(U(circ(380,680,48),circ(640,665,48)),INK),(a['fcap'],NAVY),(a['fb'],CARD)]
    if k=='a': return [(TILE,MARI),(a['fo'],INK),(a['fcap'],NAVY),(a['fb'],CARD)]
    if k=='b': return [(b['fav'],NAVY),(b['favp'],MARI)]
    return layers('cm','paper')
FIELDS=(('#f6f1e7','paper'),('#f0b13a','light'),('#9dbb66','light'),('#9cc5dc','light'),('#ee8a66','light'),('#1c5a3d','card'),('#fffcf6','mono'))
if __name__=='__main__':
    h='<body style="margin:0;font:12px sans-serif;background:#f6f1e7">'
    for k in 'abc':
        h+=f'<div style="padding:16px 24px;display:flex;gap:40px;align-items:center">{svg(layers(k,"paper"),150)}{svg(layers(k+"m","paper"),150)}{svg(fav(k),150)}{svg(fav(k),32)}{svg(fav(k),16)}<span style="background:#2b2b2e;padding:8px">{svg(fav(k),16)} {svg(fav(k),32)}</span></div>'
        for bg,m in FIELDS:
            h+=f'<span style="background:{bg};display:inline-flex;gap:14px;align-items:center;padding:8px 10px">{svg(layers(k,m),28)}{svg(layers(k+"m",m),32)}{svg(layers(k+"m",m),16)}</span>'
        print(k,len(gzip.compress(svg(layers(k,'paper'),28).encode(),9)),len(gzip.compress(svg(layers(k+'m','paper'),28).encode(),9)))
    h+='<p>'+''.join(svg(fav('a2'),n)+' ' for n in (150,32,16))
    open('out/sheet.html','w').write(h)
