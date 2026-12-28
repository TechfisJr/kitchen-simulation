"""SOLAVITA service, plant-room and gym equipment — Blender 5.x, procedural, no external assets.

Modelled from real reference photographs (Wikimedia Commons), not from memory:
  van_ec            compact electric cargo van on the B1 drawing ("Xe chở hàng Xanh SM
                    3767 x 1780 x 1790"): tall box body, very short bonnet, raked screen,
                    vertical tail lamps, yellow commercial plate, teal livery with bands
  treadmill_pro     commercial treadmill: long deck, motor hood, swept uprights, side
                    handrails, large tilted console (row of club treadmills)
  bike_upright      upright ergometer: curved frame, flywheel shroud, saddle post,
                    bull-horn bar, console
  dumbbell_rack     two-tier saddle rack with round rubber dumbbells
  bench_fid         flat/incline bench: padded seat and back, steel frame, transport wheels
  genset_canopy     packaged diesel generator in a sound-attenuated canopy on a base tank
  firepump_set      skid-mounted fire pump: split-case pump, motor, jockey pump, flanged
                    risers with gate valves and gauges, controller
  wastewater_tank   FRP vertical tank: domed top, girth ribs, manway, nozzles, ladder
  fridge_reach2 / fridge_reach4 / fridge_wine / fridge_french / fridge_single
                    stainless reach-ins, glass-door wine cooler, French-door domestic

Axes as scripts/build-furniture-assets.py: authored in engine axes (x right, y up, z front),
origin at the floor centre of the footprint, real sizes in metres. The app scales each
model to the plan item box, so these sizes are the nominal ones of the drawing.

Run:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
      --python scripts/build-service-equipment.py [-- name ...]
Env EQ_PREVIEW=<dir> renders an Eevee preview per piece into that directory.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/equipment'
OUT.mkdir(parents=True, exist_ok=True)
PREV = Path(os.environ['EQ_PREVIEW']) if os.environ.get('EQ_PREVIEW') else None
ONLY = set(sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else set()
PI = math.pi


def B(x, y, z):
    return Vector((x, -z, y))


def lin(h):
    h = h.lstrip('#'); return [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]


# ------------------------------------------------------------ materials
# name: (colour, roughness, metallic, coat, emission colour, emission strength)
SPEC = {
    'eq_paint_teal':   ('#35c3b3', .32, 0, .9, None, 0),
    'eq_paint_orange': ('#e8892b', .34, 0, .9, None, 0),
    'eq_paint_mustard': ('#cdb43a', .34, 0, .9, None, 0),
    'eq_trim_black':   ('#17191a', .62, 0, 0, None, 0),
    'eq_glass_dark':   ('#0a1013', .04, 0, 1, None, 0),
    'eq_rubber':       ('#121212', .9, 0, 0, None, 0),
    'eq_wheel_steel':  ('#2b2d2f', .45, .6, 0, None, 0),
    'eq_chrome':       ('#dcdcdc', .1, 1, 0, None, 0),
    'eq_lamp_red':     ('#9c0f14', .15, 0, 1, '#ff1a1a', .6),
    'eq_lamp_clear':   ('#d9dde0', .05, .2, 1, '#ffffff', .4),
    'eq_led_white':    ('#ffffff', .3, 0, 0, '#f4f7ff', 4),
    'eq_plate_yellow': ('#f1c21b', .45, 0, 0, None, 0),
    'eq_graphite':     ('#3b3f43', .38, .55, .3, None, 0),
    'eq_silver':       ('#a9adb1', .3, .85, 0, None, 0),
    'eq_plastic_black': ('#1a1b1d', .42, 0, .2, None, 0),
    'eq_belt':         ('#1e1f20', .86, 0, 0, None, 0),
    'eq_screen':       ('#05080c', .05, 0, 1, '#1b4a78', .9),
    'eq_accent':       ('#e2742a', .35, 0, .5, None, 0),
    'eq_upholstery':   ('#1b1b1c', .55, 0, .15, None, 0),
    'eq_canopy':       ('#cfc196', .5, .1, .2, None, 0),
    'eq_base_black':   ('#1d1e1f', .55, .3, 0, None, 0),
    'eq_louvre':       ('#3a3b38', .5, .4, 0, None, 0),
    'eq_red':          ('#b11d17', .3, 0, .7, None, 0),
    'eq_motor_grey':   ('#59636b', .4, .4, .3, None, 0),
    'eq_gauge':        ('#f2f0ea', .2, 0, .5, None, 0),
    'eq_frp':          ('#3d7b8e', .42, 0, .35, None, 0),
    'eq_galv':         ('#9ca3a6', .4, .8, 0, None, 0),
    'eq_steel':        ('#c8cdce', .26, 1, 0, None, 0),
    'eq_white':        ('#eeeeea', .3, 0, .4, None, 0),
    'eq_wine_shelf':   ('#6b4a2f', .5, 0, .2, None, 0),
    'eq_bottle_green': ('#16301c', .08, 0, 1, None, 0),
    'eq_bottle_red':   ('#3a0f15', .08, 0, 1, None, 0),
    'eq_bottle_gold':  ('#b49455', .2, .5, .6, None, 0),
    'eq_glass_clear':  ('#1a2226', .03, 0, 1, None, 0),
    'eq_led_amber':    ('#ffd7a0', .3, 0, 0, '#ffcf8a', 2.5),
    'eq_label':        ('#e9e5da', .6, 0, 0, None, 0),
}
MATS = {}


def material(key):
    if key in MATS: return MATS[key]
    col, rough, metal, coat, ecol, estr = SPEC[key]
    m = bpy.data.materials.new(key); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*lin(col), 1); m.diffuse_color = (*lin(col), 1)
    bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal
    if coat:
        bs.inputs['Coat Weight'].default_value = coat; bs.inputs['Coat Roughness'].default_value = .06
    if ecol:
        bs.inputs['Emission Color'].default_value = (*lin(ecol), 1); bs.inputs['Emission Strength'].default_value = estr
    MATS[key] = m; return m


# ------------------------------------------------------------ geometry helpers
def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob


def obj_from_bm(bm, name, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material(mat))
    return link(bpy.data.objects.new(name, me))


def apply_mods(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def bevel(ob, width, seg=4, angle=35):
    m = ob.modifiers.new('bevel', 'BEVEL'); m.width = width; m.segments = seg
    m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.profile = .5
    return apply_mods(ob)


def lathe(profile, name, mat, seg=48, closed=False, axis='y', at=(0, 0, 0)):
    """Revolve (r, t) profile points around an engine axis through `at` (t runs along the axis)."""
    bm = bmesh.new(); rings = []
    for r, t in profile:
        ring = []
        for k in range(1 if r < 1e-6 else seg):
            a = 2 * PI * k / seg; c, s = r * math.cos(a), r * math.sin(a)
            p = {'y': (c, t, s), 'x': (t, c, s), 'z': (c, s, t)}[axis]
            ring.append(bm.verts.new(B(at[0] + p[0], at[1] + p[1], at[2] + p[2])))
        rings.append(ring)
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for a, b in pairs:
        for k in range(seg):
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[(k + 1) % seg], b[k]))
            elif len(b) == 1: bm.faces.new((a[k], a[(k + 1) % seg], b[0]))
            else: bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def cyl(r, t0, t1, name, mat, axis='y', at=(0, 0, 0), seg=32, chamfer=0.0):
    c = min(chamfer, r * .4, abs(t1 - t0) * .4)
    prof = [(0, t0), (r - c, t0), (r, t0 + c), (r, t1 - c), (r - c, t1), (0, t1)] if c else [(0, t0), (r, t0), (r, t1), (0, t1)]
    return lathe(prof, name, mat, seg, axis=axis, at=at)


def fillet(points, radius, seg=8):
    pts = [Vector(p) for p in points]; out = [pts[0]]
    for a, p, c in zip(pts, pts[1:], pts[2:]):
        d1 = (a - p).normalized(); d2 = (c - p).normalized()
        theta = d1.angle(d2)
        if theta > PI - 1e-3: out.append(p); continue
        t = min(radius / math.tan(theta / 2), (a - p).length * .45, (c - p).length * .45)
        t1 = p + d1 * t; t2 = p + d2 * t
        out += [(1 - s) ** 2 * t1 + 2 * (1 - s) * s * p + s ** 2 * t2 for s in np.linspace(0, 1, seg)]
    return out + [pts[-1]]


def tube(points, radius, name, mat, cyclic=False, res=4, scale_y=1.0):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1); sp.use_cyclic_u = cyclic
    for p, q in zip(sp.points, points): p.co = (*B(*q), 1)
    cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = not cyclic
    tmp = link(bpy.data.objects.new(name + '_curve', cu))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    me.materials.clear(); me.materials.append(material(mat))
    return link(bpy.data.objects.new(name, me))


def rbox(size, centre, r, name, mat, cuts=6, rot=None):
    """Rounded box (exact radius r) centred at `centre`; optional engine-space Euler rotation (rx, ry, rz)."""
    hx, hy, hz = (s / 2 for s in size); r = min(r, hx * .99, hy * .99, hz * .99)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    from mathutils import Euler
    E = Euler(rot, 'XYZ').to_matrix() if rot else None
    for v in bm.verts:
        x, y, z = v.co.x * hx, v.co.z * hy, -v.co.y * hz
        # push the grid towards the faces so the rounded corners get the vertices
        ix, iy, iz = (max(-(h - r), min(h - r, c)) for c, h in ((x, hx), (y, hy), (z, hz)))
        d = Vector((x - ix, y - iy, z - iz))
        if d.length > 1e-9: d = d.normalized() * r
        p = Vector((ix + d.x, iy + d.y, iz + d.z))
        if E: p = E @ p
        v.co = B(centre[0] + p.x, centre[1] + p.y, centre[2] + p.z)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(bm, name, mat)


def box(size, centre, name, mat, rot=None):
    return rbox(size, centre, min(size) * .08, name, mat, cuts=1, rot=rot)


def prism(profile, x0, x1, name, mat, xfun=None):
    """Extrude a (z, y) profile across x0..x1; xfun(x, y) may reshape x per height (tumblehome)."""
    bm = bmesh.new()
    a = [bm.verts.new(B(x0, y, z)) for z, y in profile]
    b = [bm.verts.new(B(x1, y, z)) for z, y in profile]
    n = len(profile)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if xfun:
        for v in bm.verts:
            x, y = v.co.x, v.co.z; v.co.x = xfun(x, y)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, mat)


def face(poly, name, mat):
    bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*p)) for p in poly])
    return obj_from_bm(bm, name, mat)


def grid_band(fn, u_steps, v_steps, name, mat):
    """Surface patch from fn(u, v) -> engine point, u, v in [0, 1]."""
    bm = bmesh.new()
    vs = [[bm.verts.new(B(*fn(i / u_steps, j / v_steps))) for j in range(v_steps + 1)] for i in range(u_steps + 1)]
    for i in range(u_steps):
        for j in range(v_steps): bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    return obj_from_bm(bm, name, mat)


def cut(ob, cutters):
    for c in cutters:
        m = ob.modifiers.new('bool', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
        apply_mods(ob)
    for c in cutters: bpy.data.objects.remove(c)
    return ob


def rot(ob, rx=0, ry=0, rz=0, about=(0, 0, 0)):
    """Rotate an object's mesh in engine space about a point (radians, XYZ order)."""
    from mathutils import Matrix
    p = B(*about)
    # engine x -> blender X, engine y -> blender Z, engine z -> blender -Y
    M = Matrix.Rotation(rz, 4, Vector((0, -1, 0))) @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
    ob.data.transform(Matrix.Translation(p) @ M @ Matrix.Translation(-p)); return ob


# ------------------------------------------------------------ the van
def van_ec():
    """L 3767 x W 1780 (drawing) x H 1790. Refs: EC Van in Xanh SM livery, Hanoi street photos."""
    o = []; L, W, H = 3.767, 1.70, 1.79; z0, z1 = -L / 2, L / 2
    zf = z1 - .66; zr = zf - 2.52; R = .285
    def half(y):
        t = 1 - .075 * max(0, (y - 1.12) / .67) - .02 * max(0, (.42 - y) / .12)
        return W / 2 * t
    xf = lambda x, y: math.copysign(half(y), x)
    prof = [(z0 + .04, .30), (z0, .40), (z0, 1.66), (z0 + .05, 1.765), (z0 + .2, 1.79), (z1 - 1.08, 1.79), (z1 - 1.0, 1.775),
            (z1 - .52, 1.14), (z1 - .4, 1.07), (z1 - .14, 1.0), (z1 - .03, .93), (z1, .78), (z1, .40), (z1 - .05, .30)]
    body = prism(prof, -W / 2, W / 2, 'body', 'eq_paint_teal', xf)
    bevel(body, .055, 5, 30)
    cutters = []
    for z in (zf, zr):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R + .07, depth=W + .6, location=B(0, R + .005, z), rotation=(0, PI / 2, 0))
        cutters.append(bpy.context.active_object)
    cut(body, cutters); o.append(body)
    # Underbody pan.
    o.append(box((W - .16, .1, L - .3), (0, .25, 0), 'floorpan', 'eq_trim_black'))
    # Wheel-arch lips and rocker cladding (black plastic, as on the photos).
    for s in (-1, 1):
        for z in (zf, zr):
            arc = [(s * (half(.5) + .006), R + .005 + (R + .085) * math.sin(a), z + (R + .085) * math.cos(a)) for a in np.linspace(.08, PI - .08, 28)]
            o.append(tube(arc, .03, 'arch', 'eq_trim_black', res=3))
        o.append(rbox((.04, .11, zf - zr - 2 * (R + .14)), (s * (half(.36) - .005), .36, (zf + zr) / 2), .018, 'rocker', 'eq_trim_black'))
    # Bumpers wrap round the corners.
    for zc, sgn in ((z1 - .07, 1), (z0 + .07, -1)):
        o.append(rbox((W + .03, .26, .2), (0, .43, zc), .07, 'bumper', 'eq_trim_black'))
    o.append(rbox((.92, .15, .03), (0, .58, z1 + .025), .03, 'grille', 'eq_plastic_black'))
    for i in range(4): o.append(box((.86, .012, .01), (0, .53 + i * .03, z1 + .04), 'grille_bar', 'eq_trim_black'))
    # Windscreen on the rake, side glass on the cab doors (follows the tumblehome).
    a0, a1 = Vector((z1 - .515, 1.15)), Vector((z1 - .995, 1.745)); n = Vector((a1.y - a0.y, -(a1.x - a0.x))).normalized()
    off = .006
    def scr(u, v):
        p = a0.lerp(a1, v); hw = half(p.y) - .085 - .02 * v; return ((u * 2 - 1) * hw, p.y + n.y * off, p.x + n.x * off)
    o.append(grid_band(scr, 8, 4, 'windscreen', 'eq_glass_dark'))
    for s in (-1, 1):
        def win(u, v, s=s):
            y = 1.2 + v * .5; zb = z1 - 1.26; zfnt = z1 - .6 - (y - 1.2) * (.48 / .55)
            return (s * (half(y) + .004), y, zb + u * (zfnt - zb))
        o.append(grid_band(win, 6, 6, 'side_glass', 'eq_glass_dark'))
        # Door shut-lines: cab door rear edge and its bottom, plus the mirror and handle.
        for zl, ytop in ((z1 - 1.3, 1.72), (z1 - .5, 1.04)):
            o.append(grid_band(lambda u, v, s=s, zl=zl, ytop=ytop: (s * (half(.45 + v * (ytop - .45)) + .003), .45 + v * (ytop - .45), zl + (u - .5) * .008), 1, 12, 'seam', 'eq_trim_black'))
        o.append(rbox((.03, .035, .16), (s * (half(1.02) + .012), 1.02, z1 - 1.2), .012, 'handle', 'eq_trim_black'))
        o.append(rbox((.07, .15, .22), (s * (half(1.25) + .13), 1.25, z1 - .6), .05, 'mirror', 'eq_trim_black'))
        o.append(rbox((.15, .04, .05), (s * (half(1.2) + .06), 1.19, z1 - .58), .015, 'mirror_arm', 'eq_trim_black'))
        o.append(face([(s * (half(1.25) + .14 - .03 * s * -1), 1.19, z1 - .49), (s * (half(1.25) + .14), 1.31, z1 - .49), (s * (half(1.25) + .23), 1.31, z1 - .49), (s * (half(1.25) + .23), 1.19, z1 - .49)][::s], 'mirror_glass', 'eq_chrome'))
        # Livery: an orange and a mustard band rising forward behind the cab door.
        for zoff, wid, mat in ((0, .26, 'eq_paint_orange'), (.3, .13, 'eq_paint_mustard')):
            def band(u, v, s=s, zoff=zoff, wid=wid):
                y = .42 + v * 1.3; zc = z1 - 1.95 + zoff + (y - .42) * .42
                return (s * (half(y) + .0025), y, zc + u * wid)
            o.append(grid_band(band, 2, 26, 'livery', mat))
        # Tail lamps: tall red units at the upper rear corners.
        o.append(rbox((.12, .42, .05), (s * (W / 2 - .1), 1.12, z0 - .005), .03, 'tail', 'eq_lamp_red'))
        o.append(rbox((.26, .1, .05), (s * (W / 2 - .2), .84, z1 + .005), .035, 'headlamp', 'eq_lamp_clear'))
        o.append(rbox((.05, .03, .02), (s * (W / 2 - .17), .41, z0 - .085), .01, 'reflector', 'eq_lamp_red'))
    # Signature light bar across the nose, V badge front and rear.
    o.append(rbox((W - .4, .022, .02), (0, .955, z1 - .1), .01, 'lightbar', 'eq_led_white', rot=(-.55, 0, 0)))
    for zc, y in ((z1 + .01, .76), (z0 - .015, 1.2)):
        for s in (-1, 1): o.append(rbox((.012, .07, .01), (s * .016, y, zc), .004, 'badge', 'eq_chrome', rot=(0, 0, s * .45)))
    # Rear hatch: shut-line, grab bar, recessed yellow plate.
    hw = W / 2 - .07
    for p in ([(-hw, .5), (hw, .5)], [(-hw, 1.7), (hw, 1.7)], [(-hw, .5), (-hw, 1.7)], [(hw, .5), (hw, 1.7)]):
        (xa, ya), (xb, yb) = p
        o.append(box((abs(xb - xa) + .006, abs(yb - ya) + .006, .006), ((xa + xb) / 2, (ya + yb) / 2, z0 - .002), 'hatch_seam', 'eq_trim_black'))
    o.append(rbox((.62, .045, .04), (0, 1.0, z0 - .02), .015, 'grab', 'eq_trim_black'))
    o.append(rbox((.34, .17, .012), (0, .74, z0 - .012), .008, 'plate', 'eq_plate_yellow'))
    o.append(rbox((.42, .12, .012), (0, .52, z1 + .035), .008, 'plate_f', 'eq_plate_yellow'))
    # Wipers.
    for s in (-1, 1): o.append(box((.55, .012, .012), (s * .3, 1.16, z1 - .5), 'wiper', 'eq_trim_black', rot=(0, s * .12, s * .1)))
    # Wheels: 165/65 R14 tyres on black steel rims with hub caps.
    for s in (-1, 1):
        for z in (zf, zr):
            x = s * (half(.3) - .09)
            tyre = [(.19, -.082), (.245, -.086), (.272, -.078), (.285, -.055), (.287, 0), (.285, .055), (.272, .078), (.245, .086), (.19, .082)]
            o.append(lathe(tyre, 'tyre', 'eq_rubber', 48, axis='x', at=(x, R, z)))
            o.append(lathe([(0, s * .075), (.12, s * .075), (.175, s * .07), (.19, s * .05), (.19, -s * .05)], 'rim', 'eq_wheel_steel', 36, axis='x', at=(x, R, z)))
            o.append(lathe([(0, s * .088), (.06, s * .085), (.075, s * .076)], 'hub', 'eq_chrome', 24, axis='x', at=(x, R, z)))
            for k in range(5):
                a = 2 * PI * k / 5
                o.append(cyl(.012, s * .076, s * .084, 'nut', 'eq_chrome', axis='x', at=(x, R + .1 * math.sin(a), z + .1 * math.cos(a)), seg=8))
    return o


# ------------------------------------------------------------ gym
def treadmill_pro():
    """W 800 x D 1900 x H 1400, console at -z. Ref: row of commercial club treadmills."""
    o = []; D = 1.9; zf, zb = -D / 2, D / 2
    o.append(rbox((.8, .16, 1.62), (0, .13, .13), .04, 'deck_frame', 'eq_graphite'))
    o.append(rbox((.52, .02, 1.48), (0, .215, .14), .008, 'belt', 'eq_belt'))
    for s in (-1, 1):
        o.append(rbox((.12, .03, 1.5), (s * .33, .215, .13), .012, 'side_step', 'eq_plastic_black'))
        for k in range(28): o.append(box((.1, .004, .01), (s * .33, .232, -.58 + k * .052), 'tread_rib', 'eq_trim_black'))
        o.append(rbox((.06, .1, .12), (s * .37, .1, zb - .04), .025, 'end_cap', 'eq_plastic_black'))
        o.append(cyl(.03, .0, .04, 'foot', 'eq_rubber', at=(s * .34, 0, zb - .06)))
    # Motor hood with a sloping front, accent strip.
    hood = prism([(zf, .03), (zf, .22), (zf + .08, .36), (zf + .5, .36), (zf + .55, .3), (zf + .55, .03)], -.4, .4, 'hood', 'eq_plastic_black')
    bevel(hood, .03, 4); o.append(hood)
    o.append(rbox((.62, .012, .015), (0, .3, zf + .065), .005, 'accent', 'eq_accent', rot=(-1.05, 0, 0)))
    # Uprights sweep up and back; handrails run back along the sides.
    for s in (-1, 1):
        up = fillet([(s * .365, .3, zf + .26), (s * .37, .95, zf + .2), (s * .36, 1.2, zf + .33)], .18, 10)
        o.append(tube(up, .036, 'upright', 'eq_graphite', res=4))
        rail = fillet([(s * .36, 1.16, zf + .34), (s * .35, 1.05, zf + .55), (s * .35, 1.03, zf + .95), (s * .33, .98, zf + 1.02)], .08, 8)
        o.append(tube(rail, .021, 'handrail', 'eq_plastic_black', res=4))
        o.append(cyl(.024, 1.0, 1.06, 'hr_cap', 'eq_graphite', at=(s * .335, 0, zf + 1.0)))
    o.append(tube(fillet([(-.3, 1.17, zf + .37), (-.2, 1.1, zf + .45), (.2, 1.1, zf + .45), (.3, 1.17, zf + .37)], .06), .018, 'front_bar', 'eq_plastic_black'))
    # Console: tilted shell, big touchscreen, side bins.
    t = .55
    o.append(rbox((.76, .4, .11), (0, 1.33, zf + .27), .04, 'console', 'eq_plastic_black', rot=(-t, 0, 0)))
    o.append(rbox((.5, .3, .01), (0, 1.345, zf + .32), .006, 'screen', 'eq_screen', rot=(-t, 0, 0)))
    o.append(rbox((.7, .03, .02), (0, 1.13, zf + .4), .008, 'console_accent', 'eq_accent', rot=(-t, 0, 0)))
    for s in (-1, 1): o.append(rbox((.12, .08, .12), (s * .3, 1.16, zf + .43), .02, 'bin', 'eq_plastic_black'))
    return o


def bike_upright():
    """W 600 x D 1200 x H 1200, console at +z. Ref: upright ergometer with a flywheel shroud."""
    o = []
    for z in (-.48, .46):
        o.append(tube(fillet([(-.27, .035, z), (-.2, .06, z), (.2, .06, z), (.27, .035, z)], .05), .025, 'stabiliser', 'eq_graphite'))
        for s in (-1, 1): o.append(rbox((.06, .035, .07), (s * .27, .02, z), .015, 'foot', 'eq_rubber'))
    o.append(tube(fillet([(0, .06, -.48), (0, .12, -.2), (0, .2, .1), (0, .3, .3), (0, .07, .46)], .2, 10), .035, 'spine', 'eq_graphite'))
    # Flywheel shroud: a fat rounded disc either side of the spine.
    for s in (-1, 1):
        o.append(lathe([(0, 0), (.24, 0), (.27, .02), (.28, .05), (.27, .07), (0, .075)], 'shroud', 'eq_plastic_black', 56, axis='x', at=(s * .015, .4, .15)) if s > 0 else
                 lathe([(0, 0), (.24, 0), (.27, -.02), (.28, -.05), (.27, -.07), (0, -.075)], 'shroud', 'eq_plastic_black', 56, axis='x', at=(s * .015, .4, .15)))
        o.append(lathe([(.18, s * .077), (.24, s * .077)], 'shroud_ring', 'eq_silver', 56, axis='x', at=(s * .015, .4, .15)))
    # Cranks and pedals.
    for s in (-1, 1):
        o.append(rbox((.02, .17, .035), (s * .12, .3, -.02), .01, 'crank', 'eq_silver', rot=(.5 * s, 0, 0)))
        pz, py = -.02 - s * .08 * math.sin(.5), .3 - s * .08 * math.cos(.5) - .0
        o.append(rbox((.1, .025, .06), (s * .18, py - .06 * s, pz), .01, 'pedal', 'eq_plastic_black'))
    o.append(cyl(.055, -.09, .09, 'bb', 'eq_graphite', axis='x', at=(0, .3, -.02)))
    # Seat post, saddle; handlebar mast, bull-horn bar, console.
    o.append(tube([(0, .25, -.1), (0, .88, -.33)], .03, 'seat_tube', 'eq_graphite'))
    o.append(rbox((.03, .03, .1), (0, .9, -.33), .01, 'seat_clamp', 'eq_silver'))
    o.append(rbox((.17, .07, .28), (0, .94, -.36), .03, 'saddle', 'eq_upholstery'))
    o.append(rbox((.24, .05, .1), (0, .935, -.45), .025, 'saddle_back', 'eq_upholstery'))
    o.append(tube(fillet([(0, .5, .32), (0, .9, .36), (0, 1.05, .3)], .1), .028, 'mast', 'eq_graphite'))
    o.append(tube(fillet([(-.2, 1.12, .12), (-.21, 1.07, .26), (-.1, 1.05, .32), (.1, 1.05, .32), (.21, 1.07, .26), (.2, 1.12, .12)], .06, 8), .015, 'bars', 'eq_plastic_black'))
    o.append(rbox((.22, .16, .06), (0, 1.12, .34), .025, 'console', 'eq_plastic_black', rot=(-.6, 0, 0)))
    o.append(rbox((.16, .1, .006), (0, 1.13, .37), .004, 'screen', 'eq_screen', rot=(-.6, 0, 0)))
    return o


def dumbbell(x, y, z, kg, o):
    r = .052 + .0028 * kg ** .9 * .6; t = .035 + .0016 * kg
    for s in (-1, 1):
        zc = z + s * (.07 + t / 2)
        o.append(lathe([(0, -t / 2), (r - .012, -t / 2), (r, -t / 2 + .012), (r, t / 2 - .012), (r - .012, t / 2), (0, t / 2)], 'db_head', 'eq_rubber', 28, axis='z', at=(x, y, zc)))
        o.append(cyl(r * .45, s * t / 2, s * (t / 2 + .004), 'db_cap', 'eq_chrome', axis='z', at=(x, y, zc), seg=20))
    o.append(cyl(.0145, z - .075, z + .075, 'db_handle', 'eq_chrome', axis='z', at=(x, y, 0), seg=14))
    return r


def dumbbell_rack():
    """W 1800 x D 600 x H 1000(+bells). Ref: two-tier saddle rack in a club gym."""
    o = []; W = 1.8
    for s in (-1, 1):
        x = s * (W / 2 - .03)
        o.append(rbox((.06, .06, .6), (x, .03, 0), .01, 'foot', 'eq_graphite'))
        o.append(tube([(x, .05, -.2), (x, .82, -.06)], .03, 'leg_b', 'eq_graphite'))
        o.append(tube([(x, .05, .2), (x, .6, .12)], .03, 'leg_f', 'eq_graphite'))
    kgs = [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25]
    for tier, (y, z, ang, pick) in enumerate(((.6, .1, .32, kgs[5:]), (.82, -.08, .32, kgs[:5]))):
        o.append(rbox((W - .04, .035, .26), (0, y, z), .01, 'tray', 'eq_graphite', rot=(ang, 0, 0)))
        o.append(rbox((W - .04, .045, .02), (0, y + .03, z + .12), .008, 'lip', 'eq_graphite', rot=(ang, 0, 0)))
        n = len(pick); step = (W - .2) / n
        for i, kg in enumerate(pick):
            x = -W / 2 + .1 + step * (i + .5)
            dumbbell(x, y + .07, z, kg + tier * 0, o)
            o.append(rbox((.06, .012, .03), (x, y - .025, z + .12), .004, 'tag', 'eq_label', rot=(ang, 0, 0)))
    # Kettlebells on the floor shelf.
    for i, (x, r) in enumerate(((-.55, .085), (-.25, .095), (.08, .105), (.42, .115))):
        o.append(lathe([(0, 0), (r * .7, 0), (r, r * .5), (r * 1.02, r), (r * .85, r * 1.55), (r * .5, r * 1.75), (0, r * 1.78)], 'kb', 'eq_base_black', 32, at=(x, 0, .05)))
        o.append(tube(fillet([(x - r * .6, r * 1.55, .05), (x - r * .65, r * 2.4, .05), (x + r * .65, r * 2.4, .05), (x + r * .6, r * 1.55, .05)], .04), .016, 'kb_handle', 'eq_base_black'))
    return o


def bench_fid():
    """W 500 x D 1300 x H 500, head end at -z. Ref: commercial flat/incline bench."""
    o = []
    o.append(rbox((.075, .075, 1.12), (0, .2, 0), .012, 'spine', 'eq_graphite'))
    o.append(tube([(0, .02, -.52), (0, .2, -.46)], .035, 'rear_post', 'eq_graphite'))
    o.append(tube([(0, .02, .5), (0, .2, .44)], .035, 'front_post', 'eq_graphite'))
    o.append(rbox((.48, .05, .07), (0, .03, -.55), .02, 'rear_foot', 'eq_graphite'))
    o.append(rbox((.36, .05, .07), (0, .03, .53), .02, 'front_foot', 'eq_graphite'))
    for s in (-1, 1): o.append(cyl(.04, s * .18, s * .23, 'wheel', 'eq_rubber', axis='x', at=(0, .05, .6)))
    o.append(rbox((.3, .03, .3), (0, .29, .32), .01, 'seat_plate', 'eq_graphite'))
    o.append(rbox((.33, .085, .36), (0, .35, .32), .035, 'seat_pad', 'eq_upholstery'))
    o.append(rbox((.27, .03, .76), (0, .29, -.18), .01, 'back_plate', 'eq_graphite'))
    o.append(rbox((.3, .085, .8), (0, .35, -.18), .035, 'back_pad', 'eq_upholstery'))
    o.append(tube([(0, .2, .1), (0, .28, .14)], .03, 'pivot', 'eq_graphite'))
    o.append(rbox((.012, .05, .02), (.155, .33, .32), .004, 'stitch', 'eq_accent'))
    return o


# ------------------------------------------------------------ plant room
def genset_canopy():
    """W 2400 x D 1100 x H 1600, service doors on +z. Ref: packaged genset in a sound canopy."""
    o = []; W, D, H = 2.4, 1.1, 1.6; tb = .32
    o.append(rbox((W, tb, D), (0, tb / 2, 0), .02, 'base_tank', 'eq_base_black'))
    o.append(rbox((W + .02, .05, D + .02), (0, tb - .02, 0), .01, 'base_lip', 'eq_base_black'))
    for x in (-.8, 0, .8): o.append(rbox((.3, .03, .012), (x, .17, D / 2 + .003), .005, 'tank_label', 'eq_label'))
    o.append(rbox((W - .04, H - tb, D - .04), (0, tb + (H - tb) / 2, 0), .03, 'canopy', 'eq_canopy'))
    # Three pairs of doors on the long side, flush handles, hinges, the control window.
    dw = (W - .5) / 6; y0, y1 = tb + .08, H - .1
    for i in range(6):
        x = -W / 2 + .25 + dw * (i + .5)
        o.append(rbox((dw - .03, y1 - y0, .018), (x, (y0 + y1) / 2, D / 2 - .01), .008, 'door', 'eq_canopy'))
        hx = x + (dw / 2 - .07) * (1 if i % 2 == 0 else -1)
        o.append(rbox((.03, .12, .02), (hx, (y0 + y1) / 2, D / 2 + .005), .008, 'latch', 'eq_trim_black'))
        for yy in (y0 + .15, y1 - .15): o.append(cyl(.012, D / 2 - .005, D / 2 + .012, 'hinge', 'eq_silver', axis='z', at=(x - (dw / 2 - .025) * (1 if i % 2 == 0 else -1), yy, 0), seg=10))
    o.append(rbox((.32, .22, .01), (-W / 2 + .25 + dw * .5, H - .45, D / 2 + .004), .01, 'panel_window', 'eq_glass_clear'))
    o.append(cyl(.025, D / 2 + .004, D / 2 + .03, 'estop', 'eq_red', axis='z', at=(-W / 2 + .25 + dw * .5, H - .66, 0), seg=16))
    o.append(rbox((.18, .1, .006), (W / 2 - .5, H - .22, D / 2 + .004), .004, 'rating_plate', 'eq_silver'))
    # Intake louvres on the -x end, radiator discharge grille on the +x end.
    for k in range(14): o.append(rbox((.04, .02, D - .2), (-W / 2 - .002, tb + .12 + k * .075, 0), .006, 'louvre', 'eq_louvre', rot=(0, 0, -.5)))
    o.append(rbox((.02, H - tb - .2, D - .16), (W / 2 - .008, tb + (H - tb) / 2, 0), .006, 'rad_frame', 'eq_louvre'))
    for k in range(20): o.append(box((.024, H - tb - .26, .012), (W / 2 + .004, tb + (H - tb) / 2, -D / 2 + .1 + k * (D - .2) / 19), 'rad_fin', 'eq_trim_black'))
    # Roof: lifting eyes, exhaust silencer with rain cap.
    for s in (-1, 1):
        o.append(lathe([(.035, 0), (.05, .0), (.05, .02), (.035, .02)], 'eye_base', 'eq_canopy', 16, at=(s * (W / 2 - .3), H - .005, 0)))
        o.append(tube([(s * (W / 2 - .3) - .04, H + .0, 0), (s * (W / 2 - .3) - .04, H + .07, 0), (s * (W / 2 - .3) + .04, H + .07, 0), (s * (W / 2 - .3) + .04, H, 0)], .012, 'eye', 'eq_silver'))
    o.append(cyl(.12, H - .01, H + .06, 'stack_base', 'eq_louvre', at=(W / 2 - .65, 0, -.18)))
    o.append(cyl(.075, H + .05, H + .38, 'stack', 'eq_galv', at=(W / 2 - .65, 0, -.18)))
    o.append(rbox((.17, .012, .17), (W / 2 - .65, H + .39, -.18), .005, 'rain_cap', 'eq_galv', rot=(.35, 0, 0)))
    return o


def flange(x, y, z, r, axis, o, mat='eq_red'):
    o.append(cyl(r * 1.55, -.012, .012, 'flange', mat, axis=axis, at=(x, y, z), seg=28, chamfer=.003))
    n = 8
    for k in range(n):
        a = 2 * PI * k / n; c, s = math.cos(a) * r * 1.3, math.sin(a) * r * 1.3
        p = {'y': (x + c, y, z + s), 'x': (x, y + c, z + s), 'z': (x + c, y + s, z)}[axis]
        o.append(cyl(.008, -.018, .018, 'bolt', 'eq_galv', axis=axis, at=p, seg=6))


def handwheel(x, y, z, r, axis, o):
    pts = []
    for a in np.linspace(0, 2 * PI, 33):
        c, s = math.cos(a) * r, math.sin(a) * r
        pts.append({'y': (x + c, y, z + s), 'x': (x, y + c, z + s), 'z': (x + c, y + s, z)}[axis])
    o.append(tube(pts[:-1], .009, 'wheel_rim', 'eq_red', cyclic=True))
    for a in (0, PI / 2, PI, 3 * PI / 2):
        c, s = math.cos(a) * r, math.sin(a) * r
        q = {'y': (x + c, y, z + s), 'x': (x, y + c, z + s), 'z': (x + c, y + s, z)}[axis]
        o.append(tube([(x, y, z), q], .006, 'spoke', 'eq_red'))


def gauge(x, y, z, o, face_axis='z', sign=1):
    o.append(tube([(x, y - .1, z), (x, y, z)], .007, 'gauge_stem', 'eq_galv'))
    o.append(cyl(.05, -.015, .015, 'gauge_case', 'eq_silver', axis=face_axis, at=(x, y + .05, z), seg=24, chamfer=.004))
    o.append(cyl(.042, .0, .017 * sign, 'gauge_face', 'eq_gauge', axis=face_axis, at=(x, y + .05, z), seg=24))


def firepump_set():
    """W 1600 x D 800 x H 1200. Ref: fire pump room — red split-case pump, motor, risers, valves."""
    o = []; W, D = 1.6, .8
    o.append(rbox((W, .1, D), (0, .05, 0), .01, 'skid', 'eq_base_black'))
    for s in (-1, 1): o.append(box((W, .1, .02), (0, .05, s * (D / 2 - .01)), 'skid_channel', 'eq_red'))
    # Main pump: electric motor (grey, ribbed) coupled to a red double-suction volute.
    zc = .08
    o.append(cyl(.17, -.72, -.22, 'motor', 'eq_motor_grey', axis='x', at=(0, .33, zc), seg=40, chamfer=.02))
    for k in range(12): o.append(cyl(.178, -.7 + k * .04, -.685 + k * .04, 'motor_fin', 'eq_motor_grey', axis='x', at=(0, .33, zc), seg=40))
    o.append(rbox((.36, .06, .3), (-.47, .13, zc), .01, 'motor_feet', 'eq_motor_grey'))
    o.append(rbox((.14, .12, .1), (-.42, .52, zc), .015, 'terminal_box', 'eq_motor_grey'))
    o.append(cyl(.09, -.22, -.12, 'coupling_guard', 'eq_paint_orange', axis='x', at=(0, .33, zc), seg=24))
    o.append(lathe([(0, -.12), (.2, -.12), (.25, -.05), (.26, .08), (.22, .16), (0, .16)], 'volute', 'eq_red', 40, axis='x', at=(.0, .38, zc)))
    o.append(rbox((.4, .14, .44), (.02, .2, zc), .03, 'pump_base', 'eq_red'))
    o.append(cyl(.05, .16, .3, 'bearing', 'eq_red', axis='x', at=(0, .38, zc), seg=20))
    # Suction from below on the -z side, discharge riser up the +z side to a header.
    for zz, top, nm in ((-.25, .95, 'suction'), (.3, 1.05, 'discharge')):
        o.append(cyl(.075, .3 if nm == 'discharge' else .12, top, nm, 'eq_red', at=(.05, 0, zz), seg=28))
        o.append(tube([(.05, .38, zc), (.05, .38, zz)], .07, nm + '_branch', 'eq_red'))
        flange(.05, .72, zz, .075, 'y', o)
        o.append(rbox((.2, .2, .1), (.05, .62, zz), .02, 'valve_body', 'eq_red'))
        o.append(cyl(.018, .72, .95, 'valve_stem', 'eq_galv', at=(.05, 0, zz), seg=10))
        if nm == 'discharge':
            o.append(rbox((.1, .5, .18), (.05, .95, zz), .02, 'check_valve', 'eq_red', rot=(0, 0, 0)))
            gauge(.2, .88, zz, o)
        handwheel(.05, .96 if nm == 'suction' else 1.18, zz, .1, 'y', o)
    o.append(tube([(.05, 1.05, .3), (.05, 1.12, .3), (W / 2 - .02, 1.12, .3)], .07, 'header', 'eq_red'))
    o.append(tube([(.05, .95, -.25), (.05, 1.0, -.25), (-W / 2 + .02, 1.0, -.25)], .075, 'suction_header', 'eq_red'))
    # Jockey pump: small vertical multistage on the +x end.
    o.append(cyl(.07, .1, .55, 'jockey', 'eq_silver', at=(.6, 0, -.15), seg=24, chamfer=.01))
    o.append(cyl(.085, .55, .78, 'jockey_motor', 'eq_motor_grey', at=(.6, 0, -.15), seg=24, chamfer=.015))
    o.append(tube([(.6, .2, -.15), (.6, .2, .3), (.6, 1.12, .3)], .025, 'jockey_pipe', 'eq_red'))
    o.append(cyl(.2, .0, .7, 'tank_pressure', 'eq_red', at=(-.55, .1, -.2), seg=32, chamfer=.08))
    gauge(-.55, .9, -.2, o)
    return o


def wastewater_tank():
    """D 1600 x H 1800. Ref: FRP process tank — domed top, ribs, manway, nozzles, ladder."""
    o = []; R, H = .78, 1.8
    o.append(lathe([(0, 0), (R + .04, 0), (R + .04, .06), (R, .08), (R, H - .2), (R * .92, H - .1), (R * .7, H - .04), (R * .4, H), (0, H + .01)], 'shell', 'eq_frp', 64))
    for k in range(5):
        y = .25 + k * (H - .5) / 4
        o.append(lathe([(R, y - .03), (R + .022, y - .02), (R + .022, y + .02), (R, y + .03)], 'rib', 'eq_frp', 64))
    o.append(cyl(.25, H - .03, H + .06, 'manway', 'eq_frp', at=(.15, 0, 0), seg=40, chamfer=.01))
    o.append(cyl(.27, H + .06, H + .09, 'manway_lid', 'eq_frp', at=(.15, 0, 0), seg=40, chamfer=.008))
    for k in range(10):
        a = 2 * PI * k / 10
        o.append(cyl(.01, H + .09, H + .11, 'lid_bolt', 'eq_galv', at=(.15 + .24 * math.cos(a), 0, .24 * math.sin(a)), seg=6))
    o.append(tube(fillet([(-.35, H - .03, .1), (-.35, H + .3, .1), (-.35, H + .38, .18), (-.35, H + .3, .26)], .06), .03, 'vent', 'eq_galv'))
    for a, y, r in ((.5, H * .8, .06), (2.7, H * .22, .075), (-.9, H * .5, .045)):
        x, z = math.cos(a), math.sin(a)
        o.append(tube([(x * (R - .02), y, z * (R - .02)), (x * (R + .25), y, z * (R + .25))], r, 'nozzle', 'eq_frp'))
        flange(x * (R + .25), y, z * (R + .25), r, 'x' if abs(x) > abs(z) else 'z', o, 'eq_frp')
    # Cage ladder on the -z side.
    for s in (-1, 1): o.append(tube([(s * .2, 0, -R - .12), (s * .2, H + .35, -R - .12)], .016, 'stile', 'eq_galv'))
    for k in range(9): o.append(tube([(-.2, .2 + k * .2, -R - .12), (.2, .2 + k * .2, -R - .12)], .012, 'rung', 'eq_galv'))
    for k in range(4): o.append(tube([(0, .4 + k * .45, -R - .02), (0, .4 + k * .45, -R - .12)], .012, 'stay', 'eq_galv'))
    o.append(rbox((.3, .14, .01), (0, 1.2, R + .003), .005, 'label', 'eq_label'))
    return o


# ------------------------------------------------------------ refrigeration
def reach_in(W, H, D, cols, rows):
    o = []
    o.append(rbox((W, H - .14, D - .03), (0, .14 + (H - .14) / 2, -.015), .012, 'cabinet', 'eq_steel'))
    for s in (-1, 1):
        for t in (-1, 1): o.append(cyl(.022, 0, .14, 'leg', 'eq_steel', at=(s * (W / 2 - .06), 0, t * (D / 2 - .08)), seg=16))
    o.append(rbox((W - .04, .1, .02), (0, .08, D / 2 - .04), .005, 'kick', 'eq_steel'))
    top = H - .2; dh = (top - .17) / rows; dw = W / cols
    for r in range(rows):
        for c in range(cols):
            x = -W / 2 + (c + .5) * dw; y = .17 + (r + .5) * dh
            o.append(rbox((dw - .012, dh - .012, .05), (x, y, D / 2 - .01), .008, 'door', 'eq_steel'))
            o.append(rbox((dw - .03, dh - .03, .006), (x, y, D / 2 - .036), .003, 'gasket', 'eq_trim_black'))
            hx = x + (dw / 2 - .05) * (1 if c == 0 else -1) * (1 if cols > 1 else 1)
            o.append(rbox((.03, min(.4, dh * .55), .035), (hx, y + (dh * .2 if r == 0 and rows > 1 else 0), D / 2 + .028), .012, 'handle', 'eq_chrome'))
            o.append(rbox((.04, .02, .02), (hx, y + (dh * .2 if r == 0 and rows > 1 else 0) + min(.4, dh * .55) / 2 - .02, D / 2 + .01), .006, 'handle_post', 'eq_chrome'))
    # Top grille and controller.
    o.append(rbox((W - .02, .17, .03), (0, H - .095, D / 2 - .02), .01, 'grille_frame', 'eq_steel'))
    for k in range(int((W - .3) / .03)): o.append(box((.012, .1, .012), (-W / 2 + .05 + k * .03, H - .1, D / 2 - .002), 'grille_slot', 'eq_trim_black'))
    o.append(rbox((.12, .055, .012), (W / 2 - .12, H - .1, D / 2 + .002), .006, 'display', 'eq_screen'))
    o.append(rbox((.1, .03, .004), (-W / 2 + .14, H - .27, D / 2 + .02), .003, 'badge', 'eq_label'))
    return o


def fridge_reach2(): return reach_in(.7, 2.0, .7, 1, 2)
def fridge_reach4(): return reach_in(1.2, 2.0, .7, 2, 2)
def fridge_single(): return reach_in(.8, 1.4, .7, 1, 1)


def fridge_french():
    """W 900 x D 700 x H 2000 domestic French-door fridge, stainless, bar handles, freezer drawer."""
    o = []; W, H, D = .9, 2.0, .7
    o.append(rbox((W, H - .03, D - .05), (0, .015 + (H - .03) / 2, -.025), .015, 'cabinet', 'eq_steel'))
    o.append(rbox((W - .03, .03, D - .1), (0, .015, -.03), .005, 'plinth', 'eq_trim_black'))
    yb = .72
    for s in (-1, 1):
        o.append(rbox((W / 2 - .008, H - yb - .02, .06), (s * W / 4, yb + (H - yb) / 2, D / 2 - .02), .012, 'door', 'eq_steel'))
        o.append(tube([(-s * .02, yb + .35, D / 2 + .05), (-s * .02, H - .25, D / 2 + .05)], .013, 'bar', 'eq_chrome'))
        for yy in (yb + .35, H - .25): o.append(tube([(-s * .02, yy, D / 2 + .01), (-s * .02, yy, D / 2 + .05)], .01, 'bar_post', 'eq_chrome'))
    o.append(rbox((W - .01, yb - .06, .06), (0, .04 + (yb - .06) / 2, D / 2 - .02), .012, 'drawer', 'eq_steel'))
    o.append(tube([(-.3, yb - .1, D / 2 + .05), (.3, yb - .1, D / 2 + .05)], .013, 'drawer_bar', 'eq_chrome'))
    for x in (-.3, .3): o.append(tube([(x, yb - .1, D / 2 + .01), (x, yb - .1, D / 2 + .05)], .01, 'bar_post', 'eq_chrome'))
    o.append(rbox((.16, .3, .012), (-.22, 1.35, D / 2 + .012), .01, 'dispenser', 'eq_plastic_black'))
    o.append(rbox((.12, .05, .004), (-.22, 1.44, D / 2 + .02), .003, 'disp_screen', 'eq_screen'))
    return o


def fridge_wine():
    """W 600 x D 600 x H 1800 wine cooler: black cabinet, framed glass door, lit beech racks."""
    o = []; W, H, D = .6, 1.8, .6
    o.append(rbox((W, H, D - .04), (0, H / 2, -.02), .01, 'cabinet', 'eq_plastic_black'))
    o.append(rbox((W - .01, H - .02, .045), (0, H / 2, D / 2 - .02), .01, 'door_frame', 'eq_trim_black'))
    o.append(rbox((W - .1, H - .2, .006), (0, H / 2 + .02, D / 2 + .004), .004, 'door_glass', 'eq_glass_clear'))
    o.append(rbox((.02, .9, .03), (W / 2 - .05, H / 2 + .1, D / 2 + .03), .008, 'handle', 'eq_steel'))
    o.append(rbox((W - .12, .015, .015), (0, H - .12, D / 2 - .06), .006, 'led', 'eq_led_amber'))
    o.append(rbox((W - .1, .09, .02), (0, .05, D / 2 - .02), .005, 'vent', 'eq_trim_black'))
    mats = ['eq_bottle_green', 'eq_bottle_red', 'eq_bottle_green', 'eq_bottle_gold', 'eq_bottle_red']
    for r in range(10):
        y = .18 + r * .145
        o.append(rbox((W - .1, .018, D - .14), (0, y, 0), .004, 'shelf', 'eq_wine_shelf'))
        o.append(rbox((W - .1, .035, .012), (0, y + .008, D / 2 - .08), .004, 'shelf_front', 'eq_wine_shelf'))
        for i in range(5):
            x = -W / 2 + .1 + i * (W - .2) / 4
            o.append(lathe([(0, -.2), (.036, -.2), (.037, .02), (.016, .07), (.014, .12), (0, .125)], 'bottle', mats[(i + r) % 5], 16, axis='z', at=(x, y + .05, 0)))
    return o


PIECES = {f.__name__: f for f in (van_ec, treadmill_pro, bike_upright, dumbbell_rack, bench_fid, genset_canopy, firepump_set,
                                   wastewater_tank, fridge_reach2, fridge_reach4, fridge_single, fridge_french, fridge_wine)}


# ------------------------------------------------------------ build / export / preview
def preview(path, objs):
    sc = bpy.context.scene
    pts = [ob.matrix_world @ Vector(c) for ob in objs for c in ob.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2; size = (hi - lo).length
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))); sc.camera = cam
    cam.data.lens = 50; d = Vector((.85, -1.2, .6)).normalized() * size * 1.75
    cam.location = centre + d; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .5, .5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    for r_, e in (((50, 0, 35), 3.2), ((65, 0, 200), 1.0)):
        l = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))); l.data.energy = e
        l.rotation_euler = [math.radians(a) for a in r_]
    fl = bpy.data.meshes.new('floor'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6); bm.to_mesh(fl); bm.free()
    floor = link(bpy.data.objects.new('floor', fl))
    fm = bpy.data.materials.new('floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.25, .24, .22, 1); fl.materials.append(fm)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 800; sc.render.resolution_y = 600
    sc.render.filepath = str(path); bpy.ops.render.render(write_still=True)


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    objs = PIECES[name]()
    for ob in objs:
        for p in ob.data.polygons: p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objs: ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    root = link(bpy.data.objects.new(name, None))
    groups = {}
    for ob in objs: groups.setdefault(ob.data.materials[0].name, []).append(ob)
    merged = []
    for m, obs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs: ob.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        if len(obs) > 1: bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active; ob.name = f'{name}_{m}'; ob.parent = root; merged.append(ob)
    glb = OUT / f'{name}.glb'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for ob in merged for p in ob.data.polygons)
    pts = [ob.matrix_world @ Vector(c) for ob in merged for c in ob.bound_box]
    dims = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    print(f'BUILT {name}: {tris} tris, {glb.stat().st_size / 1e6:.2f} MB, W {dims[0]*1000:.0f} D {dims[1]*1000:.0f} H {dims[2]*1000:.0f} mm')
    if PREV: preview(PREV / f'{name}.png', merged)


for n in PIECES:
    if not ONLY or n in ONLY: build(n)
