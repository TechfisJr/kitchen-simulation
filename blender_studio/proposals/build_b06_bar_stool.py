"""
Proposal Builder for Asset B06: bar_stool (it_bar_stool_1..3, 0.42 x 0.42 x 0.75 m seat / 1.04 m total)
Orientation verified against Furniture.tsx & floor3-v11.14.json (rot: 0, seated at y=9.53 facing bar at y=10.16):
  - Three.js +Z (front / knee side) = Blender -Y
  - Three.js -Z (backrest side)     = Blender +Y
Style: SOLAVITA Indochine Heritage Jade-Velvet Swivel Cocktail Bar Stool
  - Weighted stepped dark-bronze & antique brass conical pedestal base + slender fluted brass column
  - Forged brass circular footrest ring with 3 graceful radial spoke struts & collars
  - Turned espresso-walnut seat cradle with inlaid antique brass trim ring
  - Plump crowned emerald-jade velvet seat cushion with welted dark-jade piping
  - Continuous enveloping curved bentwood walnut outer backrest shell embracing 7 softly sculpted
    vertical channel-tufted jade-velvet backrest flutes with rolled crown piping!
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "B06_bar_stool")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b06_bar_stool_review.png"


def add_curved_backrest_shell(name, r_in, r_out, z0, z1, a0_deg, a1_deg, mat, col, segs=36, tilt_out=0.032):
    """Builds a smooth enveloping bentwood horseshoe outer shell around the +Y rear of the bar stool."""
    bm = bmesh.new()
    rings_in, rings_out = [], []
    z_steps = 8
    for iz in range(z_steps + 1):
        t = iz / z_steps
        # Subtle ergonomic outward flare as backrest rises
        flare = tilt_out * (t ** 1.15)
        # Elegant arched crown profile tapering down at the two armrest wings!
        ring_i, ring_o = [], []
        for ia in range(segs + 1):
            u = ia / segs
            ang = math.radians(a0_deg + (a1_deg - a0_deg) * u)
            # Soft wing taper at the front tips (u near 0 or 1)
            wing = math.sin(u * math.pi) ** 0.38
            z_top = z0 + (z1 - z0) * (0.58 + 0.42 * wing)
            z = z0 + (z_top - z0) * t
            c, s = math.cos(ang), math.sin(ang)
            ring_i.append(bm.verts.new(((r_in + flare) * c, (r_in + flare) * s, z)))
            ring_o.append(bm.verts.new(((r_out + flare) * c, (r_out + flare) * s, z)))
        rings_in.append(ring_i)
        rings_out.append(ring_o)
    for iz in range(z_steps):
        for ia in range(segs):
            bm.faces.new((rings_out[iz][ia], rings_out[iz][ia + 1], rings_out[iz + 1][ia + 1], rings_out[iz + 1][ia]))
            bm.faces.new((rings_in[iz][ia + 1], rings_in[iz][ia], rings_in[iz + 1][ia], rings_in[iz + 1][ia + 1]))
    # Cap top, bottom, left end, right end
    for ia in range(segs):
        bm.faces.new((rings_out[-1][ia], rings_out[-1][ia + 1], rings_in[-1][ia + 1], rings_in[-1][ia]))
        bm.faces.new((rings_in[0][ia], rings_in[0][ia + 1], rings_out[0][ia + 1], rings_out[0][ia]))
    for iz in range(z_steps):
        bm.faces.new((rings_in[iz][0], rings_out[iz][0], rings_out[iz + 1][0], rings_in[iz + 1][0]))
        bm.faces.new((rings_out[iz][-1], rings_in[iz][-1], rings_in[iz + 1][-1], rings_out[iz + 1][-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv = (v.z * 1.4, math.atan2(v.y, v.x) * 0.45)
    return b01.link_obj(name, mesh, mat, col=col, smooth=True, weighted=True)


def add_tufted_curved_backrest(name, r_mid, thick, z0, z1, a0_deg, a1_deg, n_flutes, mat, col, tilt_out=0.032):
    """Sculpts one continuous seamless channel-tufted curved velvet backrest with plump vertical flutes!"""
    bm = bmesh.new()
    segs_a = n_flutes * 10
    segs_z = 14
    # Build closed pillowed curved cushion grid (inner face + outer face)
    in_grid, out_grid = [], []
    for iz in range(segs_z + 1):
        tz = iz / segs_z
        # Soft top & bottom pillow roll pinch
        z_roll = math.sin(tz * math.pi) ** 0.34
        flare = tilt_out * (tz ** 1.15)
        ri, ro = [], []
        for ia in range(segs_a + 1):
            u = ia / segs_a
            ang = math.radians(a0_deg + (a1_deg - a0_deg) * u)
            wing = math.sin(u * math.pi) ** 0.38
            z_top = z0 + (z1 - z0) * (0.58 + 0.42 * wing)
            z = z0 + (z_top - z0) * tz
            # Continuous vertical channel-tuft pillow puff (7 soft flutes!)
            flute_phase = (u * n_flutes) % 1.0
            flute_puff = math.sin(flute_phase * math.pi) ** 0.55
            end_pinch = math.sin(u * math.pi) ** 0.25
            t_in = thick * (0.42 + 0.58 * flute_puff) * z_roll * end_pinch
            t_out = thick * 0.28 * z_roll * end_pinch
            c, s = math.cos(ang), math.sin(ang)
            ri.append(bm.verts.new(((r_mid + flare - t_in) * c, (r_mid + flare - t_in) * s, z)))
            ro.append(bm.verts.new(((r_mid + flare + t_out) * c, (r_mid + flare + t_out) * s, z)))
        in_grid.append(ri)
        out_grid.append(ro)
    for iz in range(segs_z):
        for ia in range(segs_a):
            bm.faces.new((out_grid[iz][ia], out_grid[iz][ia + 1], out_grid[iz + 1][ia + 1], out_grid[iz + 1][ia]))
            bm.faces.new((in_grid[iz][ia + 1], in_grid[iz][ia], in_grid[iz + 1][ia], in_grid[iz + 1][ia + 1]))
    # Stitch perimeter cleanly
    for ia in range(segs_a):
        bm.faces.new((out_grid[-1][ia], out_grid[-1][ia + 1], in_grid[-1][ia + 1], in_grid[-1][ia]))
        bm.faces.new((in_grid[0][ia], in_grid[0][ia + 1], out_grid[0][ia + 1], out_grid[0][ia]))
    for iz in range(segs_z):
        bm.faces.new((in_grid[iz][0], out_grid[iz][0], out_grid[iz + 1][0], in_grid[iz + 1][0]))
        bm.faces.new((out_grid[iz][-1], in_grid[iz][-1], in_grid[iz + 1][-1], out_grid[iz + 1][-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, (0, 0, z0), scale=2.2)
    return b01.link_obj(name, mesh, mat, col=col, smooth=True, weighted=False)


def build_b06_bar_stool(collection_name="B06_BarStool", mats=None):
    """Builds 0.44 x 0.44 x 0.75 m seat (1.03 m total) Indochine bar stool. Backrest at +Y (Three.js -Z)."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    seat_h = 0.75

    # 1. Weighted stepped dark-bronze & antique brass circular base + slender fluted brass pedestal
    b01.add_lathe("StoolBasePlinth", [
        (0, 0), (0.210, 0), (0.212, 0.008), (0.205, 0.016), (0.188, 0.024),
        (0.115, 0.034), (0.048, 0.048), (0.036, 0.062), (0, 0.062)
    ], (0, 0, 0), mats["bronze"], col, segs=48)
    b01.add_lathe("StoolBaseBrassTrim", [
        (0.212, 0.006), (0.214, 0.010), (0.207, 0.016), (0.204, 0.012)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    b01.add_lathe("StoolColumn", [
        (0.038, 0.056), (0.034, 0.072), (0.026, 0.090), (0.024, 0.285), (0.032, 0.295),
        (0.032, 0.322), (0.024, 0.332), (0.023, seat_h - 0.135), (0.038, seat_h - 0.115),
        (0.068, seat_h - 0.102), (0.068, seat_h - 0.092), (0, seat_h - 0.092)
    ], (0, 0, 0), mats["brass"], col, segs=36)

    # 2. Forged antique brass footrest ring (Z = 0.308 m) + 3 spoke brackets
    bm_r = bmesh.new()
    R_foot, r_tube = 0.172, 0.0105
    n_seg, n_tube = 48, 14
    rings = []
    for i in range(n_seg):
        a = 2 * math.pi * i / n_seg
        c, s = math.cos(a), math.sin(a)
        ring = []
        for j in range(n_tube):
            b = 2 * math.pi * j / n_tube
            rr = R_foot + r_tube * math.cos(b)
            zz = 0.308 + r_tube * math.sin(b)
            ring.append(bm_r.verts.new((rr * c, rr * s, zz)))
        rings.append(ring)
    for i in range(n_seg):
        r0, r1 = rings[i], rings[(i + 1) % n_seg]
        for j in range(n_tube):
            bm_r.faces.new((r0[j], r1[j], r1[(j + 1) % n_tube], r0[(j + 1) % n_tube]))
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces[:])
    m_ring = bpy.data.meshes.new("StoolFootRing")
    bm_r.to_mesh(m_ring)
    bm_r.free()
    b01.link_obj("StoolFootRing", m_ring, mats["brass"], col=col, smooth=True)
    for si in range(3):
        ang = math.radians(30 + si * 120)
        b01.add_lathe(f"FootSpoke_{si}", [(0.0085, 0.025), (0.0075, R_foot - 0.005)],
                      (0, 0, 0.308), mats["brass"], col, segs=14, rot=(math.pi / 2, 0, ang))

    # 3. Turned smoked-walnut under-seat cradle + inlaid antique brass rim
    b01.add_lathe("StoolWalnutCradle", [
        (0, seat_h - 0.100), (0.135, seat_h - 0.098), (0.182, seat_h - 0.088),
        (0.208, seat_h - 0.072), (0.214, seat_h - 0.056), (0.214, seat_h - 0.044),
        (0.200, seat_h - 0.042), (0, seat_h - 0.044)
    ], (0, 0, 0), mats["walnut"], col, segs=48)
    b01.add_lathe("StoolSeatBrassBead", [
        (0.213, seat_h - 0.056), (0.217, seat_h - 0.050), (0.213, seat_h - 0.044)
    ], (0, 0, 0), mats["brass"], col, segs=48)

    # 4. Plump crowned jade-velvet seat cushion (Z = 0.706 .. 0.778 m, top center ~0.775 m) + welted piping!
    b01.add_lathe("StoolSeatCushion", [
        (0, seat_h - 0.046), (0.195, seat_h - 0.046), (0.212, seat_h - 0.036),
        (0.218, seat_h - 0.014), (0.214, seat_h + 0.008), (0.196, seat_h + 0.021),
        (0.140, seat_h + 0.028), (0.060, seat_h + 0.031), (0, seat_h + 0.032)
    ], (0, 0, 0), mats["velvet_jade"], col, segs=48)
    b01.add_lathe("StoolSeatPiping", [
        (0.202, seat_h + 0.015), (0.207, seat_h + 0.019), (0.202, seat_h + 0.023), (0.197, seat_h + 0.019)
    ], (0, 0, 0), mats["velvet_jade_dark"], col, segs=48)

    # 5. Enveloping bentwood smoked-walnut outer shell + 7-flute channel-tufted jade velvet backrest (+Y side!)
    # Angles 12° .. 168° wrap smoothly around +Y (90° = dead center back, 12°/168° = short ergonomic side wings!)
    add_curved_backrest_shell("StoolBackWalnutShell", r_in=0.198, r_out=0.216, z0=seat_h - 0.050, z1=seat_h + 0.285,
                              a0_deg=14, a1_deg=166, mat=mats["walnut"], col=col, segs=40, tilt_out=0.034)
    # Fine inlaid antique brass exterior accent bar curving around the lower rear shell!
    add_curved_backrest_shell("StoolBackBrassTrim", r_in=0.214, r_out=0.219, z0=seat_h - 0.048, z1=seat_h - 0.036,
                              a0_deg=14, a1_deg=166, mat=mats["brass"], col=col, segs=40, tilt_out=0.002)
    add_tufted_curved_backrest("StoolBackVelvetTufted", r_mid=0.184, thick=0.036, z0=seat_h + 0.018, z1=seat_h + 0.292,
                               a0_deg=17, a1_deg=163, n_flutes=7, mat=mats["velvet_jade"], col=col, tilt_out=0.034)
    return col


def build_old_bar_stool(collection_name="OldBarStool"):
    """Honest rebuild of current procedural barStoolReal (7 disconnected rounded boxes on backrest)."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    h = 0.75
    m_dark = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.2, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_fab = st.build_metal_material("OldFab", (0.16, 0.30, 0.24), metallic=0.0, roughness=0.82)

    b01.add_lathe("OldBase", [(0, 0), (0.22, 0), (0.20, 0.024), (0, 0.024)], (0, 0, 0), m_dark, col, segs=24)
    b01.add_lathe("OldCol", [(0.034, 0.024), (0.028, h - 0.05)], (0, 0, 0), m_gold, col, segs=20)
    for si in range(3):
        a = si * 2.094
        b01.add_box(f"OldSp_{si}", (0.17, 0.014, 0.014), (math.cos(a) * 0.085, math.sin(a) * 0.085, 0.30), m_gold, col, rot=(0, 0, a))
    b01.add_lathe("OldRing", [(0.16, 0.29), (0.18, 0.30), (0.16, 0.31)], (0, 0, 0), m_gold, col, segs=24)
    b01.add_lathe("OldApron", [(0, h - 0.085), (0.17, h - 0.085), (0.19, h - 0.035), (0, h - 0.035)], (0, 0, 0), m_oak, col, segs=24)
    b01.add_box("OldSeat", (0.40, 0.38, 0.09), (0, 0, h - 0.005), m_fab, col, bevel=0.035, segs=3)
    for i in range(7):
        a = math.pi * (0.25 + i * 0.5 / 6)
        x, y = math.cos(a) * 0.18, math.sin(a) * 0.18
        b01.add_box(f"OldBack_{i}", (0.09, 0.06, 0.26), (x, y, h + 0.17), m_fab, col, bevel=0.02, segs=2, rot=(-0.12 * math.sin(a), 0, a - math.pi / 2))
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_rear34.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_bar_stool()
    _, cam = st.create_studio_backdrop(subject_size=1.8)
    st.aim_camera(cam, (0, 0, 0.52), azimuth_deg=142, elev_deg=14, dist=2.55, lens=46.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_b06_bar_stool("B06_BarStool", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "bar_stool_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.8)

    st.aim_camera(cam, (0, 0, 0.52), azimuth_deg=142, elev_deg=14, dist=2.55, lens=46.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 0.52), azimuth_deg=-38, elev_deg=16, dist=2.55, lens=46.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0.04, 0.85), azimuth_deg=148, elev_deg=20, dist=1.05, lens=56.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (7 khối hộp rời ghép lưng ghế)",
            "2. ĐỀ XUẤT B06 — Góc 3/4 trước (nhung ngọc 7 múi liền khối)",
            "3. MẶT LƯNG — Vỏ gỗ óc chó uốn cong viền đồng & trụ đồng",
            "4. CẬN CẢNH — Đường may piping, múi nhung & vòng gác chân",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B06 · bar_stool (0.42 × 0.42 × 0.75 m · ×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
