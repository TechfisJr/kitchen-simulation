"""Read the walls and door swings of a vector floor plan page into the building's metre frame.

The OM drawings fill wall sections with grey triangles; this rasterises them in metres (via the page's
registration, see register_floor.py), finds the wall directions, covers the fill with straight wall
pieces that butt against each other (no overlapping faces), and reads every quarter-circle door swing
as a door: hinge, leaf length and the wall it closes.

Usage (repo root):
  python -I scripts/plan-tools/extract_walls.py <page.pdf> <page 1-based> <transform.json> <out.json>
         [--fill 0.78,0.78,0.79 --fill 0.58,0.58,0.6] [--clip x0,y0,x1,y1] [--debug out.png]
"""
import argparse, json, math
import cv2, numpy as np, pymupdf as fitz

ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('page', type=int); ap.add_argument('transform'); ap.add_argument('out')
ap.add_argument('--fill', action='append', help='r,g,b of the wall fill (repeatable)')
ap.add_argument('--clip', help='x0,y0,x1,y1 metres: ignore everything outside')
ap.add_argument('--debug')
a = ap.parse_args()
fills = [tuple(map(float, f.split(','))) for f in (a.fill or ['0.78,0.78,0.79'])]
A = np.array(json.loads(open(a.transform, encoding='utf-8').read())['A'])
PPM, X0, Y0, W, H = 100, -2.0, -2.0, 27.0, 24.0
clip = tuple(map(float, a.clip.split(','))) if a.clip else (X0, Y0, X0 + W, Y0 + H)


def to_m(p):
    return A[:, :2] @ np.array([p.x, p.y]) + A[:, 2]


def to_px(m):
    return np.array([(m[0] - X0) * PPM, (m[1] - Y0) * PPM])


page = fitz.open(a.pdf)[a.page - 1]
mask = np.zeros((int(H * PPM), int(W * PPM)), np.uint8)
for dr in page.get_drawings():
    f = dr.get('fill')
    if f is not None and any(max(abs(u - v) for u, v in zip(f, c)) < .025 for c in fills):
        poly = []
        for it in dr['items']:
            if it[0] == 'l': poly += [it[1], it[2]]
            elif it[0] == 'c': poly += [it[1], it[4]]
            elif it[0] == 're':
                r = it[1]; cv2.fillPoly(mask, [np.int32([to_px(to_m(q)) for q in (r.tl, r.tr, r.br, r.bl)])], 255)
            elif it[0] == 'qu':
                q = it[1]; cv2.fillPoly(mask, [np.int32([to_px(to_m(p)) for p in (q.ul, q.ur, q.lr, q.ll)])], 255)
        if poly: cv2.fillPoly(mask, [np.int32([to_px(to_m(p)) for p in poly])], 255)
cx0, cy0 = to_px(clip[:2]).astype(int); cx1, cy1 = to_px(clip[2:]).astype(int)
keep = np.zeros_like(mask); keep[max(cy0, 0):cy1, max(cx0, 0):cx1] = 1; mask *= keep
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

# ---- wall directions: length-weighted histogram of edge angles (mod 90) ----
edges = cv2.Canny(mask, 50, 150)
lines = cv2.HoughLinesP(edges, 1, np.pi / 720, 30, minLineLength=40, maxLineGap=4)
hist = np.zeros(360)  # quarter degrees over 0..90
for x1, y1, x2, y2 in (lines.reshape(-1, 4) if lines is not None else []):
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1)) % 90
    hist[int(round(ang * 4)) % 360] += math.hypot(x2 - x1, y2 - y1)
hs = np.convolve(np.concatenate([hist[-4:], hist, hist[:4]]), np.ones(5), 'same')[4:-4]
angles = []
for _ in range(5):
    i = int(hs.argmax())
    if hs[i] < .06 * hs.sum() and angles: break
    angles.append(i / 4)
    for k in range(-8, 9): hs[(i + k) % 360] = 0

# ---- straight pieces along every direction ----
cands = []
ctr = (mask.shape[1] / 2, mask.shape[0] / 2)
for ang in angles:
    R = cv2.getRotationMatrix2D(ctr, ang, 1)  # rotates the image by -ang (walls at ang become horizontal)
    rot = cv2.warpAffine(mask, R, mask.shape[::-1], flags=cv2.INTER_NEAREST)
    Ri = cv2.invertAffineTransform(R)
    for horiz in (True, False):
        k = np.ones((1, 28) if horiz else (28, 1), np.uint8)
        op = cv2.morphologyEx(rot, cv2.MORPH_OPEN, k)
        n, lab, st, _ = cv2.connectedComponentsWithStats(op, 8)
        for j in range(1, n):
            x, y, w, h, area = st[j]
            length, thick = (w, h) if horiz else (h, w)
            if length < 28 or thick < 4: continue
            # A fat blob is several parallel walls or a wall with a jamb: use its rows / columns profile.
            sub = (lab[y:y + h, x:x + w] == j)
            prof = sub.sum(1) if horiz else sub.sum(0)
            runs, s = [], None
            for i, v in enumerate(list(prof) + [0]):
                on = v > .5 * length
                if on and s is None: s = i
                if not on and s is not None: runs.append((s, i)); s = None
            for s0, s1 in runs:
                t = s1 - s0
                if t < 4: continue
                band = sub[s0:s1] if horiz else sub[:, s0:s1]
                cols = band.any(0) if horiz else band.any(1)
                idx = np.where(cols)[0]
                if len(idx) < 28: continue
                l0, l1 = idx.min(), idx.max() + 1
                if horiz: px = (x + (l0 + l1) / 2, y + (s0 + s1) / 2); L = l1 - l0
                else: px = (x + (s0 + s1) / 2, y + (l0 + l1) / 2); L = l1 - l0
                c = Ri @ np.array([px[0], px[1], 1])
                cands.append(dict(c=c, L=float(L), t=float(t), ang=ang + (0 if horiz else 90), area=float(L * t)))

cands.sort(key=lambda q: -q['area'])
claimed = np.zeros_like(mask)
walls = []


def rect_px(q, L=None, t=None):
    return cv2.boxPoints(((float(q['c'][0]), float(q['c'][1])), (float(L or q['L']), float(t or q['t'])), float(q['ang'])))


for q in cands:
    poly = np.int32(rect_px(q))
    m = np.zeros_like(mask); cv2.fillPoly(m, [poly], 1)
    tot = m.sum()
    if tot == 0: continue
    fresh = (m & (claimed == 0) & (mask > 0)).sum() / tot
    if fresh < .55: continue
    # Trim ends that run into walls already placed (butt joints, never overlapping faces).
    a_ = math.radians(q['ang']); u = np.array([math.cos(a_), math.sin(a_)])
    samples = [q['c'] + u * (s - q['L'] / 2) for s in np.arange(0, q['L'] + .01, 1)]
    hit = [claimed[int(np.clip(p[1], 0, mask.shape[0] - 1)), int(np.clip(p[0], 0, mask.shape[1] - 1))] > 0 for p in samples]
    i0 = next((i for i, h in enumerate(hit) if not h), None)
    if i0 is None: continue
    i1 = len(hit) - 1 - next(i for i, h in enumerate(reversed(hit)) if not h)
    L = i1 - i0 + 1
    if L < 12: continue
    q = dict(q, c=q['c'] + u * ((i0 + i1) / 2 - (len(hit) - 1) / 2), L=L)
    poly = np.int32(rect_px(q)); cv2.fillPoly(claimed, [poly], 1)
    walls.append(q)

out_walls = []
for q in walls:
    x, y = q['c'][0] / PPM + X0, q['c'][1] / PPM + Y0
    out_walls.append({'x': round(x, 3), 'y': round(y, 3), 'w': round(q['L'] / PPM, 3), 'd': round(max(q['t'], 6) / PPM, 3),
                      'rot': round(q['ang'] % 360, 2)})

# ---- doors: a gap of 0.6..1.25 m between two pieces of the same wall line ----
# (door swings are drawn as loose segments in these PDFs, so the opening is read instead)
uniq = []
for i, p in enumerate(out_walls):
    for q in out_walls[i + 1:]:
        if abs((p['rot'] - q['rot'] + 90) % 180 - 90) > 1.5: continue
        a_ = math.radians(p['rot']); u = np.array([math.cos(a_), math.sin(a_)]); n = np.array([-u[1], u[0]])
        dq = np.array([q['x'] - p['x'], q['y'] - p['y']])
        if abs(dq @ n) > .09: continue
        s0, s1 = sorted([(0, p['w']), (dq @ u, q['w'])], key=lambda t: t[0])
        gap = (s1[0] - s1[1] / 2) - (s0[0] + s0[1] / 2)
        if not .6 <= gap <= 1.25: continue
        c = np.array([p['x'], p['y']]) + u * ((s1[0] - s1[1] / 2 + s0[0] + s0[1] / 2) / 2)
        # Nothing may stand in the opening (a crossing wall makes it two rooms, not a door).
        px = to_px(c).astype(int)
        if mask[max(px[1] - 3, 0):px[1] + 4, max(px[0] - 3, 0):px[0] + 4].mean() > 60: continue
        uniq.append({'x': round(float(c[0]), 3), 'y': round(float(c[1]), 3), 'w': round(float(gap), 3), 'd': round(min(p['d'], q['d']), 3), 'rot': p['rot']})

json.dump({'angles': angles, 'walls': out_walls, 'doors': uniq}, open(a.out, 'w', encoding='utf-8'), indent=1)
print(f'angles {angles}  walls {len(out_walls)}  doors {len(uniq)}')
if a.debug:
    img = cv2.cvtColor(mask // 3, cv2.COLOR_GRAY2BGR)
    for q in walls: cv2.polylines(img, [np.int32(rect_px(q))], True, (0, 200, 255), 2)
    for dd in uniq:
        cv2.circle(img, tuple(int(v) for v in to_px((dd['x'], dd['y']))), int(dd['w'] * PPM / 2), (0, 255, 0), 3)
    for g in range(0, 25, 2):
        cv2.putText(img, str(g), (int((g - X0) * PPM) + 3, 30), 0, 1, (0, 255, 0), 2)
        cv2.line(img, (int((g - X0) * PPM), 0), (int((g - X0) * PPM), img.shape[0]), (40, 90, 40), 1)
    for g in range(0, 23, 2):
        cv2.putText(img, str(g), (5, int((g - Y0) * PPM) - 4), 0, 1, (0, 255, 0), 2)
        cv2.line(img, (0, int((g - Y0) * PPM)), (img.shape[1], int((g - Y0) * PPM)), (40, 90, 40), 1)
    cv2.imwrite(a.debug, cv2.resize(img, None, fx=.4, fy=.4, interpolation=cv2.INTER_AREA))
