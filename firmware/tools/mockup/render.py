"""Renders the commands from mockup.cpp to PNGs (2x), approximating the device fonts with Liberation Sans
(the FreeSans family LovyanGFX uses is metrically close to Helvetica/Arial). Usage: python3 render.py cmds.txt outdir"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

S = 2
REG = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
BOLD = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
# Font enum: Label (FreeSansBold9pt), Body (FreeSans12pt), Bold (FreeSansBold12pt), Title (FreeSansBold18pt),
# Big (FreeSansBold24pt), Digits (LovyanGFX Font8, 75 px numerals)
FONTS = [(BOLD, 12), (REG, 16), (BOLD, 16), (BOLD, 24), (BOLD, 32), (BOLD, 76)]
fonts = [ImageFont.truetype(p, s * S) for p, s in FONTS]
col = lambda h: '#' + h

def render(cmds, path):
    im = Image.new('RGB', (320 * S, 240 * S)); d = ImageDraw.Draw(im)
    for c in cmds:
        k, *a = c.split(' ', 1)[0], *c.split(' ')[1:]
        a = c.split(' ')
        k = a[0]
        if k == 'fill': d.rectangle([0, 0, 320 * S, 240 * S], fill=col(a[1]))
        elif k == 'rect':
            x, y, w, h = map(int, a[1:5]); d.rectangle([x * S, y * S, (x + w) * S - 1, (y + h) * S - 1], fill=col(a[5]))
        elif k == 'round':
            x, y, w, h, r = map(int, a[1:6]); box = [x * S, y * S, (x + w) * S - 1, (y + h) * S - 1]
            if a[7] == '1': d.rounded_rectangle(box, r * S, fill=col(a[6]))
            else: d.rounded_rectangle(box, r * S, outline=col(a[6]), width=S)
        elif k == 'line':
            x0, y0, x1, y1 = map(int, a[1:5]); d.line([x0 * S, y0 * S, x1 * S, y1 * S], fill=col(a[5]), width=S)
        elif k == 'circle':
            x, y, r = map(int, a[1:4]); box = [(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S]
            d.ellipse(box, fill=col(a[4])) if a[5] == '1' else d.ellipse(box, outline=col(a[4]), width=S)
        elif k == 'ring':
            x, y, r0, r1 = map(int, a[1:5]); d.ellipse([(x - r1) * S, (y - r1) * S, (x + r1) * S, (y + r1) * S], outline=col(a[5]), width=(r1 - r0) * S)
        elif k == 'tri':
            p = list(map(int, a[1:7])); d.polygon([(p[i] * S, p[i + 1] * S) for i in (0, 2, 4)], fill=col(a[7]))
        elif k == 'text':
            x, y, f, al = map(int, a[1:5]); s = ' '.join(a[6:])
            if not s: continue
            anchor = ['l', 'm', 'r'][al] + 'm'
            d.text((x * S, y * S), s, font=fonts[f], fill=col(a[5]), anchor=anchor)
    im.save(path)

def main(src, out):
    os.makedirs(out, exist_ok=True)
    name, cmds = None, []
    for line in open(src).read().splitlines():
        if line.startswith('screen '):
            if name: render(cmds, os.path.join(out, name + '.png'))
            name, cmds = line.split(' ', 1)[1], []
        elif line: cmds.append(line)
    if name: render(cmds, os.path.join(out, name + '.png'))

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
