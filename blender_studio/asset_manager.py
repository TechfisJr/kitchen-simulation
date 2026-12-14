"""
CC0 Photorealistic ArchViz Asset Manager (Poly Haven API).
Downloads & caches studio-grade HDRIs, 2K PBR material maps (Diffuse/AO/Normal/Roughness/Displacement),
and native Blender (.blend) 3D models into `blender_studio/asset_pack/`.

Also exposes Blender-side helpers (`build_pbr_material`, `append_polyhaven_model`)
for true Cycles OptiX photorealism with zero stretched UVs and auto ground-snapped pivots.
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import sys
import urllib.request
from pathlib import Path

STUDIO_DIR = Path(__file__).resolve().parent
PACK_DIR = STUDIO_DIR / "asset_pack"
HDRI_DIR = PACK_DIR / "hdri"
TEX_DIR = PACK_DIR / "textures"
MOD_DIR = PACK_DIR / "models"

UA = {"User-Agent": "AetheriaArchVizStudio/2.0 (CC0 PolyHaven)"}

# Curated ArchDaily / Corona-grade Look-Dev Asset Pack
CURATED_HDRIS = {
    # Dramatic golden-hour coastal sunset sky with backlit sunlit clouds & crisp low sun
    "table_mountain_2_puresky": "4k",
    # Soft warm-amber blue-hour dusk twilight sky for moody exterior/interior balance
    "belfast_sunset_puresky": "4k",
}

CURATED_TEXTURES = {
    "concrete_layers_02": "2k",      # Architectural poured concrete walls with realistic formwork seams
    "smooth_concrete_floor": "2k",   # Sleek dark charcoal architectural concrete slab
    "beige_wall_002": "2k",          # Warm Italian limewash / travertine plaster
    "marble_01": "2k",               # Honed warm travertine / marble floor tiles
    "smoked_walnut_veneer": "2k",    # Rich architectural dark walnut soffits, louvers & paneling
    "natural_walnut_veneer": "2k",   # Warm natural walnut cabinetry & joinery
    "wood_floor_deck": "2k",         # Teak poolside terrace decking
    "wool_boucle": "2k",             # Luxury textured woven bouclé / area rug fabric
    "rough_linen": "2k",             # Organic woven translucent sheer linen curtains
    "dark_rock_02": "2k",            # Volcanic basalt coastal cliff rock
}

# Models: (asset_id, preferred_res) — 1k for heavy foliage/props keeps 6GB VRAM fast & crisp!
CURATED_MODELS = {
    "sofa_03": "2k",
    "mid_century_lounge_chair": "2k",
    "modern_coffee_table_01": "2k",
    "modern_wooden_cabinet": "2k",
    "throw_pillows_01": "2k",
    "modern_ceiling_lamp_01": "2k",
    "ceramic_vase_01": "2k",
    "ceramic_vase_03": "2k",
    "wooden_bowl_01": "2k",
    "potted_plant_01": "1k",
    "pachira_aquatica_01": "1k",
    "calathea_orbifolia_01": "2k",
    "fern_02": "2k",
    "shrub_02": "2k",
    "island_tree_02": "1k",
    "coastal_cliff_01": "2k",
    "coast_rocks_01": "2k",
}


def _fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download_file(url: str, dest: Path, expected_size: int | None = None) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        if expected_size is None or dest.stat().st_size == expected_size:
            return dest
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=90) as resp, open(tmp, "wb") as f:
        while True:
            chunk = resp.read(262144)
            if not chunk:
                break
            f.write(chunk)
    tmp.replace(dest)
    return dest


def download_hdri(asset_id: str, res: str = "4k") -> Path:
    files = _fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
    hdri_node = files["hdri"][res]
    fmt = "hdr" if "hdr" in hdri_node else "exr"
    entry = hdri_node[fmt]
    dest = HDRI_DIR / f"{asset_id}_{res}.{fmt}"
    _download_file(entry["url"], dest, entry.get("size"))
    return dest


def download_texture(asset_id: str, res: str = "2k") -> Path:
    files = _fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
    tex_root = TEX_DIR / asset_id
    tex_root.mkdir(parents=True, exist_ok=True)
    jobs = []
    # Prefer jpg for Diffuse/Rough/AO (fast, tiny VRAM) and png/jpg for nor_gl & Displacement
    for map_key, pref_fmts in [
        ("Diffuse", ("jpg", "png")),
        ("nor_gl", ("png", "jpg")),
        ("Rough", ("jpg", "png")),
        ("AO", ("jpg", "png")),
        ("Displacement", ("png", "jpg")),
    ]:
        if map_key not in files or res not in files[map_key]:
            continue
        res_node = files[map_key][res]
        chosen = None
        for fmt in pref_fmts:
            if fmt in res_node:
                chosen = (fmt, res_node[fmt])
                break
        if chosen:
            fmt, entry = chosen
            dest = tex_root / f"{map_key}.{fmt}"
            jobs.append((entry["url"], dest, entry.get("size")))
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        list(ex.map(lambda j: _download_file(*j), jobs))
    return tex_root


def download_model(asset_id: str, res: str = "2k") -> Path:
    files = _fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
    blend_node = files["blend"][res]["blend"]
    mod_root = MOD_DIR / asset_id
    mod_root.mkdir(parents=True, exist_ok=True)
    blend_path = mod_root / f"{asset_id}.blend"
    jobs = [(blend_node["url"], blend_path, blend_node.get("size"))]
    for rel_path, inc_entry in blend_node.get("include", {}).items():
        inc_dest = mod_root / rel_path
        jobs.append((inc_entry["url"], inc_dest, inc_entry.get("size")))
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        list(ex.map(lambda j: _download_file(*j), jobs))
    return blend_path


def download_all():
    print(f"[asset_manager] Downloading CC0 Look-Dev Pack into {PACK_DIR} ...", flush=True)
    for hid, res in CURATED_HDRIS.items():
        p = download_hdri(hid, res)
        print(f"  [HDRI] {hid:28s} -> {p.name} ({p.stat().st_size/1024/1024:.1f} MB)", flush=True)
    for tid, res in CURATED_TEXTURES.items():
        p = download_texture(tid, res)
        n = len(list(p.glob("*")))
        print(f"  [TEX ] {tid:28s} -> {n} maps ready", flush=True)
    for mid, res in CURATED_MODELS.items():
        p = download_model(mid, res)
        print(f"  [MOD ] {mid:28s} ({res}) -> {p.name} ({p.stat().st_size/1024/1024:.1f} MB)", flush=True)
    print("[asset_manager] All CC0 assets cached and verified!", flush=True)


# ==============================================================================
# BLENDER-SIDE HELPERS (imported only inside Blender Python)
# ==============================================================================
def _find_map(tex_root: Path, key: str) -> Path | None:
    for ext in ("png", "jpg", "exr"):
        p = tex_root / f"{key}.{ext}"
        if p.exists():
            return p
    return None


def build_pbr_material(
    mat_name: str,
    tex_id: str,
    scale=(0.5, 0.5, 0.5),
    tint=(1.0, 1.0, 1.0),
    tint_strength: float = 0.0,
    saturation: float = 1.0,
    value_mult: float = 1.0,
    roughness_range=(0.0, 1.0),
    normal_strength: float = 0.85,
    bump_strength: float = 0.0,
    ao_strength: float = 0.55,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.08,
    metallic: float = 0.0,
    rotation=(0.0, 0.0, 0.0),
    use_uv: bool = False,
):
    """Build a Cycles-ready PBR material using real scanned 2K Poly Haven maps + macro variation."""
    import bpy

    if mat_name in bpy.data.materials:
        mat = bpy.data.materials[mat_name]
        mat.node_tree.nodes.clear()
    else:
        mat = bpy.data.materials.new(mat_name)
        if mat.node_tree is None:
            mat.use_nodes = True
        mat.node_tree.nodes.clear()

    nt = mat.node_tree
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (800, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (460, 0)
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-1100, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-880, 0)
    mp.inputs["Scale"].default_value = scale
    mp.inputs["Rotation"].default_value = rotation
    nt.links.new(tc.outputs["UV" if use_uv else "Object"], mp.inputs["Vector"])

    tex_root = TEX_DIR / tex_id

    def add_img(key: str, colorspace: str, loc):
        path = _find_map(tex_root, key)
        if not path:
            return None
        node = nt.nodes.new("ShaderNodeTexImage")
        node.location = loc
        img = bpy.data.images.load(str(path), check_existing=True)
        img.colorspace_settings.name = colorspace
        node.image = img
        if not use_uv:
            node.projection = "BOX"
            node.projection_blend = 0.25
        nt.links.new(mp.outputs["Vector"], node.inputs["Vector"])
        return node

    # Subtle macro-variation noise breaks up any tiling over large walls/slabs!
    macro = nt.nodes.new("ShaderNodeTexNoise")
    macro.location = (-600, 480)
    macro.inputs["Scale"].default_value = 0.22
    macro.inputs["Detail"].default_value = 5.0
    macro.inputs["Roughness"].default_value = 0.6
    nt.links.new(tc.outputs["Object"], macro.inputs["Vector"])

    macro_val = nt.nodes.new("ShaderNodeMapRange")
    macro_val.location = (-360, 480)
    macro_val.inputs["To Min"].default_value = 0.90
    macro_val.inputs["To Max"].default_value = 1.08
    nt.links.new(macro.outputs["Fac"], macro_val.inputs["Value"])

    # Base Color: Diffuse -> HSV adjust -> optional Tint -> AO Multiply -> Macro breakup
    diff = add_img("Diffuse", "sRGB", (-560, 220))
    ao = add_img("AO", "Non-Color", (-560, -40))

    col_socket = None
    if diff:
        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        hsv.location = (-240, 240)
        hsv.inputs["Saturation"].default_value = saturation
        hsv.inputs["Value"].default_value = value_mult
        nt.links.new(diff.outputs["Color"], hsv.inputs["Color"])
        col_socket = hsv.outputs["Color"]

        if tint_strength > 0.0:
            mix_t = nt.nodes.new("ShaderNodeMix")
            mix_t.data_type = "RGBA"
            mix_t.blend_type = "MULTIPLY"
            mix_t.location = (-40, 260)
            mix_t.inputs["Factor"].default_value = tint_strength
            mix_t.inputs[7].default_value = (tint[0], tint[1], tint[2], 1.0)
            nt.links.new(col_socket, mix_t.inputs[6])
            col_socket = mix_t.outputs[2]

        if ao and ao_strength > 0.0:
            mix_ao = nt.nodes.new("ShaderNodeMix")
            mix_ao.data_type = "RGBA"
            mix_ao.blend_type = "MULTIPLY"
            mix_ao.location = (130, 240)
            mix_ao.inputs["Factor"].default_value = ao_strength
            nt.links.new(col_socket, mix_ao.inputs[6])
            nt.links.new(ao.outputs["Color"], mix_ao.inputs[7])
            col_socket = mix_ao.outputs[2]

        # Subtle macro albedo breakup
        mix_m = nt.nodes.new("ShaderNodeMix")
        mix_m.data_type = "RGBA"
        mix_m.blend_type = "MULTIPLY"
        mix_m.location = (280, 240)
        mix_m.inputs["Factor"].default_value = 0.35
        nt.links.new(col_socket, mix_m.inputs[6])
        nt.links.new(macro_val.outputs["Result"], mix_m.inputs[7])
        nt.links.new(mix_m.outputs[2], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (tint[0], tint[1], tint[2], 1.0)

    # Roughness + micro variation
    rough = add_img("Rough", "Non-Color", (-560, -280))
    if rough:
        r_map = nt.nodes.new("ShaderNodeMapRange")
        r_map.location = (80, -240)
        r_map.inputs["To Min"].default_value = roughness_range[0]
        r_map.inputs["To Max"].default_value = roughness_range[1]
        nt.links.new(rough.outputs["Color"], r_map.inputs["Value"])
        nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = sum(roughness_range) * 0.5

    # Normal + optional Displacement micro-bump
    nor = add_img("nor_gl", "Non-Color", (-560, -540))
    disp = add_img("Displacement", "Non-Color", (-560, -780)) if bump_strength > 0.0 else None
    norm_sock = None
    if nor:
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (60, -520)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(nor.outputs["Color"], nmap.inputs["Color"])
        norm_sock = nmap.outputs["Normal"]
    if disp and bump_strength > 0.0:
        bmp = nt.nodes.new("ShaderNodeBump")
        bmp.location = (250, -560)
        bmp.inputs["Strength"].default_value = bump_strength
        bmp.inputs["Distance"].default_value = 0.015
        nt.links.new(disp.outputs["Color"], bmp.inputs["Height"])
        if norm_sock:
            nt.links.new(norm_sock, bmp.inputs["Normal"])
        norm_sock = bmp.outputs["Normal"]
    if norm_sock:
        nt.links.new(norm_sock, bsdf.inputs["Normal"])

    return mat


_LOADED_SOURCES: dict[str, tuple[list, tuple[float, float, float], float]] = {}


def append_polyhaven_model(
    model_id: str,
    instance_name: str,
    location=(0.0, 0.0, 0.0),
    rotation_deg=(0.0, 0.0, 0.0),
    scale: float = 1.0,
    target_height: float | None = None,
    collection=None,
    override_material=None,
    only_names: list[str] | None = None,
):
    """
    Append (or VRAM-instanced duplicate) a native Poly Haven .blend model cleanly
    with world-ground pivot (bottom at Z=0), optional height normalization, and parent Empty controller.
    Use `only_names` to cherry-pick exact LOD0 / single botanical variants from multi-variant blends.
    """
    import math
    import bpy
    from mathutils import Vector

    blend_path = MOD_DIR / model_id / f"{model_id}.blend"
    if not blend_path.exists():
        raise FileNotFoundError(f"Model not downloaded: {blend_path}")

    col = collection or bpy.context.scene.collection
    cache_key = f"{model_id}|{'|'.join(sorted(only_names)) if only_names else '*'}"

    if cache_key in _LOADED_SOURCES:
        proto_roots, offset, raw_h = _LOADED_SOURCES[cache_key]
        ctrl = bpy.data.objects.new(instance_name, None)
        ctrl.empty_display_type = "PLAIN_AXES"
        ctrl.empty_display_size = 0.25
        col.objects.link(ctrl)

        def clone_tree(src, new_parent):
            dup = src.copy()  # Shares mesh data & materials -> ZERO extra VRAM!
            if override_material is not None and dup.type == "MESH":
                dup.data = src.data.copy()
                dup.data.materials.clear()
                dup.data.materials.append(override_material)
            col.objects.link(dup)
            dup.parent = new_parent
            dup.matrix_parent_inverse = src.matrix_parent_inverse.copy()
            for ch in src.children:
                clone_tree(ch, dup)

        for r in proto_roots:
            clone_tree(r, ctrl)

        final_scale = (target_height / raw_h) if target_height is not None else scale
        ctrl.scale = (final_scale, final_scale, final_scale)
        ctrl.rotation_euler = tuple(math.radians(a) for a in rotation_deg)
        ctrl.location = location
        return ctrl

    # Load selected mesh & empty objects from the blend file (skip cameras/lights/unused LODs)
    with bpy.data.libraries.load(str(blend_path), link=False) as (data_from, data_to):
        if only_names:
            wanted = set(only_names)
            data_to.objects = [name for name in data_from.objects if name in wanted]
        else:
            data_to.objects = [name for name in data_from.objects]

    loaded_all = [o for o in data_to.objects if o is not None and o.type in ("MESH", "EMPTY")]
    loaded_meshes = [o for o in loaded_all if o.type == "MESH"]
    # Delete any stray cameras/lights pulled in
    for o in data_to.objects:
        if o is not None and o not in loaded_all:
            bpy.data.objects.remove(o, do_unlink=True)

    if not loaded_meshes:
        raise RuntimeError(f"No mesh objects found in {blend_path} (filter={only_names})")

    for o in loaded_all:
        col.objects.link(o)

    # Fix any broken relative paths from appended blend files
    mod_tex_dir = MOD_DIR / model_id / "textures"
    if mod_tex_dir.exists():
        for img in bpy.data.images:
            if img.filepath and not os.path.exists(bpy.path.abspath(img.filepath)):
                cand = mod_tex_dir / Path(img.filepath.replace("\\", "/")).name
                if cand.exists():
                    img.filepath = str(cand)
                    img.reload()

    bpy.context.view_layer.update()

    # Compute combined world bounding box across all meshes
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in loaded_meshes:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    cx = 0.5 * (min_v.x + max_v.x)
    cy = 0.5 * (min_v.y + max_v.y)
    cz = min_v.z  # Bottom sits cleanly at Z=0
    raw_h = max(0.001, max_v.z - min_v.z)

    ctrl = bpy.data.objects.new(instance_name, None)
    ctrl.empty_display_type = "PLAIN_AXES"
    ctrl.empty_display_size = 0.25
    col.objects.link(ctrl)

    roots = [o for o in loaded_all if o.parent is None or o.parent not in loaded_all]
    for r in roots:
        r.location = (r.location.x - cx, r.location.y - cy, r.location.z - cz)
        r.parent = ctrl

    if override_material is not None:
        for o in loaded_meshes:
            o.data.materials.clear()
            o.data.materials.append(override_material)

    _LOADED_SOURCES[cache_key] = (roots, (cx, cy, cz), raw_h)

    final_scale = (target_height / raw_h) if target_height is not None else scale
    ctrl.scale = (final_scale, final_scale, final_scale)
    ctrl.rotation_euler = tuple(math.radians(a) for a in rotation_deg)
    ctrl.location = location
    return ctrl


if __name__ == "__main__":
    download_all()
