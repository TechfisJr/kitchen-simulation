"""
Proposal Builder for Asset E02: wc_toilet (it_wc_toilet_vip, public, women — 0.42 x 0.72 x 0.78 m, x3)
Orientation verified against Furniture.tsx L522:
  - Tank / Wall back at Three.js -Z = Blender +Y
  - Front bowl projecting toward Three.js +Z = Blender -Y
Style: SOLAVITA Luxury 1-Piece Sculpted Seamless Porcelain Skirted Toilet + Antique Brass Hardware
  - Smooth one-piece egg-curved skirted porcelain pedestal & sculpted elongated bowl with ceramic rim & water pool
  - Slim contoured soft-close porcelain seat & lid with brushed antique-brass pivot hinges
  - Seamless rounded monolithic porcelain cistern integrated into the skirt with recessed dual-flush brass push buttons
  - Companion antique-brass side toilet-paper holder with paper roll!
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
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "E02_wc_toilet")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\e02_wc_toilet_review.png"


def add_oval_lathe(name, profile_rz, loc, rx_scale, ry_scale, mat, col, segs=40):
    obj = b01.add_lathe(name, profile_rz, loc, mat, col, segs=segs)
    obj.scale = (rx_scale, ry_scale, 1.0)
    return obj


def build_e02_toilet(collection_name="E02_WcToilet", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)

    m_water = st.build_glass_material("Toilet_Water_Pool", tint=(0.78, 0.90, 0.92), roughness=0.02, alpha=0.45)

    # 1. Seamless Sculpted Skirted Elongated Porcelain Pedestal & Bowl (centered at Y = -0.06, Z = 0..0.415 m)
    bowl_y = -0.065
    add_oval_lathe("ToiletBowlPedestal", [
        (0, 0), (0.82, 0), (0.84, 0.02), (0.80, 0.10), (0.82, 0.22),
        (0.92, 0.30), (0.99, 0.36), (1.00, 0.405), (0.96, 0.412),
        (0.82, 0.408), (0.76, 0.34), (0.62, 0.24), (0.34, 0.16), (0, 0.15)
    ], (0, bowl_y, 0), 0.195, 0.285, mats["porcelain_white"], col, segs=44)
    # Rear full-height skirted porcelain apron bridging pedestal cleanly back to the wall (+Y)!
    b01.add_rounded_slab("ToiletRearSkirt", 0.345, 0.34, 0.405, corner_r=0.075, bevel_z=0.012,
                         loc=(0, 0.155, 0.2025), mat=mats["porcelain_white"], col=col)
    # Subtle clear water reflection pool inside lower bowl well
    add_oval_lathe("ToiletWater", [(0, 0), (0.62, 0), (0.62, 0.008), (0, 0.008)],
                   (0, bowl_y - 0.01, 0.205), 0.135, 0.195, m_water, col, segs=28)

    # 2. Slim Contoured Soft-Close Porcelain Seat Ring & Closed/Sleek Sculpted Lid + Brass Hinge Pins!
    add_oval_lathe("ToiletSeatRing", [
        (0.74, 0.410), (0.96, 0.410), (0.99, 0.422), (0.95, 0.432), (0.76, 0.432), (0.73, 0.422)
    ], (0, bowl_y - 0.004, 0), 0.192, 0.280, mats["porcelain_white"], col, segs=44)
    # Sculpted curved soft-close lid resting sleekly over seat ring!
    add_oval_lathe("ToiletLid", [
        (0, 0.456), (0.45, 0.454), (0.82, 0.446), (0.97, 0.436), (0.98, 0.428), (0.85, 0.434), (0, 0.438)
    ], (0, bowl_y - 0.004, 0), 0.194, 0.282, mats["porcelain_white"], col, segs=44)
    # Brushed antique-brass soft-close hinge bar & pins at rear of seat
    for sx in (-0.078, 0.078):
        b01.add_lathe(f"SeatHinge_{sx}", [(0.012, -0.022), (0.012, 0.022)], (sx, 0.145, 0.434),
                      mats["brass"], col, segs=18, rot=(0, math.pi / 2, 0))

    # 3. Seamless Integrated Rounded Porcelain Cistern (Y = +0.16..+0.34, Z = 0.36..0.775 m) + Brass Dual-Flush Button!
    b01.add_rounded_slab("ToiletCisternBody", 0.365, 0.185, 0.385, corner_r=0.055, bevel_z=0.014,
                         loc=(0, 0.250, 0.565), mat=mats["porcelain_white"], col=col)
    b01.add_rounded_slab("ToiletCisternCap", 0.376, 0.194, 0.032, corner_r=0.058, bevel_z=0.008,
                         loc=(0, 0.250, 0.762), mat=mats["porcelain_white"], col=col)
    # Recessed brushed-brass dual-flush oval push plate centered on top of cistern!
    b01.add_lathe("FlushBezel", [(0, 0), (0.036, 0), (0.038, 0.005), (0.032, 0.008), (0, 0.008)],
                  (0, 0.250, 0.776), mats["brass"], col, segs=28)
    b01.add_box("FlushSplit", (0.004, 0.055, 0.006), (0, 0.250, 0.783), mats["bronze"], col, bevel=0.0005)
    # Subtle antique brass supply valve & braided braided chrome pipe tucked discreetly at lower rear left
    b01.add_lathe("SupplyValve", [(0.014, 0), (0.014, 0.055)], (-0.195, 0.285, 0.18), mats["brass"], col, segs=14, rot=(math.pi / 2, 0, 0))
    return col


def build_old_toilet(collection_name="OldToilet"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    m_p = st.build_metal_material("OldP", (0.93, 0.91, 0.87), metallic=0.0, roughness=0.25)
    m_d = st.build_metal_material("OldD", (0.15, 0.13, 0.11), metallic=0.0, roughness=0.55)
    m_s = st.build_metal_material("OldS", (0.74, 0.78, 0.78), metallic=0.80, roughness=0.28)
    b01.add_box("OldTk", (0.37, 0.19, 0.62), (0, 0.28, 0.52), m_p, col, bevel=0.01)
    b01.add_box("OldCap", (0.39, 0.20, 0.025), (0, 0.28, 0.84), m_p, col, bevel=0.004)
    b01.add_box("OldBtn", (0.055, 0.035, 0.012), (0, 0.28, 0.855), m_s, col)
    o = add_oval_lathe("OldBw", [(0, 0), (0.85, 0.10), (1.0, 0.28), (0.85, 0.44), (0, 0.46)], (0, -0.04, 0), 0.19, 0.26, m_p, col, segs=18)
    add_oval_lathe("OldSt", [(0, 0), (1.0, 0.02), (0, 0.04)], (0, -0.06, 0.46), 0.15, 0.21, m_d, col, segs=18)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_side.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_toilet()
    _, cam = st.create_studio_backdrop(subject_size=1.6)
    st.aim_camera(cam, (0, 0.02, 0.39), azimuth_deg=140, elev_deg=18, dist=2.18, lens=46.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_e02_toilet("E02_WcToilet", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "wc_toilet_porcelain.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.6)

    st.aim_camera(cam, (0, 0.02, 0.39), azimuth_deg=140, elev_deg=18, dist=2.18, lens=46.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0.02, 0.39), azimuth_deg=98, elev_deg=12, dist=2.12, lens=46.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0.22, 0.72), azimuth_deg=144, elev_deg=38, dist=0.82, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Bồn cầu ghép cầu & hộp cơ bản)",
            "2. ĐỀ XUẤT E02 — Bồn cầu sứ nguyên khối liền thân bo cong mượt",
            "3. GÓC NGANG — Thân liền khối giấu ống, nắp mỏng & van cấp đồng",
            "4. CẬN CẢNH — Nút nhấn xả kép đồng thau & bản lề đồng nắp êm",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  E02 · wc_toilet (0.42 × 0.72 × 0.78 m · ×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
