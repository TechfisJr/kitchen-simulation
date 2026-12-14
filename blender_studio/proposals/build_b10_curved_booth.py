"""
Proposal Builder for Asset B10: curved_booth (it_booth_curved, arc 150..305 deg, R=1.37 m, D=0.60 m, H=0.85 m)
CRITICAL ORIENTATION VERIFICATION:
  - In Furniture.tsx curvedBooth: Three.js (x, y, z) = (cos(t)*r, y, sin(t)*r) for t in [150°, 305°].
  - Blender (X, Y, Z) exports via export_yup=True to glTF/Three.js (X, Z, -Y).
  - Therefore Blender (cos(t)*r, -sin(t)*r, z) maps 100% EXACTLY to Three.js (cos(t)*r, z, sin(t)*r)!
Style: SOLAVITA Seamless 1-Piece Indochine Curved Round-Table Banquette Booth
  - Continuous 64-segment curved smoked-walnut outer shell with vertical wood flutes & top/bottom brass trim rings
  - Recessed dark-bronze curved plinth base with brass reveal bead
  - Seamless continuous curved warm-oatmeal linen seat cushion with plush rounded front bullnose & welted piping
  - Seamless 26-flute curved channel-tufted backrest cushion wrapping smoothly 155° with ZERO polygonal breaks!
  - 5 sculpted Indochine scatter pillows (jade velvet, antique gold & navy) tucked radially around the booth!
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "B10_curved_booth")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b10_curved_booth_review.png"


def arc_pt(deg, r, z):
    """Maps CAD arc degree `deg` (150..305) & radius `r` cleanly to Blender (cos*r, -sin*r, z)."""
    t = math.radians(deg)
    return Vector((math.cos(t) * r, -math.sin(t) * r, z))


def add_curved_sweep(name, profile_rz, a0_deg, a1_deg, segs, mat, col, smooth=True, uv_u_scale=1.2, uv_v_scale=1.2):
    """Sweeps a closed 2D cross-section [(r, z), ...] smoothly along a circular arc from a0_deg to a1_deg!"""
    bm = bmesh.new()
    n_p = len(profile_rz)
    rings = []
    for i in range(segs + 1):
        u = i / segs
        deg = a0_deg + (a1_deg - a0_deg) * u
        rings.append([bm.verts.new(arc_pt(deg, r, z)) for (r, z) in profile_rz])
    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(n_p):
            kn = (k + 1) % n_p
            bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    # Cap both arc ends cleanly!
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            ang = math.atan2(-v.y, v.x)
            uv.data[li].uv = (v.z * uv_u_scale, ang * uv_v_scale)
    return b01.link_obj(name, mesh, mat, col=col, smooth=smooth, weighted=True)


def add_curved_tufted_back(name, r_outer, thick, z0, z1, a0_deg, a1_deg, n_flutes, mat, col):
    """Continuous seamless curved channel-tufted backrest cushion around the 155° arc (ZERO kinks!)."""
    bm = bmesh.new()
    segs_a = n_flutes * 7
    segs_z = 14
    in_g, out_g = [], []
    for iz in range(segs_z + 1):
        tz = iz / segs_z
        z = z0 + (z1 - z0) * tz
        z_roll = math.sin(tz * math.pi) ** 0.30
        lean_r = (tz - 0.5) * 0.042  # Subtle ergonomic recline outward toward outer shell
        ri, ro = [], []
        for ia in range(segs_a + 1):
            u = ia / segs_a
            deg = a0_deg + (a1_deg - a0_deg) * u
            phase = (u * n_flutes) % 1.0
            puff = math.sin(phase * math.pi) ** 0.54
            end_pinch = math.sin(u * math.pi) ** 0.12
            r_in = r_outer + lean_r - thick * (0.42 + 0.58 * puff) * z_roll * end_pinch
            r_out = r_outer + lean_r
            ri.append(bm.verts.new(arc_pt(deg, r_in, z)))
            ro.append(bm.verts.new(arc_pt(deg, r_out, z)))
        in_g.append(ri)
        out_g.append(ro)
    for iz in range(segs_z):
        for ia in range(segs_a):
            bm.faces.new((out_g[iz][ia], out_g[iz][ia + 1], out_g[iz + 1][ia + 1], out_g[iz + 1][ia]))
            bm.faces.new((in_g[iz][ia + 1], in_g[iz][ia], in_g[iz + 1][ia], in_g[iz + 1][ia + 1]))
    for ia in range(segs_a):
        bm.faces.new((out_g[-1][ia], out_g[-1][ia + 1], in_g[-1][ia + 1], in_g[-1][ia]))
        bm.faces.new((in_g[0][ia], in_g[0][ia + 1], out_g[0][ia + 1], out_g[0][ia]))
    for iz in range(segs_z):
        bm.faces.new((in_g[iz][0], out_g[iz][0], out_g[iz + 1][0], in_g[iz + 1][0]))
        bm.faces.new((out_g[iz][-1], in_g[iz][-1], in_g[iz + 1][-1], out_g[iz + 1][-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, (0, 0, z0), scale=1.8)
    return b01.link_obj(name, mesh, mat, col=col, smooth=True, weighted=False)


def build_b10_curved_booth(collection_name="B10_CurvedBooth", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    a0, a1 = 150.0, 305.0
    R, D, H = 1.37, 0.60, 0.88
    r_in = R - D  # 0.77 m inner knee line

    # 1. Continuous curved dark-bronze recessed kick plinth + antique brass base strip
    add_curved_sweep("BoothPlinth", [
        (r_in + 0.055, 0.0), (R - 0.04, 0.0), (R - 0.04, 0.125), (r_in + 0.055, 0.125)
    ], a0 + 0.8, a1 - 0.8, 60, mats["bronze"], col)
    add_curved_sweep("BoothPlinthBrass", [
        (r_in + 0.048, 0.112), (r_in + 0.056, 0.112), (r_in + 0.056, 0.126), (r_in + 0.048, 0.126)
    ], a0 + 0.8, a1 - 0.8, 60, mats["brass"], col)

    # 2. Continuous curved lower upholstered seat skirt
    add_curved_sweep("BoothSkirt", [
        (r_in + 0.015, 0.125), (R - 0.045, 0.125), (R - 0.045, 0.295), (r_in + 0.015, 0.295)
    ], a0, a1, 64, mats["linen_sand"], col)

    # 3. Seamless plush curved oatmeal-linen seat cushion (Z = 0.295..0.455 m) with rounded bullnose & piping!
    add_curved_sweep("BoothSeatCushion", [
        (r_in + 0.010, 0.300), (R - 0.08, 0.300), (R - 0.08, 0.448),
        (r_in + 0.08, 0.460), (r_in + 0.025, 0.454), (r_in + 0.002, 0.432),
        (r_in - 0.006, 0.392), (r_in - 0.002, 0.335)
    ], a0 - 0.3, a1 + 0.3, 72, mats["linen_oat"], col, uv_u_scale=1.6, uv_v_scale=1.6)
    # Welted piping along top front curved edge
    add_curved_sweep("BoothSeatPiping", [
        (r_in + 0.016, 0.450), (r_in + 0.028, 0.450), (r_in + 0.028, 0.461), (r_in + 0.016, 0.461)
    ], a0, a1, 72, mats["linen_sand"], col)

    # 4. Continuous curved architectural smoked-walnut outer shell (Z = 0.125..0.90 m) + vertical flutes & brass inlays!
    add_curved_sweep("BoothWalnutShell", [
        (R - 0.052, 0.125), (R, 0.125), (R + 0.005, 0.900), (R - 0.052, 0.900)
    ], a0 - 0.6, a1 + 0.6, 68, mats["walnut"], col, uv_u_scale=1.2, uv_v_scale=1.4)
    # Top & bottom inlaid antique brass strips gleaming on the outer curved walnut wall!
    for zb in (0.145, 0.875):
        add_curved_sweep(f"BoothOuterBrass_{zb:.2f}", [
            (R - 0.002, zb - 0.006), (R + 0.012, zb - 0.006), (R + 0.012, zb + 0.006), (R - 0.002, zb + 0.006)
        ], a0 - 0.6, a1 + 0.6, 68, mats["brass"], col)
    # Sculpted curved vertical walnut ribs on the outer shell!
    n_ribs = 46
    for i in range(n_ribs):
        deg = a0 + 1.5 + i * (a1 - a0 - 3.0) / (n_ribs - 1)
        p = arc_pt(deg, R + 0.004, 0.51)
        b01.add_lathe(f"OuterRib_{i}", [(0.011, -0.34), (0.011, 0.34)], p, mats["walnut"], col, segs=8)

    # 5. Seamless 26-flute continuous curved channel-tufted linen backrest (Z = 0.43..0.89 m)!
    add_curved_tufted_back("BoothBackTufted", r_outer=R - 0.048, thick=0.145, z0=0.425, z1=0.895,
                           a0_deg=a0 + 0.5, a1_deg=a1 - 0.5, n_flutes=26, mat=mats["linen_oat"], col=col)

    # 6. 5 Sculpted Indochine Scatter Pillows positioned radially facing the round table center!
    p_degs = [168, 198, 227.5, 257, 287]
    p_mats = [mats["velvet_jade"], mats["pillow_gold"], mats["pillow_navy"], mats["pillow_gold"], mats["velvet_jade"]]
    for pi, (deg, pm) in enumerate(zip(p_degs, p_mats)):
        pos = arc_pt(deg, R - 0.25, 0.61)
        # Pillow front is -Y; to face inward toward origin from angle `deg` (where outward is (cos, -sin)),
        # local +Y must point outward (cos, -sin) -> rot_z = -(deg - 90) degrees = radians(90 - deg)!
        rot_z = math.radians(90.0 - deg)
        ik.add_pillow(f"BoothPillow_{pi}", 0.38, 0.36, 0.135, pos, pm, col,
                      piping_mat=mats["linen_sand"], rot=(-0.26, 0.0, rot_z))
    return col


def build_old_curved_booth(collection_name="OldCurvedBooth"):
    """Honest rebuild of current 18-segment choppy box curvedBooth."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    a0, a1, R, D, n = 150.0, 305.0, 1.37, 0.60, 18
    m_lin = st.build_metal_material("OldLin", (0.80, 0.75, 0.65), metallic=0.0, roughness=0.84)
    m_lin2 = st.build_metal_material("OldLin2", (0.68, 0.62, 0.52), metallic=0.0, roughness=0.86)
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    for i in range(n):
        deg = a0 + (a1 - a0) * (i + 0.5) / n
        seg_len = R * math.radians(a1 - a0) / n
        rz = math.radians(90.0 - deg)
        b01.add_box(f"OldB_{i}", (seg_len * 1.04, D, 0.20), arc_pt(deg, R - D / 2, 0.16), m_lin2, col, rot=(0, 0, rz))
        b01.add_box(f"OldS_{i}", (seg_len * 1.08, D - 0.10, 0.14), arc_pt(deg, R - D / 2 - 0.02, 0.36), m_lin, col, bevel=0.03, segs=2, rot=(0, 0, rz))
        b01.add_box(f"OldBk_{i}", (seg_len * 1.08, 0.16, 0.50), arc_pt(deg, R - 0.12, 0.66), m_lin, col, bevel=0.03, segs=2, rot=(-0.1, 0, rz))
        b01.add_box(f"OldSh_{i}", (seg_len * 1.06, 0.05, 0.96), arc_pt(deg, R - 0.02, 0.48), m_oak, col, rot=(0, 0, rz))
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_outer34.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    # Booth center of mass sits around (-0.75, +0.80, 0.45)
    ctr = (-0.65, 0.70, 0.46)
    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_curved_booth()
    _, cam = st.create_studio_backdrop(subject_size=4.5)
    # View from inside the arc (+X, -Y) looking northwest toward (-X, +Y)!
    st.aim_camera(cam, ctr, azimuth_deg=132, elev_deg=24, dist=3.85, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_b10_curved_booth("B10_CurvedBooth", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "curved_booth_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=4.5)

    st.aim_camera(cam, ctr, azimuth_deg=132, elev_deg=24, dist=3.85, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    # Outer curved walnut fluted shell view from northwest (-X, +Y) looking back!
    st.aim_camera(cam, ctr, azimuth_deg=-48, elev_deg=22, dist=3.85, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    # Close-up of seamless 26-flute curve + velvet & gold pillows!
    st.aim_camera(cam, (-0.82, 0.85, 0.60), azimuth_deg=135, elev_deg=18, dist=1.65, lens=54.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (18 đoạn hộp ghép gãy khúc)",
            "2. ĐỀ XUẤT B10 — Cung cong liền khối 155° (26 múi linen + 5 gối)",
            "3. MẶT LƯNG NGOÀI — Vỏ gỗ óc chó cong chạy nan dọc & chỉ đồng",
            "4. CẬN CẢNH — Đường cong mịn không ngấn, viền piping & gối lụa",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B10 · curved_booth (R=1.37 m · 150°–305°)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
