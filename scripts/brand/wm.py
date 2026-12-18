import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
def instance(w):
    f=TTFont('Fraunces.ttf'); ax={a.axisTag:(a.minValue,a.maxValue) for a in f['fvar'].axes}
    print(ax,file=sys.stderr)
    return instantiateVariableFont(f,{'wght':w,'opsz':min(144,ax['opsz'][1]),'SOFT':50,'WONK':0})
def text_path(f,text,size,x,y):
    gs=f.getGlyphSet(); cmap=f.getBestCmap(); upm=f['head'].unitsPerEm; s=size/upm
    pen=SVGPathPen(gs); cx=0
    for ch in text:
        g=cmap[ord(ch)]
        gs[g].draw(TransformPen(pen,(s,0,0,-s,x+cx*s,y))); cx+=f['hmtx'][g][0]
    return pen.getCommands(), cx*s
import json
f6=instance(600); f4=instance(400)
d,w=text_path(f6,'JollyMarket',100,0,0)
t,tw=text_path(f4,'Private prediction markets for friends.',100,0,0)
json.dump({'wm':d,'wmw':w,'tag':t,'tagw':tw,'asc':f6['OS/2'].sCapHeight/f6['head'].unitsPerEm},open('wm.json','w'))
