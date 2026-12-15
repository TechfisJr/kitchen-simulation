"""Register another floor's drawing (vector PDF page) onto the building's metre frame.

Every floor shares the frame of floor 3 (src/data/floor3-v11.14.json): the structural columns stand on the
same axes on every storey, so matching column centres gives the scale, rotation and offset, and floors
stack exactly. register_plan.py (image matching) is for revisions of the SAME floor; use this one for a new floor.

Usage (repo root):
  python -I scripts/plan-tools/register_floor.py <page.pdf> <out_dir> <control.json> [--ref public/refs/x.png]

control.json: {"points": [["col_1c", px, py], ...]} = floor-3 column id and its centre on the PDF page (points).
Outputs: transform.json (page pt -> metres), and with --ref the drawing resampled into the metre frame
(bounds printed and stored as "bounds": [x, y, w, h]).
"""
import argparse, json
from pathlib import Path
import cv2, numpy as np, pymupdf as fitz

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('out'); ap.add_argument('control')
ap.add_argument('--page', type=int, default=0); ap.add_argument('--ref')
ap.add_argument('--bounds', default='-1.5,-1.5,25.5,20.5', help='x,y,w,h in metres of the reference image')
ap.add_argument('--scale', type=float, help='m/pt from the printed dimensions (keeps true sizes; only rotation and offset are fitted)')
ap.add_argument('--ppm', type=int, default=100, help='pixels per metre')
a = ap.parse_args()
out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
cols = {i['id']: (i['x'], i['y']) for i in json.loads((ROOT / 'src/data/floor3-v11.14.json').read_text(encoding='utf-8'))['items']}
ctl = json.loads(Path(a.control).read_text(encoding='utf-8'))['points']
P = np.array([[p[1], p[2]] for p in ctl], float); Q = np.array([cols[p[0]] for p in ctl], float)
# Least-squares similarity (Umeyama); the page is drawn rotated, never mirrored.
mp, mq = P.mean(0), Q.mean(0); U, S, Vt = np.linalg.svd((Q - mq).T @ (P - mp)); D = np.diag([1, np.sign(np.linalg.det(U @ Vt))])
R = U @ D @ Vt; s = (S * np.diag(D)).sum() / ((P - mp) ** 2).sum()
if a.scale: s = a.scale
t = mq - s * R @ mp
A = np.hstack([s * R, t[:, None]])
for (cid, *_), e in zip(ctl, (P @ (s * R).T + t) - Q): print(f'{cid:14s} residual {e[0]*100:6.1f} {e[1]*100:6.1f} cm')
print('scale %.5f m/pt  rotation %.2f deg' % (s, np.degrees(np.arctan2(R[1, 0], R[0, 0]))))
x0, y0, w, h = map(float, a.bounds.split(','))
(out / 'transform.json').write_text(json.dumps({'A': A.tolist(), 'bounds': [x0, y0, w, h], 'ppm': a.ppm}, indent=1))
if a.ref:
    z = 5; pix = fitz.open(a.pdf)[a.page].get_pixmap(matrix=fitz.Matrix(z, z), colorspace=fitz.csGRAY)
    img = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width)
    M = np.array([[a.ppm, 0, -x0 * a.ppm], [0, a.ppm, -y0 * a.ppm]]) @ np.vstack([A, [0, 0, 1]]) @ np.diag([1 / z, 1 / z, 1])
    cv2.imwrite(a.ref, cv2.warpAffine(img, M, (round(w * a.ppm), round(h * a.ppm)), flags=cv2.INTER_AREA, borderValue=255))
