"""SOLAVITA original modular character collection. Blender 5.x, no external assets.
Authoring axes: X right, Y back, Z up. Exported GLBs are Y-up, facing +Z.
Parts are joint-local and vertex-coloured for one material and instanced crowds.
"""
import bpy, math, json
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/characters/solavita'; OUT.mkdir(parents=True,exist_ok=True)
AUTHOR=ROOT/'assets/blender'; AUTHOR.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
mat=bpy.data.materials.new('SOLAVITA • vertex palette');mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.72
vc=mat.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color';mat.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
parts={}; current=[]

def color(c):
    if isinstance(c,str): return tuple(int(c[i:i+2],16)/255 for i in (1,3,5))
    return c
def paint(o,c):
    rgb=color(c);a=o.data.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
    # Store linear colours; glTF vertex attributes are linear too.
    rgb=tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)
    for v in a.data:v.color=(*rgb,1)
    o.data.materials.clear();o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    current.append(o);return o
def ell(p,s,c='#ffffff',seg=16,rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,location=p)
    o=bpy.context.object;o.scale=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return paint(o,c)
def box(p,s,c,bevel=.01):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.scale=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        m=o.modifiers.new('Soft tailored edges','BEVEL');m.width=bevel;m.segments=2;bpy.ops.object.modifier_apply(modifier=m.name)
    return paint(o,c)
def loft(rings,c='#ffffff',n=16):
    verts=[]
    for z,rx,ry,cy in rings:
        verts.extend((rx*math.cos(i*2*math.pi/n),cy+ry*math.sin(i*2*math.pi/n),z) for i in range(n))
    faces=[]
    for j in range(len(rings)-1):
        for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    faces.extend([tuple(reversed(range(n))),tuple((len(rings)-1)*n+i for i in range(n))])
    mesh=bpy.data.meshes.new('Tailored silhouette');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('shape',mesh);bpy.context.collection.objects.link(o);return paint(o,c)
def finish(name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in current:o.select_set(True)
    bpy.context.view_layer.objects.active=current[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
    bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    # Join can create duplicate material slots; one shared palette material.
    o.data.materials.clear();o.data.materials.append(mat)
    for p in o.data.polygons:p.material_index=0
    parts[name]=o;current.clear();return o

# Face: shaped jaw, cheeks, ears, eyes with pupils and lids, nose, lips, brows.
for female in (False,True):
    loft([(-.11,.047 if female else .058,.052,.005),(-.075,.079,.067,0),(-.015,.098,.083,0),(.065,.096,.082,.008),(.13,.076,.066,.012),(.155,.035,.035,.012)],n=20)
    for side in (-1,1):
        ell((side*.095,.002,.015),(.018,.014,.032),seg=12,rings=8)
        ell((side*.039,-.073,.032),(.028,.012,.012),'#eee8dd',seg=12,rings=8)
        ell((side*.039,-.084,.032),(.009,.005,.009),'#43382c',seg=12,rings=8)
        ell((side*.039,-.088,.033),(.0045,.002,.0055),'#161b20',seg=10,rings=6)
        ell((side*.036,-.090,.036),(.0018,.001,.002),'#ffffff',seg=8,rings=6)
        brow=box((side*.038,-.078,.057),(.046,.008,.006),'#594337',.003);brow.rotation_euler.y=side*.09
    ell((0,-.085,.006),(.014,.022,.029),seg=12,rings=8)
    ell((0,-.077,-.043),(.027,.009,.005),'#b27869' if female else '#b18b7b',seg=12,rings=6)
    ell((0,.005,-.13),(.044,.043,.065),seg=12,rings=8)
    finish('head_female' if female else 'head_male')

# Three hairstyles; separate meshes allow stable per-person variation.
def hair_cap():
    o=loft([(.045,.107,.098,.012),(.12,.091,.079,.013),(.166,.047,.044,.012),(.178,.002,.002,.012)],n=24)
    for i in range(24):o.data.vertices[i].co.z-=.03*math.sin(i*math.tau/24)
    return o
hair_cap();ell((-.035,-.055,.115),(.064,.036,.035),'#e0dbd4');finish('hair_short')
hair_cap();ell((0,.068,-.015),(.098,.038,.13))
for side in (-1,1):ell((side*.087,.018,-.005),(.028,.06,.11),'#e5e0da')
finish('hair_bob')
hair_cap();ell((0,.109,.08),(.049,.043,.049),'#e3dcd3');finish('hair_bun')

# Bodies originate at pelvis (standing z=.91). Uniforms have fixed palette.
for kind in ('shirt','blouse','server','steward','chef'):
    female=kind=='blouse';base='#ffffff' if kind in ('shirt','blouse') else '#f1eee5' if kind=='chef' else '#29463e' if kind=='server' else '#6f8d97'
    loft([(0,.14,.092,0),(.10,.147,.09,0),(.22,.13 if female else .15,.085,0),(.36,.17 if female else .185,.105,0),(.46,.18 if female else .20,.09,0),(.50,.07,.058,0)],base)
    for side in (-1,1):
        collar=box((side*.041,-.071,.457),(.069,.02,.065),'#e6e2d7' if kind!='shirt' and kind!='blouse' else '#ddd8cf',.005);collar.rotation_euler.y=side*.45
    for z in (.15,.24,.33,.41):ell((.035 if kind=='chef' else 0,-.10,z),(.006,.006,.006),'#283e37',seg=8,rings=6)
    if kind=='chef':
        for z in (.15,.24,.33,.41):ell((-.035,-.10,z),(.006,.006,.006),'#283e37',seg=8,rings=6)
    if kind in ('server','steward','chef'):
        box((0,-.103,.12),(.25,.014,.28),'#213f35' if kind=='chef' else '#c7b697',.018)
        box((.085,-.113,.35),(.07,.009,.026),'#d3b46e',.004)
        box((0,-.119,.17),(.11,.008,.073),'#526052' if kind=='chef' else '#a7977b',.008)
    finish('body_'+kind)

loft([(.015,.073,.078,0),(-.08,.079,.079,0),(-.25,.064,.064,0),(-.42,.054,.056,0)]);finish('thigh')
loft([(.02,.055,.058,0),(-.09,.061,.064,.006),(-.27,.043,.046,.003),(-.40,.039,.039,0)]);finish('shin')
ell((0,-.047,-.045),(.055,.12,.045),'#ffffff',seg=16,rings=8);box((0,-.047,-.075),(.109,.23,.025),'#45433f',.012);finish('shoe')
ell((0,0,-.055),(.066,.069,.085));loft([(-.025,.064,.067,0),(-.15,.056,.057,0),(-.28,.044,.045,0)]);finish('upperarm')
loft([(.02,.045,.046,0),(-.08,.047,.046,0),(-.23,.029,.030,0)]);finish('forearm')
ell((0,-.008,-.047),(.035,.022,.062));ell((-.031,-.015,-.022),(.014,.016,.032),seg=10,rings=8);finish('hand')
loft([(-.005,.102,.09,0),(.055,.103,.09,0)],'#eeeade',n=20);ell((0,0,.081),(.121,.10,.06),'#faf8f2',seg=20,rings=10);finish('chef_cap')

# Shared runtime kit: every part remains joint-local, no textures.
bpy.ops.object.select_all(action='DESELECT')
for o in parts.values():o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'people-kit.glb'),export_format='GLB',use_selection=True,export_animations=False)
kit_collection=bpy.data.collections.new('AUTHORING • joint-local parts');bpy.context.scene.collection.children.link(kit_collection)
for o in parts.values():
    for c in list(o.users_collection):c.objects.unlink(o)
    kit_collection.objects.link(o);o.hide_render=True;o.hide_set(True)

def build_person(name,role,female,skin,cloth,hair,style,x=0):
    objects=[]
    def add(part,bone,pos,tint='#ffffff'):
        src=parts[part];o=src.copy();o.data=src.data.copy();bpy.context.collection.objects.link(o);o.hide_render=False;o.hide_set(False);o.name=name+'_'+part;o.location=pos
        rgb=color(tint);rgb=tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)
        for v in o.data.color_attributes['Color'].data:v.color=(*(v.color[i]*rgb[i] for i in range(3)),1)
        vg=o.vertex_groups.new(name=bone);vg.add(list(range(len(o.data.vertices))),1,'REPLACE');objects.append(o)
    add('body_'+(role if role!='guest' else 'blouse' if female else 'shirt'),'Spine',(0,0,.91),cloth if role=='guest' else '#ffffff')
    add('head_female' if female else 'head_male','Head',(0,0,1.59),skin);add('hair_'+style,'Head',(0,0,1.59),hair)
    if role=='chef':add('chef_cap','Head',(0,0,1.72))
    for side,sign in [('Left',1),('Right',-1)]:
        add('thigh',side+'UpLeg',(sign*.083,0,.91),'#303b40');add('shin',side+'Leg',(sign*.083,0,.49),'#303b40');add('shoe',side+'Foot',(sign*.083,0,.09),'#272c2d')
        add('upperarm',side+'Arm',(sign*.205,0,1.36),cloth if role=='guest' else '#eeebe2' if role=='chef' else '#29463e' if role=='server' else '#6f8d97')
        add('forearm',side+'ForeArm',(sign*.205,0,1.08),skin);add('hand',side+'Hand',(sign*.205,0,.85),skin)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();mesh=bpy.context.object;mesh.name=name+'_skin';bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    mesh.data.materials.clear();mesh.data.materials.append(mat)
    for p in mesh.data.polygons:p.material_index=0
    arm=bpy.data.armatures.new(name+'_skeleton');rig=bpy.data.objects.new(name,arm);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);mesh.select_set(False);bpy.ops.object.mode_set(mode='EDIT')
    def bone(n,h,t,parent=None):
        b=arm.edit_bones.new(n);b.head=h;b.tail=t
        if parent:b.parent=arm.edit_bones[parent]
    bone('Hips',(0,0,.86),(0,0,.96));bone('Spine',(0,0,.91),(0,0,1.18),'Hips');bone('Spine1',(0,0,1.18),(0,0,1.40),'Spine');bone('Head',(0,0,1.40),(0,0,1.73),'Spine1')
    for side,sign in [('Left',1),('Right',-1)]:
        bone(side+'UpLeg',(sign*.083,0,.91),(sign*.083,0,.49),'Hips');bone(side+'Leg',(sign*.083,0,.49),(sign*.083,0,.09),side+'UpLeg');bone(side+'Foot',(sign*.083,0,.09),(sign*.083,-.13,.045),side+'Leg')
        bone(side+'Arm',(sign*.205,0,1.36),(sign*.205,0,1.08),'Spine1');bone(side+'ForeArm',(sign*.205,0,1.08),(sign*.205,0,.85),side+'Arm');bone(side+'Hand',(sign*.205,0,.85),(sign*.205,0,.75),side+'ForeArm')
    bpy.ops.object.mode_set(mode='OBJECT');mesh.parent=rig;m=mesh.modifiers.new('Shared humanoid rig','ARMATURE');m.object=rig
    rig.animation_data_create()
    for clip,amp in [('idle',0),('walk',.48),('run',.75)]:
        action=bpy.data.actions.new(clip);rig.animation_data.action=action
        for frame in range(1,34,4):
            phase=(frame-1)/32*math.tau
            for b in rig.pose.bones:b.rotation_mode='XYZ';b.rotation_euler=(0,0,0)
            for side,sign in [('Left',1),('Right',-1)]:
                sw=math.sin(phase)*sign*amp
                rig.pose.bones[side+'UpLeg'].rotation_euler.x=sw
                rig.pose.bones[side+'Leg'].rotation_euler.x=-max(0,math.sin(phase)*sign)*amp*.85
                rig.pose.bones[side+'Arm'].rotation_euler.x=-sw*.65
                rig.pose.bones[side+'ForeArm'].rotation_euler.x=.12+max(0,sw)*.25
            rig.pose.bones['Spine'].rotation_euler.y=math.sin(phase)*(.012 if clip=='idle' else .025)
            for b in rig.pose.bones:b.keyframe_insert('rotation_euler',frame=frame,group=b.name)
        track=rig.animation_data.nla_tracks.new();track.name=clip;strip=track.strips.new(clip,1,action)
    rig.animation_data.action=None
    for track in rig.animation_data.nla_tracks:track.mute=True
    bpy.context.scene.frame_set(1)
    for b in rig.pose.bones:b.rotation_euler=(0,0,0)
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);mesh.select_set(True)
    for track in rig.animation_data.nla_tracks:track.mute=False
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS')
    for track in rig.animation_data.nla_tracks:track.mute=True
    for b in rig.pose.bones:b.rotation_euler=(0,0,0)
    rig.location.x=x;return rig

people=[('linh','chef',True,'#e8b68f','#eeeade','#30221c','bun'),('minh','chef',False,'#c58e68','#eeeade','#292320','short'),('phuc-vu','server',True,'#dba77d','#29463e','#342822','bun'),('tap-vu','steward',False,'#ac7555','#6f8d97','#34322f','short'),('khach-lan','guest',True,'#edc8aa','#a65648','#38291f','bob'),('khach-an','guest',False,'#c28c66','#496e77','#2b2520','short'),('khach-mai','guest',True,'#986648','#c2a368','#292525','bun'),('khach-bao','guest',False,'#d6ac8b','#58665b','#a5a199','short')]
for i,person in enumerate(people):build_person(*person,x=(i-3.5)*.65)

# Studio gallery saved in Blender for hand editing and a rendered contact sheet.
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.005));floor=bpy.context.object;floor.name='Gallery floor';fm=bpy.data.materials.new('Warm studio stone');fm.diffuse_color=(.12,.16,.15,1);floor.data.materials.append(fm)
scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Studio world');scene.world.color=(.25,.25,.25)
def area(name,pos,power,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(1,-4,6),1100,6);area('Fill',(-4,-2,3),700,5);area('Rim',(2,3,5),1200,5)
camdata=bpy.data.cameras.new('Collection camera');cam=bpy.data.objects.new('Collection camera',camdata);scene.collection.objects.link(cam);cam.location=(3,-10,4);cam.rotation_euler=(Vector((0,0,.95))-cam.location).to_track_quat('-Z','Y').to_euler();camdata.type='ORTHO';camdata.ortho_scale=6.3;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.render.resolution_x=1800;scene.render.resolution_y=850;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG';scene.render.filepath=str(ROOT/'reports/character-collection.png')
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(AUTHOR/'solavita-character-collection.blend'))
bpy.ops.render.render(write_still=True)
report={'parts':{n:sum(len(p.vertices)-2 for p in o.data.polygons) for n,o in parts.items()},'characters':[p[0] for p in people],'files':{p.name:p.stat().st_size for p in OUT.glob('*.glb')},'notes':'Original stylized modular meshes. One vertex-colour material, rigid bone weights. Crowd uses shared instanced parts.'}
(ROOT/'reports/character-collection-assets.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report))

