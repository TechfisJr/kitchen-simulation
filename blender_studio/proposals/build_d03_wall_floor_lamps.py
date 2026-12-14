"""
Proposal Builder for Asset D03: BrassWallSconce (x6) & BrassFloorLamp (x3) (WallFixtures.tsx)
Exports TWO matched high-craft Indochine pleated-silk & antique brass accent lighting GLBs:
  - wall_sconce_indochine.glb (projects toward Three.js +Z = Blender -Y from wall backplate at Y=0!)
  - floor_lamp_indochine.glb  (weighted Calacatta marble & brass ring base, curved arc stem 1.68 m, 32-pleat silk shade!)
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
import build_d02_dining_pendant as d02
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "D03_wall_floor_lamps")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\d03_wall_floor_lamps_review.png"


def make_silk_glow_mat():
    m = bpy.data.materials.new("Pleated_Silk_Shade")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.96, 0.91, 0.80, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.84, 0.54, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 2.6
    m.use_backface_culling = False
    return m


def build_wall_sconce(collection_name="D03_WallSconce", mats=None):
    """Wall backplate flush at Y=0, arm projects forward along Blender -Y (= Three.js +Z!)."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    m_silk = make_silk_glow_mat()

    # 1. Stepped cast antique brass rosette backplate + knurled wall collar
    b01.add_lathe("SconceBackplate", [
        (0, 0), (0.056, 0), (0.058, 0.006), (0.050, 0.014), (0.036, 0.020), (0.022, 0.028), (0, 0.028)
    ], (0, 0, 0), mats["brass"], col, segs=36, rot=(math.pi / 2, 0, 0))
    # Sculpted curved swan arm projecting forward to (0, -0.115, 0)
    bm_a = bmesh.new()
    pts = [
        Vector((0, -0.022, 0.0)),
        Vector((0, -0.068, -0.008)),
        Vector((0, -0.105, -0.004)),
        Vector((0, -0.115, 0.024)),
    ]
    b04.add_curved_tube(bm_a, pts, [0.010, 0.0085, 0.0085, 0.0095], segs=12)
    bmesh.ops.recalc_face_normals(bm_a, faces=bm_a.faces[:])
    ma = bpy.data.meshes.new("SconceArm")
    bm_a.to_mesh(ma)
    bm_a.free()
    b01.link_obj("SconceArm", ma, mats["brass"], col=col, smooth=True)
    # Decorative vertical turned candle bobeche & bottom drop finial rod!
    b01.add_lathe("SconceBobeche", [
        (0, -0.115), (0.007, -0.095), (0.012, -0.072), (0.008, -0.050),
        (0.011, -0.010), (0.022, 0.018), (0.028, 0.026), (0.018, 0.034), (0.014, 0.068), (0, 0.068)
    ], (0, -0.115, 0), mats["brass"], col, segs=24)

    # 2. 24-Pleat Glowing Cream-Silk Cylindrical Shade + Top & Bottom Brass Trim Rings!
    d02.add_pleated_shade("SconceShade", r_bot=0.072, r_top=0.058, h=0.22, n_pleats=24, depth=0.009, z0=0.025, mat=m_silk, col=col)
    for obj in col.objects:
        if obj.name == "SconceShade":
            obj.location = (0, -0.115, 0)
    b01.add_lathe("SconceRimBot", [(0.068, 0.021), (0.076, 0.024), (0.068, 0.028)], (0, -0.115, 0), mats["brass"], col, segs=36)
    b01.add_lathe("SconceRimTop", [(0.054, 0.242), (0.062, 0.245), (0.054, 0.249)], (0, -0.115, 0), mats["brass"], col, segs=36)
    return col


def build_floor_lamp(collection_name="D03_FloorLamp", mats=None):
    """Weighted Calacatta marble + brass base, slender curved brass cantilever stem (H=1.68 m) & 32-pleat silk drum shade."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    m_silk = make_silk_glow_mat()

    # 1. Weighted circular Calacatta marble plinth wrapped in brushed antique brass bezel!
    b01.add_lathe("FloorBaseBrass", [
        (0, 0), (0.178, 0), (0.180, 0.012), (0.174, 0.026), (0.168, 0.030), (0, 0.030)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    b01.add_lathe("FloorBaseMarble", [
        (0, 0.024), (0.165, 0.024), (0.165, 0.036), (0.155, 0.042), (0, 0.042)
    ], (0, 0, 0), mats["marble"], col, segs=48)

    # 2. Rear cast-brass stanchion collar + slender curved cantilever stem rising to 1.68 m!
    stem_y = 0.125  # +Y rear side (lamp overhangs forward toward -Y = Three.js +Z!)
    b01.add_lathe("FloorStemBase", [
        (0.028, 0.036), (0.022, 0.065), (0.015, 0.095), (0.012, 0.12)
    ], (0, stem_y, 0), mats["brass"], col, segs=24)
    # Decorative mid-height turned brass collar & rotary dimmer knob
    b01.add_lathe("FloorStemMidCollar", [
        (0.012, 1.02), (0.018, 1.04), (0.018, 1.08), (0.012, 1.10)
    ], (0, stem_y, 0), mats["brass"], col, segs=24)

    bm_s = bmesh.new()
    pts = [
        Vector((0, stem_y, 0.10)),
        Vector((0, stem_y, 1.48)),
        Vector((0, stem_y - 0.015, 1.59)),
        Vector((0, stem_y - 0.065, 1.655)),
        Vector((0, 0.015, 1.675)),
        Vector((0, -0.025, 1.662)),
        Vector((0, -0.035, 1.615)),
        Vector((0, -0.035, 1.555)),
    ]
    b04.add_curved_tube(bm_s, pts, [0.0115, 0.0105, 0.010, 0.0095, 0.0095, 0.0095, 0.0095, 0.011], segs=14)
    bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces[:])
    ms = bpy.data.meshes.new("FloorArcStem")
    bm_s.to_mesh(ms)
    bm_s.free()
    b01.link_obj("FloorArcStem", ms, mats["brass"], col=col, smooth=True)

    # 3. 32-Pleat Glowing Cream-Silk Cylindrical Drum Shade (Ø 0.30 m × H 0.36 m) + Brass Trim Rings!
    sh_y = -0.035
    d02.add_pleated_shade("FloorLampShade", r_bot=0.152, r_top=0.138, h=0.36, n_pleats=32, depth=0.011, z0=1.22, mat=m_silk, col=col)
    for obj in col.objects:
        if obj.name == "FloorLampShade":
            obj.location = (0, sh_y, 0)
    b01.add_lathe("FloorRimBot", [(0.146, 1.216), (0.157, 1.220), (0.146, 1.225)], (0, sh_y, 0), mats["brass"], col, segs=44)
    b01.add_lathe("FloorRimTop", [(0.132, 1.576), (0.143, 1.580), (0.132, 1.585)], (0, sh_y, 0), mats["brass"], col, segs=44)
    b01.add_lathe("FloorSocketCap", [(0.024, 1.555), (0.016, 1.585), (0, 1.595)], (0, sh_y, 0), mats["brass"], col, segs=24)
    return col


def build_old_pair(collection_name="OldLamps"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.86, roughness=0.28)
    m_sh = st.build_emissive_material("OldSh", (0.98, 0.90, 0.72), strength=2.2)
    # Old floor lamp at X=-0.35
    b01.add_lathe("OldFBase", [(0.155, 0), (0.175, 0.012), (0.155, 0.024)], (-0.35, 0, 0), m_gold, col, segs=24)
    b01.add_lathe("OldFStem", [(0.011, 0.012), (0.009, 1.64)], (-0.35, 0.165, 0), m_gold, col, segs=12)
    b01.add_box("OldFArm", (0.018, 0.17, 0.018), (-0.35, 0.082, 1.65), m_gold, col)
    b01.add_lathe("OldFShade", [(0.135, 1.225), (0.128, 1.575)], (-0.35, 0, 0), m_sh, col, segs=24)
    # Old sconce floating at X=+0.38, Z=1.15
    b01.add_lathe("OldSPl", [(0, 0), (0.048, 0), (0.042, 0.024)], (0.38, 0, 1.15), m_gold, col, segs=16, rot=(math.pi / 2, 0, 0))
    b01.add_box("OldSArm", (0.016, 0.085, 0.016), (0.38, -0.055, 1.15), m_gold, col)
    b01.add_lathe("OldSShade", [(0.062, 1.13), (0.056, 1.34)], (0.38, -0.095, 0), m_sh, col, segs=20)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_floor_lamp.png")
    p3 = os.path.join(OUT_DIR, "panel3_wall_sconce.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_pair()
    _, cam = st.create_studio_backdrop(subject_size=2.6)
    st.aim_camera(cam, (0.0, 0.0, 0.86), azimuth_deg=146, elev_deg=8, dist=4.05, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Export & Render Floor Lamp
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_fl = build_floor_lamp("D03_FloorLamp", mats)
    b01.export_staging_glb(col_fl, os.path.join(OUT_DIR, "floor_lamp_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.4)
    st.aim_camera(cam, (0, 0, 0.86), azimuth_deg=134, elev_deg=8, dist=3.95, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0.02, 1.46), azimuth_deg=126, elev_deg=8, dist=1.45, lens=48.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    # Export & Render Wall Sconce (mounted on studio wall sample for presentation)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_ws = build_wall_sconce("D03_WallSconce", mats)
    b01.export_staging_glb(col_ws, os.path.join(OUT_DIR, "wall_sconce_indochine.glb"))
    # Shift sconce up for clean studio backdrop render + subtle wall panel behind it
    for o in col_ws.objects:
        o.location.z += 0.55
    b01.add_box("StudioWallSample", (0.85, 0.04, 0.95), (0, 0.022, 0.62), mats["linen_oat"], col=None, bevel=0.002)
    _, cam = st.create_studio_backdrop(subject_size=1.4)
    st.aim_camera(cam, (0, -0.07, 0.64), azimuth_deg=142, elev_deg=8, dist=1.28, lens=48.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Đèn cây & đèn tường ống trơn)",
            "2. ĐỀ XUẤT D03a — Đèn cây cần cong đồng đế đá marble + chóa lụa 32 ly",
            "3. ĐỀ XUẤT D03b — Đèn tường cổ thiên nga đồng + chóa lụa 24 ly (×6)",
            "4. CẬN CẢNH — Cần đồng uốn cong, viền đồng & nếp lụa xếp ly phát sáng",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  D03 · WallSconce (×6) & FloorLamp (×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
