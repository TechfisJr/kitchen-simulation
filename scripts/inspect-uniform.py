import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'C:\ThienDM\kitchen-simulation\public\assets\characters\guests\woman-near.glb')
r=next(o for o in bpy.data.objects if o.type=='ARMATURE')
for n in [b.name for b in r.data.bones]:
 b=r.data.bones[n];print(n,list(r.matrix_world@b.head_local))

