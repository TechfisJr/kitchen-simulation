"""
Proposal Builder for Asset C03: reception_cashier [style=half_round] (it_receptionist, 1.08 x 0.48 x 0.85 m)
Orientation verified against Furniture.tsx:
  - Guest-facing curved fluted walnut demilune front at Three.js +Z = Blender -Y
  - Staff-facing flat hostess side at Three.js -Z = Blender +Y
Style: SOLAVITA Indochine Boutique Hostess Reception Podium
  - Full-height curved fluted smoked-walnut drum body (32 vertical half-round flutes) framed with antique brass trim
  - Recessed dark-bronze kick plinth + seamless Calacatta marble curved top (40 mm) with flush brass edge band
  - Staff side: recessed walnut open storage cubby & cash drawer with brass bar pull
  - Sleek ultra-thin anodized-bronze POS touchscreen terminal on sculpted articulated brass stand
  - Cognac leather reservation ledger with brass clasp, brass pen cup & mini 24-rib opal brass reception lamp!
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
import build_c02_half_round_console as c02
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "C03_reception_cashier")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\c03_reception_cashier_review.png"


def build_c03_reception(collection_name="C03_ReceptionCashier", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.08, 0.48, 0.85
    y_wall = D / 2.0
    plinth_h = 0.095
    top_t = 0.040
    body_h = H - top_t - plinth_h
    body_zc = plinth_h + body_h / 2.0

    # 1. Recessed dark-bronze demilune kick plinth + brass base reveal strip
    c02.add_demilune_slab("RecPlinth", W - 0.08, D - 0.05, plinth_h, plinth_h / 2.0, mats["bronze"], col, bevel_z=0.002)
    c02.add_demilune_slab("RecPlinthBrass", W - 0.072, D - 0.045, 0.012, plinth_h - 0.008, mats["brass"], col, bevel_z=0.001)

    # 2. Full-height curved smoked-walnut drum body + 32 vertical half-round flutes + brass top/bottom rails!
    c02.add_demilune_slab("RecBody", W - 0.036, D - 0.025, body_h, body_zc, mats["walnut"], col, bevel_z=0.002)
    # Upper & lower curved antique brass accent bands wrapping around the fluted front
    for bz in (plinth_h + 0.045, H - top_t - 0.045):
        c02.add_demilune_slab(f"RecBrassBand_{bz:.2f}", W - 0.018, D - 0.012, 0.014, bz, mats["brass"], col, bevel_z=0.001)
    # 32 crisp half-round vertical flutes hugging the curved drum perimeter
    rx_f, ry_f = (W - 0.032) / 2.0, D - 0.022
    flute_h = body_h - 0.115
    for i in range(32):
        a = math.pi * (0.04 + 0.92 * i / 31)
        fx, fy = rx_f * math.cos(a), y_wall - ry_f * math.sin(a)
        b01.add_lathe(f"RecFlute_{i}", [(0.011, -flute_h / 2), (0.011, flute_h / 2)], (fx, fy, body_zc), mats["walnut"], col, segs=8)

    # Recessed staff cash drawer & brass pull on the flat +Y staff face
    ik.add_wood_box("StaffDrawerFace", (W - 0.18, 0.022, 0.145), (0, y_wall - 0.005, H - top_t - 0.105), mats["walnut_warm"], col, grain="H", bevel=0.0025)
    b01.add_box("StaffDrawerPull", (0.16, 0.016, 0.010), (0, y_wall + 0.014, H - top_t - 0.105), mats["brass"], col, bevel=0.0015)
    ik.add_wood_box("StaffDoorL", ((W - 0.20) / 2, 0.022, body_h - 0.22), (-(W - 0.20) / 4 - 0.004, y_wall - 0.005, plinth_h + (body_h - 0.22) / 2 + 0.02), mats["walnut"], col, grain="V", bevel=0.002)
    ik.add_wood_box("StaffDoorR", ((W - 0.20) / 2, 0.022, body_h - 0.22), ((W - 0.20) / 4 + 0.004, y_wall - 0.005, plinth_h + (body_h - 0.22) / 2 + 0.02), mats["walnut"], col, grain="V", bevel=0.002)
    for sx in (-1, 1):
        b01.add_box(f"StaffDoorPull_{sx}", (0.012, 0.016, 0.12), (sx * 0.036, y_wall + 0.014, body_zc - 0.02), mats["brass"], col, bevel=0.0015)

    # 3. Seamless Monolithic Calacatta Marble Top (40 mm) + Flush Antique Brass Edge Band!
    c02.add_demilune_slab("RecMarbleTop", W, D, top_t, H - top_t / 2, mats["marble"], col, bevel_z=0.0045, is_marble=True)
    c02.add_demilune_slab("RecTopBrass", W + 0.006, D + 0.004, 0.018, H - top_t / 2 - 0.002, mats["brass"], col, bevel_z=0.001)

    # 4. Sleek Ultra-Thin Hospitality POS Terminal on Sculpted Articulated Brass Stand!
    px, py = -0.14, 0.06
    b01.add_rounded_slab("PosBase", 0.18, 0.14, 0.014, corner_r=0.018, bevel_z=0.002, loc=(px, py, H + 0.007), mat=mats["bronze"], col=col)
    b01.add_box("PosNeck", (0.036, 0.018, 0.14), (px, py - 0.02, H + 0.075), mats["brass"], col, bevel=0.003, rot=(0.24, 0, 0))
    # Ultra-slim aluminum-bronze bezel angled comfortably for hostess (screen faces +Y staff side, clean back faces -Y guest side!)
    b01.add_box("PosChassis", (0.32, 0.016, 0.215), (px, py + 0.01, H + 0.185), mats["bronze"], col, bevel=0.004, rot=(-0.28, 0, 0))
    b01.add_box("PosBrassFrame", (0.324, 0.006, 0.219), (px, py + 0.006, H + 0.185), mats["brass"], col, bevel=0.0015, rot=(-0.28, 0, 0))
    b01.add_box("PosScreen", (0.295, 0.004, 0.190), (px, py + 0.019, H + 0.185), mats["screen_pos"], col, bevel=0.001, rot=(-0.28, 0, 0))
    # Subtle rear guest-facing customer display badge on back of POS
    b01.add_box("PosGuestLogo", (0.075, 0.003, 0.022), (px, py + 0.001, H + 0.185), mats["brass"], col, bevel=0.0005, rot=(-0.28, 0, 0))

    # 5. Cognac-Leather Reservation Ledger, Brass Pen Holder & Mini 24-Rib Opal Brass Hostess Lamp!
    b01.add_box("LeatherFolio", (0.22, 0.28, 0.022), (0.16, -0.02, H + 0.011), mats["leather_cognac"], col, bevel=0.003, rot=(0, 0, -0.18))
    b01.add_box("FolioSpineBrass", (0.014, 0.282, 0.024), (0.056, -0.038, H + 0.012), mats["brass"], col, bevel=0.001, rot=(0, 0, -0.18))
    b01.add_box("FolioPages", (0.205, 0.268, 0.016), (0.165, -0.02, H + 0.011), mats["linen_oat"], col, bevel=0.001, rot=(0, 0, -0.18))
    # Brass pen cylinder + angled fountain pen
    b01.add_lathe("PenCup", [(0, 0), (0.022, 0), (0.024, 0.072), (0.021, 0.072), (0.019, 0.008), (0, 0.008)],
                  (0.03, 0.13, H), mats["brass"], col, segs=24)
    b01.add_lathe("PenBody", [(0.0045, 0), (0.0035, 0.13)], (0.035, 0.13, H + 0.015), mats["bronze"], col, segs=12, rot=(0.25, 0.15, 0))
    # Signature 24-rib opal brass welcome lamp on right wing!
    b01.add_ribbed_table_lamp("HostessLamp", 0.36, 0.06, H, mats, col)
    return col


def build_old_reception(collection_name="OldReception"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.08, 0.48, 0.85
    m_cr = st.build_metal_material("OldCr", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.48)
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    m_dk = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    m_sc = st.build_metal_material("OldSc", (0.40, 0.53, 0.49), metallic=0.0, roughness=0.30)
    c02.add_demilune_slab("OldTop", W, D, 0.045, H - 0.0225, m_cr, col, bevel_z=0.002)
    c02.add_demilune_slab("OldAp", W * 0.92, D * 0.92, 0.12, H - 0.11, m_oak, col, bevel_z=0.001)
    for sx in (-1, 1):
        b01.add_box(f"OldLg_{sx}", (0.04, 0.04, H - 0.17), (sx * W * 0.275, 0.0, (H - 0.17) / 2), m_gold, col, bevel=0.002)
    b01.add_box("OldPosB", (0.28, 0.20, 0.035), (0, 0.07, H + 0.045), m_dk, col, bevel=0.002)
    b01.add_box("OldPosM", (0.34, 0.035, 0.27), (0, 0.095, H + 0.22), m_dk, col, bevel=0.002)
    b01.add_box("OldPosS", (0.29, 0.006, 0.21), (0, 0.073, H + 0.22), m_sc, col, bevel=0.001)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_guest_front.png")
    p3 = os.path.join(OUT_DIR, "panel3_staff_back.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_reception()
    _, cam = st.create_studio_backdrop(subject_size=2.2)
    st.aim_camera(cam, (0, 0, 0.60), azimuth_deg=148, elev_deg=14, dist=2.85, lens=45.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_c03_reception("C03_ReceptionCashier", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "reception_demilune_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.2)

    st.aim_camera(cam, (0, 0, 0.60), azimuth_deg=148, elev_deg=14, dist=2.85, lens=45.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0.04, 0.60), azimuth_deg=-30, elev_deg=16, dist=2.80, lens=45.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.06, 0.02, 0.96), azimuth_deg=155, elev_deg=20, dist=1.18, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Chân hộp thô & máy POS 2 khối hộp)",
            "2. ĐỀ XUẤT C03 — Mặt khách (thân nan gỗ óc chó bán nguyệt + đồng)",
            "3. MẶT LỄ TÂN — Ngăn kéo, tủ cất đồ & màn hình POS viền mỏng",
            "4. CẬN CẢNH — POS chân đồng, sổ đặt bàn bọc da & đèn bàn gân 24 múi",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  C03 · reception_cashier (1.08 × 0.48 × 0.85 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
