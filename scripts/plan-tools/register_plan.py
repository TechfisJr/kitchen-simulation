"""Register a new revision of the floor-3 drawing (vector PDF page) onto the metric frame
used by src/data/floor3.json, by matching it against the previous CAD reference image.

Why: the PDF is a printed sheet (not 1:50 on paper) and rotated 90° on the page. Structure
that does not change between revisions (outer walls, lift shafts, columns, hot line) gives
a reliable image match, and the old reference image already has a known metre mapping.

Usage (run with python -I from the repo root):
  python scripts/plan-tools/register_plan.py <page.pdf> <out_dir> [--page 0] [--rotate 90]

Outputs in <out_dir> (plan-<rev>.png is copied to public/refs/floor3-<rev>.png for the app):
  transform.json   page point (x, y) -> metres:  [mx, my] = A @ [x, y, 1]
  plan-<rev>.png   the new drawing resampled into the metre frame of the old reference
                   (same bounds as bgImages[0] of floor3.json), for the in-app plan overlay
  overlay.png      old floor3.json items drawn on the new drawing, for a visual check
"""
import sys, json, argparse
from pathlib import Path
import numpy as np, cv2, pymupdf as fitz

ROOT = Path(__file__).resolve().parents[2]
OLD_IMG = Path(r'C:/ThienDM/transcript_crawl/example/kitchen-map/assets/floor3-plan-highres.png')

ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('out'); ap.add_argument('--page', type=int, default=0)
ap.add_argument('--rotate', type=int, default=90, help='CCW degrees to bring the page to the old orientation')
ap.add_argument('--dpi', type=int, default=220)
ap.add_argument('--name', default='v11.14')
args = ap.parse_args()
out = Path(args.out); out.mkdir(parents=True, exist_ok=True)

plan = json.loads((ROOT / 'src/data/floor3.json').read_text(encoding='utf-8'))
bg = plan['bgImages'][0]  # metres of the old reference image: x, y, w, h

# --- old reference, downsampled to a working resolution (metres per px known)
old = cv2.imread(str(OLD_IMG), cv2.IMREAD_GRAYSCALE)
WORK = 2400
s_old = WORK / old.shape[1]
old_s = cv2.resize(old, (WORK, round(old.shape[0] * s_old)), interpolation=cv2.INTER_AREA)
m_per_px_old = bg['w'] / WORK  # metres per working px (x and y share the scale)

# --- new page render, rotated CCW to the old orientation
page = fitz.open(args.pdf)[args.page]
z = args.dpi / 72
pix = page.get_pixmap(matrix=fitz.Matrix(z, z), colorspace=fitz.csGRAY)
new = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width)
H0, W0 = new.shape
k = (args.rotate // 90) % 4
new_r = np.ascontiguousarray(np.rot90(new, k))  # np.rot90 is CCW
# page pt -> rotated px (affine 2x3)
def page_to_rot():
    S = np.array([[z, 0, 0], [0, z, 0], [0, 0, 1]], float)
    R = np.eye(3)
    for _ in range(k):  # one CCW quarter turn of an image of size (H, W): (x, y) -> (y, W-1-x)
        w = W0 if _ % 2 == 0 else H0
        R = np.array([[0, 1, 0], [-1, 0, w - 1], [0, 0, 1]], float) @ R
    return R @ S
P2R = page_to_rot()

# Pre-scale the new render to roughly the old working scale (estimated from lift spacing).
def prep(img):
    _, b = cv2.threshold(img, 200, 255, cv2.THRESH_BINARY_INV)
    return cv2.GaussianBlur(b, (0, 0), 1.2)

orb = cv2.ORB_create(nfeatures=40000, scaleFactor=1.2, nlevels=10)
best = None
for scale in (0.55, 0.65, 0.75, 0.85, 0.95, 1.05):
    nr = cv2.resize(new_r, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    k1, d1 = orb.detectAndCompute(prep(nr), None); k2, d2 = orb.detectAndCompute(prep(old_s), None)
    if d1 is None or d2 is None: continue
    m = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(d1, d2, k=2)
    good = [a for a, b in (x for x in m if len(x) == 2) if a.distance < .78 * b.distance]
    if len(good) < 30: continue
    src = np.float32([k1[g.queryIdx].pt for g in good]); dst = np.float32([k2[g.trainIdx].pt for g in good])
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4, maxIters=20000, confidence=.999)
    n = int(inl.sum()) if inl is not None else 0
    print(f'scale {scale}: {len(good)} matches, {n} inliers')
    if M is not None and (best is None or n > best[0]): best = (n, scale, M)
assert best, 'registration failed'
n, scale, M = best
# rotated px -> working-old px = M @ diag(scale)
A_r2o = np.vstack([M, [0, 0, 1]]) @ np.diag([scale, scale, 1])

# ECC refinement on the full working images (affine, small corrections).
warp = A_r2o[:2].astype(np.float32)
try:
    tmpl = prep(old_s).astype(np.float32); inp = prep(new_r).astype(np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6)
    # ECC wants the warp that maps template coords -> input coords; invert ours.
    inv = cv2.invertAffineTransform(warp)
    cc, inv = cv2.findTransformECC(tmpl, inp, inv, cv2.MOTION_AFFINE, crit, None, 5)
    warp = cv2.invertAffineTransform(inv); print('ECC correlation', round(cc, 4))
except cv2.error as e:
    print('ECC skipped:', e)
A_r2o = np.vstack([warp, [0, 0, 1]])

# working-old px -> metres
O2M = np.array([[m_per_px_old, 0, bg['x']], [0, m_per_px_old, bg['y']], [0, 0, 1]], float)
A = O2M @ A_r2o @ P2R  # page pt -> metres
sx = np.hypot(A[0, 0], A[1, 0]); print('metres per page pt', round(float(sx), 6), 'rotation deg', round(float(np.degrees(np.arctan2(A[1, 0], A[0, 0]))), 3))
(out / 'transform.json').write_text(json.dumps({'pdf': str(args.pdf), 'page': args.page, 'A': A.tolist(),
    'metres_per_pt': float(sx), 'inliers': n, 'note': '[mx,my] = A @ [x_pt, y_pt, 1]'}, indent=1), encoding='utf-8')

# --- new drawing resampled into the old reference frame (for the app's plan overlay)
OUT_W = 4800; mpp = bg['w'] / OUT_W; OUT_H = round(bg['h'] / mpp)
# output px -> metres -> page pt -> page render px
Mo = np.array([[mpp, 0, bg['x']], [0, mpp, bg['y']], [0, 0, 1]], float)
P = np.linalg.inv(A) @ Mo
Rz = np.array([[z, 0, 0], [0, z, 0], [0, 0, 1]], float) @ P
color = page.get_pixmap(matrix=fitz.Matrix(z, z))
src = np.frombuffer(color.samples, np.uint8).reshape(color.height, color.width, color.n)[:, :, :3][:, :, ::-1]
res = cv2.warpAffine(src, Rz[:2].astype(np.float32), (OUT_W, OUT_H), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderValue=(255, 255, 255))
cv2.imwrite(str(out / f'plan-{args.name}.png'), res)

# --- overlay: old items on the new drawing
ov = cv2.resize(res, (2400, round(OUT_H * 2400 / OUT_W)), interpolation=cv2.INTER_AREA)
f = 2400 / bg['w']
def px(x, y): return int((x - bg['x']) * f), int((y - bg['y']) * f)
for it in plan['items']:
    a = np.radians(it['rot']); c, s_ = np.cos(a), np.sin(a); hw, hd = it['w'] / 2, it['d'] / 2
    pts = [px(it['x'] + dx * c - dy * s_, it['y'] + dx * s_ + dy * c) for dx, dy in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))]
    col = (40, 40, 230) if it['catalogKey'] in ('column_square', 'elevator_door_bank') else (200, 60, 200)
    cv2.polylines(ov, [np.array(pts, np.int32)], True, col, 2)
cv2.imwrite(str(out / 'overlay.png'), ov)
print('wrote', out)
