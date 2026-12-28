import build
from build import R,ratio
O={'a':('A. The o wears the cap','The postie from your screens is already the most recognisable thing in the product, so the cap goes on the o. The mark is the postie looking out of a marigold card.',
  'My pick. It could only belong to this product, the word still reads first, and the face stays clear at 16 px.','Watch for: at bar size the envelope on the cap shrinks to a small white badge.'),
 'b':('B. Two stamps, still joined','The word is printed on a pair of stamps torn from a sheet, with the perforation running between "Post" and "man". The mark is one stamp from the same sheet.',
  'Choose this if you want the logo to be the boldest block in the bar. It links straight to the campaign stamps.','Watch for: it splits the name in two, it competes with the coloured tab beside it, and on a dark browser tab only the P shows.'),
 'c':('C. The P is an envelope','The P is an envelope standing on a post, and its flap makes the hole in the letter. The other letters are cut with straight scissor cuts, like the paper art.',
  'Choose this if you want the plainest, quickest logo. It is the smallest file and works best in one colour.','Watch for: it has the least warmth of the three, and at bar size the scissor cuts disappear.')}
def lg(k,m,h,x,y,scr=''): return f'<img class="lg" src="svg/{k}-logo-{m}.svg" alt="" style="left:{x}px;top:{y}px;height:{h}px;width:{h*ratio[k]:.1f}px">'
def tabs(k,dark=False):
    return f'<div class="tabs{" tabs--dark" if dark else ""}"><span class="t"><i class="dot" style="background:#7a8794"></i>Inbox</span><span class="t t--on"><img src="svg/{k}-favicon.svg" width="16" height="16" alt="">Campaigns - Postman</span><span class="t"><i class="dot" style="background:#5b8c7b"></i>Calendar</span></div>'
def opt(k):
    n,idea,why,watch=O[k]; nav=lambda f:f'<img class="lg" src="screens/{f}-nav.png" alt="" style="left:{48+28*ratio[k]+40-6:.0f}px;top:0;width:350px;height:56px">'
    big=min(200,int(1000/ratio[k]))
    return f'''<section class="opt" id="{k}" aria-labelledby="{k}-h">
<div class="big"><img src="svg/{k}-logo-paper.svg" alt="Postman, option {k.upper()}" style="height:{big}px"></div>
<div class="say"><h2 id="{k}-h">{n}</h2><div><p>{idea}</p></div><div><p>{why}</p><p class="q">{watch}</p></div></div>
<h3>In the campaigns bar, 28 px high</h3>
<div class="scr"><div style="width:1280px"><img src="screens/list.png" width="1280" height="470" alt="The campaigns page with option {k.upper()} in the bar">{nav('list')}{lg(k,'paper',28,48,14)}</div></div>
<h3>On sign-in</h3>
<div class="scr"><div style="width:1280px"><img src="screens/signin.png" width="1280" height="724" alt="The sign-in page with option {k.upper()}">{lg(k,'paper',44,90,250)}</div></div>
<h3>On the landing page</h3>
<div class="scr"><div style="width:1280px"><img src="screens/landing.png" width="1280" height="800" alt="The landing page with option {k.upper()} on marigold">{lg(k,'light',36,48,46)}</div></div>
<h3>On the green Sent page</h3>
<div class="scr"><div style="width:1280px"><img src="screens/sent.png" width="1280" height="640" alt="The Sent page with option {k.upper()} in the bar">{nav('sent')}{lg(k,'paper',28,48,14)}</div></div>
<div class="green"><img src="svg/{k}-logo-card.svg" alt="Option {k.upper()} in white on green" style="height:{int(big*.6)}px"><img src="svg/{k}-mark-card.svg" alt="" style="height:{int(big*.6)}px"></div>
<div class="rest"><div><h3>Browser tab, true size</h3>{tabs(k)}{tabs(k,True)}
<p class="ic"><img src="svg/{k}-favicon.svg" height="16" width="16" alt="16 px"><img src="svg/{k}-favicon.svg" height="32" width="32" alt="32 px"><img src="svg/{k}-mark-paper.svg" height="96" alt="The mark, large"><img src="svg/{k}-mark-mono.svg" height="96" alt="The mark in one colour"></p></div>
<div><h3>On the other colours, and in one colour, 28 px high</h3><div class="flds">{''.join(f'<span style="background:{c}"><img src="svg/{k}-logo-{m}.svg" height="28" alt=""></span>' for c,m in (('#f0b13a','light'),('#9dbb66','light'),('#9cc5dc','light'),('#ee8a66','light'),('#1c5a3d','card'),('#fffcf6','mono')))}</div></div></div>
</section>'''
OLD='<svg viewBox="0 0 56 40" height="{h}" aria-hidden="true"><rect x="3" y="6" width="26" height="30" rx="1" fill="#c8402a"/><rect x="3" y="6" width="26" height="30" rx="1" fill="none" stroke="#f6f1e7" stroke-width="3" stroke-dasharray="0 4.35" stroke-linecap="round"/><path d="M9 15h14v11H9zm0 0 7 6 7-6" fill="none" stroke="#fffcf6" stroke-width="2" stroke-linejoin="round"/><circle cx="31" cy="15" r="10" fill="none" stroke="#1f2f5c" stroke-width="2.5"/><path d="M43 10c2-1.6 4 1.6 6 0s4 1.6 6 0M43 15c2-1.6 4 1.6 6 0s4 1.6 6 0M43 20c2-1.6 4 1.6 6 0s4 1.6 6 0" fill="none" stroke="#1f2f5c" stroke-width="2" stroke-linecap="round"/></svg>'
CSS='''@font-face{font-family:B;src:url(bricolage.woff2);font-weight:200 800}
*{box-sizing:border-box}body{margin:0;background:#f6f1e7;color:#221d17;font:400 17px/1.5 B,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{width:min(1280px,100%);margin:auto}h1,h2,h3,p{margin:0;text-wrap:balance}h1,h2{letter-spacing:-.04em;font-weight:700;line-height:1}h1{font-size:clamp(2.4rem,5vw,3.75rem)}h2{font-size:2.5rem}
h3{font-size:1.05rem;font-weight:600;margin:56px 0 14px}a{color:#1f2f5c;text-underline-offset:3px}a:focus-visible,.scr:focus-visible{outline:2px solid #1f2f5c;outline-offset:2px}
.top{padding:56px 0 72px;display:grid;grid-template-columns:1fr 700px;gap:56px;align-items:end}.top p{margin-top:18px;max-width:44ch}.top nav{display:flex;gap:24px;margin-top:22px;font-weight:600}
.now figcaption{margin-top:12px;color:#645a4c}.now{margin:0}.now .l{display:flex;gap:18px;align-items:center;font-size:62px;font-weight:700;letter-spacing:-.03em;margin-bottom:28px}.now img{display:block;width:700px;max-width:none}
.opt{border-top:4px solid #221d17;padding-bottom:96px}.big{min-height:340px;display:grid;place-items:center;padding:56px 0 40px}.big img{max-width:100%}
.say{display:grid;grid-template-columns:1.1fr 1.2fr 1.2fr;gap:40px}.say .q{margin-top:10px;color:#645a4c}
.scr{overflow-x:auto;background:#f6f1e7;box-shadow:0 0 0 1px #e2d8c6}.scr>div{position:relative}.scr img{display:block;max-width:none}.lg{position:absolute}
.green{background:#1c5a3d;margin-top:24px;min-height:240px;display:flex;flex-wrap:wrap;gap:72px;align-items:center;justify-content:center;padding:48px;box-shadow:inset 0 -4px #143f2b}.green img{max-width:100%}
.rest{display:grid;grid-template-columns:1fr 1fr;gap:48px}.tabs{display:flex;background:#dfe1e5;padding:8px 8px 0;font:12px/16px system-ui,sans-serif;color:#3c4043;margin-bottom:12px}.tabs--dark{background:#1f2023;color:#c4c7c5}
.t{display:flex;gap:8px;align-items:center;padding:8px 12px 9px;width:186px;white-space:nowrap;overflow:hidden}.t--on{background:#fff;border-radius:8px 8px 0 0;color:#1f1f1f}.tabs--dark .t--on{background:#3b3c3f;color:#fff}.dot{width:16px;height:16px;border-radius:50%;flex:none}
.ic{display:flex;gap:28px;align-items:end;margin-top:24px}.flds{display:grid;grid-template-columns:repeat(2,1fr)}.flds span{display:grid;place-items:center;height:84px}
@media(max-width:1319px){main{padding:0 24px}}@media(max-width:900px){.top,.say,.rest{grid-template-columns:minmax(0,1fr)}.now{overflow-x:auto}.big{min-height:200px}}'''
html=f'''<!doctype html><html lang="en-SG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Three new Postman logos</title><link rel="icon" href="svg/a-favicon.svg"><style>{CSS}</style></head><body><main>
<header class="top"><div><h1>Three new Postman logos</h1><p>I recommend A. It is built from your own postie, so it already belongs on every screen.</p><nav aria-label="Options"><a href="#a">A, the cap</a><a href="#b">B, the stamps</a><a href="#c">C, the envelope</a></nav></div>
<figure class="now"><div class="l">{OLD.format(h=68)}Postman</div><img src="screens/current-bar.png" width="700" height="56" alt="The current logo in the campaigns bar"><figcaption>Today: thin lines inside a small stamp, next to plain type.</figcaption></figure></header>
{opt('a')}{opt('b')}{opt('c')}</main></body></html>'''
html=html.replace('class="scr"','class="scr" tabindex="0" role="group" aria-label="Screen, scrolls sideways on a small window"')
open(f'{R}/index.html','w').write(html)
