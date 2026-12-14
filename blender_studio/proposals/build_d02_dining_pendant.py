"""
Proposal Builder for Asset D02: DiningPendant (9 pendants hanging over SOLAVITA dining tables)
Geometry origin: bottom of shade at Z = 0.0 m (matches Pendant.tsx position=[x, bottom, z]!),
rising to ceiling canopy at Z = 1.00 m (drop = 3.50 - 2.50 = 1.00 m!).
Style: SOLAVITA Indochine 36-Pleat Glowing Cream-Silk & Antique Brass Dining Pendant (Ø 0.44 m)
  - 36 crisp sculpted vertical silk pleats glowing warmly from within + double-sided fabric sheen
  - Scalloped brushed antique brass crown gallery collar & fine lower brass rim band
  - Frosted warm-opal recessed glass diffuser dish with turned brass bottom acorn finial
  - Braided dark-bronze cloth cord + stepped turned antique brass ceiling canopy!
"""
import math
import os
import sys
import bpy
import bmesh

PROP_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_DIR = os.path.dirname(PROP_DIR)
sys.path.insert(0, STUDIO_DIR)
sys.path.insert(0, PROP_DIR)
import asset_studio as st
import build_b01_dining_table as b01
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "D02_dining_pendant")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\d02_dining_pendant_review.png"


def add_pleated_shade(name, r_bot, r_top, h, n_pleats, depth, z0, mat, col, wall_t=0.004):
    """Builds a sculpted 36-pleat folded silk lampshade with crisp accordion ridges & warm glowing shader."""
    bm = bmesh.new()
    segs = n_pleats * 2
    z_steps = 8
    outer, inner = [], []
    for iz in range(z_steps + 1):
        tz = iz / z_steps
        z = z0 + tz * h
        # Subtle graceful pagoda flare curve (slightly wider near bottom lip)
        r_base = r_bot + (r_top - r_bot) * (tz ** 0.88)
        ro, ri = [], []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            dr = (depth * 0.5) if (i % 2 == 0) else (-depth * 0.5)
            r_o = r_base + dr * (0.55 + 0.45 * (1.0 - tz * 0.5))
            r_i = max(0.01, r_o - wall_t)
            ro.append(bm.verts.new((r_o * math.cos(a), r_o * math.sin(a), z)))
            ri.append(bm.verts.new((r_i * math.cos(a), r_i * math.sin(a), z)))
        outer.append(ro)
        inner.append(ri)
    for iz in range(z_steps):
        for i in range(segs):
            inext = (i + 1) % segs
            bm.faces.new((outer[iz][i], outer[iz][inext], outer[iz + 1][inext], outer[iz + 1][i]))
            bm.faces.new((inner[iz][inext], inner[iz][i], inner[iz + 1][i], inner[iz + 1][inext]))
    for i in range(segs):
        inext = (i + 1) % segs
        bm.faces.new((outer[-1][i], outer[-1][inext], inner[-1][inext], inner[-1][i]))
        bm.faces.new((inner[0][i], inner[0][inext], outer[0][inext], outer[0][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, (0, 0, z0), scale=3.0)
    return b01.link_obj(name, mesh, mat, col=col, smooth=False, weighted=False)


def build_d02_pendant(collection_name="D02_DiningPendant", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)

    # Warm glowing pleated cream-silk shade material (compatible with Three.js Opal_Ribbed/Pleated_Silk glow)
    m_silk = bpy.data.materials.new("Pleated_Silk_Shade")
    m_silk.use_nodes = True
    bsdf = m_silk.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.96, 0.91, 0.80, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.84, 0.54, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 2.4
    m_silk.use_backface_culling = False

    m_diff = bpy.data.materials.new("Opal_Ribbed_Diffuser")
    m_diff.use_nodes = True
    bd = m_diff.node_tree.nodes["Principled BSDF"]
    bd.inputs["Base Color"].default_value = (1.0, 0.96, 0.88, 1.0)
    bd.inputs["Roughness"].default_value = 0.25
    bd.inputs["Emission Color"].default_value = (1.0, 0.86, 0.58, 1.0)
    bd.inputs["Emission Strength"].default_value = 4.2

    m_cord = st.build_metal_material("Pendant_Braided_Cord", (0.08, 0.06, 0.05), metallic=0.0, roughness=0.82)

    # 1. 36-Pleat Conical Cream-Silk Shade (Z = 0.02..0.24 m, Ø 0.44 m bottom -> Ø 0.16 m top!)
    add_pleated_shade("PendantSilkShade", r_bot=0.220, r_top=0.082, h=0.215, n_pleats=36, depth=0.014, z0=0.020, mat=m_silk, col=col)

    # 2. Turned Antique Brass Lower Rim, Crown Gallery Collar & Vertical Decorative Finials!
    b01.add_lathe("PendantLowerBrassRim", [
        (0.212, 0.015), (0.228, 0.015), (0.230, 0.022), (0.226, 0.028), (0.212, 0.024)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    b01.add_lathe("PendantCrownGallery", [
        (0.072, 0.228), (0.092, 0.232), (0.094, 0.244), (0.080, 0.252), (0.044, 0.268),
        (0.032, 0.285), (0.036, 0.305), (0.024, 0.322), (0.014, 0.335), (0, 0.335)
    ], (0, 0, 0), mats["brass"], col, segs=40)
    # 3 slim antique brass spider-wire arms holding the lower frosted opal diffuser dish!
    b01.add_lathe("PendantOpalDiffuser", [
        (0, 0.018), (0.120, 0.024), (0.195, 0.038), (0.205, 0.044), (0, 0.044)
    ], (0, 0, 0), m_diff, col, segs=40)
    # Turned brass acorn drop finial underneath the frosted diffuser!
    b01.add_lathe("PendantFinial", [
        (0, -0.028), (0.008, -0.018), (0.016, -0.002), (0.012, 0.010), (0.024, 0.016), (0.026, 0.020), (0, 0.020)
    ], (0, 0, 0), mats["brass"], col, segs=24)

    # 3. Braided Cord + Stepped Turned Antique Brass Ceiling Canopy (reaches Z = 1.00 m!)
    b01.add_lathe("PendantCord", [(0.0045, 0.332), (0.0045, 0.965)], (0, 0, 0), m_cord, col, segs=12)
    b01.add_lathe("PendantCanopy", [
        (0, 0.955), (0.016, 0.955), (0.024, 0.968), (0.062, 0.978), (0.072, 0.990), (0.072, 1.000), (0, 1.000)
    ], (0, 0, 0), mats["brass"], col, segs=40)
    return col


def build_old_pendant(collection_name="OldPendant"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.88, roughness=0.28)
    m_cord = st.build_metal_material("OldCord", (0.10, 0.09, 0.08), metallic=0.0, roughness=0.80)
    m_glow = st.build_emissive_material("OldGlow", (1.0, 0.85, 0.55), strength=3.0)
    R, H = 0.20, 0.20
    b01.add_lathe("OldDome", [(R, 0), (R * 0.97, H * 0.28), (R * 0.8, H * 0.62), (R * 0.45, H * 0.9), (0.022, H + 0.004), (0, H + 0.004)], (0, 0, 0), m_gold, col, segs=36)
    b01.add_lathe("OldDiff", [(0, 0.028), (R * 0.84, 0.028), (R * 0.84, 0.034), (0, 0.034)], (0, 0, 0), m_glow, col, segs=32)
    b01.add_lathe("OldNeck", [(0.026, H), (0.024, H + 0.05), (0.012, H + 0.06)], (0, 0, 0), m_gold, col, segs=24)
    b01.add_lathe("OldCord", [(0.0035, H + 0.06), (0.0035, 0.97)], (0, 0, 0), m_cord, col, segs=10)
    b01.add_lathe("OldCan", [(0, 0.97), (0.06, 0.976), (0.065, 1.00), (0, 1.00)], (0, 0, 0), m_gold, col, segs=32)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_full.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_under.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    col_old = build_old_pendant()
    for o in col_old.objects:
        o.location.z += 0.90
    _, cam = st.create_studio_backdrop(subject_size=2.4)
    st.aim_camera(cam, (0, 0, 1.38), azimuth_deg=140, elev_deg=6, dist=2.45, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_d02_pendant("D02_DiningPendant", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "pendant_indochine_pleated.glb"))
    # Lift cleanly off studio floor ONLY for studio preview camera angles (GLB keeps exact Z=0 origin!)
    for o in col.objects:
        o.location.z += 0.90
    _, cam = st.create_studio_backdrop(subject_size=2.4)

    st.aim_camera(cam, (0, 0, 1.38), azimuth_deg=140, elev_deg=6, dist=2.45, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    # Low dining-guest upward view cleanly above studio floor showing glowing opal diffuser & brass finial!
    st.aim_camera(cam, (0, 0, 1.02), azimuth_deg=145, elev_deg=-24, dist=1.12, lens=48.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 1.06), azimuth_deg=142, elev_deg=10, dist=1.08, lens=50.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Chao đồng trơn hình bát đơn giản)",
            "2. ĐỀ XUẤT D02 — Đèn thả lụa xếp 36 ly viền đồng & chụp trần",
            "3. GÓC NHÌN TỪ BÀN ĂN — Chóa kính opal phát sáng ấm & chóp đồng",
            "4. CẬN CẢNH — 36 nếp lụa xếp ly sắc nét & cổ đèn đồng tiện",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  D02 · DiningPendant (Ø 0.44 m · ×9)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
