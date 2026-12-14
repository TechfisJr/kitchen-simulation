"""
Proposal Builder for Asset A01: sim_cabinet (compact-cabinet.glb)
Target bounding box: 0.40 m (W) x 0.36 m (D) x 0.44 m (H)
Required interaction node: DoorPivot (rotates around glTF Y from 0 to -1.35 rad, swinging OUTWARD cleanly!)
Style: Warm Indochine Heritage Countertop Service & Condiment Vitrine Cabinet
  - 4 turned antique brass feet with dark pads
  - Mitered smoked walnut carcass with side recessed framed panels + chamfered bevels
  - Cream Calacatta marble top deck with antique brass 3-sided gallery rail
  - Hinged walnut & fluted/clear glass front door on DoorPivot (+Y kitchen side) with
    twin brass barrel hinges & sculpted knurled brass T-bar vertical pull
  - Brushed warm stainless hygienic inner cavity, 2 walnut/brass shelves on pins & subtle 2700K LED top bar
  - Dining-facing back panel (-Y) with framed walnut inset, recessed brass ventilation louvers & engraved brass plate

Outputs ONLY to staging folder `blender_studio/proposals/A01_sim_cabinet/` + renders a 4-panel
Cycles OptiX review sheet into the artifact directory for user approval.
"""
import math
import os
import sys
import bpy
import bmesh

STUDIO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, STUDIO_DIR)
import asset_studio as st

REPO_ROOT = st.REPO_ROOT
OUT_DIR = os.path.join(REPO_ROOT, "blender_studio", "proposals", "A01_sim_cabinet")
ARTIFACT_IMG = r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\a01_sim_cabinet_review.png"
OLD_GLB = os.path.join(REPO_ROOT, "public", "assets", "objects", "compact-cabinet.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_box(name, size, loc, mat, bevel=0.0022, segs=2, parent=None, col=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=segs,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(mesh)
    bm.free()
    # Box-projected metric UVs so wood/marble grain matches real-world scale cleanly
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv = (v.x + loc[0], v.y + loc[1])
            elif ax >= ay:
                uv = (v.y + loc[1], v.z + loc[2])
            else:
                uv = (v.x + loc[0], v.z + loc[2])
            uv_layer.data[li].uv = (uv[0] * 1.4, uv[1] * 1.4)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), segs=24, parent=None, col=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth
    )
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def build_a01_cabinet(collection_name="A01_Cabinet"):
    col = bpy.data.collections.new(collection_name)
    bpy.context.scene.collection.children.link(col)

    # Exact target outer bounds: W=0.40, D=0.36, H=0.44
    W, D, H = 0.40, 0.36, 0.44
    hw, hd = W / 2.0, D / 2.0

    # Materials (real Poly Haven CC0 PBR textures matched to SOLAVITA Warm Indochine #5c4330 espresso-walnut!)
    mat_walnut = st.build_pbr_tex_material(
        "Walnut_Dark", "smoked_walnut_veneer",
        tint=(0.44, 0.31, 0.22), rough_scale=0.86, normal_strength=0.45,
        clearcoat=0.34, clearcoat_rough=0.20, uv_scale=1.6
    )
    mat_walnut_in = st.build_pbr_tex_material(
        "Walnut_Warm", "natural_walnut_veneer",
        tint=(0.58, 0.44, 0.32), rough_scale=0.90, normal_strength=0.35,
        clearcoat=0.25, clearcoat_rough=0.24, uv_scale=1.8
    )
    mat_marble = st.build_pbr_tex_material(
        "Marble_Cream", "marble_01",
        tint=(0.94, 0.90, 0.83), rough_scale=0.58, normal_strength=0.14,
        clearcoat=0.68, clearcoat_rough=0.05, uv_scale=0.9
    )
    mat_brass = st.build_metal_material("Antique_Brass", (0.76, 0.58, 0.30), metallic=0.95, roughness=0.25)
    mat_brass_dark = st.build_metal_material("Dark_Bronze", (0.28, 0.22, 0.14), metallic=0.88, roughness=0.38)
    mat_steel = st.build_metal_material("Satin_Steel_Liner", (0.78, 0.76, 0.72), metallic=0.86, roughness=0.32)
    mat_rubber = st.build_metal_material("Rubber_Foot", (0.08, 0.08, 0.08), metallic=0.0, roughness=0.78)
    mat_glass = st.build_glass_material("Vitrine_Glass", tint=(0.94, 0.97, 0.96), roughness=0.03, alpha=0.20)
    mat_led = st.build_emissive_material("Warm_LED_2700K", (1.0, 0.83, 0.56), strength=5.0)

    # Vertical anatomy (Z = 0..0.44 m)
    foot_h = 0.020
    body_z0 = foot_h
    marble_h = 0.018
    rail_h = 0.022
    top_z = H - rail_h            # Top of marble slab = 0.418 m (gallery rail rises to 0.440 m)
    body_z1 = top_z - marble_h    # Top of walnut carcass = 0.400 m
    body_h = body_z1 - body_z0    # 0.380 m
    body_zc = (body_z0 + body_z1) / 2.0
    wall_t = 0.018

    # 1. Four turned antique brass feet with recessed dark rubber pads (Z = 0 .. 0.020)
    for sx in (-1, 1):
        for sy in (-1, 1):
            fx = sx * (hw - 0.034)
            fy = sy * (hd - 0.034)
            add_cyl(f"FootPad_{sx}_{sy}", 0.014, 0.014, 0.004, (fx, fy, 0.002), mat_rubber, col=col)
            add_cyl(f"FootBrass_{sx}_{sy}", 0.012, 0.017, 0.014, (fx, fy, 0.011), mat_brass, col=col)
            add_cyl(f"FootCollar_{sx}_{sy}", 0.019, 0.019, 0.003, (fx, fy, 0.0185), mat_brass_dark, col=col)

    # 2. Carcass: bottom plinth, top sub-deck, left & right paneled side walls (Y = -hd+0.004 .. +hd-0.022)
    carc_y0 = -hd + 0.004
    carc_y1 = hd - 0.020   # Front face of carcass sits right behind hinged door!
    carc_d = carc_y1 - carc_y0
    carc_yc = (carc_y0 + carc_y1) / 2.0
    carc_w = W - 0.008

    # Bottom deck + lower brass inlay skirt trim
    add_box("BottomDeck", (carc_w, carc_d, wall_t), (0, carc_yc, body_z0 + wall_t / 2), mat_walnut, bevel=0.002, col=col)
    add_box("LowerBrassBand", (carc_w + 0.003, carc_d + 0.003, 0.0045), (0, carc_yc, body_z0 + 0.006), mat_brass, bevel=0.0008, col=col)

    # Top wood sub-cornice under marble
    add_box("TopDeck", (carc_w, carc_d, wall_t), (0, carc_yc, body_z1 - wall_t / 2), mat_walnut, bevel=0.002, col=col)
    add_box("UpperBrassBand", (carc_w + 0.004, carc_d + 0.004, 0.005), (0, carc_yc, body_z1 - 0.003), mat_brass, bevel=0.0008, col=col)

    # Left & Right side walls with classic recessed framed walnut panel + thin brass fillet
    for side_name, sx in (("Left", -1), ("Right", 1)):
        wx = sx * (carc_w / 2 - wall_t / 2)
        add_box(f"SideWall_{side_name}", (wall_t, carc_d, body_h - 2 * wall_t + 0.004),
                (wx, carc_yc, body_zc), mat_walnut, bevel=0.0018, col=col)
        # Exterior raised bolection frame on each side (4 strips + recessed center inlay)
        out_x = sx * (carc_w / 2 + 0.0025)
        frame_w, frame_h = carc_d - 0.052, body_h - 0.072
        strip = 0.016
        add_box(f"SideFrameTop_{side_name}", (0.005, frame_w, strip), (out_x, carc_yc, body_zc + frame_h / 2 - strip / 2), mat_walnut, bevel=0.001, col=col)
        add_box(f"SideFrameBot_{side_name}", (0.005, frame_w, strip), (out_x, carc_yc, body_zc - frame_h / 2 + strip / 2), mat_walnut, bevel=0.001, col=col)
        add_box(f"SideFrameF_{side_name}", (0.005, strip, frame_h - 2 * strip), (out_x, carc_yc + frame_w / 2 - strip / 2, body_zc), mat_walnut, bevel=0.001, col=col)
        add_box(f"SideFrameB_{side_name}", (0.005, strip, frame_h - 2 * strip), (out_x, carc_yc - frame_w / 2 + strip / 2, body_zc), mat_walnut, bevel=0.001, col=col)
        # Slim inner brass slip bead
        br_x = sx * (carc_w / 2 + 0.0015)
        bw, bh = frame_w - 2 * strip - 0.006, frame_h - 2 * strip - 0.006
        add_box(f"SideBrassT_{side_name}", (0.003, bw, 0.0035), (br_x, carc_yc, body_zc + bh / 2), mat_brass, bevel=0.0005, col=col)
        add_box(f"SideBrassB_{side_name}", (0.003, bw, 0.0035), (br_x, carc_yc, body_zc - bh / 2), mat_brass, bevel=0.0005, col=col)
        add_box(f"SideBrassF_{side_name}", (0.003, 0.0035, bh), (br_x, carc_yc + bw / 2, body_zc), mat_brass, bevel=0.0005, col=col)
        add_box(f"SideBrassB2_{side_name}", (0.003, 0.0035, bh), (br_x, carc_yc - bw / 2, body_zc), mat_brass, bevel=0.0005, col=col)

    # 3. Dining-facing Back Panel (-Y) — luxury millwork visible to restaurant guests!
    back_y = carc_y0 + wall_t / 2
    add_box("BackPanel", (carc_w - 2 * wall_t + 0.004, wall_t, body_h - 2 * wall_t + 0.004),
            (0, back_y, body_zc), mat_walnut, bevel=0.0015, col=col)
    # Framed outer panel + brass fillet + recessed ventilation louver slats + miniature engraved brass plate
    by_out = carc_y0 - 0.0025
    bfw, bfh = carc_w - 0.056, body_h - 0.072
    st_w = 0.018
    add_box("BackFrameTop", (bfw, 0.005, st_w), (0, by_out, body_zc + bfh / 2 - st_w / 2), mat_walnut, bevel=0.001, col=col)
    add_box("BackFrameBot", (bfw, 0.005, st_w), (0, by_out, body_zc - bfh / 2 + st_w / 2), mat_walnut, bevel=0.001, col=col)
    add_box("BackFrameL", (st_w, 0.005, bfh - 2 * st_w), (-bfw / 2 + st_w / 2, by_out, body_zc), mat_walnut, bevel=0.001, col=col)
    add_box("BackFrameR", (st_w, 0.005, bfh - 2 * st_w), (bfw / 2 - st_w / 2, by_out, body_zc), mat_walnut, bevel=0.001, col=col)
    # Brass slip inside back panel
    bbw, bbh = bfw - 2 * st_w - 0.006, bfh - 2 * st_w - 0.006
    add_box("BackBrassT", (bbw, 0.003, 0.0035), (0, carc_y0 - 0.0015, body_zc + bbh / 2), mat_brass, bevel=0.0005, col=col)
    add_box("BackBrassB", (bbw, 0.003, 0.0035), (0, carc_y0 - 0.0015, body_zc - bbh / 2), mat_brass, bevel=0.0005, col=col)
    add_box("BackBrassL", (0.0035, 0.003, bbh), (-bbw / 2, carc_y0 - 0.0015, body_zc), mat_brass, bevel=0.0005, col=col)
    add_box("BackBrassR", (0.0035, 0.003, bbh), (bbw / 2, carc_y0 - 0.0015, body_zc), mat_brass, bevel=0.0005, col=col)
    # Upper brass ventilation louver grille on back (6 fine brass slats over dark backing)
    add_box("BackVentRecess", (0.18, 0.004, 0.056), (0, carc_y0 - 0.001, body_zc + 0.072), mat_brass_dark, bevel=0.0006, col=col)
    for k in range(6):
        vz = body_zc + 0.052 + k * 0.008
        add_box(f"BackLouver_{k}", (0.168, 0.004, 0.0032), (0, carc_y0 - 0.003, vz), mat_brass, bevel=0.0005, col=col)
    # Small antique brass heritage plaque on lower center of back panel
    add_box("BackPlaque", (0.072, 0.0035, 0.024), (0, carc_y0 - 0.0025, body_zc - 0.068), mat_brass, bevel=0.0008, col=col)
    for sx in (-1, 1):
        add_cyl(f"PlaqueRivet_{sx}", 0.0022, 0.0022, 0.004, (sx * 0.029, carc_y0 - 0.004, body_zc - 0.068),
                mat_brass_dark, rot=(math.pi / 2, 0, 0), segs=12, col=col)

    # 4. Hygienic brushed stainless interior liner + warm 2700K LED top strip + 2 walnut/brass shelves
    in_w = carc_w - 2 * wall_t - 0.004
    in_d = carc_d - wall_t - 0.012
    in_h = body_h - 2 * wall_t - 0.004
    in_yc = carc_y0 + wall_t + in_d / 2
    add_box("InnerBackLiner", (in_w, 0.004, in_h), (0, carc_y0 + wall_t + 0.002, body_zc), mat_steel, bevel=0.0005, col=col)
    add_box("InnerBottomLiner", (in_w, in_d, 0.004), (0, in_yc, body_z0 + wall_t + 0.002), mat_steel, bevel=0.0005, col=col)
    # Recessed warm 2700K LED task strip along interior ceiling
    add_box("InnerLEDHousing", (in_w - 0.04, 0.018, 0.008), (0, carc_y1 - 0.045, body_z1 - wall_t - 0.004), mat_brass_dark, bevel=0.001, col=col)
    add_box("InnerLEDStrip", (in_w - 0.052, 0.010, 0.004), (0, carc_y1 - 0.045, body_z1 - wall_t - 0.008), mat_led, bevel=0.0005, col=col)

    # Two removable interior shelves with warm walnut board, brass front lip & 4 brass support pins each
    for si, sz in enumerate((body_z0 + 0.135, body_z0 + 0.252)):
        sw, sd = in_w - 0.006, in_d - 0.016
        sy = carc_y0 + wall_t + sd / 2 + 0.006
        add_box(f"Shelf_{si}", (sw, sd, 0.012), (0, sy, sz), mat_walnut_in, bevel=0.0015, col=col)
        add_box(f"ShelfBrassLip_{si}", (sw, 0.004, 0.0125), (0, sy + sd / 2 + 0.001, sz), mat_brass, bevel=0.0006, col=col)
        for sx in (-1, 1):
            for py in (sy - sd * 0.34, sy + sd * 0.34):
                add_cyl(f"ShelfPin_{si}_{sx}_{py:.2f}", 0.003, 0.003, 0.010,
                        (sx * (in_w / 2 - 0.004), py, sz - 0.008), mat_brass, rot=(0, math.pi / 2, 0), segs=12, col=col)

    # 5. Stepped Cream Calacatta Marble Top Deck (Z = 0.400..0.418) + 3-sided Antique Brass Gallery Rail (Z = 0.418..0.440)
    marble_top = add_box("MarbleTop", (W, D - 0.004, marble_h), (0, -0.002, body_z1 + marble_h / 2), mat_marble, bevel=0.0035, segs=3, col=col)
    # Prevent normal-interpolation corner crease on marble top via clean WeightedNormal modifier
    wn = marble_top.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = False
    # Brass gallery rail posts (6 slender turned posts around left, back, right edges — open in front for quick access!)
    post_r = 0.0038
    rail_z = top_z + rail_h - 0.005
    gx = hw - 0.016
    gy_b = -hd + 0.016
    gy_f = hd - 0.032
    post_coords = [(-gx, gy_f), (-gx, 0.0), (-gx, gy_b), (0.0, gy_b), (gx, gy_b), (gx, 0.0), (gx, gy_f)]
    for pi, (px, py) in enumerate(post_coords):
        add_cyl(f"RailBase_{pi}", 0.0065, 0.005, 0.004, (px, py, top_z + 0.002), mat_brass, segs=16, col=col)
        add_cyl(f"RailPost_{pi}", post_r, post_r * 0.9, rail_h - 0.006, (px, py, top_z + (rail_h - 0.002) / 2), mat_brass, segs=16, col=col)
        add_cyl(f"RailFinial_{pi}", 0.0052, 0.0035, 0.0045, (px, py, top_z + rail_h - 0.0022), mat_brass, segs=16, col=col)
    # Horizontal brass rails connecting the posts (back + left + right)
    add_cyl("RailBar_Back", 0.0032, 0.0032, 2 * gx, (0, gy_b, rail_z), mat_brass, rot=(0, math.pi / 2, 0), segs=16, col=col)
    side_len = gy_f - gy_b
    side_yc = (gy_f + gy_b) / 2
    add_cyl("RailBar_Left", 0.0032, 0.0032, side_len, (-gx, side_yc, rail_z), mat_brass, rot=(math.pi / 2, 0, 0), segs=16, col=col)
    add_cyl("RailBar_Right", 0.0032, 0.0032, side_len, (gx, side_yc, rail_z), mat_brass, rot=(math.pi / 2, 0, 0), segs=16, col=col)

    # 6. Hinged Front Door under `DoorPivot`!
    # Placed at Blender (+0.190, +0.168, 0) -> glTF (+0.190, 0, -0.168).
    # In Three.js Y-up, rotating DoorPivot.rotation.y from 0 -> -1.35 rad swings the door (-X local span)
    # cleanly OUTWARD toward -Z (kitchen side) with ZERO shelf clipping!
    pivot_x = carc_w / 2 - 0.006
    pivot_y = carc_y1 + 0.008
    door_pivot = bpy.data.objects.new("DoorPivot", None)
    door_pivot.empty_display_type = "PLAIN_AXES"
    door_pivot.empty_display_size = 0.05
    door_pivot.location = (pivot_x, pivot_y, 0.0)
    col.objects.link(door_pivot)

    door_w = carc_w - 0.012   # 0.380 m wide
    door_h = body_h - 0.014   # 0.366 m tall
    door_t = 0.018
    stile_w = 0.036
    # Local X of door spans from 0 (at hinge) to -door_w (at handle side)
    dcx = -door_w / 2.0
    dcz = body_zc

    # 4 mitered walnut stiles & rails forming a crisp glass vitrine door frame
    add_box("DoorStile_Hinge", (stile_w, door_t, door_h), (-stile_w / 2, 0, dcz), mat_walnut, bevel=0.0018, parent=door_pivot, col=col)
    add_box("DoorStile_Handle", (stile_w, door_t, door_h), (-door_w + stile_w / 2, 0, dcz), mat_walnut, bevel=0.0018, parent=door_pivot, col=col)
    inner_w = door_w - 2 * stile_w
    inner_h = door_h - 2 * stile_w
    add_box("DoorRail_Top", (inner_w + 0.002, door_t, stile_w), (dcx, 0, dcz + door_h / 2 - stile_w / 2), mat_walnut, bevel=0.0018, parent=door_pivot, col=col)
    add_box("DoorRail_Bot", (inner_w + 0.002, door_t, stile_w), (dcx, 0, dcz - door_h / 2 + stile_w / 2), mat_walnut, bevel=0.0018, parent=door_pivot, col=col)

    # Inner antique brass bezel slip framing the glass pane on both sides
    add_box("DoorBrassTop", (inner_w, 0.012, 0.0045), (dcx, 0.003, dcz + inner_h / 2 - 0.002), mat_brass, bevel=0.0005, parent=door_pivot, col=col)
    add_box("DoorBrassBot", (inner_w, 0.012, 0.0045), (dcx, 0.003, dcz - inner_h / 2 + 0.002), mat_brass, bevel=0.0005, parent=door_pivot, col=col)
    add_box("DoorBrassL", (0.0045, 0.012, inner_h), (-door_w + stile_w + 0.002, 0.003, dcz), mat_brass, bevel=0.0005, parent=door_pivot, col=col)
    add_box("DoorBrassR", (0.0045, 0.012, inner_h), (-stile_w - 0.002, 0.003, dcz), mat_brass, bevel=0.0005, parent=door_pivot, col=col)

    # Clear architectural glass pane + subtle Indochine slender brass vertical muntin divider
    add_box("DoorGlassPane", (inner_w - 0.004, 0.004, inner_h - 0.004), (dcx, 0, dcz), mat_glass, bevel=0.0003, parent=door_pivot, col=col)
    add_box("DoorBrassMuntinV", (0.005, 0.007, inner_h - 0.006), (dcx, 0.001, dcz), mat_brass, bevel=0.0005, parent=door_pivot, col=col)

    # Twin sculpted antique brass barrel hinges cleanly seated at the hinge axis (local x = 0)
    for hz in (body_z0 + 0.072, body_z1 - 0.072):
        add_cyl(f"HingePin_{hz:.2f}", 0.0052, 0.0052, 0.036, (0.002, 0.006, hz), mat_brass, segs=18, parent=door_pivot, col=col)
        add_cyl(f"HingeCapT_{hz:.2f}", 0.0062, 0.0038, 0.005, (0.002, 0.006, hz + 0.020), mat_brass, segs=16, parent=door_pivot, col=col)
        add_cyl(f"HingeCapB_{hz:.2f}", 0.0038, 0.0062, 0.005, (0.002, 0.006, hz - 0.020), mat_brass, segs=16, parent=door_pivot, col=col)

    # Sculpted antique brass vertical pull handle with stepped rosettes on handle stile (local x = -door_w + 0.018)
    hx = -door_w + stile_w / 2
    hy = door_t / 2
    handle_span = 0.132
    add_cyl("HandleBar", 0.0055, 0.0055, handle_span + 0.022, (hx, hy + 0.022, dcz), mat_brass, segs=20, parent=door_pivot, col=col)
    for sz in (-1, 1):
        zz = dcz + sz * (handle_span / 2)
        add_cyl(f"HandleRosette_{sz}", 0.011, 0.010, 0.004, (hx, hy + 0.002, zz), mat_brass, rot=(math.pi / 2, 0, 0), segs=20, parent=door_pivot, col=col)
        add_cyl(f"HandleStandoff_{sz}", 0.0042, 0.0042, 0.020, (hx, hy + 0.012, zz), mat_brass, rot=(math.pi / 2, 0, 0), segs=16, parent=door_pivot, col=col)
        add_cyl(f"HandleCap_{sz}", 0.0062, 0.0045, 0.005, (hx, hy + 0.022, dcz + sz * (handle_span / 2 + 0.013)), mat_brass, segs=16, parent=door_pivot, col=col)

    return col, door_pivot


def export_staging_glb(col, glb_path):
    """Exports ONLY the proposal collection to a compact staging WebP GLB (512px textures for countertop prop)."""
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    # Temporarily scale packed/loaded PBR textures to 512px for crisp, ultra-lightweight web GLB
    orig_sizes = []
    for img in bpy.data.images:
        if img.size[0] > 512 and img.filepath and not img.filepath.lower().endswith(".hdr"):
            orig_sizes.append((img, img.size[0], img.size[1]))
            img.scale(512, 512)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_image_format="WEBP",
        export_image_quality=80,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    # Reload full 2K textures from disk for the Cycles OptiX hero studio preview!
    for img, _, _ in orig_sizes:
        img.reload()
    print(f"[A01] Exported staging GLB -> {glb_path} ({os.path.getsize(glb_path) / 1024:.1f} KB)")


def render_old_glb_panel(out_png):
    clear_scene()
    st.configure_cycles_optix(samples=64, width=960, height=540)
    _, cam = st.create_studio_backdrop(subject_size=0.44)
    bpy.ops.import_scene.gltf(filepath=OLD_GLB)
    # Center imported old cabinet cleanly at (0, 0, 0) standing on Z=0
    imported = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    from mathutils import Vector
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for o in imported:
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            mins.x, mins.y, mins.z = min(mins.x, w.x), min(mins.y, w.y), min(mins.z, w.z)
            maxs.x, maxs.y, maxs.z = max(maxs.x, w.x), max(maxs.y, w.y), max(maxs.z, w.z)
    cx, cy = (mins.x + maxs.x) / 2, (mins.y + maxs.y) / 2
    for o in bpy.context.scene.objects:
        if o.parent is None and o.name not in ("StudioFloor", "StudioCam", "KeySoftbox", "FillSoftbox", "RimSoftbox"):
            o.location.x -= cx
            o.location.y -= cy
            o.location.z -= mins.z
    # Full-frame 3/4 view matching proposal camera (shows entire cabinet from base to top)
    st.aim_camera(cam, (0.0, 0.0, 0.22), azimuth_deg=32, elev_deg=19, dist=1.42, lens=58.0)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    p1 = os.path.join(OUT_DIR, "panel1_old.png")
    p2 = os.path.join(OUT_DIR, "panel2_front_closed.png")
    p3 = os.path.join(OUT_DIR, "panel3_front_open.png")
    p4 = os.path.join(OUT_DIR, "panel4_back_dining.png")

    print("[A01] Rendering Panel 1: Old current GLB baseline...")
    render_old_glb_panel(p1)

    print("[A01] Building new Indochine Vitrine Cabinet proposal...")
    clear_scene()
    st.configure_cycles_optix(samples=96, width=960, height=540)
    col, door_pivot = build_a01_cabinet()

    # Export staging GLB while door is closed (0 rad) — untouched in staging until user approves!
    export_staging_glb(col, os.path.join(OUT_DIR, "compact-cabinet.glb"))

    # Add studio backdrop & render 3 hero Cycles OptiX views of the new proposal
    _, cam = st.create_studio_backdrop(subject_size=0.44)

    print("[A01] Rendering Panel 2: New proposal — Front 3/4 (Closed)...")
    st.aim_camera(cam, (0.0, 0.0, 0.22), azimuth_deg=32, elev_deg=19, dist=1.42, lens=58.0)
    bpy.context.scene.render.filepath = p2
    bpy.ops.render.render(write_still=True)

    print("[A01] Rendering Panel 3: New proposal — Open Door (DoorPivot = -1.20 rad / -69 deg)...")
    # In Blender Z-up, glTF rotation.y = -1.35 corresponds to Blender rotation_euler.z = -1.35!
    door_pivot.rotation_euler = (0.0, 0.0, -1.20)
    st.aim_camera(cam, (-0.01, 0.05, 0.22), azimuth_deg=-26, elev_deg=20, dist=1.48, lens=56.0)
    bpy.context.scene.render.filepath = p3
    bpy.ops.render.render(write_still=True)

    print("[A01] Rendering Panel 4: New proposal — Back (Dining Room View) & Marble/Brass Detail...")
    door_pivot.rotation_euler = (0.0, 0.0, 0.0)
    st.aim_camera(cam, (0.0, 0.0, 0.22), azimuth_deg=214, elev_deg=22, dist=1.40, lens=58.0)
    bpy.context.scene.render.filepath = p4
    bpy.ops.render.render(write_still=True)

    st.compose_quad_sheet(
        [p1, p2, p3, p4],
        [
            "1. HIỆN TẠI (Bản cũ 12.6 KB)",
            "2. ĐỀ XUẤT MỚI — Mặt bếp (Đóng cửa)",
            "3. ĐỀ XUẤT MỚI — Mở cửa (DoorPivot thật)",
            "4. ĐỀ XUẤT MỚI — Mặt sau (Phía phòng ăn)",
        ],
        ARTIFACT_IMG,
        header_title="SOLAVITA ASSET AUDIT  |  A01 · sim_cabinet (0.40 × 0.36 × 0.44 m)  |  Cycles OptiX Studio Review",
    )


if __name__ == "__main__":
    main()
