"""
Proposal Builder for Asset F03: elevator_door_bank (it_elev, it_elev_2, it_elev_3 — 2.10 x 2.00 x 2.80 m, x3)
Orientation verified against Furniture.tsx elevator():
  - Elevator portal & doors face lobby along Three.js +Z = Blender -Y
  - Lift shaft core extends behind along Three.js -Z = Blender +Y
Style: SOLAVITA 5-Star Indochine Boutique Hotel Elevator Portal
  - Monolithic Calacatta cream marble lobby piers & transom header with inlaid champagne-brass reveal trims
  - Deep architectural splayed brushed-brass door portal surround (150 mm bevel jambs & header!)
  - Twin center-parting hairline champagne-bronze elevator doors with recessed vertical decorative grooves
  - Recessed dark-bronze illuminated LED Floor Indicator Transom ("3 ▲") gleaming softly above doors
  - Sculpted antique-brass Hall Call Button Panel with warm backlit ▲ / ▼ circular call buttons on right pier!
  - Grooved brushed-brass & stainless floor sill threshold!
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "F03_elevator_bank")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\f03_elevator_bank_review.png"


def build_f03_elevator(collection_name="F03_ElevatorBank", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 2.10, 2.00, 2.80
    hw, hd = W / 2.0, D / 2.0
    door_w, door_h = 1.12, 2.16
    fy = -hd  # Front lobby face at Y = -1.00 m!

    m_champ = st.build_metal_material("Elev_Champagne_Metal", (0.72, 0.62, 0.44), metallic=0.92, roughness=0.28)
    m_led_gold = st.build_emissive_material("Elev_LED_Gold", (1.0, 0.80, 0.36), strength=6.0)
    m_shaft = st.build_metal_material("Elev_Shaft_Plaster", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.72)

    # 1. Closed Lift Shaft Core (sides, back & roof matching exact 2.10 x 2.00 x 2.80 m footprint!)
    for sx in (-1, 1):
        b01.add_box(f"ShaftSide_{sx}", (0.12, D - 0.10, H), (sx * (hw - 0.06), 0.05, H / 2), m_shaft, col, bevel=0.002)
    b01.add_box("ShaftBack", (W, 0.12, H), (0, hd - 0.06, H / 2), m_shaft, col, bevel=0.002)
    b01.add_box("ShaftRoof", (W, D, 0.08), (0, 0, H - 0.04), m_shaft, col, bevel=0.002)

    # 2. Monolithic Calacatta Marble Front Lobby Surround Piers & Transom Header + Brass Edge Trims!
    pier_w = (W - door_w) / 2.0  # 0.49 m each pier
    for sx in (-1, 1):
        px = sx * (door_w / 2 + pier_w / 2)
        ik.add_monolithic_marble_slab(f"MarblePier_{sx}", pier_w, 0.14, H, 0.004, 0.003,
                                      (px, fy + 0.07, H / 2), mats["marble"], col)
        # Dark-bronze stone baseboard skirting + brass trim strip along lobby base
        b01.add_box(f"PierSkirt_{sx}", (pier_w + 0.006, 0.018, 0.12), (px, fy - 0.004, 0.06), mats["bronze"], col, bevel=0.0015)
        b01.add_box(f"PierSkirtBr_{sx}", (pier_w + 0.008, 0.020, 0.010), (px, fy - 0.005, 0.122), mats["brass"], col, bevel=0.001)
        # Vertical champagne-brass architectural inlay groove along outer pier edge
        b01.add_box(f"PierInlay_{sx}", (0.010, 0.008, H - 0.28), (sx * (hw - 0.045), fy - 0.002, H / 2 + 0.06), mats["brass"], col, bevel=0.001)

    head_h = H - door_h  # 0.64 m marble header above elevator door
    ik.add_monolithic_marble_slab("MarbleHeader", door_w + 0.02, 0.14, head_h, 0.004, 0.003,
                                  (0, fy + 0.07, door_h + head_h / 2), mats["marble"], col)
    # Stepped top ceiling cornice brass molding across entire 2.10 m portal!
    b01.add_box("PortalCrown", (W + 0.02, 0.035, 0.045), (0, fy - 0.012, H - 0.022), mats["brass"], col, bevel=0.002)

    # 3. Deep Stepped Brushed Antique-Brass Architectural Portal Frame (Outer Frame + Splayed Inner Reveal!)
    fr_t = 0.072
    for sx in (-1, 1):
        b01.add_box(f"FrameOuterV_{sx}", (fr_t, 0.042, door_h + fr_t), (sx * (door_w / 2 + fr_t / 2), fy - 0.014, (door_h + fr_t) / 2), mats["brass"], col, bevel=0.003)
        b01.add_box(f"FrameRevealV_{sx}", (0.032, 0.145, door_h), (sx * (door_w / 2 - 0.012), fy + 0.055, door_h / 2), mats["brass"], col, bevel=0.002)
    b01.add_box("FrameOuterH", (door_w + fr_t * 2, 0.042, fr_t), (0, fy - 0.014, door_h + fr_t / 2), mats["brass"], col, bevel=0.003)
    b01.add_box("FrameRevealH", (door_w, 0.145, 0.032), (0, fy + 0.055, door_h - 0.012), mats["brass"], col, bevel=0.002)
    # Recessed warm indirect portal downlight strip tucked inside the top reveal!
    b01.add_box("PortalRevealLED", (door_w - 0.08, 0.014, 0.008), (0, fy + 0.032, door_h - 0.030), mats["led_warm"], col, bevel=0.0005)

    # 4. Twin Center-Parting Brushed Champagne-Bronze Elevator Doors + Vertical Accent Fillets + Floor Sill!
    leaf_w = (door_w - 0.045) / 2.0 - 0.004
    for sx in (-1, 1):
        lx = sx * (leaf_w / 2 + 0.004)
        door_o = b01.add_box(f"ElevDoor_{sx}", (leaf_w, 0.038, door_h - 0.032), (lx, fy + 0.105, (door_h - 0.032) / 2 + 0.012), m_champ, col, bevel=0.002)
        door_o.data.polygons.foreach_set("use_smooth", [False] * len(door_o.data.polygons))
        # Subtle framed dark-bronze vertical hairline accent box etched onto each door leaf
        b01.add_box(f"DoorEtchL_{sx}", (0.006, 0.005, door_h - 0.28), (lx - leaf_w * 0.34, fy + 0.084, door_h * 0.50), mats["bronze"], col)
        b01.add_box(f"DoorEtchR_{sx}", (0.006, 0.005, door_h - 0.28), (lx + leaf_w * 0.34, fy + 0.084, door_h * 0.50), mats["bronze"], col)
        b01.add_box(f"DoorEtchT_{sx}", (leaf_w * 0.68, 0.005, 0.006), (lx, fy + 0.084, door_h - 0.14), mats["bronze"], col)
        b01.add_box(f"DoorEtchB_{sx}", (leaf_w * 0.68, 0.005, 0.006), (lx, fy + 0.084, 0.14), mats["bronze"], col)
    # Grooved brushed-steel & brass floor threshold sill plate
    b01.add_box("ElevFloorSill", (door_w + 0.14, 0.14, 0.014), (0, fy + 0.035, 0.007), mats["steel"], col, bevel=0.002)
    b01.add_box("ElevSillTrack", (door_w - 0.02, 0.012, 0.016), (0, fy + 0.095, 0.008), mats["bronze"], col)

    # 5. Illuminated Recessed LED Floor Indicator Transom ("3 ▲") Centered Above Portal!
    iz = door_h + 0.28
    b01.add_box("IndBezel", (0.38, 0.024, 0.125), (0, fy - 0.010, iz), mats["brass"], col, bevel=0.003)
    b01.add_box("IndGlass", (0.35, 0.010, 0.098), (0, fy - 0.019, iz), mats["bronze"], col, bevel=0.001)
    # Glowing gold up-arrow + digital "3" segments (readable even at lobby walk distance!)
    b01.add_box("IndArrow1", (0.028, 0.004, 0.008), (-0.095, fy - 0.025, iz + 0.010), m_led_gold, col, rot=(0, 0.72, 0))
    b01.add_box("IndArrow2", (0.028, 0.004, 0.008), (-0.075, fy - 0.025, iz + 0.010), m_led_gold, col, rot=(0, -0.72, 0))
    b01.add_box("IndArrowStem", (0.008, 0.004, 0.036), (-0.085, fy - 0.025, iz - 0.006), m_led_gold, col)
    # Crisp glowing digit "3"
    for dz in (0.024, 0.0, -0.024):
        b01.add_box(f"Dig3H_{dz}", (0.032, 0.004, 0.007), (0.065, fy - 0.025, iz + dz), m_led_gold, col)
    b01.add_box("Dig3V", (0.007, 0.004, 0.055), (0.080, fy - 0.025, iz), m_led_gold, col)

    # 6. Sculpted Brushed-Brass Lobby Hall Call Panel on Right Marble Pier (Z = 1.15 m)!
    cx = door_w / 2 + pier_w * 0.50
    b01.add_box("CallPlate", (0.105, 0.016, 0.245), (cx, fy - 0.008, 1.15), mats["brass"], col, bevel=0.0025)
    b01.add_box("CallPlateIn", (0.088, 0.006, 0.228), (cx, fy - 0.015, 1.15), mats["bronze"], col, bevel=0.001)
    for bi, dz in enumerate((0.045, -0.045)):
        b01.add_lathe(f"CallRing_{bi}", [(0.020, 0), (0.022, 0.006), (0.016, 0.008)], (cx, fy - 0.018, 1.15 + dz),
                      m_led_gold, col, segs=22, rot=(math.pi / 2, 0, 0))
        b01.add_lathe(f"CallBtn_{bi}", [(0, 0), (0.015, 0), (0.015, 0.009), (0, 0.009)], (cx, fy - 0.018, 1.15 + dz),
                      mats["brass"], col, segs=20, rot=(math.pi / 2, 0, 0))
    return col


def build_old_elevator(collection_name="OldElevator"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 2.10, 2.00, 2.80
    fy = -D / 2
    door = 1.10
    m_w = st.build_metal_material("OldW", (0.86, 0.83, 0.76), metallic=0.0, roughness=0.65)
    m_s = st.build_metal_material("OldS", (0.72, 0.76, 0.75), metallic=0.82, roughness=0.28)
    m_d = st.build_metal_material("OldD", (0.14, 0.12, 0.10), metallic=0.0, roughness=0.50)
    m_g = st.build_metal_material("OldG", (0.72, 0.56, 0.30), metallic=0.82, roughness=0.30)
    b01.add_box("OW_B", (W, D - 0.12, H), (0, 0.06, H / 2), m_w, col)
    for sx in (-1, 1):
        b01.add_box(f"OWP_{sx}", ((W - door) / 2, 0.12, H), (sx * (door / 2 + (W - door) / 4), fy + 0.06, H / 2), m_w, col)
        b01.add_box(f"OFr_{sx}", (0.06, 0.05, 2.16), (sx * (door / 2 + 0.03), fy - 0.005, 1.08), m_s, col)
        b01.add_box(f"ODr_{sx}", (door / 2 - 0.01, 0.03, 2.10), (sx * door / 4, fy + 0.03, 1.06), m_s, col)
    b01.add_box("OWH", (door, 0.12, H - 2.15), (0, fy + 0.06, 2.15 + (H - 2.15) / 2), m_w, col)
    b01.add_box("OFH", (door + 0.12, 0.05, 0.06), (0, fy - 0.005, 2.18), m_s, col)
    b01.add_box("OIn", (0.34, 0.02, 0.10), (0, fy - 0.006, 2.38), m_d, col)
    b01.add_box("OInG", (0.16, 0.006, 0.04), (0, fy - 0.018, 2.38), m_g, col)
    b01.add_box("OCall", (0.08, 0.015, 0.20), (door / 2 + 0.22, fy - 0.006, 1.15), m_s, col)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_straight.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_elevator()
    _, cam = st.create_studio_backdrop(subject_size=5.0)
    st.aim_camera(cam, (0, -0.75, 1.42), azimuth_deg=155, elev_deg=5, dist=6.15, lens=42.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_f03_elevator("F03_ElevatorBank", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "elevator_portal_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=5.0)

    st.aim_camera(cam, (0, -0.75, 1.42), azimuth_deg=155, elev_deg=5, dist=6.15, lens=42.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, -0.90, 1.42), azimuth_deg=180, elev_deg=3, dist=6.05, lens=42.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    # Close-up of LED floor indicator transom ("3 ▲") + brushed champagne portal bevel + call panel!
    st.aim_camera(cam, (0.28, -1.00, 1.92), azimuth_deg=158, elev_deg=4, dist=2.85, lens=48.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Cửa thang máy tường trơn & inox thô)",
            "2. ĐỀ XUẤT F03 — Cổng thang máy ốp đá Calacatta & khung đồng sâu",
            "3. CHÍNH DIỆN SẢNH — Cánh đồng champagne xước, LED âm cổng & bậc ngưỡng",
            "4. CẬN CẢNH — Bảng hiển thị tầng LED (3 ▲) & nút gọi tầng đồng phát sáng",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  F03 · elevator_door_bank (2.10 × 2.00 × 2.80 m · ×3)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
