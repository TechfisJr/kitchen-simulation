"""
Proposal Builder for Asset B09: sofa_lounge (it_lounge_sofa, 3.10 x 0.85 x 0.80 m, rot: 135)
Orientation verified against Furniture.tsx:
  - Three.js +Z (seating front) = Blender -Y
  - Three.js -Z (backrest)      = Blender +Y
Style: SOLAVITA Indochine Heritage Rattan & Linen Grand Lounge Sofa
  - Exposed sculpted smoked-walnut perimeter plinth cradle + 6 turned tapered legs with antique brass sabots
  - Architectural walnut side & rear arm frames with authentic criss-cross woven Indochine rattan cane side inlays
  - 4 deep loose warm-oatmeal linen seat cushions with organic crowning & welted piping
  - 4 plush reclined back cushions + 5 contrasting Indochine throw pillows (jade velvet, antique gold, navy silk)
"""
import math
import os
import sys
import bpy

PROP_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_DIR = os.path.dirname(PROP_DIR)
sys.path.insert(0, STUDIO_DIR)
sys.path.insert(0, PROP_DIR)
import asset_studio as st
import build_b01_dining_table as b01
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "B09_sofa_lounge")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b09_sofa_lounge_review.png"


def build_b09_sofa_lounge(collection_name="B09_SofaLounge", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 3.10, 0.85, 0.80
    hw, hd = W / 2.0, D / 2.0
    leg_h = 0.165
    rail_h = 0.082
    seat_base_z = leg_h + rail_h  # 0.247 m

    # 1. Exposed Sculpted Smoked-Walnut Cradle Rails + 6 Tapered Legs with Antique Brass Sabots!
    ik.add_wood_box("FrameFrontRail", (W - 0.08, 0.055, rail_h), (0, -hd + 0.048, leg_h + rail_h / 2), mats["walnut"], col, grain="H", bevel=0.005)
    ik.add_wood_box("FrameBackRail", (W - 0.08, 0.055, rail_h), (0, hd - 0.048, leg_h + rail_h / 2), mats["walnut"], col, grain="H", bevel=0.005)
    for sx in (-1, 1):
        ik.add_wood_box(f"FrameSideRail_{sx}", (0.055, D - 0.06, rail_h), (sx * (hw - 0.048), 0, leg_h + rail_h / 2), mats["walnut"], col, grain="H", bevel=0.005)
    # Recessed dark upholstered seat platform deck
    b01.add_box("SeatDeckPlatform", (W - 0.14, D - 0.12, 0.055), (0, 0, seat_base_z - 0.015), mats["linen_sand"], col, bevel=0.004)
    # Fine brass accent fillet inset along the front walnut stretcher
    b01.add_box("FrontRailBrass", (W - 0.20, 0.006, 0.008), (0, -hd + 0.020, leg_h + rail_h * 0.5), mats["brass"], col, bevel=0.001)

    for lx in (-hw + 0.085, 0.0, hw - 0.085):
        for ly in (-hd + 0.085, hd - 0.085):
            # Tapered turned walnut leg with gleaming brushed-brass foot sabot!
            b01.add_lathe(f"LegSabot_{lx:.2f}_{ly:.2f}", [
                (0, 0), (0.018, 0), (0.021, 0.058), (0.0225, 0.062), (0, 0.062)
            ], (lx, ly, 0), mats["brass"], col, segs=20)
            b01.add_lathe(f"LegWalnut_{lx:.2f}_{ly:.2f}", [
                (0.021, 0.060), (0.028, leg_h + 0.015), (0, leg_h + 0.015)
            ], (lx, ly, 0), mats["walnut"], col, segs=20)

    # 2. Architectural Smoked-Walnut Armrests & Back Frame with Woven Rattan Cane Panels!
    arm_h = 0.64
    arm_t = 0.068
    for sx in (-1, 1):
        ax = sx * (hw - arm_t / 2)
        # Front & rear vertical arm stiles + sculpted rounded top arm cap + bottom arm rail
        ik.add_wood_box(f"ArmFrontPost_{sx}", (arm_t, 0.068, arm_h - leg_h), (ax, -hd + 0.055, leg_h + (arm_h - leg_h) / 2), mats["walnut"], col, grain="V", bevel=0.006)
        ik.add_wood_box(f"ArmRearPost_{sx}", (arm_t, 0.068, H - leg_h - 0.06), (ax, hd - 0.055, leg_h + (H - leg_h - 0.06) / 2), mats["walnut"], col, grain="V", bevel=0.006)
        ik.add_wood_box(f"ArmTopCap_{sx}", (arm_t + 0.018, D - 0.04, 0.046), (ax, 0.0, arm_h), mats["walnut"], col, grain="H", bevel=0.010)
        # Authentic Indochine woven rattan cane panel framed neatly inside each armrest!
        ik.add_rattan_panel(f"ArmRattan_{sx}", D - 0.19, arm_h - seat_base_z - 0.04,
                            (ax, 0.0, (seat_base_z + arm_h) / 2 - 0.01), "X", mats, col)
        # Upholstered inner side bolster pad so guests lean comfortably against soft linen
        ik.add_soft_cushion(f"ArmBolster_{sx}", 0.075, D - 0.22, 0.26,
                            (ax - sx * (arm_t / 2 + 0.036), -0.02, seat_base_z + 0.24), mats["linen_oat"], col, crown=0.012)

    # Exposed rear walnut back frame with 3 framed woven rattan cane panels (gorgeous from behind too!)
    back_h = H - 0.055
    ik.add_wood_box("BackTopRail", (W - 0.04, 0.055, 0.052), (0, hd - 0.055, back_h), mats["walnut"], col, grain="H", bevel=0.008)
    n_bays = 3
    bay_w = (W - 0.28) / n_bays
    for bi in range(n_bays + 1):
        px = -(W - 0.28) / 2 + bi * bay_w
        if 0 < bi < n_bays:
            ik.add_wood_box(f"BackMullion_{bi}", (0.055, 0.048, back_h - seat_base_z), (px, hd - 0.055, (seat_base_z + back_h) / 2), mats["walnut"], col, grain="V", bevel=0.004)
    for bi in range(n_bays):
        bx = -(W - 0.28) / 2 + (bi + 0.5) * bay_w
        ik.add_rattan_panel(f"BackRattan_{bi}", bay_w - 0.06, back_h - seat_base_z - 0.06,
                            (bx, hd - 0.055, (seat_base_z + back_h) / 2), "Y", mats, col)

    # 3. 4 Deep Loose Oatmeal-Linen Seat Cushions + 4 Lush Reclined Back Cushions!
    inner_w = W - 0.295
    n_cush = 4
    cw = inner_w / n_cush
    seat_d = D - 0.14
    seat_h_cush = 0.185
    for i in range(n_cush):
        cx = -inner_w / 2 + cw * (i + 0.5)
        ik.add_soft_cushion(f"LoungeSeat_{i}", cw - 0.012, seat_d, seat_h_cush,
                            (cx, -0.035, seat_base_z + seat_h_cush / 2), mats["linen_oat"], col, crown=0.022, bulge=0.014)
        # Tall lush reclined back cushion rising gracefully slightly above the timber rail (H = 0.80 m!)
        ik.add_soft_cushion(f"LoungeBack_{i}", cw - 0.016, 0.175, 0.41,
                            (cx, hd - 0.175, seat_base_z + seat_h_cush + 0.165), mats["linen_oat"], col,
                            rot=(-0.18, 0, 0), crown=0.024, bulge=0.016)

    # 4. 5 Sculpted Indochine Scatter Pillows (Jade Velvet, Gold Silk, Navy & Terracotta)!
    pillows = [
        (-1.14, 0.08, 0.57, 0.40, 0.38, 0.14, mats["velvet_jade"], mats["pillow_gold"], (-0.28, 0.14, 0.35)),
        (-0.56, 0.12, 0.56, 0.36, 0.35, 0.13, mats["pillow_gold"], mats["linen_sand"], (-0.30, -0.06, -0.12)),
        (0.02,  0.13, 0.56, 0.38, 0.36, 0.13, mats["pillow_navy"], mats["pillow_gold"], (-0.28, 0.04, 0.10)),
        (0.58,  0.12, 0.56, 0.36, 0.35, 0.13, mats["pillow_terracotta"], mats["linen_sand"], (-0.30, 0.06, -0.15)),
        (1.14,  0.08, 0.57, 0.40, 0.38, 0.14, mats["velvet_jade"], mats["pillow_gold"], (-0.28, -0.14, -0.35)),
    ]
    for pi, (px, py, pz, pw, ph, pt, pmat, pipe_m, prot) in enumerate(pillows):
        ik.add_pillow(f"LoungePillow_{pi}", pw, ph, pt, (px, py, pz), pmat, col, piping_mat=pipe_m, rot=prot)
    return col


def build_old_sofa_lounge(collection_name="OldSofaLounge"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 3.10, 0.85, 0.80
    m_dark = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    m_lin = st.build_metal_material("OldLin", (0.80, 0.75, 0.65), metallic=0.0, roughness=0.84)
    m_lin2 = st.build_metal_material("OldLin2", (0.68, 0.62, 0.52), metallic=0.0, roughness=0.86)
    b01.add_box("OldPl", (W - 0.04, D - 0.04, 0.12), (0, 0, 0.06), m_dark, col, bevel=0.004)
    b01.add_box("OldBase", (W, D, 0.16), (0, 0, 0.20), m_lin2, col, bevel=0.004)
    for sx in (-1, 1):
        b01.add_box(f"OldArm_{sx}", (0.12, D, H * 0.8 - 0.28), (sx * (W / 2 - 0.06), 0, (0.28 + H * 0.8) / 2), m_lin2, col, bevel=0.04, segs=2)
    b01.add_box("OldBack", (W, 0.08, H - 0.28), (0, D / 2 - 0.04, (0.28 + H) / 2), m_lin2, col, bevel=0.004)
    cw = (W - 0.24) / 5
    for i in range(5):
        cx = -(W - 0.24) / 2 + cw * (i + 0.5)
        b01.add_box(f"OldSeat_{i}", (cw - 0.02, D - 0.18, 0.16), (cx, -0.08, 0.39), m_lin, col, bevel=0.04, segs=3)
    for i in range(18):
        fw = (W - 0.24) / 18
        b01.add_box(f"OldFl_{i}", (fw - 0.006, 0.18, H - 0.46), (-(W - 0.24) / 2 + fw * (i + 0.5), D / 2 - 0.13, 0.64), m_lin, col, bevel=0.03, segs=2, rot=(-0.14, 0, 0))
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_rear34.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_sofa_lounge()
    _, cam = st.create_studio_backdrop(subject_size=4.2)
    st.aim_camera(cam, (0, 0, 0.44), azimuth_deg=144, elev_deg=17, dist=4.15, lens=45.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_b09_sofa_lounge("B09_SofaLounge", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "sofa_lounge_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=4.2)

    st.aim_camera(cam, (0, 0, 0.44), azimuth_deg=144, elev_deg=17, dist=4.15, lens=45.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 0.44), azimuth_deg=-38, elev_deg=18, dist=4.15, lens=45.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (-0.98, -0.05, 0.48), azimuth_deg=134, elev_deg=17, dist=1.65, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Khối đệm hộp thiếu khung gỗ & mây đan)",
            "2. ĐỀ XUẤT B09 — Mặt trước 3/4 (khung gỗ óc chó + đệm linen + gối)",
            "3. MẶT LƯNG 360° — 3 khoang mây đan Indochine & chân bọc đồng",
            "4. CẬN CẢNH — Tay vịn gỗ khảm mây mắt cáo, đường may & gối lụa",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B09 · sofa_lounge (3.10 × 0.85 × 0.80 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
