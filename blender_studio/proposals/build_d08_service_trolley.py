"""
Proposal Builder for Asset D08: service_trolley (FOH Fine-Dining Room, 0.75 x 0.45 x 0.90 m)
Style: SOLAVITA Indochine Michelin Fine-Dining Gueridon Service Trolley
  - Curved tubular brushed antique-brass push-bar frame with cognac stitched leather grip handle
  - 2 richly rimmed smoked-walnut trays: upper monolithic Calacatta marble serving deck + lower wine-service tray
    with 3 forged brass bottle-retaining rings & perimeter gallery rails
  - 4 cast antique-brass swivel casters with matte-black rubber tyres & fork housings
  - Fine-dining room staging: gleaming domed silver/brass cloche over porcelain service plate, folded cream linen
    service cloth, crystal wine decanter & antique brass champagne bucket!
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "D08_service_trolley")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\d08_service_trolley_review.png"


def build_d08_service_trolley(collection_name="D08_ServiceTrolley", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.75, 0.45, 0.90
    hw, hd = W / 2.0, D / 2.0
    m_rubber = st.build_metal_material("Trolley_Rubber_Tyre", (0.07, 0.07, 0.08), metallic=0.0, roughness=0.80)

    # 1. 4 Swiveling Antique Brass Casters with Rubber Tyres + 4 Tubular Brass Corner Uprights!
    px, py = hw - 0.045, hd - 0.042
    top_z = H - 0.085  # Upper tray deck at Z = 0.815 m; curved push handle rises gracefully to Z = 0.90 m!
    low_z = 0.235
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * px, sy * py
            # Rubber wheel + brass hub + caster fork + swivel bearing collar
            b01.add_lathe(f"WheelTyre_{sx}_{sy}", [
                (0.036, -0.013), (0.048, -0.011), (0.050, 0), (0.048, 0.011), (0.036, 0.013)
            ], (cx, cy, 0.050), m_rubber, col, segs=24, rot=(math.pi / 2, 0, 0))
            b01.add_lathe(f"WheelHub_{sx}_{sy}", [
                (0, -0.015), (0.036, -0.015), (0.036, 0.015), (0, 0.015)
            ], (cx, cy, 0.050), mats["brass"], col, segs=20, rot=(math.pi / 2, 0, 0))
            b01.add_box(f"WheelFork_{sx}_{sy}", (0.022, 0.036, 0.055), (cx, cy, 0.082), mats["brass"], col, bevel=0.002)
            b01.add_lathe(f"CasterCollar_{sx}_{sy}", [(0.020, 0.105), (0.022, 0.125), (0.015, 0.135)], (cx, cy, 0), mats["brass"], col, segs=18)
            # Vertical tubular antique brass upright leg
            b01.add_lathe(f"LegPost_{sx}_{sy}", [(0.013, 0.125), (0.013, top_z + 0.035)], (cx, cy, 0), mats["brass"], col, segs=20)
            if sx == 1:
                # Turned ball finial capping front uprights
                b01.add_lathe(f"Finial_{sy}", [(0.013, 0), (0.018, 0.014), (0.014, 0.026), (0, 0.032)],
                              (cx, cy, top_z + 0.035), mats["brass"], col, segs=18)

    # Graceful curved cantilevered brass push-handle rising from -X uprights to Z = 0.90 m with stitched cognac leather grip!
    for sy in (-1, 1):
        bm_h = bmesh.new()
        pts = [
            Vector((-px, sy * py, top_z + 0.025)),
            Vector((-px - 0.015, sy * py, H - 0.015)),
            Vector((-px - 0.055, sy * py, H)),
            Vector((-px - 0.085, sy * py, H)),
        ]
        b04.add_curved_tube(bm_h, pts, [0.0125, 0.012, 0.012, 0.012], segs=12)
        bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces[:])
        mh = bpy.data.meshes.new(f"PushArm_{sy}")
        bm_h.to_mesh(mh)
        bm_h.free()
        b01.link_obj(f"PushArm_{sy}", mh, mats["brass"], col=col, smooth=True)
    # Crossbar handle wrapped in cognac leather!
    b01.add_lathe("PushBarBrass", [(0.012, -py), (0.012, py)], (-px - 0.085, 0, H), mats["brass"], col, segs=20, rot=(math.pi / 2, 0, 0))
    b01.add_lathe("PushBarLeather", [(0.015, -py * 0.72), (0.015, py * 0.72)], (-px - 0.085, 0, H), mats["leather_cognac"], col, segs=20, rot=(math.pi / 2, 0, 0))

    # 2. Upper Monolithic Calacatta Marble & Walnut Serving Tray (Z = 0.815 m) + Brass Gallery Rail!
    tw, td = W - 0.05, D - 0.04
    b01.add_rounded_slab("UpperTrayWalnut", tw, td, 0.032, corner_r=0.028, bevel_z=0.004, loc=(0, 0, top_z), mat=mats["walnut"], col=col, uv_scale=1.2)
    ik.add_monolithic_marble_slab("UpperTrayMarble", tw - 0.036, td - 0.036, 0.014, corner_r=0.020, bevel_z=0.002, loc=(0, 0, top_z + 0.012), mat=mats["marble"], col=col)
    b01.add_rounded_band("UpperGalleryRail", tw - 0.012, td - 0.012, 0.008, corner_r=0.024, thick=0.005, loc=(0, 0, top_z + 0.055), mat=mats["brass"], col=col)
    for gx in (-0.20, 0.0, 0.20):
        for sy in (-1, 1):
            b01.add_lathe(f"UpPin_{gx}_{sy}", [(0.004, 0), (0.004, 0.040)], (gx, sy * (td / 2 - 0.010), top_z + 0.016), mats["brass"], col, segs=10)

    # 3. Lower Espresso-Walnut Tray (Z = 0.235 m) + Brass Gallery + 3 Built-In Wine Bottle Holder Rings!
    b01.add_rounded_slab("LowerTrayWalnut", tw, td, 0.030, corner_r=0.028, bevel_z=0.004, loc=(0, 0, low_z), mat=mats["walnut"], col=col, uv_scale=1.2)
    b01.add_rounded_band("LowerGalleryRail", tw - 0.012, td - 0.012, 0.008, corner_r=0.024, thick=0.005, loc=(0, 0, low_z + 0.068), mat=mats["brass"], col=col)
    for gx in (-0.20, 0.0, 0.20):
        for sy in (-1, 1):
            b01.add_lathe(f"LoPin_{gx}_{sy}", [(0.004, 0), (0.004, 0.052)], (gx, sy * (td / 2 - 0.010), low_z + 0.015), mats["brass"], col, segs=10)
    # 3 Brass bottle-holder collars on the left end of the lower tray
    for bi in range(3):
        by = -0.105 + bi * 0.105
        b01.add_lathe(f"BottleRing_{bi}", [(0.042, 0), (0.048, 0.003), (0.042, 0.006)], (-0.24, by, low_z + 0.088), mats["brass"], col, segs=24)

    # 4. Fine-Dining Service Styling on Both Decks!
    # Upper deck: Porcelain platter + gleaming domed silver-steel serving cloche with brass ring handle + folded napkin!
    uz = top_z + 0.019
    b01.add_lathe("ServicePlatter", [(0, 0), (0.125, 0), (0.148, 0.014), (0.144, 0.017), (0, 0.006)], (0.08, 0.0, uz), mats["porcelain_white"], col, segs=36)
    b01.add_lathe("SilverCloche", [
        (0.128, 0.006), (0.132, 0.014), (0.128, 0.042), (0.112, 0.088), (0.080, 0.128), (0.036, 0.150), (0, 0.156)
    ], (0.08, 0.0, uz), mats["steel"], col, segs=36)
    b01.add_lathe("ClocheHandle", [(0.012, 0.154), (0.008, 0.168), (0.018, 0.180), (0.014, 0.194), (0, 0.198)], (0.08, 0.0, uz), mats["brass"], col, segs=20)
    # Folded warm linen service cloth & gleaming crystal wine decanter on the left side of upper deck
    b01.add_rounded_slab("ServiceNapkin", 0.17, 0.24, 0.012, corner_r=0.012, bevel_z=0.004, loc=(-0.18, 0.02, uz + 0.006), mat=mats["linen_oat"], col=col)
    b01.add_lathe("WineDecanter", [
        (0, 0), (0.072, 0), (0.078, 0.028), (0.068, 0.078), (0.024, 0.145), (0.020, 0.215), (0.028, 0.238),
        (0.026, 0.238), (0.018, 0.212), (0.064, 0.074), (0, 0.008)
    ], (-0.18, -0.04, uz + 0.012), mats["glass_clear"], col, segs=32)

    # Lower deck: Stack of 4 porcelain dinner plates + antique brass wine chiller bucket!
    lz = low_z + 0.015
    for pi in range(4):
        b01.add_lathe(f"StackPlate_{pi}", [(0, 0), (0.095, 0), (0.122, 0.014), (0.118, 0.017), (0, 0.007)],
                      (0.16, 0.0, lz + pi * 0.016), mats["porcelain_white"], col, segs=32)
    b01.add_lathe("LowerIceBucket", [
        (0, 0), (0.065, 0), (0.076, 0.11), (0.092, 0.19), (0.096, 0.20), (0.088, 0.20), (0.064, 0.018), (0, 0.016)
    ], (-0.08, 0.02, lz), mats["brass"], col, segs=32)
    return col


def build_old_trolley(collection_name="OldTrolley"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 0.75, 0.45, 0.90
    m_st = st.build_metal_material("OldSteel", (0.76, 0.78, 0.77), metallic=0.88, roughness=0.26)
    m_rb = st.build_metal_material("OldRb", (0.14, 0.15, 0.16), metallic=0.0, roughness=0.80)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * W * 0.46, sy * D * 0.42
            b01.add_lathe(f"OP_{sx}_{sy}", [(0.0125, 0.13), (0.0125, H - 0.015)], (x, y, 0), m_st, col, segs=14)
            b01.add_lathe(f"OW_{sx}_{sy}", [(0.05, -0.013), (0.05, 0.013)], (x, y, 0.05), m_rb, col, segs=18, rot=(math.pi / 2, 0, 0))
    for z in (0.20, H - 0.025):
        b01.add_box(f"OS_{z}", (W * 0.94, D * 0.86, 0.012), (0, 0, z), m_st, col)
    b01.add_lathe("OH", [(0.014, -D * 0.36), (0.014, D * 0.36)], (-W * 0.585, 0, H + 0.005), m_st, col, segs=12, rot=(math.pi / 2, 0, 0))
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_handle34.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_trolley()
    _, cam = st.create_studio_backdrop(subject_size=1.8)
    st.aim_camera(cam, (0, 0, 0.50), azimuth_deg=142, elev_deg=16, dist=2.55, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_d08_service_trolley("D08_ServiceTrolley", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "service_trolley_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.8)

    st.aim_camera(cam, (-0.02, 0, 0.52), azimuth_deg=142, elev_deg=16, dist=2.58, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (-0.02, 0, 0.52), azimuth_deg=-136, elev_deg=16, dist=2.58, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (-0.02, 0.0, 0.86), azimuth_deg=146, elev_deg=22, dist=0.92, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Xe đẩy inox công nghiệp giữa phòng ăn)",
            "2. ĐỀ XUẤT D08 — Xe phục vụ gueridon đồng thau, gỗ óc chó & mặt đá",
            "3. GÓC TAY ĐẨY — Tay nắm bọc da cognac, vòng giữ chai & bánh xoay",
            "4. CẬN CẢNH — Lồng chụp món inox, bình thở rượu pha lê & khăn linen",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  D08 · service_trolley (0.75 × 0.45 × 0.90 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
