"""Optimize CC0 Grab3D guest rigs, preserving textured faces and original animation.
Source and licences stay in assets/source/guests. Never touches the chef assets.
"""
import bpy,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'public/assets/characters/guests';out.mkdir(parents=True,exist_ok=True)
report=[]
for name in ['woman','man','elderly-woman','elderly-man']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'assets/source/guests'/f'{name}.glb'))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    originals={o.name:o.data.copy() for o in meshes}
    for image in bpy.data.images:
        if max(image.size)>1024:
            scale=1024/max(image.size);image.scale(int(image.size[0]*scale),int(image.size[1]*scale));image.pack()
    before=sum(len(o.data.polygons) for o in meshes)
    levels={}
    for level,target in [('near',42000),('far',6500)]:
        for o in meshes:
            old=o.data;o.data=originals[o.name].copy()
            if old.users==0 and old not in originals.values():bpy.data.meshes.remove(old)
            bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
            mod=o.modifiers.new('View distance geometry budget','DECIMATE');mod.ratio=min(1,target/before)
            bpy.ops.object.modifier_apply(modifier=mod.name)
        after=sum(len(o.data.polygons) for o in meshes)
        if level=='near':bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender'/f'guest-{name}.blend'))
        path=out/f'{name}-{level}.glb'
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_animations=True,export_apply=False)
        levels[level]={'triangles':after,'bytes':path.stat().st_size}
    report.append({'name':name,'source':f'https://grab3d.com/models/characters/{name}/','license':'CC0-1.0','originalTriangles':before,'levels':levels,'animations':[a.name for a in bpy.data.actions]})
(root/'reports/realistic-guests-assets.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
