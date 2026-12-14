"""
Shared High-Craft SOLAVITA Indochine Geometry & Material Kit for Blender 5.2 Cycles OptiX.
Provides reusable, zero-seam marble slabs, vertical-grain walnut, lush velvet/linen upholstery,
sculpted pillows, rattan cane inlays, ceramics, and export helpers.
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

STUDIO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if STUDIO_DIR not in sys.path:
    sys.path.insert(0, STUDIO_DIR)
import asset_studio as st
PROP_DIR = os.path.dirname(os.path.abspath(__file__))
if PROP_DIR not in sys.path:
    sys.path.insert(0, PROP_DIR)
import build_b01_dining_table as b01


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_pbr_velvet(name, tint, rough=0.82, sheen=0.72, sheen_tint=0.45, uv_scale=3.2):
    """Lush Indochine velvet / boucle upholstery using cached wool_boucle 2K normal/rough maps."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.42
    if "Sheen Tint" in bsdf.inputs:
        bsdf.inputs["Sheen Tint"].default_value = (
            min(1.0, tint[0] * 1.45 + 0.12),
            min(1.0, tint[1] * 1.45 + 0.12),
            min(1.0, tint[2] * 1.45 + 0.12),
            1.0,
        )

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    # Solid lush Indochine velvet/silk color + micro-weave normal map (no tartan plaid diffuse!)
    tex_dir = os.path.join(st.TEX_ROOT, "wool_boucle")
    nor_p = os.path.join(tex_dir, "nor_gl.png")
    if os.path.exists(nor_p):
        img_n = bpy.data.images.load(nor_p, check_existing=True)
        img_n.colorspace_settings.name = "Non-Color"
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = img_n
        nt.links.new(mapping.outputs["Vector"], tex_n.inputs["Vector"])
        nrm = nt.nodes.new("ShaderNodeNormalMap")
        nrm.inputs["Strength"].default_value = 0.24
        nt.links.new(tex_n.outputs["Color"], nrm.inputs["Color"])
        nt.links.new(nrm.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_indochine_materials():
    """Unified SOLAVITA Indochine Heritage material library (2K CC0 PBR)."""
    m = b01.create_materials()
    # Rich espresso smoked walnut (consistent with B01, B03, B04, B05)
    m["walnut"] = st.build_pbr_tex_material(
        "Indo_Walnut_Espresso", "smoked_walnut_veneer",
        tint=(0.26, 0.17, 0.11), rough_scale=0.80, normal_strength=0.42,
        clearcoat=0.34, clearcoat_rough=0.20, uv_scale=1.1
    )
    m["walnut_warm"] = st.build_pbr_tex_material(
        "Indo_Walnut_Warm", "natural_walnut_veneer",
        tint=(0.36, 0.24, 0.15), rough_scale=0.82, normal_strength=0.38,
        clearcoat=0.30, clearcoat_rough=0.22, uv_scale=1.1
    )
    # Seamless Calacatta cream marble (uv_scale=1.0, geometry maps inside single tile [0.03..0.22]!)
    m["marble"] = st.build_pbr_tex_material(
        "Indo_Marble_Calacatta", "marble_01",
        tint=(0.96, 0.92, 0.86), rough_scale=0.52, normal_strength=0.12,
        clearcoat=0.62, clearcoat_rough=0.06, uv_scale=1.0
    )
    m["marble_dark"] = st.build_pbr_tex_material(
        "Indo_Marble_Dark", "marble_01",
        tint=(0.30, 0.27, 0.24), rough_scale=0.48, normal_strength=0.14,
        clearcoat=0.68, clearcoat_rough=0.05, uv_scale=1.0
    )
    m["brass"] = st.build_metal_material("Indo_Antique_Brass", (0.80, 0.64, 0.34), metallic=0.94, roughness=0.24)
    m["bronze"] = st.build_metal_material("Indo_Dark_Bronze", (0.14, 0.11, 0.08), metallic=0.84, roughness=0.36)
    m["steel"] = st.build_metal_material("Indo_Brushed_Steel", (0.76, 0.77, 0.76), metallic=0.92, roughness=0.26)
    m["velvet_jade"] = build_pbr_velvet("Indo_Velvet_Jade", (0.12, 0.28, 0.22), rough=0.84, sheen=0.80, uv_scale=3.4)
    m["velvet_jade_dark"] = build_pbr_velvet("Indo_Velvet_Jade_Piping", (0.07, 0.19, 0.15), rough=0.80, sheen=0.65, uv_scale=3.6)
    m["linen_oat"] = b01.build_desat_linen("Indo_Linen_Oatmeal", (0.86, 0.80, 0.69), uv_scale=2.8)
    m["linen_sand"] = b01.build_desat_linen("Indo_Linen_Sand", (0.74, 0.66, 0.54), uv_scale=2.8)
    m["pillow_gold"] = build_pbr_velvet("Indo_Pillow_Gold", (0.68, 0.50, 0.24), rough=0.72, sheen=0.75, uv_scale=4.0)
    m["pillow_navy"] = build_pbr_velvet("Indo_Pillow_Navy", (0.11, 0.19, 0.30), rough=0.76, sheen=0.72, uv_scale=4.0)
    m["pillow_terracotta"] = build_pbr_velvet("Indo_Pillow_Terracotta", (0.52, 0.24, 0.16), rough=0.78, sheen=0.70, uv_scale=4.0)
    m["rattan"] = st.build_metal_material("Indo_Rattan_Cane", (0.66, 0.52, 0.32), metallic=0.0, roughness=0.66)
    m["rattan_back"] = st.build_metal_material("Indo_Rattan_Shadow", (0.16, 0.11, 0.07), metallic=0.0, roughness=0.85)
    m["porcelain_white"] = st.build_metal_material("Indo_Porcelain_White", (0.95, 0.94, 0.91), metallic=0.0, roughness=0.09, clearcoat=1.0)
    m["ceramic_cobalt"] = st.build_metal_material("Indo_Ceramic_Cobalt", (0.13, 0.23, 0.42), metallic=0.0, roughness=0.14, clearcoat=0.95)
    m["ceramic_celadon"] = st.build_metal_material("Indo_Ceramic_Celadon", (0.48, 0.59, 0.53), metallic=0.0, roughness=0.16, clearcoat=0.92)
    m["ceramic_satsuma"] = st.build_metal_material("Indo_Ceramic_Satsuma", (0.86, 0.78, 0.60), metallic=0.0, roughness=0.18, clearcoat=0.90)
    m["ceramic_lacquer"] = st.build_metal_material("Indo_Lacquer_Black", (0.06, 0.055, 0.05), metallic=0.0, roughness=0.10, clearcoat=1.0)
    m["patina_bronze"] = st.build_metal_material("Indo_Patina_Bronze", (0.24, 0.30, 0.24), metallic=0.78, roughness=0.40)
    m["leather_cognac"] = st.build_metal_material("Indo_Leather_Cognac", (0.30, 0.16, 0.09), metallic=0.0, roughness=0.44, clearcoat=0.24)
    m["led_warm"] = st.build_emissive_material("Indo_LED_2700K", (1.0, 0.83, 0.54), strength=5.2)
    m["glass_frosted"] = st.build_glass_material("Indo_Glass_Frosted", tint=(0.94, 0.95, 0.94), roughness=0.22, alpha=0.42)
    m["glass_clear"] = st.build_glass_material("Indo_Crystal_Glass", tint=(0.98, 0.99, 1.0), roughness=0.03, alpha=0.16)
    m["mirror"] = st.build_metal_material("Indo_Mirror", (0.94, 0.95, 0.95), metallic=0.98, roughness=0.02)
    m["screen_pos"] = st.build_emissive_material("Indo_POS_Screen", (0.26, 0.44, 0.40), strength=1.4)
    m["towel_ivory"] = build_pbr_velvet("Indo_Towel_Ivory", (0.90, 0.87, 0.80), rough=0.92, sheen=0.55, uv_scale=5.0)
    return m


def add_monolithic_marble_slab(name, w, d, h, corner_r, bevel_z, loc, mat, col):
    """Calacatta marble slab mapped strictly inside ONE single tile quadrant [0.03..0.22] -> ZERO grout seams!"""
    obj = b01.add_rounded_slab(name, w, d, h, corner_r=corner_r, bevel_z=bevel_z, loc=loc, mat=mat, col=col, uv_scale=1.0)
    uv = obj.data.uv_layers[0]
    inv_w = 0.18 / max(w, 0.01)
    inv_d = 0.18 / max(d, 0.01)
    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            v = obj.data.vertices[obj.data.loops[li].vertex_index].co
            uv.data[li].uv = (0.125 + v.x * inv_w, 0.125 + (v.y + v.z * 0.4) * inv_d)
    return obj


def add_wood_box(name, size, loc, mat, col, grain="V", bevel=0.0025, segs=2, rot=(0, 0, 0)):
    """Wood box with crisp bevels and intentional wood grain orientation ('V'=vertical, 'H'=horizontal along X)."""
    obj = b01.add_box(name, size, loc, mat, col, bevel=bevel, segs=segs, rot=rot)
    uv = obj.data.uv_layers[0]
    for poly in obj.data.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            v = obj.data.vertices[obj.data.loops[li].vertex_index].co
            if abs(n.z) > 0.7:
                uv.data[li].uv = ((v.x + loc[0]) * 1.1, (v.y + loc[1]) * 1.1)
            elif grain == "V":
                uv.data[li].uv = ((v.z + loc[2]) * 1.2, ((v.y if abs(n.x) > abs(n.y) else v.x) + loc[0]) * 1.2)
            else:
                uv.data[li].uv = (((v.y if abs(n.x) > abs(n.y) else v.x) + loc[0]) * 1.2, (v.z + loc[2]) * 1.2)
    return obj


def add_soft_cushion(name, w, d, h, loc, mat, col, rot=(0, 0, 0), crown=0.018, bulge=0.012, segs_x=18, segs_y=12, segs_z=6):
    """Sculpts a lush, organically crowned upholstery cushion with soft rounded edges & subtle center weight dimple."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # -1..+1
        # Superellipsoid-like smooth pillowing: rounds all corners smoothly while keeping flat rectangular footprint
        r2 = x * x + y * y + z * z
        # Smooth box-to-cushion rounding (p=4.5)
        p = 4.5
        s = (abs(x) ** p + abs(y) ** p + abs(z) ** p) ** (1.0 / p)
        if s > 1e-6:
            k = max(abs(x), abs(y), abs(z)) / s
            x, y, z = x * k, y * k, z * k
        # Gentle top/bottom crown + subtle side puff + very soft organic seat crease
        edge_xy = max(0.0, 1.0 - (x * x * 0.75 + y * y * 0.75))
        pz = z * (h * 0.5) + (crown * edge_xy if z > 0 else -crown * 0.35 * edge_xy)
        # Tiny natural fabric ripple along center
        ripple = 0.0022 * math.sin(x * math.pi * 2.0) * math.cos(y * math.pi) * edge_xy
        px = x * (w * 0.5) * (1.0 + bulge * (1.0 - z * z))
        py = y * (d * 0.5) * (1.0 + bulge * (1.0 - z * z))
        v.co = Vector((px, py, pz + ripple))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, loc, scale=1.6)
    return b01.link_obj(name, mesh, mat, loc=loc, rot=rot, col=col, smooth=True, weighted=False)


def add_pillow(name, w, h, thick, loc, mat, col, piping_mat=None, rot=(0, 0, 0)):
    """Sculpts a plump luxury scatter pillow with pinched corners, soft center crease & optional welted piping rim."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Map sphere onto a plump pinched square in X-Z plane, thickness along Y!
        sx = math.copysign(abs(x) ** 0.42, x)
        sz = math.copysign(abs(z) ** 0.42, z)
        edge = max(abs(sx), abs(sz))
        puff = max(0.06, 1.0 - (edge ** 2.6) * 0.90)
        # Subtle natural top softening without harsh notch
        chop = -0.015 * (1.0 - abs(sx)) if sz > 0.4 else 0.0
        px = sx * (w * 0.5)
        pz = (sz + chop) * (h * 0.5)
        py = y * (thick * 0.5) * puff
        v.co = Vector((px, py, pz))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, loc, scale=2.4)
    obj = b01.link_obj(name, mesh, mat, loc=loc, rot=rot, col=col, smooth=True, weighted=False)
    if piping_mat is not None:
        # Welted seam piping cord tracing the square perimeter
        pts = []
        hw, hh = w * 0.495, h * 0.495
        for i in range(44):
            a = 2.0 * math.pi * i / 44
            cx, cz = math.cos(a), math.sin(a)
            sx = math.copysign(abs(cx) ** 0.42, cx)
            sz = math.copysign(abs(cz) ** 0.42, cz)
            chop = -0.015 * (1.0 - abs(sx)) if sz > 0.4 else 0.0
            pts.append(Vector((sx * hw, 0.0, (sz + chop) * hh)))
        bm_p = bmesh.new()
        r_pipe = 0.0055
        n_p = len(pts)
        rings = []
        for i in range(n_p):
            p0 = pts[i]
            t = (pts[(i + 1) % n_p] - pts[(i - 1) % n_p]).normalized()
            n1 = Vector((0, 1, 0))
            n2 = t.cross(n1).normalized()
            ring = [bm_p.verts.new(p0 + (n1 * math.cos(k * math.pi / 4) + n2 * math.sin(k * math.pi / 4)) * r_pipe) for k in range(8)]
            rings.append(ring)
        for i in range(n_p):
            r0, r1 = rings[i], rings[(i + 1) % n_p]
            for k in range(8):
                bm_p.faces.new((r0[k], r0[(k + 1) % 8], r1[(k + 1) % 8], r1[k]))
        bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces[:])
        mp = bpy.data.meshes.new(name + "_Piping")
        bm_p.to_mesh(mp)
        bm_p.free()
        b01.link_obj(name + "_Piping", mp, piping_mat, loc=loc, rot=rot, col=col, smooth=True, weighted=False)
    return obj


def add_rattan_panel(name, w, h, loc, axis, mats, col, rot=(0, 0, 0)):
    """Builds authentic Indochine criss-cross woven rattan cane mesh over a dark shadow backing."""
    # Backing recessed slightly
    if axis == "Y":  # Panel lies in X-Z plane (woven cane visible cleanly on BOTH front -Y & back +Y faces!)
        b01.add_box(f"{name}_Back", (w, 0.006, h), loc, mats["rattan_back"], col, bevel=0.0005, rot=rot)
        bm = bmesh.new()
        step = 0.022
        nx = max(3, int(w / step))
        nz = max(3, int(h / step))
        for sgn in (-1, 1):
            for i in range(nx):
                x = -w / 2 + (i + 0.5) * w / nx
                bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x, sgn * 0.0045, 0)) @ Matrix.Diagonal((0.0038, 0.0025, h, 1)))
            for j in range(nz):
                z = -h / 2 + (j + 0.5) * h / nz
                bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, sgn * 0.0052, z)) @ Matrix.Diagonal((w, 0.0025, 0.0038, 1)))
    else:  # Panel lies in Y-Z plane (side arms)
        b01.add_box(f"{name}_Back", (0.006, w, h), loc, mats["rattan_back"], col, bevel=0.0005, rot=rot)
        bm = bmesh.new()
        step = 0.024
        ny = max(3, int(w / step))
        nz = max(3, int(h / step))
        for i in range(ny):
            y = -w / 2 + (i + 0.5) * w / ny
            for sgn in (-1, 1):
                bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((sgn * 0.0045, y, 0)) @ Matrix.Diagonal((0.0025, 0.0038, h, 1)))
        for j in range(nz):
            z = -h / 2 + (j + 0.5) * h / nz
            for sgn in (-1, 1):
                bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((sgn * 0.005, 0, z)) @ Matrix.Diagonal((0.0025, w, 0.0038, 1)))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    b01.apply_box_uv(mesh, loc, scale=4.0)
    return b01.link_obj(name, mesh, mats["rattan"], loc=loc, rot=rot, col=col, smooth=False, weighted=False)


def add_framed_door_panel(name, w, h, loc, face_dir, axis, mats, col, handle_side=1, with_brass_inlay=True):
    """Indochine mitered walnut cabinet door with recessed beveled panel, inlaid brass bead & cast brass pull."""
    # axis='X': door spans X (faces along +/-Y, face_dir = -1 for -Y, +1 for +Y)
    # axis='Y': door spans Y (faces along +/-X, face_dir = -1 for -X, +1 for +X)
    t = 0.022
    st_w = 0.052
    if axis == "X":
        add_wood_box(f"{name}_Recess", (w - 0.012, t * 0.55, h - 0.012), (loc[0], loc[1] - face_dir * 0.004, loc[2]), mats["walnut"], col, grain="V", bevel=0.0015)
        add_wood_box(f"{name}_Center", (w - st_w * 2.15, t * 0.65, h - st_w * 2.15), (loc[0], loc[1] + face_dir * 0.002, loc[2]), mats["walnut_warm"], col, grain="V", bevel=0.004)
        add_wood_box(f"{name}_StL", (st_w, t, h), (loc[0] - w / 2 + st_w / 2, loc[1], loc[2]), mats["walnut"], col, grain="V", bevel=0.002)
        add_wood_box(f"{name}_StR", (st_w, t, h), (loc[0] + w / 2 - st_w / 2, loc[1], loc[2]), mats["walnut"], col, grain="V", bevel=0.002)
        add_wood_box(f"{name}_RlT", (w - st_w * 2, t, st_w), (loc[0], loc[1], loc[2] + h / 2 - st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
        add_wood_box(f"{name}_RlB", (w - st_w * 2, t, st_w), (loc[0], loc[1], loc[2] - h / 2 + st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
        if with_brass_inlay:
            iw, ih = w - st_w * 2.02, h - st_w * 2.02
            by = loc[1] + face_dir * (t * 0.42)
            b01.add_box(f"{name}_BrT", (iw, 0.005, 0.005), (loc[0], by, loc[2] + ih / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrB", (iw, 0.005, 0.005), (loc[0], by, loc[2] - ih / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrL", (0.005, 0.005, ih), (loc[0] - iw / 2, by, loc[2]), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrR", (0.005, 0.005, ih), (loc[0] + iw / 2, by, loc[2]), mats["brass"], col, bevel=0.0005)
        if handle_side != 0:
            hx = loc[0] + handle_side * (w / 2 - st_w * 0.55)
            hy = loc[1] + face_dir * (t / 2 + 0.016)
            b01.add_lathe(f"{name}_Pull", [(0.0055, -0.075), (0.0055, 0.075)], (hx, hy, loc[2] + h * 0.14), mats["brass"], col, segs=12)
            for dz in (-0.06, 0.06):
                b01.add_lathe(f"{name}_PSt_{dz}", [(0.004, 0), (0.004, 0.016)], (hx, loc[1] + face_dir * (t / 2), loc[2] + h * 0.14 + dz),
                              mats["brass"], col, segs=10, rot=(-face_dir * math.pi / 2, 0, 0))
    else:
        add_wood_box(f"{name}_Recess", (t * 0.55, w - 0.012, h - 0.012), (loc[0] - face_dir * 0.004, loc[1], loc[2]), mats["walnut"], col, grain="V", bevel=0.0015)
        add_wood_box(f"{name}_Center", (t * 0.65, w - st_w * 2.15, h - st_w * 2.15), (loc[0] + face_dir * 0.002, loc[1], loc[2]), mats["walnut_warm"], col, grain="V", bevel=0.004)
        add_wood_box(f"{name}_StL", (t, st_w, h), (loc[0], loc[1] - w / 2 + st_w / 2, loc[2]), mats["walnut"], col, grain="V", bevel=0.002)
        add_wood_box(f"{name}_StR", (t, st_w, h), (loc[0], loc[1] + w / 2 - st_w / 2, loc[2]), mats["walnut"], col, grain="V", bevel=0.002)
        add_wood_box(f"{name}_RlT", (t, w - st_w * 2, st_w), (loc[0], loc[1], loc[2] + h / 2 - st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
        add_wood_box(f"{name}_RlB", (t, w - st_w * 2, st_w), (loc[0], loc[1], loc[2] - h / 2 + st_w / 2), mats["walnut"], col, grain="H", bevel=0.002)
        if with_brass_inlay:
            iw, ih = w - st_w * 2.02, h - st_w * 2.02
            bx = loc[0] + face_dir * (t * 0.42)
            b01.add_box(f"{name}_BrT", (0.005, iw, 0.005), (bx, loc[1], loc[2] + ih / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrB", (0.005, iw, 0.005), (bx, loc[1], loc[2] - ih / 2), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrL", (0.005, 0.005, ih), (bx, loc[1] - iw / 2, loc[2]), mats["brass"], col, bevel=0.0005)
            b01.add_box(f"{name}_BrR", (0.005, 0.005, ih), (bx, loc[1] + iw / 2, loc[2]), mats["brass"], col, bevel=0.0005)


def add_ginger_jar(prefix, x, y, z, scale, mat, brass_mat, col):
    """Turned glazed Indochine ginger jar with domed lid & brass rim finial."""
    pr = [(0, 0), (0.048, 0), (0.056, 0.014), (0.082, 0.068), (0.092, 0.122),
          (0.082, 0.172), (0.056, 0.205), (0.046, 0.215), (0, 0.215)]
    b01.add_lathe(f"{prefix}_Body", [(r * scale, h * scale) for r, h in pr], (x, y, z), mat, col, segs=32)
    b01.add_lathe(f"{prefix}_BrassRim", [(0.049 * scale, 0.210 * scale), (0.051 * scale, 0.218 * scale), (0.048 * scale, 0.222 * scale)],
                  (x, y, z), brass_mat, col, segs=28)
    lpr = [(0.048, 0.218), (0.052, 0.228), (0.042, 0.254), (0.016, 0.270), (0.018, 0.282), (0, 0.292)]
    b01.add_lathe(f"{prefix}_Lid", [(r * scale, h * scale) for r, h in lpr], (x, y, z), mat, col, segs=28)


def add_meiping_vase(prefix, x, y, z, scale, mat, brass_mat, col):
    """Slender high-shouldered Meiping heritage ceramic vase with gold neck band."""
    pr = [(0, 0), (0.044, 0), (0.048, 0.015), (0.058, 0.095), (0.082, 0.195), (0.084, 0.235),
          (0.062, 0.278), (0.025, 0.298), (0.022, 0.320), (0.030, 0.330), (0.024, 0.332), (0.018, 0.305), (0, 0.300)]
    b01.add_lathe(f"{prefix}_Vase", [(r * scale, h * scale) for r, h in pr], (x, y, z), mat, col, segs=32)
    b01.add_lathe(f"{prefix}_NeckGold", [(0.026 * scale, 0.296 * scale), (0.026 * scale, 0.306 * scale)], (x, y, z), brass_mat, col, segs=24)


def add_tea_caddy(prefix, x, y, z, scale, mats, col):
    """Lacquered black-and-gold cylindrical Vietnamese heritage tea canister."""
    b01.add_lathe(f"{prefix}_Body", [
        (0, 0), (0.048 * scale, 0), (0.052 * scale, 0.008 * scale), (0.052 * scale, 0.155 * scale), (0, 0.155 * scale)
    ], (x, y, z), mats["ceramic_lacquer"], col, segs=28)
    b01.add_lathe(f"{prefix}_Rim", [(0.0535 * scale, 0.148 * scale), (0.0535 * scale, 0.162 * scale)], (x, y, z), mats["brass"], col, segs=28)
    b01.add_lathe(f"{prefix}_Lid", [
        (0.052 * scale, 0.160 * scale), (0.052 * scale, 0.188 * scale), (0.046 * scale, 0.196 * scale), (0.014 * scale, 0.200 * scale), (0, 0.208 * scale)
    ], (x, y, z), mats["ceramic_lacquer"], col, segs=28)


def add_gift_box(prefix, x, y, z, box_mat, ribbon_mat, col, rot_z=0.0):
    """SOLAVITA signature silk-wrapped tea/confectionery gift box with lid lip & cross ribbon."""
    b01.add_box(f"{prefix}_Base", (0.16, 0.11, 0.10), (x, y, z + 0.05), box_mat, col, bevel=0.002, rot=(0, 0, rot_z))
    b01.add_box(f"{prefix}_Lid", (0.168, 0.118, 0.028), (x, y, z + 0.104), box_mat, col, bevel=0.002, rot=(0, 0, rot_z))
    b01.add_box(f"{prefix}_RibX", (0.022, 0.122, 0.120), (x, y, z + 0.060), ribbon_mat, col, bevel=0.001, rot=(0, 0, rot_z))
    b01.add_box(f"{prefix}_RibY", (0.172, 0.022, 0.120), (x, y, z + 0.060), ribbon_mat, col, bevel=0.001, rot=(0, 0, rot_z))


def add_charger_on_stand(prefix, x, y, z, rot_z, mats, col):
    """Decorative cobalt-and-gold ceramic display charger plate mounted on an angled ebony easel stand."""
    # Plate tilted cleanly backward 15° around local X
    b01.add_lathe(f"{prefix}_Plate", [
        (0, 0), (0.08, 0), (0.145, 0.016), (0.155, 0.022), (0.150, 0.025), (0.075, 0.008), (0, 0.008)
    ], (x, y, z + 0.16), mats["ceramic_cobalt"], col, segs=36, rot=(math.pi / 2 - 0.24, 0, rot_z))
    b01.add_lathe(f"{prefix}_GoldRim", [
        (0.148, 0.018), (0.156, 0.023), (0.151, 0.026)
    ], (x, y, z + 0.16), mats["brass"], col, segs=36, rot=(math.pi / 2 - 0.24, 0, rot_z))
    # Minimal ebony stand legs
    for sx in (-0.065, 0.065):
        b01.add_box(f"{prefix}_Stand_{sx}", (0.014, 0.11, 0.014), (x + sx * math.cos(rot_z), y + sx * math.sin(rot_z), z + 0.008),
                    mats["bronze"], col, bevel=0.0015, rot=(0, 0, rot_z))
        b01.add_box(f"{prefix}_Back_{sx}", (0.012, 0.014, 0.18), (x + sx * math.cos(rot_z) - 0.03 * math.sin(rot_z), y + sx * math.sin(rot_z) + 0.03 * math.cos(rot_z), z + 0.09),
                    mats["bronze"], col, bevel=0.0015, rot=(-0.25, 0, rot_z))
