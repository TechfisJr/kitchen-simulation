"""Prepare a street-level equirect panorama as the view from an upper-floor window.

From a few storeys up, the people, railings and paving near the horizon of a
street-level panorama should be far below and out of focus.  Everything from just
above the horizon downward is blurred and darkened, blending smoothly into the
sharp skyline.
Run: python scripts/window-panorama.py in.jpg out.jpg [darken=0.6]
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
darken = float(sys.argv[3]) if len(sys.argv) > 3 else 0.6
im = Image.open(src).convert('RGB').resize((4096, 2048), Image.LANCZOS)
blur = np.asarray(im.filter(ImageFilter.GaussianBlur(14)), np.float32) * darken
sharp = np.asarray(im, np.float32)
h = sharp.shape[0]
lat = (0.5 - (np.arange(h) + 0.5) / h) * 180          # degrees, + above horizon
# 0 above +3 deg (sharp), 1 below -1 deg (blurred), smooth in between.
t = np.clip((3 - lat) / 4, 0, 1)
t = t * t * (3 - 2 * t)
out = sharp * (1 - t[:, None, None]) + blur * t[:, None, None]
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(dst, quality=86, optimize=True, progressive=True)
print('saved', dst)
