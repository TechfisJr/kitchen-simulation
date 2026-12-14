"""
Proposal Builder for Asset B01: dining_table_2 (14x 0.80x0.80x0.75 m + 4x 1.20x0.80x0.75 m)
Style: SOLAVITA Warm Indochine Heritage Fine-Dining Table
  - Cream Calacatta marble tabletop with soft beveled corners + flush brushed antique brass edge band
  - Recessed smoked walnut under-apron frame
  - Sculpted turned dark-bronze/walnut pedestal base (single column for 800, twin column + brass stretcher for 1200)
    with stepped beveled plinth & brass collar rings
  - Softly draped woven linen table runner curving naturally over the front & back edges
  - Fine-dining place settings: lathe-turned porcelain charger & starter plates with brushed gold rim bands,
    folded linen napkin with brass ring, sculpted fork (4 tines), curved knife, cupped spoon,
    stemmed crystal Bordeaux wine glass & water tumbler
  - Hero cordless antique brass table lamp with 24-rib frosted opal glass dome & warm 2700K core

Outputs ONLY to staging `blender_studio/proposals/B01_dining_table/` + renders 4-panel Cycles OptiX sheet
into the artifact directory for user approval. Never modifies public/ or src/ until approved!
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

STUDIO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, STUDIO_DIR)
import asset_studio as st

REPO_ROOT = st.REPO_ROOT
OUT_DIR = os.path.join(REPO_ROOT, "blender_studio", "proposals", "B01_dining_table")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b01_dining_table_review.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def apply_box_uv(mesh, loc=(0, 0, 0), scale=1.2):
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv = (v.x + loc[0], v.y + loc[1])
            elif ax >= ay:
                uv = (v.y + loc[1], v.z + loc[2])
            else:
                uv = (v.x + loc[0], v.z + loc[2])
            uv_layer.data[li].uv = (uv[0] * scale, uv[1] * scale)


def link_obj(name, mesh, mat, loc=(0, 0, 0), rot=(0, 0, 0), col=None, smooth=True, weighted=False):
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if weighted:
        wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
        wn.keep_sharp = False
    return obj


def add_rounded_slab(name, w, d, h, corner_r, bevel_z, loc, mat, col, uv_scale=1.0, weighted=True):
    """Creates a clean rectangular slab with rounded XY corners and softly beveled top/bottom edges."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # Build 2D rounded rectangle outline in XY, extrude Z, bevel top/bottom rings
    hw, hd = w / 2.0, d / 2.0
    r = min(corner_r, hw * 0.4, hd * 0.4)
    segs = 6
    pts = []
    corners = [
        (hw - r, hd - r, 0.0, math.pi / 2),
        (-hw + r, hd - r, math.pi / 2, math.pi),
        (-hw + r, -hd + r, math.pi, 1.5 * math.pi),
        (hw - r, -hd + r, 1.5 * math.pi, 2.0 * math.pi),
    ]
    for cx, cy, a0, a1 in corners:
        for i in range(segs + 1):
            a = a0 + (a1 - a0) * i / segs
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))

    bot_verts = [bm.verts.new((x, y, -h / 2.0)) for (x, y) in pts]
    bm.faces.new(list(reversed(bot_verts)))
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    top_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top_verts, vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])

    if bevel_z > 0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel_z, segments=3, affect="EDGES", clamp_overlap=True)

    bm.to_mesh(mesh)
    bm.free()
    apply_box_uv(mesh, loc, uv_scale)
    return link_obj(name, mesh, mat, loc=loc, col=col, smooth=True, weighted=weighted)


def add_rounded_band(name, w, d, h, corner_r, thick, loc, mat, col):
    """Creates a flush metallic perimeter banding ring wrapping around a rounded-corner slab."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    segs = 6
    rings = []
    for rad_off, z_off in [
        (0.0, -h / 2.0),
        (thick, -h / 2.0 + 0.0015),
        (thick, h / 2.0 - 0.0015),
        (0.0, h / 2.0),
    ]:
        hw = w / 2.0 + rad_off
        hd = d / 2.0 + rad_off
        r = min(corner_r + rad_off, hw * 0.4, hd * 0.4)
        corners = [
            (hw - r, hd - r, 0.0, math.pi / 2),
            (-hw + r, hd - r, math.pi / 2, math.pi),
            (-hw + r, -hd + r, math.pi, 1.5 * math.pi),
            (hw - r, -hd + r, 1.5 * math.pi, 2.0 * math.pi),
        ]
        ring = []
        for cx, cy, a0, a1 in corners:
            for i in range(segs):
                a = a0 + (a1 - a0) * i / segs
                ring.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z_off)))
        rings.append(ring)
    n = len(rings[0])
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    return link_obj(name, mesh, mat, loc=loc, col=col, smooth=True)


def add_lathe(name, profile, loc, mat, col, segs=40, rot=(0, 0, 0), rib_amp=0.0, rib_count=0):
    """Revolves a list of (radius, z) pairs around local Z; optional sinusoidal vertical ribs for fluted glass/columns."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            ring = []
            for i in range(segs):
                a = 2.0 * math.pi * i / segs
                rr = r + (rib_amp * math.cos(a * rib_count) if rib_count > 0 else 0.0)
                ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
            rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            c = r0[0]
            for i in range(segs):
                bm.faces.new((c, r1[(i + 1) % segs], r1[i]))
        elif len(r0) > 1 and len(r1) == 1:
            c = r1[0]
            for i in range(segs):
                bm.faces.new((r0[i], r0[(i + 1) % segs], c))
        elif len(r0) > 1 and len(r1) > 1:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    apply_box_uv(mesh, loc, 2.0)
    return link_obj(name, mesh, mat, loc=loc, rot=rot, col=col, smooth=True)


def add_box(name, size, loc, mat, col, bevel=0.002, segs=2, rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    apply_box_uv(mesh, loc, 1.5)
    return link_obj(name, mesh, mat, loc=loc, rot=rot, col=col, smooth=True)


def add_draped_runner(name, run_w, table_d, table_h, drop, loc_x, mat, col):
    """Builds a softly draped woven linen runner with natural curve over both ±Y table edges & subtle fabric ripples."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    hd = table_d / 2.0
    thick = 0.0032
    r_curve = 0.015

    # Build longitudinal centerline path (y, z) from -Y drop -> top -> +Y drop
    pts_yz = []
    # Back (-Y) hanging skirt (bottom to curve start)
    n_drop = 6
    for i in range(n_drop):
        t = i / n_drop
        z = table_h - drop + t * (drop - r_curve)
        y = -(hd + 0.005) - 0.004 * (1.0 - t)  # gentle natural gravity hang flare
        pts_yz.append((y, z))
    # Back (-Y) smooth curve over marble edge
    for i in range(6):
        a = math.pi - (math.pi / 2.0) * (i / 5.0)
        y = -(hd - r_curve) + (r_curve + 0.004) * math.cos(a)
        z = (table_h - r_curve) + (r_curve + 0.003) * math.sin(a)
        pts_yz.append((y, z))
    # Flat top across marble table with ultra-subtle micro-undulation
    n_top = 14
    for i in range(1, n_top):
        t = i / n_top
        y = -(hd - r_curve) + t * (table_d - 2 * r_curve)
        z = table_h + 0.0028 + 0.0005 * math.sin(t * math.pi * 3.0)
        pts_yz.append((y, z))
    # Front (+Y) smooth curve over marble edge
    for i in range(6):
        a = math.pi / 2.0 - (math.pi / 2.0) * (i / 5.0)
        y = (hd - r_curve) + (r_curve + 0.004) * math.cos(a)
        z = (table_h - r_curve) + (r_curve + 0.003) * math.sin(a)
        pts_yz.append((y, z))
    # Front (+Y) hanging skirt (curve end to bottom)
    for i in range(1, n_drop + 1):
        t = i / n_drop
        z = (table_h - r_curve) - t * (drop - r_curve)
        y = (hd + 0.005) + 0.004 * t
        pts_yz.append((y, z))

    nx = 10
    rows_top = []
    for pi, (y, z) in enumerate(pts_yz):
        row = []
        hanging = z < table_h - 0.008
        for ix in range(nx + 1):
            u = ix / nx
            x = loc_x + (u - 0.5) * run_w
            # Gentle drapery wave along hanging ends
            wave = 0.0028 * math.sin(u * math.pi * 3.0) * ((table_h - z) / max(drop, 0.01)) if hanging else 0.0
            dy = wave * (1.0 if y > 0 else -1.0)
            row.append(bm.verts.new((x, y + dy, z)))
        rows_top.append(row)

    for r in range(len(rows_top) - 1):
        for c in range(nx):
            bm.faces.new((rows_top[r][c], rows_top[r][c + 1], rows_top[r + 1][c + 1], rows_top[r + 1][c]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    # Clean planar/arc UV mapping for crisp linen weave
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv_layer.data[li].uv = (v.x * 3.2, (v.y + (table_h - v.z)) * 3.2)

    obj = link_obj(name, mesh, mat, col=col, smooth=True)
    sol = obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = thick
    sol.offset = -1.0
    return obj


def add_sculpted_cutlery(prefix, x, y, z, face_sign, mat_steel, col):
    """Builds realistic fine-dining dinner knife (right), 4-tine fork (left) and cupped dessert spoon (top)."""
    # Local orientation: guest sits on side `face_sign` (+1 = +Y side looking -Y; -1 = -Y side looking +Y)
    # Right of guest when facing table center: rx = -face_sign (since guest at +Y looks -Y, their right is -X? Wait:
    # Guest at +Y looking -Y: forward=(0,-1), up=(0,0,1), right = forward x up = (-1, 0, 0)!
    # Guest at -Y looking +Y: forward=(0,+1), right = (+1, 0, 0)!)
    rx = -face_sign
    yaw = math.pi if face_sign > 0 else 0.0  # local +Y points AWAY from guest toward table center

    def place_mesh(nm, bm, lx, ly, lz):
        mesh = bpy.data.meshes.new(nm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(mesh)
        bm.free()
        wx = x + lx * math.cos(yaw) - ly * math.sin(yaw)
        wy = y + lx * math.sin(yaw) + ly * math.cos(yaw)
        return link_obj(nm, mesh, mat_steel, loc=(wx, wy, z + lz), rot=(0, 0, yaw), col=col, smooth=True)

    # 1. Dinner Knife (to guest's right, lx = +0.175)
    bm = bmesh.new()
    # Ergonomic tapered teardrop handle (y = -0.105 .. 0.005) + bolster + sleek curved blade (0.005 .. +0.105)
    knife_sec = [
        (-0.105, 0.006, 0.0022, 0.004),
        (-0.085, 0.0085, 0.0038, 0.0045),
        (-0.025, 0.0062, 0.0035, 0.0042),
        (0.002, 0.0055, 0.0040, 0.0045),   # bolster
        (0.010, 0.0072, 0.0014, 0.0038),   # blade heel
        (0.078, 0.0070, 0.0011, 0.0035),   # blade mid
        (0.098, 0.0046, 0.0009, 0.0035),   # blade taper
        (0.106, 0.0012, 0.0006, 0.0035),   # rounded tip
    ]
    rings = []
    for yy, hw, hh, zz in knife_sec:
        ring = [
            bm.verts.new((-hw, yy, zz)),
            bm.verts.new((0.0, yy, zz + hh)),
            bm.verts.new((hw, yy, zz)),
            bm.verts.new((0.0, yy, zz - hh * 0.7)),
        ]
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    place_mesh(f"{prefix}_Knife", bm, 0.178, 0.0, 0.0)

    # 2. Dinner Fork with 4 sculpted tines (to guest's left, lx = -0.178)
    bm = bmesh.new()
    fork_sec = [
        (-0.100, 0.0055, 0.0020, 0.0045),
        (-0.080, 0.0082, 0.0028, 0.0050),
        (-0.015, 0.0042, 0.0022, 0.0035),  # slim neck
        (0.018, 0.0050, 0.0018, 0.0028),   # curved dip
        (0.032, 0.0125, 0.0014, 0.0036),   # shoulder
        (0.044, 0.0130, 0.0012, 0.0048),   # tine root
    ]
    rings = []
    for yy, hw, hh, zz in fork_sec:
        rings.append([
            bm.verts.new((-hw, yy, zz)),
            bm.verts.new((0.0, yy, zz + hh)),
            bm.verts.new((hw, yy, zz)),
            bm.verts.new((0.0, yy, zz - hh)),
        ])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    # 4 individual tapered tines extending from y = 0.042 .. 0.095
    for ti in range(4):
        tx = -0.0102 + ti * 0.0068
        tr = [
            (0.041, 0.0016, 0.0012, 0.0046),
            (0.072, 0.0013, 0.0010, 0.0068),
            (0.095, 0.0005, 0.0005, 0.0095),
        ]
        trings = []
        for yy, tw, th, zz in tr:
            trings.append([
                bm.verts.new((tx - tw, yy, zz)),
                bm.verts.new((tx, yy, zz + th)),
                bm.verts.new((tx + tw, yy, zz)),
                bm.verts.new((tx, yy, zz - th)),
            ])
        for k in range(len(trings) - 1):
            a, b = trings[k], trings[k + 1]
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(trings[-1])
    place_mesh(f"{prefix}_Fork", bm, -0.178, 0.0, 0.0)


def add_place_setting(prefix, px, py, table_h, face_sign, mats, col):
    """Complete fine-dining setting: gold-rimmed charger + starter plate, folded linen napkin & brass ring,
    sculpted knife & 4-tine fork, crystal stemmed wine glass & tumbler."""
    # 1. Charger Plate (Ø 270 mm) + gold outer rim fillet
    add_lathe(f"{prefix}_Charger", [
        (0.0, 0.002), (0.076, 0.002), (0.080, 0.0), (0.088, 0.0),
        (0.092, 0.005), (0.114, 0.012), (0.133, 0.018), (0.135, 0.020),
        (0.131, 0.022), (0.106, 0.014), (0.086, 0.008), (0.0, 0.0075),
    ], (px, py, table_h), mats["porcelain"], col, segs=44)
    add_lathe(f"{prefix}_ChargerRimGold", [
        (0.1315, 0.0218), (0.1354, 0.0202), (0.1354, 0.0190), (0.1315, 0.0208)
    ], (px, py, table_h), mats["brass"], col, segs=44)

    # 2. Starter / Salad Plate (Ø 195 mm) nested inside charger + gold rim
    add_lathe(f"{prefix}_StarterPlate", [
        (0.0, 0.0095), (0.055, 0.0095), (0.059, 0.0082), (0.064, 0.0082),
        (0.070, 0.013), (0.095, 0.021), (0.098, 0.023), (0.094, 0.0245),
        (0.066, 0.015), (0.0, 0.0145),
    ], (px, py, table_h), mats["porcelain"], col, segs=40)
    add_lathe(f"{prefix}_StarterRimGold", [
        (0.0942, 0.0246), (0.0983, 0.0232), (0.0983, 0.0222), (0.0942, 0.0236)
    ], (px, py, table_h), mats["brass"], col, segs=40)

    # 3. Folded Linen Napkin neatly clasped inside an oval turned antique brass napkin ring
    add_box(f"{prefix}_Napkin", (0.072, 0.155, 0.014), (px, py, table_h + 0.0225),
            mats["napkin"], col, bevel=0.0055, segs=3)
    ring_obj = add_lathe(f"{prefix}_NapkinRing", [
        (0.024, -0.015), (0.0265, -0.015), (0.0272, 0.0), (0.0265, 0.015), (0.024, 0.015), (0.024, -0.015)
    ], (px, py, table_h + 0.0225), mats["brass"], col, segs=32, rot=(math.pi / 2, 0, 0))
    ring_obj.scale = (1.58, 1.0, 0.42)

    # 4. Sculpted Cutlery (knife on guest's right, 4-tine fork on guest's left)
    add_sculpted_cutlery(prefix, px, py, table_h, face_sign, mats["steel"], col)

    # 5. Crystal Stemmed Bordeaux Wine Glass + Water Tumbler above right of plate
    yaw = math.pi if face_sign > 0 else 0.0
    gx1 = px + 0.132 * math.cos(yaw) - 0.135 * math.sin(yaw)
    gy1 = py + 0.132 * math.sin(yaw) + 0.135 * math.cos(yaw)
    add_lathe(f"{prefix}_WineGlass", [
        (0.0, 0.002), (0.036, 0.0), (0.037, 0.0025), (0.007, 0.007),
        (0.0036, 0.016), (0.0034, 0.096), (0.0065, 0.105),
        (0.024, 0.116), (0.039, 0.142), (0.042, 0.172), (0.038, 0.202), (0.034, 0.222),
        (0.0325, 0.222), (0.036, 0.200), (0.0395, 0.172), (0.036, 0.142), (0.021, 0.118), (0.0, 0.108)
    ], (gx1, gy1, table_h), mats["crystal"], col, segs=32)

    gx2 = px + 0.198 * math.cos(yaw) - 0.088 * math.sin(yaw)
    gy2 = py + 0.198 * math.sin(yaw) + 0.088 * math.cos(yaw)
    add_lathe(f"{prefix}_Tumbler", [
        (0.0, 0.0), (0.028, 0.0), (0.030, 0.005), (0.034, 0.092),
        (0.032, 0.092), (0.028, 0.015), (0.0, 0.014)
    ], (gx2, gy2, table_h), mats["crystal"], col, segs=28)


def add_ribbed_table_lamp(prefix, lx, ly, table_h, mats, col):
    """Bespoke cordless Indochine antique brass table lamp with 24-rib frosted opal glass dome & glowing core."""
    # Stepped antique brass base + tapered fluted brass stem + shade gallery collar
    add_lathe(f"{prefix}_LampBase", [
        (0.0, 0.0), (0.056, 0.0), (0.058, 0.005), (0.054, 0.012),
        (0.044, 0.016), (0.038, 0.024), (0.016, 0.036),
        (0.011, 0.052), (0.010, 0.142), (0.016, 0.150),
        (0.038, 0.156), (0.042, 0.162), (0.0, 0.162)
    ], (lx, ly, table_h), mats["brass"], col, segs=36)
    # Dark bronze mid-ring accent on foot
    add_lathe(f"{prefix}_LampRing", [
        (0.044, 0.014), (0.0465, 0.015), (0.0465, 0.019), (0.044, 0.020)
    ], (lx, ly, table_h), mats["bronze"], col, segs=32)
    # 24-rib sculpted frosted opal glass bell shade (catches golden warm light!)
    add_lathe(f"{prefix}_LampShade", [
        (0.072, 0.148), (0.076, 0.156), (0.074, 0.184), (0.064, 0.218),
        (0.044, 0.242), (0.018, 0.254), (0.010, 0.256), (0.0, 0.256)
    ], (lx, ly, table_h), mats["opal"], col, segs=72, rib_amp=0.0022, rib_count=24)
    # Brass rim collar + turned top finial
    add_lathe(f"{prefix}_LampTopFinial", [
        (0.016, 0.254), (0.018, 0.258), (0.010, 0.262), (0.009, 0.270), (0.003, 0.276), (0.0, 0.277)
    ], (lx, ly, table_h), mats["brass"], col, segs=24)
    # Warm 2700K internal glowing bulb core
    add_lathe(f"{prefix}_LampCore", [
        (0.0, 0.168), (0.018, 0.175), (0.024, 0.195), (0.018, 0.218), (0.0, 0.226)
    ], (lx, ly, table_h), mats["led"], col, segs=20)


def build_desat_linen(name, tint, uv_scale=1.5):
    """Builds warm woven linen from rough_linen normal/roughness + desaturated diffuse so tint stays true warm oatmeal/ivory."""
    mat = st.build_pbr_tex_material(
        name, "rough_linen", tint=tint, rough_scale=0.96, normal_strength=0.52,
        clearcoat=0.0, uv_scale=uv_scale
    )
    nt = mat.node_tree
    for n in nt.nodes:
        if n.type == "MIX" and n.blend_type == "MULTIPLY":
            src_sock = n.inputs["A"].links[0].from_socket if n.inputs["A"].links else None
            if src_sock:
                hsv = nt.nodes.new("ShaderNodeHueSaturation")
                hsv.inputs["Saturation"].default_value = 0.05
                hsv.inputs["Value"].default_value = 1.25
                nt.links.new(src_sock, hsv.inputs["Color"])
                nt.links.new(hsv.outputs["Color"], n.inputs["A"])
            break
    return mat


def create_materials():
    mat_marble = st.build_pbr_tex_material(
        "Table_Marble_Cream", "marble_01",
        tint=(0.96, 0.92, 0.86), rough_scale=0.54, normal_strength=0.12,
        clearcoat=0.60, clearcoat_rough=0.07, uv_scale=0.42
    )
    mat_walnut = st.build_pbr_tex_material(
        "Table_Walnut_Dark", "smoked_walnut_veneer",
        tint=(0.34, 0.23, 0.16), rough_scale=0.84, normal_strength=0.45,
        clearcoat=0.30, clearcoat_rough=0.22, uv_scale=1.5
    )
    mat_runner = build_desat_linen("Table_Linen_Runner", tint=(0.74, 0.67, 0.56), uv_scale=1.5)
    mat_napkin = build_desat_linen("Table_Linen_Napkin", tint=(0.94, 0.90, 0.83), uv_scale=1.9)
    mat_brass = st.build_metal_material("Table_Antique_Brass", (0.76, 0.58, 0.30), metallic=0.95, roughness=0.26)
    mat_bronze = st.build_metal_material("Table_Dark_Bronze", (0.14, 0.11, 0.09), metallic=0.78, roughness=0.38)
    mat_steel = st.build_metal_material("Table_Cutlery_Steel", (0.86, 0.86, 0.84), metallic=0.98, roughness=0.14)
    mat_porcelain = st.build_metal_material("Table_Porcelain", (0.94, 0.92, 0.88), metallic=0.0, roughness=0.16, clearcoat=0.85)
    mat_crystal = st.build_glass_material("Table_Crystal_Glass", tint=(0.96, 0.98, 0.98), roughness=0.02, ior=1.52, alpha=0.20)
    # Frosted opal ribbed shade with warm self-emission so it glows both in Light & Dark modes!
    mat_opal = bpy.data.materials.new("Table_Opal_Ribbed")
    mat_opal.use_nodes = True
    bsdf = mat_opal.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.98, 0.94, 0.86, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Coat Weight"].default_value = 0.55
    bsdf.inputs["Coat Roughness"].default_value = 0.08
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.84, 0.56, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 1.65

    mat_led = st.build_emissive_material("Table_Lamp_Core", (1.0, 0.86, 0.60), strength=6.5)
    mat_celadon = st.build_metal_material("Table_Celadon_Vase", (0.28, 0.42, 0.38), metallic=0.0, roughness=0.18, clearcoat=0.9)

    return {
        "marble": mat_marble, "walnut": mat_walnut, "runner": mat_runner, "napkin": mat_napkin,
        "brass": mat_brass, "bronze": mat_bronze, "steel": mat_steel, "porcelain": mat_porcelain,
        "crystal": mat_crystal, "opal": mat_opal, "led": mat_led, "celadon": mat_celadon,
    }


def build_dining_table(W, D, H, collection_name, mats):
    """Builds a true-to-scale Indochine dining table (W=0.80 or 1.20, D=0.80, H=0.75)."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    is_wide = W >= 1.05

    # 1. Cream Calacatta Marble Tabletop (Z = 0.718 .. 0.750) + Flush Brushed Brass Edge Band + Walnut Apron
    top_t = 0.032
    top_zc = H - top_t / 2.0
    add_rounded_slab("MarbleTop", W - 0.005, D - 0.005, top_t, corner_r=0.022, bevel_z=0.004,
                     loc=(0, 0, top_zc), mat=mats["marble"], col=col, uv_scale=0.42)
    add_rounded_band("BrassEdgeBand", W - 0.006, D - 0.006, 0.018, corner_r=0.022, thick=0.0032,
                     loc=(0, 0, top_zc - 0.002), mat=mats["brass"], col=col)
    # Recessed smoked walnut under-apron frame (Z = 0.674 .. 0.718)
    add_rounded_slab("WalnutApron", W - 0.085, D - 0.085, 0.044, corner_r=0.018, bevel_z=0.002,
                     loc=(0, 0, H - top_t - 0.022), mat=mats["walnut"], col=col, uv_scale=1.5)

    # 2. Sculpted Indochine Pedestal Base (single column for 800, twin column + brass stretcher for 1200)
    base_w = 0.78 if is_wide else 0.46
    base_d = 0.46
    # 4 low-profile brass leveling feet (Z = 0 .. 0.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_lathe(f"Glide_{sx}_{sy}", [(0.0, 0.0), (0.018, 0.0), (0.016, 0.008), (0.0, 0.008)],
                      (sx * (base_w / 2 - 0.045), sy * (base_d / 2 - 0.045), 0.0), mats["brass"], col, segs=18)
    # 2-tier stepped beveled dark-bronze plinth + inlaid brass reveal strip
    add_rounded_slab("PlinthLower", base_w, base_d, 0.028, corner_r=0.024, bevel_z=0.0035,
                     loc=(0, 0, 0.008 + 0.014), mat=mats["bronze"], col=col)
    add_rounded_band("PlinthBrassTrim", base_w - 0.042, base_d - 0.042, 0.006, corner_r=0.020, thick=0.0025,
                     loc=(0, 0, 0.039), mat=mats["brass"], col=col)
    add_rounded_slab("PlinthUpper", base_w - 0.055, base_d - 0.055, 0.022, corner_r=0.018, bevel_z=0.003,
                     loc=(0, 0, 0.036 + 0.011), mat=mats["walnut"], col=col)

    col_xs = (-0.23, 0.23) if is_wide else (0.0,)
    for ci, cx in enumerate(col_xs):
        # Sculpted fluted walnut/bronze pedestal shaft with turned brass foot & capital collars
        add_lathe(f"PedestalFootBrass_{ci}", [
            (0.088, 0.056), (0.090, 0.062), (0.072, 0.078), (0.064, 0.094), (0.056, 0.098)
        ], (cx, 0, 0), mats["brass"], col, segs=36)
        add_lathe(f"PedestalShaft_{ci}", [
            (0.056, 0.096), (0.052, 0.140), (0.044, 0.380), (0.048, 0.560), (0.056, 0.612)
        ], (cx, 0, 0), mats["bronze"], col, segs=48, rib_amp=0.0022, rib_count=16)
        add_lathe(f"PedestalMidRing_{ci}", [
            (0.045, 0.365), (0.054, 0.374), (0.054, 0.386), (0.045, 0.395)
        ], (cx, 0, 0), mats["brass"], col, segs=32)
        add_lathe(f"PedestalCapBrass_{ci}", [
            (0.056, 0.610), (0.066, 0.625), (0.086, 0.650), (0.092, 0.668), (0.0, 0.674)
        ], (cx, 0, 0), mats["brass"], col, segs=36)

    if is_wide:
        # Horizontal antique brass tie-stretcher uniting the twin columns
        add_lathe("TwinStretcher", [
            (0.014, -0.23), (0.014, 0.23)
        ], (0, 0, 0.145), mats["brass"], col, segs=20, rot=(0, math.pi / 2, 0))

    # 3. Draped Woven Linen Table Runner (runs across D = ±Y so touching 800 tables along X never clip!)
    if is_wide:
        # Two balanced runners aligned under the two pairs of place settings on the 1200 table!
        for ri, rx in enumerate((-0.29, 0.29)):
            add_draped_runner(f"LinenRunner_{ri}", 0.28, D, H, drop=0.082, loc_x=rx, mat=mats["runner"], col=col)
    else:
        add_draped_runner("LinenRunner", 0.28, D, H, drop=0.082, loc_x=0.0, mat=mats["runner"], col=col)

    # 4. Fine-Dining Place Settings
    seat_xs = (-0.29, 0.29) if is_wide else (0.0,)
    for si, sx in enumerate(seat_xs):
        for side_lbl, face_sign in (("N", 1), ("S", -1)):
            add_place_setting(f"Set_{si}_{side_lbl}", sx, face_sign * 0.235, H, face_sign, mats, col)

    # 5. Centerpiece Cordless Ribbed-Glass Brass Table Lamp (+ miniature celadon bud vase on 1200 table)
    add_ribbed_table_lamp("Center", 0.0, 0.0, H, mats, col)
    if is_wide:
        add_lathe("BudVase", [
            (0.0, 0.0), (0.024, 0.0), (0.026, 0.008), (0.036, 0.045),
            (0.034, 0.082), (0.018, 0.115), (0.016, 0.138), (0.020, 0.144), (0.015, 0.144), (0.013, 0.115)
        ], (0.145, 0.025, H), mats["celadon"], col, segs=32)

    return col


def build_old_procedural_table(collection_name="OldProceduralTable"):
    """Rebuilds the exact current procedural dining_table_2 (Furniture.tsx L435-446) for honest Before vs After!"""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.80, 0.80, 0.75
    m_cream = st.build_metal_material("OldCream", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.45)
    m_oak = st.build_metal_material("OldOak", (0.36, 0.25, 0.18), metallic=0.0, roughness=0.55)
    m_dark = st.build_metal_material("OldDark", (0.18, 0.13, 0.09), metallic=0.0, roughness=0.55)
    m_run = st.build_metal_material("OldRun", (0.65, 0.64, 0.54), metallic=0.0, roughness=0.85)
    m_steel = st.build_metal_material("OldSteel", (0.72, 0.75, 0.74), metallic=0.72, roughness=0.28)
    m_gold = st.build_metal_material("OldGold", (0.70, 0.56, 0.32), metallic=0.85, roughness=0.30)
    m_porc = st.build_metal_material("OldPorc", (0.94, 0.92, 0.88), metallic=0.0, roughness=0.25)
    m_glow = st.build_emissive_material("OldGlobe", (1.0, 0.88, 0.68), strength=2.4)

    add_box("OldTop", (W, D, 0.07), (0, 0, H - 0.035), m_cream, col, bevel=0.008)
    add_box("OldApron", (W * 0.93, D * 0.93, 0.045), (0, 0, H - 0.09), m_oak, col, bevel=0.005)
    add_lathe("OldPost", [(0.065, 0.055), (0.045, H - 0.10)], (0, 0, 0), m_dark, col, segs=24)
    add_box("OldBase", (W * 0.6, D * 0.6, 0.045), (0, 0, 0.035), m_dark, col, bevel=0.006)
    add_box("OldRunner", (W * 0.33, D * 0.95, 0.012), (0, 0, H + 0.006), m_run, col, bevel=0.002)
    for s in (-1, 1):
        add_lathe(f"OldPlate_{s}", [(0, 0), (0.13, 0.018), (0.125, 0.021), (0, 0.008)], (0, s * D * 0.28, H), m_porc, col, segs=28)
        add_box(f"OldKnife_{s}", (0.018, 0.16, 0.009), (W * 0.24, s * D * 0.28, H + 0.012), m_steel, col, bevel=0.001)
        add_box(f"OldFork_{s}", (0.018, 0.16, 0.009), (-W * 0.24, s * D * 0.28, H + 0.012), m_steel, col, bevel=0.001)
    add_lathe("OldLampBase", [(0.05, 0), (0.02, 0.03), (0.012, 0.09), (0.03, 0.11)], (0, 0, H), m_gold, col, segs=24)
    add_lathe("OldLampGlobe", [
        (0, 0.10), (0.042, 0.118), (0.06, 0.16), (0.042, 0.202), (0, 0.22)
    ], (0, 0, H), m_glow, col, segs=24)
    return col


def export_staging_glb(col, glb_path):
    """Exports staging WebP GLB (512px textures for crisp, fast-loading shared furniture instances)."""
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    orig_sizes = []
    for img in bpy.data.images:
        if img.size[0] > 512 and img.filepath and not img.filepath.lower().endswith(".hdr"):
            orig_sizes.append((img, img.size[0], img.size[1]))
            img.scale(512, 512)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_image_format="WEBP",
        export_image_quality=80,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    for img, _, _ in orig_sizes:
        img.reload()
    print(f"[B01] Exported staging GLB -> {glb_path} ({os.path.getsize(glb_path) / 1024:.1f} KB)")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old_800.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_800.png")
    p3 = os.path.join(OUT_DIR, "panel3_closeup.png")
    p4 = os.path.join(OUT_DIR, "panel4_new_1200.png")

    # Panel 1: Current procedural 800x800 baseline
    print("[B01] Rendering Panel 1: Current procedural dining_table_2 baseline...")
    clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_procedural_table()
    _, cam = st.create_studio_backdrop(subject_size=1.05)
    st.aim_camera(cam, (0.0, 0.0, 0.50), azimuth_deg=36, elev_deg=23, dist=2.68, lens=54.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Panels 2 & 3: Proposed 800x800 Indochine Table (Full 3/4 + Tableware Close-up)
    print("[B01] Building & rendering proposed 800x800 Indochine table...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = create_materials()
    col800 = build_dining_table(0.80, 0.80, 0.75, "B01_Table800", mats)
    export_staging_glb(col800, os.path.join(OUT_DIR, "table_dining_800.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.05)

    st.aim_camera(cam, (0.0, 0.0, 0.50), azimuth_deg=36, elev_deg=23, dist=2.68, lens=54.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    print("[B01] Rendering Panel 3: Close-up of ribbed brass lamp, sculpted cutlery, linen runner & marble edge...")
    st.aim_camera(cam, (0.01, 0.10, 0.88), azimuth_deg=36, elev_deg=21, dist=1.12, lens=60.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    # Panel 4: Proposed 1200x800 4-Seat Table (Twin Pedestal + 4 Settings + Celadon Bud Vase)
    print("[B01] Building & rendering proposed 1200x800 4-seat Indochine table...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = create_materials()
    col1200 = build_dining_table(1.20, 0.80, 0.75, "B01_Table1200", mats)
    export_staging_glb(col1200, os.path.join(OUT_DIR, "table_dining_1200.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.30)

    st.aim_camera(cam, (0.0, 0.0, 0.50), azimuth_deg=30, elev_deg=23, dist=3.05, lens=52.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Bàn 800 procedural cũ)",
            "2. ĐỀ XUẤT B01 — Bàn 800×800 (14 bàn)",
            "3. CẬN CẢNH — Đèn gân thủy tinh, dao nĩa, khăn linen",
            "4. ĐỀ XUẤT B01 — Bàn 1200×800 4 chỗ (4 bàn)",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B01 · dining_table_2 (18 bàn ăn)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
