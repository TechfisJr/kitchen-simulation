"""Crop a registered plan image to a metre region with a labelled grid, for reading positions.

  python -I scripts/plan-tools/zone.py <plan.png> <out.png> x0 y0 x1 y1 [--grid 0.5] [--fine 0.1] [--px 1600]
             [--items src/data/floors/<rev>.json]

The plan image must be in the frame of floor3.json bgImages[0] (as written by register_plan.py).
With --items, item footprints of that plan JSON are drawn (magenta) with their ids for checking.
"""
import sys, json, argparse
from pathlib import Path
import numpy as np, cv2

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument('img'); ap.add_argument('out'); ap.add_argument('box', nargs=4, type=float)
ap.add_argument('--grid', type=float, default=.5); ap.add_argument('--fine', type=float, default=.1)
ap.add_argument('--px', type=int, default=1600); ap.add_argument('--items')
a = ap.parse_args()
bg = json.loads((ROOT / 'src/data/floor3.json').read_text(encoding='utf-8'))['bgImages'][0]
im = cv2.imread(a.img); H, W = im.shape[:2]; mpp = bg['w'] / W
x0, y0, x1, y1 = a.box
c0, r0 = int((x0 - bg['x']) / mpp), int((y0 - bg['y']) / mpp); c1, r1 = int((x1 - bg['x']) / mpp), int((y1 - bg['y']) / mpp)
crop = im[max(0, r0):r1, max(0, c0):c1]
f = a.px / crop.shape[1]; crop = cv2.resize(crop, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
ppm = f / mpp  # output px per metre
def X(x): return int((x - x0) * ppm)
def Y(y): return int((y - y0) * ppm)
ov = crop.copy()
for k, (step, col, th) in enumerate(((a.fine, (235, 225, 200), 1), (a.grid, (60, 170, 240), 1))):
    if step <= 0: continue
    for gx in np.arange(np.ceil(x0 / step) * step, x1, step): cv2.line(ov, (X(gx), 0), (X(gx), ov.shape[0]), col, th)
    for gy in np.arange(np.ceil(y0 / step) * step, y1, step): cv2.line(ov, (0, Y(gy)), (ov.shape[1], Y(gy)), col, th)
crop = cv2.addWeighted(ov, .45, crop, .55, 0)
for gx in np.arange(np.ceil(x0 / a.grid) * a.grid, x1, a.grid): cv2.putText(crop, f'{gx:.1f}', (X(gx) + 2, 14), cv2.FONT_HERSHEY_SIMPLEX, .42, (20, 90, 200), 1)
for gy in np.arange(np.ceil(y0 / a.grid) * a.grid, y1, a.grid): cv2.putText(crop, f'{gy:.1f}', (2, Y(gy) - 3), cv2.FONT_HERSHEY_SIMPLEX, .42, (20, 90, 200), 1)
if a.items:
    plan = json.loads(Path(a.items).read_text(encoding='utf-8'))
    for it in plan['items']:
        r = np.radians(it['rot']); c, s = np.cos(r), np.sin(r); hw, hd = it['w'] / 2, it['d'] / 2
        pts = np.array([(X(it['x'] + dx * c - dy * s), Y(it['y'] + dx * s + dy * c)) for dx, dy in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))], np.int32)
        if not (x0 - 1 < it['x'] < x1 + 1 and y0 - 1 < it['y'] < y1 + 1): continue
        cv2.polylines(crop, [pts], True, (200, 40, 200), 2)
        fx, fy = it['x'] - s * hd, it['y'] + c * hd  # front edge midpoint (rot 0 = front faces +y)
        cv2.circle(crop, (X(fx), Y(fy)), 4, (200, 40, 200), -1)
        cv2.putText(crop, it['id'], (X(it['x']) - 30, Y(it['y'])), cv2.FONT_HERSHEY_SIMPLEX, .38, (150, 0, 150), 1)
cv2.imwrite(a.out, crop); print(a.out, crop.shape)
