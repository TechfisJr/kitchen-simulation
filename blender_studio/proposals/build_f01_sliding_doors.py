"""
Proposal Builder for Asset F01: door_double [style=sliding] (door_main 2.10x0.15x2.20, door_lobby_double 1.04x0.15x2.20)
Exports modular single sliding leaf `door_sliding_leaf_indochine.glb` (1.05 x 0.048 x 2.20 m, centered X=0, base Z=0)
so BOTH sliding doors retain live smooth sliding animation in Equipment.tsx while upgrading to Indochine craftsmanship!
Style: SOLAVITA Indochine Grand Entry Sliding Double Door
  - Mitered smoked-walnut stiles & rails with deep shadow joints
  - Upper translucent fluted/frosted glass subdivided by authentic antique-brass geometric Indochine fretwork lattice
  - Lower recessed beveled walnut pano panel framed with inlaid antique-brass fillets
  - Tall sculpted antique-brass vertical push/pull bar handles on BOTH faces (front & back!)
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "F01_sliding_doors")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\f01_sliding_doors_review.png"


def build_sliding_leaf(collection_name, W=1.05, T=0.048, H=2.20, x_off=0.0, y_off=0.0, handle_side=-1, mats=None, col=None):
    """Builds one grand Indochine sliding door leaf (1.05 x 0.048 x 2.20 m) centered at (x_off, y_off), Z = 0..H."""
    if col is None:
        col = bpy.data.collections.new(collection_name)
        bpy.context.scene.collection.children.link(col)
    st_w = 0.115
    rail_bot = 0.155
    rail_mid = 0.095
    rail_top = 0.125
    mid_z = 0.84
    pfx = f"Leaf_{int(round(x_off * 100))}"

    # 1. Mitered Smoked-Walnut Outer Stiles & Horizontal Rails
    ik.add_wood_box(f"{pfx}_StL", (st_w, T, H), (x_off - W / 2 + st_w / 2, y_off, H / 2), mats["walnut"], col, grain="V", bevel=0.0025)
    ik.add_wood_box(f"{pfx}_StR", (st_w, T, H), (x_off + W / 2 - st_w / 2, y_off, H / 2), mats["walnut"], col, grain="V", bevel=0.0025)
    ik.add_wood_box(f"{pfx}_RlB", (W - st_w * 2, T, rail_bot), (x_off, y_off, rail_bot / 2), mats["walnut"], col, grain="H", bevel=0.0025)
    ik.add_wood_box(f"{pfx}_RlM", (W - st_w * 2, T, rail_mid), (x_off, y_off, mid_z), mats["walnut"], col, grain="H", bevel=0.0025)
    ik.add_wood_box(f"{pfx}_RlT", (W - st_w * 2, T, rail_top), (x_off, y_off, H - rail_top / 2), mats["walnut"], col, grain="H", bevel=0.0025)
    # Brushed antique-brass bottom kick plate & edge lip
    b01.add_box(f"{pfx}_Kick", (W - 0.01, T + 0.004, 0.065), (x_off, y_off, 0.0325), mats["brass"], col, bevel=0.001)

    in_w = W - st_w * 2
    # 2. Lower Recessed Beveled Walnut Pano Panel + Inlaid Brass Frame on BOTH Faces!
    lo_h = (mid_z - rail_mid / 2) - rail_bot
    lo_zc = rail_bot + lo_h / 2
    ik.add_wood_box(f"{pfx}_LoCore", (in_w + 0.01, T * 0.45, lo_h + 0.01), (x_off, y_off, lo_zc), mats["walnut"], col, grain="V", bevel=0.002)
    ik.add_wood_box(f"{pfx}_LoRaise", (in_w - 0.065, T * 0.72, lo_h - 0.065), (x_off, y_off, lo_zc), mats["walnut_warm"], col, grain="V", bevel=0.006)
    for sy in (-1, 1):
        by = y_off + sy * (T * 0.38)
        bw, bh = in_w - 0.04, lo_h - 0.04
        b01.add_box(f"{pfx}_LoBrT_{sy}", (bw, 0.005, 0.006), (x_off, by, lo_zc + bh / 2), mats["brass"], col, bevel=0.0005)
        b01.add_box(f"{pfx}_LoBrB_{sy}", (bw, 0.005, 0.006), (x_off, by, lo_zc - bh / 2), mats["brass"], col, bevel=0.0005)
        b01.add_box(f"{pfx}_LoBrL_{sy}", (0.006, 0.005, bh), (x_off - bw / 2, by, lo_zc), mats["brass"], col, bevel=0.0005)
        b01.add_box(f"{pfx}_LoBrR_{sy}", (0.006, 0.005, bh), (x_off + bw / 2, by, lo_zc), mats["brass"], col, bevel=0.0005)

    # 3. Upper Translucent Frosted Glass Window + Indochine Antique-Brass Geometric Lattice Mullions!
    up_z0 = mid_z + rail_mid / 2
    up_z1 = H - rail_top
    up_h = up_z1 - up_z0
    up_zc = (up_z0 + up_z1) / 2
    g_obj = b01.add_box(f"{pfx}_Glass", (in_w + 0.008, 0.010, up_h + 0.008), (x_off, y_off, up_zc), mats["glass_frosted"], col, bevel=0.0)
    g_obj.data.polygons.foreach_set("use_smooth", [False] * len(g_obj.data.polygons))
    # Brass glazing bead perimeter + 2x3 Indochine lattice grid + ornate corner stepped squares!
    b_t = 0.014
    for dz in (-up_h / 2 + 0.008, up_h / 2 - 0.008):
        b01.add_box(f"{pfx}_GlFrameH_{dz:.2f}", (in_w, 0.022, b_t), (x_off, y_off, up_zc + dz), mats["brass"], col, bevel=0.001)
    for dx in (-in_w / 2 + 0.008, in_w / 2 - 0.008):
        b01.add_box(f"{pfx}_GlFrameV_{dx:.2f}", (b_t, 0.022, up_h), (x_off + dx, y_off, up_zc), mats["brass"], col, bevel=0.001)
    # Center vertical brass mullion + 2 horizontal muntin bars + decorative Indochine inset inner frame!
    b01.add_box(f"{pfx}_GridV0", (0.012, 0.022, up_h), (x_off, y_off, up_zc), mats["brass"], col, bevel=0.001)
    for fz in (0.33, 0.67):
        b01.add_box(f"{pfx}_GridH_{fz:.2f}", (in_w, 0.022, 0.012), (x_off, y_off, up_z0 + up_h * fz), mats["brass"], col, bevel=0.001)
    # Signature Indochine corner stepped brass fretwork squares at the 4 corners of the glass bay!
    for sx in (-1, 1):
        for sz in (-1, 1):
            cx = x_off + sx * (in_w / 2 - 0.075)
            cz = up_zc + sz * (up_h / 2 - 0.075)
            b01.add_box(f"{pfx}_FretH_{sx}_{sz}", (0.13, 0.020, 0.009), (cx, y_off, cz - sz * 0.06), mats["brass"], col, bevel=0.001)
            b01.add_box(f"{pfx}_FretV_{sx}_{sz}", (0.009, 0.020, 0.13), (cx - sx * 0.06, y_off, cz), mats["brass"], col, bevel=0.001)

    # 4. Tall Sculpted Antique-Brass Architectural Pull Bar on BOTH Faces!
    hx = x_off + handle_side * (W / 2 - st_w * 0.52)
    for sy in (-1, 1):
        hy = y_off + sy * (T / 2 + 0.036)
        b01.add_lathe(f"{pfx}_Pull_{sy}", [(0.011, -0.34), (0.011, 0.34)], (hx, hy, 1.08), mats["brass"], col, segs=18)
        for dz in (-0.28, 0.28):
            b01.add_lathe(f"{pfx}_PullSt_{sy}_{dz}", [(0.008, 0), (0.008, 0.036)], (hx, y_off + sy * (T / 2), 1.08 + dz),
                          mats["brass"], col, segs=12, rot=(-sy * math.pi / 2, 0, 0))
            b01.add_lathe(f"{pfx}_PullRos_{sy}_{dz}", [(0.022, 0), (0.020, 0.006)], (hx, y_off + sy * (T / 2), 1.08 + dz),
                          mats["brass"], col, segs=18, rot=(-sy * math.pi / 2, 0, 0))
    return col


def add_portal_architrave(W, H, mats, col):
    """Stepped Indochine carved walnut door surround, brass top pelmet & floor track for studio showcase."""
    D_fr = 0.17
    for sx in (-1, 1):
        ik.add_wood_box(f"Jamb_{sx}", (0.11, D_fr, H + 0.12), (sx * (W / 2 + 0.055), 0, (H + 0.12) / 2), mats["walnut"], col, grain="V", bevel=0.003)
        ik.add_wood_box(f"PlinthBlk_{sx}", (0.125, D_fr + 0.02, 0.14), (sx * (W / 2 + 0.055), 0, 0.07), mats["walnut"], col, grain="V", bevel=0.003)
    ik.add_wood_box("HeaderPelmet", (W + 0.28, D_fr + 0.025, 0.14), (0, 0, H + 0.07), mats["walnut"], col, grain="H", bevel=0.004)
    b01.add_box("HeaderBrass", (W + 0.24, D_fr + 0.030, 0.014), (0, 0, H + 0.015), mats["brass"], col, bevel=0.001)
    b01.add_box("FloorTrack", (W + 0.08, 0.06, 0.010), (0, 0, 0.005), mats["brass"], col, bevel=0.001)


def build_old_sliding(collection_name="OldSliding"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, H = 2.10, 2.20
    m_o = st.build_metal_material("OldO", (0.36, 0.25, 0.16), metallic=0.0, roughness=0.58)
    m_g = st.build_metal_material("OldG", (0.70, 0.56, 0.30), metallic=0.80, roughness=0.32)
    m_gl = st.build_glass_material("OldGl", tint=(0.88, 0.90, 0.90), roughness=0.18, alpha=0.40)
    for sx in (-1, 1):
        b01.add_box(f"OJ_{sx}", (0.05, 0.13, H), (sx * (W / 2 + 0.025), 0, H / 2), m_o, col)
        b01.add_box(f"OL_{sx}", (W / 2 - 0.02, 0.035, H - 0.04), (sx * W / 4, sx * 0.02, H / 2), m_o, col)
        b01.add_box(f"OG_{sx}", (W / 2 - 0.24, 0.040, 1.05), (sx * W / 4, sx * 0.02, 1.48), m_gl, col)
        b01.add_box(f"OH_{sx}", (0.02, 0.08, 0.35), (sx * 0.10, sx * 0.02, 1.05), m_g, col)
    b01.add_box("OHd", (W + 0.10, 0.14, 0.06), (0, 0, H + 0.03), m_o, col)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_closed.png")
    p3 = os.path.join(OUT_DIR, "panel3_open.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_sliding()
    _, cam = st.create_studio_backdrop(subject_size=4.2)
    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=155, elev_deg=5, dist=5.45, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # First export clean modular 1-leaf GLB (centered at X=0, Z=0..2.20 m) for live sliding animation!
    ik.clear_scene()
    mats = ik.create_indochine_materials()
    col_leaf = build_sliding_leaf("F01_SlidingLeaf", W=1.05, T=0.048, H=2.20, x_off=0.0, y_off=0.0, handle_side=1, mats=mats)
    b01.export_staging_glb(col_leaf, os.path.join(OUT_DIR, "door_sliding_leaf_indochine.glb"))

    # Full 2-leaf grand entry sliding showcase (Closed)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_full = bpy.data.collections.new("F01_FullClosed")
    bpy.context.scene.collection.children.link(col_full)
    add_portal_architrave(2.10, 2.20, mats, col_full)
    build_sliding_leaf("L", 1.05, 0.048, 2.20, -0.525, -0.028, handle_side=1, mats=mats, col=col_full)
    build_sliding_leaf("R", 1.05, 0.048, 2.20, 0.525, 0.028, handle_side=-1, mats=mats, col=col_full)
    _, cam = st.create_studio_backdrop(subject_size=4.2)
    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=155, elev_deg=5, dist=5.45, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.05, -0.04, 1.18), azimuth_deg=150, elev_deg=6, dist=1.65, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    # Half-open sliding state to demonstrate sleek interactive sliding reveal!
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_op = bpy.data.collections.new("F01_FullOpen")
    bpy.context.scene.collection.children.link(col_op)
    add_portal_architrave(2.10, 2.20, mats, col_op)
    build_sliding_leaf("L", 1.05, 0.048, 2.20, -0.92, -0.028, handle_side=1, mats=mats, col=col_op)
    build_sliding_leaf("R", 1.05, 0.048, 2.20, 0.92, 0.028, handle_side=-1, mats=mats, col=col_op)
    _, cam = st.create_studio_backdrop(subject_size=4.4)
    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=152, elev_deg=6, dist=5.85, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Cửa trượt đôi khung phẳng cơ bản)",
            "2. ĐỀ XUẤT F01 — Cửa trượt đôi chính sảnh (kính mờ nan đồng + pano)",
            "3. TRẠNG THÁI MỞ — Giữ nguyên chuyển động trượt mượt hai cánh",
            "4. CẬN CẢNH — Họa tiết nan đồng góc Indochine, kính mờ & tay nắm đồng",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  F01 · door_double [sliding] (2.10 & 1.04 m · ×2)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
