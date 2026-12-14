"""
Proposal Builder for Asset C01: dining_table_2 [style=coffee] (tb_lounge_1..2, 1.05 x 0.85 x 0.42 m)
Style: SOLAVITA Indochine Heritage Low Lounge Coffee Table
  - Monolithic Cream Calacatta marble slab inset inside a softly rounded espresso-walnut bezel + brass fillet
  - 4 turned tapered smoked-walnut legs with brushed antique brass sabots & upper brass collars
  - Floating lower hand-woven Indochine rattan cane gallery shelf framed in walnut
  - Fine lounge styling: black-lacquer tea tray, celadon teapot + 2 porcelain teacups, art book & brass candle!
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

OUT_DIR = os.path.join(st.REPO_ROOT, "blender_studio", "proposals", "C01_coffee_table")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\c01_coffee_table_review.png"


def build_c01_coffee_table(collection_name="C01_CoffeeTable", mats=None):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 1.05, 0.85, 0.42
    hw, hd = W / 2.0, D / 2.0

    # 1. Rounded espresso-walnut perimeter apron & bezel cradling an inset monolithic Calacatta marble top!
    apron_h = 0.056
    b01.add_rounded_slab("CoffeeWalnutFrame", W, D, apron_h, corner_r=0.11, bevel_z=0.005,
                         loc=(0, 0, H - apron_h / 2 - 0.006), mat=mats["walnut"], col=col, uv_scale=1.1)
    b01.add_rounded_band("CoffeeBrassEdge", W + 0.002, D + 0.002, 0.012, corner_r=0.11, thick=0.003,
                         loc=(0, 0, H - apron_h + 0.006), mat=mats["brass"], col=col)
    # Inset monolithic marble slab flush-proud (+6 mm) inside the walnut bezel
    ik.add_monolithic_marble_slab("CoffeeMarbleTop", W - 0.075, D - 0.075, 0.024, corner_r=0.085, bevel_z=0.0035,
                                  loc=(0, 0, H - 0.012), mat=mats["marble"], col=col)
    b01.add_rounded_band("CoffeeMarbleBrassInlay", W - 0.073, D - 0.073, 0.010, corner_r=0.085, thick=0.0025,
                         loc=(0, 0, H - 0.010), mat=mats["brass"], col=col)

    # 2. 4 Tapered Turned Smoked-Walnut Legs with Brushed Antique Brass Sabots & Upper Collars!
    leg_x, leg_y = hw - 0.125, hd - 0.125
    leg_top = H - apron_h + 0.004
    for sx in (-1, 1):
        for sy in (-1, 1):
            lx, ly = sx * leg_x, sy * leg_y
            b01.add_lathe(f"LegSabot_{sx}_{sy}", [
                (0, 0), (0.016, 0), (0.020, 0.068), (0.0215, 0.074), (0, 0.074)
            ], (lx, ly, 0), mats["brass"], col, segs=22)
            b01.add_lathe(f"LegShaft_{sx}_{sy}", [
                (0.020, 0.072), (0.028, leg_top - 0.028), (0, leg_top - 0.028)
            ], (lx, ly, 0), mats["walnut"], col, segs=22)
            b01.add_lathe(f"LegCollar_{sx}_{sy}", [
                (0.028, leg_top - 0.028), (0.031, leg_top - 0.016), (0.029, leg_top), (0, leg_top)
            ], (lx, ly, 0), mats["brass"], col, segs=22)

    # 3. Floating Lower Hand-Woven Indochine Rattan Cane Shelf (Z = 0.145 m) with Walnut Stretchers!
    sh_z = 0.148
    sh_w, sh_d = leg_x * 2.0 + 0.02, leg_y * 2.0 + 0.02
    ik.add_wood_box("ShelfRailF", (sh_w, 0.034, 0.028), (0, -leg_y, sh_z), mats["walnut"], col, grain="H", bevel=0.003)
    ik.add_wood_box("ShelfRailB", (sh_w, 0.034, 0.028), (0, leg_y, sh_z), mats["walnut"], col, grain="H", bevel=0.003)
    ik.add_wood_box("ShelfRailL", (0.034, sh_d, 0.028), (-leg_x, 0, sh_z), mats["walnut"], col, grain="H", bevel=0.003)
    ik.add_wood_box("ShelfRailR", (0.034, sh_d, 0.028), (leg_x, 0, sh_z), mats["walnut"], col, grain="H", bevel=0.003)
    # Horizontal woven rattan shelf inset!
    b01.add_box("ShelfRattanBase", (sh_w - 0.06, sh_d - 0.06, 0.006), (0, 0, sh_z - 0.003), mats["rattan_back"], col, bevel=0.001)
    # Woven rattan lattice strips across top of shelf
    nx = 24
    for i in range(nx):
        x = -(sh_w - 0.08) / 2 + i * (sh_w - 0.08) / (nx - 1)
        b01.add_box(f"RatX_{i}", (0.0045, sh_d - 0.07, 0.003), (x, 0, sh_z + 0.001), mats["rattan"], col, bevel=0.0004)
    ny = 18
    for j in range(ny):
        y = -(sh_d - 0.08) / 2 + j * (sh_d - 0.08) / (ny - 1)
        b01.add_box(f"RatY_{j}", (sh_w - 0.07, 0.0045, 0.003), (0, y, sh_z + 0.002), mats["rattan"], col, bevel=0.0004)

    # 4. Refined Indochine Lounge Tea & Art-Book Vignette on Marble Top (Z = 0.42 m)!
    # A. Lacquered ebony tea tray with brass handles + celadon teapot + 2 porcelain cups
    tx, ty = 0.16, -0.04
    b01.add_rounded_slab("TeaTrayBase", 0.38, 0.27, 0.014, corner_r=0.022, bevel_z=0.002, loc=(tx, ty, H + 0.007), mat=mats["ceramic_lacquer"], col=col)
    b01.add_rounded_band("TeaTrayRim", 0.384, 0.274, 0.020, corner_r=0.022, thick=0.004, loc=(tx, ty, H + 0.014), mat=mats["brass"], col=col)
    # Sculpted celadon teapot with brass lid knob
    b01.add_lathe("TeapotBody", [
        (0, 0), (0.042, 0), (0.068, 0.032), (0.072, 0.064), (0.056, 0.092), (0.034, 0.104), (0, 0.104)
    ], (tx - 0.06, ty + 0.02, H + 0.014), mats["ceramic_celadon"], col, segs=32)
    b01.add_lathe("TeapotLid", [(0.036, 0.102), (0.032, 0.114), (0.010, 0.120), (0.013, 0.130), (0, 0.134)],
                  (tx - 0.06, ty + 0.02, H + 0.014), mats["brass"], col, segs=24)
    b01.add_lathe("TeapotSpout", [(0.012, 0), (0.007, 0.065)], (tx - 0.12, ty + 0.02, H + 0.075),
                  mats["ceramic_celadon"], col, segs=14, rot=(0, -0.95, 0))
    for ci, (cx, cy) in enumerate(((tx + 0.08, ty - 0.04), (tx + 0.09, ty + 0.06))):
        b01.add_lathe(f"TeaCup_{ci}", [
            (0, 0), (0.018, 0), (0.030, 0.022), (0.033, 0.048), (0.030, 0.048), (0.026, 0.012), (0, 0.010)
        ], (cx, cy, H + 0.014), mats["porcelain_white"], col, segs=24)
        b01.add_lathe(f"TeaCupRim_{ci}", [(0.0325, 0.045), (0.0335, 0.048), (0.031, 0.049)], (cx, cy, H + 0.014), mats["brass"], col, segs=24)

    # B. Stacked Linen Hardcover Architecture Art Books + Antique Brass Scented Candle Vessel!
    bx, by = -0.22, 0.06
    b01.add_box("ArtBook1", (0.28, 0.22, 0.026), (bx, by, H + 0.013), mats["pillow_navy"], col, bevel=0.002, rot=(0, 0, 0.12))
    b01.add_box("ArtBook2", (0.24, 0.19, 0.022), (bx + 0.01, by - 0.005, H + 0.037), mats["linen_oat"], col, bevel=0.002, rot=(0, 0, -0.06))
    b01.add_lathe("BrassCandle", [(0, 0), (0.036, 0), (0.040, 0.068), (0.036, 0.072), (0, 0.062)], (bx + 0.02, by - 0.02, H + 0.048), mats["brass"], col, segs=28)
    b01.add_lathe("CandleWax", [(0, 0.056), (0.034, 0.058), (0, 0.062)], (bx + 0.02, by - 0.02, H + 0.048), mats["porcelain_white"], col, segs=20)
    return col


def build_old_coffee_table(collection_name="OldCoffeeTable"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, th = 1.05, 0.85, 0.42
    m_oak = st.build_metal_material("OldOak", (0.34, 0.22, 0.14), metallic=0.0, roughness=0.55)
    m_dark = st.build_metal_material("OldDark", (0.14, 0.11, 0.09), metallic=0.0, roughness=0.55)
    b01.add_box("OldTop", (W, D, 0.06), (0, 0, th - 0.03), m_oak, col, bevel=0.005)
    b01.add_box("OldApron", (W - 0.06, D - 0.06, 0.03), (0, 0, th - 0.07), m_dark, col, bevel=0.002)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b01.add_box(f"OldLeg_{sx}_{sy}", (0.04, 0.04, th - 0.07), (sx * (W / 2 - 0.07), sy * (D / 2 - 0.07), (th - 0.07) / 2), m_dark, col, bevel=0.002)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_front34.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_low.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup.png")

    ik.clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_coffee_table()
    _, cam = st.create_studio_backdrop(subject_size=2.0)
    st.aim_camera(cam, (0, 0, 0.24), azimuth_deg=142, elev_deg=24, dist=2.05, lens=48.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    ik.clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = ik.create_indochine_materials()
    col = build_c01_coffee_table("C01_CoffeeTable", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "coffee_table_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=2.0)

    st.aim_camera(cam, (0, 0, 0.25), azimuth_deg=142, elev_deg=24, dist=2.05, lens=48.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0, 0, 0.23), azimuth_deg=-35, elev_deg=14, dist=1.95, lens=50.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    st.aim_camera(cam, (0.04, 0.0, 0.44), azimuth_deg=150, elev_deg=26, dist=1.05, lens=55.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Hộp gỗ 4 chân vuông đơn điệu)",
            "2. ĐỀ XUẤT C01 — Bàn trà Indochine đá marble lọt lòng + tầng mây đan",
            "3. GÓC THẤP — 4 chân gỗ tiện bọc đồng & khung mây mắt cáo dưới",
            "4. CẬN CẢNH — Khay trà sơn mài, ấm chén gốm ngọc, sách & nến đồng",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  C01 · coffee_table (1.05 × 0.85 × 0.42 m · ×2)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
