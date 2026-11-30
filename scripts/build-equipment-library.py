"""SOLAVITA kitchen equipment library — Blender 5.x, no external assets.

Builds one GLB per kitchen item of every drawing revision (src/data/floor3*.json) at its
exact drawing size (w × d × h), so details are never stretched. Run:

  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
      --python scripts/build-equipment-library.py

Conventions (match src/world/EquipmentModels.tsx):
- Authored in "engine" axes: x right, y up, z = front (towards the cook / user).
  glTF export (+Y up) turns Blender -Y into engine +Z, so B() maps engine -> Blender.
- Origin at floor centre of the footprint.
- Moving parts are children of empties named hinge_L / hinge_R (vertical hinge on
  the left / right edge), hinge_B (bottom hinge, drop-down door), hinge_T (top hinge,
  flip-up lid) or drawer (slides out along +z). The app animates them from `open`.
Outputs: public/assets/equipment/<id>-<w>x<d>x<h>.glb (mm), reports/equipment-previews/<same>.png,
src/data/equipment-models.json (manifest: id -> list of sizes).
"""
import bpy, bmesh, json, math, sys, traceback
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
PLANS = [json.loads(p.read_text(encoding='utf-8')) for p in sorted((ROOT / 'src/data').glob('floor3*.json'))]
OUT = ROOT / 'public/assets/equipment'; OUT.mkdir(parents=True, exist_ok=True)
PREV = ROOT / 'reports/equipment-previews'; PREV.mkdir(parents=True, exist_ok=True)
MANIFEST = ROOT / 'src/data/equipment-models.json'
ONLY = set(sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else set()

# ---------------------------------------------------------------- basics
def B(p):
    x, y, z = p
    return Vector((x, -z, y))

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c)

MATS = {}
PALETTE = {
    'steel':   ('#c3c9ca', 1.0, .34), 'steel2': ('#aeb5b7', 1.0, .42), 'polish': ('#dfe3e4', 1.0, .18),
    'inner':   ('#9aa2a4', 1.0, .38), 'dark':   ('#2b3133', .2, .55), 'rubber': ('#1c1f20', 0, .8),
    'glass':   ('#0e1213', .0, .06), 'black':  ('#16191a', .3, .3), 'grill': ('#3a4144', .6, .5),
    'stone':   ('#d6cfc2', 0, .38), 'stone2': ('#bfb6a6', 0, .5), 'oak': ('#9a7048', 0, .62),
    'white':   ('#eceae4', 0, .45), 'plastic': ('#4c5457', 0, .6), 'ring': ('#9aa3a6', .3, .4),
    'gold':    ('#b99a58', .8, .35), 'brass': ('#c9a964', .9, .3),
}
EMIT = {'led_g': '#5fe0a0', 'led_b': '#6fb8ff', 'led_o': '#ffb15a', 'led_r': '#ff6a4d', 'lamp': '#fff1d0'}

def mat(name):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if name in EMIT:
        b.inputs['Base Color'].default_value = (*lin(EMIT[name]), 1)
        b.inputs['Emission Color'].default_value = (*lin(EMIT[name]), 1)
        b.inputs['Emission Strength'].default_value = 3.0
        b.inputs['Roughness'].default_value = .4
    else:
        col, metal, rough = PALETTE[name]
        b.inputs['Base Color'].default_value = (*lin(col), 1)
        b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    # Viewport colour too, so Workbench previews show the palette.
    col = EMIT.get(name) or PALETTE[name][0]
    m.diffuse_color = (*lin(col), 1); m.metallic = 0 if name in EMIT else PALETTE[name][1] * .2; m.roughness = .4 if name in EMIT else PALETTE[name][2]
    MATS[name] = m; return m

def link(ob, parent):
    bpy.context.scene.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent; ob.location = ob.location - parent.location
    return ob

def box(sz, loc, m='steel', bevel=.003, parent=None, name='part'):
    sx, sy, sz_ = sz
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sz_, sy)), verts=bm.verts)
    bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
    ob = bpy.data.objects.new(name, me); ob.location = B(loc)
    bv = min(bevel, sx / 2.2, sy / 2.2, sz_ / 2.2)
    if bv > .0004:
        md = ob.modifiers.new('bevel', 'BEVEL'); md.width = bv; md.segments = 2; md.limit_method = 'ANGLE'; md.use_clamp_overlap = True
    return link(ob, parent)

def cyl(r, depth, loc, m='steel', axis='y', seg=24, r2=None, parent=None, name='cyl', smooth=True):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    if axis == 'z':  # engine front axis = Blender -Y
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'X'))
    elif axis == 'x':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'Y'))
    bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
    if smooth:
        for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    ob = bpy.data.objects.new(name, me); ob.location = B(loc)
    return link(ob, parent)

def ring(R, r, loc, m='ring', parent=None, name='ring'):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=8, location=B(loc))
    ob = bpy.context.active_object; ob.name = name; ob.data.materials.append(mat(m))
    for p in ob.data.polygons: p.use_smooth = True
    if parent is not None:
        ob.parent = parent; ob.location = ob.location - parent.location
    return ob

def sphere(r, loc, scale=(1, 1, 1), m='black', parent=None, name='sphere'):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=r)
    bmesh.ops.scale(bm, vec=Vector((scale[0], scale[2], scale[1])), verts=bm.verts)
    bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); ob.location = B(loc)
    return link(ob, parent)

def empty(name, loc):
    ob = bpy.data.objects.new(name, None); ob.empty_display_size = .05; ob.location = B(loc)
    bpy.context.scene.collection.objects.link(ob); return ob

# ---------------------------------------------------------------- shared parts
LEG_H = .15

def legs(W, D, h=LEG_H, inset=.05, bullet=True):
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (W / 2 - inset), sz * (D / 2 - inset)
            cyl(.021, h - .02, (x, .02 + (h - .02) / 2, z), 'steel2', seg=16)
            if bullet: cyl(.026, .02, (x, .01, z), 'rubber', seg=16, r2=.02)

def worktop(W, D, H, splash=False, thick=.04, m='polish'):
    box((W, thick, D), (0, H - thick / 2, 0), m, bevel=.006, name='worktop')
    box((W - .01, .012, .012), (0, H - thick + .003, D / 2 - .004), 'steel2', bevel=.003, name='nosing')
    if splash: box((W, .1, .018), (0, H + .05, -D / 2 + .009), m, bevel=.004, name='splash')

def body(W, D, H, top=.04, back=.0):
    box((W - .004, H - LEG_H - top, D - .03 - back), (0, LEG_H + (H - LEG_H - top) / 2, -.015 - back / 2), 'steel', bevel=.004, name='carcass')

def handle_v(x, y0, y1, z, parent=None):
    L = y1 - y0
    cyl(.009, L, (x, (y0 + y1) / 2, z + .03), 'polish', parent=parent, name='handle', seg=12)
    for y in (y0 + .02, y1 - .02): cyl(.006, .03, (x, y, z + .015), 'polish', axis='z', parent=parent, name='handle', seg=10)

def handle_h(x0, x1, y, z, parent=None):
    L = x1 - x0
    cyl(.009, L, ((x0 + x1) / 2, y, z + .03), 'polish', axis='x', parent=parent, name='handle', seg=12)
    for x in (x0 + .02, x1 - .02): cyl(.006, .03, (x, y, z + .015), 'polish', axis='z', parent=parent, name='handle', seg=10)

def door(x0, x1, y0, y1, zf, side='L', handle='v', m='steel', glass=False):
    """Front door on a vertical hinge. Gap shadow behind, gasket, pull handle on the free edge."""
    W = x1 - x0; H = y1 - y0
    box((W + .006, H + .006, .006), ((x0 + x1) / 2, (y0 + y1) / 2, zf - .001), 'rubber', bevel=0, name='gap')
    hx = x0 if side == 'L' else x1
    piv = empty('hinge_' + side, (hx, (y0 + y1) / 2, zf))
    box((W - .004, H - .004, .028), ((x0 + x1) / 2, (y0 + y1) / 2, zf + .014), m, bevel=.005, parent=piv, name='door')
    if glass:
        box((W - .09, H - .12, .006), ((x0 + x1) / 2, (y0 + y1) / 2 + .01, zf + .029), 'glass', bevel=.002, parent=piv, name='window')
    fx = x1 - .045 if side == 'L' else x0 + .045
    if handle == 'v': handle_v(fx, y0 + H * .25, y0 + H * .75 if H < .9 else y0 + H * .6, zf + .028, parent=piv)
    elif handle == 'recess': box((.018, H * .5, .012), (fx, (y0 + y1) / 2, zf + .03), 'dark', bevel=.003, parent=piv, name='handle')
    return piv

def drop_door(x0, x1, y0, y1, zf, glass=False):
    W = x1 - x0; H = y1 - y0
    box((W + .006, H + .006, .006), ((x0 + x1) / 2, (y0 + y1) / 2, zf - .001), 'rubber', bevel=0, name='gap')
    piv = empty('hinge_B', ((x0 + x1) / 2, y0, zf))
    box((W - .004, H - .004, .03), ((x0 + x1) / 2, (y0 + y1) / 2, zf + .015), 'steel', bevel=.005, parent=piv, name='door')
    if glass: box((W - .12, H - .14, .006), ((x0 + x1) / 2, (y0 + y1) / 2 - .01, zf + .031), 'glass', bevel=.002, parent=piv, name='window')
    handle_h(x0 + W * .15, x1 - W * .15, y1 - .045, zf + .03, parent=piv)
    return piv

def drawer(x0, x1, y0, y1, zf):
    W = x1 - x0; H = y1 - y0
    box((W + .006, H + .006, .006), ((x0 + x1) / 2, (y0 + y1) / 2, zf - .001), 'rubber', bevel=0, name='gap')
    piv = empty('drawer', ((x0 + x1) / 2, (y0 + y1) / 2, zf))
    box((W - .004, H - .004, .028), ((x0 + x1) / 2, (y0 + y1) / 2, zf + .014), 'steel', bevel=.005, parent=piv, name='drawer')
    handle_h(x0 + W * .2, x1 - W * .2, y1 - .04, zf + .028, parent=piv)
    return piv

def louver(x0, x1, y0, y1, zf):
    box((x1 - x0, y1 - y0, .01), ((x0 + x1) / 2, (y0 + y1) / 2, zf + .002), 'grill', bevel=.002, name='grille')
    n = max(3, int((y1 - y0) / .018))
    for i in range(n):
        y = y0 + (i + .5) * (y1 - y0) / n
        box((x1 - x0 - .02, .006, .012), ((x0 + x1) / 2, y, zf + .009), 'steel2', bevel=0, name='slat')

def display(x, y, zf, led='led_g', w=.09, h=.035):
    box((w + .02, h + .02, .01), (x, y, zf + .004), 'black', bevel=.003, name='display')
    box((w * .6, h * .5, .002), (x - w * .1, y, zf + .010), led, bevel=0, name='digits')
    for i in range(2): cyl(.006, .006, (x + w * .32 + i * .018, y, zf + .010), 'polish', axis='z', seg=10, name='button')

def knob(x, y, zf, r=.022):
    cyl(r, .022, (x, y, zf + .011), 'black', axis='z', seg=20, name='knob')
    box((.004, r * 1.2, .004), (x, y + r * .25, zf + .024), 'white', bevel=0, name='knob_mark')

def fascia(W, H, zf, y0, y1):
    box((W - .01, y1 - y0, .012), (0, (y0 + y1) / 2, zf + .004), 'steel2', bevel=.003, name='fascia')

def bowl(cx, cz, bw, bd, depth, H, top=.04):
    """Sink bowl: open stainless box under a hole in the worktop, drain at the bottom."""
    y0 = H - top - depth
    box((bw, .004, bd), (cx, y0, cz), 'inner', bevel=0, name='bowl')
    for s in (-1, 1):
        box((.004, depth, bd), (cx + s * bw / 2, y0 + depth / 2, cz), 'inner', bevel=0, name='bowl')
        box((bw, depth, .004), (cx, y0 + depth / 2, cz + s * bd / 2), 'inner', bevel=0, name='bowl')
    cyl(.03, .006, (cx, y0 + .004, cz), 'dark', seg=16, name='drain')

def top_with_holes(W, D, H, holes, thick=.04, splash=True):
    """Worktop as a frame around rectangular holes (cx, cz, w, d), so bowls read as real recesses."""
    xs = sorted({-W / 2, W / 2, *[h[0] - h[2] / 2 for h in holes], *[h[0] + h[2] / 2 for h in holes]})
    zs = sorted({-D / 2, D / 2, *[h[1] - h[3] / 2 for h in holes], *[h[1] + h[3] / 2 for h in holes]})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(abs(cx - h[0]) < h[2] / 2 and abs(cz - h[1]) < h[3] / 2 for h in holes): continue
            box((xs[i + 1] - xs[i] + .0005, thick, zs[j + 1] - zs[j] + .0005), (cx, H - thick / 2, cz), 'polish', bevel=0, name='worktop')
    box((W - .01, .012, .012), (0, H - thick + .003, D / 2 - .004), 'steel2', bevel=.003, name='nosing')
    if splash: box((W, .1, .018), (0, H + .05, -D / 2 + .009), 'polish', bevel=.004, name='splash')

def faucet(x, z, H, reach=.18, tall=.32):
    cyl(.022, .03, (x, H + .015, z), 'polish', seg=16, name='faucet')
    cyl(.012, tall, (x, H + tall / 2, z), 'polish', seg=14, name='faucet')
    cyl(.011, reach, (x, H + tall, z + reach / 2), 'polish', axis='z', seg=14, name='faucet')
    cyl(.012, .06, (x, H + tall - .03, z + reach), 'polish', seg=14, name='faucet')
    box((.012, .012, .09), (x + .04, H + .07, z + .02), 'polish', bevel=.003, name='lever')

def open_frame(W, D, H, shelf=True, inset=.04):
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(.019, H - .06, (sx * (W / 2 - inset), (H - .06) / 2 + .02, sz * (D / 2 - inset)), 'steel2', seg=16, name='leg')
            cyl(.024, .02, (sx * (W / 2 - inset), .01, sz * (D / 2 - inset)), 'rubber', seg=16, r2=.018, name='foot')
    if shelf:
        box((W - .04, .025, D - .04), (0, .2, 0), 'steel', bevel=.004, name='undershelf')
    box((W - .06, .06, .02), (0, H - .07, D / 2 - .03), 'steel2', bevel=.003, name='apron')

# ---------------------------------------------------------------- generators
def counter_cabinet(W, D, H, front='door', led=None, louver_strip=True):
    legs(W, D); body(W, D, H); worktop(W, D, H)
    zf = D / 2 - .015
    y0 = .27 if louver_strip else .17
    if louver_strip:
        louver(-W / 2 + .02, W / 2 - .02 - (.16 if led else 0), .165, .255, zf)
        if led: display(W / 2 - .1, .21, zf, led)
    top = H - .06
    if front == 'door':
        door(-W / 2 + .015, W / 2 - .015, y0, top, zf, 'L')
    elif front == 'door+2dr':
        split = -W / 2 + W * .48
        door(-W / 2 + .015, split - .006, y0, top, zf, 'L')
        mid = (y0 + top) / 2
        drawer(split + .006, W / 2 - .015, y0, mid - .004, zf)
        drawer(split + .006, W / 2 - .015, mid + .004, top, zf)

def counter_chiller_1door(W, D, H): counter_cabinet(W, D, H, 'door', 'led_g')
def counter_chiller_1d2dr(W, D, H): counter_cabinet(W, D, H, 'door+2dr', 'led_g')
def counter_freezer_1door(W, D, H): counter_cabinet(W, D, H, 'door', 'led_b')
def storage_counter(W, D, H): counter_cabinet(W, D, H, 'door', None, louver_strip=False)

def neutral_table(W, D, H):
    open_frame(W, D, H - .04); worktop(W, D, H)
    box((W - .1, .02, .005), (0, H + .001, 0), 'steel2', bevel=0, name='seam')

def sink_counter_trash(W, D, H):
    legs(W, D); body(W, D, H)
    bw, bd = W - .12, D - .26; cz = .02
    top_with_holes(W, D, H, [(0, cz, bw, bd)]); bowl(0, cz, bw, bd, .2, H)
    faucet(0, -D / 2 + .07, H, reach=min(.2, bd * .55))
    zf = D / 2 - .015
    drawer(-W / 2 + .015, W / 2 - .015, .17, .52, zf)
    box((W - .03, H - .04 - .56, .012), (0, (.56 + H - .04) / 2, zf + .004), 'steel2', bevel=.003, name='fascia')

def hand_wash_sink(W, D, H):
    # Wall-hung basin with knee valve, drain trap down to the floor and a soap dispenser.
    y0 = H - .27
    box((W, .23, D), (0, y0 + .115, 0), 'steel', bevel=.006, name='basin_body')
    top_with_holes(W, D, H, [(0, .03, W - .09, D - .12)], thick=.03, splash=False)
    bowl(0, .03, W - .09, D - .12, .14, H, top=.03)
    box((W, .25, .018), (0, H + .125, -D / 2 + .009), 'polish', bevel=.004, name='splash')
    faucet(0, -D / 2 + .05, H, reach=.12, tall=.22)
    box((.12, .12, .012), (0, y0 - .14, D / 2 - .05), 'polish', bevel=.004, name='knee_valve')
    cyl(.018, y0 - .02, (0, (y0 - .02) / 2, -D / 2 + .08), 'steel2', seg=12, name='trap')
    box((.08, .14, .06), (W / 2 - .06, H + .2, -D / 2 + .04), 'white', bevel=.01, name='soap')

def prep_sink_double(W, D, H):
    open_frame(W, D, H - .04)
    n = 2; bw = (W - .1 * (n + 1)) / n; bd = D - .24; cz = .02
    holes = [(-W / 2 + .1 * (i + 1) + bw * (i + .5), cz, bw, bd) for i in range(n)]
    top_with_holes(W, D, H, holes)
    for h in holes: bowl(h[0], cz, bw, bd, .26, H); faucet(h[0], -D / 2 + .07, H, reach=.22)

def prerinse_sink(W, D, H):
    open_frame(W, D, H - .04)
    bw, bd = W - .16, D - .22
    top_with_holes(W, D, H, [(0, .03, bw, bd)]); bowl(0, .03, bw, bd, .24, H)
    # Pre-rinse unit: riser, spring, spray head on a hook, wall bracket.
    x, z = W / 2 - .1, -D / 2 + .06
    cyl(.016, 1.0, (x, H + .5, z), 'polish', seg=14, name='riser')
    cyl(.022, .05, (x, H + .02, z), 'polish', seg=14, name='mixer')
    box((.12, .03, .03), (x, H + .1, z + .02), 'polish', bevel=.005, name='mixer')
    for i in range(14): ring(.032, .004, (x, H + .72 + i * .018, z + .0), 'polish', name='spring')
    cyl(.012, .25, (x, H + .64, z + .12), 'polish', axis='z', name='hose')
    cyl(.028, .12, (x, H + .45, z + .23), 'dark', seg=16, name='spray_head')
    box((.04, .06, .06), (x, H + .95, z - .03), 'steel2', bevel=.004, name='bracket')

def soiled_dish_table(W, D, H):
    open_frame(W, D, H - .04)
    hole = (-W / 2 + .22, .03, .26, .26)
    top_with_holes(W, D, H, [hole])
    bowl(hole[0], hole[1], hole[2], hole[3], .2, H)
    ring(.1, .006, (hole[0], H + .001, hole[1]), 'steel2', name='scrap_ring')
    for s in (-1, 1): box((.02, .06, D), (s * (W / 2 - .01), H + .03, 0), 'polish', bevel=.004, name='rim')
    box((W, .06, .02), (0, H + .03, D / 2 - .01), 'polish', bevel=.004, name='rim')
    for i in range(6): box((W * .55, .004, .012), (W * .14, H + .003, -D / 2 + .1 + i * .06), 'steel2', bevel=0, name='groove')

def dishwasher_hood_type(W, D, H):
    legs(W, D)
    base_top = .85
    box((W - .004, base_top - LEG_H, D - .03), (0, LEG_H + (base_top - LEG_H) / 2, -.015), 'steel', bevel=.004, name='tank')
    zf = D / 2 - .015
    fascia(W, H, zf, .17, .8)
    display(-W * .2, .74, zf + .012, 'led_g', w=.12)
    for i, led in enumerate(('led_g', 'led_o')): cyl(.008, .006, (W * .18 + i * .04, .74, zf + .02), led, axis='z', seg=10, name='lamp')
    # Lifting hood: front panel, side panels, top, and the lift bar.
    hb, ht = base_top + .01, H
    box((W, ht - hb, .02), (0, (hb + ht) / 2, D / 2 - .03), 'steel', bevel=.006, name='hood')
    for s in (-1, 1): box((.02, ht - hb, D - .04), (s * (W / 2 - .01), (hb + ht) / 2, 0), 'steel', bevel=.004, name='hood')
    box((W, .02, D - .04), (0, ht - .01, 0), 'steel', bevel=.004, name='hood')
    box((W - .1, .1, .01), (0, ht - .2, D / 2 - .018), 'steel2', bevel=.003, name='hood_label')
    handle_h(-W / 2 + .05, W / 2 - .05, hb + .13, D / 2 - .02)
    for s in (-1, 1): box((.03, .5, .03), (s * (W / 2 + .02), hb + .25, D / 2 - .1), 'steel2', bevel=.004, name='lift_arm')

def under_counter_washer(W, D, H):
    legs(W, D, h=.1); box((W - .004, H - .1 - .005, D - .03), (0, .1 + (H - .105) / 2, -.015), 'steel', bevel=.005, name='carcass')
    box((W, .01, D), (0, H - .005, 0), 'steel2', bevel=.003, name='lid')
    zf = D / 2 - .015
    fascia(W, H, zf, H - .12, H - .02)
    display(-W * .18, H - .07, zf + .012, 'led_b', w=.1)
    knob(W * .3, H - .07, zf + .012, r=.018)
    drop_door(-W / 2 + .015, W / 2 - .015, .14, H - .13, zf, glass=False)

def combi_oven_compact(W, D, H):
    stand_h = H - .62
    open_frame(W, D, stand_h, shelf=True)
    box((W, .03, D), (0, stand_h - .015, 0), 'steel', bevel=.004, name='stand_top')
    for i in range(5):  # tray runners
        for s in (-1, 1): box((.012, .012, D - .1), (s * (W / 2 - .06), .28 + i * .07, 0), 'steel2', bevel=0, name='runner')
    y0, y1 = stand_h, H
    box((W - .004, y1 - y0, D - .03), (0, (y0 + y1) / 2, -.015), 'steel', bevel=.008, name='oven')
    zf = D / 2 - .015
    panel = .17
    door(-W / 2 + .015, W / 2 - panel - .01, y0 + .03, y1 - .03, zf, 'L', handle='v', m='steel', glass=True)
    box((panel, y1 - y0 - .06, .014), (W / 2 - panel / 2 - .01, (y0 + y1) / 2, zf + .005), 'black', bevel=.004, name='controls')
    display(W / 2 - panel / 2 - .01, y1 - .1, zf + .012, 'led_o', w=.11, h=.05)
    knob(W / 2 - panel / 2 - .01, y1 - .27, zf + .012, r=.04)
    for i in range(3): cyl(.011, .006, (W / 2 - panel / 2 - .055 + i * .045, y1 - .38, zf + .012), 'polish', axis='z', seg=12, name='button')
    for i in range(6): box((.08, .006, .012), (-W / 4 + (i % 3) * .1, y1 + .003, -D / 4 + (i // 3) * .05), 'grill', bevel=0, name='vent')

def chiller_2_door(W, D, H):
    legs(W, D, h=.12, inset=.07)
    box((W - .004, H - .12, D - .02), (0, .12 + (H - .12) / 2, -.01), 'steel', bevel=.008, name='carcass')
    zf = D / 2 - .01
    head = .2
    box((W - .02, head - .03, .012), (0, H - head / 2, zf + .004), 'steel2', bevel=.004, name='header')
    louver(-W / 2 + .05, W * .1, H - head + .03, H - .03, zf + .006)
    display(W / 2 - .18, H - head / 2, zf + .014, 'led_g', w=.12)
    door(-W / 2 + .012, -.004, .14, H - head - .015, zf, 'L')
    door(.004, W / 2 - .012, .14, H - head - .015, zf, 'R')
    box((W - .02, .05, .01), (0, .095, zf + .002), 'grill', bevel=.002, name='kick')

def vented_shelf_4tier(W, D, H):
    for sx in (-1, 1):
        for sz in (-1, 1):
            cyl(.013, H - .02, (sx * (W / 2 - .02), (H - .02) / 2 + .02, sz * (D / 2 - .02)), 'polish', seg=12, name='post')
            cyl(.018, .02, (sx * (W / 2 - .02), .01, sz * (D / 2 - .02)), 'rubber', seg=12, name='foot')
    for lv in range(4):
        y = .15 + lv * (H - .25) / 3
        for s in (-1, 1):
            box((W - .03, .03, .008), (0, y, s * (D / 2 - .025)), 'steel', bevel=.002, name='rail')
            box((.008, .03, D - .05), (s * (W / 2 - .02), y, 0), 'steel', bevel=.002, name='rail')
        n = int((W - .06) / .045)
        for i in range(n):
            box((.012, .006, D - .06), (-W / 2 + .04 + i * (W - .08) / (n - 1), y + .012, 0), 'steel2', bevel=0, name='slat')
        # Stock on the shelf: plate stacks, gastronorm pans, a lidded tub (varies by level).
        top = y + .015
        if lv == 3: continue
        slots = int(W / .3)
        for k in range(slots):
            cx = -W / 2 + .15 + k * (W - .3) / max(1, slots - 1)
            kind = (lv + k) % 3
            if kind == 0:
                for j in range(9 - lv * 2): cyl(.12, .014, (cx, top + .007 + j * .016, 0), 'white', seg=28, name='plate')
            elif kind == 1:
                for j in range(2): box((.26, .065, .16), (cx, top + .033 + j * .068, 0), 'polish', bevel=.006, name='gn_pan')
            else:
                box((.22, .2, .3), (cx, top + .1, 0), 'white', bevel=.015, name='tub'); box((.23, .02, .31), (cx, top + .205, 0), 'plastic', bevel=.006, name='tub_lid')

def cook_base(W, D, H, front='doors'):
    legs(W, D); body(W, D, H, top=.05)
    zf = D / 2 - .015
    fascia(W, H, zf, H - .17, H - .05)
    if front == 'doors' and W > .6:
        door(-W / 2 + .015, -.004, .17, H - .19, zf, 'L'); door(.004, W / 2 - .015, .17, H - .19, zf, 'R')
    elif front == 'doors':
        door(-W / 2 + .015, W / 2 - .015, .17, H - .19, zf, 'L')
    elif front == 'oven':
        drop_door(-W / 2 + .015, W / 2 - .015, .17, H - .19, zf, glass=True)
    box((W, .05, D), (0, H - .025, 0), 'steel', bevel=.006, name='cook_top')
    return zf

def induction_cooktop_4(W, D, H):
    zf = cook_base(W, D, H)
    gw, gd = W - .07, D - .14
    box((gw, .008, gd), (0, H + .004, .01), 'glass', bevel=.003, name='glass')
    for ix in (-1, 1):
        for iz in (-1, 1):
            p = (ix * gw / 4, H + .0085, .01 + iz * gd / 4)
            ring(.095, .0035, p, 'ring', name='zone'); ring(.05, .0025, p, 'ring', name='zone')
    for i in range(4): knob(-W * .33 + i * W * .22, H - .11, zf + .012)
    box((W, .04, .02), (0, H + .02, -D / 2 + .01), 'steel', bevel=.004, name='upstand')

def induction_frytop_oven(W, D, H):
    zf = cook_base(W, D, H, front='oven')
    pw, pd = W - .08, D - .2
    box((pw, .012, pd), (0, H + .006, .0), 'black', bevel=.003, name='griddle')
    box((pw * .55, .012, pd * .9), (-pw * .2, H + .007, 0), 'grill', bevel=.002, name='griddle_ribbed')
    box((pw, .01, .03), (0, H + .004, pd / 2 + .03), 'dark', bevel=.002, name='grease_channel')
    for s in (-1, 1): box((.012, .1, pd + .04), (s * (pw / 2 + .006), H + .05, -.01), 'polish', bevel=.003, name='guard')
    box((pw + .024, .1, .012), (0, H + .05, -pd / 2 - .02), 'polish', bevel=.003, name='guard')
    knob(-W * .2, H - .11, zf + .012); knob(W * .2, H - .11, zf + .012)
    cyl(.008, .006, (0, H - .11, zf + .02), 'led_o', axis='z', seg=10, name='lamp')

def electric_fryer_single(W, D, H):
    zf = cook_base(W, D, H)
    vw, vd = W - .1, D - .3
    box((vw, .004, vd), (0, H - .05, .02), 'black', bevel=0, name='oil')
    for s in (-1, 1): box((.006, .06, vd), (s * vw / 2, H - .02, .02), 'inner', bevel=0, name='vat')
    for s in (-1, 1): box((vw, .06, .006), (0, H - .02, .02 + s * vd / 2), 'inner', bevel=0, name='vat')
    # Basket resting in the oil with its handle hooked on the backsplash.
    for i in range(5): box((vw - .04, .004, .004), (0, H - .03, .02 - vd / 2 + .03 + i * (vd - .06) / 4), 'steel2', bevel=0, name='basket')
    cyl(.008, .28, (0, H + .06, -.06), 'polish', axis='z', seg=10, name='basket_handle')
    box((.05, .04, .05), (0, H + .03, .13), 'black', bevel=.008, name='basket_grip')
    box((W, .25, .02), (0, H + .125, -D / 2 + .01), 'steel', bevel=.005, name='flue')
    for i in range(4): box((W - .08, .006, .012), (0, H + .19 - i * .03, -D / 2 + .022), 'grill', bevel=0, name='flue_slot')
    knob(0, H - .11, zf + .012)
    for i, led in enumerate(('led_g', 'led_o')): cyl(.007, .006, (W / 2 - .06, H - .09 - i * .03, zf + .02), led, axis='z', seg=10, name='lamp')

def induction_wok(W, D, H):
    zf = cook_base(W, D, H)
    box((W - .06, .008, D - .12), (0, H + .004, .01), 'glass', bevel=.003, name='glass')
    sphere(.2, (0, H - .05, .02), scale=(1, .36, 1), m='black', name='wok_bowl')
    ring(.205, .012, (0, H + .006, .02), 'polish', name='wok_rim')
    # A wok sitting in the well.
    sphere(.17, (0, H + .06, .02), scale=(1, .3, 1), m='dark', name='wok')
    ring(.175, .008, (0, H + .11, .02), 'steel2', name='wok_lip')
    cyl(.012, .26, (.3, H + .12, .02), 'oak', axis='x', seg=10, name='wok_handle')
    knob(-W * .22, H - .11, zf + .012, r=.03); display(W * .2, H - .11, zf + .012, 'led_r', w=.08)

def exhaust_hood(W, D, H):
    # Canopy hood: box body, sloped front skirt, baffle filters and light strips underneath.
    box((W, H * .6, D), (0, H * .7, 0), 'steel', bevel=.008, name='canopy')
    box((W, H * .45, .02), (0, H * .25, D / 2 - .01), 'steel', bevel=.006, name='skirt')
    for s in (-1, 1): box((.02, H * .45, D), (s * (W / 2 - .01), H * .25, 0), 'steel', bevel=.006, name='skirt')
    n = int(W / .5)
    for i in range(n): box((.48, .006, D * .45), (-W / 2 + .25 + i * W / n, H * .42, -D * .15), 'grill', bevel=.002, name='baffle')
    box((W - .2, .01, .04), (0, H * .41, D * .3), 'lamp', bevel=0, name='light')
    box((.4, .5, .4), (0, H + .25, -D * .1), 'steel2', bevel=.006, name='duct')

def stone_pass_counter(W, D, H):
    # Pass: stone top, oak-slatted guest face, stainless cook face with heated shelf.
    box((W, .05, D + .04), (0, H - .025, 0), 'stone', bevel=.008, name='stone_top')
    box((W - .02, H - .05 - .1, D - .04), (0, .1 + (H - .15) / 2, 0), 'steel', bevel=.004, name='body')
    box((W - .04, .1, D - .1), (0, .05, 0), 'rubber', bevel=0, name='plinth')
    n = int(W / .06)
    for i in range(n):
        box((.04, H - .17, .02), (-W / 2 + .04 + i * (W - .08) / (n - 1), .1 + (H - .17) / 2, D / 2 - .005), 'oak', bevel=.004, name='slat')
    box((W - .04, .02, .2), (0, H * .55, -D / 2 - .05), 'polish', bevel=.004, name='heated_shelf')
    for x in (-W / 3, 0, W / 3): box((.03, .2, .03), (x, H * .45, -D / 2 + .01), 'steel2', bevel=.004, name='bracket')

def waste_bin_90l(W, D, H):
    box((W, H - .05, D), (0, (H - .05) / 2 + .01, 0), 'plastic', bevel=.04, name='bin')
    box((W + .01, .05, D + .01), (0, H - .025, 0), 'dark', bevel=.02, name='lid')
    box((.16, .025, .06), (0, .03, D / 2 + .03), 'dark', bevel=.008, name='pedal')
    box((W * .6, .02, .012), (0, H - .09, D / 2 + .004), 'dark', bevel=.004, name='rim')

def freezer_2_door(W, D, H):
    chiller_2_door(W, D, H)
    zf = D / 2 - .01
    display(W / 2 - .18, H - .1, zf + .016, 'led_b', w=.12)
    box((.12, .03, .004), (-W / 2 + .14, H - .1, zf + .016), 'led_b', bevel=0, name='label')

def clean_landing_table(W, D, H):
    # Landing table beside the dishwasher: open frame, raised rim, rack rails, splash.
    open_frame(W, D, H - .04); worktop(W, D, H, splash=True)
    for s in (-1, 1): box((.02, .05, D - .06), (s * (W / 2 - .03), H + .025, 0), 'polish', bevel=.003, name='rim')
    for i in range(5): box((.012, .012, D - .12), (-W / 2 + .1 + i * (W - .2) / 4, H + .006, 0), 'steel2', bevel=0, name='rail')
    box((W - .08, .05, D - .14), (0, H + .04, .02), 'plastic', bevel=.006, name='rack')

def coffee_machine(W, D, H):
    # Two-group espresso machine: body, cup warmer, group heads with portafilters, drip tray, steam wands.
    box((W, H * .78, D * .8), (0, H * .39 + .02, -D * .08), 'polish', bevel=.02, name='body')
    box((W - .02, .02, D * .7), (0, H * .8, -D * .08), 'grill', bevel=.004, name='cup_warmer')
    box((W - .04, .03, D * .3), (0, .03, D * .3), 'grill', bevel=.004, name='drip_tray')
    for x in (-W * .22, W * .22):
        cyl(.04, .05, (x, H * .5, D * .28), 'polish', seg=20, name='group')
        cyl(.012, .14, (x, H * .44, D * .38), 'black', axis='z', seg=10, name='portafilter')
        cyl(.012, .006, (x, H * .66, D * .33), 'led_o', axis='z', seg=10, name='lamp')
    for x in (-W * .46, W * .46): cyl(.006, .16, (x, H * .42, D * .3), 'polish', seg=8, name='steam_wand')
    box((W * .5, .05, .01), (0, H * .7, D * .32), 'black', bevel=.002, name='panel')
    for i in range(4): cyl(.03, .05, (-W * .3 + i * W * .2, H + .025, -D * .1), 'white', seg=16, name='cup')

def coffee_grinder(W, D, H):
    box((W, H * .55, D * .8), (0, H * .275, -D * .05), 'black', bevel=.015, name='body')
    cyl(W * .45, H * .45, (0, H * .55 + H * .225, -D * .05), 'glass', r2=W * .3, seg=20, name='hopper')
    box((W * .5, .02, D * .3), (0, .06, D * .32), 'polish', bevel=.004, name='fork')
    box((W * .3, .06, .02), (0, H * .35, D * .36), 'polish', bevel=.004, name='spout')

def ice_maker_bin(W, D, H):
    legs(W, D, h=.12)
    split = 1.0
    box((W - .004, split - .12, D - .03), (0, .12 + (split - .12) / 2, -.015), 'steel', bevel=.008, name='bin')
    zf = D / 2 - .015
    # Flip-up bin door (top hinge) with a horizontal pull.
    y0, y1 = split - .42, split - .06
    box((W - .1 + .006, y1 - y0 + .006, .006), (0, (y0 + y1) / 2, zf - .001), 'rubber', bevel=0, name='gap')
    piv = empty('hinge_T', (0, y1, zf))
    box((W - .1, y1 - y0, .025), (0, (y0 + y1) / 2, zf + .012), 'steel', bevel=.005, parent=piv, name='door')
    handle_h(-W * .25, W * .25, y0 + .05, zf + .025, parent=piv)
    box((W - .004, H - split, D - .05), (0, split + (H - split) / 2, -.025), 'steel', bevel=.008, name='head')
    louver(-W / 2 + .04, W / 2 - .04, split + .08, H - .2, zf - .01)
    display(0, H - .1, zf - .01, 'led_b', w=.1)

GEN = {k: v for k, v in globals().items() if callable(v) and k in {
    'counter_chiller_1door', 'counter_chiller_1d2dr', 'counter_freezer_1door', 'storage_counter', 'neutral_table',
    'sink_counter_trash', 'hand_wash_sink', 'prep_sink_double', 'prerinse_sink', 'soiled_dish_table',
    'dishwasher_hood_type', 'under_counter_washer', 'combi_oven_compact', 'chiller_2_door', 'vented_shelf_4tier',
    'induction_cooktop_4', 'induction_frytop_oven', 'electric_fryer_single', 'induction_wok', 'exhaust_hood',
    'stone_pass_counter', 'waste_bin_90l', 'ice_maker_bin', 'freezer_2_door', 'clean_landing_table',
    'coffee_machine', 'coffee_grinder'}}

# ---------------------------------------------------------------- preview + export
def preview(path, W, D, H):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.display.shading.show_shadows = True; sc.display.shading.show_cavity = True; sc.display.shading.cavity_type = 'BOTH'
    sc.render.resolution_x = sc.render.resolution_y = 360; sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new('w')
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co)
    size = max(W, D, H)
    target = Vector((0, 0, H * .5))
    co.location = Vector((size * 1.15, -size * 1.6, H * .5 + size * .9))
    co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = 40; sc.camera = co
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)

def build(item):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    W, D, H = item['w'], item['d'], item['h']
    GEN[item['catalogKey']](W, D, H)
    glb = OUT / f"{stem(item)}.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', export_apply=True, export_yup=True,
                              use_selection=False, export_cameras=False, export_lights=False)
    try: preview(PREV / f"{stem(item)}.png", W, D, H)
    except Exception as e: print('preview failed', item['id'], e)
    return glb

def stem(it):
    return f"{it['id']}-{round(it['w'] * 1000)}x{round(it['d'] * 1000)}x{round(it['h'] * 1000)}"

def main():
    old = json.loads(MANIFEST.read_text(encoding='utf-8')) if MANIFEST.exists() and ONLY else {}
    manifest = {k: v for k, v in old.items() if isinstance(v, list)}
    done = 0; seen = set()
    for it in (i for plan in PLANS for i in plan['items']):
        key = (it['id'], it['catalogKey'], it['w'], it['d'], it['h'])
        if it['catalogKey'] not in GEN or key in seen or (ONLY and it['id'] not in ONLY): continue
        seen.add(key)
        try:
            glb = build(it)
            entry = {'file': f"/assets/equipment/{glb.name}", 'catalogKey': it['catalogKey'], 'w': it['w'], 'd': it['d'], 'h': it['h']}
            sizes = [e for e in manifest.get(it['id'], []) if e['file'] != entry['file']]
            manifest[it['id']] = sizes + [entry]
            done += 1; print('built', stem(it), glb.stat().st_size, 'bytes')
        except Exception:
            print('FAILED', it['id']); traceback.print_exc()
    MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print('done', done)

main()
