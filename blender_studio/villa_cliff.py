"""
Episode 01 Exotic Architecture Builder: AETHERIA — Cantilever Cliff Villa & Sunset Infinity Pool.
Procedurally generates ~250+ clean, beveled, individually-pivoted architectural & interior objects
in Blender Z-up metric coordinates, cleanly tagged with custom properties:
  obj["kin_stream"] : 'A' (structural monoliths), 'B_louver' (teak louvers & floating stairs),
                      'B_glass' (glazing & accents), 'C_furn' (interior & terrace furniture),
                      'bloom' (infinity pool water & wool rug), 'crown' (twin-ring halo chandelier)
  obj["kin_foley"]  : 'concrete', 'timber', 'glass', 'water', 'furn', 'chime'
"""
import math
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix


def _ensure_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def _link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def _add_bevel(obj, width=0.014, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30.0)


def _tag(obj, stream, foley="timber", order_hint=0.0):
    obj["kin_stream"] = stream
    obj["kin_foley"] = foley
    obj["kin_order"] = float(order_hint)
    return obj


def _make_box(name, center, size, mat, col, rot=(0, 0, 0), bevel=0.014, stream=None, foley="concrete", order=0.0):
    """Create a centered mesh box (origin cleanly at geometric center for balanced 3D orbital rotation!)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(center)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    _link(obj, col)
    if bevel > 0.0:
        _add_bevel(obj, width=bevel, segments=2)
    if stream:
        _tag(obj, stream, foley, order)
    return obj


def _make_cyl(name, center, radius, depth, mat, col, segs=36, rot=(0, 0, 0), bevel=0.008, stream=None, foley="furn", order=0.0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(center)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    _link(obj, col)
    for p in mesh.polygons:
        p.use_smooth = True
    if bevel > 0.0:
        _add_bevel(obj, width=bevel, segments=2)
    if stream:
        _tag(obj, stream, foley, order)
    return obj


def _make_torus(name, center, major_r, minor_r, mat, col, rot=(0, 0, 0), stream=None, foley="chime", order=0.0):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=64, minor_segments=16,
        major_radius=major_r, minor_radius=minor_r,
        location=center, rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    _link(obj, col)
    if stream:
        _tag(obj, stream, foley, order)
    return obj


def _build_static_cliff_and_ocean(mats, env_col):
    """Build dramatic volcanic basalt cliff promontory + vast sunset ocean horizon (stays static!)."""
    # 1. Sculpted Volcanic Cliff Promontory (flat pad for villa at z=0, steep ocean drop on South & West!)
    mesh = bpy.data.meshes.new("Env_VolcanicCliff")
    bm = bmesh.new()
    nx, ny = 64, 54
    x0, x1 = -24.0, 28.0
    y0, y1 = -19.0, 26.0
    rng = random.Random(42)

    verts = []
    for iy in range(ny):
        row = []
        y = y0 + (y1 - y0) * iy / (ny - 1)
        for ix in range(nx):
            x = x0 + (x1 - x0) * ix / (nx - 1)

            # Villa foundation terrace plateau: x in [-9.5, 13.5], y in [-4.5, 11.5]
            # Smooth cliff edge falls dramatically toward South (y < -4.0) and West (x < -8.5)!
            dy_south = max(0.0, (-3.6 - y) / 9.5)
            dx_west = max(0.0, (-8.0 - x) / 11.0)
            dx_east = max(0.0, (x - 16.5) / 11.0)
            cliff_drop = min(1.0, math.hypot(dy_south * 1.25, max(dx_west, dx_east * 0.7)))
            z = -17.5 * (cliff_drop ** 1.55)

            # Subtle natural rocky hillside rising gently behind North-East (y > 12.5)
            if y > 12.5:
                hill = (y - 12.5) / 13.0
                z += 4.2 * (hill ** 1.45)

            # Organic volcanic rock strata & crags outside the flat villa pad
            outside_pad = min(1.0, max(
                0.0,
                (-8.6 - x) / 3.0,
                (x - 12.8) / 3.5,
                (-3.8 - y) / 2.8,
                (y - 11.0) / 3.0,
            ))
            if outside_pad > 0.01:
                crag = (
                    0.95 * math.sin(x * 0.37 + y * 0.29)
                    + 0.55 * math.cos(x * 0.85 - y * 0.62)
                    + 0.30 * math.sin(x * 1.9 + y * 1.4)
                    + rng.uniform(-0.18, 0.18)
                )
                z += crag * outside_pad
                # Stepped basalt terrace ledges on the cliff face
                if z < -1.5:
                    z = round(z * 1.3) / 1.3 + (z - round(z * 1.3) / 1.3) * 0.45
            else:
                z = -0.02  # Dead-flat foundation pad right under travertine plinth!

            row.append(bm.verts.new((x, y, z)))
        verts.append(row)

    for iy in range(ny - 1):
        for ix in range(nx - 1):
            bm.faces.new((verts[iy][ix], verts[iy][ix + 1], verts[iy + 1][ix + 1], verts[iy + 1][ix]))

    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    cliff = bpy.data.objects.new("Env_VolcanicCliff", mesh)
    cliff.data.materials.append(mats["basalt"])
    _link(cliff, env_col)

    # 2. Accent sculptural basalt cliff boulders near the East/West edges
    boulder_specs = [
        ((-10.8, -1.5, -0.9), (2.4, 1.8, 1.5), 0.4),
        ((-12.2,  3.2, -0.4), (2.8, 2.2, 1.9), 1.1),
        (( 14.2, -2.0, -0.6), (2.6, 2.0, 1.4), -0.5),
        (( 13.5,  6.5,  0.4), (2.4, 2.8, 1.6), 0.7),
        ((  2.5, 13.0,  0.9), (4.2, 2.5, 1.8), 0.2),
    ]
    for idx, (loc, sc, rz) in enumerate(boulder_specs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0, location=loc)
        b = bpy.context.active_object
        b.name = f"Env_Boulder_{idx:02d}"
        b.scale = sc
        b.rotation_euler = (0.15 * idx, -0.1 * idx, rz)
        # Displace slightly for chiseled volcanic rock silhouette
        for v in b.data.vertices:
            f = 1.0 + 0.16 * math.sin(v.co.x * 4.5 + idx) * math.cos(v.co.y * 3.8)
            v.co *= f
        for p in b.data.polygons:
            p.use_smooth = True
        b.data.materials.append(mats["basalt"])
        _link(b, env_col)

    # 3. Seamless Vast Sunset Ocean Horizon far below cliff (2.4 km so zero edge ever appears!)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=48, size=2400.0, location=(0.0, 0.0, -13.5))
    ocean = bpy.context.active_object
    ocean.name = "Env_SunsetOcean"
    ocean.data.materials.append(mats["ocean"])
    for p in ocean.data.polygons:
        p.use_smooth = True
    _link(ocean, env_col)


def _add_sculptural_tree(name, base_xy, base_z, height, mats, col, seed=1, stream="C_furn", order=0.0):
    """Build a refined multi-branch Mediterranean olive tree + travertine planter as ONE joined object."""
    rng = random.Random(seed)
    parts = []

    parts.append(_make_box(f"{name}_pot", (0, 0, 0.38), (1.15, 1.15, 0.76), mats["travertine"], col, bevel=0.018))
    parts.append(_make_cyl(f"{name}_trunk", (0, 0, 0.76 + height * 0.25), 0.075, height * 0.50, mats["walnut"], col, segs=12, rot=(0.08, -0.06, 0), bevel=0.0))
    # 3 forked sculptural branches
    for b_idx, (bx, by, rx, ry) in enumerate([(0.22, 0.14, 0.35, -0.25), (-0.24, 0.16, -0.30, -0.32), (0.04, -0.24, 0.15, 0.38)]):
        parts.append(_make_cyl(f"{name}_br{b_idx}", (bx, by, 0.76 + height * 0.52), 0.042, height * 0.36, mats["walnut"], col, segs=10, rot=(rx, ry, 0), bevel=0.0))
    # 16 fine layered organic olive foliage clusters (architectural airy silhouette!)
    for k in range(16):
        ang = k * 2.39996 + seed  # Golden-angle phyllotaxis!
        rad_out = 0.12 + 0.72 * math.sqrt(k / 16.0)
        cx = math.cos(ang) * rad_out
        cy = math.sin(ang) * rad_out
        cz = 0.76 + height * (0.64 + 0.28 * (1.0 - rad_out / 0.92)) + rng.uniform(-0.14, 0.14)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rng.uniform(0.24, 0.38), location=(cx, cy, cz))
        lf = bpy.context.active_object
        lf.scale = (1.28, 1.18, 0.56)
        for v in lf.data.vertices:
            v.co *= 1.0 + 0.16 * math.sin(v.co.x * 6 + v.co.y * 5 + k)
        for poly in lf.data.polygons:
            poly.use_smooth = True
        lf.data.materials.append(mats["foliage"])
        _link(lf, col)
        parts.append(lf)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    tree = bpy.context.active_object
    tree.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    # Place planter base cleanly at base_z
    min_z = min((tree.matrix_world @ v.co).z for v in tree.data.vertices)
    tree.location = Vector((base_xy[0], base_xy[1], base_z + (tree.location.z - min_z)))
    _tag(tree, stream, "furn", order)
    return tree


def _add_designer_chair(name, loc, rot_z, mats, col, order=0.0):
    """Sculptural walnut & cognac leather dining chair as one clean joined mesh."""
    parts = []
    # 4 tapered walnut legs
    for sx in (-0.21, 0.21):
        for sy in (-0.21, 0.21):
            parts.append(_make_cyl(f"{name}_l", (sx, sy, 0.22), 0.022, 0.44, mats["walnut"], col, segs=10, bevel=0.0))
    # Seat cushion
    parts.append(_make_box(f"{name}_seat", (0, 0, 0.46), (0.48, 0.48, 0.065), mats["leather"], col, bevel=0.022))
    # Curved wrap-around walnut backrest + leather pad
    parts.append(_make_box(f"{name}_back", (0, -0.22, 0.74), (0.48, 0.055, 0.26), mats["walnut"], col, rot=(0.12, 0, 0), bevel=0.018))
    parts.append(_make_box(f"{name}_armL", (-0.23, -0.06, 0.68), (0.045, 0.34, 0.055), mats["walnut"], col, bevel=0.014))
    parts.append(_make_box(f"{name}_armR", ( 0.23, -0.06, 0.68), (0.045, 0.34, 0.055), mats["walnut"], col, bevel=0.014))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ch = bpy.context.active_object
    ch.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    min_z = min((ch.matrix_world @ v.co).z for v in ch.data.vertices)
    ch.location = Vector((loc[0], loc[1], loc[2] + (ch.location.z - min_z)))
    ch.rotation_euler = Euler((0, 0, rot_z), "XYZ")
    _tag(ch, "C_furn", "chair", order)
    return ch


def _add_pool_lounger(name, loc, rot_z, mats, col, order=0.0):
    """Minimalist Burma teak sunbed with cream bouclé mattress & inclined headrest."""
    parts = []
    parts.append(_make_box(f"{name}_frame", (0, 0, 0.22), (0.82, 2.05, 0.08), mats["teak"], col, bevel=0.012))
    for sx in (-0.34, 0.34):
        for sy in (-0.82, 0.82):
            parts.append(_make_box(f"{name}_leg", (sx, sy, 0.11), (0.06, 0.06, 0.22), mats["teak"], col, bevel=0.008))
    parts.append(_make_box(f"{name}_mat1", (0, 0.30, 0.32), (0.76, 1.32, 0.12), mats["boucle"], col, bevel=0.032))
    parts.append(_make_box(f"{name}_mat2", (0, -0.62, 0.48), (0.76, 0.68, 0.11), mats["boucle"], col, rot=(0.45, 0, 0), bevel=0.030))
    parts.append(_make_box(f"{name}_pil",  (0, -0.76, 0.62), (0.48, 0.22, 0.10), mats["terracotta"], col, rot=(0.45, 0, 0), bevel=0.032))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    min_z = min((ob.matrix_world @ v.co).z for v in ob.data.vertices)
    ob.location = Vector((loc[0], loc[1], loc[2] + (ob.location.z - min_z)))
    ob.rotation_euler = Euler((0, 0, rot_z), "XYZ")
    _tag(ob, "C_furn", "furn", order)
    return ob


def build_cantilever_cliff_villa(mats):
    """Construct the entire AETHERIA Cantilever Cliff Villa (~250+ discrete animatable objects + static cliff/ocean)."""
    env_col = _ensure_collection("00_Static_Environment")
    villa_col = _ensure_collection("01_Villa_Kinetic")
    light_col = _ensure_collection("02_Villa_Lights")

    _build_static_cliff_and_ocean(mats, env_col)

    # =================== 1. STREAM A — STRUCTURAL CANTILEVER MONOLITHS (~56 pieces) ===================
    # Lower Ground Travertine Plinth Slabs (modular architectural flagstones for rich swirling motion!)
    plinth_tiles = [
        ("Plinth_Main_W",    (-4.5,  2.5, 0.22), (7.0, 9.2, 0.44)),
        ("Plinth_Main_E",    ( 3.0,  2.5, 0.22), (8.0, 9.2, 0.44)),
        ("Plinth_Terrace_W", (-6.2, -1.6, 0.22), (5.2, 2.6, 0.44)),
        ("Plinth_Terrace_C", ( 1.8, -1.6, 0.22), (7.6, 2.6, 0.44)),
        ("Plinth_EastDeck",  ( 9.4,  2.2, 0.22), (4.8, 9.8, 0.44)),
        ("Plinth_FireOuter", ( 8.0, -4.6, 0.14), (6.4, 5.4, 0.28)),
        ("Plinth_NorthWalk", ( 1.0,  8.4, 0.22), (18.0, 2.8, 0.44)),
    ]
    for i, (nm, ctr, sz) in enumerate(plinth_tiles):
        _make_box(nm, ctr, sz, mats["travertine"], villa_col, bevel=0.018, stream="A", foley="concrete", order=i * 0.05)

    # Cantilevered Concrete Infinity Pool Basin overhanging the Cliff Edge! (x in [-8.4, 4.4], y in [-7.6, -2.5])
    pool_parts = [
        ("Pool_FloorSlab",  (-2.0, -5.1, -0.78), (13.0, 5.4, 0.38), mats["concrete"]),
        ("Pool_TileBed",    (-2.0, -5.1, -0.56), (12.4, 4.9, 0.08), mats["pool_tile"]),
        ("Pool_Wall_South", (-2.0, -7.65, -0.14), (13.0, 0.34, 1.10), mats["concrete"]),  # Knife-edge infinity weir!
        ("Pool_Wall_West",  (-8.35, -5.1, -0.10), (0.38, 5.4, 1.24), mats["concrete"]),
        ("Pool_Wall_North", (-2.0, -2.55, -0.10), (13.0, 0.34, 1.24), mats["travertine"]),
        ("Pool_Wall_East",  ( 4.35, -5.1, -0.10), (0.38, 5.4, 1.24), mats["travertine"]),
        ("Pool_CantBeam_1", (-6.2, -5.4, -1.25), (0.65, 4.4, 0.72), mats["concrete"]),
        ("Pool_CantBeam_2", (-2.0, -5.4, -1.25), (0.65, 4.4, 0.72), mats["concrete"]),
        ("Pool_CantBeam_3", ( 2.2, -5.4, -1.25), (0.65, 4.4, 0.72), mats["concrete"]),
    ]
    for i, (nm, ctr, sz, mt) in enumerate(pool_parts):
        _make_box(nm, ctr, sz, mt, villa_col, bevel=0.016, stream="A", foley="concrete", order=0.25 + i * 0.03)

    # 5 Floating Travertine Stepping Pads hovering across the East infinity reflection channel
    for i in range(5):
        _make_box(
            f"Pool_StepPad_{i:02d}",
            (3.45, -3.1 - i * 0.92, 0.36),
            (1.15, 0.64, 0.09),
            mats["travertine"], villa_col, bevel=0.014, stream="A", foley="concrete", order=0.55 + i * 0.02,
        )

    # Lower Sanctuary Board-Formed Volcanic Concrete Feature Walls (tight airtight overlaps!)
    lower_walls = [
        ("Wall_N_Gallery_1", (-5.6,  6.85, 2.35), (4.90, 0.42, 3.84), mats["concrete"]),
        ("Wall_N_Gallery_2", (-0.8,  6.85, 2.35), (4.90, 0.42, 3.84), mats["travertine"]),
        ("Wall_N_Gallery_3", ( 4.0,  6.85, 2.35), (4.90, 0.42, 3.84), mats["concrete"]),
        ("Wall_N_Gallery_4", ( 8.8,  6.85, 2.35), (4.90, 0.42, 3.84), mats["travertine"]),
        ("Wall_W_Shield",    (-7.8,  4.4,  2.35), (0.44, 5.10, 3.84), mats["concrete"]),
        ("Wall_E_Core_1",    (11.1,  3.6,  2.35), (0.44, 6.60, 3.84), mats["concrete"]),
        ("Wall_E_Hearth",    ( 6.6,  2.4,  2.35), (0.48, 3.40, 3.84), mats["travertine"]),
        ("Wall_KitchenBack", (-6.2,  2.8,  2.35), (0.36, 4.40, 3.84), mats["walnut"]),
    ]
    for i, (nm, ctr, sz, mt) in enumerate(lower_walls):
        _make_box(nm, ctr, sz, mt, villa_col, bevel=0.015, stream="A", foley="concrete", order=0.65 + i * 0.04)

    # 6 Champagne-Bronze Structural Columns
    col_coords = [(-7.4, -0.3), (-1.8, -0.3), (4.2, -0.3), (10.4, -0.3), (10.4, -6.2), (-7.4, 6.6)]
    for i, (cx, cy) in enumerate(col_coords):
        _make_box(f"Col_Bronze_{i:02d}", (cx, cy, 2.35), (0.26, 0.26, 3.82), mats["bronze"], villa_col, bevel=0.010, stream="A", foley="concrete", order=0.95 + i * 0.03)

    # Lower Cantilevered Roof Deck + Warm Teak Soffit Slabs (tight clean architectural joints!)
    for i in range(6):
        bx = -6.8 + i * 3.45
        _make_box(f"Roof1_Concrete_{i:02d}", (bx, 2.1, 4.48), (3.45, 10.6, 0.34), mats["concrete"], villa_col, bevel=0.010, stream="A", foley="concrete", order=1.15 + i * 0.03)
        _make_box(f"Roof1_TeakSoffit_{i:02d}", (bx, 2.1, 4.26), (3.44, 10.2, 0.10), mats["teak"], villa_col, bevel=0.005, stream="A", foley="timber", order=1.20 + i * 0.03)

    # Recessed Warm LED Soffit Strips along the lower cantilever overhang
    _make_box("LED_Soffit_South", (1.6, -2.65, 4.20), (18.2, 0.06, 0.04), mats["glow_led"], villa_col, bevel=0.0, stream="B_glass", foley="chime", order=1.35)
    _make_box("LED_Soffit_North", (1.6,  6.45, 4.20), (17.5, 0.06, 0.04), mats["glow_led"], villa_col, bevel=0.0, stream="B_glass", foley="chime", order=1.37)

    # =================== UPPER FLOATING CANTILEVER MASTER WING (ROTATED 14 DEG FOR ICONIC SILHOUETTE!!) ===================
    up_pivot = Vector((1.2, 1.4, 4.65))
    up_rot = math.radians(-14.0)  # Dramatic asymmetric 14-degree overhang toward SW sunset ocean!
    rot_m = Matrix.Rotation(up_rot, 4, "Z")

    def up_pos(lx, ly, lz):
        return up_pivot + (rot_m @ Vector((lx, ly, lz)))

    upper_struct = [
        ("Upper_Floor_W",     (-4.2,  0.0, 0.18), (6.6, 6.8, 0.36), mats["travertine"]),
        ("Upper_Floor_E",     ( 2.8,  0.0, 0.18), (7.4, 6.8, 0.36), mats["travertine"]),
        ("Upper_Wall_N1",     (-3.6,  3.2, 1.95), (6.4, 0.38, 3.25), mats["concrete"]),
        ("Upper_Wall_N2",     ( 3.0,  3.2, 1.95), (6.8, 0.38, 3.25), mats["travertine"]),
        ("Upper_Wall_East",   ( 6.3,  0.0, 1.95), (0.38, 6.6, 3.25), mats["concrete"]),
        ("Upper_Wall_WestFin",(-7.3,  0.4, 1.95), (0.36, 5.8, 3.25), mats["travertine"]),
        ("Upper_Roof_W",      (-4.6, -0.4, 3.72), (7.6, 8.2, 0.36), mats["concrete"]),
        ("Upper_Roof_E",      ( 2.8, -0.4, 3.72), (7.8, 8.2, 0.36), mats["concrete"]),
        ("Upper_Soffit_W",    (-4.6, -0.4, 3.50), (7.4, 7.8, 0.08), mats["teak"]),
        ("Upper_Soffit_E",    ( 2.8, -0.4, 3.50), (7.6, 7.8, 0.08), mats["teak"]),
        ("Upper_BronzeCrown", (-0.9, -4.45, 3.72),(15.4, 0.12, 0.24), mats["bronze"]),
        ("Upper_LED_Overhang",(-0.9, -4.15, 3.44),(14.4, 0.06, 0.04), mats["glow_led"]),
    ]
    for i, (nm, lxyz, sz, mt) in enumerate(upper_struct):
        _make_box(nm, up_pos(*lxyz), sz, mt, villa_col, rot=(0, 0, up_rot), bevel=0.015, stream="A", foley="concrete", order=1.45 + i * 0.04)

    # Sculptural Sky Oculus Ring on Upper Cantilever Roof
    _make_torus("Upper_SkyOculus", up_pos(-2.2, -0.6, 3.74), 1.45, 0.18, mats["bronze"], villa_col, stream="A", foley="concrete", order=1.95)

    # =================== 2. STREAM B_LOUVER — 58 TEAK TIMBER LOUVERS + 14 FLOATING STAIRS (72 pieces!) ===================
    # 32 Vertical Lower Terrace Burma Teak Louvers (catching golden-hour volumetric sunbeams!)
    for i in range(18):
        # West sunset screen bay
        ly = -2.2 + i * 0.44
        _make_box(f"Louver_Low_W_{i:02d}", (-7.55, ly, 2.34), (0.26, 0.075, 3.78), mats["teak"], villa_col, rot=(0, 0, 0.22), bevel=0.008, stream="B_louver", foley="timber", order=i * 0.025)
    for i in range(14):
        # East sunken lounge architectural privacy louver wall
        ly = -5.6 + i * 0.46
        _make_box(f"Louver_Low_E_{i:02d}", (10.75, ly, 2.34), (0.26, 0.075, 3.78), mats["teak"], villa_col, rot=(0, 0, -0.22), bevel=0.008, stream="B_louver", foley="timber", order=0.45 + i * 0.025)

    # 26 Upper Master Wing Rotated Teak Sun Louvers
    for i in range(26):
        lx = -6.6 + i * 0.48
        _make_box(f"Louver_Up_{i:02d}", up_pos(lx, -3.28, 1.94), (0.075, 0.24, 3.20), mats["teak"], villa_col, rot=(0, 0, up_rot + 0.18), bevel=0.008, stream="B_louver", foley="timber", order=0.80 + i * 0.022)

    # 14 Floating Cantilevered Oak & LED Stair Treads rising up the North travertine gallery wall!
    for i in range(14):
        sx = 3.2 + i * 0.36
        sz = 0.68 + i * 0.295
        _make_box(f"Stair_Tread_{i:02d}", (sx, 5.95, sz), (0.34, 1.48, 0.085), mats["teak"], villa_col, bevel=0.010, stream="B_louver", foley="timber", order=1.40 + i * 0.03)
        if i % 2 == 0:
            _make_box(f"Stair_LED_{i:02d}", (sx, 5.95, sz - 0.048), (0.24, 1.32, 0.015), mats["glow_led"], villa_col, bevel=0.0, stream="B_louver", foley="chime", order=1.42 + i * 0.03)

    # =================== 3. STREAM B_GLASS — FRAMELESS PANORAMIC GLAZING & MULLIONS (~28 pieces) ===================
    # Lower South panoramic sliding glass bays (partially slid open to invite indoor-outdoor cliff living!)
    for i in range(6):
        if i in (2, 3):
            continue  # Wide 4.8 m open aperture connecting living room directly to the infinity pool!
        gx = -6.1 + i * 2.45
        _make_box(f"Glass_Low_S_{i:02d}", (gx, -0.25, 2.34), (2.38, 0.035, 3.76), mats["glass"], villa_col, bevel=0.0, stream="B_glass", foley="glass", order=i * 0.06)
        _make_box(f"Mullion_Low_S_{i:02d}", (gx - 1.19, -0.25, 2.34), (0.055, 0.085, 3.78), mats["dark_bronze"], villa_col, bevel=0.006, stream="B_glass", foley="glass", order=i * 0.06 + 0.01)

    # Upper Master Suite Wrap-around Panoramic Glass Bays + Balcony Glass Balustrade
    for i in range(6):
        lx = -5.6 + i * 2.15
        _make_box(f"Glass_Up_S_{i:02d}", up_pos(lx, -2.85, 1.94), (2.10, 0.035, 3.16), mats["glass"], villa_col, rot=(0, 0, up_rot), bevel=0.0, stream="B_glass", foley="glass", order=0.40 + i * 0.05)
        _make_box(f"Balustrade_Up_{i:02d}", up_pos(lx, -3.55, 0.88), (2.08, 0.028, 1.05), mats["glass"], villa_col, rot=(0, 0, up_rot), bevel=0.0, stream="B_glass", foley="glass", order=0.72 + i * 0.04)

    # Lower Terrace Cliff-Edge Glass Balustrade (East side)
    for i in range(3):
        _make_box(f"Balustrade_Low_E_{i:02d}", (5.6 + i * 1.95, -7.25, 0.82), (1.90, 0.028, 1.04), mats["glass"], villa_col, bevel=0.0, stream="B_glass", foley="glass", order=1.05 + i * 0.04)

    # =================== 4. BLOOM — INFINITY POOL WATER & INTERIOR WOOL RUG ===================
    # Shimmering Animated Infinity Pool Water Surface (blooms across the basin right after concrete pool locks!)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=24, size=1.0, location=(-2.0, -5.1, 0.36))
    water = bpy.context.active_object
    water.name = "Pool_WaterSurface"
    water.scale = (12.45, 4.95, 1.0)
    water.data.materials.append(mats["pool_water"])
    for p in water.data.polygons:
        p.use_smooth = True
    _link(water, villa_col)
    _tag(water, "bloom", "water", 0.0)

    # Sculpted Cream Wool Area Rug inside main living sanctuary
    _make_box("Interior_WoolRug", (-0.6, 2.2, 0.46), (5.6, 3.9, 0.035), mats["rug"], villa_col, bevel=0.012, stream="bloom", foley="water", order=0.5)

    # =================== 5. STREAM C_FURN — LUXURY INTERIOR, SUNKEN FIREPIT & TERRACE (~85 pieces!) ===================
    # A) Sunken Firepit Conversation Lounge (x in [5.4, 10.2], y in [-6.4, -2.0])
    # Circular Basalt Fire Bowl + Glowing Embers + Sculpted Flame Tongues
    _make_cyl("Firepit_Bowl", (7.75, -4.35, 0.56), 0.78, 0.42, mats["basalt"], villa_col, segs=40, bevel=0.018, stream="C_furn", foley="concrete", order=0.05)
    _make_cyl("Firepit_BronzeRim", (7.75, -4.35, 0.78), 0.76, 0.035, mats["bronze"], villa_col, segs=40, bevel=0.006, stream="C_furn", foley="chime", order=0.08)
    _make_cyl("Firepit_Embers", (7.75, -4.35, 0.74), 0.54, 0.09, mats["glow_fire"], villa_col, segs=24, bevel=0.01, stream="C_furn", foley="chime", order=0.10)
    for fi, (fx, fy, fh) in enumerate([(0.0, 0.0, 0.30), (0.16, 0.10, 0.22), (-0.15, 0.08, 0.24), (0.08, -0.16, 0.20), (-0.12, -0.12, 0.18)]):
        _make_cyl(f"Firepit_Flame_{fi:02d}", (7.75 + fx, -4.35 + fy, 0.78 + fh * 0.45), 0.055, fh, mats["glow_fire"], villa_col, segs=12, rot=(0.12 * fi, -0.10 * fi, 0), bevel=0.015, stream="C_furn", foley="chime", order=0.11 + fi * 0.005)

    # U-Shaped Sunken Bouclé Sofa Blocks + Terracotta Pillows around the Firepit!
    fire_sofa_specs = [
        ("FireSofa_N1", (6.55, -2.35, 0.52), (1.35, 0.92, 0.34)),
        ("FireSofa_N2", (7.95, -2.35, 0.52), (1.35, 0.92, 0.34)),
        ("FireSofa_N3", (9.35, -2.35, 0.52), (1.35, 0.92, 0.34)),
        ("FireSofa_E1", (9.65, -3.55, 0.52), (0.92, 1.35, 0.34)),
        ("FireSofa_E2", (9.65, -4.95, 0.52), (0.92, 1.35, 0.34)),
        ("FireSofa_S1", (6.55, -6.15, 0.52), (1.35, 0.92, 0.34)),
        ("FireSofa_S2", (7.95, -6.15, 0.52), (1.35, 0.92, 0.34)),
        ("FireSofa_S3", (9.35, -6.15, 0.52), (1.35, 0.92, 0.34)),
        # Backrest bolsters
        ("FireBack_N",  (7.95, -1.98, 0.84), (4.10, 0.24, 0.42)),
        ("FireBack_E",  (10.02,-4.25, 0.84), (0.24, 3.80, 0.42)),
        ("FireBack_S",  (7.95, -6.52, 0.84), (4.10, 0.24, 0.42)),
    ]
    for i, (nm, ctr, sz) in enumerate(fire_sofa_specs):
        _make_box(nm, ctr, sz, mats["boucle"], villa_col, bevel=0.045, stream="C_furn", foley="furn", order=0.14 + i * 0.025)

    for i, (px, py, rz) in enumerate([
        (6.4, -2.18, 0.15), (7.9, -2.18, -0.10), (9.3, -2.25, 0.30),
        (9.78, -4.25, 1.48), (7.1, -6.32, 0.20), (8.8, -6.32, -0.18),
    ]):
        _make_box(f"FirePillow_{i:02d}", (px, py, 0.84), (0.44, 0.16, 0.38), mats["terracotta"], villa_col, rot=(-0.25, 0, rz), bevel=0.04, stream="C_furn", foley="chair", order=0.45 + i * 0.02)

    # B) Main Living Sanctuary: Designer Modular Cream Bouclé L-Sofa + Sculpted Travertine Coffee Table + Cognac Lounge Chairs
    living_sofa = [
        ("LivSofa_Plinth_1", (-0.6, 4.10, 0.56), (4.4, 1.05, 0.20), mats["walnut"]),
        ("LivSofa_Plinth_2", (-2.4, 2.35, 0.56), (1.05, 2.4, 0.20), mats["walnut"]),
        ("LivSofa_Seat_1",   (-2.0, 4.05, 0.78), (1.35, 0.96, 0.24), mats["boucle"]),
        ("LivSofa_Seat_2",   (-0.6, 4.05, 0.78), (1.35, 0.96, 0.24), mats["boucle"]),
        ("LivSofa_Seat_3",   ( 0.8, 4.05, 0.78), (1.35, 0.96, 0.24), mats["boucle"]),
        ("LivSofa_Chaise",   (-2.4, 2.35, 0.78), (0.98, 2.25, 0.24), mats["boucle"]),
        ("LivSofa_Back_1",   (-0.6, 4.46, 1.06), (4.25, 0.24, 0.42), mats["boucle"]),
        ("LivSofa_Back_2",   (-2.82,2.60, 1.06), (0.24, 2.60, 0.42), mats["boucle"]),
    ]
    for i, (nm, ctr, sz, mt) in enumerate(living_sofa):
        _make_box(nm, ctr, sz, mt, villa_col, bevel=0.04 if mt == mats["boucle"] else 0.014, stream="C_furn", foley="furn", order=0.58 + i * 0.025)

    # Sculptural Travertine Monolith Coffee Table + Decorative Bronze Vessels
    _make_box("CoffeeTable_Top",   (-0.2, 2.15, 0.80), (2.25, 1.18, 0.14), mats["travertine"], villa_col, bevel=0.020, stream="C_furn", foley="concrete", order=0.80)
    _make_cyl("CoffeeTable_Leg1",  (-0.85,2.15, 0.60), 0.24, 0.30, mats["travertine"], villa_col, segs=32, bevel=0.014, stream="C_furn", foley="concrete", order=0.81)
    _make_cyl("CoffeeTable_Leg2",  ( 0.55,2.15, 0.60), 0.20, 0.30, mats["walnut"], villa_col, segs=32, bevel=0.014, stream="C_furn", foley="furn", order=0.82)
    _make_cyl("Decor_BronzeBowl",  (-0.35,2.15, 0.94), 0.22, 0.12, mats["bronze"], villa_col, segs=32, bevel=0.012, stream="C_furn", foley="chime", order=0.84)
    _make_cyl("Decor_MarbleVase",  ( 0.40,2.25, 1.06), 0.10, 0.36, mats["basalt"], villa_col, segs=24, bevel=0.012, stream="C_furn", foley="chime", order=0.85)

    # C) Grand 3.8m Honed Travertine Dining Table + 10 Sculptural Domino Chairs + Monolithic Kitchen Island
    _make_box("Dining_TableTop",   ( 4.1, 2.1, 1.18), (1.28, 3.60, 0.09), mats["travertine"], villa_col, bevel=0.018, stream="C_furn", foley="concrete", order=0.88)
    _make_cyl("Dining_Pedestal_1", ( 4.1, 1.0, 0.80), 0.28, 0.70, mats["walnut"], villa_col, segs=32, bevel=0.014, stream="C_furn", foley="furn", order=0.89)
    _make_cyl("Dining_Pedestal_2", ( 4.1, 3.2, 0.80), 0.28, 0.70, mats["walnut"], villa_col, segs=32, bevel=0.014, stream="C_furn", foley="furn", order=0.90)

    # 10 Domino Dining Chairs flanking both sides of the travertine table!
    for i in range(4):
        cy = 0.88 + i * 0.82
        _add_designer_chair(f"DiningChair_W_{i:02d}", (3.18, cy, 0.44), -math.pi * 0.5, mats, villa_col, order=0.95 + i * 0.03)
        _add_designer_chair(f"DiningChair_E_{i:02d}", (5.02, cy, 0.44),  math.pi * 0.5, mats, villa_col, order=0.96 + i * 0.03)
    _add_designer_chair("DiningChair_N", (4.1, 4.25, 0.44), 0.0, mats, villa_col, order=1.10)
    _add_designer_chair("DiningChair_S", (4.1, 0.02, 0.44), math.pi, mats, villa_col, order=1.12)

    # Monolithic Travertine & Fluted Walnut Kitchen Island + 4 Bar Stools (West sanctuary)
    _make_box("Kitchen_IslandBase", (-4.8, 2.8, 0.86), (1.05, 3.85, 0.84), mats["walnut"], villa_col, bevel=0.015, stream="C_furn", foley="furn", order=0.72)
    _make_box("Kitchen_IslandTop",  (-4.8, 2.8, 1.32), (1.14, 3.94, 0.08), mats["travertine"], villa_col, bevel=0.014, stream="C_furn", foley="concrete", order=0.74)
    for i in range(4):
        sy = 1.45 + i * 0.88
        _make_cyl(f"BarStool_{i:02d}", (-3.95, sy, 0.82), 0.19, 0.72, mats["bronze"], villa_col, segs=24, bevel=0.015, stream="C_furn", foley="chair", order=1.14 + i * 0.025)

    # D) 4 Poolside Teak Sunbeds + 3 Sculptural Brass Lanterns along the Cantilevered Pool Deck!
    for i in range(4):
        lx = -6.9 + i * 1.65
        _add_pool_lounger(f"PoolLounger_{i:02d}", (lx, -1.45, 0.44), 0.0, mats, villa_col, order=1.22 + i * 0.03)

    lantern_pts = [(-7.8, -2.1), (4.6, -2.1), (5.2, -6.9), (10.3, -6.9), (-4.2, -1.8)]
    for i, (lx, ly) in enumerate(lantern_pts):
        _make_cyl(f"BrassLantern_Body_{i:02d}", (lx, ly, 0.72), 0.12, 0.54, mats["bronze"], villa_col, segs=16, bevel=0.01, stream="C_furn", foley="chime", order=1.36 + i * 0.02)
        _make_cyl(f"BrassLantern_Glow_{i:02d}", (lx, ly, 0.82), 0.075, 0.24, mats["glow_led"], villa_col, segs=16, bevel=0.0, stream="C_furn", foley="chime", order=1.37 + i * 0.02)

    # E) 3 Sculptural Mediterranean Olive Trees cleanly outside roof overhangs framing the cliff corners!
    _add_sculptural_tree("Tree_WestTerrace", (-9.4,  0.6), 0.44, 3.2, mats, villa_col, seed=11, stream="C_furn", order=1.44)
    _add_sculptural_tree("Tree_EastGarden",  (12.6, -2.2), 0.44, 3.3, mats, villa_col, seed=23, stream="C_furn", order=1.48)
    _add_sculptural_tree("Tree_NorthEntry",  (10.2,  8.6), 0.44, 3.6, mats, villa_col, seed=37, stream="C_furn", order=1.52)

    # =================== 6. CROWN JEWEL — TWIN-RING CHAMPAGNE-BRONZE & LED HALO CHANDELIER ===================
    # Joined into one sculptural crown object that hovers at the vortex apex & spirals straight down into the sanctuary!
    crown_parts = [
        _make_torus("Halo_OuterRing", (0, 0, 0.0),  1.45, 0.038, mats["bronze"], villa_col),
        _make_torus("Halo_OuterGlow", (0, 0, -0.03), 1.45, 0.022, mats["glow_halo"], villa_col),
        _make_torus("Halo_InnerRing", (0, 0, -0.34), 0.92, 0.032, mats["bronze"], villa_col, rot=(0.14, -0.10, 0)),
        _make_torus("Halo_InnerGlow", (0, 0, -0.365),0.92, 0.018, mats["glow_halo"], villa_col, rot=(0.14, -0.10, 0)),
        _make_cyl("Halo_Canopy",      (0, 0, 0.92),  0.16, 0.06,  mats["bronze"], villa_col, segs=32, bevel=0.008),
    ]
    for ang in (0.0, 2.094, 4.188):
        crown_parts.append(_make_cyl("Halo_Wire", (math.cos(ang) * 1.42, math.sin(ang) * 1.42, 0.46), 0.006, 0.92, mats["dark_bronze"], villa_col, segs=8, bevel=0.0))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in crown_parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = crown_parts[0]
    bpy.ops.object.join()
    chandelier = bpy.context.active_object
    chandelier.name = "Crown_TwinHaloChandelier"
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    chandelier.location = Vector((-0.2, 2.15, 3.62))
    _tag(chandelier, "crown", "chime", 2.0)

    # =================== 7. ARCHITECTURAL WARM LIGHTS (ZERO FAKE SPECULAR DOTS IN POOL WATER!) ===================
    light_specs = [
        ("Light_HaloChandelier", "POINT", (-0.2,  2.15, 3.15), (1.0, 0.78, 0.46), 460.0, 0.7,  22.8, 25.5, True),
        ("Light_DiningWarm",     "AREA",  ( 4.1,  2.10, 3.95), (1.0, 0.80, 0.50), 280.0, 2.0,  20.5, 24.0, True),
        ("Light_FirepitGlow",    "POINT", ( 7.75, -4.35, 1.08),(1.0, 0.38, 0.08), 420.0, 0.35, 21.0, 23.5, True),
        ("Light_PoolUnder_1",    "AREA",  (-4.5, -5.0,  0.08), (0.20, 0.85, 0.96), 190.0, 3.2, 15.2, 17.5, False),
        ("Light_PoolUnder_2",    "AREA",  ( 0.8, -5.0,  0.08), (0.20, 0.85, 0.96), 190.0, 3.2, 15.2, 17.5, False),
        ("Light_UpperMaster",    "AREA",  tuple(up_pos(-1.2, 0.0, 3.25)), (1.0, 0.76, 0.44), 380.0, 2.8, 16.0, 19.5, False),
        ("Light_StairGallery",   "POINT", ( 5.5,  5.6,  2.60), (1.0, 0.76, 0.44), 210.0, 0.6,  18.0, 21.0, False),
    ]
    animated_lights = []
    for nm, ltype, loc, col_rgb, energy, size, t0, t1, cast_sh in light_specs:
        ld = bpy.data.lights.new(nm, type=ltype)
        ld.color = col_rgb
        ld.energy = energy
        ld.use_shadow = cast_sh
        # Suppress artificial glowing white circles/squares in glossy infinity pool reflections!
        ld.specular_factor = 0.0
        if ltype == "POINT":
            ld.shadow_soft_size = size
        elif ltype == "AREA":
            ld.size = size
        lo = bpy.data.objects.new(nm, ld)
        lo.location = Vector(loc)
        _link(lo, light_col)
        animated_lights.append((lo, energy, t0, t1))

    kinetic_objs = [o for o in villa_col.objects if "kin_stream" in o]
    print(f"[villa_cliff] Built AETHERIA Cantilever Cliff Villa: {len(kinetic_objs)} discrete kinetic objects + {len(animated_lights)} architectural lights.", flush=True)
    return kinetic_objs, animated_lights
