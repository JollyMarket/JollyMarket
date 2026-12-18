import json,re
B='/Users/mu/Repos/JollyMarket-wt/brand-auth/'
j=json.load(open('/tmp/wm.json'))
mark=open(B+'public/brand/logo-mark.svg').read()
inner=re.search(r'</title>(.*)</svg>',mark,re.S).group(1).strip()
W=round(800+j['wmw']*3.2+30); H=740
def lockup_body(ink):
    return f'<g transform="translate(-142 -142)">{inner}</g>\n  <path fill="{ink}" transform="translate(800 482) scale(3.2)" d="{j["wm"]}"/>'
for name,ink in [('lockup.svg','#1C1715'),('lockup-dark.svg','#F3EEE4')]:
    open(B+'public/brand/'+name,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W/5:.0f}" height="{H/5:.0f}">\n  <title>JollyMarket</title>\n  {lockup_body(ink)}\n</svg>\n')
# OG
s=0.3; lx=96; ly=170
star=lambda x,y,r,o:f'<path fill="#D4A02A" opacity="{o}" transform="translate({x} {y}) scale({r/43})" d="M0 -43 L9 -9 L43 0 L9 9 L0 43 L-9 9 L-43 0 L-9 -9 Z"/>'
stars=''.join(star(*a) for a in [(1010,140,38,.10),(1100,260,16,.10),(1030,430,22,.08),(1080,500,30,.07),(860,110,10,.10),(1150,380,9,.10)])
og=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
<rect width="1200" height="630" fill="#F7F3EA"/>{stars}
<g transform="translate({lx} {ly}) scale({s})">{lockup_body('#1C1715')}</g>
<path fill="#6F6862" transform="translate({lx+800*s} {ly+H*s+40}) scale(0.4)" d="{j['tag']}"/>
</svg>'''
open('/tmp/og.svg','w').write(og)
print(W,H)
