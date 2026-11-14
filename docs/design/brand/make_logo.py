"""Makes a transparent, tightly cropped PNG from the supplied JPEG without redrawing or recolouring it.

Only the white background connected to the image border becomes transparent. Pixels inside the logo keep their exact
colours. Anti-aliased edge pixels (a blend of logo colour and white) get the logo colour of their nearest interior
neighbours and an alpha that reproduces the blend, so no white fringe is left.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
rgb = np.asarray(Image.open(src).convert('RGB')).astype(np.float64)
h, w, _ = rgb.shape

whiteish = rgb.min(axis=2) >= 235
exterior = np.zeros((h, w), dtype=bool)
exterior[0, 0] = True
while True:
    grown = exterior.copy()
    grown[1:, :] |= exterior[:-1, :]
    grown[:-1, :] |= exterior[1:, :]
    grown[:, 1:] |= exterior[:, :-1]
    grown[:, :-1] |= exterior[:, 1:]
    grown &= whiteish
    if (grown == exterior).all():
        break
    exterior = grown
print('exterior fraction', round(exterior.mean(), 3))

# Edge band: logo pixels within 2px of the exterior.
ext_img = Image.fromarray(exterior.astype(np.uint8) * 255, 'L')
near_ext = np.asarray(ext_img.filter(ImageFilter.MaxFilter(5))) > 0
band = near_ext & ~exterior
interior = ~exterior & ~band

# Foreground colour for band pixels: grow known interior colours outward.
fg = rgb.copy()
known = interior.copy()
for _ in range(4):
    acc = np.zeros_like(fg)
    cnt = np.zeros((h, w))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0:
                continue
            k = np.roll(np.roll(known, dy, axis=0), dx, axis=1)
            c = np.roll(np.roll(fg, dy, axis=0), dx, axis=1)
            acc += c * k[..., None]
            cnt += k
    fill = band & ~known & (cnt > 0)
    fg[fill] = acc[fill] / cnt[fill][:, None]
    known = known | fill

# Alpha reproducing pixel = a*fg + (1-a)*white, least squares over channels.
d_fg = 255.0 - fg
d_px = 255.0 - rgb
den = (d_fg * d_fg).sum(axis=2)
alpha = np.where(den > 1, (d_fg * d_px).sum(axis=2) / np.maximum(den, 1), 0.0)
alpha = np.clip(alpha, 0, 1)
alpha[interior] = 1.0
alpha[exterior] = 0.0

out_rgb = np.where(interior[..., None], rgb, fg)
out = np.dstack([np.clip(out_rgb, 0, 255), alpha * 255]).round().astype(np.uint8)
img = Image.fromarray(out, 'RGBA')
bbox = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
pad = 2
l, t, r, b = bbox
img = img.crop((max(l - pad, 0), max(t - pad, 0), min(r + pad, w), min(b + pad, h)))
img.save(dst, optimize=True)
print('bbox', bbox, 'out size', img.size, 'aspect', round(img.size[0] / img.size[1], 4))
