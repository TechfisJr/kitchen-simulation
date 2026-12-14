"""
AETHERIA v2 — Cycles OptiX Photorealistic ArchViz Look-Dev Engine (Blender 5.2.2 LTS + RTX 3050 6GB).

Demonstrates the full photorealism leap over procedural EEVEE blockouts:
  1. True Cycles OptiX GPU Path-Tracing + OpenImageDenoise (RGB+Albedo+Normal) + AgX Filmic.
  2. Real 4K CC0 Sunset Sky HDRI (20+ stops dynamic range) + Golden-Blue Hour interior 2700K contrast.
  3. Real 2K scanned Poly Haven PBR materials (Diffuse x AO + Normal + Roughness + macro breakup).
  4. Real studio-scanned native .blend Hero Assets (photogrammetry coastal cliffs, real alpha-leaf
     Mediterranean trees & indoor plants, sculpted sofa/armchair/pillows/cabinet/ceramics).
  5. Architectural micro-detailing: real 3-segment bevels on every concrete/stone/timber slab,
     individual beveled travertine floor pavers with dark grout joints, 42-batten smoked walnut soffit,
     fluted timber accent wall, bronze structural glazing with Fresnel glass, and billowy
     physically translucent sheer linen curtains backlit by the sunset.

Run:
  blender -b --factory-startup --python lookdev_cycles.py -- --samples 96 --out <dir>
"""
from __future__ import annotations

import argparse
import math
import sys
import time
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

STUDIO_DIR = Path(__file__).resolve().parent
if str(STUDIO_DIR) not in sys.path:
    sys.path.insert(0, str(STUDIO_DIR))

from asset_manager import (
    HDRI_DIR,
    MOD_DIR,
    append_polyhaven_model,
    build_pbr_material,
)


# ==============================================================================
# 1. CYCLES OPTIX GPU + AGX + SUBTLE OPTICAL COMPOSITOR
# ==============================================================================
def configure_cycles_optix(scene, samples=96, width=1920, height=1080):
    scene.render.engine = "CYCLES"

    # Enable RTX 3050 OptiX exclusively (zero CPU-GPU memory sync overhead)
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    optix_found = False
    for dev in prefs.devices:
        if dev.type == "OPTIX":
            dev.use = True
            optix_found = True
        else:
            dev.use = False
    if not optix_found:
        prefs.compute_device_type = "CUDA"
        prefs.get_devices()
        for dev in prefs.devices:
            dev.use = dev.type == "CUDA"

    c = scene.cycles
    c.device = "GPU"
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.015
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    if hasattr(c, "denoising_prefilter"):
        c.denoising_prefilter = "ACCURATE"
    if hasattr(c, "denoising_use_gpu"):
        c.denoising_use_gpu = True

    # Physically accurate light bounces (transparent_max_bounces=14 prevents black leaf canopies!)
    c.max_bounces = 8
    c.diffuse_bounces = 4
    c.glossy_bounces = 4
    c.transmission_bounces = 8
    c.volume_bounces = 1
    c.transparent_max_bounces = 14
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_direct = 15.0
    c.sample_clamp_indirect = 8.0
    c.blur_glossy = 0.7

    r = scene.render
    r.resolution_x = width
    r.resolution_y = height
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.compression = 15
    r.use_persistent_data = True

    # AgX Filmic Color Management (rich ArchViz dynamic range & golden highlight roll-off)
    vs = scene.view_settings
    vs.view_transform = "AgX"
    for look_name in ("AgX - Medium High Contrast", "AgX - Punchy", "None"):
        try:
            vs.look = look_name
            break
        except Exception:
            continue
    vs.exposure = 0.15
    vs.gamma = 1.0

    # Blender 5.2 Subtle Optical Photography Compositor (gentle Fog Glow halation)
    try:
        ng = bpy.data.node_groups.new("ArchViz_Optics", "CompositorNodeTree")
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")

        rl = ng.nodes.new("CompositorNodeRLayers")
        rl.location = (-360, 0)

        glare = ng.nodes.new("CompositorNodeGlare")
        glare.location = (0, 0)
        # Blender 5.x exposes Glare settings as input sockets (Type / Quality / Threshold / Size / Strength)
        if "Type" in glare.inputs:
            glare.inputs["Type"].default_value = "Fog Glow"
        if "Quality" in glare.inputs:
            glare.inputs["Quality"].default_value = "High"
        if "Threshold" in glare.inputs:
            glare.inputs["Threshold"].default_value = 2.0
        if "Strength" in glare.inputs:
            glare.inputs["Strength"].default_value = 0.18
        elif "Mix" in glare.inputs:
            glare.inputs["Mix"].default_value = -0.82
        if "Size" in glare.inputs:
            glare.inputs["Size"].default_value = 0.65 if glare.inputs["Size"].type == "VALUE" else 7

        out = ng.nodes.new("NodeGroupOutput")
        out.location = (360, 0)

        ng.links.new(rl.outputs["Image"], glare.inputs["Image"])
        ng.links.new(glare.outputs["Image"], out.inputs["Image"])
        scene.compositing_node_group = ng
    except Exception as exc:
        scene.compositing_node_group = None
        print(f"[compositor] Skipped optional compositor glare: {exc}", flush=True)


# ==============================================================================
# 2. REAL 4K GOLDEN-HOUR SKY HDRI WORLD (SPLIT CAMERA VS LIGHTING EXPOSURE)
# ==============================================================================
def setup_hdri_world(scene, hdri_filename="table_mountain_2_puresky_4k.hdr", z_rot_deg=115.0, light_strength=1.15, bg_strength=0.92):
    world = bpy.data.worlds.new("Aetheria_Sunset_World")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (640, 0)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-780, 0)

    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-560, 0)
    mp.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(z_rot_deg))
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])

    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.location = (-300, 0)
    hdri_path = HDRI_DIR / hdri_filename
    if not hdri_path.exists():
        raise FileNotFoundError(f"Missing HDRI: {hdri_path}")
    img = bpy.data.images.load(str(hdri_path), check_existing=True)
    img.colorspace_settings.name = "Linear Rec.709"
    env.image = img
    nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])

    # Slight sunset warmth grade on visible sky only
    bg_light = nt.nodes.new("ShaderNodeBackground")
    bg_light.location = (100, 120)
    bg_light.inputs["Strength"].default_value = light_strength
    nt.links.new(env.outputs["Color"], bg_light.inputs["Color"])

    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.location = (100, -120)
    bg_cam.inputs["Strength"].default_value = bg_strength
    nt.links.new(env.outputs["Color"], bg_cam.inputs["Color"])

    lp = nt.nodes.new("ShaderNodeLightPath")
    lp.location = (100, 320)

    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (380, 0)
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_light.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    # Add a subtle crisp warm sun disk key aligned with the HDRI sunset direction to sharpen raking rim shadows
    sun_data = bpy.data.lights.new("Golden_Sun_Key", type="SUN")
    sun_data.energy = 2.6
    sun_data.color = (1.0, 0.72, 0.44)
    sun_data.angle = math.radians(2.8)  # Soft sunset sun disc
    sun_obj = bpy.data.objects.new("Golden_Sun_Key", sun_data)
    scene.collection.objects.link(sun_obj)
    # Raking golden sunset from front-left-ocean (-X, -Y) diagonally into the villa & across pool!
    sun_obj.rotation_euler = (math.radians(74), math.radians(0), math.radians(-38))


# ==============================================================================
# 3. BESPOKE CYCLES MATERIALS (SCANNED 2K PBR + ARCHITECTURAL GLASS/WATER/SHEER)
# ==============================================================================
def build_archviz_materials():
    mats = {}

    # Architectural dark board-formed concrete (cantilever slab, roof fascia, retaining piers)
    mats["concrete_dark"] = build_pbr_material(
        "Mat_Concrete_Dark",
        "concrete_layers_02",
        scale=(0.35, 0.35, 0.35),
        tint=(0.34, 0.33, 0.31),
        tint_strength=0.72,
        saturation=0.55,
        value_mult=0.58,
        roughness_range=(0.48, 0.82),
        normal_strength=0.85,
        bump_strength=0.14,
        ao_strength=0.65,
    )

    # Sleek charcoal smooth concrete (steps, hearth plinth, pool weir)
    mats["concrete_smooth"] = build_pbr_material(
        "Mat_Concrete_Smooth",
        "smooth_concrete_floor",
        scale=(0.45, 0.45, 0.45),
        tint=(0.28, 0.27, 0.26),
        tint_strength=0.68,
        saturation=0.4,
        value_mult=0.52,
        roughness_range=(0.30, 0.56),
        normal_strength=0.55,
        ao_strength=0.50,
        coat_weight=0.12,
        coat_roughness=0.22,
    )

    # Warm Italian limewash / travertine plaster interior walls
    mats["plaster_warm"] = build_pbr_material(
        "Mat_Plaster_Warm",
        "beige_wall_002",
        scale=(0.55, 0.55, 0.55),
        tint=(0.98, 0.94, 0.87),
        tint_strength=0.35,
        saturation=0.78,
        value_mult=0.92,
        roughness_range=(0.62, 0.88),
        normal_strength=0.65,
        bump_strength=0.06,
        ao_strength=0.45,
    )

    # Honed warm travertine / marble large-format pavers (subtle satin sheen catches golden reflection!)
    mats["travertine_floor"] = build_pbr_material(
        "Mat_Travertine_Floor",
        "marble_01",
        scale=(0.38, 0.38, 0.38),
        tint=(0.96, 0.91, 0.83),
        tint_strength=0.45,
        saturation=0.82,
        value_mult=0.88,
        roughness_range=(0.14, 0.32),
        normal_strength=0.35,
        ao_strength=0.35,
        coat_weight=0.28,
        coat_roughness=0.12,
    )

    # Rich smoked walnut timber (soffit battens, fluted feature wall, architectural louvers)
    mats["walnut_smoked"] = build_pbr_material(
        "Mat_Walnut_Smoked",
        "smoked_walnut_veneer",
        scale=(0.65, 0.65, 0.65),
        tint=(0.82, 0.66, 0.50),
        tint_strength=0.28,
        saturation=0.95,
        value_mult=0.72,
        roughness_range=(0.24, 0.44),
        normal_strength=0.55,
        ao_strength=0.45,
        coat_weight=0.18,
        coat_roughness=0.18,
    )

    # Teak poolside terrace decking
    mats["teak_deck"] = build_pbr_material(
        "Mat_Teak_Deck",
        "wood_floor_deck",
        scale=(0.55, 0.55, 0.55),
        tint=(0.86, 0.72, 0.56),
        tint_strength=0.30,
        saturation=0.88,
        value_mult=0.76,
        roughness_range=(0.32, 0.58),
        normal_strength=0.72,
        bump_strength=0.10,
        ao_strength=0.55,
    )

    # Dark volcanic slate pool lining (creates deep dark luxury mirror infinity pool!)
    mats["pool_slate"] = build_pbr_material(
        "Mat_Pool_Slate",
        "dark_rock_02",
        scale=(0.6, 0.6, 0.6),
        tint=(0.16, 0.24, 0.28),
        tint_strength=0.65,
        saturation=0.7,
        value_mult=0.34,
        roughness_range=(0.22, 0.46),
        normal_strength=0.65,
        ao_strength=0.6,
    )

    # Luxury woven bouclé area rug
    mats["rug_boucle"] = build_pbr_material(
        "Mat_Rug_Boucle",
        "wool_boucle",
        scale=(2.2, 2.2, 2.2),
        tint=(0.92, 0.87, 0.79),
        tint_strength=0.32,
        saturation=0.65,
        value_mult=0.90,
        roughness_range=(0.82, 0.96),
        normal_strength=1.15,
        bump_strength=0.18,
        ao_strength=0.65,
    )

    # Dark anodized bronze architectural aluminum (mullions, reveal trims, louver frames)
    m_bronze = bpy.data.materials.new("Mat_Bronze_Anodized")
    bsdf = m_bronze.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.11, 0.085, 0.065, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.92
    bsdf.inputs["Roughness"].default_value = 0.26
    mats["bronze"] = m_bronze

    # Grout / shadow gap matte dark charcoal
    m_gap = bpy.data.materials.new("Mat_ShadowGap")
    bsdf = m_gap.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.04, 0.038, 0.036, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88
    mats["shadow_gap"] = m_gap

    # Architectural Cycles Glass (Pro ArchViz shader: crisp Fresnel sky reflections + zero shadow noise!)
    m_glass = bpy.data.materials.new("Mat_ArchGlass")
    nt = m_glass.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.14
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.inputs["Color"].default_value = (0.94, 0.97, 0.96, 1.0)
    glossy = nt.nodes.new("ShaderNodeBsdfGlossy")
    glossy.inputs["Color"].default_value = (0.95, 0.98, 1.0, 1.0)
    glossy.inputs["Roughness"].default_value = 0.008
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix_sh = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lw.outputs["Fresnel"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(glossy.outputs["BSDF"], mix.inputs[2])
    # Shadow rays pass straight through glass -> crystal-clean sunlight indoors!
    nt.links.new(lp.outputs["Is Shadow Ray"], mix_sh.inputs["Fac"])
    nt.links.new(mix.outputs["Shader"], mix_sh.inputs[1])
    nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[2])
    nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
    mats["glass"] = m_glass

    # Physically Translucent Sheer Linen Curtain (glows warmly when backlit by sunset!)
    m_sheer = bpy.data.materials.new("Mat_Sheer_Linen")
    nt = m_sheer.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (6.0, 6.0, 6.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    # Fine linen weave procedural micro-grid + soft warm translucency
    wave_u = nt.nodes.new("ShaderNodeTexWave")
    wave_u.wave_type = "BANDS"
    wave_u.bands_direction = "X"
    wave_u.inputs["Scale"].default_value = 42.0
    wave_u.inputs["Distortion"].default_value = 1.2
    nt.links.new(mp.outputs["Vector"], wave_u.inputs["Vector"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.95, 0.91, 0.84, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.84
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.65
        bsdf.inputs["Sheen Roughness"].default_value = 0.5

    transl = nt.nodes.new("ShaderNodeBsdfTranslucent")
    transl.inputs["Color"].default_value = (1.0, 0.92, 0.80, 1.0)

    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.inputs["Color"].default_value = (0.98, 0.96, 0.92, 1.0)

    mix1 = nt.nodes.new("ShaderNodeMixShader")
    mix1.inputs["Fac"].default_value = 0.45  # Mix matte linen + glowing backlit translucency
    nt.links.new(bsdf.outputs["BSDF"], mix1.inputs[1])
    nt.links.new(transl.outputs["BSDF"], mix1.inputs[2])

    mix2 = nt.nodes.new("ShaderNodeMixShader")
    mix2.inputs["Fac"].default_value = 0.48  # Semi-sheer transparency seeing ocean & pool through!
    nt.links.new(mix1.outputs["Shader"], mix2.inputs[1])
    nt.links.new(transp.outputs["BSDF"], mix2.inputs[2])

    bmp = nt.nodes.new("ShaderNodeBump")
    bmp.inputs["Strength"].default_value = 0.08
    bmp.inputs["Distance"].default_value = 0.002
    nt.links.new(wave_u.outputs["Fac"], bmp.inputs["Height"])
    nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bmp.outputs["Normal"], transl.inputs["Normal"])

    nt.links.new(mix2.outputs["Shader"], out.inputs["Surface"])
    mats["sheer_linen"] = m_sheer

    # Infinity Pool Water (Physically raytraced Cycles Glass + realistic liquid breeze ripples + teal absorption)
    m_pool = bpy.data.materials.new("Mat_InfinityPool_Water")
    nt = m_pool.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.2
    n1.inputs["Detail"].default_value = 6.0
    n1.inputs["Roughness"].default_value = 0.46
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])

    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 9.5
    n2.inputs["Detail"].default_value = 5.0
    n2.inputs["Roughness"].default_value = 0.52
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])

    mix_n = nt.nodes.new("ShaderNodeMix")
    mix_n.data_type = "FLOAT"
    mix_n.inputs["Factor"].default_value = 0.38
    nt.links.new(n1.outputs["Fac"], mix_n.inputs[2])
    nt.links.new(n2.outputs["Fac"], mix_n.inputs[3])

    bmp = nt.nodes.new("ShaderNodeBump")
    bmp.inputs["Strength"].default_value = 0.055
    bmp.inputs["Distance"].default_value = 0.018
    nt.links.new(mix_n.outputs[0], bmp.inputs["Height"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.78, 0.94, 0.95, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.012
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Transmission Weight"].default_value = 0.98
    nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    vol = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol.inputs["Color"].default_value = (0.28, 0.72, 0.78, 1.0)
    vol.inputs["Density"].default_value = 0.45
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    mats["pool_water"] = m_pool

    # Deep Ocean Horizon Surface (Z = -6.5m, rich Mediterranean twilight blue-gold shimmer)
    m_ocean = bpy.data.materials.new("Mat_Deep_Ocean")
    nt = m_ocean.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    swell = nt.nodes.new("ShaderNodeTexNoise")
    swell.inputs["Scale"].default_value = 0.09
    swell.inputs["Detail"].default_value = 8.0
    swell.inputs["Roughness"].default_value = 0.60
    nt.links.new(tc.outputs["Object"], swell.inputs["Vector"])

    chop = nt.nodes.new("ShaderNodeTexNoise")
    chop.inputs["Scale"].default_value = 0.72
    chop.inputs["Detail"].default_value = 6.0
    chop.inputs["Roughness"].default_value = 0.55
    nt.links.new(tc.outputs["Object"], chop.inputs["Vector"])

    mix_o = nt.nodes.new("ShaderNodeMix")
    mix_o.data_type = "FLOAT"
    mix_o.inputs["Factor"].default_value = 0.42
    nt.links.new(swell.outputs["Fac"], mix_o.inputs[2])
    nt.links.new(chop.outputs["Fac"], mix_o.inputs[3])

    bmp = nt.nodes.new("ShaderNodeBump")
    bmp.inputs["Strength"].default_value = 0.22
    bmp.inputs["Distance"].default_value = 0.28
    nt.links.new(mix_o.outputs[0], bmp.inputs["Height"])

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.012, 0.032, 0.056, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.055
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Specular IOR Level"].default_value = 0.68
    nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["ocean"] = m_ocean

    # Warm 2700K Cove LED Emitter & Warm Hearth Ember Glow
    def make_emissive(name, color, strength):
        m = bpy.data.materials.new(name)
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = (*color, 1.0)
        em.inputs["Strength"].default_value = strength
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
        return m

    mats["led_2700k"] = make_emissive("Mat_LED_2700K", (1.0, 0.72, 0.42), 14.0)
    mats["fire_ember"] = make_emissive("Mat_Fire_Ember", (1.0, 0.34, 0.06), 28.0)
    return mats


# ==============================================================================
# 4. ARCHITECTURAL GEOMETRY HELPERS (REAL BEVELS + PLEATED CURTAINS)
# ==============================================================================
def add_arch_box(name, loc, size, mat, col, bevel=0.008, bevel_segs=3, rot_deg=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    obj.data.materials.append(mat)

    if bevel > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = bevel_segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        # Smooth shading only on beveled edges via WeightedNormal or sharp base
        for poly in obj.data.polygons:
            poly.use_smooth = True
        try:
            wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
            wn.keep_sharp = False
        except Exception:
            pass
    return obj


def add_sheer_curtain(name, x_start, x_end, y_pos, z_bot, z_top, mat, col, waves=14, amp=0.075, breeze=0.06):
    """High-resolution wavy sheer linen curtain panel with natural fabric drape & ocean breeze curve."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    nx = max(64, waves * 10)
    nz = 24
    bm = bmesh.new()
    verts = []
    width = x_end - x_start
    height = z_top - z_bot

    for iz in range(nz + 1):
        vz = iz / nz  # 0=bottom, 1=top
        z = z_bot + vz * height
        row = []
        # Curtain gathers tightly at top track and flares subtly & billows gently in breeze near bottom
        flare = 1.0 + 0.14 * (1.0 - vz)
        breeze_curve = math.sin((1.0 - vz) * math.pi * 0.85) * breeze
        for ix in range(nx + 1):
            ux = ix / nx
            x = x_start + ux * width
            # Multi-harmonic realistic pinch-pleat folds (non-uniform organic waves!)
            phase = ux * waves * math.tau
            fold = (
                math.sin(phase) * amp * flare
                + math.sin(phase * 2.0 + 0.7) * (amp * 0.22)
                + math.sin(ux * math.pi) * breeze_curve
            )
            y = y_pos + fold
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)

    for iz in range(nz):
        for ix in range(nx):
            bm.faces.new((verts[iz][ix], verts[iz][ix + 1], verts[iz + 1][ix + 1], verts[iz + 1][ix]))

    bm.to_mesh(mesh)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def add_area_light(name, loc, rot_deg, size_x, size_y, energy, color, col, spread_deg=110.0, shape="RECTANGLE"):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = shape
    ld.size = size_x
    if shape == "RECTANGLE":
        ld.size_y = size_y
    ld.energy = energy
    ld.color = color
    ld.spread = math.radians(spread_deg)
    obj = bpy.data.objects.new(name, ld)
    col.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return obj


# ==============================================================================
# 5. BUILD MASTER PHOTOREALISTIC CLIFF VILLA & INTERIOR LIVING PAVILION
# ==============================================================================
def build_scene(scene):
    col_arch = bpy.data.collections.new("01_Architecture")
    col_env = bpy.data.collections.new("02_Cliff_Ocean_Flora")
    col_furn = bpy.data.collections.new("03_Hero_Furniture")
    col_light = bpy.data.collections.new("04_Arch_Lighting")
    for c in (col_arch, col_env, col_furn, col_light):
        scene.collection.children.link(c)

    mats = build_archviz_materials()

    # ------------------------------------------------------------------
    # A. OCEAN HORIZON & PHOTOGRAMMETRY COASTAL CLIFFS
    # ------------------------------------------------------------------
    # Vast deep ocean plane to horizon (Z = -6.5m below the cantilevered cliff!)
    bpy.ops.mesh.primitive_plane_add(size=1800.0, location=(0.0, -520.0, -6.5))
    ocean = bpy.context.active_object
    ocean.name = "Ocean_Horizon"
    ocean.data.materials.append(mats["ocean"])
    col_env.objects.link(ocean)
    scene.collection.objects.unlink(ocean)

    # Real photogrammetry coastal cliff foundation strictly BELOW the villa plinth (Z top = -0.58m!)
    # coastal_cliff_01_LOD0 native size = 92 x 11 x 10.3 m -> scale=0.60 gives 55 x 6.6 x 6.2 m!
    append_polyhaven_model(
        "coastal_cliff_01", "Cliff_Main_Ridge",
        location=(2.0, 2.2, -6.78), rotation_deg=(0, 0, -4), scale=0.60,
        collection=col_env, only_names=["coastal_cliff_01_LOD0"],
    )
    # (Open uninterrupted ocean horizon — keeps the infinity pool melting cleanly into the sunset sea!)
    # Photogrammetry volcanic sea reefs emerging from the deep ocean below the cliff drop-off!
    # coast_rocks_01_LOD0 native size = 59.5 x 42.5 x 3.29 m -> scale=0.32 gives 19 x 13.6 x 1.05 m
    append_polyhaven_model(
        "coast_rocks_01", "Sea_Reef_Left",
        location=(-18.5, -16.0, -7.15), rotation_deg=(0, 0, 22), scale=0.34,
        collection=col_env, only_names=["coast_rocks_01_LOD0"],
    )
    append_polyhaven_model(
        "coast_rocks_01", "Sea_Reef_Right",
        location=(19.5, -18.5, -7.25), rotation_deg=(0, 0, -110), scale=0.32,
        collection=col_env, only_names=["coast_rocks_01_LOD0"],
    )
    # Sculptural foreground cliff rock terrace on the far-left anchoring the villa's left edge
    append_polyhaven_model(
        "coast_rocks_01", "Cliff_Terrace_Left_Anchor",
        location=(-14.5, 2.2, -2.55), rotation_deg=(2, -5, 14), scale=0.30,
        collection=col_env, only_names=["coast_rocks_01_LOD0"],
    )

    # Dark concrete structural retaining piers anchoring cantilever into cliff
    add_arch_box("Pier_Left", (-5.4, 0.2, -4.6), (1.3, 4.2, 8.2), mats["concrete_dark"], col_arch, bevel=0.02)
    add_arch_box("Pier_Right", (5.6, 0.4, -4.6), (1.5, 4.8, 8.2), mats["concrete_dark"], col_arch, bevel=0.02)

    # ------------------------------------------------------------------
    # B. CANTILEVERED PLINTH (PROPER POOL CUTOUT!), BEVELED TRAVERTINE & INFINITY POOL
    # ------------------------------------------------------------------
    # Split structural concrete plinth cleanly AROUND the recessed infinity pool (X in [-7.6..3.6], Y in [-5.4..-1.5])!
    # 1) Main rear building plinth (Y = -1.48 .. +6.8, Z = -0.62 .. -0.04)
    add_arch_box("Plinth_Rear_Main", (0.2, 2.66, -0.33), (17.6, 8.28, 0.58), mats["concrete_dark"], col_arch, bevel=0.014)
    # 2) Right cantilevered teak terrace plinth (X = 3.68 .. 9.0, Y = -5.50 .. -1.48)
    add_arch_box("Plinth_Right_Terrace", (6.34, -3.49, -0.33), (5.32, 4.02, 0.58), mats["concrete_dark"], col_arch, bevel=0.014)
    # 3) Left pool coping wing plinth (X = -8.6 .. -7.68, Y = -5.50 .. -1.48)
    add_arch_box("Plinth_Left_Wing", (-8.14, -3.49, -0.33), (0.92, 4.02, 0.58), mats["concrete_dark"], col_arch, bevel=0.014)
    # 4) Cantilevered concrete underside shell beneath the recessed pool basin (Z = -1.28 .. -1.04)
    add_arch_box("Plinth_Pool_Belly", (-1.9, -3.48, -1.16), (12.2, 4.35, 0.24), mats["concrete_dark"], col_arch, bevel=0.014)
    # 5) Undercut dark structural shadow beam
    add_arch_box("Plinth_Undercut_Shadow", (0.2, 1.4, -0.92), (15.8, 8.2, 0.42), mats["concrete_smooth"], col_arch, bevel=0.01)

    # Recessed dark grout sub-beds ONLY under travertine zones (leaving pool wide open!)
    add_arch_box("Floor_Grout_Rear", (0.2, 2.55, -0.04), (17.2, 8.0, 0.04), mats["shadow_gap"], col_arch, bevel=0.0)
    add_arch_box("Floor_Grout_Left", (-8.1, -3.45, -0.04), (0.88, 4.0, 0.04), mats["shadow_gap"], col_arch, bevel=0.0)

    # Individual beveled large-format travertine slabs inside living room & right/rear terrace
    slab_w, slab_d, gap = 1.48, 1.48, 0.008
    # Interior living & right terrace grid (skip pool cutout: X in [-7.6..3.6], Y in [-5.3..-1.5])
    idx = 0
    x_cur = -7.6
    while x_cur < 8.4:
        y_cur = -5.4
        while y_cur < 6.4:
            cx = x_cur + slab_w * 0.5
            cy = y_cur + slab_d * 0.5
            in_pool = (-7.65 < cx < 3.65) and (-5.45 < cy < -1.45)
            in_teak = (3.65 <= cx < 8.4) and (-5.45 < cy < -1.15)
            if not in_pool and not in_teak:
                add_arch_box(
                    f"Travertine_Slab_{idx:03d}",
                    (cx, cy, -0.018),
                    (slab_w - gap, slab_d - gap, 0.036),
                    mats["travertine_floor"],
                    col_arch,
                    bevel=0.004,
                    bevel_segs=2,
                )
                idx += 1
            y_cur += slab_d
        x_cur += slab_w

    # Real individual beveled Teak Sun Deck planks beside pool (X = 3.7..8.5, Y = -5.4..-1.2)
    plank_w = 0.21
    for i in range(22):
        px = 3.82 + i * (plank_w + 0.008)
        add_arch_box(
            f"Teak_Plank_{i:02d}",
            (px, -3.3, -0.014),
            (plank_w, 4.18, 0.028),
            mats["teak_deck"],
            col_arch,
            bevel=0.004,
            bevel_segs=2,
        )

    # Cantilevered Infinity Pool Basin & Chamfered Coping
    pool_cx, pool_cy = -2.0, -3.45
    pool_w, pool_d = 11.2, 3.85
    # Pool dark volcanic slate basin floor & walls (Z = -1.15 to -0.02)
    add_arch_box("Pool_Floor_Slate", (pool_cx, pool_cy, -1.08), (pool_w, pool_d, 0.14), mats["pool_slate"], col_arch, bevel=0.01)
    add_arch_box("Pool_Wall_Back", (pool_cx, -1.48, -0.58), (pool_w + 0.24, 0.16, 1.12), mats["pool_slate"], col_arch, bevel=0.01)
    add_arch_box("Pool_Wall_Left", (-7.68, pool_cy, -0.58), (0.20, pool_d + 0.20, 1.12), mats["concrete_smooth"], col_arch, bevel=0.012)
    add_arch_box("Pool_Wall_Right", (3.68, pool_cy, -0.58), (0.18, pool_d + 0.20, 1.12), mats["concrete_smooth"], col_arch, bevel=0.012)
    # Knife-edge Infinity Weir Lip (ocean side Y = -5.40, top sits 2cm below water surface!)
    add_arch_box("Pool_Infinity_Weir", (pool_cx, -5.40, -0.60), (pool_w + 0.28, 0.18, 1.10), mats["concrete_smooth"], col_arch, bevel=0.012)
    # Recessed underwater steps inside right end of pool
    add_arch_box("Pool_Step_1", (3.15, -2.25, -0.32), (0.85, 1.40, 0.24), mats["pool_slate"], col_arch, bevel=0.008)
    add_arch_box("Pool_Step_2", (2.60, -2.25, -0.60), (0.85, 1.40, 0.24), mats["pool_slate"], col_arch, bevel=0.008)

    # Physically Raytraced Pool Water Volume (solid slab from Z=-0.98 to Z=-0.035 for true volume absorption!)
    add_arch_box("Pool_Water_Volume", (pool_cx, pool_cy - 0.04, -0.51), (pool_w + 0.04, pool_d + 0.12, 0.95), mats["pool_water"], col_arch, bevel=0.006, bevel_segs=2)

    # ------------------------------------------------------------------
    # C. SOARING CANTILEVERED ROOF, SLATTED WALNUT SOFFIT & ARCHITECTURAL WALLS
    # ------------------------------------------------------------------
    # Dramatic Cantilevered Dark Concrete Roof Fascia (Z = 3.56..4.18, reaches over pool!)
    add_arch_box("Roof_Concrete_Main", (0.3, 1.25, 3.88), (16.8, 10.2, 0.56), mats["concrete_dark"], col_arch, bevel=0.014)
    # Recessed dark bronze architectural drip edge & shadow reveal
    add_arch_box("Roof_Bronze_Reveal", (0.3, 1.25, 3.57), (16.5, 9.9, 0.06), mats["bronze"], col_arch, bevel=0.004)
    # Dark acoustic plenum backing above walnut soffit battens (gives deep shadows between slats!)
    add_arch_box("Soffit_Acoustic_Plenum", (0.2, 1.15, 3.52), (15.8, 9.4, 0.04), mats["shadow_gap"], col_arch, bevel=0.0)

    # 44 Individual Beveled Smoked Walnut Soffit Battens running seamlessly indoors -> outdoors!
    for i in range(44):
        bx = -7.3 + i * 0.35
        add_arch_box(
            f"Soffit_Walnut_Batten_{i:02d}",
            (bx, 1.15, 3.455),
            (0.24, 9.25, 0.07),
            mats["walnut_smoked"],
            col_arch,
            bevel=0.005,
            bevel_segs=2,
        )

    # Architectural Left Side Enclosure Wall (warm limewash plaster interior + concrete exterior)
    add_arch_box("Wall_Left_Concrete", (-7.15, 2.55, 1.78), (0.48, 7.1, 3.56), mats["concrete_dark"], col_arch, bevel=0.012)
    add_arch_box("Wall_Left_Plaster_Liner", (-6.88, 2.75, 1.76), (0.08, 6.4, 3.44), mats["plaster_warm"], col_arch, bevel=0.006)

    # Architectural Rear Spine Wall (Y = +5.75)
    # Left Limewash Plaster Gallery Wall (X = -6.9..+0.2)
    add_arch_box("Wall_Back_Plaster", (-3.35, 5.72, 1.78), (7.2, 0.36, 3.56), mats["plaster_warm"], col_arch, bevel=0.008)
    # Recessed ceiling linear LED cove slot along back wall
    add_arch_box("Cove_LED_Strip_Back", (-0.5, 5.48, 3.44), (11.8, 0.04, 0.025), mats["led_2700k"], col_arch, bevel=0.0)
    add_arch_box("Cove_LED_Strip_Left", (-6.78, 2.6, 3.44), (0.04, 5.6, 0.025), mats["led_2700k"], col_arch, bevel=0.0)

    # Right Feature Wall: Fluted Smoked Walnut Ribbed Paneling (X = 0.2..5.5, Y = 5.55) + Plaster Return to Pier (X = 5.5..7.15)
    add_arch_box("Wall_Back_Walnut_Core", (3.65, 5.75, 1.78), (7.1, 0.36, 3.56), mats["plaster_warm"], col_arch, bevel=0.008)
    for i in range(50):
        rx = 0.25 + i * 0.108
        add_arch_box(
            f"Fluted_Walnut_Rib_{i:02d}",
            (rx, 5.53, 1.76),
            (0.068, 0.075, 3.46),
            mats["walnut_smoked"],
            col_arch,
            bevel=0.005,
            bevel_segs=2,
        )

    # Minimalist Architectural Basalt Linear Hearth Fireplace (X = 0.6..4.4, Y = 5.10, Z = 0.0..0.46)
    add_arch_box("Hearth_Plinth_Basalt", (2.5, 5.10, 0.23), (4.2, 0.88, 0.46), mats["concrete_smooth"], col_arch, bevel=0.009)
    add_arch_box("Hearth_Firebox_Recess", (2.5, 5.05, 0.45), (1.75, 0.32, 0.06), mats["shadow_gap"], col_arch, bevel=0.004)
    # Glowing fire ember bed inside linear burner
    add_arch_box("Hearth_Embers", (2.5, 5.05, 0.465), (1.42, 0.14, 0.03), mats["fire_ember"], col_arch, bevel=0.008)

    # Sculptural Right Cantilever Wing Wall + Vertical Walnut/Bronze Sun-Breaker Louvers!
    add_arch_box("Wall_Right_Concrete_Pier", (7.15, 3.45, 1.78), (0.56, 4.9, 3.56), mats["concrete_dark"], col_arch, bevel=0.014)
    add_arch_box("Col_Corner_Slender_Right", (6.95, -2.55, 1.78), (0.34, 0.34, 3.56), mats["concrete_dark"], col_arch, bevel=0.012)
    # 14 Architectural Vertical Timber Louver Fins on the East Terrace casting golden striped shadows!
    for i in range(14):
        ly = -2.15 + i * 0.22
        add_arch_box(
            f"Terrace_Louver_{i:02d}",
            (6.95, ly, 1.76),
            (0.24, 0.055, 3.46),
            mats["walnut_smoked"],
            col_arch,
            bevel=0.005,
            bevel_segs=2,
            rot_deg=(0, 0, -24),
        )

    # ------------------------------------------------------------------
    # D. FLOOR-TO-CEILING BRONZE GLAZING & BILLOWY BACKLIT SHEER LINEN CURTAINS
    # ------------------------------------------------------------------
    # Slim recessed floor & ceiling anodized bronze tracks (Y = -0.58)
    add_arch_box("Glass_Track_Top", (-0.1, -0.58, 3.40), (13.9, 0.12, 0.07), mats["bronze"], col_arch, bevel=0.003)
    add_arch_box("Glass_Track_Bot", (-0.1, -0.58, 0.015), (13.9, 0.12, 0.03), mats["bronze"], col_arch, bevel=0.003)

    # Fixed glass panels on left (-6.85..-2.15) & right (+2.85..+6.75); center (-2.15..+2.85) slid wide OPEN!
    mullion_xs = [-6.82, -4.48, -2.15, 2.85, 4.82, 6.76]
    for i, mx in enumerate(mullion_xs):
        add_arch_box(f"Glass_Mullion_{i}", (mx, -0.58, 1.71), (0.048, 0.09, 3.40), mats["bronze"], col_arch, bevel=0.003)

    add_arch_box("Glass_Pane_Left1", (-5.65, -0.58, 1.71), (2.30, 0.016, 3.36), mats["glass"], col_arch, bevel=0.0)
    add_arch_box("Glass_Pane_Left2", (-3.32, -0.58, 1.71), (2.30, 0.016, 3.36), mats["glass"], col_arch, bevel=0.0)
    add_arch_box("Glass_Pane_Right1", (3.84, -0.58, 1.71), (1.92, 0.016, 3.36), mats["glass"], col_arch, bevel=0.0)
    add_arch_box("Glass_Pane_Right2", (5.79, -0.58, 1.71), (1.90, 0.016, 3.36), mats["glass"], col_arch, bevel=0.0)

    # Billowy Translucent Sheer Linen Curtains (parted wider in center so exterior sees glowing lounge clearly!)
    add_sheer_curtain("Curtain_Sheer_Left", -6.75, -3.55, -0.34, 0.01, 3.41, mats["sheer_linen"], col_arch, waves=14, amp=0.072, breeze=0.09)
    add_sheer_curtain("Curtain_Sheer_Right", 3.15, 6.65, -0.34, 0.01, 3.41, mats["sheer_linen"], col_arch, waves=14, amp=0.068, breeze=0.07)

    # Subtle recessed warm step wash under pool rim lip (softer & cleaner than harsh exposed bar)
    add_arch_box("Terrace_Edge_LED", (-2.0, -1.42, -0.045), (10.8, 0.025, 0.016), mats["led_2700k"], col_arch, bevel=0.0)

    # ------------------------------------------------------------------
    # E. HERO SCANNED INTERIOR FURNITURE, RUG & MICRO-PROPS (POLY HAVEN CC0)
    # ------------------------------------------------------------------
    # Textured Woven Bouclé Area Rug grounding the lounge zone
    add_arch_box("Area_Rug_Boucle", (-0.35, 2.45, 0.012), (5.6, 3.8, 0.024), mats["rug_boucle"], col_furn, bevel=0.010, bevel_segs=3)

    # Hero Modern Sofa (facing -Y toward ocean & infinity pool!)
    append_polyhaven_model("sofa_03", "Hero_Sofa_03", location=(-0.55, 3.72, 0.024), rotation_deg=(0, 0, 0), target_height=0.84, collection=col_furn)
    # Sculpted cloth throw pillows nested naturally against the sofa backrest
    append_polyhaven_model("throw_pillows_01", "Hero_Throw_Pillows", location=(-1.12, 3.68, 0.39), rotation_deg=(0, 0, 8), target_height=0.39, collection=col_furn)

    # Designer Mid-Century Lounge Armchair angled invitingly toward coffee table & sofa!
    append_polyhaven_model("mid_century_lounge_chair", "Hero_Lounge_Chair", location=(1.18, 2.05, 0.024), rotation_deg=(0, 0, 128), target_height=0.84, collection=col_furn)

    # Hero Modern Coffee Table + Curated ArchViz Micro-Props (ceramics, carved bowl)
    append_polyhaven_model("modern_coffee_table_01", "Hero_Coffee_Table", location=(-0.45, 1.98, 0.024), rotation_deg=(0, 0, 0), target_height=0.42, collection=col_furn)
    append_polyhaven_model("ceramic_vase_01", "Prop_Vase_Table", location=(-0.74, 1.95, 0.44), rotation_deg=(0, 0, 22), target_height=0.28, collection=col_furn)
    append_polyhaven_model("wooden_bowl_01", "Prop_Bowl_Table", location=(-0.06, 2.02, 0.44), rotation_deg=(0, 0, -15), target_height=0.10, collection=col_furn)

    # Modern Wooden Architectural Credenza against left limewash gallery wall + sculptural ceramic vase
    append_polyhaven_model("modern_wooden_cabinet", "Hero_Credenza", location=(-3.95, 5.18, 0.0), rotation_deg=(0, 0, 0), target_height=0.82, collection=col_furn)
    append_polyhaven_model("ceramic_vase_03", "Prop_Vase_Credenza", location=(-4.35, 5.18, 0.82), rotation_deg=(0, 0, 35), target_height=0.38, collection=col_furn)

    # Sculptural Modern Ceiling Pendant above coffee table
    append_polyhaven_model("modern_ceiling_lamp_01", "Hero_Ceiling_Lamp", location=(-0.45, 2.05, 2.38), rotation_deg=(0, 0, 0), target_height=1.08, collection=col_furn)

    # Minimalist Teak Poolside Sun Deck Accent (sculptural low concrete fire bowl + side table!)
    add_arch_box("Deck_Side_Plinth", (5.45, -3.15, 0.18), (0.85, 0.85, 0.36), mats["concrete_smooth"], col_furn, bevel=0.015)
    append_polyhaven_model("ceramic_vase_03", "Prop_Deck_Sculpture", location=(5.45, -3.15, 0.36), rotation_deg=(0, 0, 15), target_height=0.44, collection=col_furn)

    # ------------------------------------------------------------------
    # F. REAL BOTANICAL TREES & ARCHITECTURAL FLORA (CLEAN SINGLE LOD0 VARIANTS!)
    # ------------------------------------------------------------------
    # Indoor sculptural Pachira tree (single tall variant _d!) placed in a dark stoneware architectural planter!
    add_arch_box("Planter_Pachira_Inner", (-5.65, 4.45, 0.24), (0.56, 0.56, 0.48), mats["concrete_smooth"], col_furn, bevel=0.014)
    append_polyhaven_model(
        "pachira_aquatica_01", "Flora_Indoor_Pachira",
        location=(-5.65, 4.45, 0.44), rotation_deg=(0, 0, 32), target_height=1.85,
        collection=col_env, only_names=["pachira_aquatica_01_leaves_d", "pachira_aquatica_01_bark_d"],
    )
    append_polyhaven_model("potted_plant_01", "Flora_Indoor_Right", location=(3.65, 0.65, 0.0), rotation_deg=(0, 0, -45), target_height=1.22, collection=col_env)
    add_arch_box("Planter_Calathea", (-5.65, 0.42, 0.16), (0.44, 0.44, 0.32), mats["concrete_smooth"], col_furn, bevel=0.012)
    append_polyhaven_model(
        "calathea_orbifolia_01", "Flora_Terrace_Pot",
        location=(-5.65, 0.42, 0.30), rotation_deg=(0, 0, 18), target_height=0.58,
        collection=col_env, only_names=["calathea_orbifolia_01_a"],
    )

    # Real Coastal Mediterranean Trees framing the cliffside villa (ONLY clean LOD0 tree, zero prototype sprites!)
    append_polyhaven_model(
        "island_tree_02", "Tree_Cliff_Left_Hero",
        location=(-9.8, -0.8, -0.85), rotation_deg=(0, 0, 28), target_height=5.2,
        collection=col_env, only_names=["island_tree_02_LOD0"],
    )
    append_polyhaven_model(
        "island_tree_02", "Tree_Cliff_Right_Back",
        location=(9.6, 2.2, -0.80), rotation_deg=(0, 0, -115), target_height=5.8,
        collection=col_env, only_names=["island_tree_02_LOD0"],
    )

    # Cliffside crevice shrubs & ferns (clean single LOD0 variants!)
    append_polyhaven_model(
        "shrub_02", "Shrub_Left_1",
        location=(-9.2, -3.4, -0.75), rotation_deg=(0, 0, 15), target_height=1.45,
        collection=col_env, only_names=["shrub_02_c_LOD0"],
    )
    append_polyhaven_model(
        "shrub_02", "Shrub_Right_1",
        location=(9.1, -2.0, -0.70), rotation_deg=(0, 0, 140), target_height=1.35,
        collection=col_env, only_names=["shrub_02_a_LOD0"],
    )
    append_polyhaven_model(
        "fern_02", "Fern_Left_Edge",
        location=(-8.4, -2.2, -0.55), rotation_deg=(0, 0, 48), target_height=0.62,
        collection=col_env, only_names=["fern_02_b"],
    )
    append_polyhaven_model(
        "fern_02", "Fern_Right_Edge",
        location=(8.5, -3.6, -0.55), rotation_deg=(0, 0, -65), target_height=0.68,
        collection=col_env, only_names=["fern_02_c"],
    )

    # ------------------------------------------------------------------
    # G. LAYERED ARCHITECTURAL LIGHTING (WARM 2700K INTERIOR GLOW VS COOL-GOLDEN DUSK)
    # ------------------------------------------------------------------
    warm_2700 = (1.0, 0.72, 0.44)
    warm_2900 = (1.0, 0.78, 0.54)
    ember_2200 = (1.0, 0.45, 0.14)

    # 1. Ceiling recessed cove wall-grazers (soft downward wash across limewash plaster & fluted walnut!)
    add_area_light("Light_Cove_Back_Left", (-3.2, 5.25, 3.38), (12, 0, 0), 5.6, 0.18, 220.0, warm_2700, col_light, spread_deg=85)
    add_area_light("Light_Cove_Back_Right", (2.6, 5.25, 3.38), (12, 0, 0), 4.6, 0.18, 210.0, warm_2700, col_light, spread_deg=85)
    add_area_light("Light_Cove_LeftWall", (-6.55, 2.5, 3.38), (0, -14, 0), 0.18, 5.0, 140.0, warm_2700, col_light, spread_deg=85)

    # 2. Focused Architectural Downlights (narrow 55 deg beam creates warm pools on sofa, coffee table & rug!)
    add_area_light("Spot_Lounge_Center", (-0.35, 1.95, 3.34), (0, 0, 0), 0.35, 0.35, 165.0, warm_2900, col_light, spread_deg=60, shape="DISK")
    add_area_light("Spot_Sofa_Graze", (-0.35, 3.55, 3.34), (0, 0, 0), 0.35, 0.35, 130.0, warm_2700, col_light, spread_deg=65, shape="DISK")
    add_area_light("Spot_Chair_Accent", (-2.65, 2.05, 3.34), (0, 0, 0), 0.30, 0.30, 95.0, warm_2700, col_light, spread_deg=55, shape="DISK")

    # 3. Pendant warm interior core glow + Hearth ember glow
    p_light = bpy.data.lights.new("Light_Pendant_Core", type="POINT")
    p_light.energy = 65.0
    p_light.color = warm_2700
    p_light.shadow_soft_size = 0.22
    p_obj = bpy.data.objects.new("Light_Pendant_Core", p_light)
    col_light.objects.link(p_obj)
    p_obj.location = (-0.35, 1.95, 2.52)

    add_area_light("Light_Hearth_Glow", (2.5, 4.90, 0.56), (65, 0, 0), 1.35, 0.18, 75.0, ember_2200, col_light, spread_deg=115)

    # Underwater pool niche lights illuminating the deep dark-slate basin (hide glossy card reflections on water!)
    add_area_light("Light_Terrace_Soffit", (-1.5, -1.85, 3.36), (0, 0, 0), 7.5, 0.45, 165.0, warm_2700, col_light, spread_deg=90)
    for idx_pl, (pl_x, pl_e) in enumerate([(-5.0, 145.0), (-1.2, 145.0), (2.2, 130.0)], start=1):
        pl = add_area_light(f"Light_Pool_Underwater_{idx_pl}", (pl_x, -1.72, -0.58), (82, 0, 0), 0.65, 0.18, pl_e, (0.58, 0.90, 1.0), col_light, spread_deg=105)
        pl.visible_glossy = False
        pl.visible_transmission = False


# ==============================================================================
# 6. TWO-POINT ARCHITECTURAL CAMERAS (CANON TS-E TILT-SHIFT VERTICALS!)
# ==============================================================================
def create_arch_camera(name, loc, target, lens_mm, shift_y=0.0, fstop=4.0, col=None):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens_mm
    cam_data.sensor_width = 36.0
    cam_data.shift_y = shift_y
    cam_data.clip_start = 0.1
    cam_data.clip_end = 2500.0
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = fstop
    cam_data.dof.focus_distance = (Vector(target) - Vector(loc)).length

    cam_obj = bpy.data.objects.new(name, cam_data)
    (col or bpy.context.scene.collection).objects.link(cam_obj)
    cam_obj.location = loc

    # Aim horizontally on XY plane for true architectural 2-point vertical perspective!
    direction = Vector(target) - Vector(loc)
    # Keep pitch almost level (only tiny tilt) and use shift_y for architectural framing!
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()
    return cam_obj


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--out", required=True)
    ap.add_argument("--shot", choices=["all", "exterior", "interior"], default="all")
    args = ap.parse_args(argv)

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    t0 = time.time()
    configure_cycles_optix(scene, samples=args.samples, width=args.width, height=args.height)
    setup_hdri_world(scene, hdri_filename="table_mountain_2_puresky_4k.hdr", z_rot_deg=155.0, light_strength=1.05, bg_strength=0.62)
    build_scene(scene)
    print(f"[lookdev] Scene built in {time.time() - t0:.1f}s (objects={len(bpy.data.objects)})", flush=True)

    # Architectural Hero Shot 1: Low dramatic golden-hour exterior across clear infinity pool & cantilevered coastal cliff
    cam_ext = create_arch_camera(
        "Cam_Exterior_Hero",
        loc=(-10.8, -13.2, 2.05),
        target=(0.35, 1.05, 1.38),
        lens_mm=28.0,
        shift_y=0.05,
        fstop=5.6,
    )

    # Architectural Hero Shot 2: Intimate ArchDaily interior living pavilion looking across clear pool & open sunset ocean!
    cam_int = create_arch_camera(
        "Cam_Interior_Hero",
        loc=(-3.95, 4.65, 1.32),
        target=(0.85, -0.95, 1.15),
        lens_mm=24.0,
        shift_y=0.02,
        fstop=4.0,
    )

    shots = []
    if args.shot in ("all", "exterior"):
        shots.append(("lookdev_exterior_cycles.png", cam_ext))
    if args.shot in ("all", "interior"):
        shots.append(("lookdev_interior_cycles.png", cam_int))

    for fname, cam in shots:
        scene.camera = cam
        out_path = out_dir / fname
        scene.render.filepath = str(out_path)
        t_r = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[lookdev] Rendered {out_path.name} ({args.width}x{args.height} @ {args.samples} spp) in {time.time() - t_r:.1f}s", flush=True)


if __name__ == "__main__":
    main()
