"""
Reusable Cycles OptiX Studio Review Renderer for SOLAVITA Asset-by-Asset Audit.
Runs inside Blender 5.2 (--background --python ...).
Produces crisp 4-panel (or 2-panel) studio comparison sheets with OIDN denoising & AgX Filmic.
"""
import math
import os
import bpy
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_ROOT = os.path.join(REPO_ROOT, "blender_studio", "asset_pack", "textures")
HDRI_PATH = os.path.join(REPO_ROOT, "public", "assets", "hdri", "interior_neutral_1k.hdr")


def configure_cycles_optix(samples=96, width=960, height=540):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    has_gpu = False
    for d in prefs.devices:
        if d.type == "OPTIX":
            d.use = True
            has_gpu = True
        else:
            d.use = False
    scene.cycles.device = "GPU" if has_gpu else "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 8
    scene.cycles.transparent_max_bounces = 8
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.15


def build_pbr_tex_material(name, folder, tint=(1.0, 1.0, 1.0), rough_scale=1.0,
                           normal_strength=0.65, clearcoat=0.0, clearcoat_rough=0.15,
                           uv_scale=2.0, metallic=0.0):
    """Creates a realistic Cycles + glTF-compatible PBR material from cached Poly Haven 2K textures."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    if clearcoat > 0:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = clearcoat_rough
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_dir = os.path.join(TEX_ROOT, folder)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    diff_p = os.path.join(tex_dir, "Diffuse.jpg")
    if os.path.exists(diff_p):
        img = bpy.data.images.load(diff_p, check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
        if tint != (1.0, 1.0, 1.0):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs["B"].default_value = (tint[0], tint[1], tint[2], 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    rough_p = os.path.join(tex_dir, "Rough.jpg")
    if os.path.exists(rough_p):
        img_r = bpy.data.images.load(rough_p, check_existing=True)
        img_r.colorspace_settings.name = "Non-Color"
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = img_r
        nt.links.new(mp.outputs["Vector"], tex_r.inputs["Vector"])
        if abs(rough_scale - 1.0) > 0.01:
            math_n = nt.nodes.new("ShaderNodeMath")
            math_n.operation = "MULTIPLY"
            math_n.use_clamp = True
            math_n.inputs[1].default_value = rough_scale
            nt.links.new(tex_r.outputs["Color"], math_n.inputs[0])
            nt.links.new(math_n.outputs["Value"], bsdf.inputs["Roughness"])
        else:
            nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    nor_p = os.path.join(tex_dir, "nor_gl.png")
    if os.path.exists(nor_p):
        img_n = bpy.data.images.load(nor_p, check_existing=True)
        img_n.colorspace_settings.name = "Non-Color"
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = img_n
        nt.links.new(mp.outputs["Vector"], tex_n.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_metal_material(name, color, metallic=0.94, roughness=0.26, clearcoat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if clearcoat > 0:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
    return mat


def build_glass_material(name, tint=(0.94, 0.96, 0.95), roughness=0.04, ior=1.50, alpha=0.24):
    """Physical clear architectural glass that looks refractive in Cycles and cleanly translucent in glTF."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = ior
    bsdf.inputs["Transmission Weight"].default_value = 0.88
    bsdf.inputs["Coat Weight"].default_value = 0.6
    bsdf.inputs["Coat Roughness"].default_value = 0.02
    bsdf.inputs["Alpha"].default_value = alpha
    mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    return mat


def build_emissive_material(name, color=(1.0, 0.84, 0.58), strength=4.5):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def create_studio_backdrop(subject_size=0.5):
    """Creates a clean seamless photo-studio sweep + subtle warm stone pedestal + 3-point softbox lighting."""
    col = bpy.data.collections.new("StudioRig")
    bpy.context.scene.collection.children.link(col)

    scale = max(subject_size * 7.5, 2.8)
    # Seamless floor + curved backdrop sweep
    bpy.ops.mesh.primitive_plane_add(size=scale * 2.5, location=(0, 0, -0.0005))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    for c in list(floor.users_collection):
        c.objects.unlink(floor)
    col.objects.link(floor)

    fmat = bpy.data.materials.new("StudioMat")
    fmat.use_nodes = True
    bsdf = fmat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.24, 0.22, 0.20, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.52
    bsdf.inputs["Specular IOR Level"].default_value = 0.45
    floor.data.materials.append(fmat)

    # World with cached interior HDRI for crisp natural metallic/glass reflections
    world = bpy.context.scene.world or bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    wbg = wnt.nodes.new("ShaderNodeBackground")
    wbg.inputs["Strength"].default_value = 0.55
    if os.path.exists(HDRI_PATH):
        env = wnt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(HDRI_PATH, check_existing=True)
        wnt.links.new(env.outputs["Color"], wbg.inputs["Color"])
    else:
        wbg.inputs["Color"].default_value = (0.35, 0.33, 0.30, 1.0)
    wnt.links.new(wbg.outputs["Background"], wout.inputs["Surface"])

    # 3-point photography softboxes scaled to subject size
    r = max(subject_size * 2.6, 1.1)
    lights = [
        ("KeySoftbox", (r * 0.95, r * 1.15, r * 1.1), (1.0, 0.94, 0.85), 55 * (r ** 2), r * 0.9),
        ("FillSoftbox", (-r * 1.25, r * 0.75, r * 0.85), (0.85, 0.92, 1.0), 22 * (r ** 2), r * 1.1),
        ("RimSoftbox", (-r * 0.35, -r * 1.35, r * 1.05), (1.0, 0.88, 0.72), 36 * (r ** 2), r * 0.8),
    ]
    for lname, loc, color, energy, size in lights:
        ldata = bpy.data.lights.new(lname, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.shape = "RECTANGLE"
        ldata.size = size
        ldata.size_y = size * 0.72
        lobj = bpy.data.objects.new(lname, ldata)
        lobj.location = loc
        direction = Vector((0, 0, subject_size * 0.45)) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        col.objects.link(lobj)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 68.0
    cam_data.clip_start = 0.01
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    col.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj
    return col, cam_obj


def aim_camera(cam_obj, target, azimuth_deg, elev_deg, dist, lens=68.0):
    az = math.radians(azimuth_deg)
    el = math.radians(elev_deg)
    x = target[0] + dist * math.cos(el) * math.sin(az)
    y = target[1] + dist * math.cos(el) * math.cos(az)
    z = target[2] + dist * math.sin(el)
    cam_obj.location = (x, y, z)
    cam_obj.data.lens = lens
    direction = Vector(target) - Vector((x, y, z))
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def compose_quad_sheet(panel_paths, titles, out_path, header_title=""):
    """Stitches 4 studio renders into one crisp annotated review sheet via system Python + Pillow."""
    import json
    import subprocess
    helper = os.path.join(os.path.dirname(os.path.abspath(__file__)), "compose_sheet.py")
    payload = json.dumps({"panels": panel_paths, "titles": titles, "out": out_path, "header": header_title})
    subprocess.run(["python", helper, payload], check=True)
