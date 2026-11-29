import bpy, os, math, json
from mathutils import Vector
out=r'C:\ThienDM\kitchen-simulation\public\assets\objects'
os.makedirs(out,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(name,color,metal=0,rough=.35):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(*color,1);n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=rough;return m
steel=mat('Brushed stainless',(.52,.63,.62),.85,.26);dark=mat('Forest green handle',(.025,.10,.07),0,.45);gold=mat('Brass rivets',(.53,.36,.14),.8,.25)
def box(name,pos,size,material,bevel=.003):
 bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material)
 mod=o.modifiers.new('Soft edges','BEVEL');mod.width=bevel;mod.segments=3;o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return o
def export(name):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.export_scene.gltf(filepath=os.path.join(out,name+'.glb'),export_format='GLB',use_selection=True);bpy.ops.wm.save_as_mainfile(filepath=os.path.join(r'C:\ThienDM\kitchen-simulation\assets\blender',name+'.blend'));bpy.ops.object.delete(use_global=False)
# Independent meshes preserve relevant subcomponents.
box('body',(.015,0,.006),(.32,.22,.012),steel)
for x in [-.142,.172]:box('side_wall',(x,0,.08),(.014,.22,.15),steel)
for y in [-.103,.103]:box('side_wall',(.015,y,.08),(.30,.014,.15),steel)
box('rim',(.015,0,.16),(.33,.23,.015),steel)
box('lid',(.015,0,.174),(.31,.21,.012),dark)
box('handle',(.015,0,.191),(.08,.035,.025),gold)
export('ingredient-container')
box('handle',(-.095,0,.018),(.12,.035,.03),dark)
# Blade tapered profile in XY; flat on preparation table.
verts=[(-.035,-.022,.012),(.15,-.022,.012),(.18,.006,.012),(-.035,.027,.012),(-.035,-.022,.016),(.15,-.022,.016),(.18,.006,.016),(-.035,.027,.016)]
mesh=bpy.data.meshes.new('Blade');mesh.from_pydata(verts,[],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]);mesh.materials.append(steel);o=bpy.data.objects.new('blade',mesh);bpy.context.collection.objects.link(o)
for x in [-.13,-.095,-.06]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.004,location=(x,0,.034));bpy.context.object.data.materials.append(gold);bpy.context.object.name='rivet'
export('prep-knife')
print('PHASE2_ASSETS_CREATED')
