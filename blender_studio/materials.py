"""
High-Craft Procedural PBR Material Library & Golden-Hour Physical Atmosphere for Blender 5.2 EEVEE Next.
All shaders are 100% procedural (zero external texture dependencies), tuned for AgX Filmic tone mapping
and EEVEE Next Screen-Space Raytraced GI + Reflections + Volumetrics.
"""
import math
import bpy


def _new_mat(name):
    if name in bpy.data.materials:
        mat = bpy.data.materials[name]
        mat.node_tree.nodes.clear()
        return mat
    mat = bpy.data.materials.new(name=name)
    # Blender 5.x enables node trees by default on new materials; ensure it exists
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.node_tree.nodes.clear()
    return mat


def _base_setup(mat):
    nt = mat.node_tree
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (220, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-860, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-660, 0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return nt, bsdf, out, mp


def make_board_concrete():
    """Architectural dark volcanic board-formed concrete with subtle formwork lines & micro-pitting."""
    mat = _new_mat("Mat_BoardConcrete")
    nt, bsdf, _, mp = _base_setup(mat)

    # Horizontal board-form bands via stretched noise + wave
    mp_band = nt.nodes.new("ShaderNodeMapping")
    mp_band.inputs["Scale"].default_value = (0.35, 0.35, 5.2)
    nt.links.new(mp.outputs["Vector"], mp_band.inputs["Vector"])

    noise_big = nt.nodes.new("ShaderNodeTexNoise")
    noise_big.inputs["Scale"].default_value = 1.6
    noise_big.inputs["Detail"].default_value = 8.0
    noise_big.inputs["Roughness"].default_value = 0.65
    nt.links.new(mp_band.outputs["Vector"], noise_big.inputs["Vector"])

    noise_fine = nt.nodes.new("ShaderNodeTexNoise")
    noise_fine.inputs["Scale"].default_value = 28.0
    noise_fine.inputs["Detail"].default_value = 10.0
    noise_fine.inputs["Roughness"].default_value = 0.72
    nt.links.new(mp.outputs["Vector"], noise_fine.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.095, 0.092, 0.090, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.195, 0.188, 0.178, 1.0)
    nt.links.new(noise_big.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    r_ramp = nt.nodes.new("ShaderNodeMapRange")
    r_ramp.inputs["To Min"].default_value = 0.56
    r_ramp.inputs["To Max"].default_value = 0.84
    nt.links.new(noise_fine.outputs["Fac"], r_ramp.inputs["Value"])
    nt.links.new(r_ramp.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.012
    nt.links.new(noise_fine.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_travertine():
    """Warm Italian honed Roman travertine marble with horizontal mineral veining & subtle silk sheen."""
    mat = _new_mat("Mat_Travertine")
    nt, bsdf, _, mp = _base_setup(mat)

    mp_v = nt.nodes.new("ShaderNodeMapping")
    mp_v.inputs["Scale"].default_value = (0.6, 0.6, 2.8)
    nt.links.new(mp.outputs["Vector"], mp_v.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 2.4
    wave.inputs["Distortion"].default_value = 5.5
    wave.inputs["Detail"].default_value = 6.0
    wave.inputs["Detail Roughness"].default_value = 0.65
    nt.links.new(mp_v.outputs["Vector"], wave.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.46, 0.39, 0.31, 1.0)
    e1 = ramp.color_ramp.elements.new(0.55)
    e1.color = (0.64, 0.57, 0.47, 1.0)
    ramp.color_ramp.elements[2].position = 0.86
    ramp.color_ramp.elements[2].color = (0.76, 0.70, 0.60, 1.0)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Coat Weight"].default_value = 0.22
    bsdf.inputs["Coat Roughness"].default_value = 0.18

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.005
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_teak_wood(name="Mat_TeakWood", dark=False):
    """Rich warm oiled Burma teak / smoked walnut linear wood planks for louvers, ceilings & floating stairs."""
    mat = _new_mat(name)
    nt, bsdf, _, mp = _base_setup(mat)

    mp_g = nt.nodes.new("ShaderNodeMapping")
    mp_g.inputs["Scale"].default_value = (0.45, 4.2, 0.45)
    nt.links.new(mp.outputs["Vector"], mp_g.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    wave.inputs["Scale"].default_value = 3.2
    wave.inputs["Distortion"].default_value = 4.2
    wave.inputs["Detail"].default_value = 5.0
    wave.inputs["Detail Roughness"].default_value = 0.55
    nt.links.new(mp_g.outputs["Vector"], wave.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    if dark:
        ramp.color_ramp.elements[0].color = (0.045, 0.024, 0.012, 1.0)
        ramp.color_ramp.elements[1].color = (0.125, 0.068, 0.032, 1.0)
    else:
        ramp.color_ramp.elements[0].color = (0.145, 0.068, 0.024, 1.0)
        ramp.color_ramp.elements[1].color = (0.310, 0.155, 0.058, 1.0)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.34 if not dark else 0.28
    bsdf.inputs["Coat Weight"].default_value = 0.28
    bsdf.inputs["Coat Roughness"].default_value = 0.20

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.07
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_champagne_bronze():
    """Brushed luxury champagne bronze metal for structural frames, chandelier & hardware."""
    mat = _new_mat("Mat_ChampagneBronze")
    nt, bsdf, _, mp = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (0.68, 0.54, 0.34, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.96
    bsdf.inputs["Roughness"].default_value = 0.22

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 80.0
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 0.18
    mr.inputs["To Max"].default_value = 0.30
    nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
    return mat


def make_dark_bronze():
    """Architectural matte oil-rubbed black bronze for slim curtain wall mullions."""
    mat = _new_mat("Mat_DarkBronze")
    _, bsdf, _, _ = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (0.06, 0.055, 0.048, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.88
    bsdf.inputs["Roughness"].default_value = 0.34
    return mat


def make_arch_glass():
    """Ultra-clear low-iron architectural glass with crisp sunset sky reflections."""
    mat = _new_mat("Mat_ArchGlass")
    _, bsdf, _, _ = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (0.76, 0.86, 0.90, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.02
    bsdf.inputs["IOR"].default_value = 1.50
    bsdf.inputs["Alpha"].default_value = 0.13
    bsdf.inputs["Specular IOR Level"].default_value = 0.90
    bsdf.inputs["Coat Weight"].default_value = 0.70
    bsdf.inputs["Coat Roughness"].default_value = 0.015
    mat.surface_render_method = "BLENDED"
    mat.use_transparent_shadow = False
    return mat


def make_pool_water():
    """Shimmering infinity-pool water with animated wind ripples & mirror sunset reflections."""
    mat = _new_mat("Mat_PoolWater")
    nt, bsdf, _, mp = _base_setup(mat)

    bsdf.inputs["Base Color"].default_value = (0.008, 0.090, 0.120, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.02
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Specular IOR Level"].default_value = 0.98
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.012
    bsdf.inputs["Alpha"].default_value = 0.86
    mat.surface_render_method = "BLENDED"
    mat.use_transparent_shadow = False

    # Animated 4D noise ripples driven smoothly by scene frame
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.noise_dimensions = "4D"
    n1.inputs["Scale"].default_value = 3.2
    n1.inputs["Detail"].default_value = 6.0
    n1.inputs["Roughness"].default_value = 0.50
    nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])

    drv = n1.inputs["W"].driver_add("default_value").driver
    drv.expression = "frame * 0.012"

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.088
    bump.inputs["Distance"].default_value = 0.020
    nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_pool_tile():
    """Deep volcanic emerald-slate tiles lining the infinity pool basin."""
    mat = _new_mat("Mat_PoolTile")
    nt, bsdf, _, mp = _base_setup(mat)
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 4.0
    brick.inputs["Color1"].default_value = (0.022, 0.085, 0.098, 1.0)
    brick.inputs["Color2"].default_value = (0.032, 0.110, 0.125, 1.0)
    brick.inputs["Mortar"].default_value = (0.012, 0.030, 0.035, 1.0)
    brick.inputs["Mortar Size"].default_value = 0.015
    nt.links.new(mp.outputs["Vector"], brick.inputs["Vector"])
    nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.22
    return mat


def make_ocean_water():
    """Deep twilight-sapphire ocean plane below the cliff catching golden sunset glints."""
    mat = _new_mat("Mat_Ocean")
    nt, bsdf, _, mp = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (0.012, 0.032, 0.055, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.09
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Specular IOR Level"].default_value = 0.90

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.noise_dimensions = "4D"
    n1.inputs["Scale"].default_value = 0.22
    n1.inputs["Detail"].default_value = 7.0
    n1.inputs["Roughness"].default_value = 0.55
    nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])
    drv = n1.inputs["W"].driver_add("default_value").driver
    drv.expression = "frame * 0.006"

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.24
    bump.inputs["Distance"].default_value = 0.18
    nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_basalt_cliff():
    """Rugged dark volcanic basalt cliff rock with stratified ledges & dry stone roughness."""
    mat = _new_mat("Mat_BasaltCliff")
    nt, bsdf, _, mp = _base_setup(mat)

    mp_s = nt.nodes.new("ShaderNodeMapping")
    mp_s.inputs["Scale"].default_value = (0.18, 0.18, 0.52)
    nt.links.new(mp.outputs["Vector"], mp_s.inputs["Vector"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 1.8
    nt.links.new(mp_s.outputs["Vector"], vor.inputs["Vector"])

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 12.0
    noise.inputs["Roughness"].default_value = 0.72
    nt.links.new(mp_s.outputs["Vector"], noise.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "FLOAT"
    mix.inputs["Factor"].default_value = 0.55
    nt.links.new(vor.outputs["Distance"], mix.inputs["A"])
    nt.links.new(noise.outputs["Fac"], mix.inputs["B"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.022, 0.020, 0.020, 1.0)
    ramp.color_ramp.elements[1].position = 0.82
    ramp.color_ramp.elements[1].color = (0.088, 0.078, 0.068, 1.0)
    nt.links.new(mix.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.88

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.72
    bump.inputs["Distance"].default_value = 0.18
    nt.links.new(mix.outputs["Result"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_fabric(name, color, roughness=0.88, sheen=0.45):
    """Tactile cream bouclé / terracotta / leather upholstery with fine weave micro-bump."""
    mat = _new_mat(name)
    nt, bsdf, _, mp = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Sheen Weight"].default_value = sheen
    bsdf.inputs["Sheen Roughness"].default_value = 0.65

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 65.0
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_glow(name, color=(1.0, 0.78, 0.46), strength=14.0):
    """Warm architectural LED cove / chandelier / firepit ember emission shader."""
    mat = _new_mat(name)
    _, bsdf, _, _ = _base_setup(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.25
    return mat


def make_foliage():
    """Mediterranean olive / architectural cypress foliage catching warm sunset rim light."""
    mat = _new_mat("Mat_Foliage")
    nt, bsdf, _, mp = _base_setup(mat)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 18.0
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.045, 0.088, 0.042, 1.0)
    ramp.color_ramp.elements[1].color = (0.115, 0.168, 0.082, 1.0)
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.58
    bsdf.inputs["Subsurface Weight"].default_value = 0.25
    return mat


def build_material_bank():
    return {
        "concrete":     make_board_concrete(),
        "travertine":   make_travertine(),
        "teak":         make_teak_wood("Mat_TeakWood", dark=False),
        "walnut":       make_teak_wood("Mat_DarkWalnut", dark=True),
        "bronze":       make_champagne_bronze(),
        "dark_bronze":  make_dark_bronze(),
        "glass":        make_arch_glass(),
        "pool_water":   make_pool_water(),
        "pool_tile":    make_pool_tile(),
        "ocean":        make_ocean_water(),
        "basalt":       make_basalt_cliff(),
        "boucle":       make_fabric("Mat_BoucleCream", (0.78, 0.74, 0.67), roughness=0.92, sheen=0.55),
        "terracotta":   make_fabric("Mat_Terracotta", (0.48, 0.19, 0.11), roughness=0.86, sheen=0.45),
        "leather":      make_fabric("Mat_CognacLeather", (0.30, 0.14, 0.06), roughness=0.42, sheen=0.15),
        "rug":          make_fabric("Mat_WoolRug", (0.58, 0.53, 0.46), roughness=0.96, sheen=0.35),
        "glow_led":     make_glow("Mat_GlowLED", (1.0, 0.78, 0.45), strength=14.0),
        "glow_halo":    make_glow("Mat_GlowHalo", (1.0, 0.84, 0.56), strength=22.0),
        "glow_fire":    make_glow("Mat_GlowFire", (1.0, 0.34, 0.05), strength=32.0),
        "foliage":      make_foliage(),
    }


def setup_golden_hour_world(scene):
    """Configure Blender 5.2 Physical Multiple-Scattering Golden-Hour Sunset Sky + EEVEE Next Raytracing."""
    # EEVEE Next Raytraced GI + Reflections + Shadows + Volumetrics
    scene.render.engine = "BLENDER_EEVEE"
    ee = scene.eevee
    ee.use_raytracing = True
    ee.ray_tracing_method = "SCREEN"
    ee.ray_tracing_options.resolution_scale = "2"
    ee.ray_tracing_options.screen_trace_quality = 0.55
    ee.ray_tracing_options.use_denoise = True
    ee.ray_tracing_options.denoise_spatial = True
    ee.ray_tracing_options.denoise_temporal = True
    ee.ray_tracing_options.denoise_bilateral = True
    ee.gi_diffuse_bounces = 2
    ee.use_shadows = True
    ee.shadow_pool_size = "512"
    ee.shadow_resolution_scale = 0.75
    ee.shadow_ray_count = 2
    ee.shadow_step_count = 6
    ee.taa_render_samples = 28
    ee.use_volumetric_shadows = True
    ee.volumetric_tile_size = "4"
    ee.volumetric_samples = 24
    ee.volumetric_start = 0.5
    ee.volumetric_end = 90.0

    # AgX Filmic Cinema Color Management — rich sunset contrast!
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - High Contrast"
    scene.view_settings.exposure = -0.52

    # Physical Multiple-Scattering Deep Golden-Hour Sunset Sky
    world = bpy.data.worlds.new("World_GoldenCliff")
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_size = math.radians(1.8)
    sky.sun_intensity = 1.15
    sky.sun_elevation = math.radians(5.6)   # Deep rich golden-hour sunset!
    sky.sun_rotation = math.radians(228.0)  # SW over ocean right through the 58 timber louvers!
    sky.altitude = 120.0
    sky.air_density = 1.55
    sky.ozone_density = 2.00

    bg.inputs["Strength"].default_value = 0.34
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = world

    # Crisp Dedicated Golden-Hour Sun Lamp matched to Sky azimuth/elevation for razor-sharp louver shadows & god-rays
    sun_data = bpy.data.lights.new("Sun_GoldenHour", type="SUN")
    sun_data.energy = 6.2
    sun_data.color = (1.0, 0.72, 0.42)
    sun_data.angle = math.radians(1.3)
    sun_obj = bpy.data.objects.new("Sun_GoldenHour", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(81.5), math.radians(6.0), math.radians(-136.0))

    # Subtle Warm Amber Volumetric Atmosphere Cube (clean golden shafts without washing out dark concrete/rock!)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(1.0, 0.0, 5.0))
    vol = bpy.context.active_object
    vol.name = "Env_VolumetricAtmosphere"
    vol.scale = (40.0, 32.0, 16.0)
    vol.display_type = "WIRE"
    vol_mat = _new_mat("Mat_GoldenHaze")
    vnt = vol_mat.node_tree
    vout = vnt.nodes.new("ShaderNodeOutputMaterial")
    vs = vnt.nodes.new("ShaderNodeVolumeScatter")
    vs.inputs["Color"].default_value = (1.0, 0.78, 0.50, 1.0)
    vs.inputs["Density"].default_value = 0.0014
    vs.inputs["Anisotropy"].default_value = 0.72
    vnt.links.new(vs.outputs["Volume"], vout.inputs["Volume"])
    vol.data.materials.append(vol_mat)

    return world, sun_obj, vol
