"""Make a cooler, less saturated copy of an interior HDRI for metal reflections.

The Poly Haven interior (lebombo) is warm: brushed stainless reflecting it reads as
bronze. Keeping its window structure and dynamic range but pulling saturation down and
white-balancing towards neutral gives steel its true colour.
Run: python scripts/neutralize-hdri.py public/assets/hdri/interior_1k.hdr public/assets/hdri/interior_neutral_1k.hdr
"""
import sys
import cv2
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
img = cv2.imread(src, cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR).astype(np.float32)  # BGR, linear
# White balance: scale channels so the image mean is grey.
mean = img.reshape(-1, 3).mean(0)
img *= mean.mean() / mean
# Desaturate 55% towards luminance.
y = img @ np.array([0.0722, 0.7152, 0.2126], np.float32)
img = y[..., None] + (img - y[..., None]) * 0.45
cv2.imwrite(dst, np.maximum(img, 0))
print('wrote', dst, 'mean before', mean, 'after', img.reshape(-1, 3).mean(0))
