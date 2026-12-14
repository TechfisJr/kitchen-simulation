"""
Proposal Builder for Asset C02: waiter_station [style=half_round] (it_lobby_console, it_hall_decor, it_decor_ne)
Size: 1.10 x 0.36 x 0.85 m (scales cleanly per instance: 1.10x0.32, 0.98x0.30, 1.10x0.42).
Orientation verified against Furniture.tsx halfRoundConsole:
  - Flat wall back at Three.js -Z = Blender +Y
  - Curved demilune belly facing Three.js +Z = Blender -Y
Exports TWO tailored staging GLBs:
  - console_demilune_lotus.glb  (it_lobby_console — cobalt porcelain vase with 3D sculpted pink lotus blooms & pads!)
  - console_demilune_orchid.glb (it_hall_decor & it_decor_ne — ivory porcelain urn with cascading orchids!)
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector

PROP_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_DIR = os.path.dirname(PROP_DIR)
sys.path.insert(0, STUDIO_DIR)
sys.path.insert(0, PROP_DIR)
import asset_studio as st
import build_b01_dining_table as b01
import build_b04_flower_table as b04
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "C02_half_round_console")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\c02_half_round_console_review.png"


def add_demilune_slab(name, w, d, h, z_center, mat, col, bevel_z=0.004, is_marble=False):
    """Half-ellipse slab: flat wall edge along +Y (y = +d/2), curved belly toward -Y (y = -d/2)."""
    bm = bmesh.new()
    rx, ry = w / 2.0, d
    y_wall = d / 2.0
    segs = 36
    pts = []
    # Trace curved half-ellipse from right (+rx, y_wall) through front (0, y_wall - ry) to left (-rx, y_wall)
    for i in range(segs + 1):
        a = math.pi * i / segs  # 0 -> pi
        x = rx * math.cos(a)
        y = y_wall - ry * math.sin(a)
        pts.append((x, y))
    bot = [bm.verts.new((x, y, -h / 2.0)) for (x, y) in pts]
    bm.faces.new(list(reversed(bot)))
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    top = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel_z > 0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel_z, segments=3, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if is_marble:
        uv = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                uv.data[li].uv = (0.125 + v.x * (0.17 / max(w, 0.1)), 0.125 + v.y * (0.17 / max(d, 0.1)))
    else:
        b01.apply_box_uv(mesh, (0, 0, z_center), scale=1.2)
    return b01.link_obj(name, mesh, mat, loc=(0, 0, z_center), col=col, smooth=True, weighted=True)


def add_lotus_arrangement(prefix, x, y, z, mats, col):
    """Cobalt porcelain heritage baluster vase with sculpted 3D pink lotus blossoms, buds & emerald lotus pads!"""
    # Sculpted cobalt porcelain vase with brass foot & rim
    b01.add_lathe(f"{prefix}_Vase", [
        (0, 0), (0.068, 0), (0.072, 0.015), (0.064, 0.032), (0.105, 0.12), (0.118, 0.21),
        (0.095, 0.28), (0.056, 0.32), (0.052, 0.365), (0.074, 0.395), (0.068, 0.398), (0.046, 0.36), (0, 0.34)
    ], (x, y, z), mats["ceramic_cobalt"], col, segs=36)
    b01.add_lathe(f"{prefix}_VaseBrass", [(0.070, 0.390), (0.075, 0.396), (0.068, 0.399)], (x, y, z), mats["brass"], col, segs=36)
    b01.add_lathe(f"{prefix}_VaseFoot", [(0.069, 0.0), (0.073, 0.012), (0.069, 0.016)], (x, y, z), mats["brass"], col, segs=36)

    # Lotus pink petal & rich emerald pad materials (double-sided!)
    m_lotus = st.build_metal_material("Botanical_Lotus_Petal", (0.94, 0.66, 0.72), metallic=0.0, roughness=0.45)
    m_lotus.use_backface_culling = False
    m_leaf = st.build_metal_material("Botanical_Lotus_Leaf", (0.16, 0.34, 0.17), metallic=0.0, roughness=0.50)
    m_leaf.use_backface_culling = False
    m_pod = st.build_metal_material("Botanical_Lotus_Center", (0.86, 0.74, 0.28), metallic=0.0, roughness=0.60)

    # 6 graceful arching stems + lotus blooms / buds + 4 broad cupped lotus leaves
    bm_stems = bmesh.new()
    bloom_specs = [
        (0.00, -0.02, 0.34, 0.78, "bloom", 1.15),
        (-0.12, -0.04, 0.34, 0.66, "bloom", 0.95),
        (0.13, -0.03, 0.34, 0.68, "bloom", 0.92),
        (-0.07, 0.04, 0.34, 0.74, "bud", 0.85),
        (0.08, 0.03, 0.34, 0.60, "bud", 0.80),
    ]
    for bi, (dx, dy, z0, z1, kind, sc) in enumerate(bloom_specs):
        pts = [
            Vector((x, y, z + z0)),
            Vector((x + dx * 0.45, y + dy * 0.45, z + (z0 + z1) * 0.52)),
            Vector((x + dx, y + dy, z + z1)),
        ]
        b04.add_curved_tube(bm_stems, pts, [0.0045, 0.004, 0.0035], segs=8)
        bx, by, bz = x + dx, y + dy, z + z1
        if kind == "bloom":
            # Layered multi-ring sculpted lotus petals cupping a golden seed pod!
            b01.add_lathe(f"{prefix}_Pod_{bi}", [(0, 0), (0.016 * sc, 0.014 * sc), (0.020 * sc, 0.022 * sc), (0, 0.024 * sc)],
                          (bx, by, bz), m_pod, col, segs=16)
            for ring_i, (n_pet, tilt, p_len, p_w) in enumerate(((6, 0.42, 0.052, 0.024), (8, 0.82, 0.062, 0.026))):
                for pi in range(n_pet):
                    ang = 2 * math.pi * (pi + ring_i * 0.5) / n_pet
                    bm_p = bmesh.new()
                    # Cupped pointed lotus petal
                    v0 = bm_p.verts.new((0, 0, 0))
                    v1 = bm_p.verts.new((-p_w * 0.45 * sc, p_len * 0.35 * sc, 0.006 * sc))
                    v2 = bm_p.verts.new((p_w * 0.45 * sc, p_len * 0.35 * sc, 0.006 * sc))
                    v3 = bm_p.verts.new((-p_w * 0.38 * sc, p_len * 0.72 * sc, 0.014 * sc))
                    v4 = bm_p.verts.new((p_w * 0.38 * sc, p_len * 0.72 * sc, 0.014 * sc))
                    v5 = bm_p.verts.new((0, p_len * sc, 0.022 * sc))
                    bm_p.faces.new((v0, v2, v1))
                    bm_p.faces.new((v1, v2, v4, v3))
                    bm_p.faces.new((v3, v4, v5))
                    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces[:])
                    mp = bpy.data.meshes.new(f"{prefix}_Pet_{bi}_{ring_i}_{pi}")
                    bm_p.to_mesh(mp)
                    bm_p.free()
                    b01.link_obj(f"{prefix}_Pet_{bi}_{ring_i}_{pi}", mp, m_lotus, loc=(bx, by, bz),
                                 rot=(math.pi / 2 - tilt, 0, ang), col=col, smooth=True, weighted=False)
        else:
            b01.add_lathe(f"{prefix}_Bud_{bi}", [
                (0, 0), (0.018 * sc, 0.016 * sc), (0.020 * sc, 0.036 * sc), (0.010 * sc, 0.056 * sc), (0, 0.068 * sc)
            ], (bx, by, bz), m_lotus, col, segs=16)

    # 4 broad cupped circular emerald lotus pads
    for li, (dx, dy, zh, tilt_x, tilt_y, r_pad) in enumerate((
        (-0.18, -0.05, 0.56, 0.35, -0.35, 0.082),
        (0.19, -0.04, 0.54, 0.35, 0.38, 0.080),
        (-0.11, 0.04, 0.48, -0.25, -0.30, 0.072),
        (0.11, 0.05, 0.50, -0.22, 0.28, 0.074),
    )):
        b04.add_curved_tube(bm_stems, [Vector((x, y, z + 0.34)), Vector((x + dx * 0.5, y + dy * 0.5, z + 0.44)), Vector((x + dx, y + dy, z + zh))],
                            [0.004, 0.0038, 0.0032], segs=8)
        b01.add_lathe(f"{prefix}_Pad_{li}", [(0, 0), (r_pad * 0.55, 0.008), (r_pad, 0.024)],
                      (x + dx, y + dy, z + zh), m_leaf, col, segs=24, rot=(tilt_x, tilt_y, 0))

    bmesh.ops.recalc_face_normals(bm_stems, faces=bm_stems.faces[:])
    ms = bpy.data.meshes.new(f"{prefix}_Stems")
    bm_stems.to_mesh(ms)
    bm_stems.free()
    b01.link_obj(f"{prefix}_Stems", ms, m_leaf, col=col, smooth=True, weighted=False)


def build_c02_console(collection_name, variant, mats):
    """Builds 1.10 x 0.36 x 0.85 m Indochine Demilune Console (variant='lotus' or 'orchid')."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.10, 0.36, 0.85
    y_wall = D / 2.0

    # 1. Monolithic half-ellipse Calacatta marble top (36 mm) + flush brass outer edge trim
    add_demilune_slab("ConsoleMarbleTop", W, D, 0.036, H - 0.018, mats["marble"], col, bevel_z=0.004, is_marble=True)
    add_demilune_slab("ConsoleBrassRim", W + 0.006, D + 0.003, 0.014, H - 0.020, mats["brass"], col, bevel_z=0.001)

    # 2. Curved fluted smoked-walnut demilune apron (Z = 0.695..0.815 m) + brass lower bead & center lotus plaque
    add_demilune_slab("ConsoleApron", W - 0.055, D - 0.028, 0.120, H - 0.096, mats["walnut"], col, bevel_z=0.002)
    add_demilune_slab("ConsoleApronBrass", W - 0.048, D - 0.024, 0.008, H - 0.156, mats["brass"], col, bevel_z=0.001)
    # 24 vertical half-round flutes curving gracefully around the front of the demilune apron!
    rx_a, ry_a = (W - 0.052) / 2.0, D - 0.026
    for i in range(25):
        a = math.pi * (0.06 + 0.88 * i / 24)
        fx, fy = rx_a * math.cos(a), y_wall - ry_a * math.sin(a)
        b01.add_lathe(f"ApronFlute_{i}", [(0.0075, -0.048), (0.0075, 0.048)], (fx, fy, H - 0.096), mats["walnut"], col, segs=8)
    # Decorative brushed brass ring pull / medallion centered on front belly
    b01.add_lathe("ApronMedallion", [(0, 0), (0.024, 0), (0.024, 0.006), (0.014, 0.009), (0, 0.009)],
                  (0, y_wall - ry_a - 0.004, H - 0.096), mats["brass"], col, segs=24, rot=(math.pi / 2, 0, 0))

    # 3. 4 Slender Tapered Turned Smoked-Walnut Legs with Brushed Brass Collars & Sabots!
    leg_angles = [0.22 * math.pi, 0.78 * math.pi]
    leg_pts = []
    # Two curved front legs + two rear wall-side legs for true furniture stability
    for a in leg_angles:
        leg_pts.append((rx_a * 0.90 * math.cos(a), y_wall - ry_a * 0.88 * math.sin(a)))
    leg_pts.append((-rx_a * 0.88, y_wall - 0.036))
    leg_pts.append((rx_a * 0.88, y_wall - 0.036))
    for li, (lx, ly) in enumerate(leg_pts):
        b01.add_lathe(f"ConLegSabot_{li}", [(0, 0), (0.013, 0), (0.016, 0.075), (0.0175, 0.080), (0, 0.080)],
                      (lx, ly, 0), mats["brass"], col, segs=20)
        b01.add_lathe(f"ConLegWood_{li}", [(0.016, 0.078), (0.023, H - 0.155), (0, H - 0.155)],
                      (lx, ly, 0), mats["walnut"], col, segs=20)
        b01.add_lathe(f"ConLegTopCap_{li}", [(0.023, H - 0.178), (0.026, H - 0.165), (0.024, H - 0.152)],
                      (lx, ly, 0), mats["brass"], col, segs=20)

    # 4. Lower Curved Demilune Stretcher Shelf (Z = 0.20 m) edged in antique brass!
    add_demilune_slab("ConsoleLowerShelf", W - 0.15, D - 0.075, 0.022, 0.20, mats["walnut"], col, bevel_z=0.002)
    add_demilune_slab("ConsoleLowerBrass", W - 0.144, D - 0.072, 0.008, 0.20, mats["brass"], col, bevel_z=0.001)

    # 5. Signature Indochine Floral Styling on Top!
    if variant == "lotus":
        add_lotus_arrangement("LobbyLotus", 0.06, -0.01, H, mats, col)
        # Companion small bronze incense bowl + art book
        b01.add_box("ConsoleBook", (0.22, 0.16, 0.024), (-0.28, -0.02, H + 0.012), mats["linen_oat"], col, bevel=0.002, rot=(0, 0, -0.14))
        b01.add_lathe("ConsoleBowl", [(0, 0), (0.045, 0), (0.062, 0.028), (0.058, 0.044), (0.052, 0.044), (0.046, 0.012), (0, 0.010)],
                      (-0.28, -0.02, H + 0.024), mats["patina_bronze"], col, segs=28)
    else:
        # Sculpted ivory porcelain urn + cascading 3D Phalaenopsis orchids (reusing B04 craftsmanship!)
        b04_mats = b04.create_b04_materials()
        b01.add_lathe("OrchidUrn", [
            (0, 0), (0.058, 0), (0.064, 0.016), (0.095, 0.095), (0.102, 0.155),
            (0.082, 0.215), (0.062, 0.245), (0.074, 0.268), (0.066, 0.270), (0.052, 0.235), (0, 0.220)
        ], (0.10, -0.01, H), b04_mats["urn"], col, segs=36)
        b01.add_lathe("OrchidUrnRim", [(0.070, 0.262), (0.076, 0.268), (0.068, 0.271)], (0.10, -0.01, H), mats["brass"], col, segs=36)
        # Compact 5-stem cascading white Phalaenopsis orchid spray merged into 3 clean meshes
        bm_pet, bm_lip, bm_gld, bm_st = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
        for si, (az, rad, zh) in enumerate(((20, 0.14, 0.56), (95, 0.13, 0.58), (175, 0.15, 0.54), (245, 0.14, 0.52), (315, 0.13, 0.55))):
            a = math.radians(az)
            dx, dy = math.cos(a) * rad, math.sin(a) * rad
            pts = [
                Vector((0.10, -0.01, H + 0.22)),
                Vector((0.10 + dx * 0.45, -0.01 + dy * 0.45, H + zh * 0.72)),
                Vector((0.10 + dx * 0.90, -0.01 + dy * 0.90, H + zh)),
                Vector((0.10 + dx * 1.18, -0.01 + dy * 1.18, H + zh - 0.07)),
            ]
            b04.add_curved_tube(bm_st, pts, [0.0038, 0.0032, 0.0026, 0.002], segs=7)
            for t in (0.42, 0.62, 0.80, 0.96):
                idx = min(2, int(t * 3))
                lt = (t * 3) - idx
                p_b = pts[idx].lerp(pts[idx + 1], lt)
                b04.add_orchid_blossom(bm_pet, bm_lip, bm_gld, p_b, Vector((dx, dy, 0.15)).normalized(), Vector((0, 0, 1)), scale=0.72)
        for nm, bm_x, mat_x in (("OrcStems", bm_st, b04_mats["stem"]), ("OrcPetals", bm_pet, b04_mats["orchid"]),
                                ("OrcLips", bm_lip, b04_mats["lip"]), ("OrcPollen", bm_gld, b04_mats["pollen"])):
            bmesh.ops.recalc_face_normals(bm_x, faces=bm_x.faces[:])
            mx = bpy.data.meshes.new(nm)
            bm_x.to_mesh(mx)
            bm_x.free()
            b01.link_obj(nm, mx, mat_x, col=col, smooth=True, weighted=False)
        # Companion bronze vase & tea caddy
        ik.add_tea_caddy("ConCaddy", -0.26, -0.01, H, 0.95, mats, col)
    return col


def build_old_console(collection_name="OldConsole"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.10, 0.36, 0.85
    m_cr = st.build_metal_material("OldCr", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.48)
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    add_demilune_slab("OldTop", W, D, 0.045, H - 0.0225, m_cr, col, bevel_z=0.002)
    add_demilune_slab("OldAp", W * 0.92, D * 0.92, 0.12, H - 0.11, m_oak, col, bevel_z=0.001)
    for sx in (-1, 1):
        b01.add_box(f"OldLg_{sx}", (0.04, 0.04, H - 0.17), (sx * W * 0.275, 0.0, (H - 0.17) / 2), m_gold, col, bevel=0.002)
    b01.add_box("OldStr", (W * 0.58, D * 0.35, 0.025), (0, 0.06, 0.18), m_gold, col, bevel=0.002)
    b01.add_lathe("OldVase", [(0, 0), (0.07, 0), (0.05, 0.22), (0, 0.22)], (0.14, 0, H), m_cr, col, segs=16)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_lotus.png")
    p3 = os.path.join(OUT_DIR, "panel3_orchid.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_console()
    _, cam = st.create_studio_backdrop(subject_size=2.2)
    st.aim_camera(cam, (0, 0, 0.72), azimuth_deg=148, elev_deg=10, dist=3.45, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Variant A: Lobby Lotus Console
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_l = build_c02_console("C02_ConsoleLotus", "lotus", mats)
    b01.export_staging_glb(col_l, os.path.join(OUT_DIR, "console_demilune_lotus.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.2)
    st.aim_camera(cam, (0, 0, 0.78), azimuth_deg=148, elev_deg=10, dist=3.65, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.04, -0.02, 1.34), azimuth_deg=155, elev_deg=10, dist=1.42, lens=50.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    # Variant B: Corridor / NE Orchid Console
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_o = build_c02_console("C02_ConsoleOrchid", "orchid", mats)
    b01.export_staging_glb(col_o, os.path.join(OUT_DIR, "console_demilune_orchid.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.2)
    st.aim_camera(cam, (0, 0, 0.78), azimuth_deg=148, elev_deg=10, dist=3.65, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Bàn console 2 chân vuông thô)",
            "2. ĐỀ XUẤT C02a — Bàn sảnh đặt bình hoa sen gốm lam (it_lobby_console)",
            "3. ĐỀ XUẤT C02b — Bàn hành lang đặt bình lan hồ điệp (×2)",
            "4. CẬN CẢNH — Hoa sen 3D, bình gốm lam viền đồng & mặt đá vân mây",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  C02 · half_round_console (1.10 × 0.36 × 0.85 m · ×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
