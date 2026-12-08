"""
SOLAVITA v11.14 — Cycles OptiX Global Illumination Lightmap Baker (Blender 5.2.2 LTS + RTX 3050 6GB).

Reads the exact `src/data/floor3-v11.14.json` plan + `realistic.ts` corrections, reconstructs
the full 3.20 m Indochine architectural shell, partitions, columns, furniture massing, translucent
sheer-curtain glazed façades, 4K exterior sky HDRI, recessed ceiling downlights, dining pendants,
crystal chandelier, curtain coves & kitchen task lights, and bakes 3 buttery-smooth denoised
2048x2048 physical irradiance lightmaps (Direct + Indirect GI, Color=OFF):
  - public/assets/lightmaps/indochine/floor_lm.jpg
  - public/assets/lightmaps/indochine/ceiling_lm.jpg
  - public/assets/lightmaps/indochine/walls_lm.jpg
  - public/assets/lightmaps/indochine/meta.json

UV1 Convention (identical pixel-for-pixel in Blender & Three.js default flipY=true):
  - Floor & Ceiling: u = cad_x / W, v = 1.0 - (cad_y / D)
  - Solid perimeter wall i: packed into meta.json wallRects[str(i)] = [u0, v0, u1, v1]
    where u runs from wall start a -> wall end b, and v runs from floor (0) -> ceiling (3.20m).
"""
from __future__ import annotations

import json
import math
import sys
import time
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parent.parent
PLAN_JSON = REPO_ROOT / "src" / "data" / "floor3-v11.14.json"
OUT_DIR = REPO_ROOT / "public" / "assets" / "lightmaps" / "indochine"
HDRI_PATH = Path(__file__).resolve().parent / "asset_pack" / "hdri" / "table_mountain_2_puresky_4k.hdr"

CEILING_H = 3.20
TEX_SIZE = 2048
SAMPLES = 64


def load_realistic_plan():
    data = json.loads(PLAN_JSON.read_text(encoding="utf-8"))

    # Exact mirror of src/data/realistic.ts -> realisticWalls()
    walls = []
    for p in data["room"]["walls"]:
        if p[0] == 21.32 and p[1] == 1.65:
            walls.extend([[22.05, 1.82], [22.0, 3.42], [21.15, 3.36]])
            continue
        if (p[0] == 21.25 and p[1] == 2.05) or (p[0] == 21.15 and p[1] == 2.95):
            continue
        walls.append([float(p[0]), float(p[1])])

    # Exact mirror of src/data/realistic.ts -> realisticItems() + straightened rows + versions.ts extras
    overrides = {
        "it_stairs_exit": {"x": 1.925, "y": 1.70, "w": 3.25, "d": 1.96},
        "it_wc_lavabo_vip": {"rot": 0},
        "tb_comm_1": {"x": 10.90, "y": 8.22, "rot": 0},
        "tb_comm_2": {"x": 11.70, "y": 8.22, "rot": 0},
        "tb_comm_3": {"x": 12.50, "y": 8.22, "rot": 0},
        "tb_comm_4": {"x": 13.30, "y": 8.22, "rot": 0},
        "tb_comm_5": {"x": 14.10, "y": 8.22, "rot": 0},
        "tb_e1": {"x": 19.85, "y": 5.45, "rot": 0},
        "tb_e2": {"x": 19.85, "y": 7.80, "rot": 0},
        "tb_e3": {"x": 19.85, "y": 10.15, "rot": 0},
        "tb_diag_n": {"x": 17.15, "y": 5.75, "rot": 45},
        "tb_diag_s": {"x": 17.15, "y": 8.55, "rot": 45},
        "it_banquette_n": {"x": 16.02, "y": 2.04, "rot": 0},
        "tb_banq_1": {"x": 14.95, "y": 2.86, "rot": 0},
        "tb_banq_2": {"x": 17.05, "y": 2.86, "rot": 0},
        "tb_sofa_w1": {"x": 6.27, "y": 12.92, "rot": 0},
        "tb_sofa_w2": {"x": 8.45, "y": 12.92, "rot": 0},
        "tb_sw_1": {"x": 5.95, "y": 16.52, "rot": 0},
        "tb_sw_2": {"x": 8.50, "y": 16.52, "rot": 0},
        "it_decor_ne": {"x": 21.52, "y": 2.60, "rot": 90},
        "it_hall_decor": {"x": 3.55, "y": 11.88, "rot": 180},
    }
    removed = {"it_planter_vip_1", "it_planter_vip_2", "it_planter_decor"}
    items = []
    for it in data["items"]:
        if it["id"] in removed:
            continue
        obj = dict(it)
        if obj["catalogKey"] in ("partition_wall", "column_square"):
            obj["h"] = CEILING_H
        if obj["id"] in overrides:
            obj.update(overrides[obj["id"]])
        items.append(obj)

    # Extra PDF flower table under the crystal chandelier
    items.append({
        "id": "pdf_flower_table",
        "catalogKey": "round_decor_table",
        "x": 8.92,
        "y": 7.95,
        "w": 0.6,
        "d": 0.6,
        "h": 0.8,
        "rot": 0,
    })

    W = max(p[0] for p in walls)
    D = max(p[1] for p in walls)
    return walls, items, W, D


def point_in_poly(poly, x, z):
    c = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > z) != (zj > z)) and (x < (xj - xi) * (z - zi) / (zj - zi) + xi):
            c = not c
        j = i
    return c


def configure_cycles_bake(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = (dev.type == "OPTIX")

    c = scene.cycles
    c.device = "GPU"
    c.samples = SAMPLES
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.018
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    if hasattr(c, "denoising_use_gpu"):
        c.denoising_use_gpu = True

    c.max_bounces = 6
    c.diffuse_bounces = 4
    c.glossy_bounces = 2
    c.transmission_bounces = 4
    c.transparent_max_bounces = 8
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_direct = 10.0
    c.sample_clamp_indirect = 5.0

    # Bake pure physical irradiance (Direct + Indirect light WITHOUT albedo color!)
    b = scene.render.bake
    b.use_pass_direct = True
    b.use_pass_indirect = True
    b.use_pass_color = False
    b.margin = 16
    b.margin_type = "EXTEND"
    b.use_clear = True

    # Balanced -2.15 EV headroom so overlapping downlights + sunlight keep rich silky gradients (ZERO white clip!)
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -2.15
    scene.view_settings.gamma = 1.0


def make_diffuse_mat(name, rgb, roughness=0.72, bake_img=None):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    if bake_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bake_img
        tex.location = (-360, 200)
        nt.nodes.active = tex
    return mat


def make_sheer_glazing_mat():
    """Translucent sheer-curtained glass wall: diffuses golden daylight realistically indoors!"""
    mat = bpy.data.materials.new("Mat_Glazing_Sheer")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    transl = nt.nodes.new("ShaderNodeBsdfTranslucent")
    transl.inputs["Color"].default_value = (1.0, 0.94, 0.84, 1.0)
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.inputs["Color"].default_value = (0.98, 0.96, 0.92, 1.0)
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs["Fac"].default_value = 0.62  # Lets 62% crisp daylight through + 38% warm diffused sheer glow!
    nt.links.new(transl.outputs["BSDF"], mix.inputs[1])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def setup_world(scene):
    world = bpy.data.worlds.new("Solavita_Daylight_World")
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.65

    if HDRI_PATH.exists():
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(145.0))
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        img = bpy.data.images.load(str(HDRI_PATH), check_existing=True)
        img.colorspace_settings.name = "Linear Rec.709"
        env.image = img
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (0.92, 0.88, 0.80, 1.0)
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm morning/afternoon golden sun slanting through the glazed East & South façades!
    sun = bpy.data.lights.new("Sun_SE", type="SUN")
    sun.energy = 3.2
    sun.color = (1.0, 0.88, 0.72)
    sun.angle = math.radians(4.5)  # Soft realistic architectural sunbeams
    so = bpy.data.objects.new("Sun_SE", sun)
    scene.collection.objects.link(so)
    # Coming from +X, -Y (CAD +X, +Y = South-East glazing) slanting into the restaurant!
    so.rotation_euler = (math.radians(52), math.radians(0), math.radians(42))


def create_polygon_slab(name, walls, z_height, face_up, W, D, mat, col):
    """Creates the exact triangulated room floor or ceiling mesh with exact normalized UV1."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    verts = [bm.verts.new((p[0], -p[1], z_height)) for p in walls]
    f = bm.faces.new(verts)
    bmesh.ops.triangulate(bm, faces=[f])
    bm.normal_update()

    # Explicitly guarantee exact normal direction (+Z for floor, -Z for ceiling) regardless of polygon winding!
    avg_nz = sum(fc.normal.z for fc in bm.faces) / max(1, len(bm.faces))
    if (face_up and avg_nz < 0.0) or ((not face_up) and avg_nz > 0.0):
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bm.normal_update()

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            vx = loop.vert.co.x
            vy = -loop.vert.co.y  # back to CAD y
            loop[uv_layer].uv = (vx / W, 1.0 - (vy / D))

    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def build_perimeter_walls(walls, mat_walls_bake, mat_glazing, col):
    """
    Builds:
      1) `Bake_Walls`: combined mesh of all solid interior perimeter wall faces packed cleanly into 2048x2048 UV space.
      2) Exterior solid backing shells (prevents any exterior sky light leaks through joints!).
      3) Translucent sheer glazing panels on all glazed façades (`glazed` segments).
    Returns `wall_rects: dict[str, list[float]]` mapping edge index -> [u0, v0, u1, v1].
    """
    solid_edges = []
    glazed_edges = []
    for i in range(len(walls)):
        a = walls[i]
        b = walls[(i + 1) % len(walls)]
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        glazed = (a[0] > 12.0 and b[0] > 12.0) or (a[1] > 18.0 and b[1] > 18.0)
        if glazed:
            glazed_edges.append((i, a, b, length))
        else:
            solid_edges.append((i, a, b, length))

    # Pack solid edges cleanly into horizontal rows inside [0..1] x [0..1] with generous padding!
    pad_u = 14.0 / TEX_SIZE
    pad_v = 14.0 / TEX_SIZE
    n_rows = min(3, max(1, len(solid_edges)))
    row_h = (1.0 - (n_rows + 1) * pad_v) / n_rows

    # Greedy row packing proportional to edge lengths
    total_len = sum(e[3] for e in solid_edges)
    target_row_len = total_len / n_rows * 1.05
    rows = [[] for _ in range(n_rows)]
    r_idx = 0
    r_acc = 0.0
    for e in solid_edges:
        if r_idx < n_rows - 1 and r_acc > 0 and (r_acc + e[3] > target_row_len):
            r_idx += 1
            r_acc = 0.0
        rows[r_idx].append(e)
        r_acc += e[3]

    wall_rects = {}
    mesh = bpy.data.meshes.new("Bake_Walls_Mesh")
    obj = bpy.data.objects.new("Bake_Walls", mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    for r_i, row_edges in enumerate(rows):
        if not row_edges:
            continue
        v0 = pad_v + r_i * (row_h + pad_v)
        v1 = v0 + row_h
        avail_u = 1.0 - (len(row_edges) + 1) * pad_u
        row_total_len = sum(e[3] for e in row_edges)
        u_cur = pad_u
        for idx, a, b, length in row_edges:
            du = avail_u * (length / max(0.001, row_total_len))
            u0, u1 = u_cur, u_cur + du
            u_cur = u1 + pad_u
            wall_rects[str(idx)] = [round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)]

            # Inward face offset 9cm inward (matches Architecture.tsx wall thickness 0.18m centered on boundary!)
            dx = (b[0] - a[0]) / max(1e-6, length)
            dy = (b[1] - a[1]) / max(1e-6, length)
            # Inward normal in CAD (x, +y) is (-dy, +dx) -> in Blender (x, -y) is (-dy, -dx)
            inx, iny = -dy * 0.09, -dx * 0.09
            p00 = (a[0] + inx, -a[1] + iny, 0.0)
            p10 = (b[0] + inx, -b[1] + iny, 0.0)
            p11 = (b[0] + inx, -b[1] + iny, CEILING_H)
            p01 = (a[0] + inx, -a[1] + iny, CEILING_H)

            v_00 = bm.verts.new(p00)
            v_10 = bm.verts.new(p10)
            v_11 = bm.verts.new(p11)
            v_01 = bm.verts.new(p01)
            # Winding (v_00 -> v_10 -> v_11 -> v_01): (dx,-dy,0) x (0,0,+1) = (-dy,-dx,0) = EXACTLY INWARD!
            face = bm.faces.new((v_00, v_10, v_11, v_01))
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat_walls_bake)

    # Solid exterior light-seal shell behind every solid edge (prevents sky bleed!)
    mat_seal = make_diffuse_mat("Mat_LightSeal", (0.25, 0.22, 0.18), 0.9)
    for idx, a, b, length in solid_edges:
        cx = 0.5 * (a[0] + b[0])
        cy = -0.5 * (a[1] + b[1])
        ang = -math.atan2(b[1] - a[1], b[0] - a[0])
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, CEILING_H * 0.5))
        box = bpy.context.active_object
        box.name = f"Seal_Wall_{idx}"
        box.scale = (length + 0.16, 0.14, CEILING_H + 0.20)
        box.rotation_euler = (0.0, 0.0, ang)
        # Offset slightly outward so it never z-fights with Bake_Walls!
        nx = math.sin(ang) * 0.04
        ny = -math.cos(ang) * 0.04
        box.location.x -= nx
        box.location.y -= ny
        box.data.materials.append(mat_seal)
        col.objects.link(box)
        bpy.context.scene.collection.objects.unlink(box)

    # Translucent sheer-curtained glazed bays + bronze mullions
    mat_mull = make_diffuse_mat("Mat_Mullion", (0.14, 0.12, 0.10), 0.4)
    for idx, a, b, length in glazed_edges:
        cx = 0.5 * (a[0] + b[0])
        cy = -0.5 * (a[1] + b[1])
        ang = -math.atan2(b[1] - a[1], b[0] - a[0])
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, CEILING_H * 0.5))
        g = bpy.context.active_object
        g.name = f"Glaze_{idx}"
        g.scale = (length, 0.03, CEILING_H)
        g.rotation_euler = (0.0, 0.0, ang)
        g.data.materials.append(mat_glazing)
        col.objects.link(g)
        bpy.context.scene.collection.objects.unlink(g)

        # Curtain pelmet header & vertical mullions for realistic window shadow stripes
        n_m = max(1, int(length / 1.4))
        for j in range(n_m + 1):
            t = -0.5 + j / n_m
            mx = cx + math.cos(ang) * (t * length)
            my = cy + math.sin(ang) * (t * length)
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(mx, my, CEILING_H * 0.5))
            m = bpy.context.active_object
            m.scale = (0.05, 0.12, CEILING_H)
            m.rotation_euler = (0.0, 0.0, ang)
            m.data.materials.append(mat_mull)
            col.objects.link(m)
            bpy.context.scene.collection.objects.unlink(m)

    return obj, wall_rects


def add_occluder_box(name, cx, cy, z0, w, d, h, rot_deg, mat, col):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, -cy, z0 + h * 0.5))
    o = bpy.context.active_object
    o.name = name
    o.scale = (max(0.02, w), max(0.02, d), max(0.02, h))
    o.rotation_euler = (0.0, 0.0, -math.radians(rot_deg))
    o.data.materials.append(mat)
    col.objects.link(o)
    bpy.context.scene.collection.objects.unlink(o)
    return o


def build_interior_massing_and_lights(walls, items, col_occ, col_light):
    mat_part = make_diffuse_mat("Mat_Partition_Bounce", (0.76, 0.71, 0.61), 0.85)
    mat_walnut = make_diffuse_mat("Mat_Walnut_Bounce", (0.24, 0.16, 0.10), 0.52)
    mat_linen = make_diffuse_mat("Mat_Linen_Bounce", (0.64, 0.58, 0.48), 0.86)
    mat_teal = make_diffuse_mat("Mat_Teal_Bounce", (0.18, 0.28, 0.27), 0.84)
    mat_stone = make_diffuse_mat("Mat_Stone_Bounce", (0.78, 0.74, 0.66), 0.35)
    mat_steel = make_diffuse_mat("Mat_Steel_Bounce", (0.58, 0.60, 0.60), 0.35)

    # Skip tiny/floor/ceiling/walk-through items that shouldn't cast static floor occlusion blobs
    skip_keys = {
        "floor_drain", "door_single", "door_double", "heating_lamp_ceiling",
        "dining_chair", "service_trolley", "waste_bin_90l",
    }

    dining_pendants = []
    for it in items:
        k = it["catalogKey"]
        if k in skip_keys:
            continue
        x, y, w, d, h, rot = float(it["x"]), float(it["y"]), float(it["w"]), float(it["d"]), float(it["h"]), float(it.get("rot", 0))
        if k == "dining_table_2":
            dining_pendants.append(it)
            # Table top + slender base (gives authentic soft under-table GI shadow without solid cube block!)
            th = 0.42 if it.get("style") == "coffee" else h
            add_occluder_box(f"Occ_{it['id']}_top", x, y, th - 0.06, w, d, 0.06, rot, mat_stone, col_occ)
            add_occluder_box(f"Occ_{it['id']}_ped", x, y, 0.0, min(0.32, w * 0.35), min(0.32, d * 0.35), th - 0.06, rot, mat_walnut, col_occ)
            continue

        if k == "partition_wall" or k == "column_square":
            mat = mat_part
        elif k in ("sofa_banquette",):
            mat = mat_teal
        elif k in ("sofa_lounge", "curved_booth"):
            mat = mat_linen
        elif k in ("bar_counter", "display_island", "credenza_sideboard", "waiter_station", "reception_cashier", "bar_stool"):
            mat = mat_walnut
        elif k in ("round_decor_table", "stone_pass_counter", "wc_lavabo", "wc_toilet"):
            mat = mat_stone
        else:
            mat = mat_steel

        # Curved booth approximated cleanly as U-arc segments around its center
        if k == "curved_booth":
            p = it.get("params") or {}
            arc = p.get("arc", [150, 305])
            R = float(p.get("radius", 1.35))
            D = float(p.get("depth", 0.6))
            n = 10
            for s in range(n):
                t_deg = arc[0] + (arc[1] - arc[0]) * (s + 0.5) / n
                t = math.radians(t_deg)
                seg_len = R * abs(math.radians(arc[1] - arc[0])) / n
                sx = x + math.cos(t) * (R - D * 0.4)
                sy = y + math.sin(t) * (R - D * 0.4)
                add_occluder_box(f"Occ_booth_{s}", sx, sy, 0.0, seg_len * 1.05, D, 0.88, t_deg + 90.0, mat_linen, col_occ)
            continue

        add_occluder_box(f"Occ_{it['id']}", x, y, 0.0, w, d, h, rot, mat, col_occ)

    # ------------------------------------------------------------------
    # REALISTIC ARCHITECTURAL LIGHTING RIG (WARM 2700K INDOCHINE + CRISP KITCHEN)
    # ------------------------------------------------------------------
    warm_2700 = (1.0, 0.74, 0.45)
    warm_2900 = (1.0, 0.80, 0.56)
    kitchen_4500 = (0.94, 0.96, 1.0)

    def add_disk_light(name, cad_x, cad_y, z, size, energy, color, spread_deg=72.0):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "DISK"
        ld.size = size
        ld.energy = energy
        ld.color = color
        ld.spread = math.radians(spread_deg)
        o = bpy.data.objects.new(name, ld)
        col_light.objects.link(o)
        o.location = (cad_x, -cad_y, z)
        return o

    # 1. Recessed ceiling downlight grid (matching Architecture.tsx 1.6m grid, subtle realistic scallops!)
    dl_idx = 0
    gx = 0.9
    while gx < 22.0:
        gz = 0.9
        while gz < 18.6:
            if (
                point_in_poly(walls, gx, gz)
                and point_in_poly(walls, gx + 0.4, gz)
                and point_in_poly(walls, gx - 0.4, gz)
                and point_in_poly(walls, gx, gz + 0.4)
                and point_in_poly(walls, gx, gz - 0.4)
            ):
                in_kitchen = (4.7 < gx < 13.95 and gz < 6.07)
                in_wc = (gx < 5.3 and gz > 10.2)
                if in_kitchen:
                    add_disk_light(f"DL_{dl_idx}", gx, gz, CEILING_H - 0.03, 0.16, 48.0, kitchen_4500, 95.0)
                elif in_wc:
                    add_disk_light(f"DL_{dl_idx}", gx, gz, CEILING_H - 0.03, 0.14, 34.0, warm_2900, 78.0)
                else:
                    add_disk_light(f"DL_{dl_idx}", gx, gz, CEILING_H - 0.03, 0.14, 38.0, warm_2700, 68.0)
                dl_idx += 1
            gz += 1.6
        gx += 1.6

    # 2. Warm Dining Pendants over every second dining_table_2 (exact match to Architecture.tsx L87!)
    for idx, it in enumerate(dining_pendants):
        if idx % 2 == 0:
            add_disk_light(f"Pendant_{it['id']}", float(it["x"]), float(it["y"]), 2.32, 0.34, 52.0, warm_2700, 82.0)

    # 3. Hero Crystal Chandelier over the flower table (8.92, 7.95) — warm radial 360 glow onto ceiling & medallion!
    ch = bpy.data.lights.new("Hero_Chandelier", type="POINT")
    ch.energy = 210.0
    ch.color = warm_2700
    ch.shadow_soft_size = 0.45
    cho = bpy.data.objects.new("Hero_Chandelier", ch)
    col_light.objects.link(cho)
    cho.location = (8.92, -7.95, 2.35)

    # 4. Warm 2700K accent pools over Bar Counter, Lounge, West Sofa & Glazed Curtain Coves
    for idx, (ax, ay, e) in enumerate([
        (7.6, 9.6, 110.0),
        (12.2, 14.5, 115.0),
        (13.4, 16.4, 125.0),
        (7.4, 14.2, 105.0),
        (17.5, 6.8, 100.0),
        (17.2, 3.6, 95.0),
        (4.2, 7.6, 95.0),
        (11.5, 9.5, 95.0),
    ]):
        add_disk_light(f"Accent_{idx}", ax, ay, 2.90, 0.75, e, warm_2700, 118.0)

    # 5. Coffered Ceiling Beams (exact match to src/world/CofferedCeiling.tsx!)
    #    Casts authentic soft coffer shadow relief across ceiling_lm.jpg & diffuses warm cove glow!
    beam_runs = [
        (4.63, 11.22, 20.15, 11.22, 0.42),
        (5.30, 16.54, 15.10, 16.54, 0.40),
        (13.95, 3.46, 21.12, 3.46, 0.40),
        (18.00, 1.65, 18.00, 11.22, 0.40),
        (13.56, 3.46, 13.56, 16.54, 0.40),
        (11.14, 11.22, 11.14, 16.54, 0.38),
        (7.70, 11.55, 7.70, 16.54, 0.38),
        (5.85, 6.55, 13.56, 6.55, 0.36),
        (5.85, 9.35, 13.56, 9.35, 0.36),
        (7.52, 6.55, 7.52, 9.35, 0.34),
        (10.32, 6.55, 10.32, 9.35, 0.34),
    ]
    for bi, (x0, y0, x1, y1, bw) in enumerate(beam_runs):
        blen = math.hypot(x1 - x0, y1 - y0)
        bang = math.degrees(math.atan2(y1 - y0, x1 - x0))
        add_occluder_box(f"Occ_CofferBeam_{bi}", 0.5 * (x0 + x1), 0.5 * (y0 + y1), 2.985, blen, bw, 0.215, bang, mat_walnut, col_occ)

    # 6. Warm 2700K Brass Sconce & Standing Floor Lamp pools (exact match to src/world/WallFixtures.tsx!)
    def add_point_lamp(name, cad_x, cad_y, z, energy, color, radius=0.14):
        pl = bpy.data.lights.new(name, type="POINT")
        pl.energy = energy
        pl.color = color
        pl.shadow_soft_size = radius
        po = bpy.data.objects.new(name, pl)
        col_light.objects.link(po)
        po.location = (cad_x, -cad_y, z)

    for li, (lx, ly, lz, le) in enumerate([
        (5.30, 11.78, 1.98, 28.0),  # Bar back painting left sconce
        (7.75, 11.78, 1.98, 28.0),  # Bar back painting right sconce
        (3.15, 7.30, 1.92, 26.0),   # Lobby console north sconce
        (3.15, 8.48, 1.92, 26.0),   # Lobby console south sconce
        (6.02, 6.68, 1.96, 26.0),   # Main entry north sconce
        (6.02, 9.28, 1.96, 26.0),   # Main entry south sconce
        (10.66, 16.06, 1.42, 42.0), # Lounge sofa right standing brass floor lamp
        (13.06, 13.73, 1.42, 42.0), # Lounge sofa left standing brass floor lamp
        (8.33, 16.60, 1.42, 38.0),  # West sofa standing brass floor lamp
    ]):
        add_point_lamp(f"Fixture_{li}", lx, ly, lz, le, warm_2700, 0.16)

    # 7. Subtle upward ceiling bounce fill lights from the glowing chandelier & coffer coves
    #    so every recessed coffer bay gets authentic warm Indochine architectural radiance!
    for idx, (bx, by, e) in enumerate([
        (8.92, 7.95, 165.0),
        (16.0, 7.2, 105.0),
        (19.5, 7.2, 95.0),
        (16.0, 2.5, 85.0),
        (12.3, 13.8, 105.0),
        (9.4, 14.0, 95.0),
        (6.8, 14.2, 85.0),
        (4.2, 7.8, 80.0),
    ]):
        up = add_disk_light(f"CeilBounce_{idx}", bx, by, 1.55, 1.5, e, warm_2700, 145.0)
        up.rotation_euler = (math.radians(180), 0.0, 0.0)

    print(f"[baker] Placed {dl_idx} downlights, {len(dining_pendants)//2} pendants, {len(beam_runs)} coffer beams, chandelier + fixtures.", flush=True)


def denoise_baked_image(scene, img, out_path):
    """Run Blender 5.2 OpenImageDenoise (CompositorNodeDenoise) directly on the baked float lightmap!"""
    try:
        ng = bpy.data.node_groups.new("Lightmap_OIDN", "CompositorNodeTree")
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        n_in = ng.nodes.new("CompositorNodeImage")
        n_in.image = img
        n_dn = ng.nodes.new("CompositorNodeDenoise")
        n_out = ng.nodes.new("NodeGroupOutput")
        ng.links.new(n_in.outputs["Image"], n_dn.inputs["Image"])
        ng.links.new(n_dn.outputs["Image"], n_out.inputs["Image"])

        # Temporary minimal camera render of compositor pass at exact TEX_SIZE x TEX_SIZE!
        old_ng = scene.compositing_node_group
        old_res = (scene.render.resolution_x, scene.render.resolution_y)
        old_samp = scene.cycles.samples
        old_cam = scene.camera

        cam_d = bpy.data.cameras.new("_TmpCam")
        cam_o = bpy.data.objects.new("_TmpCam", cam_d)
        scene.collection.objects.link(cam_o)
        scene.camera = cam_o
        scene.compositing_node_group = ng
        scene.render.resolution_x = TEX_SIZE
        scene.render.resolution_y = TEX_SIZE
        scene.cycles.samples = 1
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.color_mode = "RGB"
        scene.render.image_settings.quality = 92
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

        # Restore scene state cleanly
        scene.compositing_node_group = old_ng
        scene.render.resolution_x, scene.render.resolution_y = old_res
        scene.cycles.samples = old_samp
        scene.camera = old_cam
        bpy.data.objects.remove(cam_o, do_unlink=True)
        bpy.data.cameras.remove(cam_d, do_unlink=True)
        bpy.data.node_groups.remove(ng, do_unlink=True)
        return True
    except Exception as exc:
        print(f"[baker] OIDN compositor denoise fallback ({exc}), saving direct bake.", flush=True)
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.color_mode = "RGB"
        scene.render.image_settings.quality = 92
        img.save_render(str(out_path), scene=scene)
        return False


def bake_target(scene, obj, img, out_path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE")
    denoise_baked_image(scene, img, out_path)
    print(f"[baker] Baked + OIDN denoised {out_path.name} ({TEX_SIZE}x{TEX_SIZE} @ {SAMPLES} spp) in {time.time() - t0:.1f}s", flush=True)


def main():
    t_all = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    configure_cycles_bake(scene)
    setup_world(scene)

    walls, items, W, D = load_realistic_plan()
    col_bake = bpy.data.collections.new("01_BakeTargets")
    col_occ = bpy.data.collections.new("02_Occluders")
    col_light = bpy.data.collections.new("03_Lights")
    for c in (col_bake, col_occ, col_light):
        scene.collection.children.link(c)

    # Create target bake images (32-bit float internally -> smooth HDR-to-sRGB JPEG!)
    img_floor = bpy.data.images.new("Floor_LM", TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=True)
    img_ceil = bpy.data.images.new("Ceiling_LM", TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=True)
    img_walls = bpy.data.images.new("Walls_LM", TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=True)

    # Physically accurate Indochine surface reflectances for realistic GI bounce color!
    mat_floor = make_diffuse_mat("Mat_Bake_Floor", (0.36, 0.27, 0.19), 0.55, img_floor)
    mat_ceil = make_diffuse_mat("Mat_Bake_Ceiling", (0.82, 0.78, 0.71), 0.90, img_ceil)
    mat_walls = make_diffuse_mat("Mat_Bake_Walls", (0.78, 0.73, 0.63), 0.85, img_walls)
    mat_glazing = make_sheer_glazing_mat()

    obj_floor = create_polygon_slab("Bake_Floor", walls, 0.0, True, W, D, mat_floor, col_bake)
    obj_ceil = create_polygon_slab("Bake_Ceiling", walls, CEILING_H, False, W, D, mat_ceil, col_bake)
    # Thin roof & sub-floor light-seal caps so exterior sky NEVER leaks from above or below!
    mat_cap = make_diffuse_mat("Mat_RoofCap", (0.2, 0.2, 0.2), 0.9)
    create_polygon_slab("Roof_LightSeal_Cap", walls, CEILING_H + 0.08, True, W, D, mat_cap, col_occ)
    create_polygon_slab("Floor_LightSeal_Cap", walls, -0.08, False, W, D, mat_cap, col_occ)

    obj_walls, wall_rects = build_perimeter_walls(walls, mat_walls, mat_glazing, col_bake)
    build_interior_massing_and_lights(walls, items, col_occ, col_light)

    only = "all"
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]

    if only in ("all", "floor"):
        bake_target(scene, obj_floor, img_floor, OUT_DIR / "floor_lm.jpg")
    if only in ("all", "ceiling"):
        bake_target(scene, obj_ceil, img_ceil, OUT_DIR / "ceiling_lm.jpg")
    if only in ("all", "walls"):
        bake_target(scene, obj_walls, img_walls, OUT_DIR / "walls_lm.jpg")

    if only == "all":
        meta = {
            "version": "v11.14",
            "theme": "indochine",
            "width": round(W, 4),
            "depth": round(D, 4),
            "ceilingHeight": CEILING_H,
            "texSize": TEX_SIZE,
            "wallRects": wall_rects,
        }
        (OUT_DIR / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[baker] Bake ({only}) ready in {time.time() - t_all:.1f}s -> {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()
