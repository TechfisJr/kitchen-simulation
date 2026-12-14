"""
Proposal Builder for Asset B04: round_decor_table (pdf_flower_table, Ø0.60 x H0.80 m under Crystal Chandelier)
Style: SOLAVITA Warm Indochine Heritage Grand Lobby Centerpiece
  - Ø0.60 x H0.80 m fluted smoked-walnut architectural drum pedestal (28 vertical flutes, 3 turned antique brass
    collars, 2-tier bronze/walnut stepped plinth, seamless Cream Calacatta marble top with flush brass edge band)
  - Carved ebonized rosewood 5-foot display stand + turned ivory-celadon glazed baluster urn with gilt bands
    & twin sculpted antique brass ear handles
  - Full 360° sculpted 3D botanical arrangement: 16 arching curved-midrib tropical orchid leaves, 7 cascading
    Phalaenopsis orchid stems (each with 5-6 multi-petal 3D blossoms + rose-gold labellum + tip buds),
    and 4 slender Indochine blossom twigs with 5-petal pale-blush flowers

Outputs ONLY to staging `blender_studio/proposals/B04_flower_table/` + renders 4-panel Cycles OptiX sheet
into the artifact directory for user approval.
"""
import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

STUDIO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, STUDIO_DIR)
import asset_studio as st
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_b01_dining_table as b01

REPO_ROOT = st.REPO_ROOT
OUT_DIR = os.path.join(REPO_ROOT, "blender_studio", "proposals", "B04_flower_table")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b04_flower_table_review.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def cubic_bezier(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (u**3) * p0 + 3 * (u**2) * t * p1 + 3 * u * (t**2) * p2 + (t**3) * p3


def cubic_bezier_tan(p0, p1, p2, p3, t):
    u = 1.0 - t
    v = 3 * (u**2) * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * (t**2) * (p3 - p2)
    return v.normalized() if v.length > 1e-6 else Vector((0, 0, 1))


def add_curved_tube(bm, pts, radii, segs=7):
    """Appends a smooth tapered 3D tube along `pts` into an existing bmesh."""
    rings = []
    prev_up = Vector((0, 0, 1))
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        if abs(tan.dot(prev_up)) > 0.96:
            prev_up = Vector((1, 0, 0))
        side = tan.cross(prev_up).normalized()
        up = side.cross(tan).normalized()
        prev_up = up
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            p = pt + (side * math.cos(a) + up * math.sin(a)) * rad
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bm.faces.new(rings[-1])


def add_sculpted_leaf(bm, origin, yaw, pitch, length, max_w, droop=0.38):
    """Appends a realistic V-creased, gracefully arching 3D orchid/tropical leaf blade into `bm`."""
    n_len = 9
    # Leaf profile in local space: +Y along length, X across width, Z arch height
    rot_m = Euler((0.0, 0.0, yaw)).to_matrix()
    cos_p, sin_p = math.cos(pitch), math.sin(pitch)
    rows = []
    for i in range(n_len + 1):
        t = i / n_len
        # Organic broad lance silhouette (narrow petiole -> broad belly -> pointed tip)
        w = max_w * math.sin(t * math.pi) ** 0.72 * (1.0 - 0.15 * t)
        # Parabolic upward launch then graceful gravity droop
        ly = t * length
        lz = (t * sin_p - droop * (t ** 2.15)) * length
        # Slight upward cup / midrib V-fold across width
        crease = 0.008 * math.sin(t * math.pi)
        if i == 0 or i == n_len:
            p_loc = Vector((0.0, ly * cos_p, lz))
            rows.append([bm.verts.new(origin + rot_m @ p_loc)])
        else:
            pts = [
                Vector((-w, ly * cos_p, lz + crease)),
                Vector((-w * 0.45, ly * cos_p, lz + crease * 0.25)),
                Vector((0.0, ly * cos_p, lz - crease * 0.35)),
                Vector((w * 0.45, ly * cos_p, lz + crease * 0.25)),
                Vector((w, ly * cos_p, lz + crease)),
            ]
            rows.append([bm.verts.new(origin + rot_m @ q) for q in pts])

    # Connect tip/base fans and quad strips
    for k in range(len(rows) - 1):
        r0, r1 = rows[k], rows[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            for c in range(len(r1) - 1):
                bm.faces.new((r0[0], r1[c], r1[c + 1]))
        elif len(r0) > 1 and len(r1) == 1:
            for c in range(len(r0) - 1):
                bm.faces.new((r0[c], r0[c + 1], r1[0]))
        else:
            for c in range(len(r0) - 1):
                bm.faces.new((r0[c], r0[c + 1], r1[c + 1], r1[c]))


def add_petal(bm, xform, length, width, cup=0.006, reflex=0.008, broad=False):
    """Appends one 3D cupped flower petal (in local +Y length, X width, +Z face) transformed by `xform`."""
    n = 5
    rows = []
    for i in range(n + 1):
        t = i / n
        if broad:
            # Wide butterfly Phalaenopsis lateral petal
            w = width * (math.sin(t * math.pi) ** 0.58) * (0.7 + 0.55 * t)
        else:
            # Pointed sepal / blossom petal
            w = width * (math.sin(t * math.pi) ** 0.78)
        ly = t * length
        # Gentle forward cup then subtle backward reflex at the tip
        lz = cup * math.sin(t * math.pi) - reflex * (t ** 2.2)
        if i == 0 or i == n:
            rows.append([bm.verts.new(xform @ Vector((0.0, ly, lz)))])
        else:
            edge_lift = cup * 0.65 * math.sin(t * math.pi)
            pts = [
                Vector((-w, ly, lz + edge_lift)),
                Vector((0.0, ly, lz)),
                Vector((w, ly, lz + edge_lift)),
            ]
            rows.append([bm.verts.new(xform @ q) for q in pts])
    for k in range(len(rows) - 1):
        r0, r1 = rows[k], rows[k + 1]
        if len(r0) == 1:
            for c in range(len(r1) - 1):
                bm.faces.new((r0[0], r1[c], r1[c + 1]))
        elif len(r1) == 1:
            for c in range(len(r0) - 1):
                bm.faces.new((r0[c], r0[c + 1], r1[0]))
        else:
            for c in range(len(r0) - 1):
                bm.faces.new((r0[c], r0[c + 1], r1[c + 1], r1[c]))


def add_orchid_blossom(bm_petal, bm_lip, bm_gold, pos, forward, up_hint, scale=1.0):
    """Sculpts one full 3D Phalaenopsis orchid flower (3 sepals + 2 broad butterfly petals + rose-gold labellum)."""
    fwd = forward.normalized()
    right = fwd.cross(up_hint)
    if right.length < 1e-4:
        right = fwd.cross(Vector((1, 0, 0)))
    right.normalize()
    up = right.cross(fwd).normalized()
    # Local basis: X = right, Y = up, Z = forward (flower face looks along +Z!)
    basis = Matrix((
        (right.x, up.x, fwd.x, pos.x),
        (right.y, up.y, fwd.y, pos.y),
        (right.z, up.z, fwd.z, pos.z),
        (0.0, 0.0, 0.0, 1.0),
    ))

    def rot_local(angle_deg, tilt_deg):
        return basis @ Matrix.Rotation(math.radians(angle_deg), 4, "Z") @ Matrix.Rotation(math.radians(tilt_deg), 4, "X")

    # 3 back sepals (top 0°, lower-left 128°, lower-right -128°), slightly angled forward
    for deg in (0.0, 128.0, -128.0):
        add_petal(bm_petal, rot_local(deg, -10.0), 0.046 * scale, 0.017 * scale, cup=0.004 * scale, reflex=0.009 * scale, broad=False)
    # 2 large iconic butterfly lateral petals (left +72°, right -72°)
    for deg in (72.0, -72.0):
        add_petal(bm_petal, rot_local(deg, 6.0), 0.048 * scale, 0.027 * scale, cup=0.005 * scale, reflex=0.007 * scale, broad=True)
    # Sculpted rose-coral lower lip (labellum) curving forward
    add_petal(bm_lip, rot_local(180.0, 32.0), 0.024 * scale, 0.011 * scale, cup=0.006 * scale, reflex=0.002 * scale, broad=False)
    # Side cheeks of lip + golden column heart
    for deg in (148.0, -148.0):
        add_petal(bm_lip, rot_local(deg, 38.0), 0.014 * scale, 0.006 * scale, cup=0.003 * scale, reflex=0.0, broad=False)
    res = bmesh.ops.create_icosphere(bm_gold, subdivisions=1, radius=0.0055 * scale)
    bmesh.ops.transform(bm_gold, matrix=basis @ Matrix.Translation((0, 0, 0.005 * scale)), verts=res["verts"])


def add_blossom_flower(bm_blush, bm_gold, pos, forward, scale=1.0):
    """Delicate 5-petal Indochine peach/magnolia blossom along slender woody accent branches."""
    fwd = forward.normalized()
    up_hint = Vector((0, 0, 1)) if abs(fwd.z) < 0.92 else Vector((1, 0, 0))
    right = fwd.cross(up_hint).normalized()
    up = right.cross(fwd).normalized()
    basis = Matrix((
        (right.x, up.x, fwd.x, pos.x),
        (right.y, up.y, fwd.y, pos.y),
        (right.z, up.z, fwd.z, pos.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    for k in range(5):
        deg = k * 72.0
        xf = basis @ Matrix.Rotation(math.radians(deg), 4, "Z") @ Matrix.Rotation(math.radians(22.0), 4, "X")
        add_petal(bm_blush, xf, 0.024 * scale, 0.012 * scale, cup=0.005 * scale, reflex=0.002 * scale, broad=True)
    res = bmesh.ops.create_icosphere(bm_gold, subdivisions=1, radius=0.004 * scale)
    bmesh.ops.transform(bm_gold, matrix=basis @ Matrix.Translation((0, 0, 0.003 * scale)), verts=res["verts"])


def create_b04_materials():
    base = b01.create_materials()
    # Rich dark espresso-walnut for drum & plinth matching SOLAVITA Warm Indochine #5c4330
    base["walnut"] = st.build_pbr_tex_material(
        "B04_Walnut_Espresso", "smoked_walnut_veneer",
        tint=(0.25, 0.16, 0.11), rough_scale=0.82, normal_strength=0.42,
        clearcoat=0.34, clearcoat_rough=0.20, uv_scale=1.2
    )
    # Rich porcelain urn: warm ivory-cream satin ceramic + carved ebonized rosewood stand
    mat_urn = st.build_metal_material("B04_Porcelain_Urn", (0.91, 0.88, 0.81), metallic=0.0, roughness=0.14, clearcoat=0.92)
    mat_ebony = st.build_pbr_tex_material(
        "B04_Ebony_Stand", "smoked_walnut_veneer",
        tint=(0.12, 0.08, 0.06), rough_scale=0.72, normal_strength=0.35,
        clearcoat=0.45, clearcoat_rough=0.18, uv_scale=2.0
    )
    mat_moss = st.build_metal_material("B04_Moss_Bed", (0.10, 0.17, 0.08), metallic=0.0, roughness=0.95)
    mat_stem = st.build_metal_material("B04_Orchid_Stem", (0.11, 0.22, 0.09), metallic=0.0, roughness=0.52)
    mat_twig = st.build_metal_material("B04_Blossom_Twig", (0.18, 0.12, 0.08), metallic=0.0, roughness=0.76)
    # Deep velvety botanical emerald-green leaves (low specular so zero plastic sheen, double-sided for glTF!)
    mat_leaf = st.build_metal_material("B04_Botanical_Leaf", (0.055, 0.155, 0.062), metallic=0.0, roughness=0.48, clearcoat=0.10)
    mat_leaf.use_backface_culling = False

    # Creamy-white satin orchid petals with delicate subsurface warmth (double-sided for glTF!)
    mat_orchid = bpy.data.materials.new("B04_Orchid_Petal")
    mat_orchid.use_nodes = True
    mat_orchid.use_backface_culling = False
    bsdf = mat_orchid.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.97, 0.94, 0.88, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.42
    bsdf.inputs["Subsurface Weight"].default_value = 0.35
    bsdf.inputs["Subsurface Scale"].default_value = 0.008

    # Soft blush-rose orchid labellum & peach blossom petals (double-sided for glTF!)
    mat_lip = bpy.data.materials.new("B04_Orchid_Lip")
    mat_lip.use_nodes = True
    mat_lip.use_backface_culling = False
    bsdf2 = mat_lip.node_tree.nodes.get("Principled BSDF")
    bsdf2.inputs["Base Color"].default_value = (0.82, 0.45, 0.44, 1.0)
    bsdf2.inputs["Roughness"].default_value = 0.45
    bsdf2.inputs["Subsurface Weight"].default_value = 0.22

    mat_blush = bpy.data.materials.new("B04_Blush_Blossom")
    mat_blush.use_nodes = True
    mat_blush.use_backface_culling = False
    bsdf3 = mat_blush.node_tree.nodes.get("Principled BSDF")
    bsdf3.inputs["Base Color"].default_value = (0.95, 0.78, 0.76, 1.0)
    bsdf3.inputs["Roughness"].default_value = 0.42
    bsdf3.inputs["Subsurface Weight"].default_value = 0.28

    mat_pollen = st.build_metal_material("B04_Pollen_Gold", (0.94, 0.70, 0.20), metallic=0.0, roughness=0.58)

    base.update({
        "urn": mat_urn, "ebony": mat_ebony, "moss": mat_moss,
        "stem": mat_stem, "twig": mat_twig, "leaf": mat_leaf,
        "orchid": mat_orchid, "lip": mat_lip, "blush": mat_blush, "pollen": mat_pollen,
    })
    return base


def build_b04_flower_table(collection_name="B04_FlowerTable", mats=None):
    """Builds Ø0.60 x H0.80 m Indochine fluted drum pedestal + heritage porcelain urn + 360° sculpted orchid arrangement."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    R, H = 0.30, 0.80

    # =========================================================================
    # 1. INDOCHINE FLUTED WALNUT & BRASS ARCHITECTURAL DRUM PEDESTAL (Z = 0..0.80)
    # =========================================================================
    # 6 low-profile antique brass glides
    for k in range(6):
        a = k * math.pi / 3.0
        b01.add_lathe(f"Glide_{k}", [(0, 0), (0.016, 0), (0.014, 0.008), (0, 0.008)],
                      (0.21 * math.cos(a), 0.21 * math.sin(a), 0.0), mats["brass"], col, segs=16)

    # 2-tier circular stepped plinth: dark bronze lower (Ø0.50 m) + inlaid brass reveal + smoked walnut upper (Ø0.44 m)
    b01.add_lathe("PlinthLower", [
        (0.0, 0.008), (0.248, 0.008), (0.252, 0.013), (0.250, 0.044), (0.244, 0.048), (0.0, 0.048)
    ], (0, 0, 0), mats["bronze"], col, segs=64)
    b01.add_lathe("PlinthBrassReveal", [
        (0.222, 0.046), (0.228, 0.048), (0.228, 0.055), (0.222, 0.057)
    ], (0, 0, 0), mats["brass"], col, segs=64)
    pl_up = b01.add_lathe("PlinthUpper", [
        (0.0, 0.048), (0.218, 0.048), (0.221, 0.052), (0.215, 0.084), (0.208, 0.088), (0.0, 0.088)
    ], (0, 0, 0), mats["walnut"], col, segs=64)
    b01.apply_box_uv(pl_up.data, (0, 0, 0), 1.6)

    # Broad stepped antique brass base collar
    b01.add_lathe("DrumFootBrass", [
        (0.194, 0.086), (0.198, 0.092), (0.184, 0.114), (0.175, 0.130), (0.170, 0.134)
    ], (0, 0, 0), mats["brass"], col, segs=56)

    # Grand 28-flute smoked walnut drum shaft (subtle classical entasis curve + VERTICAL wood grain UVs!)
    drum = b01.add_lathe("DrumWalnutFluted", [
        (0.170, 0.130), (0.165, 0.185), (0.154, 0.420), (0.162, 0.640), (0.174, 0.708)
    ], (0, 0, 0), mats["walnut"], col, segs=112, rib_amp=0.0062, rib_count=28)
    # Cylindrical vertical-grain UV mapping: U = Z (along wood grain!), V = circumference
    uv_l = drum.data.uv_layers[0]
    for poly in drum.data.polygons:
        for li in poly.loop_indices:
            v = drum.data.vertices[drum.data.loops[li].vertex_index].co
            ang = math.atan2(v.y, v.x)
            uv_l.data[li].uv = (v.z * 1.4, ang * 0.28)

    # Delicate twin-bead antique brass waist collar at Z = 0.42 m
    b01.add_lathe("DrumWaistBrass", [
        (0.156, 0.402), (0.168, 0.408), (0.165, 0.415), (0.171, 0.422),
        (0.165, 0.429), (0.168, 0.436), (0.156, 0.442)
    ], (0, 0, 0), mats["brass"], col, segs=56)

    # Stepped antique brass capital collar transitioning cleanly to tabletop apron
    b01.add_lathe("DrumCapBrass", [
        (0.172, 0.704), (0.185, 0.718), (0.218, 0.738), (0.236, 0.750), (0.0, 0.752)
    ], (0, 0, 0), mats["brass"], col, segs=56)

    # Dark walnut recessed shadow neck right under marble slab (Z = 0.742 .. 0.764)
    neck = b01.add_lathe("TopShadowNeck", [
        (0.0, 0.742), (0.262, 0.742), (0.266, 0.746), (0.266, 0.764), (0.0, 0.764)
    ], (0, 0, 0), mats["walnut"], col, segs=64)
    b01.apply_box_uv(neck.data, (0, 0, 0), 1.5)

    # Seamless Cream Calacatta Marble Tabletop (Ø0.60 m, Z = 0.762 .. 0.800) + Flush Brushed Brass Rim
    top_obj = b01.add_lathe("FlowerMarbleTop", [
        (0.0, 0.762), (R - 0.006, 0.762), (R - 0.002, 0.767),
        (R - 0.002, 0.794), (R - 0.007, 0.800), (0.0, 0.800)
    ], (0, 0, 0), mats["marble"], col, segs=72)
    b01.apply_box_uv(top_obj.data, (0.1, 0.1, 0), 0.48)
    wn = top_obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False

    b01.add_lathe("FlowerBrassRim", [
        (R - 0.003, 0.768), (R + 0.0015, 0.770), (R + 0.0015, 0.791), (R - 0.003, 0.793)
    ], (0, 0, 0), mats["brass"], col, segs=72)

    # =========================================================================
    # 2. CARVED EBONY STAND + HERITAGE GLAZED PORCELAIN URN (Z = 0.80..1.14)
    # =========================================================================
    # Carved circular rosewood display stand with 5 stub legs & brass inlay ring
    b01.add_lathe("UrnStandTop", [
        (0.0, 0.816), (0.106, 0.816), (0.112, 0.822), (0.112, 0.834), (0.104, 0.838), (0.0, 0.838)
    ], (0, 0, 0), mats["ebony"], col, segs=48)
    b01.add_lathe("UrnStandBrass", [
        (0.111, 0.824), (0.1145, 0.825), (0.1145, 0.830), (0.111, 0.831)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    for k in range(5):
        a = k * 2.0 * math.pi / 5.0
        b01.add_box(f"StandFoot_{k}", (0.024, 0.032, 0.022),
                    (0.088 * math.cos(a), 0.088 * math.sin(a), 0.810),
                    mats["ebony"], col, bevel=0.003, rot=(0, 0, a))

    # Turned Heritage Glazed Baluster Urn (Z = 0.836 .. 1.136 m, belly Ø 0.256 m)
    zu = 0.836
    b01.add_lathe("PorcelainUrn", [
        (0.0, 0.0), (0.082, 0.0), (0.086, 0.008), (0.078, 0.024),
        (0.095, 0.055), (0.122, 0.112), (0.128, 0.158), (0.116, 0.205),
        (0.086, 0.242), (0.072, 0.265), (0.076, 0.285), (0.092, 0.298),
        (0.096, 0.304), (0.088, 0.306), (0.076, 0.295), (0.064, 0.265), (0.0, 0.255)
    ], (0, 0, zu), mats["urn"], col, segs=56)

    # 3 Gilt brushed gold decorative bands (foot, shoulder twin bands, flared rim)
    for bi, (br, bz, bh) in enumerate((
        (0.085, 0.011, 0.006),
        (0.120, 0.194, 0.005),
        (0.114, 0.208, 0.004),
        (0.0955, 0.301, 0.005),
    )):
        b01.add_lathe(f"UrnGoldBand_{bi}", [
            (br - 0.001, bz - bh / 2), (br + 0.002, bz - bh / 2 + 0.001),
            (br + 0.002, bz + bh / 2 - 0.001), (br - 0.001, bz + bh / 2)
        ], (0, 0, zu), mats["brass"], col, segs=56)

    # Twin sculpted antique brass scroll ear handles + dangling loose brass rings on the urn shoulder!
    for s in (-1, 1):
        # Scroll lug bracket
        bm_h = bmesh.new()
        pts_h = [
            Vector((s * 0.096, 0, zu + 0.232)),
            Vector((s * 0.132, 0, zu + 0.236)),
            Vector((s * 0.145, 0, zu + 0.212)),
            Vector((s * 0.142, 0, zu + 0.178)),
            Vector((s * 0.122, 0, zu + 0.168)),
        ]
        add_curved_tube(bm_h, pts_h, [0.0065, 0.008, 0.0085, 0.0075, 0.0065], segs=10)
        # Hanging brass ring
        ring_pts = [Vector((s * 0.142, 0.022 * math.cos(a), zu + 0.168 + 0.022 * math.sin(a)))
                    for a in [2 * math.pi * i / 18 for i in range(19)]]
        add_curved_tube(bm_h, ring_pts, [0.0035] * len(ring_pts), segs=8)
        m_h = bpy.data.meshes.new(f"UrnHandle_{s}")
        bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces[:])
        bm_h.to_mesh(m_h)
        bm_h.free()
        b01.link_obj(f"UrnHandle_{s}", m_h, mats["brass"], col=col, smooth=True)

    # Moss bed nestled inside urn mouth (Z = 1.115 m)
    b01.add_lathe("MossBed", [
        (0.0, 0.262), (0.072, 0.264), (0.076, 0.278), (0.056, 0.288), (0.0, 0.292)
    ], (0, 0, zu), mats["moss"], col, segs=32)

    # =========================================================================
    # 3. FULL 360° SCULPTED 3D BOTANICAL ARRANGEMENT (Z = 1.11 .. 1.57 m)
    # =========================================================================
    z_mouth = zu + 0.282  # 1.118 m
    rng = random.Random(42)

    bm_leaves = bmesh.new()
    bm_stems = bmesh.new()
    bm_twigs = bmesh.new()
    bm_orchid = bmesh.new()
    bm_lip = bmesh.new()
    bm_blush = bmesh.new()
    bm_gold = bmesh.new()

    # A. Rich 2-Tier Botanical Foliage Collar (16 cascading outer leaves + 8 taller upright inner leaves framing stems)
    for i in range(16):
        ang = i * (2.0 * math.pi / 16.0) + rng.uniform(-0.12, 0.12)
        outer = (i % 2 == 0)
        r0 = 0.032 if outer else 0.020
        orig = Vector((r0 * math.cos(ang), r0 * math.sin(ang), z_mouth + (0.002 if outer else 0.014)))
        pitch = 0.34 if outer else 0.74
        length = rng.uniform(0.19, 0.24) if outer else rng.uniform(0.17, 0.22)
        width = rng.uniform(0.034, 0.044)
        droop = 0.58 if outer else 0.42
        add_sculpted_leaf(bm_leaves, orig, ang - math.pi / 2.0, pitch, length, width, droop=droop)
    # Upright sculptural emerald sword-leaves nestled around the stems so there's zero bare stem gap!
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0) + 0.25 + rng.uniform(-0.12, 0.12)
        orig = Vector((0.015 * math.cos(ang), 0.015 * math.sin(ang), z_mouth + 0.012))
        add_sculpted_leaf(bm_leaves, orig, ang - math.pi / 2.0, 1.05, rng.uniform(0.24, 0.30), 0.026, droop=0.34)

    # B. 9 Lush Gracefully Arching Phalaenopsis Orchid Stems (5 tall crown + 4 low cascading shoulder stems!)
    n_stems = 9
    for si in range(n_stems):
        az = si * (2.0 * math.pi / n_stems) + rng.uniform(-0.14, 0.14)
        tall = (si % 2 == 0)
        dir_xy = Vector((math.cos(az), math.sin(az), 0.0))
        side_xy = Vector((-math.sin(az), math.cos(az), 0.0))
        reach = rng.uniform(0.25, 0.30) if tall else rng.uniform(0.22, 0.27)
        peak_h = rng.uniform(0.34, 0.41) if tall else rng.uniform(0.21, 0.27)
        sway = rng.uniform(-0.04, 0.04)

        p0 = Vector((0.018 * dir_xy.x, 0.018 * dir_xy.y, z_mouth))
        p1 = p0 + dir_xy * (reach * 0.25) + side_xy * (sway * 0.4) + Vector((0, 0, peak_h * 0.90))
        p2 = p0 + dir_xy * (reach * 0.74) + side_xy * sway + Vector((0, 0, peak_h * 1.10))
        p3 = p0 + dir_xy * reach + side_xy * (sway * 1.2) + Vector((0, 0, peak_h * 0.48))

        pts = [cubic_bezier(p0, p1, p2, p3, k / 14.0) for k in range(15)]
        rads = [0.0040 - 0.0022 * (k / 14.0) for k in range(15)]
        add_curved_tube(bm_stems, pts, rads, segs=7)

        # Lush 6-blossom cascade starting lower (t=0.26..0.88) for a rich luxury hotel bouquet!
        n_fl = 6 if tall else 5
        for fi in range(n_fl):
            t = 0.26 + fi * (0.62 / max(n_fl - 1, 1))
            fp = cubic_bezier(p0, p1, p2, p3, t)
            lat = side_xy * (0.022 if fi % 2 == 0 else -0.022)
            f_pos = fp + lat + dir_xy * 0.018 + Vector((0, 0, -0.006))
            add_curved_tube(bm_stems, [fp, f_pos], [0.0020, 0.0015], segs=5)
            face_dir = (dir_xy * 0.85 + lat.normalized() * 0.35 + Vector((0, 0, 0.14 - 0.24 * t))).normalized()
            f_scale = (1.08 - 0.30 * (fi / max(n_fl, 1))) * rng.uniform(0.95, 1.06)
            add_orchid_blossom(bm_orchid, bm_lip, bm_gold, f_pos, face_dir, Vector((0, 0, 1)), scale=f_scale)

        for bi, bt in enumerate((0.93, 1.0)):
            bp = cubic_bezier(p0, p1, p2, p3, bt)
            res = bmesh.ops.create_icosphere(bm_blush, subdivisions=1, radius=0.009 - bi * 0.0025)
            bmesh.ops.transform(bm_blush, matrix=Matrix.Translation(bp) @ Matrix.Scale(1.25, 4, (0, 0, 1)), verts=res["verts"])

    # C. 4 Slender Crooked Indochine Woody Blossom Twigs rising gracefully above center (Ikebana accent)
    for ti in range(4):
        az = ti * (math.pi / 2.0) + 0.42 + rng.uniform(-0.18, 0.18)
        dxy = Vector((math.cos(az), math.sin(az), 0.0))
        sxy = Vector((-math.sin(az), math.cos(az), 0.0))
        h_twig = rng.uniform(0.38, 0.47)
        reach = rng.uniform(0.18, 0.25)

        q0 = Vector((0.01 * dxy.x, 0.01 * dxy.y, z_mouth))
        q1 = q0 + dxy * (reach * 0.35) + sxy * 0.03 + Vector((0, 0, h_twig * 0.45))
        q2 = q0 + dxy * (reach * 0.70) - sxy * 0.02 + Vector((0, 0, h_twig * 0.85))
        q3 = q0 + dxy * reach + sxy * 0.025 + Vector((0, 0, h_twig))
        t_pts = [cubic_bezier(q0, q1, q2, q3, k / 10.0) for k in range(11)]
        t_rads = [0.0040 - 0.0026 * (k / 10.0) for k in range(11)]
        add_curved_tube(bm_twigs, t_pts, t_rads, segs=6)

        # Sub-fork twig + delicate blush blossoms & miniature willow leaves
        fork_base = cubic_bezier(q0, q1, q2, q3, 0.52)
        fork_tip = fork_base + dxy * 0.09 + sxy * (0.07 if ti % 2 == 0 else -0.07) + Vector((0, 0, 0.11))
        fork_mid = (fork_base + fork_tip) * 0.5 + Vector((0, 0, 0.025))
        add_curved_tube(bm_twigs, [fork_base, fork_mid, fork_tip], [0.0024, 0.0018, 0.0011], segs=5)

        for bt in (0.58, 0.76, 0.92):
            bp = cubic_bezier(q0, q1, q2, q3, bt)
            fwd = (dxy + sxy * rng.uniform(-0.4, 0.4) + Vector((0, 0, 0.35))).normalized()
            add_blossom_flower(bm_blush, bm_gold, bp + fwd * 0.010, fwd, scale=rng.uniform(0.85, 1.05))
        add_blossom_flower(bm_blush, bm_gold, fork_tip, (dxy + Vector((0, 0, 0.4))).normalized(), scale=0.92)
        add_sculpted_leaf(bm_leaves, fork_mid, az + 0.6, 0.45, 0.075, 0.015, droop=0.35)
        add_sculpted_leaf(bm_leaves, cubic_bezier(q0, q1, q2, q3, 0.68), az - 0.9, 0.35, 0.068, 0.014, droop=0.35)

    # Convert botanical bmeshes cleanly to scene meshes
    for nm, bm, mat in (
        ("Botanical_Leaves", bm_leaves, mats["leaf"]),
        ("Botanical_OrchidStems", bm_stems, mats["stem"]),
        ("Botanical_WoodTwigs", bm_twigs, mats["twig"]),
        ("Botanical_OrchidPetals", bm_orchid, mats["orchid"]),
        ("Botanical_OrchidLips", bm_lip, mats["lip"]),
        ("Botanical_BlushBlossoms", bm_blush, mats["blush"]),
        ("Botanical_PollenHearts", bm_gold, mats["pollen"]),
    ):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        m = bpy.data.meshes.new(nm)
        bm.to_mesh(m)
        bm.free()
        b01.link_obj(nm, m, mat, col=col, smooth=True)

    return col


def build_old_flower_table(collection_name="OldFlowerTable"):
    """Rebuilds the current procedural round_decor_table (Furniture.tsx L429-434) for honest Before vs After."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    H = 0.80
    m_cream = st.build_metal_material("OldCream", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.45)
    m_dark = st.build_metal_material("OldDark", (0.18, 0.13, 0.09), metallic=0.0, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.70, 0.56, 0.32), metallic=0.85, roughness=0.30)
    m_vase = st.build_metal_material("OldVase", (0.85, 0.82, 0.75), metallic=0.0, roughness=0.32)
    m_blm = st.build_metal_material("OldBloom", (0.92, 0.80, 0.78), metallic=0.0, roughness=0.65)
    m_leaf = st.build_metal_material("OldLeaf", (0.30, 0.44, 0.24), metallic=0.0, roughness=0.65)

    b01.add_lathe("OldTop", [(0, H - 0.07), (0.30, H - 0.07), (0.30, H), (0, H)], (0, 0, 0), m_cream, col, segs=32)
    b01.add_lathe("OldDrum", [(0, 0.04), (0.30, 0.04), (0.23, H - 0.04), (0, H - 0.04)], (0, 0, 0), m_dark, col, segs=32)
    b01.add_lathe("OldBase", [(0, 0), (0.32, 0), (0.32, 0.04), (0, 0.04)], (0, 0, 0), m_gold, col, segs=32)
    for i in range(20):
        a = i * math.pi / 10.0
        b01.add_box(f"OldStrip_{i}", (0.018, 0.018, H * 0.85), (math.cos(a) * 0.26, math.sin(a) * 0.26, H / 2), m_gold, col, bevel=0.001)
    # Procedural urn + sphere/flat bloom cluster
    b01.add_lathe("OldUrn", [(0, 0), (0.075, 0), (0.11, 0.14), (0.065, 0.26), (0.08, 0.29), (0, 0.28)], (0, 0, H), m_vase, col, segs=24)
    for i in range(12):
        a = i * 2.399
        r = 0.08 + (i % 3) * 0.05
        zz = H + 0.34 + (i % 4) * 0.05
        b01.add_lathe(f"OldFl_{i}", [(0, -0.045), (0.045, 0), (0, 0.045)], (math.cos(a) * r, math.sin(a) * r, zz), m_blm, col, segs=12)
        b01.add_box(f"OldLf_{i}", (0.04, 0.14, 0.008), (math.cos(a + 0.3) * 0.12, math.sin(a + 0.3) * 0.12, H + 0.31), m_leaf, col, bevel=0.001, rot=(0.5, 0, a))
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old_flower_table.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_full_34.png")
    p3 = os.path.join(OUT_DIR, "panel3_closeup_orchids_urn.png")
    p4 = os.path.join(OUT_DIR, "panel4_pedestal_detail.png")

    print("[B04] Rendering Panel 1: Current procedural round_decor_table baseline...")
    clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_flower_table()
    _, cam = st.create_studio_backdrop(subject_size=2.8)
    st.aim_camera(cam, (0.0, 0.0, 0.72), azimuth_deg=32, elev_deg=12, dist=4.10, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    print("[B04] Building & exporting proposed B04 Indochine Flower Table Centerpiece...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = create_b04_materials()
    col = build_b04_flower_table("B04_FlowerTable", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "table_flower_centerpiece.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.8)

    print("[B04] Rendering Panel 2: Full 3/4 Hero (Pedestal + Urn + 360° Orchids)...")
    st.aim_camera(cam, (0.0, 0.0, 0.78), azimuth_deg=32, elev_deg=12, dist=4.35, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    print("[B04] Rendering Panel 3: Close-up of 3D Phalaenopsis Orchids, Blossom Twigs & Porcelain Urn...")
    st.aim_camera(cam, (0.0, 0.0, 1.24), azimuth_deg=18, elev_deg=10, dist=2.05, lens=52.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    print("[B04] Rendering Panel 4: Fluted 28-rib Walnut Drum, Marble Rim & Stepped Plinth...")
    st.aim_camera(cam, (0.0, 0.0, 0.44), azimuth_deg=198, elev_deg=14, dist=2.80, lens=48.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Đôn trụ & hoa procedural cũ)",
            "2. ĐỀ XUẤT B04 — Toàn cảnh 3/4 (Đôn Ø0.60m + Bình + Lan 360°)",
            "3. CẬN CẢNH — Lan hồ điệp 3D, cành đào & bình sứ quai đồng",
            "4. CHI TIẾT — Đôn gỗ 28 rãnh, viền đá-đồng & góc nhìn ngược",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B04 · pdf_flower_table (Ø0.60 × H0.80 m · Dưới đèn chùm)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
