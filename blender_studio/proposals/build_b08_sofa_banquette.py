"""
Proposal Builder for Asset B08: sofa_banquette (it_banquette_n 3.72x0.72x0.85 m, it_banquette_w 3.40x0.50x0.85 m)
Orientation verified against Furniture.tsx & floor3-v11.14.json (rot: 0):
  - Three.js +Z (seating front) = Blender -Y
  - Three.js -Z (wall backrest) = Blender +Y
Exports BOTH exact 1:1 non-stretched staging GLBs:
  - banquette_north_3720.glb (3.72 x 0.72 x 0.85 m)
  - banquette_west_3400.glb  (3.40 x 0.50 x 0.85 m)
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "B08_sofa_banquette")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b08_sofa_banquette_review.png"


def add_channel_tufted_back(name, w, h, thick, loc, n_flutes, mat, col, lean_rad=0.12):
    """Builds a continuous seamless vertical channel-tufted banquette backrest cushion (faces -Y)."""
    bm = bmesh.new()
    sx = n_flutes * 8
    sz = 14
    front, back = [], []
    for iz in range(sz + 1):
        tz = iz / sz
        z_local = (tz - 0.5) * h
        # Ergonomic recline toward +Y as Z rises + soft pillow crown roll at top/bottom
        recline_y = z_local * math.tan(lean_rad)
        z_roll = math.sin(tz * math.pi) ** 0.30
        rf, rb = [], []
        for ix in range(sx + 1):
            ux = ix / sx
            x = (ux - 0.5) * w
            # Continuous plush vertical channel flutes with deep tailored seams!
            phase = (ux * n_flutes) % 1.0
            puff = math.sin(phase * math.pi) ** 0.52
            end_roll = math.sin(ux * math.pi) ** 0.14
            yf = -thick * (0.40 + 0.60 * puff) * z_roll * end_roll + recline_y
            yb = thick * 0.25 + recline_y
            rf.append(bm.verts.new((x, yf, z_local)))
            rb.append(bm.verts.new((x, yb, z_local)))
        front.append(rf)
        back.append(rb)
    for iz in range(sz):
        for ix in range(sx):
            bm.faces.new((front[iz][ix], front[iz][ix + 1], front[iz + 1][ix + 1], front[iz + 1][ix]))
            bm.faces.new((back[iz][ix + 1], back[iz][ix], back[iz + 1][ix], back[iz + 1][ix + 1]))
    for ix in range(sx):
        bm.faces.new((front[-1][ix], front[-1][ix + 1], back[-1][ix + 1], back[-1][ix]))
        bm.faces.new((back[0][ix], back[0][ix + 1], front[0][ix + 1], front[0][ix]))
    for iz in range(sz):
        bm.faces.new((back[iz][0], front[iz][0], front[iz + 1][0], back[iz + 1][0]))
        bm.faces.new((front[iz][-1], back[iz][-1], back[iz + 1][-1], front[iz + 1][-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, loc, scale=1.8)
    return b01.link_obj(name, mesh, mat, loc=loc, col=col, smooth=True, weighted=False)


def build_b08_banquette(collection_name, W, D, H, mats):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    seat_h = 0.445
    back_t = 0.14 if D >= 0.60 else 0.115

    # 1. Recessed smoked-walnut architectural plinth + inlaid antique brass base strip + brass-tipped feet
    plinth_h = 0.125
    ik.add_wood_box("BanqPlinth", (W - 0.06, D - 0.08, plinth_h), (0, 0.015, plinth_h / 2 + 0.018), mats["walnut"], col, grain="H", bevel=0.0025)
    b01.add_box("BanqPlinthBrass", (W - 0.056, 0.008, 0.014), (0, -(D - 0.08) / 2 + 0.015, plinth_h + 0.012), mats["brass"], col, bevel=0.001)
    # Tapered walnut & brass-sabot feet supporting the long banquette
    n_legs = 5
    for i in range(n_legs):
        lx = -(W / 2 - 0.16) + i * (W - 0.32) / (n_legs - 1)
        for ly in (-(D / 2 - 0.10), D / 2 - 0.10):
            b01.add_lathe(f"FootBrass_{i}_{ly:.2f}", [(0, 0), (0.017, 0), (0.019, 0.032), (0, 0.032)], (lx, ly, 0), mats["brass"], col, segs=18)

    # 2. Upholstered lower seat apron deck + walnut side cheek frames wrapping the ends!
    apron_h = 0.165
    apron_z = plinth_h + 0.018 + apron_h / 2
    b01.add_rounded_slab("SeatDeck", W - 0.05, D - 0.03, apron_h, corner_r=0.018, bevel_z=0.006,
                         loc=(0, 0.005, apron_z), mat=mats["velvet_jade_dark"], col=col, uv_scale=2.2)
    # Sculpted walnut rear backing panel & end-cheek timber frames with vertical brass inlays!
    ik.add_wood_box("BackPanel", (W, 0.042, H - plinth_h - 0.01), (0, D / 2 - 0.021, plinth_h + 0.01 + (H - plinth_h - 0.01) / 2), mats["walnut"], col, grain="H", bevel=0.003)
    b01.add_box("BackTopBrass", (W - 0.02, 0.010, 0.008), (0, D / 2 - 0.042, H - 0.018), mats["brass"], col, bevel=0.001)
    for sx in (-1, 1):
        ik.add_wood_box(f"EndPanel_{sx}", (0.036, D - 0.02, H - plinth_h - 0.02),
                        (sx * (W / 2 - 0.018), 0.0, plinth_h + 0.02 + (H - plinth_h - 0.02) / 2), mats["walnut"], col, grain="V", bevel=0.003)
        b01.add_box(f"EndBrass_{sx}", (0.006, D - 0.08, 0.008),
                    (sx * (W / 2 - 0.002), 0.0, seat_h - 0.12), mats["brass"], col, bevel=0.001)

    # 3. Individual lush crowned jade-velvet seat cushions + continuous welted piping along front nose!
    inner_w = W - 0.076
    n_seats = 6 if W > 3.5 else 5
    cw = inner_w / n_seats
    seat_d = D - back_t - 0.03
    seat_yc = -(D / 2) + seat_d / 2 + 0.012
    cush_h = 0.145
    cush_zc = seat_h - cush_h / 2 + 0.008
    for i in range(n_seats):
        cx = -inner_w / 2 + cw * (i + 0.5)
        ik.add_soft_cushion(f"SeatCushion_{i}", cw - 0.008, seat_d, cush_h, (cx, seat_yc, cush_zc),
                            mats["velvet_jade"], col, crown=0.018, bulge=0.010)

    # 4. Seamless vertical channel-tufted jade-velvet backrest (22/20 flutes!) + crowned top piping cord!
    n_flutes = 22 if W > 3.5 else 20
    back_h = H - seat_h + 0.04
    back_zc = seat_h + back_h / 2 - 0.025
    back_yc = D / 2 - 0.042 - back_t * 0.45
    add_channel_tufted_back("BackTufted", inner_w - 0.004, back_h, back_t, (0, back_yc, back_zc),
                            n_flutes, mats["velvet_jade"], col, lean_rad=0.11)
    b01.add_lathe("BackCrownPipe", [(0.008, -inner_w / 2 + 0.01), (0.008, inner_w / 2 - 0.01)],
                  (0, back_yc + 0.018, H - 0.006), mats["velvet_jade_dark"], col, segs=14, rot=(0, math.pi / 2, 0))

    # 5. Sculpted plump Indochine scatter throw pillows tucked along the banquette!
    pil_mats = [mats["linen_oat"], mats["pillow_gold"], mats["pillow_navy"], mats["linen_oat"], mats["pillow_gold"]]
    n_pil = 5 if W > 3.5 else 4
    for pi in range(n_pil):
        px = -inner_w * 0.40 + pi * (inner_w * 0.80) / max(n_pil - 1, 1)
        py = back_yc - back_t * 0.72 - 0.088
        pz = seat_h + 0.165
        ang_z = 0.14 if pi % 2 == 0 else -0.14
        ik.add_pillow(f"ThrowPillow_{pi}", 0.36, 0.34, 0.125, (px, py, pz),
                      pil_mats[pi % len(pil_mats)], col, piping_mat=mats["linen_sand"], rot=(-0.22, 0.04 * (1 if pi % 2 else -1), ang_z))
    return col


def build_old_banquette(collection_name="OldBanquette"):
    """Honest rebuild of current procedural sofaRun(false) banquette."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 3.72, 0.72, 0.85
    m_dark = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    m_fab = st.build_metal_material("OldFab", (0.16, 0.30, 0.24), metallic=0.0, roughness=0.82)
    m_fab2 = st.build_metal_material("OldFab2", (0.11, 0.22, 0.17), metallic=0.0, roughness=0.84)
    b01.add_box("OldPl", (W - 0.04, D - 0.04, 0.12), (0, 0, 0.06), m_dark, col, bevel=0.004)
    b01.add_box("OldBase", (W, D, 0.16), (0, 0, 0.20), m_fab2, col, bevel=0.004)
    n = 6
    cw = W / n
    for i in range(n):
        b01.add_box(f"OldS_{i}", (cw - 0.02, D - 0.18, 0.16), (-W / 2 + cw * (i + 0.5), -0.08, 0.39), m_fab, col, bevel=0.04, segs=3)
    fl = 24
    fw = W / fl
    for i in range(fl):
        b01.add_box(f"OldF_{i}", (fw - 0.006, 0.18, H - 0.46), (-W / 2 + fw * (i + 0.5), D / 2 - 0.13, 0.66), m_fab, col, bevel=0.03, segs=2, rot=(-0.14, 0, 0))
    b01.add_box("OldBack", (W, 0.08, H - 0.28), (0, D / 2 - 0.04, (0.28 + H) / 2), m_fab2, col, bevel=0.004)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_north.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_west.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_banquette()
    _, cam = st.create_studio_backdrop(subject_size=4.6)
    st.aim_camera(cam, (0, 0, 0.45), azimuth_deg=148, elev_deg=18, dist=4.65, lens=45.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    # Variant A: North Glass Banquette (3.72 x 0.72 x 0.85 m)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_n = build_b08_banquette("B08_BanquetteNorth", 3.72, 0.72, 0.85, mats)
    b01.export_staging_glb(col_n, os.path.join(OUT_DIR, "banquette_north_3720.glb"))
    _, cam = st.create_studio_backdrop(subject_size=4.6)
    st.aim_camera(cam, (0, 0, 0.45), azimuth_deg=148, elev_deg=18, dist=4.65, lens=45.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (-0.35, -0.05, 0.56), azimuth_deg=155, elev_deg=18, dist=1.85, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    # Variant B: West Bar-Wall Banquette (3.40 x 0.50 x 0.85 m)
    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col_w = build_b08_banquette("B08_BanquetteWest", 3.40, 0.50, 0.85, mats)
    b01.export_staging_glb(col_w, os.path.join(OUT_DIR, "banquette_west_3400.glb"))
    _, cam = st.create_studio_backdrop(subject_size=4.4)
    st.aim_camera(cam, (0, 0, 0.45), azimuth_deg=146, elev_deg=18, dist=4.30, lens=45.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Múi lưng ghép hộp bo cứng)",
            "2. ĐỀ XUẤT B08a — Băng Bắc 3.72×0.72 m (nhung ngọc 22 múi + gối)",
            "3. ĐỀ XUẤT B08b — Băng Tây 3.40×0.50 m (tỉ lệ chuẩn không kéo dãn)",
            "4. CẬN CẢNH — Múi nhung gân dọc, viền piping, chân đồng & gối tựa",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B08 · sofa_banquette (3.72×0.72 & 3.40×0.50 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
