"""
Proposal Builder for Asset F02: door_single (5 FOH / WC / Lobby doors ONLY — 3 kitchen doors stay 100% untouched!)
Exports modular FOH single door leaf `door_single_leaf_indochine.glb` (0.85 x 0.044 x 2.20 m, centered X=0, base Z=0)
so all FOH hinged doors retain smooth interactive swing animation!
Style: SOLAVITA Indochine 3-Panel Architectural Walnut Pano Single Door
  - Mitered espresso-walnut stiles & rails + 3 recessed beveled warm-walnut pano panels with inlaid antique-brass fillets
  - Sculpted cast antique-brass lever handle with circular rosette escutcheon & keyhole cylinder on BOTH faces
  - 3 antique-brass butt hinge barrels along the hinge stile + brass kick strip!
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
import build_f01_sliding_doors as f01
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "F02_single_doors")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\f02_single_doors_review.png"


def build_single_leaf(collection_name="F02_SingleLeaf", W=0.85, T=0.044, H=2.20, mats=None, col=None):
    """Builds one 0.85 x 0.044 x 2.20 m Indochine 3-panel walnut single door leaf (centered X=0, Z=0..H)."""
    if col is None:
        col = bpy.data.collections.new(collection_name)
        bpy.context.scene.collection.children.link(col)
    st_w = 0.112
    in_w = W - st_w * 2

    # 1. Outer stiles & 4 horizontal rails dividing the leaf into 3 balanced Indochine architectural pano tiers!
    ik.add_wood_box("S_StL", (st_w, T, H), (-W / 2 + st_w / 2, 0, H / 2), mats["walnut"], col, grain="V", bevel=0.0025)
    ik.add_wood_box("S_StR", (st_w, T, H), (W / 2 - st_w / 2, 0, H / 2), mats["walnut"], col, grain="V", bevel=0.0025)
    rails = [(0.0, 0.16), (0.76, 0.10), (1.76, 0.085), (H - 0.115, 0.115)]
    for ri, (z0, rh) in enumerate(rails):
        ik.add_wood_box(f"S_Rail_{ri}", (in_w, T, rh), (0, 0, z0 + rh / 2), mats["walnut"], col, grain="H", bevel=0.0025)
    b01.add_box("S_Kick", (W - 0.008, T + 0.003, 0.055), (0, 0, 0.0275), mats["brass"], col, bevel=0.001)

    # 2. 3 Recessed Beveled Walnut Pano Panels (Bottom, Tall Center, Top Transom) with Inlaid Brass Fillets!
    panels = [(0.16, 0.76), (0.86, 1.76), (1.845, H - 0.115)]
    for pi, (z0, z1) in enumerate(panels):
        ph = z1 - z0
        zc = (z0 + z1) / 2
        ik.add_wood_box(f"S_Core_{pi}", (in_w + 0.01, T * 0.45, ph + 0.01), (0, 0, zc), mats["walnut"], col, grain="V", bevel=0.0015)
        ik.add_wood_box(f"S_Raise_{pi}", (in_w - 0.06, T * 0.74, ph - 0.06), (0, 0, zc), mats["walnut_warm"], col, grain="V", bevel=0.006)
        bw, bh = in_w - 0.036, ph - 0.036
        for sy in (-1, 1):
            by = sy * (T * 0.38)
            b01.add_box(f"S_BrT_{pi}_{sy}", (bw, 0.005, 0.0055), (0, by, zc + bh / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"S_BrB_{pi}_{sy}", (bw, 0.005, 0.0055), (0, by, zc - bh / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"S_BrL_{pi}_{sy}", (0.0055, 0.005, bh), (-bw / 2, by, zc), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"S_BrR_{pi}_{sy}", (0.0055, 0.005, bh), (bw / 2, by, zc), mats["brass"], col, bevel=0.0005)

    # 3. Cast Antique-Brass Lever Handle, Rosette Escutcheon & Keyhole Cylinder on BOTH Faces (right latch stile)!
    hx = W / 2 - st_w * 0.50
    hz = 1.02
    for sy in (-1, 1):
        # Upper circular handle rosette + neck + gracefully contoured lever bar
        b01.add_lathe(f"HandleRos_{sy}", [(0, 0), (0.028, 0), (0.026, 0.009), (0, 0.009)],
                      (hx, sy * (T / 2), hz), mats["brass"], col, segs=24, rot=(-sy * math.pi / 2, 0, 0))
        b01.add_lathe(f"HandleNeck_{sy}", [(0.0095, 0), (0.0095, 0.044)],
                      (hx, sy * (T / 2), hz), mats["brass"], col, segs=16, rot=(-sy * math.pi / 2, 0, 0))
        b01.add_box(f"HandleLever_{sy}", (0.125, 0.014, 0.020), (hx - 0.052, sy * (T / 2 + 0.046), hz), mats["brass"], col, bevel=0.004)
        # Lower keyhole cylinder escutcheon
        b01.add_lathe(f"LockRos_{sy}", [(0, 0), (0.024, 0), (0.022, 0.008), (0, 0.008)],
                      (hx, sy * (T / 2), hz - 0.082), mats["brass"], col, segs=24, rot=(-sy * math.pi / 2, 0, 0))
        b01.add_box(f"LockSlot_{sy}", (0.005, 0.004, 0.018), (hx, sy * (T / 2 + 0.008), hz - 0.082), mats["bronze"], col)

    # 4. 3 Brass Architectural Butt Hinge Barrels along left hinge edge
    for hi, hz_h in enumerate((0.28, 1.10, 1.92)):
        b01.add_lathe(f"Hinge_{hi}", [(0.009, -0.055), (0.009, 0.055)], (-W / 2 - 0.004, -T / 2 + 0.004, hz_h), mats["brass"], col, segs=14)
    return col


def build_old_single(collection_name="OldSingle"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, H = 0.85, 2.20
    m_o = st.build_metal_material("OldO", (0.36, 0.25, 0.16), metallic=0.0, roughness=0.58)
    m_g = st.build_metal_material("OldG", (0.72, 0.56, 0.30), metallic=0.80, roughness=0.32)
    for sx in (-1, 1):
        b01.add_box(f"OJ_{sx}", (0.045, 0.13, H), (sx * (W / 2 + 0.022), 0, H / 2), m_o, col)
    b01.add_box("OHd", (W + 0.09, 0.14, 0.06), (0, 0, H + 0.03), m_o, col)
    b01.add_box("OL", (W - 0.01, 0.038, H - 0.02), (0, 0, H / 2), m_o, col)
    b01.add_box("OK", (0.09, 0.06, 0.022), (W / 2 - 0.08, -0.03, 1.02), m_g, col)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_front.png")
    p3 = os.path.join(OUT_DIR, "panel3_angle.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_single()
    _, cam = st.create_studio_backdrop(subject_size=3.2)
    st.aim_camera(cam, (0, 0, 1.14), azimuth_deg=152, elev_deg=6, dist=4.95, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Export modular single door leaf GLB (no frame so swing animation stays 100% live!)
    ik.clear_scene()
    mats = ik.create_indochine_materials()
    col_leaf = build_single_leaf("F02_SingleLeaf", 0.85, 0.044, 2.20, mats=mats)
    b01.export_staging_glb(col_leaf, os.path.join(OUT_DIR, "door_single_leaf_indochine.glb"))

    # Add frame for presentation renders
    f01.add_portal_architrave(0.85, 2.20, mats, col_leaf)
    st.configure_cycles_optix(samples=96, width=960, height=540)
    _, cam = st.create_studio_backdrop(subject_size=3.2)

    st.aim_camera(cam, (0, 0, 1.14), azimuth_deg=152, elev_deg=6, dist=4.95, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 1.14), azimuth_deg=-148, elev_deg=8, dist=4.90, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.28, -0.04, 1.00), azimuth_deg=142, elev_deg=8, dist=0.92, lens=56.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Cửa đi 1 cánh phẳng trơn)",
            "2. ĐỀ XUẤT F02 — Cửa pano gỗ óc chó 3 tầng khảm chỉ đồng (FOH/WC)",
            "3. GÓC NGHIÊNG — Phào khung cửa, bản lề đồng & nẹp chân đồng",
            "4. CẬN CẢNH — Tay nắm gạt đồng thau đúc, mặt bích tròn & ổ khóa thật",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  F02 · door_single FOH/WC (×5 · Không sửa cửa bếp)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
