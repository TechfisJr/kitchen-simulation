"""SOLAVITA dining furniture — Blender 5.x, procedural, no external assets.

Three pieces from the interior references (walnut + cane + chinoiserie set):
  chair_dining_walnut   slim walnut dining chair, wrap-around leather back band
  table_pedestal_round  round pedestal table, stone top in a walnut rim, brass foot ring
  armchair_cane_lounge  walnut lounge chair, woven cane sides/back, floral cushion + pillow

Run:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
      --python scripts/build-furniture-assets.py [-- name ...]

Conventions match scripts/build-equipment-library.py: authored in engine axes (x right,
y up, z front); B() maps to Blender; origin at the floor centre of the footprint.
Outputs: public/assets/furniture/<name>.glb, assets/blender/furniture/<name>.blend,
reports/furniture-previews/<name>.png, textures in assets/source/furniture/textures/.
"""
import bpy, bmesh, math, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/furniture'; BLEND = ROOT / 'assets/blender/furniture'
PREV = ROOT / 'reports/furniture-previews'; TEX = ROOT / 'assets/source/furniture/textures'
for d in (OUT, BLEND, PREV, TEX): d.mkdir(parents=True, exist_ok=True)
ONLY = set(sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else set()


def B(x, y, z):
    return Vector((x, -z, y))


def srgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


# ------------------------------------------------------------ procedural textures
def vnoise(h, w, cy, cx, seed):
    """Tileable value noise, cy x cx cells over an h x w image."""
    r = np.random.default_rng(seed).random((cy, cx))
    def axis(n, c):
        t = np.arange(n) / n * c; i0 = np.floor(t).astype(int); f = t - i0
        return i0 % c, (i0 + 1) % c, f * f * (3 - 2 * f)
    y0, y1, fy = axis(h, cy); x0, x1, fx = axis(w, cx)
    fx = fx[None, :]; fy = fy[:, None]
    a = r[y0][:, x0]; b = r[y0][:, x1]; c = r[y1][:, x0]; d = r[y1][:, x1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(h, w, cy, cx, octaves, seed):
    s = 0; amp = 1; tot = 0
    for o in range(octaves):
        s = s + vnoise(h, w, cy * 2 ** o, cx * 2 ** o, seed + o) * amp; tot += amp; amp *= .5
    return s / tot


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def wood(n=1024):
    """Walnut, grain running along u (texture rows = across the grain)."""
    v = np.arange(n)[:, None] / n
    warp = fbm(n, n, 10, 2, 4, 11)
    rings = np.sin(2 * np.pi * (v * 7 + warp * 2.2)) * .5 + .5
    streak = fbm(n, n, 160, 3, 2, 21)
    pores = (fbm(n, n, 380, 24, 1, 31) > .72) * .35
    t = np.clip(rings ** 1.8 * .55 + streak * .45 - pores * .25, 0, 1)
    return mix(srgb('#2f1d14'), srgb('#7a5238'), t)


def stone(n=1024):
    """Cream stone; soft olive-grey 'ink landscape' ridges and a few fine warm veins."""
    y = 1 - np.arange(n)[:, None] / n   # Blender images are stored bottom-up
    warp = fbm(n, n, 3, 3, 5, 41)
    # Layered ridgelines: a misty mountain silhouette repeated in a few bands,
    # each fading downward like ink wash.
    ink = np.zeros((n, n))
    for i, (base, amp, seed) in enumerate(((.30, .10, 42), (.52, .12, 43), (.78, .09, 44))):
        ridge = base + (fbm(n, n, 1, 4, 5, seed)[0:1, :] - .5) * amp * 2.4
        below = y - ridge
        ink = np.maximum(ink, np.clip(1 - below / (.16 + .06 * i), 0, 1) * (below > 0) * (.72 - .14 * i))
    ink *= np.clip(warp * 1.6 - .25, 0, 1)
    fine = fbm(n, n, 48, 48, 3, 61)
    col = mix(srgb('#ebe3d1'), srgb('#dcd2bb'), fine)
    col = mix(col, srgb('#8d927f'), ink)
    vein_f = fbm(n, n, 2, 2, 6, 51) + warp * .3
    veins = np.exp(-((vein_f % .19 - .095) / .0035) ** 2) * (fbm(n, n, 4, 4, 2, 52) > .55)
    return mix(col, srgb('#9a7a52'), np.clip(veins, 0, 1) * .6)


def cane(n=512, cells=4):
    """Classic six-way (octagon) cane weave; alpha = strand coverage."""
    u = np.arange(n)[None, :] / n * cells; v = np.arange(n)[:, None] / n * cells
    dist = lambda x: np.abs(x - np.round(x))
    straight = np.minimum(dist(u), dist(v)) - .085
    diag = np.minimum(dist(u - v), dist(u + v)) / math.sqrt(2) - .06
    d = np.minimum(straight, diag)
    alpha = (d < 0).astype(float)
    shade = np.clip(-d / .085, 0, 1) ** .5        # rounded strand: darker edges
    grain = fbm(n, n, 64, 8, 2, 71)
    col = mix(srgb('#7d5a2c'), srgb('#d7b37a'), np.clip(shade * .85 + grain * .25, 0, 1))
    cross = ((straight < 0) & (diag < 0))
    col[cross] *= .82                              # strands crossing over each other
    return col, alpha


def leather(n=512):
    t = fbm(n, n, 96, 96, 3, 81) * .7 + fbm(n, n, 8, 8, 2, 82) * .3
    return mix(srgb('#c3b195'), srgb('#d3c4aa'), t)


def floral(n=1024, seed=5):
    """Cream linen with an all-over chinoiserie-style branch, leaf and blossom repeat."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    lin = fbm(n, n, 256, 256, 1, 91) * .5 + fbm(n, n, 512, 8, 1, 92) * .5
    col = mix(srgb('#e3d8c4'), srgb('#efe7d8'), lin)
    def wrap(a, c): return (a - c + n / 2) % n - n / 2
    def stamp(mask, colour, strength=1.0):
        col[...] = mix(col, colour, np.clip(mask, 0, 1) * strength)
    for _ in range(16):                            # branches with leaves and blossoms
        p = rng.random(2) * n; ang = rng.random() * 2 * np.pi
        for step in range(22):
            ang += rng.normal(0, .3); q = p + 22 * np.array([np.cos(ang), np.sin(ang)])
            dx = wrap(xx, p[0]); dy = wrap(yy, p[1])
            seg = np.array([q[0] - p[0], q[1] - p[1]]); L = (seg ** 2).sum()
            t = np.clip((dx * seg[0] + dy * seg[1]) / L, 0, 1)
            d = np.hypot(dx - t * seg[0], dy - t * seg[1])
            stamp(3.6 - d, srgb('#6f5d4c'))
            if step % 2 == 1:                      # leaf pair
                for side in (-1, 1):
                    la = ang + side * 1.0; c = q + 26 * np.array([np.cos(la), np.sin(la)])
                    ex = wrap(xx, c[0]); ey = wrap(yy, c[1])
                    a_ = ex * np.cos(la) + ey * np.sin(la); b_ = -ex * np.sin(la) + ey * np.cos(la)
                    leaf = 1.6 - (a_ / 25) ** 2 * 1.6 - (b_ / 9) ** 2 * 1.6
                    stamp(leaf, srgb('#9a947c') if side > 0 else srgb('#7f8270'), .9)
                    stamp(1.2 - np.abs(b_) / 1.2 - (a_ / 25) ** 2, srgb('#6a6656'), .5 * (leaf > 0))
            if step % 5 == 3:                      # peony-like blossom
                rr = 1 + rng.random() * .5
                for ring_, (cnt, rad, pr, colr) in enumerate(((7, 20, 13, '#c2ae96'), (5, 10, 9, '#a08a74'))):
                    for k in range(cnt):
                        pa = k * 2 * np.pi / cnt + ring_ * .4; c = q + rad * rr * np.array([np.cos(pa), np.sin(pa)])
                        stamp(1.4 - np.hypot(wrap(xx, c[0]), wrap(yy, c[1])) / (pr * rr), srgb(colr), .95)
                stamp(1.3 - np.hypot(wrap(xx, q[0]), wrap(yy, q[1])) / (5 * rr), srgb('#7d6a52'))
            p = q % n
    for _ in range(3):                             # perched birds
        c = rng.random(2) * n; ex = wrap(xx, c[0]); ey = wrap(yy, c[1])
        body = 1.5 - (ex / 40) ** 2 * 1.5 - (ey / 20) ** 2 * 1.5
        tail = ((ex > 25) & (ex < 140) & (np.abs(ey + (ex - 25) * .3) < (ex - 18) * .13)).astype(float)
        head = 1.4 - np.hypot(ex + 40, ey + 15) / 14
        stamp(np.maximum(np.maximum(body, tail), head), srgb('#5b605a'), .85)
    return col


def save(name, rgb, alpha=None, fmt='JPEG'):
    path = TEX / f'{name}.{"png" if fmt == "PNG" else "jpg"}'
    if not path.exists():
        h, w, _ = rgb.shape
        img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
        px = np.ones((h, w, 4), np.float32); px[..., :3] = np.clip(rgb, 0, 1)
        if alpha is not None: px[..., 3] = alpha
        img.pixels.foreach_set(px.ravel()); img.filepath_raw = str(path); img.file_format = fmt
        img.save(); bpy.data.images.remove(img)
    return path


def textures():
    c, a = cane()
    return {'wood': save('walnut', wood()), 'stone': save('stone_landscape', stone()),
            'cane': save('cane_weave', c, a, 'PNG'), 'leather': save('leather_beige', leather()),
            'fabric': save('floral_linen', floral())}


# ------------------------------------------------------------ materials
TEXF = {}
MATS = {}


def material(key):
    if key in MATS: return MATS[key]
    spec = {
        'walnut':  ('wood', None, .55, 0), 'leather': ('leather', None, .84, 0),
        'stone':   ('stone', None, .34, 0), 'fabric': ('fabric', None, .88, 0),
        'cane':    ('cane', None, .7, 0), 'brass': (None, '#b8954f', .3, 1.0),
    }[key]
    tex, colour, rough, metal = spec
    m = bpy.data.materials.new(key); m.use_nodes = True
    nt = m.node_tree; bs = nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal
    if tex:
        node = nt.nodes.new('ShaderNodeTexImage'); node.image = bpy.data.images.load(str(TEXF[tex]), check_existing=True)
        nt.links.new(node.outputs['Color'], bs.inputs['Base Color'])
        m.diffuse_color = (*[float(x) for x in node.image.pixels[:3]], 1)
        if key == 'cane':
            # Round(alpha) is the glTF exporter's alpha-clip (MASK) pattern.
            rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'
            nt.links.new(node.outputs['Alpha'], rnd.inputs[0]); nt.links.new(rnd.outputs[0], bs.inputs['Alpha'])
            m.use_backface_culling = False
    else:
        c = srgb(colour) ** 2.2; bs.inputs['Base Color'].default_value = (*c, 1); m.diffuse_color = (*c, 1)
    MATS[key] = m; return m


# ------------------------------------------------------------ geometry helpers
def obj_from_bm(bm, name, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def lathe(profile, name, mat, seg=48, closed=False):
    """Revolve (r, y) profile points around the vertical axis."""
    bm = bmesh.new(); rings = []
    for r, y in profile:
        if r < 1e-6: rings.append([bm.verts.new(B(0, y, 0))])
        else: rings.append([bm.verts.new(B(r * math.cos(2 * math.pi * k / seg), y, r * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for a, b in pairs:
        for k in range(seg):
            if len(a) == 1: bm.faces.new((a[0], b[(k + 1) % seg], b[k]))
            elif len(b) == 1: bm.faces.new((a[k], a[(k + 1) % seg], b[0]))
            else: bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def fillet(points, radius, seg=8):
    """Round every interior corner of a polyline (quadratic arcs)."""
    pts = [Vector(p) for p in points]; out = [pts[0]]
    for a, p, c in zip(pts, pts[1:], pts[2:]):
        d1 = (a - p).normalized(); d2 = (c - p).normalized()
        theta = d1.angle(d2); t = min(radius / math.tan(theta / 2), (a - p).length * .45, (c - p).length * .45)
        t1 = p + d1 * t; t2 = p + d2 * t
        out += [(1 - s) ** 2 * t1 + 2 * (1 - s) * s * p + s ** 2 * t2 for s in np.linspace(0, 1, seg)]
    return out + [pts[-1]]


def tube(points, radius, name, mat, cyclic=False, res=4):
    """Round tube along engine-space points (wood rails, bent frames, piping)."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1); sp.use_cyclic_u = cyclic
    for p, q in zip(sp.points, points): p.co = (*B(*q), 1)
    cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = not cyclic
    tmp = bpy.data.objects.new(name + '_curve', cu); bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    me.materials.clear(); me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def rounded_box(size, centre, r, name, mat, cuts=14, crown=0.0, puff=0.0):
    """Exact rounded box from a subdivided cube; optional crowned top / pillow puff."""
    hx, hy, hz = (s / 2 for s in size)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x * hx, v.co.z * hy, -v.co.y * hz          # engine coords
        if puff:
            s = max(0, 1 - (x / hx) ** 4) ** .6 * max(0, 1 - (y / hy) ** 4) ** .6
            z *= puff + (1 - puff) * s
        ix, iy, iz = (max(-(h - r), min(h - r, c)) for c, h in ((x, hx), (y, hy), (z, hz)))
        d = Vector((x - ix, y - iy, z - iz))
        if d.length > 1e-9: d = d.normalized() * r
        x, y, z = ix + d.x, iy + d.y, iz + d.z
        if crown and y > 0: y += crown * max(0, 1 - (x / hx) ** 2) * max(0, 1 - (z / hz) ** 2)
        v.co = B(centre[0] + x, centre[1] + y, centre[2] + z)
    return obj_from_bm(bm, name, mat)


def arc_band(R, a0, a1, y0, y1, thick, r, name, mat, cz=0.0, steps=40):
    """Curved band (wrap-around backrest): rounded-rect section swept on a horizontal arc
    centred at (0, cz); angle 0 points to -z (the back), positive towards +x."""
    sec = []
    hw, hh = thick / 2, (y1 - y0) / 2
    for cx, cy, a in ((hw - r, hh - r, 0), (-hw + r, hh - r, 90), (-hw + r, -hh + r, 180), (hw - r, -hh + r, 270)):
        sec += [(cx + r * math.cos(math.radians(a + t)), cy + r * math.sin(math.radians(a + t))) for t in np.linspace(0, 90, 5)]
    bm = bmesh.new(); rings = []
    for i in range(steps + 1):
        th = a0 + (a1 - a0) * i / steps; dx, dz = math.sin(th), -math.cos(th)
        rings.append([bm.verts.new(B((R + s) * dx, (y0 + y1) / 2 + t, cz + (R + s) * dz)) for s, t in sec])
    n = len(sec)
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def panel(poly, name, mat):
    """Flat polygon (engine coords) for the cane infills, UV'd in its own plane."""
    bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*p)) for p in poly])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    return obj_from_bm(bm, name, mat)


# ------------------------------------------------------------ UVs (real-world scale)
def grain_uv(ob, tile=.5):
    """Wood grain follows each face's longest edge, so rails, legs, bent frames and
    turned columns all read correctly without hand unwrapping."""
    bm = bmesh.new(); bm.from_mesh(ob.data); uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        e = max(f.edges, key=lambda e: e.calc_length())
        a = (e.verts[1].co - e.verts[0].co).normalized(); w = f.normal.cross(a)
        if w.length < 1e-6: w = a.orthogonal()
        w.normalize()
        for l in f.loops: l[uv].uv = (l.vert.co.dot(a) / tile, l.vert.co.dot(w) / tile)
    bm.to_mesh(ob.data); bm.free()


def box_uv(ob, tile=.4):
    bm = bmesh.new(); bm.from_mesh(ob.data); uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i])); i, j = [k for k in range(3) if k != ax]
        for l in f.loops: l[uv].uv = (l.vert.co[i] / tile, l.vert.co[j] / tile)
    bm.to_mesh(ob.data); bm.free()


def plane_uv(ob, u_axis, v_axis, tile, offset=(0, 0)):
    bm = bmesh.new(); bm.from_mesh(ob.data); uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops: l[uv].uv = (l.vert.co.dot(u_axis) / tile + offset[0], l.vert.co.dot(v_axis) / tile + offset[1])
    bm.to_mesh(ob.data); bm.free()


def finish(objs):
    for ob in objs:
        m = ob.data.materials[0].name
        if m == 'walnut' or m == 'brass': grain_uv(ob)
        elif m in ('leather', 'fabric'): box_uv(ob, .6 if m == 'fabric' else .3)
        elif m == 'stone': plane_uv(ob, Vector((1, 0, 0)), Vector((0, 1, 0)), .76, (.5, .5))  # one slab, not tiled
        elif m == 'cane':
            n = ob.data.polygons[0].normal
            plane_uv(ob, Vector((0, 1, 0)) if abs(n.x) > .5 else Vector((1, 0, 0)), Vector((0, 0, 1)), .075)
        for p in ob.data.polygons: p.use_smooth = True
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    # Keep crisp edges on flat-cut parts, smooth everything curved.
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))


# ------------------------------------------------------------ the pieces
def chair_dining_walnut():
    """W 480 x D 500 x H 780; seat 460. Ref: slim walnut frame, brass-capped feet."""
    o = []; fx, fz, rz = .19, .18, -.19
    for sx in (-1, 1):
        o.append(lathe([(0, .0), (.0125, .0), (.0128, .022), (0, .022)], 'foot_cap', 'brass', 24))
        o[-1].location = B(sx * fx, 0, fz) - B(0, 0, 0)
        o.append(lathe([(0, .022), (.0125, .022), (.0165, .40), (0, .40)], 'front_leg', 'walnut', 24)); o[-1].location = B(sx * fx, 0, fz)
        o.append(lathe([(0, .0), (.0125, .0), (.0128, .022), (0, .022)], 'foot_cap', 'brass', 24)); o[-1].location = B(sx * fx, 0, rz)
        o.append(lathe([(0, .022), (.0125, .022), (.0165, .42), (.0145, .762), (.008, .772), (0, .774)], 'rear_leg', 'walnut', 24)); o[-1].location = B(sx * fx, 0, rz)
    # Thin walnut ring under the cushion, joining all four legs.
    loop = fillet([(-.205, .405, .195), (.205, .405, .195), (.205, .405, -.2), (-.205, .405, -.2), (-.205, .405, .195), (.205, .405, .195)], .045)[1:-1]
    o.append(tube(loop, .012, 'seat_frame', 'walnut', cyclic=True))
    o.append(rounded_box((.47, .058, .46), (0, .445, .0), .024, 'seat_cushion', 'leather', crown=.008))
    # Wrap-around back band in front of the rear posts, plus the walnut rail below it.
    cz = .03; post = math.hypot(fx, rz - cz); span = math.atan2(fx, cz - rz)
    o.append(arc_band(post - .03, -span - .17, span + .17, .645, .775, .034, .013, 'back_band', 'leather', cz))
    o.append(tube([(math.sin(t) * (post - .012), .618, cz - math.cos(t) * (post - .012)) for t in np.linspace(-span, span, 24)], .011, 'back_rail', 'walnut'))
    return o


def table_pedestal_round():
    """D 750 x H 750. Ref: stone top in a rounded walnut rim, turned column, brass ring."""
    o = []
    o.append(lathe([(0, 0), (.262, 0), (.27, .006), (.272, .02), (.266, .032), (.25, .036), (0, .036)], 'base_disc', 'walnut', 64))
    o.append(lathe([(0, .036), (.124, .036), (.11, .046), (.1, .052), (0, .052)], 'base_flare', 'walnut', 48))
    o.append(lathe([(0, .052), (.099, .052), (.101, .056), (.101, .104), (.099, .108), (0, .108)], 'brass_ring', 'brass', 48))
    o.append(lathe([(0, .108), (.094, .108), (.09, .40), (.1, .404), (.103, .418), (.099, .424), (.103, .43), (.1, .444),
                    (.086, .45), (.082, .66), (.09, .676), (.11, .69), (.135, .704), (0, .704)], 'column', 'walnut', 48))
    o.append(lathe([(0, .704), (.352, .704), (.352, .722), (0, .722)], 'top_core', 'walnut', 96))
    o.append(lathe([(.35, .708), (.37, .708), (.377, .716), (.379, .73), (.376, .744), (.368, .751), (.35, .751)], 'top_rim', 'walnut', 96, closed=True))
    o.append(lathe([(0, .722), (.351, .722), (.351, .748), (0, .748)], 'stone_top', 'stone', 96))
    return o


def armchair_cane_lounge():
    """W 660 x D 700 x H 800; seat 440, arm 630. Ref: bent walnut frame, cane infills."""
    o = []; X = .3
    zr0, zr1, zf = -.30, -.345, .295
    for sx in (-1, 1):
        x = sx * X
        side = fillet([(x, 0, zr0), (x, .785, zr1), (x, .63, zf), (x, 0, zf - .008)], .085, 10)
        o.append(tube(side, .0165, 'side_frame', 'walnut', res=5))
        o.append(tube([(x, .315, zr0 - .004), (x, .315, zf)], .014, 'seat_side_rail', 'walnut'))
        # Side cane: below the arm, above the seat rail, inside the frame.
        arm = lambda z: .785 + (z - zr1) * (.63 - .785) / (zf - zr1) - .03
        o.append(panel([(x, .33, -.31), (x, .33, .265), (x, arm(.265) - .02, .265), (x, arm(-.29) - .045, -.30)], 'side_cane', 'cane'))
    post = lambda y: zr0 + (zr1 - zr0) * y / .785
    o.append(tube([(-X, .748, post(.748)), (X, .748, post(.748))], .015, 'back_top_rail', 'walnut'))
    o.append(tube([(-X, .335, post(.335)), (X, .335, post(.335))], .014, 'back_low_rail', 'walnut'))
    o.append(tube([(-X, .315, zf), (X, .315, zf)], .016, 'front_rail', 'walnut'))
    o.append(panel([(-X + .015, .35, post(.35)), (X - .015, .35, post(.35)), (X - .015, .732, post(.732)), (-X + .015, .732, post(.732))], 'back_cane', 'cane'))
    o.append(rounded_box((.585, .125, .6), (0, .388, .0), .04, 'seat_cushion', 'fabric', crown=.014))
    # Loose back pillow, leaning on the cane back, with welted edge.
    pil = rounded_box((.5, .45, .16), (0, 0, 0), .03, 'back_pillow', 'fabric', puff=.35)
    edge = fillet([(-.245, -.22, 0), (.245, -.22, 0), (.245, .22, 0), (-.245, .22, 0), (-.245, -.22, 0), (.245, -.22, 0)], .03)[1:-1]
    pip = tube(edge, .0055, 'pillow_piping', 'fabric', cyclic=True)
    for ob in (pil, pip):
        ob.rotation_euler = (math.radians(-13), 0, 0); ob.location = B(0, .6, -.215)
    o += [pil, pip]
    return o


PIECES = {'chair_dining_walnut': chair_dining_walnut, 'table_pedestal_round': table_pedestal_round,
          'armchair_cane_lounge': armchair_cane_lounge}


# ------------------------------------------------------------ build / export / preview
def preview(path, objs):
    sc = bpy.context.scene
    pts = [ob.matrix_world @ Vector(c) for ob in objs for c in ob.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2; size = (hi - lo).length
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50; d = Vector((-.75, -1.25, .62)).normalized() * size * 1.9
    cam.location = centre + d; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .3, .28, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    for rot, e in (((50, 0, -35), 3.5), ((65, 0, 150), 1.2)):
        l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = e
        l.rotation_euler = [math.radians(a) for a in rot]; sc.collection.objects.link(l)
    fl = bpy.data.meshes.new('floor'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=4); bm.to_mesh(fl); bm.free()
    floor = bpy.data.objects.new('floor', fl); sc.collection.objects.link(floor)
    fm = bpy.data.materials.new('floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .09, .07, 1); fl.materials.append(fm)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 900; sc.render.resolution_y = 900
    sc.render.filepath = str(path); bpy.ops.render.render(write_still=True)
    for ob in (cam, floor): bpy.data.objects.remove(ob)


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    objs = PIECES[name]()
    bpy.ops.object.select_all(action='DESELECT'); finish(objs)
    # Static meshes: join per material for few draw calls, keep names readable.
    root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(root)
    groups = {}
    for ob in objs: groups.setdefault(ob.data.materials[0].name, []).append(ob)
    merged = []
    for m, obs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs: ob.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        if len(obs) > 1: bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active; ob.name = f'{name}_{m}'; ob.parent = root; merged.append(ob)
    for img in bpy.data.images: img.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND / f'{name}.blend'))
    glb = OUT / f'{name}.glb'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', export_apply=True, export_yup=True,
                              export_image_format='AUTO')
    tris = sum(len(p.vertices) - 2 for ob in merged for p in ob.data.polygons)
    pts = [ob.matrix_world @ Vector(c) for ob in merged for c in ob.bound_box]
    dims = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    print(f'BUILT {name}: {tris} tris, {glb.stat().st_size / 1e6:.2f} MB, '
          f'W {dims[0]*1000:.0f} D {dims[1]*1000:.0f} H {dims[2]*1000:.0f} mm')
    preview(PREV / f'{name}.png', merged)


def main():
    TEXF.update(textures())
    for name in PIECES:
        if not ONLY or name in ONLY: build(name)


main()
