import bpy, os, math
ROOT=r'C:\ThienDM\kitchen-simulation'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(name,c,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=(*c,1);n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=.3;return m
steel=mat('Satin steel',(.45,.59,.57),.8);black=mat('Cast iron',(.025,.04,.035),.45);gold=mat('Brass',(.58,.36,.13),.8);white=mat('Ivory porcelain',(.88,.86,.74));red=mat('Tomato',(.7,.06,.025));green=mat('Herb',(.08,.3,.04));orange=mat('Carrot',(.9,.32,.025))
def box(name,p,s,m):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name=name;o.dimensions=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);b=o.modifiers.new('Edge softness','BEVEL');b.width=.005;b.segments=3;o.modifiers.new('Normals','WEIGHTED_NORMAL');return o
def cyl(name,r,h,z,m):
 bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=h,location=(0,0,z));o=bpy.context.object;o.name=name;o.data.materials.append(m);b=o.modifiers.new('Rim softness','BEVEL');b.width=.005;b.segments=3;return o
def export(n):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.wm.save_as_mainfile(filepath=ROOT+'/assets/blender/'+n+'.blend');bpy.ops.export_scene.gltf(filepath=ROOT+'/public/assets/objects/'+n+'.glb',export_format='GLB',use_selection=True);bpy.ops.object.delete(use_global=False)
cyl('body',.14,.022,.014,black)
bpy.ops.mesh.primitive_torus_add(major_radius=.135,minor_radius=.013,major_segments=48,minor_segments=10,location=(0,0,.035));bpy.context.object.data.materials.append(black)
box('handle',(.23,0,.035),(.22,.038,.028),black);box('handle_rivet',(.14,0,.035),(.04,.04,.03),gold);export('frying-pan')
cyl('body',.13,.015,.013,white)
bpy.ops.mesh.primitive_torus_add(major_radius=.12,minor_radius=.01,major_segments=48,minor_segments=10,location=(0,0,.023));bpy.context.object.data.materials.append(white);export('plate')
for n,m in [('tomato',red),('carrot',orange),('herbs',green)]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=.04,location=(0,0,.04));o=bpy.context.object;o.name='body';o.data.materials.append(m)
 if n=='carrot':o.scale=(.55,1.7,.6)
 box('stem',(0,0,.08),(.015,.015,.025),green);export(n)
# Independent hinge pivot (local Blender Z -> glTF Y), reusable extension cabinet.
box('back',(0,-.16,.22),(.4,.025,.44),steel)
for x in [-.19,.19]:box('side',(x,0,.22),(.02,.34,.44),steel)
for z in [.02,.22,.43]:box('shelf',(0,0,z),(.38,.34,.02),steel)
bpy.ops.object.empty_add(type='PLAIN_AXES',location=(-.19,.18,0));pivot=bpy.context.object;pivot.name='DoorPivot'
for o in [box('door',(0,.18,.22),(.38,.025,.41),steel),box('handle',(.13,.21,.22),(.025,.035,.14),gold)]:
 mw=o.matrix_world.copy();o.parent=pivot;o.matrix_world=mw
export('compact-cabinet')
print('PHASE3_ASSETS_READY')
