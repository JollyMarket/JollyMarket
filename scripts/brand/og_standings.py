"""Compose the Open Graph image source (scripts/brand/og.svg): lockup + tagline on the
left, a Standings card on the right. All text is outlined to paths.

Needs /tmp/Fraunces.ttf, /tmp/Inter.ttf and a venv with fonttools + uharfbuzz
(see docs/brand.md). Run from the repo root:  /tmp/ftv/bin/python scripts/brand/og_standings.py
"""
import re
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

INK, MUTED, BG, SURFACE, BORDER = '#1C1715', '#6F6862', '#F7F3EA', '#FFFDF8', '#E6DED1'
PINE, PINE_SOFT, CRAN, CRAN_SOFT, GOLD = '#2E5E3E', '#E3EDE4', '#A63A35', '#F5E3E1', '#D4A02A'


def ntos(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s == '-0' else s


class Face:
    def __init__(self, path, **axes):
        blob = hb.Blob.from_file_path(path)
        self.font = hb.Font(hb.Face(blob))
        self.font.set_variations(axes)
        self.upm = self.font.face.upem

    def shape(self, text, features):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.font, buf, features)
        return buf.glyph_infos, buf.glyph_positions

    def width(self, text, size, features=None):
        _, pos = self.shape(text, features or {})
        return sum(p.x_advance for p in pos) * size / self.upm

    def path(self, text, size, x, y, anchor='start', features=None):
        """Outline `text` with its baseline at y; anchor is start/middle/end."""
        features = features or {}
        infos, pos = self.shape(text, features)
        s = size / self.upm
        w = sum(p.x_advance for p in pos) * s
        x -= {'start': 0, 'middle': w / 2, 'end': w}[anchor]
        pen = SVGPathPen(None, ntos=ntos)
        cx = 0
        for info, p in zip(infos, pos):
            gx = x + (cx + p.x_offset) * s
            gy = y - p.y_offset * s
            self.font.draw_glyph_with_pen(info.codepoint, TransformPen(pen, (s, 0, 0, -s, gx, gy)))
            cx += p.x_advance
        return pen.getCommands(), w


fraunces_display = Face('/tmp/Fraunces.ttf', wght=400, opsz=144, SOFT=50, WONK=0)
fraunces_title = Face('/tmp/Fraunces.ttf', wght=600, opsz=72, SOFT=50, WONK=0)
inter = {w: Face('/tmp/Inter.ttf', wght=w, opsz=28) for w in (500, 600, 700)}
TNUM = {'tnum': True}

out = []
def add(svg):
    out.append(svg)

def text(face, s, size, x, y, fill, anchor='start', features=None, extra=''):
    d, w = face.path(s, size, x, y, anchor, features)
    add(f'<path fill="{fill}"{extra} d="{d}"/>')
    return w

STAR = 'M0 -43 L9 -9 L43 0 L9 9 L0 43 L-9 9 L-43 0 L-9 -9 Z'
def star(x, y, r, fill=GOLD, opacity=None):
    op = f' opacity="{opacity}"' if opacity is not None else ''
    return f'<path fill="{fill}"{op} transform="translate({x} {y}) scale({ntos(r / 43)})" d="{STAR}"/>'

W, H = 1200, 630

# --- background + faint sparkles (corners only, clear of text) ---
add(f'<rect width="{W}" height="{H}" fill="{BG}"/>')
for x, y, r, o in [(612, 78, 11, .12), (1158, 64, 15, .12), (96, 560, 20, .09), (560, 552, 10, .1), (1166, 574, 10, .1)]:
    add(star(x, y, r, opacity=o))

# --- left: lockup + two-line tagline ---
lockup = open('public/brand/lockup.svg').read()
lockup_body = re.search(r'</title>(.*)</svg>', lockup, re.S).group(1).strip()
LS = 0.225          # lockup scale
MARK_LEFT, MARK_TOP, MARK_BOTTOM = 131, 30, 710   # visible bounds in lockup units
LEFT = 72
lock_top = 168
lx, ly = LEFT - MARK_LEFT * LS, lock_top - MARK_TOP * LS
add(f'<g transform="translate({ntos(lx)} {ntos(ly)}) scale({LS})">{lockup_body}</g>')
tag_size, tag_lead = 42, 54
tag_y = lock_top + (MARK_BOTTOM - MARK_TOP) * LS + 74
for i, line in enumerate(['Private prediction markets', 'for friends.']):
    text(fraunces_display, line, tag_size, LEFT, tag_y + i * tag_lead, MUTED)

# --- right: Standings card ---
cw, ch = 500, 400
cx0, cy0 = W - 72 - cw, (H - ch) // 2
add('<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="150%">'
    '<feDropShadow dx="0" dy="14" stdDeviation="20" flood-color="#5A4632" flood-opacity="0.10"/>'
    '<feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-color="#5A4632" flood-opacity="0.06"/>'
    '</filter></defs>')
add(f'<rect x="{cx0}" y="{cy0}" width="{cw}" height="{ch}" rx="20" fill="{SURFACE}" filter="url(#sh)"/>')
add(f'<rect x="{cx0 + .5}" y="{cy0 + .5}" width="{cw - 1}" height="{ch - 1}" rx="19.5" fill="none" stroke="{BORDER}"/>')

pad = 32
text(fraunces_title, 'Standings', 36, cx0 + pad, cy0 + 62, INK)
right = cx0 + cw - pad
pill_w, pill_h = 104, 36
nw_right = right - pill_w - 22
text(inter[500], 'Net worth', 17, nw_right, cy0 + 62, MUTED, 'end')
head_h = 88
add(f'<rect x="{cx0 + pad}" y="{cy0 + head_h}" width="{cw - 2 * pad}" height="1" fill="{BORDER}"/>')

rows = [
    ('M', 'Maya', '#D3E0D5', PINE, '142.80', '+42.8%', None),
    ('T', 'Theo', '#EDE0BF', '#7A5A14', '118.25', '+18.3%', 'up'),
    ('P', 'Priya', '#EFD9D6', CRAN, '96.40', '\u22123.6%', 'down'),
    ('S', 'Sam', '#DDD7CE', '#4A433E', '71.10', '\u221228.9%', None),
]
row_h = (ch - head_h - 16) / len(rows)
for i, (ini, name, av_fill, av_ink, nw, ret, move) in enumerate(rows):
    top = cy0 + head_h + 8 + i * row_h
    cy = top + row_h / 2
    if i == 0:
        add(f'<rect x="{cx0 + 12}" y="{ntos(top + 2)}" width="{cw - 24}" height="{ntos(row_h - 4)}" rx="14" fill="{GOLD}" opacity="0.09"/>')
    elif i > 1:
        add(f'<rect x="{cx0 + pad}" y="{ntos(top)}" width="{cw - 2 * pad}" height="1" fill="{BORDER}"/>')
    rank_x = cx0 + pad + 10
    if i == 0:
        add(star(rank_x, ntos(cy), 13))
    else:
        text(inter[600], str(i + 1), 22, rank_x, cy + 8, MUTED, 'middle', TNUM)
    av_x, av_r = cx0 + pad + 62, 24
    add(f'<circle cx="{av_x}" cy="{ntos(cy)}" r="{av_r}" fill="{av_fill}"/>')
    text(inter[600], ini, 21, av_x, cy + 7.6, av_ink, 'middle')
    name_x = av_x + av_r + 18
    nwid = text(inter[500], name, 26, name_x, cy + 9.4, INK)
    if move:
        ax, s = name_x + nwid + 10, 5.5
        if move == 'up':
            add(f'<path fill="{PINE}" d="M{ntos(ax)} {ntos(cy + s * .8)} L{ntos(ax + s)} {ntos(cy - s * .95)} L{ntos(ax + 2 * s)} {ntos(cy + s * .8)} Z"/>')
        else:
            add(f'<path fill="{CRAN}" d="M{ntos(ax)} {ntos(cy - s * .8)} L{ntos(ax + s)} {ntos(cy + s * .95)} L{ntos(ax + 2 * s)} {ntos(cy - s * .8)} Z"/>')
    text(inter[600], nw, 26, nw_right, cy + 9.4, INK, 'end', TNUM)
    up = ret.startswith('+')
    px = right - pill_w
    add(f'<rect x="{px}" y="{ntos(cy - pill_h / 2)}" width="{pill_w}" height="{pill_h}" rx="{pill_h / 2}" fill="{PINE_SOFT if up else CRAN_SOFT}"/>')
    text(inter[600], ret, 19, px + pill_w / 2, cy + 6.9, PINE if up else CRAN, 'middle', TNUM)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">\n'
       + '\n'.join(out) + '\n</svg>\n')
open('scripts/brand/og.svg', 'w').write(svg)
