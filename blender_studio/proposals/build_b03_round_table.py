"""
Proposal Builder for Asset B03: dining_table_2 [style=round] (tb_round, Ø1.20 x H0.75 m, 6 seats)
Harmonizes 100% with approved B01 dining table family:
  - True 1:1 Ø1.20 m Cream Calacatta marble tabletop with flush brushed antique brass rim & smoked walnut circular apron
  - Grand 24-flute dark-bronze pedestal column on a 2-tier circular bronze/walnut stepped plinth with turned brass collars
  - 6 radial fine-dining place settings aligned to the EXACT 6 seat coordinates of tb_round in floor3-v11.14.json
    (woven circular oatmeal linen placemats, gold-rimmed charger & starter plates, folded ivory napkins in oval brass rings,
    sculpted 4-tine forks & curved knives, crystal stemmed wine glasses & tumblers)
  - Centerpiece low marble & brass tray holding the 24-rib opal glass brass lamp, celadon vase & brass salt/pepper shakers

Outputs ONLY to staging `blender_studio/proposals/B03_round_table/` + renders 4-panel Cycles OptiX sheet
into the artifact directory for user approval.
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector

STUDIO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, STUDIO_DIR)
import asset_studio as st
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_b01_dining_table as b01

REPO_ROOT = st.REPO_ROOT
OUT_DIR = os.path.join(REPO_ROOT, "blender_studio", "proposals", "B03_round_table")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b03_round_table_review.png"
OLD_GLB = os.path.join(REPO_ROOT, "public", "assets", "furniture", "table_pedestal_round.glb")

# Exact 6 seats of tb_round in floor3-v11.14.json (CAD x, y -> Blender x, -y)
SEAT_ANGLES = [
    math.atan2(0.32, 0.84),    # Chair 1
    math.atan2(-0.66, 0.67),   # Chair 2
    math.atan2(-0.88, -0.39),  # Chair 3
    math.atan2(-0.17, -0.98),  # Curved booth 4
    math.atan2(0.71, -0.71),   # Curved booth 5
    math.atan2(0.97, 0.26),    # Curved booth 6
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_radial_cutlery(prefix, px, py, z, angle_out, mat_steel, col):
    """Places sculpted knife (guest right) & 4-tine fork (guest left) aligned radially to seat at angle `angle_out`."""
    # Guest sits at angle_out looking INWARD along direction (-cos(a), -sin(a)).
    # For local +Y to point INWARD (from guest toward table center), rotation yaw around +Z is:
    # local +Y rotated by yaw = (-sin(yaw), cos(yaw)) = (-cos(a), -sin(a)) => yaw = angle_out + pi/2!
    yaw = angle_out + math.pi / 2.0

    def place_mesh(nm, bm, lx, ly, lz):
        mesh = bpy.data.meshes.new(nm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(mesh)
        bm.free()
        wx = px + lx * math.cos(yaw) - ly * math.sin(yaw)
        wy = py + lx * math.sin(yaw) + ly * math.cos(yaw)
        return b01.link_obj(nm, mesh, mat_steel, loc=(wx, wy, z + lz), rot=(0, 0, yaw), col=col, smooth=True)

    # Dinner Knife (guest's right: lx = +0.162)
    bm = bmesh.new()
    knife_sec = [
        (-0.098, 0.0055, 0.0020, 0.0040),
        (-0.078, 0.0080, 0.0036, 0.0044),
        (-0.022, 0.0058, 0.0032, 0.0040),
        (0.002, 0.0052, 0.0038, 0.0042),
        (0.010, 0.0068, 0.0013, 0.0036),
        (0.074, 0.0065, 0.0010, 0.0034),
        (0.092, 0.0042, 0.0008, 0.0034),
        (0.099, 0.0011, 0.0005, 0.0034),
    ]
    rings = [[bm.verts.new((-hw, yy, zz)), bm.verts.new((0, yy, zz + hh)),
              bm.verts.new((hw, yy, zz)), bm.verts.new((0, yy, zz - hh * 0.7))] for yy, hw, hh, zz in knife_sec]
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    place_mesh(f"{prefix}_Knife", bm, 0.162, 0.0, 0.0)

    # 4-Tine Dinner Fork (guest's left: lx = -0.162)
    bm = bmesh.new()
    fork_sec = [
        (-0.094, 0.0052, 0.0018, 0.0042),
        (-0.074, 0.0078, 0.0026, 0.0046),
        (-0.014, 0.0040, 0.0020, 0.0034),
        (0.016, 0.0048, 0.0016, 0.0028),
        (0.030, 0.0118, 0.0013, 0.0035),
        (0.042, 0.0122, 0.0011, 0.0046),
    ]
    rings = [[bm.verts.new((-hw, yy, zz)), bm.verts.new((0, yy, zz + hh)),
              bm.verts.new((hw, yy, zz)), bm.verts.new((0, yy, zz - hh))] for yy, hw, hh, zz in fork_sec]
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    for ti in range(4):
        tx = -0.0096 + ti * 0.0064
        tr = [(0.039, 0.0015, 0.0011, 0.0044), (0.068, 0.0012, 0.0009, 0.0065), (0.090, 0.0005, 0.0005, 0.0090)]
        trings = [[bm.verts.new((tx - tw, yy, zz)), bm.verts.new((tx, yy, zz + th)),
                   bm.verts.new((tx + tw, yy, zz)), bm.verts.new((tx, yy, zz - th))] for yy, tw, th, zz in tr]
        for k in range(len(trings) - 1):
            a, b = trings[k], trings[k + 1]
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(trings[-1])
    place_mesh(f"{prefix}_Fork", bm, -0.162, 0.0, 0.0)


def add_radial_setting(idx, angle_out, table_h, mats, col):
    """One radial fine-dining place setting with circular linen placemat, plates, napkin, cutlery & crystal glasses."""
    r = 0.415
    px = r * math.cos(angle_out)
    py = r * math.sin(angle_out)
    yaw = angle_out + math.pi / 2.0
    p = f"Seat{idx}"

    # 1. Circular woven oatmeal linen placemat (Ø 0.34 m, thin beveled disc)
    b01.add_lathe(f"{p}_Placemat", [
        (0.0, 0.0), (0.168, 0.0), (0.170, 0.0015), (0.168, 0.0032), (0.0, 0.0032)
    ], (px, py, table_h), mats["runner"], col, segs=44)
    z0 = table_h + 0.0032

    # 2. Gold-rimmed Porcelain Charger (Ø 248 mm) + Starter Plate (Ø 180 mm)
    b01.add_lathe(f"{p}_Charger", [
        (0.0, 0.002), (0.070, 0.002), (0.074, 0.0), (0.082, 0.0),
        (0.086, 0.0048), (0.105, 0.011), (0.122, 0.017), (0.124, 0.019),
        (0.120, 0.021), (0.098, 0.013), (0.080, 0.0075), (0.0, 0.007),
    ], (px, py, z0), mats["porcelain"], col, segs=40)
    b01.add_lathe(f"{p}_ChargerGold", [
        (0.1205, 0.0208), (0.1243, 0.0192), (0.1243, 0.0182), (0.1205, 0.0198)
    ], (px, py, z0), mats["brass"], col, segs=40)

    b01.add_lathe(f"{p}_Starter", [
        (0.0, 0.009), (0.050, 0.009), (0.054, 0.0078), (0.059, 0.0078),
        (0.065, 0.012), (0.087, 0.0195), (0.090, 0.0215), (0.086, 0.023),
        (0.061, 0.014), (0.0, 0.0135),
    ], (px, py, z0), mats["porcelain"], col, segs=36)
    b01.add_lathe(f"{p}_StarterGold", [
        (0.0862, 0.0231), (0.0903, 0.0217), (0.0903, 0.0207), (0.0862, 0.0221)
    ], (px, py, z0), mats["brass"], col, segs=36)

    # 3. Folded ivory linen napkin clasped in oval antique brass ring (aligned radially!)
    b01.add_box(f"{p}_Napkin", (0.066, 0.142, 0.013), (px, py, z0 + 0.021),
                mats["napkin"], col, bevel=0.005, segs=3, rot=(0, 0, yaw))
    ring_obj = b01.add_lathe(f"{p}_NapkinRing", [
        (0.022, -0.014), (0.0245, -0.014), (0.0252, 0.0), (0.0245, 0.014), (0.022, 0.014), (0.022, -0.014)
    ], (px, py, z0 + 0.021), mats["brass"], col, segs=28, rot=(math.pi / 2, 0, yaw))
    ring_obj.scale = (1.56, 1.0, 0.42)

    # 4. Sculpted knife & 4-tine fork
    add_radial_cutlery(p, px, py, z0, angle_out, mats["steel"], col)

    # 5. Crystal Bordeaux wine glass + water tumbler (guest's upper-right, safely inside radius!)
    gx1 = px + 0.118 * math.cos(yaw) - 0.132 * math.sin(yaw)
    gy1 = py + 0.118 * math.sin(yaw) + 0.132 * math.cos(yaw)
    b01.add_lathe(f"{p}_WineGlass", [
        (0.0, 0.002), (0.034, 0.0), (0.035, 0.0025), (0.0068, 0.0068),
        (0.0035, 0.015), (0.0033, 0.092), (0.0062, 0.100),
        (0.023, 0.112), (0.037, 0.138), (0.040, 0.166), (0.036, 0.195), (0.032, 0.214),
        (0.0305, 0.214), (0.034, 0.193), (0.0375, 0.166), (0.034, 0.138), (0.020, 0.114), (0.0, 0.104)
    ], (gx1, gy1, table_h), mats["crystal"], col, segs=30)

    gx2 = px + 0.175 * math.cos(yaw) - 0.090 * math.sin(yaw)
    gy2 = py + 0.175 * math.sin(yaw) + 0.090 * math.cos(yaw)
    b01.add_lathe(f"{p}_Tumbler", [
        (0.0, 0.0), (0.026, 0.0), (0.028, 0.005), (0.032, 0.088),
        (0.030, 0.088), (0.026, 0.014), (0.0, 0.013)
    ], (gx2, gy2, table_h), mats["crystal"], col, segs=26)


def build_round_table(collection_name="B03_RoundTable", mats=None):
    """Builds true 1:1 Ø1.20 x H0.75 m Indochine grand round dining table matching B01."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    R, H = 0.60, 0.75

    # 1. Cream Calacatta Marble Round Tabletop (Ø1.20 m, Z = 0.716 .. 0.750 m) + Flush Brass Rim + Walnut Apron
    top_obj = b01.add_lathe("RoundMarbleTop", [
        (0.0, 0.716), (R - 0.006, 0.716), (R - 0.002, 0.720),
        (R - 0.002, 0.746), (R - 0.006, 0.750), (0.0, 0.750)
    ], (0, 0, 0), mats["marble"], col, segs=72)
    b01.apply_box_uv(top_obj.data, (0, 0, 0), 0.34)
    wn = top_obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False

    # Flush brushed antique brass perimeter bullnose band
    b01.add_lathe("RoundBrassBand", [
        (R - 0.003, 0.721), (R + 0.001, 0.723), (R + 0.001, 0.743), (R - 0.003, 0.745)
    ], (0, 0, 0), mats["brass"], col, segs=72)

    # Recessed smoked walnut circular under-apron with slender lower brass reveal ring
    apron = b01.add_lathe("RoundWalnutApron", [
        (0.0, 0.672), (0.515, 0.672), (0.520, 0.676), (0.520, 0.716), (0.0, 0.716)
    ], (0, 0, 0), mats["walnut"], col, segs=64)
    b01.apply_box_uv(apron.data, (0, 0, 0), 1.4)
    b01.add_lathe("ApronBrassTrim", [
        (0.518, 0.675), (0.523, 0.676), (0.523, 0.681), (0.518, 0.682)
    ], (0, 0, 0), mats["brass"], col, segs=64)

    # 2. Grand 24-Flute Indochine Round Pedestal Base (Ø0.64 m stepped plinth + grand fluted column)
    for k in range(6):
        a = k * math.pi / 3.0
        b01.add_lathe(f"Glide_{k}", [(0, 0), (0.018, 0), (0.016, 0.008), (0, 0.008)],
                      (0.27 * math.cos(a), 0.27 * math.sin(a), 0.0), mats["brass"], col, segs=16)

    # Lower dark bronze circular stepped plinth + brass inlay ring + upper smoked walnut plinth
    b01.add_lathe("PlinthLower", [
        (0.0, 0.008), (0.318, 0.008), (0.322, 0.012), (0.320, 0.036), (0.314, 0.040), (0.0, 0.040)
    ], (0, 0, 0), mats["bronze"], col, segs=64)
    b01.add_lathe("PlinthBrassInlay", [
        (0.292, 0.038), (0.298, 0.040), (0.298, 0.046), (0.292, 0.048)
    ], (0, 0, 0), mats["brass"], col, segs=64)
    pl_up = b01.add_lathe("PlinthUpper", [
        (0.0, 0.040), (0.285, 0.040), (0.288, 0.044), (0.282, 0.066), (0.274, 0.070), (0.0, 0.070)
    ], (0, 0, 0), mats["walnut"], col, segs=64)
    b01.apply_box_uv(pl_up.data, (0, 0, 0), 1.4)

    # Turned antique brass foot collar + 24-flute dark-bronze architectural column + waist ring + grand capital collar
    b01.add_lathe("PedestalFootBrass", [
        (0.145, 0.068), (0.148, 0.075), (0.122, 0.095), (0.105, 0.114), (0.095, 0.118)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    b01.add_lathe("PedestalShaft", [
        (0.095, 0.115), (0.088, 0.165), (0.076, 0.370), (0.084, 0.550), (0.096, 0.605)
    ], (0, 0, 0), mats["bronze"], col, segs=72, rib_amp=0.0032, rib_count=24)
    b01.add_lathe("PedestalMidRing", [
        (0.077, 0.352), (0.092, 0.362), (0.094, 0.372), (0.092, 0.382), (0.077, 0.392)
    ], (0, 0, 0), mats["brass"], col, segs=48)
    b01.add_lathe("PedestalCapBrass", [
        (0.096, 0.602), (0.112, 0.620), (0.148, 0.650), (0.162, 0.672), (0.0, 0.674)
    ], (0, 0, 0), mats["brass"], col, segs=48)

    # 3. 6 Radial Place Settings matching tb_round.seats exactly!
    for i, ang in enumerate(SEAT_ANGLES):
        add_radial_setting(i, ang, H, mats, col)

    # 4. Centerpiece Marble & Brass Tray (Ø 0.32 m) holding Ribbed Brass Lamp, Celadon Vase & Brass Salt/Pepper Mills
    tray = b01.add_lathe("CenterTrayMarble", [
        (0.0, 0.0), (0.156, 0.0), (0.158, 0.003), (0.158, 0.011), (0.154, 0.013), (0.0, 0.013)
    ], (0, 0, H), mats["marble"], col, segs=56)
    b01.apply_box_uv(tray.data, (0.2, 0.2, 0), 0.7)
    b01.add_lathe("CenterTrayBrassRim", [
        (0.156, 0.002), (0.162, 0.003), (0.162, 0.018), (0.157, 0.019), (0.154, 0.013)
    ], (0, 0, H), mats["brass"], col, segs=56)
    zt = H + 0.013

    b01.add_ribbed_table_lamp("RoundCenter", -0.032, 0.018, zt, mats, col)
    # Celadon porcelain centerpiece vase with gilt neck collar
    b01.add_lathe("CenterCeladonVase", [
        (0.0, 0.0), (0.032, 0.0), (0.035, 0.010), (0.048, 0.058),
        (0.044, 0.105), (0.022, 0.145), (0.020, 0.172), (0.025, 0.178), (0.019, 0.178), (0.017, 0.145)
    ], (0.072, -0.025, zt), mats["celadon"], col, segs=36)
    b01.add_lathe("CenterVaseGoldCollar", [
        (0.021, 0.152), (0.0235, 0.154), (0.0235, 0.161), (0.021, 0.163)
    ], (0.072, -0.025, zt), mats["brass"], col, segs=28)
    # Pair of miniature turned brass & walnut salt/pepper shakers
    for si, (sx, sy, mbody) in enumerate(((0.035, 0.088, mats["brass"]), (0.082, 0.068, mats["walnut"]))):
        b01.add_lathe(f"Shaker_{si}", [
            (0.0, 0.0), (0.015, 0.0), (0.016, 0.005), (0.013, 0.048),
            (0.015, 0.056), (0.011, 0.064), (0.0, 0.066)
        ], (sx, sy, zt), mbody, col, segs=20)

    return col


def render_old_round_table(out_png):
    """Imports the actual current table_pedestal_round.glb stretched to 1.20x1.20x0.75 + old procedural dishes."""
    clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    _, cam = st.create_studio_backdrop(subject_size=1.40)
    bpy.ops.import_scene.gltf(filepath=OLD_GLB)
    # Stretch identically to Furniture.tsx L409: [1.2/0.758, 0.75/0.751, 1.2/0.758]
    for o in bpy.context.scene.objects:
        if o.parent is None and o.name not in ("StudioFloor", "StudioCam", "KeySoftbox", "FillSoftbox", "RimSoftbox"):
            o.scale = (1.20 / 0.758, 1.20 / 0.758, 0.75 / 0.751)
    # Add old procedural 6 plates + simple globe lamp
    col = bpy.data.collections.new("OldDishes")
    bpy.context.scene.collection.children.link(col)
    m_porc = st.build_metal_material("OldPorc", (0.94, 0.92, 0.88), metallic=0.0, roughness=0.25)
    m_gold = st.build_metal_material("OldGold", (0.70, 0.56, 0.32), metallic=0.85, roughness=0.30)
    m_glow = st.build_emissive_material("OldGlobe", (1.0, 0.88, 0.68), strength=2.4)
    for i in range(6):
        a = i * math.pi / 3.0
        b01.add_lathe(f"OldPlate_{i}", [(0, 0), (0.115, 0.018), (0.112, 0.021), (0, 0.008)],
                      (math.cos(a) * 0.408, math.sin(a) * 0.408, 0.75), m_porc, col, segs=28)
    b01.add_lathe("OldLampB", [(0.05, 0), (0.02, 0.03), (0.012, 0.09), (0.03, 0.11)], (0, 0, 0.75), m_gold, col, segs=24)
    b01.add_lathe("OldLampG", [(0, 0.10), (0.045, 0.12), (0.06, 0.16), (0.045, 0.20), (0, 0.22)], (0, 0, 0.75), m_glow, col, segs=24)

    st.aim_camera(cam, (0.0, 0.0, 0.50), azimuth_deg=34, elev_deg=24, dist=3.15, lens=52.0)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old_round.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_round_34.png")
    p3 = os.path.join(OUT_DIR, "panel3_closeup_settings.png")
    p4 = os.path.join(OUT_DIR, "panel4_pedestal_high.png")

    print("[B03] Rendering Panel 1: Old stretched round table baseline...")
    render_old_round_table(p1)

    print("[B03] Building & rendering proposed Ø1.20m Grand Round Table...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = b01.create_materials()
    col = build_round_table("B03_RoundTable", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "table_round_1200.glb"))
    _, cam = st.create_studio_backdrop(subject_size=1.40)

    print("[B03] Rendering Panel 2: Full 3/4 Hero...")
    st.aim_camera(cam, (0.0, 0.0, 0.50), azimuth_deg=34, elev_deg=24, dist=3.15, lens=52.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    print("[B03] Rendering Panel 3: Close-up of radial settings, ribbed lamp, tray & celadon vase...")
    st.aim_camera(cam, (0.06, 0.12, 0.86), azimuth_deg=28, elev_deg=24, dist=1.32, lens=58.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    print("[B03] Rendering Panel 4: Pedestal fluted column detail & lower angle...")
    st.aim_camera(cam, (0.0, 0.0, 0.42), azimuth_deg=145, elev_deg=14, dist=2.35, lens=56.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (GLB Ø0.76 kéo giãn 1.58× + đĩa cũ)",
            "2. ĐỀ XUẤT B03 — Bàn tròn Ø1.20m (Chuẩn tỷ lệ 1:1)",
            "3. CẬN CẢNH — 6 set ăn đúng góc ghế, khay đá & đèn gân",
            "4. CHI TIẾT — Chân trụ tròn 24 rãnh đồng-gỗ 2 bậc",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B03 · tb_round (Ø1.20 × H0.75 m · 6 chỗ)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
