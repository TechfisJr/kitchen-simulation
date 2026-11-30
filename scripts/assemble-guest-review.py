"""Blender review scene with original chefs and the four detailed guest rigs."""
import bpy,math
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
entries=[('Linh original','chef-woman-optimized.glb',1.04),('Minh original','chef-man-optimized.glb',.93),('Guest woman','guests/woman-near.glb',1),('Guest man','guests/man-near.glb',1),('Guest elderly woman','guests/elderly-woman-near.glb',1),('Guest elderly man','guests/elderly-man-near.glb',1)]
for i,(name,path,scale) in enumerate(entries):
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(root/'public/assets/characters'/path))
    added=set(bpy.data.objects)-before
    holder=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(holder)
    for o in added:
        if o.parent not in added:o.parent=holder
        if o.type=='ARMATURE':
            if o.animation_data:
                # Average opposing walk phases to obtain a relaxed, grounded idle.
                walk=next((s.action for t in o.animation_data.nla_tracks for s in t.strips if s.action and s.action.name.startswith('walk')),None)
                if walk:
                    for t in o.animation_data.nla_tracks:t.mute=True
                    o.animation_data.action=walk
                    bpy.context.scene.frame_set(int(walk.frame_range[0]));first={b.name:b.matrix_basis.copy() for b in o.pose.bones}
                    bpy.context.scene.frame_set(int(sum(walk.frame_range)/2));second={b.name:b.matrix_basis.copy() for b in o.pose.bones}
                    o.animation_data.action=None
                    for b in o.pose.bones:b.matrix_basis=first[b.name].lerp(second[b.name],.5)
    holder.location.x=(i-2.5)*.85;holder.scale=(scale,scale,scale)
world=bpy.data.worlds.new('Studio');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.13,.18,.16,1);bpy.context.scene.world=world
def light(name,loc,power,size):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.size=size;o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,.9))-o.location).to_track_quat('-Z','Y').to_euler()
light('Key',(-3,-4,6),800,5);light('Fill',(4,-2,3),500,5);light('Rim',(0,4,5),800,4)
cam=bpy.data.objects.new('Review camera',bpy.data.cameras.new('Review camera'));bpy.context.collection.objects.link(cam);cam.location=(.5,-10,3);cam.rotation_euler=(Vector((0,0,.95))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=6;bpy.context.scene.camera=cam
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_perspective='CAMERA';area.spaces.active.shading.type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender/solavita-guests-detailed.blend'))
print('Review scene ready')
