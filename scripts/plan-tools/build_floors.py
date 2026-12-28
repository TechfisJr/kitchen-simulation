"""Plan JSON of the remaining storeys of OM SOLAVITA SG 11.14 (floors 1 and 3 have their own scripts).

  basement  page 1          floor 2   pages 4-5 (spa, gym, sound healing)
  floor 4   pages 8-9 (hotel rooms C D E G H, also used for floors 5-8: pages 10-11 are the same drawing)
  floor 9   pages 12-13 (rooms A B C D, also used for floor 10: pages 14-15 are the same rooms)
  floor 11  page 16 (penthouse and roof garden)    floor 12  page 17 (meeting rooms)    roof  page 18

Walls come from the vector drawing (extract_walls.py -> assets/plans/<floor>-v11.14/walls.json); the lift
core, the stairs and the structural columns are taken from floor 1 so that the storeys stack exactly;
outlines, furniture and fixtures are read off the registered drawings (1 m grid) by hand.

Usage (repo root):  python -I scripts/plan-tools/build_floors.py
"""
import json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
F1 = json.loads((ROOT / 'src/data/floor1-v11.14.json').read_text(encoding='utf-8'))
H = 3.2
CORE = (-.2, 2.7, 3.5, 10.65)     # lift core: walls from floor 1


def inside(poly, x, y):
    c = False
    for i, (x1, y1) in enumerate(poly):
        x2, y2 = poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c


def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p
    dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy or 1e-9
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def edge_dist(poly, x, y):
    return min(seg_dist((x, y), poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))


def arc(cx, cy, r, a0, a1, n):
    return [(round(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), 3), round(cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), 3)) for i in range(n + 1)]


class Floor:
    def __init__(self, fid, page, name, outline, edges):
        self.fid, self.page, self.name, self.outline, self.edges = fid, page, name, outline, edges
        self.items, self.n = [], {}

    def item(self, key, name, x, y, w, d, h, rot=0, fixed=True, **kw):
        k = key.split('_')[0]
        self.n[k] = self.n.get(k, 0) + 1
        iid = kw.pop('id', None) or f'{self.fid}_{key}_{self.n[k]}'
        self.items.append({'id': iid, 'catalogKey': key, 'name': name, 'x': round(x, 3), 'y': round(y, 3), 'w': round(w, 3), 'd': round(d, 3), 'h': round(h, 3),
                           'rot': round(rot % 360, 2), 'fixed': fixed, **kw, 'mep': {'source': f'PDF 11.14 trang {self.page}'}})

    def wall(self, name, a, b, t=.1):
        self.item('partition_wall', name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.dist(a, b), t, H, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))

    # ---- shared structure ----
    def core(self, lifts=(1, 2, 3)):
        for it in F1['items']:
            iid = it['id']
            if iid.startswith('f1w_lift_') or (iid.startswith('f1_lift_') and int(iid[-1]) in lifts) or iid == 'f1_stairs_1':
                self.items.append({**it, 'id': iid.replace('f1', self.fid, 1), 'mep': {'source': 'lõi thang chung (tầng 1)'}})

    def stair2(self, low=True):
        if low:
            it = next(i for i in F1['items'] if i['id'] == 'f1_stairs_2')
            self.items.append({**it, 'id': f'{self.fid}_stairs_2', 'name': 'Cầu thang bộ 2 (phía Tây Nam)', 'params': {'landing': .9, 'risers': 20, 'flights': 2},
                               'w': 2.9, 'd': 1.7, 'x': 1.08, 'y': 15.1, 'mep': {'source': f'PDF 11.14 trang {self.page}'}})
        else:
            self.item('staircase_fire_exit', 'Cầu thang bộ 2 (phía Tây Nam)', 1.12, 12.55, 2.7, 1.72, H, 91.6, id=f'{self.fid}_stairs_2', params={'landing': .9, 'risers': 20, 'flights': 2})

    def columns(self, skip=()):
        for it in F1['items']:
            if it['catalogKey'] != 'column_square' or it['id'][3:] in skip: continue
            if inside(self.outline, it['x'], it['y']) or edge_dist(self.outline, it['x'], it['y']) < .35:
                self.items.append({**it, 'id': it['id'].replace('f1', self.fid, 1), 'mep': {'source': 'cột kết cấu (khớp mọi tầng)'}})

    def walls(self, drop=(), keep_out=()):
        """Walls of the vector drawing, minus the lift core, the outline (drawn by the shell) and given boxes."""
        src = json.loads((ROOT / f'assets/plans/{self.fid}-v11.14/walls.json').read_text(encoding='utf-8'))
        boxes = [CORE, *drop]
        stairs = [i for i in self.items if i['catalogKey'] == 'staircase_fire_exit']
        n = 0
        for w in src['walls']:
            x, y = w['x'], w['y']
            if w['w'] < .3: continue
            if any(b[0] < x < b[2] and b[1] < y < b[3] for b in boxes): continue
            if any(abs(x - s['x']) < max(s['w'], s['d']) / 2 + .05 and abs(y - s['y']) < max(s['w'], s['d']) / 2 + .05 and math.hypot(x - s['x'], y - s['y']) < max(s['w'], s['d']) / 2 for s in stairs): continue
            if not inside(self.outline, x, y) and edge_dist(self.outline, x, y) > .2: continue
            # Along the outline: the shell draws that wall already.
            a = math.radians(w['rot']); ux, uy = math.cos(a), math.sin(a)
            along = False
            for i in range(len(self.outline)):
                p, q = self.outline[i], self.outline[(i + 1) % len(self.outline)]
                ex, ey = q[0] - p[0], q[1] - p[1]; L = math.hypot(ex, ey) or 1
                if abs(ux * ey / L - uy * ex / L) < .09 and seg_dist((x, y), p, q) < .3: along = True; break
            if along: continue
            # Keep only the part over the floor plate (balcony dividers run out over the terrace).
            L = w['w']; ts = [t / 20 for t in range(21)]
            ok = [inside(self.outline, x + ux * L * (t - .5), y + uy * L * (t - .5)) or edge_dist(self.outline, x + ux * L * (t - .5), y + uy * L * (t - .5)) < .1 for t in ts]
            if not any(ok): continue
            t0 = ts[ok.index(True)]; t1 = ts[len(ok) - 1 - ok[::-1].index(True)]
            if (t1 - t0) * L < .3: continue
            x, y, L = x + ux * L * ((t0 + t1) / 2 - .5), y + uy * L * ((t0 + t1) / 2 - .5), L * (t1 - t0)
            n += 1
            self.item('partition_wall', f'Tường {n}', x, y, L, max(.1, min(w['d'], .25)), H, w['rot'], id=f'{self.fid}w_{n}')
        for d in src['doors']:
            if any(b[0] < d['x'] < b[2] and b[1] < d['y'] < b[3] for b in boxes): continue
            if not inside(self.outline, d['x'], d['y']): continue
            if any(abs(d['x'] - k[0]) < .5 and abs(d['y'] - k[1]) < .5 for k in keep_out): continue
            self.item('door_single', 'Cửa phòng', d['x'], d['y'], min(d['w'], 1.0), .12, 2.2, d['rot'])

    # ---- furniture kits ----
    def bed(self, name, x, y, rot, w=1.8, d=2.1, twin=False, stands=True):
        self.item('bed', name, x, y, w, d, 1.3, rot, style='twin' if twin else 'king')
        if not stands: return
        a = math.radians(rot); ux, uy = math.cos(a), math.sin(a); nx, ny = -math.sin(a), math.cos(a)
        hx, hy = x - nx * d / 2, y - ny * d / 2
        for s in ([1, -1] if not twin else [-1]):
            self.item('nightstand', 'Tab đầu giường', hx + ux * s * (w / 2 + .3) + nx * .25, hy + uy * s * (w / 2 + .3) + ny * .25, .48, .42, .55, rot, fixed=False)

    def chairs(self, name, pts, rot, key='office_chair'):
        for x, y in pts: self.item(key, name, x, y, .56, .56, .9, rot, fixed=False)

    def bath(self, tub=None, wc=None, lav=None, shower=None):
        if tub: self.item('bathtub', 'Bồn tắm', *tub[:2], tub[2], tub[3], .6, tub[4])
        if wc: self.item('wc_toilet', 'Bồn cầu', wc[0], wc[1], .42, .7, .8, wc[2])
        if lav: self.item('wc_lavabo', 'Bàn đá lavabo', lav[0], lav[1], lav[2], .5, .85, lav[3], style='stone')
        if shower: self.item('shower', 'Buồng tắm đứng', shower[0], shower[1], shower[2], shower[3], 2.1, shower[4] if len(shower) > 4 else 0)

    def save(self, title):
        assert len(self.edges) == len(self.outline), (self.fid, len(self.edges), len(self.outline))
        xs = [p[0] for p in self.outline]; ys = [p[1] for p in self.outline]
        data = {'id': f'{self.fid}-v11.14', 'name': title, 'scale': 45,
                'room': {'width': round(max(xs) + .5, 2), 'depth': round(max(ys) + .5, 2), 'height': H, 'walls': [list(p) for p in self.outline], 'edges': self.edges, 'doors': []},
                'items': self.items, 'flows': [], 'bgImages': []}
        out = ROOT / f'src/data/{stem(self.fid)}-v11.14.json'
        out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
        kinds = {}
        for i in self.items: kinds[i['catalogKey']] = kinds.get(i['catalogKey'], 0) + 1
        print(f'{out.name}: {len(self.items)} items', dict(sorted(kinds.items(), key=lambda t: -t[1])))


def stem(fid):
    return 'floor' + (fid[1:] if fid.startswith('f') else '-' + fid)


S = 1.4  # skew of the hotel floors' grid (degrees)

# ============================== typical hotel floor (4-8) ==============================
def west_rooms(f):
    """Rooms D (42 m2) and C (52 m2): the same on floors 4 to 10."""
    # Room D: king bed, head to the east wall; bathroom along the west.
    f.bed('Giường đôi phòng D 1.8 x 2.0 m', 6.75, 15.05, 90 + S)
    f.item('tv_console', 'Kệ tivi phòng D', 4.32, 15.0, 1.6, .42, .55, 270 + S)
    f.item('minibar', 'Tủ bar + bàn bar phòng D', 4.3, 12.55, .9, .5, .9, 270 + S)
    f.item('sofa_lounge', 'Sofa văng cạnh cửa sổ phòng D', 6.5, 17.55, 1.4, .7, .8, 180 + S)
    f.item('side_table', 'Bàn phụ phòng D', 5.65, 17.4, .44, .44, .52, 0)
    f.bath(tub=(3.35, 12.6, 1.45, .75, S), wc=(2.75, 14.15, 270 + S), lav=(2.72, 15.7, 1.3, 270 + S))
    f.item('luggage_bench', 'Kệ vali phòng D', 2.55, 16.95, 1.0, .45, .48, S)
    # Room C: curved glass corner, king bed set on the diagonal.
    f.bed('Giường đôi phòng C 1.8 x 2.0 m', 12.6, 16.2, 326.3, stands=False)
    f.item('nightstand', 'Tab đầu giường phòng C', 13.15, 14.9, .48, .42, .55, 326.3, fixed=False)
    f.item('tv_console', 'Tủ TT + tivi phòng C', 12.4, 11.95, 2.0, .45, .55, S)
    f.item('minibar', 'Mini bar phòng C', 14.55, 11.95, .9, .5, .9, S)
    f.item('writing_desk', 'Bàn làm việc phòng C (cao 750)', 13.45, 13.95, 1.4, .7, .75, 90 + S)
    f.chairs('Ghế bàn làm việc phòng C', [(12.82, 13.95)], 270 + S)
    f.bath(tub=(8.85, 17.55, 1.45, .72, S), wc=(8.55, 13.4, 270 + S), lav=(8.28, 15.3, 1.2, 270 + S))
    f.item('luggage_bench', 'Kệ vali phòng C', 7.35, 11.55, 1.0, .45, .48, S)


f4 = Floor('f4', 9, 'Tầng 4', [
    (0, .6), (4.62, .72), (4.62, 2.8), (13.6, 2.86), (21.1, 2.98), *arc(18.45, 9.4, 2.43, 0, 65, 4),
    (15.35, 11.68), (15.28, 14.4), (15.05, 15.8), (14.5, 16.9), (13.6, 17.75), (12.5, 18.25), (11.3, 18.4), (10.0, 18.12), (.05, 18.12)], None)
f4.edges = ['solid', 'solid'] + ['glazed'] * (len(f4.outline) - 3) + ['solid']


def north_rooms_4(f):
    # Room E (35 m2 + 14.8 m2 balcony): twin beds, heads to the west wall.
    f.bed('Giường đơn 1 phòng E 1.2 x 2.06 m', 6.3, 4.45, 270 + S, 1.18, 2.06, twin=True)
    f.bed('Giường đơn 2 phòng E 1.2 x 2.06 m', 6.3, 6.75, 270 + S, 1.18, 2.06, twin=True)
    f.item('armchair', 'Ghế bành ban công phòng E', 5.75, 3.3, .62, .62, .8, S, fixed=False)
    f.item('armchair', 'Ghế bành ban công phòng E', 7.4, 3.3, .62, .62, .8, S, fixed=False)
    f.item('side_table', 'Bàn trà phòng E', 6.58, 3.3, .44, .44, .52, 0)
    f.item('tv_console', 'Bàn TT phòng E', 8.15, 5.6, 1.6, .42, .55, 90 + S)
    f.item('writing_desk', 'Bàn làm việc + bar phòng E', 6.0, 8.85, 1.7, .5, .75, 180 + S)
    f.chairs('Ghế bàn làm việc phòng E', [(5.65, 8.28)], S)
    f.item('luggage_bench', 'Kệ vali phòng E', 7.95, 8.85, 1.0, .45, .48, 180 + S)
    f.bath(tub=(9.9, 3.75, .75, 1.4, S), wc=(10.0, 5.05, 90 + S), lav=(9.95, 6.15, 1.0, 90 + S))
    # Room G (35 m2 + 8.8 m2 balcony): twin.
    f.bed('Giường đơn 1 phòng G 1.2 x 2.06 m', 11.48, 4.45, 270 + S, 1.18, 2.06, twin=True)
    f.bed('Giường đơn 2 phòng G 1.2 x 2.06 m', 11.48, 6.9, 270 + S, 1.18, 2.06, twin=True)
    f.item('armchair', 'Ghế bành ban công phòng G', 11.1, 3.32, .62, .62, .8, S, fixed=False)
    f.item('armchair', 'Ghế bành ban công phòng G', 12.35, 3.32, .62, .62, .8, S, fixed=False)
    f.item('side_table', 'Bàn trà phòng G', 11.72, 3.32, .44, .44, .52, 0)
    f.item('tv_console', 'Bàn TT phòng G', 13.45, 5.7, 1.6, .42, .55, 90 + S)
    f.item('writing_desk', 'Bàn làm việc + bar phòng G', 11.1, 8.88, 1.7, .5, .75, 180 + S)
    f.chairs('Ghế bàn làm việc phòng G', [(10.8, 8.3)], S)
    f.item('luggage_bench', 'Kệ vali phòng G', 13.2, 8.9, 1.0, .45, .48, 180 + S)
    f.bath(tub=(14.75, 3.4, 1.4, .7, S), wc=(14.9, 4.85, 90 + S), lav=(15.05, 5.85, .9, 90 + S))
    # Room H (42 m2 + 7.2 m2 balcony): king bed, head to the west.
    f.bed('Giường đôi phòng H 1.8 x 2.0 m', 18.45, 5.25, 270 + S, 1.8, 2.1)
    f.item('writing_desk', 'Bàn làm việc phòng H', 19.2, 3.3, 1.3, .5, .75, S)
    f.item('tv_console', 'Vách tivi phòng H', 18.75, 8.25, 1.6, .4, .55, 180 + S)
    f.item('minibar', 'Mini bar phòng H', 16.75, 8.8, .9, .5, .9, 270 + S)
    f.item('luggage_bench', 'Kệ vali kết hợp để giày phòng H', 17.0, 11.15, 1.2, .45, .48, S)
    f.item('armchair', 'Ghế bành góc kính phòng H', 20.15, 9.75, .66, .66, .8, 225, fixed=False)
    f.item('armchair', 'Ghế bành góc kính phòng H', 19.05, 11.05, .66, .66, .8, 200, fixed=False)
    f.item('side_table', 'Bàn tròn Ø630 phòng H', 19.55, 10.35, .63, .63, .55, 0)
    f.bath(tub=(16.45, 3.4, 1.4, .7, S), wc=(16.1, 4.85, 270 + S), lav=(15.95, 5.85, .9, 270 + S))


f4.core(); f4.stair2(); f4.columns(skip=('col_w2', 'col_stair'))
f4.walls(drop=[(-1, 10.6, 2.25, 18.5)])
west_rooms(f4); north_rooms_4(f4)
f4.save('SOLAVITA · Tầng 4 (điển hình 4-8) · 5 phòng khách sạn C D E G H')

# ============================== floor 9 (also 10) ==============================
f9 = Floor('f9', 13, 'Tầng 9', list(f4.outline), list(f4.edges))
f9.core(); f9.stair2(); f9.columns(skip=('col_w2', 'col_stair'))
f9.walls(drop=[(-1, 10.6, 2.25, 18.5)])
west_rooms(f9)
# Room A (46 m2 + 7.2 m2 balcony): twin beds, Japanese table on the balcony side.
f9.bed('Giường đơn 1 phòng A 1.2 x 2.08 m', 6.7, 4.8, 270 + S, 1.18, 2.08, twin=True)
f9.bed('Giường đơn 2 phòng A 1.2 x 2.08 m', 6.7, 6.9, 270 + S, 1.18, 2.08, twin=True)
f9.item('side_table', 'Bàn Nhật phòng A', 8.12, 3.3, .9, .5, .38, S)
f9.item('armchair', 'Ghế bàn Nhật', 7.4, 3.3, .6, .6, .75, 90 + S, fixed=False)
f9.item('armchair', 'Ghế bàn Nhật', 8.85, 3.3, .6, .6, .75, 270 + S, fixed=False)
f9.item('writing_desk', 'Bàn làm việc phòng A', 5.95, 3.4, 1.0, .5, .75, S)
f9.item('tv_console', 'Kệ tivi phòng A', 8.75, 5.9, 1.6, .42, .55, 90 + S)
f9.item('wardrobe', 'Tủ áo phòng A', 6.3, 8.78, 1.9, .55, 2.3, 180 + S)
f9.item('luggage_bench', 'Bar + vali phòng A', 8.15, 8.8, 1.1, .45, .48, 180 + S)
f9.bath(tub=(10.95, 6.6, .72, 1.5, S), wc=(11.0, 8.55, 180 + S), lav=(9.72, 5.8, 1.2, 270 + S), shower=(11.05, 4.55, .95, .95, S))
# Room B (68 m2 + 9.6 m2 balcony): king bed facing the tv wall to the north.
f9.bed('Giường đôi phòng B 1.88 x 2.1 m', 18.3, 6.95, 180 + S, 1.88, 2.1)
f9.item('tv_console', 'Tivi treo phòng B', 19.35, 3.36, 1.5, .45, .55, S)
f9.item('writing_desk', 'Bàn làm việc sau đầu giường phòng B', 18.2, 8.75, 2.0, .5, .75, S)
f9.chairs('Ghế bàn làm việc phòng B', [(17.7, 9.28), (18.7, 9.28)], 180 + S)
f9.item('armchair', 'Ghế bành góc kính phòng B', 20.15, 9.75, .66, .66, .8, 225, fixed=False)
f9.item('armchair', 'Ghế bành góc kính phòng B', 19.05, 11.05, .66, .66, .8, 200, fixed=False)
f9.item('side_table', 'Bàn tròn Ø630 phòng B', 19.6, 10.4, .63, .63, .55, 0)
f9.item('luggage_bench', 'Vali kết hợp để giày + đôn ngồi phòng B', 16.6, 11.15, 1.4, .45, .48, S)
f9.item('minibar', 'Mini bar phòng B', 14.8, 8.25, .9, .5, .9, 180 + S)
f9.item('wardrobe', 'Tủ áo phòng B', 15.75, 4.2, 2.3, .55, 2.3, 270 + S)
f9.bath(tub=(14.45, 5.0, .72, 1.5, S), wc=(13.1, 8.45, 90 + S), lav=(13.0, 6.3, 1.2, 90 + S), shower=(12.6, 3.75, .95, .95, S))
f9.save('SOLAVITA · Tầng 9 (và 10) · 4 phòng khách sạn A B C D')

# ============================== floor 2: spa ==============================
f2 = Floor('f2', 5, 'Tầng 2', [
    (0, .6), (4.62, .72), (4.62, -.15), (13.05, -.05), (13.08, 1.35), (21.75, 1.88), (21.75, 3.78), (20.55, 3.82), (20.5, 6.2), (13.65, 6.18),
    (13.6, 11.6), (13.55, 18.3), (5.4, 18.3), (0, 18.3)],
    ['solid', 'solid', 'solid', 'solid', 'solid', 'solid', 'solid', 'solid', 'solid', 'solid', 'glazed', 'glazed', 'solid', 'solid'])
f2.core(); f2.stair2(); f2.columns(skip=('col_w2', 'col_stair'))
f2.walls(drop=[(-1, 10.6, 2.25, 18.5)])
f2.item('reception_desk', 'Quầy lễ tân spa (Receptionist)', 5.95, 7.0, 1.3, .5, 1.05, 180 + S)
f2.chairs('Ghế lễ tân', [(5.95, 6.45)], 180 + S)
# Pre / post treatment lounge.
f2.item('armchair', 'Ghế nghỉ trước trị liệu', 7.45, 10.25, .66, .66, .8, 180 + S, fixed=False)
f2.item('armchair', 'Ghế nghỉ trước trị liệu', 9.1, 10.25, .66, .66, .8, 180 + S, fixed=False)
f2.item('side_table', 'Bàn 500', 8.28, 10.05, .5, .5, .52, 0)
f2.item('sofa_lounge', 'Sofa nghỉ sau trị liệu', 10.85, 10.3, 1.8, .8, .8, 180 + S)
f2.item('sofa_lounge', 'Sofa nghỉ sau trị liệu', 12.15, 8.9, 2.1, .8, .8, 90 + S)
f2.item('lounge_table', 'Bàn 1.08 x 1.6 m', 10.6, 8.85, 1.08, 1.6, .42, S)
f2.item('side_table', 'Bàn TT', 12.25, 10.25, .44, .44, .52, 0)
f2.item('storage_shelf', 'Tủ cao 1080', 12.95, 9.0, 3.2, .4, 1.08, 90 + S)
# Treatment rooms (3 beds 1.9 x 0.8 m) and the couple suite.
for n, x in enumerate((7.7, 10.45, 12.2), 1):
    f2.item('massage_bed', f'Giường trị liệu {n} (1.9 x 0.8 m)', x, 2.45, .8, 1.9, .72, S)
f2.item('wardrobe', 'Tủ đồ phòng trị liệu', 7.1, .25, 1.4, .45, 2.0, S)
f2.item('wardrobe', 'Tủ đồ phòng couple', 12.1, .25, 1.4, .45, 2.0, S)
f2.item('wc_lavabo', 'Lavabo đôi phòng couple', 10.2, .3, 1.4, .5, .85, S, style='stone')
# Sound healing: four mats 1.9 x 0.8 m with singing bowls; tall cabinets.
for n, x in enumerate((15.0, 16.15, 17.2, 18.9), 1):
    f2.item('floor_mat', f'Nệm sound healing {n} (1.9 x 0.8 m)', x, 4.0, .8, 1.9, .16, S, style='sound')
f2.item('storage_shelf', 'Tủ cao sound healing', 16.8, 2.1, 5.0, .4, 1.8, S)
f2.item('wardrobe', 'Tủ cao 1.08 m', 20.2, 4.9, 1.9, .45, 1.08, 270 + S)
# Gym 61 m2 (equipment not drawn: a typical hotel gym set out on the open floor).
for n, y in enumerate((12.75, 13.75), 1):
    f2.item('treadmill', f'Máy chạy bộ {n} (nhìn ra kính)', 12.2, y, .8, 1.9, 1.4, 90 + S)
f2.item('treadmill', 'Máy chạy bộ 3 (nhìn ra kính)', 12.2, 15.55, .8, 1.9, 1.4, 90 + S)
for n, x in enumerate((6.3, 7.0), 1):
    f2.item('exercise_bike', f'Xe đạp tập {n}', x, 17.55, .6, 1.2, 1.2, 180 + S)
f2.item('weight_rack', 'Giá tạ đơn', 6.0, 13.8, 1.8, .6, 1.2, 270 + S)
f2.item('gym_bench', 'Ghế tập tạ', 7.6, 13.6, .5, 1.3, .5, S)
f2.item('gym_bench', 'Ghế tập tạ', 9.0, 13.6, .5, 1.3, .5, S)
for n, x in enumerate((9.2, 10.1), 1):
    f2.item('floor_mat', f'Thảm tập {n}', x, 17.35, .7, 1.8, .1, S)
f2.item('vanity_mirror', 'Vách full gương gym', 5.55, 13.7, 3.2, .04, 2.2, 270 + S)  # glass faces the room (+x)
# Changing rooms and WC.
f2.item('locker_bank', 'Locker nam', 3.55, 12.0, 1.6, .5, 2.0, S)
f2.item('locker_bank', 'Locker', 5.1, 4.6, 1.4, .5, 2.0, 90 + S)
f2.item('luggage_bench', 'Ghế ngồi thay đồ', 2.4, 17.75, 1.1, .4, .45, S)
f2.item('wc_toilet', 'Bồn cầu WC 1', 3.75, 15.75, .42, .7, .8, 180 + S)
f2.item('wc_toilet', 'Bồn cầu WC 2', .9, 17.45, .42, .7, .8, 90 + S)
f2.item('wc_toilet', 'Bồn cầu WC 3', 5.25, 1.2, .42, .7, .8, 90 + S)
f2.item('shower', 'Tắm', 4.15, 17.75, .9, .9, 2.1, S)
f2.item('shower', 'Tắm', 5.2, .45, .9, .9, 2.1, S)
f2.save('SOLAVITA · Tầng 2 · Spa, gym, sound healing')

# ============================== floor 11: penthouse ==============================
pent = [(0, .6), (4.62, .72), (4.62, 2.85), (13.6, 2.92), (21.05, 3.0), *arc(18.6, 9.5, 2.4, 0, 70, 4), (15.4, 11.75),
        (15.0, 12.7), (14.3, 13.5), (13.3, 13.95), (0, 13.95)]
GLASS = ['solid', 'solid'] + ['glazed'] * (len(pent) - 3) + ['solid']
f11 = Floor('f11', 16, 'Tầng 11', pent, GLASS)
f11.core(); f11.stair2(low=False); f11.columns(skip=('col_w2', 'col_stair', 'col_bar_w'))
f11.walls(drop=[(-1, 10.6, 2.3, 14.5)])
f11.bed('Giường đôi phòng ngủ chính 1.88 x 2.05 m', 7.45, 11.25, 90 + S, 1.88, 2.05)
f11.item('wardrobe', 'Tủ áo phòng ngủ chính', 7.6, 9.5, 2.3, .55, 2.4, S)
f11.item('tv_console', 'Tủ TT phòng ngủ', 5.6, 11.2, 1.6, .42, .55, 270 + S)
f11.item('writing_desk', 'Bàn trang điểm', 6.55, 6.35, 1.0, .45, .75, 180 + S)
f11.chairs('Ghế trang điểm', [(6.55, 5.85)], S)
f11.item('wardrobe', 'Tủ áo phòng thay đồ', 5.2, 5.8, 1.8, .55, 2.4, 270 + S)
f11.item('wardrobe', 'Tủ giày', 8.75, 5.8, 1.8, .55, 2.4, 90 + S)
f11.item('wc_toilet', 'Bồn cầu', 4.95, 4.2, .42, .7, .8, 270 + S)
f11.item('shower', 'Buồng tắm', 5.45, 3.35, .9, .9, 2.1, S)
f11.item('wc_toilet', 'Bồn cầu WC khách', 3.35, 13.3, .42, .7, .8, S)
# Living room.
f11.item('sofa_lounge', 'Sofa phòng khách', 11.75, 4.0, 2.2, .85, .8, S)
f11.item('sofa_lounge', 'Sofa phòng khách', 13.4, 6.25, 2.3, .85, .8, 90 + S)
f11.item('armchair', 'Ghế bành phòng khách', 11.95, 7.95, .72, .72, .8, 180 + S, fixed=False)
f11.item('lounge_table', 'Bàn trà phòng khách', 11.75, 6.0, 1.2, .7, .42, S)
f11.item('side_table', 'Bàn phụ', 13.45, 4.45, .44, .44, .52, 0)
f11.item('side_table', 'Bàn phụ', 13.45, 8.25, .44, .44, .52, 0)
f11.item('showcase_cabinet', 'Tủ sách + tủ TT', 15.4, 5.1, 3.0, .4, 2.4, 90 + S, style='library')
f11.item('showcase_cabinet', 'Tủ TT phòng khách', 11.4, 3.2, 2.6, .35, 2.4, S, style='library')
# Kitchen and dining.
f11.item('coffee_counter', 'Tủ bếp (chậu rửa, máy rửa bát)', 16.2, 4.75, 3.0, .62, .9, 270 + S, style='sink')
f11.item('coffee_counter', 'Quầy bếp', 17.35, 6.3, 2.2, .62, .9, 180 + S, style='machine')
f11.item('coffee_bar', 'Đảo bếp / bàn bar', 18.35, 4.35, 2.1, .9, .95, 90 + S)
for n, y in enumerate((3.75, 4.35, 4.95), 1):
    f11.item('bar_stool', f'Ghế bar {n}', 19.3, y, .42, .42, .75, 270 + S, fixed=False)
f11.item('fridge', 'Tủ lạnh', 17.05, 3.3, .9, .7, 2.0, S)
f11.item('meeting_table', 'Bàn ăn 8 chỗ', 18.4, 9.95, 2.6, 1.0, .75, S)
f11.chairs('Ghế ăn', [(x, 9.15) for x in (17.4, 18.1, 18.8, 19.5)], S, key='dining_chair')
f11.chairs('Ghế ăn', [(x, 10.78) for x in (17.4, 18.1, 18.8, 19.5)], 180 + S, key='dining_chair')
f11.item('lobby_console', 'Tủ thoáng TT', 19.8, 8.75, 1.5, .35, .85, S)
# Reading corner by the aquarium.
f11.item('aquarium_cabinet', 'Tủ - bể thủy sinh', 12.1, 11.25, 2.9, .45, 1.6, S)
f11.item('armchair', 'Ghế đọc sách', 11.15, 12.3, .66, .66, .8, 270 + S, fixed=False)
f11.item('armchair', 'Ghế đọc sách', 13.0, 12.3, .66, .66, .8, 90 + S, fixed=False)
f11.item('side_table', 'Bàn đọc sách', 12.08, 12.3, .6, .6, .52, 0)
# Roof garden (south terrace).
for x, y in ((.95, 15.2), (.95, 16.35), (.95, 17.5), (11.45, 16.1), (12.25, 16.15), (13.05, 16.2)):
    f11.item('tree_planter', 'Chậu cây sân vườn', x, y, .85, .85, 2.2, 0)
for x in (2.6, 3.6, 4.6, 5.6, 6.6, 7.6, 8.6):
    f11.item('tree_planter', 'Bồn cây bụi', x, 17.6, .6, .6, 1.2, 0)
f11.item('sun_lounger', 'Ghế tắm nắng', 9.0, 15.4, .7, 1.9, .4, 180 + S)
f11.item('sun_lounger', 'Ghế tắm nắng', 10.0, 15.4, .7, 1.9, .4, 180 + S)
f11.save('SOLAVITA · Tầng 11 · Penthouse và sân vườn')

# ============================== floor 12: meeting rooms ==============================
f12 = Floor('f12', 17, 'Tầng 12', list(pent), list(GLASS))
f12.core(); f12.stair2(low=False); f12.columns(skip=('col_w2', 'col_stair', 'col_bar_w'))
f12.walls(drop=[(-1, 10.6, 2.3, 14.5)])
for a, b, t in [((13.9, 3.0), (13.6, 10.9), .14), ((9.3, 3.0), (9.3, 4.7), .1), ((9.3, 5.4), (9.3, 6.2), .1),
                ((5.45, 6.3), (6.4, 6.31), .1), ((7.3, 6.31), (9.3, 6.32), .1), ((5.45, 6.32), (5.44, 7.2), .1), ((5.43, 9.2), (5.42, 11.45), .1),
                ((9.3, 6.32), (9.28, 9.5), .1), ((9.26, 10.6), (9.25, 11.45), .1), ((4.6, 11.5), (11.7, 11.58), .12), ((13.2, 11.6), (13.4, 11.62), .12)]:
    f12.wall('Vách phòng họp / sảnh', a, b, t)
f12.item('door_double', 'Cửa 2 cánh P.họp 42.6 m²', 12.45, 11.59, 1.45, .12, 2.4, S)
f12.item('door_double', 'Cửa 2 cánh P.họp 58 m²', 14.55, 11.66, 1.5, .12, 2.4, S)
f12.item('door_double', 'Cửa xoay sảnh tầng', 5.44, 8.2, 1.9, .12, 2.4, 90 + S)
f12.item('door_single', 'Cửa sảnh tầng', 6.85, 6.31, .85, .12, 2.2, S)
f12.item('door_single', 'Cửa P.họp từ sảnh', 9.27, 10.05, .95, .12, 2.2, 90 + S)
f12.item('meeting_table', 'Bàn họp P.họp 42.6 m²', 10.85, 7.1, 1.3, 4.4, .75, S)
f12.chairs('Ghế họp', [(9.65, y) for y in (5.3, 6.2, 7.1, 8.0, 8.9)], 270 + S)
f12.chairs('Ghế họp', [(12.1, y) for y in (5.3, 6.2, 7.1, 8.0, 8.9)], 90 + S)
f12.item('meeting_table', 'Bàn họp P.họp 58 m²', 17.35, 7.3, 1.0, 4.4, .75, S)
f12.chairs('Ghế họp', [(16.45, y) for y in (5.35, 6.05, 6.8, 7.55, 8.3, 9.0)], 270 + S)
f12.chairs('Ghế họp', [(18.3, y) for y in (5.35, 6.05, 6.8, 7.55, 8.3, 9.0)], 90 + S)
f12.chairs('Ghế đầu bàn', [(17.0, 4.4), (17.7, 4.4)], S)
f12.item('lobby_console', 'Tủ thoáng TT', 19.9, 8.75, 1.5, .35, .85, S)
f12.item('lobby_console', 'Bàn console sảnh', 6.7, 3.5, 1.4, .4, .85, S)
f12.item('lobby_console', 'Bàn console sảnh thang', 3.35, 12.45, 1.2, .4, .85, 90 + S)
f12.item('reception_desk', 'Quầy đón khách tầng họp', 7.0, 12.75, 1.3, .6, 1.05, 180 + S)
f12.item('wc_toilet', 'Bồn cầu WC', 8.85, 5.45, .42, .7, .8, 270 + S)
f12.item('wc_toilet', 'Bồn cầu WC', 3.5, 13.35, .42, .7, .8, S)
f12.save('SOLAVITA · Tầng 12 · Phòng họp 42.6 m² và 58 m²')

# ============================== roof garden ==============================
roof = [(0, .6), (4.62, .72), (4.62, 2.85), (13.6, 2.92), (21.05, 3.0), *arc(18.9, 9.8, 2.1, 0, 75, 4), (15.5, 11.9),
        (15.1, 12.85), (14.3, 13.6), (13.3, 13.95), (0, 13.95)]
fr = Floor('roof', 18, 'Sân thượng', roof, ['solid', 'solid'] + ['parapet'] * (len(roof) - 2))
fr.core(); fr.stair2(low=False)
fr.walls(drop=[(-1, 10.6, 2.3, 14.5), (5.5, 3.5, 14, 12)])
fr.item('meeting_table', 'Bàn dài chòi nghỉ', 7.15, 7.95, .75, 1.8, .75, S)
fr.item('armchair', 'Ghế chòi nghỉ', 6.65, 6.55, .7, .7, .8, S, fixed=False)
fr.item('armchair', 'Ghế chòi nghỉ', 6.65, 9.35, .7, .7, .8, 180 + S, fixed=False)
for n, x in enumerate((9.6, 10.7, 11.8, 12.9), 1):
    fr.item('sun_lounger', f'Ghế tắm nắng {n}', x, 5.3, .7, 1.9, .4, S)
for x, y in ((17.4, 5.6), (17.3, 6.95), (17.2, 8.1), (20.3, 4.0), (19.5, 10.8)):
    fr.item('tree_planter', 'Chậu cây sân vườn', x, y, .9, .9, 2.4, 0)
for x in (6.5, 7.75, 9.0, 10.25, 11.5, 12.75):
    fr.item('tree_planter', 'Cây bóng mát hàng nam', x, 13.3, .7, .7, 2.6, 0)
fr.item('wc_toilet', 'Bồn cầu WC sân thượng', 4.4, 13.25, .42, .7, .8, S)
fr.save('SOLAVITA · Sân thượng · Sàn gỗ nâng +200, vườn')

# ============================== basement ==============================
base = [(0, .55), (4.7, .6), (4.72, -.18), (9.85, -.1), (9.88, 1.35), (13.9, 1.42), (21.7, 2.1), (21.7, 3.7), (20.8, 3.75), (20.7, 6.3), (19.9, 6.32),
        (19.9, 11.3), (13.85, 11.42), (13.8, 15.9), (13.45, 16.75), (12.6, 17.2), (0, 17.3)]
fb = Floor('b1', 1, 'Tầng hầm', base, ['solid'] * len(base))
fb.core(lifts=(1,)); fb.stair2(); fb.columns(skip=('col_w2', 'col_stair'))
fb.walls(drop=[(-1, 10.6, 2.25, 18.5)])
for a, b in [((9.85, -.1), (9.85, 3.0)), ((6.3, 3.0), (9.85, 3.05)), ((7.25, 3.05), (7.25, 5.3)), ((7.25, 5.3), (8.3, 5.32)), ((9.1, 5.33), (9.5, 5.33)), ((9.5, 3.05), (9.5, 5.33)),
             ((9.9, 5.33), (12.6, 5.36)), ((13.4, 5.37), (13.85, 5.38)), ((13.85, 1.42), (13.85, 5.38)), ((13.85, 5.38), (15.6, 5.4)), ((16.4, 5.41), (17.95, 5.42)), ((17.95, 1.75), (17.95, 6.25)),
             ((17.95, 6.25), (18.5, 6.26)), ((19.3, 6.27), (20.7, 6.3)),
             ((10.9, 6.5), (12.6, 6.5)), ((13.3, 6.5), (17.2, 6.52)), ((10.9, 6.5), (10.9, 9.4)), ((10.9, 9.4), (14.95, 9.42)), ((13.35, 6.5), (13.35, 9.41)), ((14.95, 6.52), (14.95, 9.1)),
             ((14.95, 9.8), (14.95, 11.2)), ((15.0, 9.0), (17.2, 9.02)), ((17.2, 6.52), (17.2, 11.3))]:
    fb.wall('Tường phòng tầng hầm', a, b, .12)
fb.wall('Bịt hố thang 2', (2.75, 6.15), (2.7, 7.25), .2)
fb.wall('Bịt hố thang 3', (2.7, 8.5), (2.65, 9.6), .2)
fb.item('car', 'Xe chở hàng Xanh SM 3767 x 1780 x 1790', 7.35, 8.0, 1.78, 3.77, 1.79, 90 + S)
fb.item('coffee_counter', 'Bàn sơ chế + chậu rửa', 5.12, 1.0, 2.0, .6, .9, 270 + S, style='sink')
fb.item('coffee_counter', 'Bàn làm việc + chậu rửa', 7.9, .32, 3.0, .6, .9, S, style='sink')
fb.item('fridge', 'Tủ mát 4 cánh', 7.85, 2.3, 1.2, .7, 2.0, 180 + S)
fb.item('fridge', 'Tủ mát 2 cánh', 9.15, 2.3, .7, .7, 2.0, 180 + S)
fb.item('storage_shelf', 'Kệ 4 tầng kho đồ uống', 7.7, 4.3, 1.8, .5, 1.8, 270 + S)
fb.item('fridge', 'Tủ rượu đứng', 8.7, 3.45, .6, .6, 1.8, 90 + S)
for n, (x, y) in enumerate(((10.95, 2.55), (12.75, 2.55), (10.95, 4.4), (12.75, 4.4)), 1):
    fb.item('meeting_table', f'Bàn ăn nhân viên {n}', x, y, 1.0, .7, .75, S)
    fb.chairs('Ghế ăn nhân viên', [(x, y - .55)], S, key='dining_chair')
    fb.chairs('Ghế ăn nhân viên', [(x, y + .55)], 180 + S, key='dining_chair')
fb.item('locker_bank', 'Tủ đồ nhân viên nam', 15.9, 1.85, 3.2, .5, 2.0, 4.5)
fb.item('luggage_bench', 'Ghế thay đồ nam', 15.9, 3.5, 2.0, .4, .45, S)
fb.item('locker_bank', 'Tủ đồ nhân viên nữ', 19.35, 2.12, 2.4, .5, 2.0, 4.5)
fb.item('luggage_bench', 'Ghế thay đồ nữ', 19.35, 3.9, 1.6, .4, .45, S)
fb.item('storage_shelf', 'Giá treo đồng phục', 11.4, 8.0, 1.8, .5, 1.8, 270 + S)
fb.item('storage_shelf', 'Kệ kho nhu yếu phẩm', 14.15, 7.25, 1.4, .45, 1.8, S)
for x, y in ((15.6, 7.85), (16.5, 7.85), (15.6, 10.05), (16.5, 10.05)):
    fb.item('service_trolley', 'Xe đẩy đồ vải', x, y, .55, .9, .95, S, fixed=False)
fb.item('machine', 'Cụm bơm PCCC', 9.3, 13.3, 1.6, .8, 1.2, S, style='red')
fb.item('water_tank', 'Bể xử lý nước thải', 12.1, 13.5, 1.6, 1.6, 1.8, 0)
fb.item('machine', 'Máy phát điện', 11.9, 16.05, 2.4, 1.1, 1.6, S)
fb.item('fridge', 'Tủ lạnh rác (kho rác)', 2.85, 16.35, .8, .7, 1.4, S)
fb.save('SOLAVITA · Tầng hầm · Bếp sơ chế, nhận hàng, khu nhân viên, kỹ thuật')
