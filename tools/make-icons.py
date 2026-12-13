"""Draws the extension icons (16, 32, 48, 128 px) into extension/icons/ and a 128 px store icon.
Teal tile (brand #0f766e) with a white graduation cap; "GWA" under it from 48 px up.
Run: python3 tools/make-icons.py  (needs Pillow and DejaVu Sans Bold)"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
TEAL, TEAL2, GOLD = (15, 118, 110), (13, 148, 136), (251, 191, 36)


def icon(size):
    s = 8  # draw large, then shrink for smooth edges
    W = size * s
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pad = 0 if size <= 16 else W // 16
    # vertical gradient tile
    tile = Image.new('RGBA', (W, W))
    td = ImageDraw.Draw(tile)
    for y in range(W):
        t = y / W
        td.line([(0, y), (W, y)], fill=tuple(int(TEAL2[i] + (TEAL[i] - TEAL2[i]) * t) for i in range(3)) + (255,))
    mask = Image.new('L', (W, W), 0)
    ImageDraw.Draw(mask).rounded_rectangle([pad, pad, W - pad - 1, W - pad - 1], radius=W // 5, fill=255)
    im.paste(tile, (0, 0), mask)

    text = size >= 48
    cx = W / 2
    cy = W * (0.36 if text else 0.47)
    cw = W * (0.33 if text else 0.40)   # half-width of the cap board
    ch = cw * 0.45                      # half-height of the board
    white = (255, 255, 255, 255)
    # cap body under the board
    bw = cw * 0.55
    d.polygon([(cx - bw, cy + ch * 0.2), (cx + bw, cy + ch * 0.2), (cx + bw, cy + ch * 1.15),
               (cx, cy + ch * 1.55), (cx - bw, cy + ch * 1.15)], fill=(225, 245, 242, 255))
    # board (diamond)
    d.polygon([(cx, cy - ch), (cx + cw, cy), (cx, cy + ch), (cx - cw, cy)], fill=white)
    # tassel
    tw = max(W // 60, 2 * s)
    d.line([(cx + cw * 0.70, cy + ch * 0.05), (cx + cw * 0.70, cy + ch * 1.45)], fill=GOLD + (255,), width=tw)
    r = tw * 1.3
    d.ellipse([cx + cw * 0.70 - r, cy + ch * 1.45 - r, cx + cw * 0.70 + r, cy + ch * 1.45 + r], fill=GOLD + (255,))
    if text:
        f = ImageFont.truetype(FONT, int(W * 0.25))
        d.text((cx, W * 0.76), 'GWA', font=f, fill=white, anchor='mm')
    return im.resize((size, size), Image.LANCZOS)


out = os.path.join(ROOT, 'extension', 'icons')
os.makedirs(out, exist_ok=True)
for n in (16, 32, 48, 128):
    icon(n).save(os.path.join(out, 'icon%d.png' % n))
# Chrome Web Store wants a 128 px icon with about 16 px of transparent padding (96 px artwork)
store = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
store.paste(icon(96), (16, 16))
os.makedirs(os.path.join(ROOT, 'store'), exist_ok=True)
store.save(os.path.join(ROOT, 'store', 'store-icon-128.png'))
print('icons written')
