import bpy,json,os
from pathlib import Path
root=Path(r'C:\ThienDM\kitchen-simulation')
report=[]
for name in ['chef-woman','chef-man']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'public/assets/characters'/f'{name}.glb'))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    before=sum(len(o.data.polygons) for o in meshes)
    for obj in meshes:
        bpy.context.view_layer.objects.active=obj
        obj.select_set(True)
        mod=obj.modifiers.new('Runtime triangle reduction','DECIMATE')
        mod.ratio=.28
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.select_set(False)
    for image in bpy.data.images:
        if image.size[0]>1024 or image.size[1]>1024:
            factor=1024/max(image.size);image.scale(int(image.size[0]*factor),int(image.size[1]*factor));image.pack()
    after=sum(len(o.data.polygons) for o in meshes)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender'/f'{name}-runtime.blend'))
    bpy.ops.export_scene.gltf(filepath=str(root/'public/assets/characters'/f'{name}-optimized.glb'),export_format='GLB',export_animations=True,export_apply=False)
    report.append({'asset':name,'before_faces':before,'after_faces':after,'animations':[a.name for a in bpy.data.actions]})
(root/'reports/character-optimization.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
