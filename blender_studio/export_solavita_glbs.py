"""
Exports curated Poly Haven CC0 studio-scanned botanical plants & ArchViz decor props
from `blender_studio/asset_pack/models/` into lightweight, web-optimized `.glb` files
in `public/assets/furniture/` for SOLAVITA Three.js (60fps-friendly, bottom-center pivot at Y=0).

Outputs:
  - public/assets/furniture/plant_potted_hero.glb     (potted_plant_01 -> ~1.15 m architectural floor plant)
  - public/assets/furniture/plant_pachira_hero.glb    (pachira_aquatica_01 _d + stoneware pot -> ~1.85 m indoor tree)
  - public/assets/furniture/ceramic_vase_hero.glb     (ceramic_vase_01 -> ~0.30 m glazed table vessel)
  - public/assets/furniture/wooden_bowl_hero.glb      (wooden_bowl_01 -> ~0.10 m carved walnut bowl)
  - public/assets/furniture/throw_pillows_hero.glb    (throw_pillows_01 -> cloth-sculpted scatter pillows)
"""
from __future__ import annotations

import math
import sys
import time
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

STUDIO_DIR = Path(__file__).resolve().parent
REPO_ROOT = STUDIO_DIR.parent
OUT_DIR = REPO_ROOT / "public" / "assets" / "furniture"
if str(STUDIO_DIR) not in sys.path:
    sys.path.insert(0, str(STUDIO_DIR))

from asset_manager import append_polyhaven_model, _LOADED_SOURCES


def resize_scene_images(max_dim=1024):
    """Keep all embedded GLB textures <= 1024px so web download & GPU VRAM stay super fast."""
    for img in bpy.data.images:
        if img.source != "FILE" or img.size[0] == 0:
            continue
        w, h = img.size[0], img.size[1]
        if max(w, h) > max_dim:
            scale = max_dim / max(w, h)
            img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
            img.pack()


def add_stoneware_pot(col, radius_top=0.22, radius_bot=0.16, height=0.42):
    """Turned architectural dark stoneware planter pot with beveled rim & dark soil bed."""
    mesh = bpy.data.meshes.new("Stoneware_Pot_Mesh")
    obj = bpy.data.objects.new("Stoneware_Pot", mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=32,
        radius1=radius_bot,
        radius2=radius_top,
        depth=height,
    )
    for v in bm.verts:
        v.co.z += height * 0.5
    bm.to_mesh(mesh)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = True

    mat = bpy.data.materials.new("Mat_Indochine_Planter")
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.16, 0.14, 0.12, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.42
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    obj.data.materials.append(mat)
    return obj


def export_single(
    model_id: str,
    out_name: str,
    target_height: float,
    only_names: list[str] | None = None,
    with_pot: bool = False,
    max_tex: int = 1024,
):
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _LOADED_SOURCES.clear()
    scene = bpy.context.scene

    z_offset = 0.36 if with_pot else 0.0
    if with_pot:
        add_stoneware_pot(scene.collection, radius_top=0.23, radius_bot=0.165, height=0.42)

    append_polyhaven_model(
        model_id,
        out_name.replace(".glb", ""),
        location=(0.0, 0.0, z_offset),
        rotation_deg=(0.0, 0.0, 0.0),
        target_height=target_height - z_offset,
        collection=scene.collection,
        only_names=only_names,
    )

    bpy.context.view_layer.update()
    resize_scene_images(max_tex)

    out_path = OUT_DIR / out_name
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=False,  # Works cleanly with standard Three GLTFLoader without Draco decoder!
    )
    mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[export_glb] {out_name:28s} -> {mb:.2f} MB ({time.time() - t0:.1f}s)", flush=True)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    export_single("potted_plant_01", "plant_potted_hero.glb", target_height=1.18, max_tex=1024)
    export_single(
        "pachira_aquatica_01",
        "plant_pachira_hero.glb",
        target_height=1.88,
        only_names=["pachira_aquatica_01_leaves_d", "pachira_aquatica_01_bark_d"],
        with_pot=True,
        max_tex=1024,
    )
    export_single("ceramic_vase_01", "ceramic_vase_hero.glb", target_height=0.30, max_tex=512)
    export_single("wooden_bowl_01", "wooden_bowl_hero.glb", target_height=0.10, max_tex=512)
    export_single("throw_pillows_01", "throw_pillows_hero.glb", target_height=0.40, max_tex=512)
    print("[export_glb] All SOLAVITA hero GLBs exported cleanly!", flush=True)


if __name__ == "__main__":
    main()
