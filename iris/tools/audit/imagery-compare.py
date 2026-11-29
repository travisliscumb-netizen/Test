"""Barrie 2023 ortho: same ground footprint rendered at iPhone 3x density from different tile levels.

Location: Barrie City Hall (public building), not a customer property.
Output: comparison PNG and a sharpness metric (variance of Laplacian) per panel.
usage: python3 -I iris/tools/audit/imagery-compare.py <out_dir>
Output imagery is © City of Barrie. Keep it out of the repository until the licence is confirmed.
"""
import io
import math
import os
import ssl
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageStat

OUT = sys.argv[1]
LAT, LON = 44.38955, -79.69055
BASE = 'https://gisapps.barrie.ca/image/rest/services/Public/Barrie_Ortho_2023_10cm_Cache_WebMercator/MapServer/tile/{z}/{y}/{x}'
CTX = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
W_M, H_M = 60.0, 40.0          # ground footprint in metres
OUT_W = 1170                   # iPhone 390 CSS px at 3x
OUT_H = int(OUT_W * H_M / W_M)
COS = math.cos(math.radians(LAT))


def world_px(z):
    n = 256 * 2 ** z
    x = (LON + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * n
    return x, y


def fetch(z, tx, ty, cache={}):
    key = (z, tx, ty)
    if key not in cache:
        req = urllib.request.Request(BASE.format(z=z, x=tx, y=ty), headers={'User-Agent': 'iris-audit'})
        cache[key] = Image.open(io.BytesIO(urllib.request.urlopen(req, context=CTX, timeout=30).read())).convert('RGB')
    return cache[key]


def crop(z):
    """Exact footprint from level z, at that level's native pixel density."""
    res = 156543.03392804097 / 2 ** z * COS  # ground metres per pixel
    cx, cy = world_px(z)
    hw, hh = W_M / res / 2, H_M / res / 2
    x0, y0, x1, y1 = cx - hw, cy - hh, cx + hw, cy + hh
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    mosaic = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            mosaic.paste(fetch(z, tx, ty), ((tx - tx0) * 256, (ty - ty0) * 256))
    box = (round(x0 - tx0 * 256), round(y0 - ty0 * 256), round(x1 - tx0 * 256), round(y1 - ty0 * 256))
    return mosaic.crop(box), res


def sharpness(img):
    g = img.convert('L').filter(ImageFilter.Kernel((3, 3), [0, 1, 0, 1, -4, 1, 0, 1, 0], 1, 128))
    return ImageStat.Stat(g).var[0]


def astra_filter(img):
    # Approximates map.ts: raster-saturation -0.35, brightness-max 0.62, contrast +0.08, opacity 0.82 over a near-black basemap.
    img = ImageEnhance.Color(img).enhance(0.65)
    img = img.point(lambda v: int(v * 0.62))
    img = ImageEnhance.Contrast(img).enhance(1.08)
    bg = Image.new('RGB', img.size, (10, 14, 22))
    return Image.blend(bg, img, 0.82)


panels = []
z19, r19 = crop(19)
z20, r20 = crop(20)
z21, r21 = crop(21)
z22, r22 = crop(22)
up = lambda im: im.resize((OUT_W, OUT_H), Image.BICUBIC)
cases = [
    ('A  z19 + ASTRA dimming (current behaviour)', astra_filter(up(z19)), r19),
    ('B  z19, no filter (256px tiles on 3x screen)', up(z19), r19),
    ('C  z20 native 10cm (retina tile request)', up(z20), r20),
    ('D  z21 (server-upsampled beyond source)', up(z21), r21),
]
for name, img, res in cases:
    panels.append((name, img, res, sharpness(img)))
    print(f'{name:48s} source {res:.3f} m/px, upscale x{res / (W_M / OUT_W):.1f}, sharpness {sharpness(img):8.1f}')
print(f'native-pixel sharpness (no resampling): z20 {sharpness(z20):.1f}, z21 {sharpness(z21):.1f}, z22 {sharpness(z22):.1f}')

label_h = 54
sheet = Image.new('RGB', (OUT_W * 2 + 12, (OUT_H + label_h) * 2 + 12), (8, 10, 16))
d = ImageDraw.Draw(sheet)
for i, (name, img, res, s) in enumerate(panels):
    x = (i % 2) * (OUT_W + 12)
    y = (i // 2) * (OUT_H + label_h + 12)
    d.text((x + 10, y + 8), f'{name}   |   source {res * 100:.1f} cm/px   |   sharpness {s:.0f}', fill=(230, 235, 245))
    sheet.paste(img, (x, y + label_h))
os.makedirs(OUT, exist_ok=True)
sheet.save(os.path.join(OUT, 'barrie-ortho-comparison.png'))
sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS).save(os.path.join(OUT, 'barrie-ortho-comparison-small.png'))
print('wrote', os.path.join(OUT, 'barrie-ortho-comparison.png'))
