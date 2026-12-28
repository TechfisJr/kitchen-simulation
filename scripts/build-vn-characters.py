"""Vietnamese / East-Asian staff and guests from Microsoft Rocketbox (MIT licence).

  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
      --python scripts/build-vn-characters.py -- <rocketbox checkout> [ids...]

<rocketbox checkout> holds Assets/Avatars/... and Assets/Animations/... exactly as in
https://github.com/microsoft/Microsoft-Rocketbox (only the files listed below are read).

For every character this writes public/assets/characters/vn/<id>.glb (textured, all clips)
and <id>-far.glb (decimated geometry only; the runtime keeps the near material).
Bones are renamed to the Mixamo names the rest of the app already uses (Hips, LeftUpLeg ...),
so Chef.tsx, GuestCharacters.tsx and standingClip.ts work unchanged.
"""
import bpy, bmesh, sys, os, math

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = argv[0]
ONLY = set(argv[1:])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'characters', 'vn')
TMP = os.path.join(SRC, '_tex')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)

AV = os.path.join(SRC, 'Assets', 'Avatars')
ANIM = os.path.join(SRC, 'Assets', 'Animations')

# id: (folder, gender, options)
# head_from: the outfit of `folder` with the head, face and hair of another avatar. Three outfits we want
# (pink blazer, grey tee, brown suit) come on faces that read western; their heads are swapped for
# the East-Asian ones of Sports_Female_02, Female_Adult_03 and Female_Adult_11.
# strip_above 1.71: the cap of Police_Male_05 is several loose parts, the lowest (two side studs) end at 1.744 m;
# the eyes, the highest parts to keep, end at 1.704 m.
CHARACTERS = {
    'chef-nu':   ('Professions/Chef_Female_01', 'f', {}),
    'phuc-vu-nam': ('Professions/Police_Male_05', 'm', {'strip_above': 1.71, 'retint_body': True}),
    'chef-nam':  ('Professions/Police_Male_05', 'm', {'strip_above': 1.71, 'retint_body': True, 'toque': True}),
    'quan-ly-nu': ('Professions/Business_Female_03', 'f', {'head_from': 'Adults/Female_Adult_11'}),
    'quan-ly-nam': ('Professions/Business_Male_02', 'm', {}),
    'khach-nu-1': ('Adults/Female_Adult_03', 'f', {}),
    'khach-nu-2': ('Adults/Female_Adult_05', 'f', {'head_from': 'Professions/Sports_Female_02'}),
    'khach-nu-3': ('Adults/Female_Adult_08', 'f', {'head_from': 'Adults/Female_Adult_03'}),
    'khach-nu-4': ('Adults/Female_Adult_11', 'f', {}),
    'khach-nu-5': ('Professions/Sports_Female_02', 'f', {}),
    'khach-nam-1': ('Adults/Male_Adult_09', 'm', {}),
    'khach-nam-2': ('Adults/Male_Adult_10', 'm', {}),
}

# clip name -> (folder, file stem without the m_/f_ prefix)
CLIPS = {
    'walk': ('all_animations_max_motextr_xy', 'walk_neutral_01'),
    'run': ('all_animations_max_motextr_xy', 'run_slow_01'),
    'idle': ('all_animations_max_motextr_static', 'idle_neutral_01'),
    'look': ('all_animations_max_motextr_static', 'idle_look_around_01'),
    'talk': ('all_animations_max_motextr_static', 'gestic_talk_neutral_01'),
    'listen': ('all_animations_max_motextr_static', 'gestic_listen_neutral_01'),
    'phone': ('all_animations_max_motextr_static', 'cell_phone_textmessage'),
    'sit': ('all_animations_max_motextr_static', 'sit_chair_idle_neutral_01'),
    'sit_relaxed': ('all_animations_max_motextr_static', 'sit_chair_idle_relaxed_01'),
    'sit_table': ('all_animations_max_motextr_static', 'sit_table_idle_neutral_01'),
}

BONES = {
    'Bip01 Pelvis': 'Hips', 'Bip01 Spine': 'Spine', 'Bip01 Spine1': 'Spine1', 'Bip01 Spine2': 'Spine2',
    'Bip01 Neck': 'Neck', 'Bip01 Head': 'Head',
}
for s, side in (('L', 'Left'), ('R', 'Right')):
    BONES.update({
        f'Bip01 {s} Clavicle': f'{side}Shoulder', f'Bip01 {s} UpperArm': f'{side}Arm',
        f'Bip01 {s} Forearm': f'{side}ForeArm', f'Bip01 {s} Hand': f'{side}Hand',
        f'Bip01 {s} Thigh': f'{side}UpLeg', f'Bip01 {s} Calf': f'{side}Leg',
        f'Bip01 {s} Foot': f'{side}Foot', f'Bip01 {s} Toe0': f'{side}ToeBase',
    })


INV = {v: k for k, v in BONES.items()}


def rename_bones(arm):
    for b in arm.data.bones:
        if b.name in BONES:
            b.name = BONES[b.name]  # also rewrites the paths of the action assigned to arm


def drop_face_rig(arm, mesh):
    """Fold the 28 facial bones into Head: no facial animation is used, and they double the clip size."""
    face = [b.name for b in arm.data.bones['Head'].children_recursive]
    head = mesh.vertex_groups.get('Head') or mesh.vertex_groups.new(name='Head')
    idx = {mesh.vertex_groups[n].index: n for n in face if n in mesh.vertex_groups}
    for v in mesh.data.vertices:
        w = sum(g.weight for g in v.groups if g.group in idx)
        if w > 0: head.add([v.index], w, 'ADD')
    for n in idx.values(): mesh.vertex_groups.remove(mesh.vertex_groups[n])
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for n in face: arm.data.edit_bones.remove(arm.data.edit_bones[n])
    bpy.ops.object.mode_set(mode='OBJECT')


def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, use_anim=True, ignore_leaf_bones=False, automatic_bone_orientation=False)
    return [o for o in bpy.data.objects if o not in before]


def islands(me):
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen: continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            x = stack.pop(); comp.append(x.index)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y.index not in seen: seen.add(y.index); stack.append(y)
        out.append(comp)
    bm.free()
    return out


def strip_cap(mesh, above):
    """Remove the small loose parts (uniform cap, badge, brim) that rise above `above` metres."""
    mw = mesh.matrix_world
    kill = set()
    for comp in islands(mesh.data):
        if len(comp) > 600: continue
        if max((mw @ mesh.data.vertices[i].co).z for i in comp) > above:
            kill.update(comp)
    bm = bmesh.new(); bm.from_mesh(mesh.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in kill], context='VERTS')
    bm.to_mesh(mesh.data); bm.free()
    print('  stripped', len(kill), 'cap vertices')


def texture(path, name, size=1024, edit=None, alpha=False):
    """Resized copy: JPEG for opaque maps, PNG when the alpha is needed (hair cards); the exporter keeps the format."""
    img = bpy.data.images.load(path)
    img.scale(size, size)
    if edit: edit(img)
    out = os.path.join(TMP, name + ('.png' if alpha else '.jpg'))
    img.filepath_raw = out; img.file_format = 'PNG' if alpha else 'JPEG'
    bpy.context.scene.render.image_settings.quality = 86
    img.save(quality=86) if not alpha else img.save()
    img.name = name
    return img


def plain_uniform(img):
    """Police_Male_05 shirt -> plain white service shirt: paint over the two epaulettes (black/gold strips)."""
    import numpy as np
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    for x0, x1 in ((0.304, 0.364), (0.646, 0.706)):          # u ranges of the strips on the 1024 sheet
        y0, y1 = int(h * (1 - 0.580)), int(h * (1 - 0.472))   # v (Blender rows start at the bottom)
        px[y0:y1, int(w * x0):int(w * x1), :3] = (.88, .88, .87)
    img.pixels[:] = px.ravel()


def hair_material(mat, folder, prefix):
    """Hair cards and lashes: colour and coverage from <prefix>_opacity_color (RGBA), alpha-clipped."""
    tex = os.path.join(AV, folder, 'Textures')
    f = next(f for f in os.listdir(tex) if f.startswith(f'{prefix}_opacity_color'))
    tid = os.path.basename(folder)
    img = bpy.data.images.get(f'{tid}_hair') or texture(os.path.join(tex, f), f'{tid}_hair', 512, alpha=True)
    nt = mat.node_tree; nt.nodes.clear()
    outn = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], outn.inputs[0])
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img
    nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
    rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'   # glTF exporter: alphaMode MASK, cutoff 0.5
    nt.links.new(ti.outputs['Alpha'], rnd.inputs[0]); nt.links.new(rnd.outputs[0], bsdf.inputs['Alpha'])
    # Hair cards are flat sheets: a glossy finish turns every card into a silver plane at grazing angles.
    bsdf.inputs['Roughness'].default_value = 0.86
    bsdf.inputs['Specular IOR Level'].default_value = 0.12
    mat.use_backface_culling = False
    mat.name = f'{tid}_hair'


def material(mat, folder, prefix, part, opts):
    tex = os.path.join(AV, folder, 'Textures')
    files = os.listdir(tex)
    color = next(f for f in files if f.startswith(f'{prefix}_{part}_color'))
    normal = next((f for f in files if f.startswith(f'{prefix}_{part}_normal') and 'wrinkle' not in f), None)
    nt = mat.node_tree; nt.nodes.clear()
    outn = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], outn.inputs[0])
    edit = plain_uniform if (opts.get('retint_body') and part == 'body') else None
    tid = os.path.basename(folder) + ('_plain' if edit else '')
    img = bpy.data.images.get(f'{tid}_{part}_c') or texture(os.path.join(tex, color), f'{tid}_{part}_c', 1024, edit)
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img
    nt.links.new(ti.outputs[0], bsdf.inputs['Base Color'])
    if normal:
        nimg = bpy.data.images.get(f'{tid}_{part}_n') or texture(os.path.join(tex, normal), f'{tid}_{part}_n', 1024)
        nimg.colorspace_settings.name = 'Non-Color'
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nimg
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.62 if part == 'head' else 0.78
    bsdf.inputs['Specular IOR Level'].default_value = 0.35
    mat.blend_method = 'OPAQUE'
    mat.name = f'{tid}_{part}'


def head_faces(me):
    return {i for i, m in enumerate(me.materials) if m and ('head' in m.name.lower() or 'opacity' in m.name.lower())}


def keep_faces(obj, keep):
    """Delete every face whose material index is not in `keep` (with the vertices only they used)."""
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in keep], context='FACES')
    bm.to_mesh(obj.data); bm.free()


def transplant_head(arm, mesh, donor):
    """Replace the face, neck and hair of `mesh` by those of the avatar in `donor` (same 81-bone Bip01 rig).
    The donor head is moved onto the target head bone, its neck rim is welded onto the collar rim of the
    target body and takes the skin weights of the body there, so the seam stays closed when the neck turns."""
    import mathutils
    stem = os.path.basename(donor)
    new = import_fbx(os.path.join(AV, donor, 'Export', stem + '.fbx'))
    darm = next(o for o in new if o.type == 'ARMATURE'); dmesh = next(o for o in new if o.type == 'MESH')
    for o in new:
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    th = arm.matrix_world @ arm.data.bones['Bip01 Head'].head_local
    dh = darm.matrix_world @ darm.data.bones['Bip01 Head'].head_local
    keep_faces(dmesh, head_faces(dmesh.data))
    keep_faces(mesh, set(range(len(mesh.data.materials))) - head_faces(mesh.data))
    dw, dwi = dmesh.matrix_world, dmesh.matrix_world.inverted()
    off = th - dh
    for v in dmesh.data.vertices: v.co = dwi @ ((dw @ v.co) + off)

    def rim(obj, mats, zmax, zmin):
        """World positions of the boundary vertices of faces in `mats` between zmin and zmax, near the neck axis."""
        bm = bmesh.new(); bm.from_mesh(obj.data); out = {}
        for e in bm.edges:
            if not e.is_boundary or e.link_faces[0].material_index not in mats: continue
            for v in e.verts:
                p = obj.matrix_world @ v.co
                if zmin < p.z < zmax and math.hypot(p.x - th.x, p.y - th.y) < 0.13: out[v.index] = p
        segs = [(obj.matrix_world @ e.verts[0].co, obj.matrix_world @ e.verts[1].co) for e in bm.edges
                if e.is_boundary and e.verts[0].index in out and e.verts[1].index in out]
        bm.free(); return out, segs

    dhead = {i for i, m in enumerate(dmesh.data.materials) if 'head' in m.name.lower()}
    drim, _ = rim(dmesh, dhead, th.z - 0.03, th.z - 0.30)
    trim, tsegs = rim(mesh, set(range(len(mesh.data.materials))), th.z + 0.02, th.z - 0.30)
    if not drim or not tsegs: raise RuntimeError('no neck rim found')

    def closest(p):
        best = None
        for a, b in tsegs:
            ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-12, ab.length_squared)))
            q = a + ab * t; d = (p - q).length
            if best is None or d < best[0]: best = (d, q)
        return best
    tverts = {i: mesh.data.vertices[i] for i in trim}
    gname = {g.index: g.name for g in mesh.vertex_groups}
    moved = 0
    for i, p in drim.items():
        d, q = closest(p)
        if d > 0.06: continue
        v = dmesh.data.vertices[i]; v.co = dwi @ q; moved += 1
        # skin weights of the nearest body rim vertex
        j = min(trim, key=lambda k: (trim[k] - q).length)
        for g in list(v.groups): dmesh.vertex_groups[g.group].remove([i])
        for g in tverts[j].groups:
            name = gname[g.group]
            vg = dmesh.vertex_groups.get(name) or dmesh.vertex_groups.new(name=name)
            vg.add([i], g.weight, 'REPLACE')
    print(f'  head from {stem}: neck rim {len(drim)} -> {moved} welded onto {len(trim)} collar vertices')
    for m in dmesh.modifiers: dmesh.modifiers.remove(m)
    # join while the donor rig still exists: its transform (cm -> m, Z up) is part of the donor mesh's world matrix
    bpy.ops.object.select_all(action='DESELECT'); dmesh.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()
    bpy.ops.object.material_slot_remove_unused()
    bpy.data.objects.remove(darm)


def add_toque(arm, mesh):
    """Starched white toque: a straight band that grips the head and a pleated, puffed crown."""
    mw = mesh.matrix_world
    heads = {i for i, m in enumerate(mesh.data.materials) if 'head' in m.name.lower()}
    pts = [mw @ mesh.data.vertices[v].co for pl in mesh.data.polygons if pl.material_index in heads for v in pl.vertices]
    top = max(p.z for p in pts)
    crown = [p for p in pts if p.z > top - 0.05]
    cx = sum(p.x for p in crown) / len(crown); cy = sum(p.y for p in crown) / len(crown)
    # profile (radius, height above the band's lower edge); the band covers the top 5 cm of the head
    prof = [(0.0, 0.004), (0.094, 0.0), (0.097, 0.03), (0.098, 0.062), (0.106, 0.075), (0.118, 0.11),
            (0.123, 0.15), (0.12, 0.185), (0.108, 0.205), (0.075, 0.218), (0.0, 0.222)]
    n = 72
    bm = bmesh.new(); rings = []
    for k, (r, z) in enumerate(prof):
        ring = []
        for s in range(n):
            a = 2 * math.pi * s / n
            pleat = 1 + (0.035 * math.cos(18 * a) if z > 0.07 and r > 0.05 else 0)
            ring.append(bm.verts.new((cx + r * pleat * math.cos(a), cy + r * pleat * math.sin(a), top - 0.05 + z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for s in range(n):
            bm.faces.new((rings[k][s], rings[k][(s + 1) % n], rings[k + 1][(s + 1) % n], rings[k + 1][s]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('toque'); bm.to_mesh(me); bm.free()
    hat = bpy.data.objects.new('toque', me); bpy.context.scene.collection.objects.link(hat)
    for p in me.polygons: p.use_smooth = True
    m = bpy.data.materials.new('toque'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.9, 0.9, 0.88, 1); b.inputs['Roughness'].default_value = 0.82
    hat.data.materials.append(m)
    vg = hat.vertex_groups.new(name='Head'); vg.add(list(range(len(hat.data.vertices))), 1.0, 'REPLACE')
    mod = hat.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    # join into the body mesh so the runtime sees one skinned mesh with two/three materials
    bpy.ops.object.select_all(action='DESELECT'); hat.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()


def build(cid):
    folder, g, opts = CHARACTERS[cid]
    print('==', cid, folder)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stem = os.path.basename(folder)
    new = import_fbx(os.path.join(AV, folder, 'Export', stem + '.fbx'))
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH')
    for o in new:
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    if arm.animation_data and arm.animation_data.action:
        a = arm.animation_data.action; arm.animation_data.action = None; bpy.data.actions.remove(a)
    # texture folder of each material prefix (f005_body ...): the donor's for a transplanted head
    folders = {m.name.split('_')[0]: folder for m in mesh.data.materials}
    if opts.get('head_from'):
        donor = opts['head_from']
        transplant_head(arm, mesh, donor)
        for m in mesh.data.materials: folders.setdefault(m.name.split('_')[0], donor)
        for a in list(bpy.data.actions):
            if not a.users: bpy.data.actions.remove(a)
    rename_bones(arm)
    arm.name = 'Rig'; mesh.name = 'Body'
    if opts.get('strip_above'): strip_cap(mesh, opts['strip_above'])
    drop_face_rig(arm, mesh)
    for m in mesh.data.materials:
        prefix = m.name.split('_')[0]; src = folders[prefix]
        if 'opacity' in m.name.lower(): hair_material(m, src, prefix); continue
        part = 'head' if 'head' in m.name.lower() else 'body'
        material(m, src, prefix, part, opts)
    if opts.get('toque'): add_toque(arm, mesh)

    arm.animation_data_create()
    for clip, (sub, name) in CLIPS.items():
        f = os.path.join(ANIM, sub, f'{g}_{name}.max.fbx')
        objs = import_fbx(f)
        src = next(o for o in objs if o.type == 'ARMATURE' and o.animation_data and o.animation_data.action
                   and o.animation_data.action.frame_range[1] > 3)
        # The clip files have their own rest pose (arms down), the avatars are bound in a T-pose:
        # copying pose-space keys would leave the arms out. Follow the clip skeleton in world space
        # (rotations of every bone, position of the pelvis) and bake that onto the avatar.
        f0, f1 = (int(v) for v in src.animation_data.action.frame_range)
        for pb in arm.pose.bones:
            for c in list(pb.constraints): pb.constraints.remove(c)
            name = INV.get(pb.name, pb.name)
            if name not in src.pose.bones: continue
            c = pb.constraints.new('COPY_ROTATION'); c.target = src; c.subtarget = name
            if pb.name == 'Hips':
                c = pb.constraints.new('COPY_LOCATION'); c.target = src; c.subtarget = name
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = arm; arm.select_set(True)
        arm.animation_data.action = None
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='SELECT')
        bpy.ops.nla.bake(frame_start=f0, frame_end=f1, step=1, only_selected=False, visual_keying=True,
                         clear_constraints=True, use_current_action=False, bake_types={'POSE'})
        bpy.ops.object.mode_set(mode='OBJECT')
        act = arm.animation_data.action
        arm.animation_data.action = None
        act.name = clip; act.use_fake_user = True
        for o in objs:
            if o.animation_data and o.animation_data.action:
                bpy.data.actions.remove(o.animation_data.action)
            bpy.data.objects.remove(o)
        tr = arm.animation_data.nla_tracks.new(); tr.name = clip
        st = tr.strips.new(clip, int(act.frame_range[0]), act)
        if hasattr(st, 'action_slot') and act.slots: st.action_slot = act.slots[0]
        tr.mute = True
    for a in list(bpy.data.actions):
        if a.name not in CLIPS: bpy.data.actions.remove(a)

    bpy.context.scene.render.fps = 30
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True); mesh.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, cid + '.glb'), export_format='GLB', use_selection=True,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_frame_range=False, export_frame_step=2, export_image_format='AUTO',
                              export_skins=True, export_morph=False, export_def_bones=False, export_yup=True)
    # far LOD: same skeleton, decimated, no textures, no clips
    dec = mesh.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.3
    mesh.modifiers.move(len(mesh.modifiers) - 1, 0)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, cid + '-far.glb'), export_format='GLB', use_selection=True,
                              export_animations=False, export_materials='NONE', export_skins=True, export_apply=True,
                              export_yup=True)
    print('  ->', cid, os.path.getsize(os.path.join(OUT, cid + '.glb')) // 1024, 'KB')


for cid in CHARACTERS:
    if ONLY and cid not in ONLY: continue
    build(cid)
