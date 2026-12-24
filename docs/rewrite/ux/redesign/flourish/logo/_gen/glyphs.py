"""Outline a word from Bricolage Grotesque: returns {name: pathops.Path} placed with the font's own kerning, y down, baseline 0."""
import io, pathops, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.transformPen import TransformPen
F='/Users/ian/Documents/postwoman/apps/web/node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2'
def word(text, wght=800, opsz=96, wdth=100, track=0):
    f=instantiateVariableFont(TTFont(F),dict(wght=wght,opsz=opsz,wdth=wdth)); f.flavor=None
    b=io.BytesIO(); f.save(b)
    font=hb.Font(hb.Face(b.getvalue())); buf=hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font,buf)
    gs=f.getGlyphSet(); x=0; out=[]
    for i,p in zip(buf.glyph_infos,buf.glyph_positions):
        P=pathops.Path(); gs[f.getGlyphName(i.codepoint)].draw(TransformPen(P.getPen(glyphSet=gs),(1,0,0,-1,x+p.x_offset,0)))
        P.simplify(fix_winding=True); out.append(P); x+=p.x_advance+track
    return out
if __name__=='__main__':
    for o in (24,96):
        for g,c in zip(word('Postman',opsz=o),'Postman'): print(o,c,[round(v) for v in g.bounds])
