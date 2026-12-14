"""
Proposal Builder for Asset B05: bar_counter (it_bar_counter, 2.35 x 0.89 x 1.05 m)
Orientation verified against Furniture.tsx L255-285 & floor3-v11.14.json (rot: 180):
  - Blender -Y -> glTF +Z (GUEST FRONT facing the 3 bar stools)
  - Blender +Y -> glTF -Z (STAFF BARTENDER BACK)
Style: SOLAVITA Warm Indochine Heritage Reception & Cocktail Bar
  - Seamless Cream Calacatta marble top (48 mm) with flush antique brass edge band & recessed 2700K under-lip LED
  - 3-bay architectural smoked-walnut front & matching fluted return ends with vertical wood-grain half-round flutes,
    framed walnut pilasters, inlaid antique brass fillets & dark-bronze recessed kick plinth
  - Heavy tubular antique brass foot rail with turned end balls & 4 cast flanged floor/plinth brackets
  - Fully detailed staff side: built-in 2-door glass beverage chiller with visible chilled bottles inside,
    recessed stainless bar sink + sculpted brass gooseneck faucet, insulated ice well, 3 walnut cocktail drawers
  - Luxury bar-top dressing: 7 distinct turned glass spirit/wine bottles with liquor, labels & foil/cork caps,
    ribbed black bar mat, 4 crystal rocks glasses, 3 crystal wine glasses, Boston shaker, brass jigger,
    antique brass ice bucket, 3 leather coasters & miniature 24-rib opal glass brass lamp

Outputs ONLY to staging `blender_studio/proposals/B05_bar_counter/` + renders 4-panel Cycles OptiX sheet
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
import build_b04_flower_table as b04

REPO_ROOT = st.REPO_ROOT
OUT_DIR = os.path.join(REPO_ROOT, "blender_studio", "proposals", "B05_bar_counter")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\b05_bar_counter_review.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_vertical_wood_box(name, size, loc, mat, col, bevel=0.002, segs=2, rot=(0, 0, 0)):
    obj = b01.add_box(name, size, loc, mat, col, bevel=bevel, segs=segs, rot=rot)
    # Orient UVs so wood grain runs vertically along Z on vertical faces, horizontally along X on top/bottom
    uv_l = obj.data.uv_layers[0]
    for poly in obj.data.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            v = obj.data.vertices[obj.data.loops[li].vertex_index].co
            if abs(n.z) > 0.7:
                uv_l.data[li].uv = ((v.x + loc[0]) * 1.1, (v.y + loc[1]) * 1.1)
            elif abs(n.x) > abs(n.y):
                uv_l.data[li].uv = ((v.z + loc[2]) * 1.2, (v.y + loc[1]) * 1.2)
            else:
                uv_l.data[li].uv = ((v.z + loc[2]) * 1.2, (v.x + loc[0]) * 1.2)
    return obj


def add_flute_strip(name, count, span, h, r, loc, axis, face_dir, mat, col):
    """Builds one merged mesh of `count` crisp half-round vertical walnut flutes with vertical wood grain UVs."""
    bm = bmesh.new()
    segs = 10
    step = span / max(count, 1)
    start = -span / 2.0 + step * 0.5
    for i in range(count):
        u_pos = start + i * step
        # Half-cylinder arcs facing outward along `face_dir`
        # If axis == 'X', flutes run along X and face +/-Y (face_dir = -1 for -Y guest front)
        # If axis == 'Y', flutes run along Y and face +/-X (face_dir = +/-1 for return ends)
        ring_bot, ring_top = [], []
        for s in range(segs + 1):
            ang = -math.pi / 2.0 + math.pi * (s / segs)  # -pi/2 .. +pi/2
            c, sn = math.cos(ang), math.sin(ang)
            if axis == "X":
                x = u_pos + sn * r
                y = face_dir * c * r
            else:
                x = face_dir * c * r
                y = u_pos + sn * r
            ring_bot.append(bm.verts.new((x, y, -h / 2.0)))
            ring_top.append(bm.verts.new((x, y, h / 2.0)))
        for s in range(segs):
            if (axis == "X" and face_dir < 0) or (axis == "Y" and face_dir > 0):
                bm.faces.new((ring_bot[s], ring_bot[s + 1], ring_top[s + 1], ring_top[s]))
            else:
                bm.faces.new((ring_bot[s + 1], ring_bot[s], ring_top[s], ring_top[s + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    uv_l = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv_l.data[li].uv = ((v.z + loc[2]) * 1.3, (v.x + v.y) * 1.6)
    return b01.link_obj(name, mesh, mat, loc=loc, col=col, smooth=True)


def add_bottle(prefix, x, y, z, kind, mats, col):
    """Sculpts a realistic glass bottle with inner liquor, curved paper label, neck band & foil/cork cap."""
    SPECS = {
        "bordeaux": ([(0, 0), (0.032, 0), (0.037, 0.005), (0.038, 0.015), (0.038, 0.195), (0.035, 0.212),
                      (0.024, 0.232), (0.014, 0.252), (0.014, 0.298), (0.016, 0.302), (0.016, 0.312), (0, 0.312)],
                     "glass_green", "liq_red", 0.235, "lbl_cream", "cap_burgundy", "foil"),
        "burgundy": ([(0, 0), (0.034, 0), (0.040, 0.006), (0.041, 0.015), (0.041, 0.145), (0.037, 0.185),
                      (0.025, 0.225), (0.015, 0.262), (0.015, 0.298), (0.017, 0.302), (0.017, 0.310), (0, 0.310)],
                     "glass_amber", "liq_red", 0.215, "lbl_cream", "brass", "foil"),
        "champagne": ([(0, 0), (0.038, 0), (0.043, 0.006), (0.044, 0.016), (0.044, 0.145), (0.039, 0.185),
                       (0.027, 0.225), (0.016, 0.265), (0.016, 0.295), (0.018, 0.300), (0.017, 0.315), (0, 0.315)],
                      "glass_deepgreen", "liq_gold", 0.210, "lbl_cream", "brass", "foil"),
        "whisky": ([(0, 0), (0.036, 0), (0.041, 0.006), (0.042, 0.015), (0.042, 0.165), (0.038, 0.182),
                    (0.022, 0.196), (0.017, 0.206), (0.017, 0.238), (0, 0.238)],
                   "crystal", "liq_amber", 0.168, "lbl_black", "walnut", "cork"),
        "cognac": ([(0, 0), (0.032, 0), (0.042, 0.010), (0.052, 0.048), (0.054, 0.088), (0.048, 0.125),
                    (0.032, 0.155), (0.018, 0.175), (0.017, 0.218), (0, 0.218)],
                   "crystal", "liq_cognac", 0.132, "lbl_cream", "brass", "cork"),
        "gin": ([(0, 0), (0.035, 0), (0.039, 0.005), (0.040, 0.014), (0.040, 0.188), (0.036, 0.206),
                 (0.020, 0.218), (0.016, 0.226), (0.016, 0.252), (0, 0.252)],
                "glass_gin", None, 0.0, "lbl_navy", "bronze", "screw"),
        "liqueur": ([(0, 0), (0.030, 0), (0.040, 0.012), (0.050, 0.052), (0.052, 0.090), (0.045, 0.125),
                     (0.028, 0.155), (0.015, 0.178), (0.015, 0.212), (0, 0.212)],
                    "glass_amber", "liq_amber", 0.125, "lbl_black", "brass", "screw"),
    }
    pr, gkey, lkey, fill_h, lbl_key, cap_key, cap_kind = SPECS[kind]
    top_h = pr[-1][1]
    b01.add_lathe(f"{prefix}_Glass", pr, (x, y, z), mats[gkey], col, segs=28)

    def r_at(hh):
        for i in range(1, len(pr)):
            r0, h0 = pr[i - 1]
            r1, h1 = pr[i]
            if h0 <= hh <= h1 and h1 > h0:
                return r0 + (r1 - r0) * (hh - h0) / (h1 - h0)
        return pr[1][0]

    if lkey and fill_h > 0:
        lpr = [(0, 0.006)] + [(max(0.003, r - 0.0038), hh) for r, hh in pr if 0.006 < hh < fill_h] + [
            (max(0.003, r_at(fill_h) - 0.0038), fill_h), (0, fill_h)
        ]
        b01.add_lathe(f"{prefix}_Liquid", lpr, (x, y, z), mats[lkey], col, segs=22)

    # Paper wrap label + fine gold accent border
    l_bot, l_top = 0.052, 0.138 if top_h > 0.26 else 0.118
    rl0, rl1 = r_at(l_bot) + 0.0012, r_at(l_top) + 0.0012
    b01.add_lathe(f"{prefix}_Label", [(rl0, l_bot), (rl1, l_top)], (x, y, z), mats[lbl_key], col, segs=26)
    b01.add_lathe(f"{prefix}_LabelGold", [(rl0 + 0.0005, l_bot + 0.008), (rl0 + 0.0005, l_bot + 0.015)],
                  (x, y, z), mats["brass"], col, segs=26)

    # Foil capsule, wood/brass cork, or screw cap
    rc = r_at(top_h - 0.006) + 0.0014
    if cap_kind == "foil":
        b01.add_lathe(f"{prefix}_Cap", [
            (r_at(top_h - 0.058) + 0.001, top_h - 0.058), (rc, top_h - 0.004), (rc - 0.001, top_h + 0.002), (0, top_h + 0.002)
        ], (x, y, z), mats[cap_key], col, segs=22)
    elif cap_kind == "cork":
        b01.add_lathe(f"{prefix}_Cap", [
            (rc, top_h - 0.005), (rc + 0.005, top_h), (rc + 0.005, top_h + 0.022), (rc + 0.002, top_h + 0.026), (0, top_h + 0.026)
        ], (x, y, z), mats[cap_key], col, segs=22)
    else:
        b01.add_lathe(f"{prefix}_Cap", [
            (rc, top_h - 0.018), (rc + 0.001, top_h + 0.002), (0, top_h + 0.002)
        ], (x, y, z), mats[cap_key], col, segs=22)


def create_b05_materials():
    m = b01.create_materials()
    # Rich espresso walnut matching B04 fluted drum & SOLAVITA Indochine
    m["walnut"] = st.build_pbr_tex_material(
        "Bar_Walnut_Espresso", "smoked_walnut_veneer",
        tint=(0.26, 0.17, 0.11), rough_scale=0.82, normal_strength=0.42,
        clearcoat=0.34, clearcoat_rough=0.20, uv_scale=1.1
    )
    m["marble"] = st.build_pbr_tex_material(
        "Bar_Marble_Calacatta", "marble_01",
        tint=(0.96, 0.92, 0.86), rough_scale=0.52, normal_strength=0.12,
        clearcoat=0.62, clearcoat_rough=0.06, uv_scale=1.0
    )
    m["steel_bar"] = st.build_metal_material("Bar_Satin_Steel", (0.76, 0.77, 0.76), metallic=0.92, roughness=0.28)
    m["black_frame"] = st.build_metal_material("Bar_Fridge_Black", (0.07, 0.07, 0.08), metallic=0.45, roughness=0.36)
    m["rubber"] = st.build_metal_material("Bar_Mat_Rubber", (0.06, 0.06, 0.06), metallic=0.0, roughness=0.82)
    m["leather"] = st.build_metal_material("Bar_Coaster_Leather", (0.22, 0.12, 0.08), metallic=0.0, roughness=0.52, clearcoat=0.18)
    m["fridge_glass"] = st.build_glass_material("Bar_Fridge_Glass", tint=(0.90, 0.96, 0.96), roughness=0.03, alpha=0.22)
    m["led_warm"] = st.build_emissive_material("Bar_LED_2700K", (1.0, 0.82, 0.52), strength=5.5)
    m["led_fridge"] = st.build_emissive_material("Bar_Fridge_LED", (0.94, 0.97, 1.0), strength=3.2)

    # Tinted bottle glasses & liquors
    m["glass_green"] = st.build_glass_material("Bar_Bottle_Green", tint=(0.18, 0.42, 0.20), roughness=0.04, alpha=0.72)
    m["glass_deepgreen"] = st.build_glass_material("Bar_Bottle_Champagne", tint=(0.12, 0.28, 0.14), roughness=0.04, alpha=0.78)
    m["glass_amber"] = st.build_glass_material("Bar_Bottle_Amber", tint=(0.56, 0.34, 0.10), roughness=0.04, alpha=0.68)
    m["glass_gin"] = st.build_glass_material("Bar_Bottle_Gin", tint=(0.76, 0.90, 0.88), roughness=0.03, alpha=0.36)
    m["liq_red"] = st.build_metal_material("Bar_Liq_Red", (0.24, 0.03, 0.05), metallic=0.0, roughness=0.10, clearcoat=0.9)
    m["liq_gold"] = st.build_metal_material("Bar_Liq_Gold", (0.78, 0.64, 0.22), metallic=0.0, roughness=0.10, clearcoat=0.9)
    m["liq_amber"] = st.build_metal_material("Bar_Liq_Amber", (0.58, 0.28, 0.06), metallic=0.0, roughness=0.10, clearcoat=0.9)
    m["liq_cognac"] = st.build_metal_material("Bar_Liq_Cognac", (0.40, 0.14, 0.03), metallic=0.0, roughness=0.10, clearcoat=0.9)
    m["lbl_cream"] = st.build_metal_material("Bar_Label_Cream", (0.92, 0.88, 0.78), metallic=0.0, roughness=0.78)
    m["lbl_black"] = st.build_metal_material("Bar_Label_Black", (0.09, 0.08, 0.08), metallic=0.0, roughness=0.68)
    m["lbl_navy"] = st.build_metal_material("Bar_Label_Navy", (0.14, 0.26, 0.36), metallic=0.0, roughness=0.72)
    m["cap_burgundy"] = st.build_metal_material("Bar_Cap_Burgundy", (0.38, 0.06, 0.09), metallic=0.35, roughness=0.35)
    m["ice"] = st.build_glass_material("Bar_Ice_Cubes", tint=(0.90, 0.96, 1.0), roughness=0.12, alpha=0.65)
    return m


def build_b05_bar_counter(collection_name="B05_BarCounter", mats=None):
    """Builds 2.35 x 0.89 x 1.05 m Indochine Reception & Cocktail Bar (-Y = Guest Front, +Y = Staff Back)."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 2.35, 0.89, 1.05
    hw, hd = W / 2.0, D / 2.0

    # =========================================================================
    # 1. DOUBLE-BEVELED CALACATTA MARBLE TOP (Z = 1.002..1.050) + BRASS BAND + LED
    # =========================================================================
    # Guest side (-Y) extends out cleanly to -hd (-0.445) for comfortable stool legroom;
    # Staff side (+Y) steps down at y = -0.02 to an ergonomic 0.855 m open stainless work bay!
    top_w = W + 0.04
    top_y0 = -hd - 0.015       # Guest front edge = -0.460 m
    top_y1 = -0.020            # Upper marble bar top depth = 0.440 m (clean 44 cm serving ledge)
    top_d = top_y1 - top_y0
    top_yc = (top_y0 + top_y1) / 2.0
    top_t = 0.048
    top_zc = H - top_t / 2.0

    top_slab = b01.add_rounded_slab("BarMarbleTop", top_w, top_d, top_t, corner_r=0.022, bevel_z=0.005,
                                    loc=(0, top_yc, top_zc), mat=mats["marble"], col=col, uv_scale=1.0)
    # Map strictly inside a single marble tile quadrant [0.04..0.46] so the 2.39 m bar slab is 100% monolithic (no grout line!)
    uv_top = top_slab.data.uv_layers[0]
    for poly in top_slab.data.polygons:
        for li in poly.loop_indices:
            v = top_slab.data.vertices[top_slab.data.loops[li].vertex_index].co
            uv_top.data[li].uv = (0.25 + v.x * 0.165, 0.25 + (v.y + v.z * 0.5) * 0.38)
    b01.add_rounded_band("BarTopBrassBand", top_w - 0.002, top_d - 0.002, 0.022, corner_r=0.022, thick=0.0035,
                         loc=(0, top_yc, top_zc - 0.002), mat=mats["brass"], col=col)

    # Side wing waterfall/return cheeks capping the ±X ends cleanly to full bar depth (-0.43..+0.445)
    wing_y0, wing_y1 = -hd + 0.055, hd
    wing_d = wing_y1 - wing_y0
    wing_yc = (wing_y0 + wing_y1) / 2.0
    for s_lbl, sx in (("L", -1), ("R", 1)):
        add_vertical_wood_box(f"EndCheek_{s_lbl}", (0.065, wing_d, H - top_t - 0.11),
                              (sx * (hw - 0.032), wing_yc, 0.11 + (H - top_t - 0.11) / 2), mats["walnut"], col, bevel=0.0025)
        # Marble cap strip along the rear half of each return end (keeps top flush 1.05 m all round!)
        cap_slab = b01.add_rounded_slab(f"EndMarbleCap_{s_lbl}", 0.088, hd - top_y1 + 0.03, top_t, corner_r=0.012, bevel_z=0.004,
                                        loc=(sx * (hw - 0.024), (top_y1 + hd) / 2.0 + 0.005, top_zc), mat=mats["marble"], col=col, uv_scale=1.0)
        uv_cap = cap_slab.data.uv_layers[0]
        for poly in cap_slab.data.polygons:
            for li in poly.loop_indices:
                v = cap_slab.data.vertices[cap_slab.data.loops[li].vertex_index].co
                uv_cap.data[li].uv = (0.25 + v.x * 0.35, 0.25 + v.y * 0.35)

    # =========================================================================
    # 2. GUEST-FACING ARCHITECTURAL FACADE (-Y) — 3 FLUTED WALNUT BAYS + BRASS + LED
    # =========================================================================
    # Body front sits at y = -hd + 0.11 = -0.335 (giving 125 mm knee overhang under marble bar top!)
    front_y = -hd + 0.115
    plinth_h = 0.115
    body_h = H - top_t - plinth_h  # 0.887 m
    body_zc = plinth_h + body_h / 2.0

    # Recessed dark-bronze kick plinth + brass base reveal strip
    b01.add_rounded_slab("BarPlinth", W - 0.08, D - 0.16, plinth_h, corner_r=0.014, bevel_z=0.002,
                         loc=(0, 0.04, plinth_h / 2.0), mat=mats["bronze"], col=col)
    b01.add_box("PlinthBrassStrip", (W - 0.06, 0.008, 0.014), (0, front_y + 0.025, plinth_h - 0.008),
                mats["brass"], col, bevel=0.001)

    # Main structural front backing wall & upper/lower walnut rails
    add_vertical_wood_box("BarFrontCore", (W - 0.06, 0.045, body_h), (0, front_y + 0.022, body_zc),
                          mats["walnut"], col, bevel=0.002)
    # Recessed 2700K continuous warm LED strip tucked cleanly beneath the marble overhang!
    b01.add_box("BarFrontLEDHousing", (W - 0.14, 0.024, 0.014), (0, front_y - 0.028, H - top_t - 0.008),
                mats["bronze"], col, bevel=0.001)
    b01.add_box("BarFrontLEDStrip", (W - 0.16, 0.012, 0.007), (0, front_y - 0.028, H - top_t - 0.016),
                mats["led_warm"], col, bevel=0.0005)

    # Horizontal top & bottom walnut entablature rails + brushed brass horizontal guard bars
    rail_h = 0.068
    add_vertical_wood_box("FrontRailTop", (W - 0.02, 0.024, rail_h), (0, front_y - 0.008, H - top_t - rail_h / 2),
                          mats["walnut"], col, bevel=0.002)
    add_vertical_wood_box("FrontRailBot", (W - 0.02, 0.024, rail_h), (0, front_y - 0.008, plinth_h + rail_h / 2),
                          mats["walnut"], col, bevel=0.002)
    b01.add_box("FrontBrassRailTop", (W - 0.03, 0.010, 0.012), (0, front_y - 0.018, H - top_t - rail_h - 0.006),
                mats["brass"], col, bevel=0.0012)
    b01.add_box("FrontBrassRailBot", (W - 0.03, 0.010, 0.012), (0, front_y - 0.018, plinth_h + rail_h + 0.006),
                mats["brass"], col, bevel=0.0012)

    # 4 vertical walnut pilasters dividing the front cleanly into 3 luxury fluted bays!
    n_bays = 3
    pil_w = 0.072
    inner_span = W - 0.04
    bay_span = (inner_span - (n_bays + 1) * pil_w) / n_bays  # ~0.674 m each
    flute_h = body_h - 2 * rail_h - 0.028
    for i in range(n_bays + 1):
        px = -inner_span / 2.0 + pil_w / 2.0 + i * (bay_span + pil_w)
        add_vertical_wood_box(f"FrontPilaster_{i}", (pil_w, 0.026, body_h), (px, front_y - 0.008, body_zc),
                              mats["walnut"], col, bevel=0.0022)
        # Fine inlaid vertical brass strip centered on each pilaster
        b01.add_box(f"PilasterBrass_{i}", (0.007, 0.008, flute_h + 0.02), (px, front_y - 0.020, body_zc),
                    mats["brass"], col, bevel=0.0008)

    for bi in range(n_bays):
        bx = -inner_span / 2.0 + pil_w + bay_span / 2.0 + bi * (bay_span + pil_w)
        # 18 crisp vertical half-round smoked walnut flutes per bay (54 flutes total across bar front!)
        add_flute_strip(f"FrontFlutes_Bay{bi}", count=18, span=bay_span - 0.020, h=flute_h, r=0.017,
                        loc=(bx, front_y + 0.001, body_zc), axis="X", face_dir=-1, mat=mats["walnut"], col=col)
        # Fine antique brass frame slip enclosing each fluted bay
        fw, fh = bay_span - 0.012, flute_h + 0.006
        b01.add_box(f"BayBrassT_{bi}", (fw, 0.008, 0.006), (bx, front_y - 0.014, body_zc + fh / 2), mats["brass"], col, bevel=0.0008)
        b01.add_box(f"BayBrassB_{bi}", (fw, 0.008, 0.006), (bx, front_y - 0.014, body_zc - fh / 2), mats["brass"], col, bevel=0.0008)
        b01.add_box(f"BayBrassL_{bi}", (0.006, 0.008, fh), (bx - fw / 2, front_y - 0.014, body_zc), mats["brass"], col, bevel=0.0008)
        b01.add_box(f"BayBrassR_{bi}", (0.006, 0.008, fh), (bx + fw / 2, front_y - 0.014, body_zc), mats["brass"], col, bevel=0.0008)

    # Matching fluted walnut panels + brass frames on BOTH return ends (±X)!
    for s_lbl, sx in (("L", -1), ("R", 1)):
        ex = sx * (hw - 0.002)
        add_flute_strip(f"EndFlutes_{s_lbl}", count=16, span=wing_d - 0.14, h=flute_h, r=0.015,
                        loc=(ex, wing_yc, body_zc), axis="Y", face_dir=sx, mat=mats["walnut"], col=col)
        ew = wing_d - 0.12
        b01.add_box(f"EndBrassT_{s_lbl}", (0.008, ew, 0.008), (ex + sx * 0.012, wing_yc, body_zc + flute_h / 2 + 0.005), mats["brass"], col, bevel=0.0008)
        b01.add_box(f"EndBrassB_{s_lbl}", (0.008, ew, 0.008), (ex + sx * 0.012, wing_yc, body_zc - flute_h / 2 - 0.005), mats["brass"], col, bevel=0.0008)

    # =========================================================================
    # 3. CAST ANTIQUE BRASS FOOT RAIL + 4 FLANGED BRACKETS (Guest side -Y)
    # =========================================================================
    rail_y = -hd - 0.025     # Projects cleanly 25 mm past front line (-0.470 m)
    rail_z = 0.205
    rail_len = W - 0.16
    b01.add_lathe("FootRailTube", [(0.019, -rail_len / 2), (0.019, rail_len / 2)],
                  (0, rail_y, rail_z), mats["brass"], col, segs=24, rot=(0, math.pi / 2, 0))
    for sx in (-1, 1):
        b01.add_lathe(f"FootRailCap_{sx}", [
            (0.019, 0.0), (0.023, 0.008), (0.021, 0.022), (0.012, 0.032), (0.0, 0.036)
        ], (sx * (rail_len / 2), rail_y, rail_z), mats["brass"], col, segs=20, rot=(0, sx * math.pi / 2, 0))

    # 4 heavy architectural brass brackets anchored both to floor & to bar plinth!
    for bi, bx in enumerate((-0.94, -0.31, 0.31, 0.94)):
        # Floor circular flange + vertical stanchion post + rail collar saddle
        b01.add_lathe(f"FootFloorFlange_{bi}", [
            (0.0, 0.0), (0.040, 0.0), (0.038, 0.009), (0.024, 0.016), (0.014, 0.022), (0.012, rail_z - 0.022)
        ], (bx, rail_y, 0.0), mats["brass"], col, segs=24)
        b01.add_lathe(f"FootCollar_{bi}", [
            (0.025, -0.018), (0.027, 0.0), (0.025, 0.018)
        ], (bx, rail_y, rail_z), mats["brass"], col, segs=22, rot=(0, math.pi / 2, 0))
        # Horizontal tie-arm bracing back into the bar front plinth + circular wall rosette!
        tie_len = abs(front_y - rail_y)
        b01.add_lathe(f"FootTieArm_{bi}", [
            (0.011, 0.0), (0.011, tie_len)
        ], (bx, rail_y, rail_z), mats["brass"], col, segs=18, rot=(-math.pi / 2, 0, 0))
        b01.add_lathe(f"FootWallFlange_{bi}", [
            (0.0, 0.0), (0.034, 0.0), (0.032, 0.008), (0.018, 0.016), (0.011, 0.020)
        ], (bx, front_y, rail_z), mats["brass"], col, segs=20, rot=(math.pi / 2, 0, 0))

    # =========================================================================
    # 4. STAFF BARTENDER BACK (+Y): 2-DOOR GLASS CHILLER, BAR SINK & DRAWERS
    # =========================================================================
    work_h = 0.855
    # Open staff bartender bay sits cleanly behind StaffRiser (Y = -0.020 .. +0.430, depth = 0.450 m)!
    work_y0, work_y1 = top_y1, hd - 0.015
    work_d = work_y1 - work_y0
    work_yc = (work_y0 + work_y1) / 2.0

    # Raised walnut splash-riser separating lower 0.855 m work deck from upper 1.05 m guest bar top
    add_vertical_wood_box("StaffRiser", (W - 0.14, 0.030, H - top_t - work_h + 0.02),
                          (0, top_y1 - 0.015, work_h + (H - top_t - work_h) / 2), mats["walnut"], col, bevel=0.0015)

    # Lower stainless steel bartender worktop (Z = 0.827 .. 0.855) — split around inset bar sink!
    # Left deck over beverage chiller (-1.08 .. -0.14)
    b01.add_box("WorkDeck_Left", (0.94, work_d, 0.028), (-0.61, work_yc, work_h - 0.014), mats["steel_bar"], col, bevel=0.002)
    # Right deck over ice well & drawers (+0.26 .. +1.08)
    b01.add_box("WorkDeck_Right", (0.82, work_d, 0.028), (0.67, work_yc, work_h - 0.014), mats["steel_bar"], col, bevel=0.002)
    # Front/back rims framing the recessed bar sink (X = -0.14 .. +0.26, sink Y = +0.10 .. +0.36)
    b01.add_box("SinkRim_Back", (0.40, 0.125, 0.028), (0.06, work_y0 + 0.0625, work_h - 0.014), mats["steel_bar"], col, bevel=0.0015)
    b01.add_box("SinkRim_Front", (0.40, 0.075, 0.028), (0.06, work_y1 - 0.0375, work_h - 0.014), mats["steel_bar"], col, bevel=0.0015)

    # A. Recessed Stainless Bar Sink (X = -0.14..+0.26, Y = +0.10..+0.36) + Brass Gooseneck Faucet!
    sink_cx, sink_cy = 0.06, 0.230
    sink_w, sink_d, sink_h = 0.38, 0.26, 0.18
    b01.add_box("SinkFloor", (sink_w, sink_d, 0.010), (sink_cx, sink_cy, work_h - sink_h), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("SinkWallL", (0.012, sink_d, sink_h), (sink_cx - sink_w / 2, sink_cy, work_h - sink_h / 2), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("SinkWallR", (0.012, sink_d, sink_h), (sink_cx + sink_w / 2, sink_cy, work_h - sink_h / 2), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("SinkWallF", (sink_w, 0.012, sink_h), (sink_cx, sink_cy + sink_d / 2, work_h - sink_h / 2), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("SinkWallB", (sink_w, 0.012, sink_h), (sink_cx, sink_cy - sink_d / 2, work_h - sink_h / 2), mats["steel_bar"], col, bevel=0.001)
    b01.add_lathe("SinkDrain", [(0, 0), (0.032, 0), (0.032, 0.004), (0, 0.004)], (sink_cx, sink_cy, work_h - sink_h + 0.006), mats["bronze"], col, segs=20)
    # Sculpted compact antique brass under-bar gooseneck faucet (peaks at Z=1.030 m, neatly below 1.05 m guest rim!)
    f_x, f_y = sink_cx, work_y0 + 0.075
    b01.add_lathe("FaucetBase", [(0.024, 0), (0.020, 0.014), (0.014, 0.044)], (f_x, f_y, work_h), mats["brass"], col, segs=20)
    bm_f = bmesh.new()
    f_pts = [
        Vector((f_x, f_y, work_h + 0.036)),
        Vector((f_x, f_y, work_h + 0.125)),
        Vector((f_x, f_y + 0.024, work_h + 0.168)),
        Vector((f_x, f_y + 0.080, work_h + 0.175)),
        Vector((f_x, f_y + 0.128, work_h + 0.145)),
        Vector((f_x, f_y + 0.138, work_h + 0.105)),
    ]
    b04.add_curved_tube(bm_f, f_pts, [0.0095, 0.0085, 0.0085, 0.0085, 0.0085, 0.010], segs=12)
    m_f = bpy.data.meshes.new("BarFaucetSpout")
    bmesh.ops.recalc_face_normals(bm_f, faces=bm_f.faces[:])
    bm_f.to_mesh(m_f)
    bm_f.free()
    b01.link_obj("BarFaucetSpout", m_f, mats["brass"], col=col, smooth=True)
    # Side mixer lever
    b01.add_lathe("FaucetLever", [(0.005, 0), (0.004, 0.062)], (f_x + 0.016, f_y, work_h + 0.032),
                  mats["brass"], col, segs=12, rot=(0, math.pi / 2 - 0.25, 0))
    # Under-sink walnut cabinet doors
    cab_y0, cab_y1 = front_y + 0.045, hd - 0.015
    cab_d = cab_y1 - cab_y0
    cab_yc = (cab_y0 + cab_y1) / 2.0
    add_vertical_wood_box("UnderSinkCab", (0.42, cab_d - 0.06, work_h - plinth_h - 0.20),
                          (sink_cx, cab_yc - 0.02, plinth_h + (work_h - plinth_h - 0.20) / 2), mats["walnut"], col, bevel=0.002)
    b01.add_box("UnderSinkHandle", (0.14, 0.014, 0.012), (sink_cx, cab_y1 - 0.02, work_h - 0.26), mats["brass"], col, bevel=0.002)

    # B. Built-in 2-Door Glass Beverage Chiller (Left bay: X = -1.08 .. -0.18, Z = plinth_h .. work_h - 0.03)
    fr_x, fr_w = -0.63, 0.88
    fr_h = work_h - plinth_h - 0.032  # 0.708 m
    fr_zc = plinth_h + fr_h / 2.0
    fr_y_face = cab_y1 - 0.020
    # Dark outer housing + bright stainless interior cavity + subtle cool LED bar
    b01.add_box("FridgeBodyBack", (fr_w, 0.03, fr_h), (fr_x, cab_y0 + 0.04, fr_zc), mats["black_frame"], col, bevel=0.002)
    b01.add_box("FridgeSideL", (0.035, 0.58, fr_h), (fr_x - fr_w / 2 + 0.018, cab_yc, fr_zc), mats["black_frame"], col, bevel=0.002)
    b01.add_box("FridgeSideR", (0.035, 0.58, fr_h), (fr_x + fr_w / 2 - 0.018, cab_yc, fr_zc), mats["black_frame"], col, bevel=0.002)
    b01.add_box("FridgeFloor", (fr_w - 0.06, 0.56, 0.025), (fr_x, cab_yc, plinth_h + 0.025), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("FridgeShelfMid", (fr_w - 0.08, 0.48, 0.012), (fr_x, cab_yc - 0.02, plinth_h + fr_h * 0.48), mats["steel_bar"], col, bevel=0.001)
    b01.add_box("FridgeLED", (fr_w - 0.14, 0.016, 0.008), (fr_x, fr_y_face - 0.06, plinth_h + fr_h - 0.022), mats["led_fridge"], col, bevel=0.0005)
    # Chilled bottles lined up neatly inside the glass beverage fridge!
    for shelf_z in (plinth_h + 0.04, plinth_h + fr_h * 0.48 + 0.008):
        for bi in range(6):
            bx = fr_x - 0.30 + bi * 0.12
            b01.add_lathe(f"FridgeBottle_{shelf_z:.2f}_{bi}", [
                (0, 0), (0.032, 0), (0.034, 0.14), (0.022, 0.18), (0.013, 0.22), (0.014, 0.25), (0, 0.25)
            ], (bx, cab_yc + 0.06, shelf_z), mats["glass_green" if bi % 2 == 0 else "glass_amber"], col, segs=18)
            b01.add_lathe(f"FridgeBtlLbl_{shelf_z:.2f}_{bi}", [(0.0348, 0.05), (0.0348, 0.115)],
                          (bx, cab_yc + 0.06, shelf_z), mats["lbl_cream"], col, segs=18)
    # 2 Framed Glass Chiller Doors with vertical antique brass handles (flat panes for crisp architectural reflection!)
    door_w = (fr_w - 0.024) / 2.0
    for di, sx in enumerate((-1, 1)):
        dx = fr_x + sx * (door_w / 2.0 + 0.005)
        st_w = 0.038
        b01.add_box(f"FridgeDoorT_{di}", (door_w, 0.024, st_w), (dx, fr_y_face, fr_zc + fr_h / 2 - st_w / 2), mats["black_frame"], col, bevel=0.0015)
        b01.add_box(f"FridgeDoorB_{di}", (door_w, 0.024, st_w), (dx, fr_y_face, fr_zc - fr_h / 2 + st_w / 2), mats["black_frame"], col, bevel=0.0015)
        b01.add_box(f"FridgeDoorL_{di}", (st_w, 0.024, fr_h - 2 * st_w), (dx - door_w / 2 + st_w / 2, fr_y_face, fr_zc), mats["black_frame"], col, bevel=0.0015)
        b01.add_box(f"FridgeDoorR_{di}", (st_w, 0.024, fr_h - 2 * st_w), (dx + door_w / 2 - st_w / 2, fr_y_face, fr_zc), mats["black_frame"], col, bevel=0.0015)
        glass_obj = b01.add_box(f"FridgeGlass_{di}", (door_w - 2 * st_w, 0.006, fr_h - 2 * st_w), (dx, fr_y_face, fr_zc), mats["fridge_glass"], col, bevel=0.0)
        glass_obj.data.polygons.foreach_set("use_smooth", [False] * len(glass_obj.data.polygons))
        # Vertical brass handle near center seam
        hx = fr_x + sx * 0.036
        b01.add_lathe(f"FridgeHandle_{di}", [(0.006, -0.14), (0.006, 0.14)], (hx, fr_y_face + 0.028, fr_zc), mats["brass"], col, segs=14)
        for sz in (-0.12, 0.12):
            b01.add_lathe(f"FridgeHPost_{di}_{sz}", [(0.005, 0), (0.005, 0.026)], (hx, fr_y_face + 0.004, fr_zc + sz),
                          mats["brass"], col, segs=12, rot=(-math.pi / 2, 0, 0))

    # C. Right Staff Bay (X = +0.28..+1.06): Insulated Ice Well Lid + 3 Walnut Cocktail Drawers with Brass Pulls!
    b01.add_box("IceWellRim", (0.34, 0.30, 0.016), (0.48, work_yc, work_h + 0.008), mats["steel_bar"], col, bevel=0.002)
    b01.add_box("IceWellHandle", (0.12, 0.014, 0.014), (0.48, work_yc + 0.10, work_h + 0.022), mats["brass"], col, bevel=0.002)
    # 3 stacked walnut drawers on the right side
    dr_w = 0.72
    dr_x = 0.68
    add_vertical_wood_box("DrawerCarcass", (dr_w, 0.58, fr_h), (dr_x, cab_yc - 0.02, fr_zc), mats["walnut"], col, bevel=0.002)
    dr_h = (fr_h - 0.04) / 3.0
    for k in range(3):
        dz = plinth_h + 0.02 + (k + 0.5) * dr_h
        add_vertical_wood_box(f"DrawerFace_{k}", (dr_w - 0.03, 0.022, dr_h - 0.014), (dr_x, fr_y_face, dz), mats["walnut"], col, bevel=0.002)
        b01.add_box(f"DrawerBrassPull_{k}", (0.18, 0.018, 0.012), (dr_x, fr_y_face + 0.020, dz), mats["brass"], col, bevel=0.002)

    # =========================================================================
    # 5. LUXURY BAR-TOP DRESSING (Z = 1.050 m, cleanly inside Y = -0.46..-0.02)
    # =========================================================================
    # A. Row of 7 distinct fine spirit & wine bottles neatly staged along left-back ridge
    bottle_kinds = ("champagne", "bordeaux", "whisky", "gin", "burgundy", "cognac", "liqueur")
    for bi, bk in enumerate(bottle_kinds):
        bx = -0.98 + bi * 0.112
        by = -0.115 + (0.026 if bi % 2 else -0.022)
        add_bottle(f"BarBottle_{bi}_{bk}", bx, by, H, bk, mats, col)

    # B. Ribbed Matte-Black Bar Mat + 4 Crystal Rocks Glasses + 3 Crystal Wine Glasses + Boston Shaker + Jigger
    mat_x, mat_y = 0.12, -0.175
    b01.add_box("BarMatBase", (0.48, 0.16, 0.009), (mat_x, mat_y, H + 0.0045), mats["rubber"], col, bevel=0.002)
    for ri in range(14):
        b01.add_box(f"BarMatRib_{ri}", (0.006, 0.14, 0.004), (mat_x - 0.21 + ri * 0.032, mat_y, H + 0.010), mats["rubber"], col, bevel=0.001)
    # 4 heavy crystal rocks glasses on the bar mat
    for gi in range(4):
        gx = mat_x - 0.165 + gi * 0.105
        b01.add_lathe(f"BarRocks_{gi}", [
            (0, 0), (0.033, 0), (0.035, 0.005), (0.038, 0.088), (0.0355, 0.088), (0.032, 0.018), (0, 0.017)
        ], (gx, mat_y, H + 0.011), mats["crystal"], col, segs=28)

    # 3 Stemmed Bordeaux Wine Glasses beside the mat
    for wi in range(3):
        wx = 0.48 + wi * 0.095
        wy = -0.155 + (0.025 if wi == 1 else -0.015)
        b01.add_lathe(f"BarWine_{wi}", [
            (0, 0.002), (0.035, 0), (0.036, 0.0025), (0.007, 0.007),
            (0.0035, 0.016), (0.0033, 0.098), (0.0065, 0.106),
            (0.024, 0.118), (0.039, 0.146), (0.042, 0.176), (0.038, 0.206), (0.034, 0.226),
            (0.0325, 0.226), (0.036, 0.204), (0.0395, 0.176), (0.036, 0.146), (0.021, 0.120), (0, 0.110)
        ], (wx, wy, H), mats["crystal"], col, segs=28)

    # Polished Boston Cocktail Shaker + Double-Ended Brass Jigger + Antique Brass Ice Bucket with Ice!
    b01.add_lathe("ShakerBody", [
        (0, 0), (0.034, 0), (0.036, 0.006), (0.043, 0.148), (0.045, 0.155), (0.041, 0.160), (0, 0.160)
    ], (0.80, -0.14, H), mats["steel_bar"], col, segs=32)
    b01.add_lathe("ShakerCap", [
        (0, 0.155), (0.045, 0.155), (0.043, 0.195), (0.024, 0.216), (0.022, 0.236), (0.018, 0.242), (0, 0.242)
    ], (0.80, -0.14, H), mats["brass"], col, segs=32)
    b01.add_lathe("BrassJigger", [
        (0, 0), (0.022, 0), (0.018, 0.025), (0.008, 0.045), (0.020, 0.088), (0.024, 0.095), (0.021, 0.095), (0.007, 0.048)
    ], (0.70, -0.23, H), mats["brass"], col, segs=24)

    # Hammered Antique Brass Champagne / Ice Bucket
    b01.add_lathe("IceBucket", [
        (0, 0), (0.068, 0), (0.072, 0.014), (0.084, 0.11), (0.096, 0.195), (0.102, 0.205),
        (0.094, 0.208), (0.086, 0.192), (0.066, 0.022), (0, 0.020)
    ], (-0.20, -0.20, H), mats["brass"], col, segs=36)
    b01.add_lathe("IceBucketFill", [(0, 0.14), (0.084, 0.155), (0.070, 0.185), (0, 0.192)],
                  (-0.20, -0.20, H), mats["ice"], col, segs=20)
    for s in (-1, 1):
        b01.add_lathe(f"BucketRing_{s}", [(0.020, -0.003), (0.023, 0), (0.020, 0.003)],
                      (-0.20 + s * 0.096, -0.20, H + 0.145), mats["brass"], col, segs=20, rot=(0, math.pi / 2, 0))

    # C. Guest Welcome Edge (-Y): 3 Leather Coasters aligned with bar stools + Miniature 24-Rib Opal Brass Lamp!
    for ci, cx in enumerate((-0.70, 0.02, 0.72)):
        b01.add_lathe(f"Coaster_{ci}", [(0, 0), (0.048, 0), (0.049, 0.003), (0.047, 0.0055), (0, 0.0055)],
                      (cx, -0.370, H), mats["leather"], col, segs=28)
        b01.add_lathe(f"CoasterRim_{ci}", [(0.0475, 0.001), (0.050, 0.003), (0.0475, 0.005)],
                      (cx, -0.370, H), mats["brass"], col, segs=28)

    # Hero mini ribbed opal brass reception lamp on the right welcoming corner of the bar!
    b01.add_ribbed_table_lamp("BarWelcome", 0.99, -0.26, H, mats, col)

    return col


def build_old_bar_counter(collection_name="OldBarCounter"):
    """Rebuilds the current procedural barCounterReal (Furniture.tsx L255-285) for honest Before vs After."""
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)
    W, D, H = 2.35, 0.89, 1.05
    m_stone = st.build_metal_material("OldStone", (0.86, 0.82, 0.74), metallic=0.0, roughness=0.45)
    m_oak = st.build_metal_material("OldOak", (0.34, 0.23, 0.16), metallic=0.0, roughness=0.55)
    m_dark = st.build_metal_material("OldDark", (0.16, 0.12, 0.09), metallic=0.0, roughness=0.55)
    m_gold = st.build_metal_material("OldGold", (0.72, 0.56, 0.30), metallic=0.85, roughness=0.30)
    m_led = st.build_emissive_material("OldLed", (1.0, 0.84, 0.56), strength=2.8)
    m_steel = st.build_metal_material("OldSteel", (0.75, 0.77, 0.76), metallic=0.85, roughness=0.28)
    m_grn = st.build_metal_material("OldBtlG", (0.20, 0.42, 0.22), metallic=0.0, roughness=0.18)

    b01.add_box("OldTop", (W + 0.04, D + 0.03, 0.06), (0, -0.015, H - 0.03), m_stone, col, bevel=0.008)
    b01.add_box("OldBody", (W - 0.06, D - 0.12, H - 0.17), (0, 0, (H - 0.06) / 2 + 0.06), m_dark, col, bevel=0.005)
    b01.add_box("OldPlinth", (W - 0.12, D - 0.22, 0.10), (0, 0, 0.05), m_dark, col, bevel=0.004)
    # Plain vertical cylinders along -Y guest face
    n = 48
    for i in range(n):
        x = -W / 2 + 0.08 + i * (W - 0.16) / (n - 1)
        b01.add_lathe(f"OldFlute_{i}", [(0.021, 0.10), (0.021, H - 0.10)], (x, -D / 2 + 0.068, 0), m_oak, col, segs=10)
    for yz in (0.24, H - 0.20):
        b01.add_box(f"OldBand_{yz}", (W - 0.10, 0.012, 0.025), (0, -D / 2 + 0.025, yz), m_gold, col, bevel=0.001)
    b01.add_box("OldLed", (W - 0.16, 0.02, 0.012), (0, -D / 2 + 0.035, H - 0.072), m_led, col, bevel=0.001)
    b01.add_lathe("OldFootRail", [(0.022, -(W - 0.2) / 2), (0.022, (W - 0.2) / 2)], (0, -D / 2 - 0.08, 0.22), m_gold, col, segs=16, rot=(0, math.pi / 2, 0))
    for x in (-W * 0.4, 0, W * 0.4):
        b01.add_box(f"OldBr_{x}", (0.03, 0.08, 0.12), (x, -D / 2 - 0.04, 0.16), m_gold, col, bevel=0.002)
    b01.add_box("OldShelf", (W - 0.12, 0.32, 0.03), (0, D / 2 - 0.20, 0.90), m_steel, col, bevel=0.002)
    for i in range(7):
        b01.add_lathe(f"OldBtl_{i}", [(0, 0), (0.036, 0), (0.036, 0.19), (0.015, 0.28), (0, 0.28)],
                      (-W * 0.4 + i * 0.10, D * 0.28, H), m_grn, col, segs=16)
    return col


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old_bar.png")
    p2 = os.path.join(OUT_DIR, "panel2_new_guest_front.png")
    p3 = os.path.join(OUT_DIR, "panel3_new_staff_back.png")
    p4 = os.path.join(OUT_DIR, "panel4_closeup_top.png")

    print("[B05] Rendering Panel 1: Current procedural barCounterReal baseline...")
    clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    build_old_bar_counter()
    _, cam = st.create_studio_backdrop(subject_size=3.2)
    # Guest front is -Y -> azimuth ~ 152° views from (-Y, +X) toward origin!
    st.aim_camera(cam, (0.0, 0.0, 0.62), azimuth_deg=152, elev_deg=18, dist=4.15, lens=46.0)
    bpy.context.scene.render.filepath = p1
    bpy.ops.render.render(write_still=True)

    print("[B05] Building & exporting proposed B05 Indochine Bar Counter...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    mats = create_b05_materials()
    col = build_b05_bar_counter("B05_BarCounter", mats)
    b01.export_staging_glb(col, os.path.join(OUT_DIR, "bar_counter_indochine.glb"))
    _, cam = st.create_studio_backdrop(subject_size=3.2)

    print("[B05] Rendering Panel 2: New Proposal — Guest Front 3/4...")
    st.aim_camera(cam, (0.0, -0.05, 0.62), azimuth_deg=152, elev_deg=18, dist=4.15, lens=46.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    print("[B05] Rendering Panel 3: Staff Bartender Back — 2-Door Glass Chiller, Sink & Drawers...")
    # Staff back is +Y -> azimuth ~ -26° views from (+Y, -X) cleanly into chiller, sink & drawers!
    st.aim_camera(cam, (0.0, 0.08, 0.62), azimuth_deg=-26, elev_deg=20, dist=4.05, lens=46.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    print("[B05] Rendering Panel 4: Close-up of Bar-Top Bottles, Crystal Glasses, Ice Bucket & Welcome Lamp...")
    st.aim_camera(cam, (0.32, -0.20, 1.15), azimuth_deg=158, elev_deg=18, dist=2.08, lens=48.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Quầy bar procedural cũ)",
            "2. ĐỀ XUẤT B05 — Mặt khách 3/4 (3 khoang nan gỗ + LED + đồng)",
            "3. MẶT PHA CHẾ — Tủ mát 2 cánh kính, chậu rửa vòi đồng & ngăn kéo",
            "4. CẬN CẢNH MẶT QUẦY — Rượu, ly pha lê, shaker, xô đá & đèn gân",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA FOH AUDIT  |  B05 · bar_counter (2.35 × 0.89 × 1.05 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
