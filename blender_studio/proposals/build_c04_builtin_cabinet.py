"""
Proposal Builder for Asset C04: credenza_sideboard [style=built_in]
Two exact 1:1 non-stretched corridor built-in cabinets:
  - cab_wall_1:  0.75 x 0.53 x 2.20 m (Full-height Indochine rattan-and-walnut corridor armoire!)
  - cab_tt_west: 0.80 x 0.25 x 1.20 m (Shallow decorative corridor credenza with marble top & ceramic styling!)
Orientation verified against Furniture.tsx builtInCabinet:
  - Front doors face Three.js +Z = Blender -Y
  - Wall back at Three.js -Z = Blender +Y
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "C04_builtin_cabinet")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\c04_builtin_cabinet_review.png"


def add_rattan_walnut_door(name, w, h, loc, mats, col, handle_side=1, tall=True):
    """Mitered espresso-walnut door with woven Indochine rattan upper inlay, lower walnut pano & brass pull."""
    t = 0.024
    st_w = 0.052
    x, y, z = loc
    # Perimeter frame stiles & rails
    ik.add_wood_box(f"{name}_StL", (st_w, t, h), (x - w / 2 + st_w / 2, y, z), mats["walnut"], col, grain="V", bevel=0.002)
    ik.add_wood_box(f"{name}_StR", (st_w, t, h), (x + w / 2 - st_w / 2, y, z), mats["walnut"], col, grain="V", bevel=0.002)
    ik.add_wood_box(f"{name}_RlT", (w - st_w * 2, t, st_w), (x, y, z + h / 2 - st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
    ik.add_wood_box(f"{name}_RlB", (w - st_w * 2, t, st_w), (x, y, z - h / 2 + st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
    inner_w = w - st_w * 2
    if tall:
        # Mid lock rail splitting upper tall woven rattan panel (60%) & lower beveled walnut panel (40%)
        mid_z = z - h * 0.12
        ik.add_wood_box(f"{name}_MidRl", (inner_w, t, st_w * 0.9), (x, y, mid_z), mats["walnut"], col, grain="H", bevel=0.002)
        up_h = (z + h / 2 - st_w) - (mid_z + st_w * 0.45)
        up_zc = (mid_z + st_w * 0.45) + up_h / 2
        ik.add_rattan_panel(f"{name}_Rattan", inner_w, up_h, (x, y + 0.002, up_zc), "Y", mats, col)
        # Fine brass bead framing the rattan window
        for dz in (-up_h / 2, up_h / 2):
            b01.add_box(f"{name}_BrU_{dz:.2f}", (inner_w, 0.006, 0.005), (x, y - t * 0.42, up_zc + dz), mats["brass"], col, bevel=0.0005)
        lo_h = (mid_z - st_w * 0.45) - (z - h / 2 + st_w)
        lo_zc = (z - h / 2 + st_w) + lo_h / 2
        ik.add_wood_box(f"{name}_LoPano", (inner_w - 0.012, t * 0.65, lo_h - 0.012), (x, y + 0.002, lo_zc), mats["walnut_warm"], col, grain="V", bevel=0.004)
        # Long sculpted antique brass vertical handle bar
        hx = x + handle_side * (w / 2 - st_w * 0.55)
        b01.add_lathe(f"{name}_BarPull", [(0.0065, -0.22), (0.0065, 0.22)], (hx, y - t / 2 - 0.020, mid_z + 0.16), mats["brass"], col, segs=14)
        for dz in (-0.18, 0.18):
            b01.add_lathe(f"{name}_BarSt_{dz}", [(0.0045, 0), (0.0045, 0.020)], (hx, y - t / 2, mid_z + 0.16 + dz),
                          mats["brass"], col, segs=10, rot=(math.pi / 2, 0, 0))
    else:
        # Low corridor cabinet: full-door woven rattan inlay framed in brass + round brass medallion pull!
        in_h = h - st_w * 2
        ik.add_rattan_panel(f"{name}_Rattan", inner_w, in_h, (x, y + 0.002, z), "Y", mats, col)
        for dz in (-in_h / 2, in_h / 2):
            b01.add_box(f"{name}_Br_{dz:.2f}", (inner_w, 0.006, 0.005), (x, y - t * 0.42, z + dz), mats["brass"], col, bevel=0.0005)
        hx = x + handle_side * (w / 2 - st_w * 0.55)
        b01.add_lathe(f"{name}_Knob", [(0.005, 0), (0.005, 0.018), (0.016, 0.022), (0.016, 0.028), (0, 0.030)],
                      (hx, y - t / 2, z + h * 0.24), mats["brass"], col, segs=18, rot=(math.pi / 2, 0, 0))


def build_c04_tall(collection_name="C04_TallCabinet", mats=None):
    """cab_wall_1: 0.75 x 0.53 x 2.20 m floor-to-ceiling Indochine corridor armoire."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.75, 0.53, 2.20
    plinth_h = 0.11
    crown_h = 0.075
    ik.add_wood_box("TallPlinth", (W - 0.04, D - 0.06, plinth_h), (0, 0.02, plinth_h / 2), mats["bronze"], col, bevel=0.002)
    b01.add_box("TallPlinthBrass", (W - 0.036, 0.008, 0.012), (0, -D / 2 + 0.048, plinth_h - 0.008), mats["brass"], col, bevel=0.001)
    # Main walnut carcass
    body_h = H - plinth_h - crown_h
    body_zc = plinth_h + body_h / 2
    ik.add_wood_box("TallCarcass", (W, D - 0.026, body_h), (0, 0.013, body_zc), mats["walnut"], col, grain="V", bevel=0.0025)
    # Stepped crown cornice molding at ceiling top
    ik.add_wood_box("TallCrown1", (W + 0.02, D + 0.01, 0.038), (0, -0.005, H - crown_h + 0.019), mats["walnut"], col, grain="H", bevel=0.003)
    ik.add_wood_box("TallCrown2", (W + 0.045, D + 0.028, 0.038), (0, -0.014, H - 0.019), mats["walnut"], col, grain="H", bevel=0.003)
    b01.add_box("TallCrownBrass", (W + 0.022, 0.008, 0.009), (0, -D / 2 - 0.008, H - crown_h + 0.004), mats["brass"], col, bevel=0.001)
    # Twin tall woven-rattan & walnut doors
    dw = (W - 0.024) / 2.0
    for di, sx in enumerate((-1, 1)):
        add_rattan_walnut_door(f"TallDoor_{di}", dw - 0.004, body_h - 0.02, (sx * (dw / 2 + 0.003), -D / 2 + 0.012, body_zc),
                               mats, col, handle_side=-sx, tall=True)
    return col


def build_c04_low(collection_name="C04_LowCabinet", mats=None):
    """cab_tt_west: 0.80 x 0.25 x 1.20 m shallow decorative corridor credenza with marble top & ceramic display."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.80, 0.25, 1.20
    plinth_h = 0.10
    top_t = 0.034
    body_h = H - plinth_h - top_t
    body_zc = plinth_h + body_h / 2
    ik.add_wood_box("LowPlinth", (W - 0.04, D - 0.04, plinth_h), (0, 0.015, plinth_h / 2), mats["bronze"], col, bevel=0.002)
    b01.add_box("LowPlinthBrass", (W - 0.036, 0.008, 0.010), (0, -D / 2 + 0.032, plinth_h - 0.006), mats["brass"], col, bevel=0.001)
    ik.add_wood_box("LowCarcass", (W, D - 0.024, body_h), (0, 0.012, body_zc), mats["walnut"], col, grain="V", bevel=0.0025)
    ik.add_monolithic_marble_slab("LowMarbleTop", W + 0.024, D + 0.018, top_t, corner_r=0.012, bevel_z=0.0035,
                                  loc=(0, -0.006, H - top_t / 2), mat=mats["marble"], col=col)
    b01.add_rounded_band("LowTopBrass", W + 0.022, D + 0.016, 0.012, corner_r=0.012, thick=0.003,
                         loc=(0, -0.006, H - top_t / 2 - 0.002), mat=mats["brass"], col=col)
    dw = (W - 0.024) / 2.0
    for di, sx in enumerate((-1, 1)):
        add_rattan_walnut_door(f"LowDoor_{di}", dw - 0.004, body_h - 0.02, (sx * (dw / 2 + 0.003), -D / 2 + 0.012, body_zc),
                               mats, col, handle_side=-sx, tall=False)
    # Gallery ceramic styling on marble top
    ik.add_meiping_vase("LowCabVase", -0.16, 0.0, H, 0.92, mats["ceramic_celadon"], mats["brass"], col)
    ik.add_ginger_jar("LowCabJar", 0.14, 0.0, H, 0.85, mats["ceramic_cobalt"], mats["brass"], col)
    return col


def build_old_cabinet(collection_name="OldCabinet"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.75, 0.53, 2.20
    m_cr = st.build_metal_material("OldCr", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.55)
    m_dk = st.build_metal_material("OldDk", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    b01.add_box("OldPl", (W - 0.04, D - 0.08, 0.10), (0, 0.03, 0.05), m_dk, col)
    b01.add_box("OldBd", (W, D - 0.02, H - 0.10), (0, 0.01, H / 2 + 0.05), m_cr, col)
    for sx in (-1, 1):
        b01.add_box(f"OldD_{sx}", (W / 2 - 0.012, 0.024, H - 0.12), (sx * W / 4, -D / 2 + 0.012, H / 2 + 0.05), m_cr, col)
        b01.add_box(f"OldH_{sx}", (0.014, 0.018, 0.50), (sx * 0.05, -D / 2 - 0.012, 1.05), m_gold, col)
    b01.add_box("OldTop", (W, D, 0.04), (0, 0, H - 0.02), m_cr, col)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_tall.png")
    p3 = os.path.join(OUT_DIR, "panel3_low.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_cabinet()
    _, cam = st.create_studio_backdrop(subject_size=3.2)
    st.aim_camera(cam, (0, 0, 1.12), azimuth_deg=148, elev_deg=8, dist=4.85, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_t = build_c04_tall("C04_TallCabinet", mats)
    b01.export_staging_glb(col_t, os.path.join(OUT_DIR, "cabinet_builtin_tall_2200.glb"))
    _, cam = st.create_studio_backdrop(subject_size=3.2)
    st.aim_camera(cam, (0, 0, 1.12), azimuth_deg=148, elev_deg=8, dist=4.85, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, -0.22, 1.25), azimuth_deg=155, elev_deg=8, dist=1.35, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_l = build_c04_low("C04_LowCabinet", mats)
    b01.export_staging_glb(col_l, os.path.join(OUT_DIR, "cabinet_builtin_low_1200.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.4)
    st.aim_camera(cam, (0, 0, 0.78), azimuth_deg=148, elev_deg=10, dist=3.50, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Tủ âm tường cánh phẳng trơn)",
            "2. ĐỀ XUẤT C04a — Tủ cao 2.20 m (cánh gỗ khảm mây + phào trần)",
            "3. ĐỀ XUẤT C04b — Tủ thấp hành lang 1.20 m (mặt đá + gốm trang trí)",
            "4. CẬN CẢNH — Lưới mây mắt cáo, chỉ đồng & tay nắm đồng đúc dài",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  C04 · built_in_cabinet (2.20 m & 1.20 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
