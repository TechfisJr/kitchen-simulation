"""Fit independent adult heads using rigid alignment, never facial warping."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix

NECK_RADIUS = .072  # keep only the neck column below the jaw: no donor shoulders/collars


def radial(p, a, b):
    """Distance of p from the infinite line a-b (the donor neck axis)."""
    axis = (b - a).normalized()
    d = p - a
    return (d - axis * d.dot(axis)).length


def texture_of(mat):
    if not mat or not mat.use_nodes:
        return None
    images = [n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
    return next((i for i in images if 'base' in i.name.lower()), images[0] if images else None)


def sample_colour(obj, keep):
    """Average base-colour texel under the loops of faces whose world centre passes keep()."""
    img = texture_of(obj.data.materials[0] if obj.data.materials else None)
    uv = obj.data.uv_layers.active
    if not img or not uv:
        return None
    w, h = img.size
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
    acc = []
    for poly in obj.data.polygons:
        if not keep(obj.matrix_world @ poly.center, poly):
            continue
        for li in poly.loop_indices:
            u, v = uv.data[li].uv
            c = px[int(min(h - 1, max(0, v % 1 * h))), int(min(w - 1, max(0, u % 1 * w))), :3]
            if c[0] > .2 and c[0] >= c[1] >= c[2] * .9:  # skin-like texels only
                acc.append(c)
    if len(acc) < 20:
        return None
    acc = np.array(acc)
    # Median rejects stray hair/clothing texels that slip into the sampled region.
    return np.median(acc, axis=0)


def fit_head(bodies, rig, path, lod):
    """Replace the body's head with the donor's; return (head objects, donor skin colour)."""
    neck = rig.matrix_world @ rig.data.bones['neck'].head_local
    head = rig.matrix_world @ rig.data.bones['Head'].head_local
    old = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported = [o for o in bpy.context.scene.objects if o not in old]
    donor_rig = next(o for o in imported if o.type == 'ARMATURE')
    donor_neck = donor_rig.matrix_world @ donor_rig.data.bones['neck'].head_local
    donor_head = donor_rig.matrix_world @ donor_rig.data.bones['Head'].head_local
    # Scale by overall stature, not neck-bone length: Meshy rigs place the neck
    # joint inconsistently, which inflated heads ~15% and stretched necks.
    top = lambda objs: max((o.matrix_world @ v.co).z for o in objs if o.type == 'MESH' for v in o.data.vertices)
    scale = max(.92, min(1.08, top(bodies) / top([o for o in imported if o.type == 'MESH'])))
    print('head scale', round(scale, 3))
    kept = []; skin = None; centre = donor_neck
    for body in bodies:
        bm = bmesh.new(); bm.from_mesh(body.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (body.matrix_world @ v.co).z > neck.z + .004], context='VERTS')
        bm.to_mesh(body.data); bm.free(); body.data.update()
    for obj in imported:
        if obj.type != 'MESH': continue
        mw = obj.matrix_world.copy()

        axis = (donor_head - donor_neck).normalized()
        # Meshy places the neck joint near the throat, not mid-neck, so a
        # column round the bone shaved off the nape. Measure the real neck:
        # throat depth in front, half-width at the sides, then centre the
        # column one half-width behind the throat.
        front, side = [], []
        for v in obj.data.vertices:
            p = mw @ v.co
            if not donor_neck.z + .025 < p.z < donor_neck.z + .05: continue
            d = p - donor_neck; d = d - axis * d.dot(axis); r = d.length
            if r < 1e-6: continue
            ang = abs(math.degrees(math.atan2(d.x, -d.y)))
            if ang < 20: front.append(r)
            elif 75 < ang < 105: side.append(r)
        throat, half = (min(front), min(side)) if front and side else (.03, .055)
        centre = donor_neck + Vector((0, half - throat, 0))
        limit = half * 1.22 + .003
        print('donor neck throat', round(throat, 3), 'half width', round(half, 3), 'column', round(limit, 3))

        def keep(p):
            if p.z >= donor_head.z - .012:  # skull, face, hair
                return True
            # Below the jaw only the neck column survives: the donor's own
            # trapezius, tank top, suit collar and tie are discarded. The
            # bottom 1.2 cm goes too; the generated stand collar covers it.
            if p.z < donor_neck.z + .012:
                return False
            d = p - centre; d = d - axis * d.dot(axis); r = d.length
            # The chin and beard project forward from the column; allow a
            # wider radius in front only, from where the jaw starts.
            front = max(0, -d.y / r) if r > 1e-6 else 0
            grow = max(0, min(1, (p.z - donor_neck.z - .035) / .03)) * .12
            return r < limit + front * grow
        bm = bmesh.new(); bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(mw @ v.co)], context='VERTS')
        # Loose hair strands or fragments left disconnected by the cut.
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        if not bm.verts:
            bm.free(); continue
        bm.to_mesh(obj.data); bm.free()
        # Front of the neck, under the jaw: reliably bare skin on every donor.
        # (below any beard, above any shirt collar).
        skin = sample_colour(obj, lambda p, poly: donor_neck.z + .02 < p.z < donor_neck.z + .045
                             and radial(p, donor_neck, donor_head) < NECK_RADIUS and p.y < donor_neck.y - .015)
        if skin is not None:
            # The neck bone sits toward the nape, so a round column still holds
            # strap or shirt-collar texels beside the throat. Below the beard
            # line, drop faces whose texture is clearly not this donor's skin.
            img = texture_of(obj.data.materials[0]); w, h = img.size
            px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
            bm = bmesh.new(); bm.from_mesh(obj.data); uvl = bm.loops.layers.uv.active
            def foreign(f):
                if (mw @ f.calc_center_median()).z > donor_neck.z + .04:
                    return False
                cols = [px[int(min(h - 1, max(0, l[uvl].uv.y % 1 * h))), int(min(w - 1, max(0, l[uvl].uv.x % 1 * w))), :3] for l in f.loops]
                return float(np.linalg.norm(np.median(cols, axis=0) - skin)) > .15
            doomed = [f for f in bm.faces if foreign(f)]
            print('donor clothing faces removed', len(doomed))
            bmesh.ops.delete(bm, geom=doomed, context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(obj.data); bm.free()
        world = obj.matrix_world.copy()
        for v in obj.data.vertices: v.co = (world @ v.co - donor_neck) * scale + neck
        obj.parent = None; obj.matrix_world = Matrix.Identity(4)
        obj.modifiers.clear(); obj.vertex_groups.clear()
        bpy.context.view_layer.objects.active = obj
        target = 14000 if lod == 'near' else 6000
        triangles = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        if triangles > target:
            dec = obj.modifiers.new('Head detail budget', 'DECIMATE'); dec.ratio = target / triangles
            bpy.ops.object.modifier_apply(modifier=dec.name)
        head_group = obj.vertex_groups.new(name='Head'); neck_group = obj.vertex_groups.new(name='neck')
        for v in obj.data.vertices:
            weight = max(0, min(1, (v.co.z - neck.z + .015) / .055))
            if weight > 0: head_group.add([v.index], weight, 'REPLACE')
            if weight < 1: neck_group.add([v.index], 1 - weight, 'REPLACE')
        obj.name = 'Individual face'; obj.data.name = 'Individual face geometry'
        world = obj.matrix_world.copy(); obj.parent = rig; obj.matrix_world = world
        mod = obj.modifiers.new('Follow head and neck', 'ARMATURE'); mod.object = rig
        for p in obj.data.polygons: p.use_smooth = True
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes: continue
            for node in mat.node_tree.nodes:
                if node.type == 'TEX_IMAGE' and node.image and max(node.image.size) > 1024:
                    node.image.scale(1024, 1024)
        kept.append(obj)
    assert kept, 'Donor did not contain a head'
    for obj in imported:
        if obj not in kept: bpy.data.objects.remove(obj, do_unlink=True)
    return kept, skin, (centre - donor_neck) * scale
