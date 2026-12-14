"""
Proposal Builder for Asset E01: wc_lavabo (it_wc_lavabo_vip 1.10x0.52x0.85, it_wc_lavabo_2/3 0.50x0.45x0.85)
Orientation verified against Furniture.tsx lavaboReal:
  - Wall / Mirror back at Three.js -Z = Blender +Y
  - User front at Three.js +Z = Blender -Y
Exports TWO exact 1:1 washroom vanity staging GLBs:
  - wc_lavabo_double_1100.glb (1.10 x 0.52 x 0.85 m floating double vanity + twin vessels + twin quatrefoil mirrors + center sconce!)
  - wc_lavabo_single_500.glb  (0.50 x 0.45 x 0.85 m floating single vanity + sculpted oval basin + quatrefoil mirror + sconce!)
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
import build_b05_bar_counter as b05
import build_d02_dining_pendant as d02
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "E01_wc_lavabo")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\e01_wc_lavabo_review.png"


def add_quatrefoil_mirror(prefix, x, y_wall, z_center, w_mir, h_mir, mats, col):
    """Indochine scalloped 'Hoa Thị' walnut & brass framed mirror resting flush against y_wall (+Y)."""
    def hoa_thi_pts(hw, hh, r_cut):
        pts = []
        # 4 concave notched corners (quarter-circles curving inward!)
        corners = [
            (hw, -hh, math.pi, math.pi / 2),
            (hw, hh, -math.pi / 2, -math.pi),
            (-hw, hh, 0.0, -math.pi / 2),
            (-hw, -hh, math.pi / 2, 0.0),
        ]
        segs = 8
        for cx, cz, a0, a1 in corners:
            for i in range(segs + 1):
                a = a0 + (a1 - a0) * i / segs
                pts.append((cx + r_cut * math.cos(a), cz + r_cut * math.sin(a)))
        return pts

    def extrude_xz(name, pts, y0, depth, mat):
        bm = bmesh.new()
        v_back = [bm.verts.new((px, y0, pz)) for (px, pz) in pts]
        bm.faces.new(v_back)
        ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
        v_front = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=v_front, vec=(0, -depth, 0))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        b01.apply_box_uv(mesh, (x, y0, z_center), scale=1.4)
        return b01.link_obj(name, mesh, mat, loc=(x, 0, z_center), col=col, smooth=False, weighted=True)

    hw, hh = w_mir / 2.0, h_mir / 2.0
    r_c = min(hw, hh) * 0.24
    # Deep walnut outer frame + crisp inlaid antique brass inner lip + true mirror glass!
    extrude_xz(f"{prefix}_Frame", hoa_thi_pts(hw, hh, r_c), y_wall, 0.036, mats["walnut"])
    extrude_xz(f"{prefix}_BrassTrim", hoa_thi_pts(hw - 0.036, hh - 0.036, r_c * 0.90), y_wall - 0.022, 0.018, mats["brass"])
    extrude_xz(f"{prefix}_Mirror", hoa_thi_pts(hw - 0.046, hh - 0.046, r_c * 0.85), y_wall - 0.030, 0.008, mats["mirror"])


def add_sculpted_vessel_and_faucet(prefix, x, y_basin, y_faucet, z_top, basin_rx, basin_ry, mats, col):
    """Thin-rim oval glazed porcelain vessel basin + curved antique brass gooseneck faucet & lever."""
    # Oval porcelain vessel (scaled lathe!)
    obj = b01.add_lathe(f"{prefix}_Basin", [
        (0, 0), (0.65, 0), (0.85, 0.022), (0.98, 0.068), (1.00, 0.118), (0.97, 0.125),
        (0.92, 0.118), (0.86, 0.055), (0.60, 0.020), (0, 0.016)
    ], (x, y_basin, z_top), mats["porcelain_white"], col, segs=40)
    obj.scale = (basin_rx, basin_ry, 1.0)
    b01.add_lathe(f"{prefix}_Drain", [(0, 0), (0.026, 0), (0.026, 0.004), (0, 0.004)], (x, y_basin, z_top + 0.018), mats["brass"], col, segs=20)
    # Sculpted tall antique brass gooseneck basin mixer faucet
    b01.add_lathe(f"{prefix}_FaucetBase", [(0.024, 0), (0.020, 0.012), (0.016, 0.055)], (x, y_faucet, z_top), mats["brass"], col, segs=20)
    bm_f = bmesh.new()
    pts = [
        Vector((x, y_faucet, z_top + 0.048)),
        Vector((x, y_faucet, z_top + 0.215)),
        Vector((x, y_faucet - 0.024, z_top + 0.268)),
        Vector((x, y_faucet - 0.088, z_top + 0.278)),
        Vector((x, y_faucet - 0.138, z_top + 0.242)),
        Vector((x, y_faucet - 0.148, z_top + 0.195)),
    ]
    b04.add_curved_tube(bm_f, pts, [0.010, 0.009, 0.009, 0.009, 0.009, 0.0105], segs=12)
    bmesh.ops.recalc_face_normals(bm_f, faces=bm_f.faces[:])
    mf = bpy.data.meshes.new(f"{prefix}_Spout")
    bm_f.to_mesh(mf)
    bm_f.free()
    b01.link_obj(f"{prefix}_Spout", mf, mats["brass"], col=col, smooth=True)
    # Side mixer lever
    b01.add_lathe(f"{prefix}_Lever", [(0.005, 0), (0.004, 0.058)], (x + 0.018, y_faucet, z_top + 0.040),
                  mats["brass"], col, segs=12, rot=(0, math.pi / 2 - 0.2, 0))


def build_e01_lavabo(collection_name, W, D, H, double_basin, mats):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    y_wall = D / 2.0
    top_t = 0.046
    cab_h = 0.42
    cab_zc = H - top_t - cab_h / 2.0

    # 1. Floating Fluted Smoked-Walnut Vanity Cabinet + Inlaid Brass Trim + Under-Cabinet 2700K LED!
    ik.add_wood_box("VanityBody", (W - 0.02, D - 0.03, cab_h), (0, 0.015, cab_zc), mats["walnut"], col, grain="H", bevel=0.0025)
    # Crisp vertical fluted drawer front spanning the vanity!
    n_fl = 24 if double_basin else 12
    b05.add_flute_strip("VanityFrontFlutes", n_fl, W - 0.08, cab_h - 0.08, 0.011,
                        (0, -D / 2 + 0.002, cab_zc), "X", -1, mats["walnut"], col)
    # Horizontal brass drawer reveals & pulls
    b01.add_box("VanityBrassTop", (W - 0.03, 0.008, 0.008), (0, -D / 2 - 0.008, cab_zc + cab_h / 2 - 0.024), mats["brass"], col, bevel=0.001)
    b01.add_box("VanityBrassBot", (W - 0.03, 0.008, 0.008), (0, -D / 2 - 0.008, cab_zc - cab_h / 2 + 0.024), mats["brass"], col, bevel=0.001)
    pull_xs = (-W * 0.25, W * 0.25) if double_basin else (0.0,)
    for pi, px in enumerate(pull_xs):
        b01.add_box(f"VanityPull_{pi}", (0.14, 0.018, 0.010), (px, -D / 2 - 0.018, cab_zc + 0.06), mats["brass"], col, bevel=0.0015)
    # Recessed warm 2700K under-vanity ambient LED strip!
    b01.add_box("VanityUnderLED", (W - 0.14, 0.024, 0.008), (0, -0.02, H - top_t - cab_h - 0.005), mats["led_warm"], col, bevel=0.0005)

    # 2. Floating Lower Walnut Towel Shelf (Z = 0.22 m) + Neatly Stacked Rolled Ivory Spa Towels!
    ik.add_wood_box("TowelShelf", (W - 0.08, D - 0.08, 0.026), (0, 0.02, 0.22), mats["walnut"], col, grain="H", bevel=0.0025)
    b01.add_box("TowelShelfBrass", (W - 0.078, 0.006, 0.008), (0, -D / 2 + 0.06, 0.22), mats["brass"], col, bevel=0.001)
    n_tw = 4 if double_basin else 2
    for ti in range(n_tw):
        tx = (-0.28 + ti * 0.18) if double_basin else (-0.09 + ti * 0.18)
        b01.add_lathe(f"SpaTowel_{ti}", [(0, -0.11), (0.044, -0.11), (0.048, -0.09), (0.048, 0.09), (0.044, 0.11), (0, 0.11)],
                      (tx, 0.0, 0.280), mats["towel_ivory"], col, segs=20, rot=(math.pi / 2, 0, 0.06 * (1 if ti % 2 else -1)))

    # 3. Monolithic Seamless Calacatta Marble Vanity Counter + Backsplash Upstand + Brass Trim!
    ik.add_monolithic_marble_slab("VanityMarbleTop", W + 0.03, D + 0.02, top_t, corner_r=0.014, bevel_z=0.004,
                                  loc=(0, -0.005, H - top_t / 2), mat=mats["marble"], col=col)
    ik.add_monolithic_marble_slab("VanityBacksplash", W + 0.03, 0.022, 0.10, corner_r=0.004, bevel_z=0.002,
                                  loc=(0, y_wall - 0.011, H + 0.05), mat=mats["marble"], col=col)

    # 4. Sculpted Oval Porcelain Vessel Basin(s), Brass Gooseneck Faucet(s), Soap Dispenser & Quatrefoil Mirror(s)!
    m_silk = bpy.data.materials.new("Pleated_Silk_Shade")
    m_silk.use_nodes = True
    bsdf = m_silk.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.96, 0.91, 0.80, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.84, 0.54, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 2.4
    m_silk.use_backface_culling = False

    if double_basin:
        for bi, bx in enumerate((-0.28, 0.28)):
            add_sculpted_vessel_and_faucet(f"Basin_{bi}", bx, -0.03, y_wall - 0.072, H, 0.205, 0.155, mats, col)
            add_quatrefoil_mirror(f"Mirror_{bi}", bx, y_wall - 0.004, 1.54, 0.46, 0.68, mats, col)
        # Center marble-and-brass soap dispenser + petite flower bud vase
        b01.add_lathe("SoapBottle", [(0, 0), (0.032, 0), (0.034, 0.115), (0.014, 0.130), (0, 0.130)], (0, 0.05, H), mats["ceramic_celadon"], col, segs=24)
        b01.add_lathe("SoapPump", [(0.012, 0.128), (0.012, 0.160), (0.006, 0.165)], (0, 0.05, H), mats["brass"], col, segs=16)
        b01.add_box("SoapSpout", (0.008, 0.042, 0.008), (0, 0.03, H + 0.156), mats["brass"], col, bevel=0.001)
        # Center luxury pleated-silk brass wall sconce between the twin Hoa Thị mirrors!
        sconce_xs = (0.0,)
    else:
        add_sculpted_vessel_and_faucet("Basin_0", 0.0, -0.02, y_wall - 0.068, H, 0.195, 0.145, mats, col)
        add_quatrefoil_mirror("Mirror_0", 0.0, y_wall - 0.004, 1.54, 0.44, 0.66, mats, col)
        b01.add_lathe("SoapBottle", [(0, 0), (0.028, 0), (0.030, 0.105), (0.012, 0.118), (0, 0.118)], (0.18, 0.06, H), mats["ceramic_celadon"], col, segs=24)
        b01.add_lathe("SoapPump", [(0.010, 0.116), (0.010, 0.148)], (0.18, 0.06, H), mats["brass"], col, segs=16)
        sconce_xs = (-0.25, 0.25)

    for si, sx in enumerate(sconce_xs):
        b01.add_lathe(f"WcScPlate_{si}", [(0, 0), (0.038, 0), (0.032, 0.018)], (sx, y_wall - 0.004, 1.58), mats["brass"], col, segs=24, rot=(math.pi / 2, 0, 0))
        b01.add_lathe(f"WcScArm_{si}", [(0.007, 0), (0.007, 0.075)], (sx, y_wall - 0.018, 1.58), mats["brass"], col, segs=12, rot=(math.pi / 2, 0, 0))
        b01.add_lathe(f"WcScRod_{si}", [(0.008, -0.065), (0.008, 0.035)], (sx, y_wall - 0.092, 1.58), mats["brass"], col, segs=12)
        sh = d02.add_pleated_shade(f"WcScShade_{si}", 0.046, 0.040, 0.16, 18, 0.007, 1.59, m_silk, col)
        sh.location = (sx, y_wall - 0.092, 0)
    return col


def build_old_lavabo(collection_name="OldLavabo"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.10, 0.52, 0.85
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_st = st.build_metal_material("OldSt", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.45)
    m_pr = st.build_metal_material("OldPr", (0.94, 0.92, 0.88), metallic=0.0, roughness=0.18)
    m_mtl = st.build_metal_material("OldMtl", (0.76, 0.78, 0.78), metallic=0.88, roughness=0.26)
    m_mr = st.build_metal_material("OldMr", (0.85, 0.88, 0.88), metallic=0.95, roughness=0.05)
    b01.add_box("OldCab", (W, D, 0.46), (0, 0, H - 0.29), m_oak, col)
    b01.add_box("OldTop", (W + 0.04, D + 0.03, 0.05), (0, 0, H - 0.035), m_st, col)
    b01.add_box("OldSh", (W * 0.7, D * 0.85, 0.02), (0, 0, 0.25), m_oak, col)
    for sx in (-0.275, 0.275):
        b01.add_box(f"OldB_{sx}", (0.42, 0.32, 0.12), (sx, -0.02, H + 0.07), m_pr, col, bevel=0.03, segs=2)
        b01.add_lathe(f"OldF_{sx}", [(0.014, 0), (0.014, 0.20)], (sx, D * 0.33, H + 0.07), m_mtl, col, segs=12)
        b01.add_box(f"OldSp_{sx}", (0.025, 0.16, 0.02), (sx, D * 0.24, H + 0.27), m_mtl, col)
        b01.add_box(f"OldM_{sx}", (0.48, 0.035, 0.64), (sx, D / 2 - 0.02, 1.55), m_oak, col)
        b01.add_box(f"OldMg_{sx}", (0.40, 0.008, 0.56), (sx, D / 2 - 0.04, 1.55), m_mr, col)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_double.png")
    p3 = os.path.join(OUT_DIR, "panel3_single.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_lavabo()
    _, cam = st.create_studio_backdrop(subject_size=2.8)
    st.aim_camera(cam, (0, 0, 1.06), azimuth_deg=148, elev_deg=10, dist=3.95, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Double Vanity (VIP / Men's WC: 1.10 x 0.52 m)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_d = build_e01_lavabo("E01_LavaboDouble", 1.10, 0.52, 0.85, True, mats)
    b01.export_staging_glb(col_d, os.path.join(OUT_DIR, "wc_lavabo_double_1100.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.8)
    st.aim_camera(cam, (0, 0, 1.06), azimuth_deg=148, elev_deg=10, dist=3.95, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.04, -0.02, 1.02), azimuth_deg=154, elev_deg=18, dist=1.18, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    # Single Vanity (Women's WC: 0.50 x 0.45 m)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_s = build_e01_lavabo("E01_LavaboSingle", 0.50, 0.45, 0.85, False, mats)
    b01.export_staging_glb(col_s, os.path.join(OUT_DIR, "wc_lavabo_single_500.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.4)
    st.aim_camera(cam, (0, 0, 1.06), azimuth_deg=148, elev_deg=10, dist=3.75, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Tủ vuông, chậu hộp & vòi ống thẳng thô)",
            "2. ĐỀ XUẤT E01a — Quầy đôi WC Nam 1.10 m (gương hoa thị & đèn lụa)",
            "3. ĐỀ XUẤT E01b — Quầy đơn WC Nữ 0.50 m (×2 đồng bộ)",
            "4. CẬN CẢNH — Chậu sứ bo cong, vòi cổ ngỗng đồng & bình xà phòng",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  E01 · wc_lavabo (Double 1.10 m & Single 0.50 m · ×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
