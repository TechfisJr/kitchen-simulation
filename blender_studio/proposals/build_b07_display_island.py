"""
Proposal Builder for Asset B07: display_island (it_display_island, 3.41 x 1.38 x 1.00 m base, ~2.24 m total)
360-degree centerpiece heritage gallery cabinet & open brass étagère in the center of SOLAVITA Floor 3.
Style: SOLAVITA Warm Indochine Heritage Gallery Island
  - Monolithic seamless Cream Calacatta marble deck (50 mm) with flush brass perimeter band
  - 6 mitered smoked-walnut framed cabinet doors on EACH long side (12 doors total) with inlaid brass beads & pulls
  - 4 fluted walnut corner pilasters with carved plinth/capital blocks + dentil frieze cornice + recessed bronze base
  - Heavy architectural brushed-brass open étagère (4 corner posts + 2 center stanchions + finials + 2 walnut shelves
    with brass gallery rails & recessed warm 2700K LED bars)
  - 360-degree curated Indochine display collection: Kutani/cobalt ginger jars, Meiping & celadon vases,
    lacquered Vietnamese tea caddies, SOLAVITA ribboned silk gift boxes, cobalt charger on ebony stand,
    bronze incense vessel & warm marble-top centerpiece presentation!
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
import build_b05_bar_counter as b05
import indochine_kit as ik

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "B07_display_island")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b07_display_island_review.png"


def build_b07_display_island(collection_name="B07_DisplayIsland", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 3.41, 1.38, 1.00
    hw, hd = W / 2.0, D / 2.0

    # 1. Recessed dark-bronze plinth + brass toe-kick reveal
    plinth_h = 0.115
    b01.add_rounded_slab("IslandPlinth", W - 0.10, D - 0.10, plinth_h, corner_r=0.014, bevel_z=0.002,
                         loc=(0, 0, plinth_h / 2), mat=mats["bronze"], col=col)
    b01.add_rounded_band("IslandPlinthBrass", W - 0.098, D - 0.098, 0.014, corner_r=0.014, thick=0.003,
                         loc=(0, 0, plinth_h - 0.010), mat=mats["brass"], col=col)

    # 2. Structural smoked-walnut cabinet core + stepped frieze cornice + dentil molding
    top_t = 0.050
    body_h = H - top_t - plinth_h
    body_zc = plinth_h + body_h / 2.0
    ik.add_wood_box("IslandCore", (W - 0.06, D - 0.06, body_h), (0, 0, body_zc), mats["walnut"], col, grain="V", bevel=0.002)
    # Upper cornice molding collar right under marble slab
    ik.add_wood_box("IslandCornice", (W - 0.01, D - 0.01, 0.052), (0, 0, H - top_t - 0.026), mats["walnut"], col, grain="H", bevel=0.003)
    b01.add_rounded_band("IslandCorniceBrass", W - 0.012, D - 0.012, 0.010, corner_r=0.012, thick=0.003,
                         loc=(0, 0, H - top_t - 0.056), mat=mats["brass"], col=col)

    # 3. Monolithic seamless Calacatta marble deck (Z = 0.95..1.00 m) + flush antique brass rim
    ik.add_monolithic_marble_slab("IslandMarbleTop", W + 0.04, D + 0.04, top_t, corner_r=0.022, bevel_z=0.005,
                                  loc=(0, 0, H - top_t / 2), mat=mats["marble"], col=col)
    b01.add_rounded_band("IslandTopBrassBand", W + 0.038, D + 0.038, 0.020, corner_r=0.022, thick=0.0035,
                         loc=(0, 0, H - top_t / 2 - 0.002), mat=mats["brass"], col=col)

    # 4. 4 Architectural Fluted Corner Pilasters with plinth/capital moldings & brass necking!
    pil_w = 0.115
    pil_h = body_h - 0.06
    pil_zc = plinth_h + pil_h / 2.0
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = sx * (hw - pil_w * 0.48), sy * (hd - pil_w * 0.48)
            ik.add_wood_box(f"CornerPil_{sx}_{sy}", (pil_w, pil_w, pil_h), (px, py, pil_zc), mats["walnut"], col, grain="V", bevel=0.0025)
            ik.add_wood_box(f"CornerCap_{sx}_{sy}", (pil_w + 0.016, pil_w + 0.016, 0.044), (px, py, plinth_h + pil_h - 0.022), mats["walnut"], col, grain="H", bevel=0.002)
            ik.add_wood_box(f"CornerBase_{sx}_{sy}", (pil_w + 0.016, pil_w + 0.016, 0.052), (px, py, plinth_h + 0.026), mats["walnut"], col, grain="H", bevel=0.002)
            b01.add_box(f"CornerNeckBrass_{sx}_{sy}", (pil_w + 0.012, pil_w + 0.012, 0.010), (px, py, plinth_h + pil_h - 0.048), mats["brass"], col, bevel=0.001)
            # 3 crisp vertical half-round flutes on both exposed outer pilaster faces
            b05.add_flute_strip(f"PilFluteY_{sx}_{sy}", 3, pil_w * 0.68, pil_h - 0.14, 0.009,
                                (px, py + sy * (pil_w / 2 - 0.001), pil_zc), "X", sy, mats["walnut"], col)
            b05.add_flute_strip(f"PilFluteX_{sx}_{sy}", 3, pil_w * 0.68, pil_h - 0.14, 0.009,
                                (px + sx * (pil_w / 2 - 0.001), py, pil_zc), "Y", sx, mats["walnut"], col)

    # 5. 12 Framed Indochine Cabinet Doors (6 per long face) + 2 Large Framed End Panels!
    run_x = W - pil_w * 2.15
    n_doors = 6
    dw = run_x / n_doors
    dh = body_h - 0.11
    dz = plinth_h + 0.035 + dh / 2.0
    for sy in (-1, 1):
        for i in range(n_doors):
            cx = -run_x / 2 + dw * (i + 0.5)
            h_side = -1 if i % 2 else 1
            ik.add_framed_door_panel(f"LongDoor_{sy}_{i}", dw - 0.008, dh, (cx, sy * (hd - 0.022), dz),
                                     sy, "X", mats, col, handle_side=h_side, with_brass_inlay=True)
    for sx in (-1, 1):
        # Twin decorative framed panels on each short end
        ew = (D - pil_w * 2.15) / 2.0
        for j in range(2):
            cy = -ew + ew * (j + 0.5)
            ik.add_framed_door_panel(f"EndPanel_{sx}_{j}", ew - 0.010, dh, (sx * (hw - 0.022), cy, dz),
                                     sx, "Y", mats, col, handle_side=0, with_brass_inlay=True)

    # 6. Overhead Open Architectural Brass Étagère (Z = 1.00 .. 2.24 m) + 2 Lit Walnut Display Shelves!
    et_w, et_d = W - 0.42, D - 0.40
    et_h = 1.24
    post_xs = (-et_w / 2, 0.0, et_w / 2)
    post_ys = (-et_d / 2, et_d / 2)
    for px in post_xs:
        for py in post_ys:
            # Stepped base collar + 26 mm square brushed-brass post + decorative top finial ball
            b01.add_box(f"PostFlange_{px:.2f}_{py:.2f}", (0.048, 0.048, 0.018), (px, py, H + 0.009), mats["brass"], col, bevel=0.002)
            b01.add_box(f"Post_{px:.2f}_{py:.2f}", (0.026, 0.026, et_h), (px, py, H + et_h / 2), mats["brass"], col, bevel=0.003)
            b01.add_lathe(f"PostFinial_{px:.2f}_{py:.2f}", [
                (0.018, 0), (0.022, 0.010), (0.012, 0.020), (0.022, 0.036), (0.016, 0.050), (0, 0.056)
            ], (px, py, H + et_h), mats["brass"], col, segs=20)
    # Top rectangular brass perimeter cornice rails + cross braces
    for py in post_ys:
        b01.add_box(f"TopRailX_{py:.2f}", (et_w + 0.026, 0.024, 0.024), (0, py, H + et_h - 0.012), mats["brass"], col, bevel=0.0025)
    for px in post_xs:
        b01.add_box(f"TopRailY_{px:.2f}", (0.024, et_d + 0.026, 0.024), (px, 0, H + et_h - 0.012), mats["brass"], col, bevel=0.0025)

    # Two thick molded smoked-walnut display shelves (Z = 1.50 & 2.04) with brass edge galleries & under-shelf LED!
    sh_w, sh_d = et_w - 0.01, et_d - 0.01
    for si, sz in enumerate((H + 0.50, H + 1.04)):
        ik.add_wood_box(f"Shelf_{si}", (sh_w, sh_d, 0.034), (0, 0, sz), mats["walnut"], col, grain="H", bevel=0.004)
        b01.add_rounded_band(f"ShelfBrass_{si}", sh_w + 0.004, sh_d + 0.004, 0.014, corner_r=0.008, thick=0.003,
                             loc=(0, 0, sz), mat=mats["brass"], col=col)
        # Fine brass gallery guardrail rising 26 mm above shelf edge
        for sy in (-1, 1):
            b01.add_box(f"ShelfGuardX_{si}_{sy}", (sh_w - 0.04, 0.007, 0.007), (0, sy * (sh_d / 2 - 0.012), sz + 0.034), mats["brass"], col, bevel=0.001)
            for gx in (-sh_w * 0.42, -sh_w * 0.21, 0.0, sh_w * 0.21, sh_w * 0.42):
                b01.add_lathe(f"ShelfPin_{si}_{sy}_{gx:.2f}", [(0.004, 0), (0.004, 0.022)], (gx, sy * (sh_d / 2 - 0.012), sz + 0.015), mats["brass"], col, segs=10)
        # Recessed warm 2700K LED light bar tucked underneath each shelf
        b01.add_box(f"ShelfLED_{si}", (sh_w - 0.16, 0.024, 0.008), (0, 0, sz - 0.020), mats["led_warm"], col, bevel=0.0005)

    # 7. Curated 360° Indochine Heritage Ceramics, Tea Caddies & Gift Boxes across ALL 3 tiers!
    # A. Lower Marble Deck (Z = 1.00): Centerpiece celadon urn + flanking tea presentation trays & gift boxes
    ik.add_ginger_jar("DeckCenter", 0.0, 0.0, H, 1.30, mats["ceramic_cobalt"], mats["brass"], col)
    for sx in (-1, 1):
        # Lacquered serving presentation tray with tea caddies & gift box
        ik.add_wood_box(f"DeckTray_{sx}", (0.46, 0.30, 0.016), (sx * 0.92, 0.0, H + 0.008), mats["ceramic_lacquer"], col, bevel=0.002)
        b01.add_rounded_band(f"DeckTrayBrass_{sx}", 0.464, 0.304, 0.014, corner_r=0.010, thick=0.003, loc=(sx * 0.92, 0.0, H + 0.012), mat=mats["brass"], col=col)
        ik.add_tea_caddy(f"DeckCaddyA_{sx}", sx * 0.80, -0.05, H + 0.016, 0.95, mats, col)
        ik.add_tea_caddy(f"DeckCaddyB_{sx}", sx * 0.94, 0.06, H + 0.016, 0.82, mats, col)
        ik.add_gift_box(f"DeckBox_{sx}", sx * 1.06, -0.04, H + 0.016, mats["ceramic_satsuma"], mats["ceramic_cobalt"], col, rot_z=0.18 * sx)
        ik.add_meiping_vase(f"DeckVase_{sx}", sx * 0.46, 0.24 * sx, H, 0.95, mats["ceramic_celadon"], mats["brass"], col)
        ik.add_ginger_jar(f"DeckJar_{sx}", sx * 0.46, -0.24 * sx, H, 0.88, mats["ceramic_satsuma"], mats["brass"], col)

    # B. Mid Shelf (Z = 1.517): Signature products — gift boxes, tea caddies, cobalt & celadon vessels
    z_lo = H + 0.517
    xs7 = [-1.22 + i * (2.44 / 6) for i in range(7)]
    for i, x in enumerate(xs7):
        if i == 3:
            ik.add_charger_on_stand("MidCharger", x, 0.0, z_lo, 0.0, mats, col)
            ik.add_charger_on_stand("MidChargerBack", x, -0.18, z_lo, math.pi, mats, col)
        elif i % 2 == 0:
            ik.add_gift_box(f"LoBoxA_{i}", x - 0.05, -0.22, z_lo, mats["linen_oat"] if i % 4 else mats["pillow_gold"], mats["ceramic_cobalt"], col, rot_z=0.08)
            ik.add_tea_caddy(f"LoCadA_{i}", x + 0.08, -0.20, z_lo, 0.92, mats, col)
            ik.add_ginger_jar(f"LoJarB_{i}", x, 0.22, z_lo, 0.95, mats["ceramic_cobalt"] if i == 0 else mats["ceramic_satsuma"], mats["brass"], col)
        else:
            ik.add_meiping_vase(f"LoVaseA_{i}", x, -0.22, z_lo, 1.0, mats["ceramic_cobalt"] if i == 1 else mats["patina_bronze"], mats["brass"], col)
            ik.add_gift_box(f"LoBoxB_{i}", x, 0.22, z_lo, mats["ceramic_satsuma"], mats["brass"], col, rot_z=-0.10)

    # C. Upper Shelf (Z = 2.057): Gallery heritage porcelain & patinated bronze collection (360° rich!)
    z_hi = H + 1.057
    for i, x in enumerate(xs7):
        zf = -0.20 if i % 2 else 0.20
        if i in (0, 6):
            ik.add_ginger_jar(f"HiJar_{i}", x, zf, z_hi, 1.12, mats["ceramic_cobalt"], mats["brass"], col)
            ik.add_meiping_vase(f"HiComp_{i}", x, -zf, z_hi, 0.92, mats["ceramic_celadon"], mats["brass"], col)
        elif i in (1, 5):
            ik.add_meiping_vase(f"HiMei_{i}", x, zf, z_hi, 1.08, mats["ceramic_satsuma"], mats["brass"], col)
            ik.add_tea_caddy(f"HiCad_{i}", x, -zf, z_hi, 0.95, mats, col)
        elif i == 2:
            ik.add_charger_on_stand("HiChargerA", x, zf, z_hi, 0.0 if zf < 0 else math.pi, mats, col)
            ik.add_ginger_jar("HiJar2", x, -zf, z_hi, 0.90, mats["ceramic_celadon"], mats["brass"], col)
        elif i == 3:
            ik.add_ginger_jar("HiHero", x, 0.0, z_hi, 1.25, mats["patina_bronze"], mats["brass"], col)
        else:
            ik.add_meiping_vase("HiMei4", x, zf, z_hi, 1.05, mats["ceramic_cobalt"], mats["brass"], col)
            ik.add_charger_on_stand("HiChargerB", x, -zf, z_hi, math.pi, mats, col)
    return col


def build_old_display_island(collection_name="OldDisplayIsland"):
    """Honest rebuild of current procedural displayIslandReal baseline."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 3.41, 1.38, 1.00
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_dark = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    m_stone = st.build_metal_material("OldStone", (0.86, 0.82, 0.75), metallic=0.0, roughness=0.45)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    m_blue = st.build_metal_material("OldBlue", (0.18, 0.26, 0.38), metallic=0.0, roughness=0.25)
    m_tan = st.build_metal_material("OldTan", (0.78, 0.68, 0.52), metallic=0.0, roughness=0.45)

    b01.add_box("OldPlinth", (W - 0.12, D - 0.12, 0.12), (0, 0, 0.06), m_dark, col, bevel=0.004)
    b01.add_box("OldBody", (W - 0.04, D - 0.04, H - 0.18), (0, 0, 0.12 + (H - 0.18) / 2), m_oak, col, bevel=0.005)
    b01.add_box("OldTop", (W + 0.02, D + 0.02, 0.05), (0, 0, H - 0.025), m_stone, col, bevel=0.006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b01.add_box(f"OldPost_{sx}_{sy}", (0.022, 0.022, 1.24), (sx * (W / 2 - 0.2), sy * (D / 2 - 0.2), H + 0.62), m_gold, col, bevel=0.001)
    for sz in (H + 0.50, H + 1.04):
        b01.add_box(f"OldSh_{sz}", (W - 0.42, D - 0.42, 0.03), (0, 0, sz), m_oak, col, bevel=0.002)
        for i in range(7):
            x = -1.2 + i * 0.40
            b01.add_lathe(f"OldP_{sz}_{i}", [(0, 0), (0.06, 0), (0.07, 0.14), (0.04, 0.22), (0, 0.22)],
                          (x, 0.18 if i % 2 else -0.18, sz + 0.015), m_blue if i % 2 else m_tan, col, segs=16)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_end34.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup_shelves.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_display_island()
    _, cam = st.create_studio_backdrop(subject_size=5.0)
    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=142, elev_deg=12, dist=6.20, lens=44.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_b07_display_island("B07_DisplayIsland", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "display_island_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=5.0)

    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=142, elev_deg=12, dist=6.20, lens=44.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 1.15), azimuth_deg=-42, elev_deg=14, dist=6.15, lens=44.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.35, -0.15, 1.56), azimuth_deg=155, elev_deg=10, dist=2.35, lens=52.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Đảo trưng bày procedural cũ)",
            "2. ĐỀ XUẤT B07 — Mặt chính 3/4 (12 cánh pano + kệ đồng 3 tầng)",
            "3. GÓC NGƯỢC 360° — 4 trụ góc soi rãnh & bộ gốm sứ trưng bày",
            "4. CẬN CẢNH KỆ — Bình gốm lam/ngọc, hộp trà, khay sơn mài & LED",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B07 · display_island (3.41 × 1.38 × 2.24 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
