"""Adapt existing licensed humanoid rigs; preserve chef originals and animation."""
import bpy,math,json,sys
sys.path.insert(0,str(__import__("pathlib").Path(__file__).resolve().parent))
from fit_staff_heads import fit_head,sample_colour,texture_of
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]
out=root/'public/assets/characters/service';out.mkdir(parents=True,exist_ok=True)
def material(name,color,rough=.78,double=False):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;m.use_backface_culling=not double
 bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough
 return m
def smooth(a,b,x):t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def blend(*pairs):
 out={}
 for w,f in pairs:
  for k,v in w.items():out[k]=out.get(k,0)+v*f
 s=sum(out.values()) or 1
 return {k:v/s for k,v in out.items() if v/s>.002}
def surface_of(obj,rig):
 """BVH plus a nearest-point skin-weight lookup over one skinned mesh."""
 obj.data.calc_loop_triangles()
 points=[obj.matrix_world@v.co for v in obj.data.vertices];tris=[tuple(t.vertices) for t in obj.data.loop_triangles]
 bvh=BVHTree.FromPolygons(points,tris,all_triangles=True)
 def weights(hit,index):
  w={};ids=tris[index];factors=[1/max((points[i]-hit).length,.0001) for i in ids];total=sum(factors)
  for vi,f in zip(ids,factors):
   for g in obj.data.vertices[vi].groups:
    name=obj.vertex_groups[g.group].name
    if name in rig.data.bones:w[name]=w.get(name,0)+g.weight*f/total
  return w
 return bvh,weights
def skinned(name,verts,weights,faces,mat,rig):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
 world=obj.matrix_world.copy();obj.parent=rig;obj.matrix_world=world
 for i,w in enumerate(weights):
  for bone,value in w.items():
   vg=obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone);vg.add([i],value,'REPLACE')
 mod=obj.modifiers.new('Follow garment skin','ARMATURE');mod.object=rig
 for poly in mesh.polygons:poly.use_smooth=True
 return obj
report=[]
sources={'guest':'man','server':'woman','server-nam':'man','server-vy':'woman','steward':'man'}
for role,source_name in sources.items():
 for lod in ['near','far']:
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.ops.import_scene.gltf(filepath=str(root/f'public/assets/characters/guests/{source_name}-{lod}.glb'))
  meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
  bone=lambda n:rig.matrix_world@rig.data.bones[n].head_local
  hip=bone('Hips').z
  if role=='guest':
   mat=material('Warm grey porcelain',(.49,.475,.44))
   for o in meshes:o.data.materials.clear();o.data.materials.append(mat)
  else:
   # Reuse the near texture for head/hands even when the compact far asset has none.
   if lod=='far':
    old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(root/f'public/assets/characters/guests/{source_name}-near.glb'))
    imported=set(bpy.data.objects)-old;source=next(m for m in bpy.data.materials if m.use_nodes and any(n.type=='TEX_IMAGE' and n.image for n in m.node_tree.nodes))
    for o in meshes:o.data.materials.clear();o.data.materials.append(source)
    for o in imported:bpy.data.objects.remove(o,do_unlink=True)
   shirt=material('Ivory shirt',(.8,.79,.73));vest=material('Charcoal tailored vest',(.035,.045,.046));pants=material('Tailored trousers',(.045,.052,.055));shoe=material('Leather shoes',(.018,.021,.023))
   for o in meshes:
    for mat in [shirt,vest,pants,shoe]:o.data.materials.append(mat)
    for poly in o.data.polygons:
     p=o.matrix_world@poly.center;x,y,z=p
     # Classify by skin weights so cuffs and sleeves follow anatomy cleanly.
     weights={}
     for vi in poly.vertices:
      for g in o.data.vertices[vi].groups:
       name=o.vertex_groups[g.group].name
       weights[name]=weights.get(name,0)+g.weight
     main=max(weights,key=weights.get) if weights else ''
     # Only hands keep the source texture; what remains of its head/neck is
     # the T-shirt neckline under the jacket and becomes shirt.
     if any(n in main for n in ['Hand','Thumb','Index','Middle','Ring','Pinky']):continue
     if any(n in main for n in ['Foot','Toe']):poly.material_index=4
     # Shirt tucked in at the waistband: no ragged jacket hem below the belt line.
     elif z<hip+.03 and 'Arm' not in main:poly.material_index=3
     else:poly.material_index=1
   server=role.startswith('server')
   apron_rgb=(.025,.038,.035) if server else (.12,.19,.21)
   apron=material('Service apron' if server else 'Steward slate apron',apron_rgb,.86)
   trim=material('Apron seams',(.12,.15,.13) if server else (.24,.32,.33))
   # Pocket is the apron cloth itself, a shade lighter; a contrasting patch read as a decal.
   pocket=material('Apron pocket cloth',tuple(c*1.25+.006 for c in apron_rgb),.86)
   gold=material('Brushed brass name badge',(.48,.34,.14),.35)
   # Build the uniform directly on the body's rest surface. Transfer actual
   # skin weights, including Spine01/Spine02 (there is no Spine2 in this rig).
   body=meshes[0];surface,weights_at=surface_of(body,rig)
   def sample(x,z,offset=.003):
    hit,normal,index,dist=surface.ray_cast(Vector((x,-1,z)),Vector((0,1,0)),2)
    if hit is None:hit,normal,index,dist=surface.find_nearest(Vector((x,-.10,z)))
    return hit+normal*offset,weights_at(hit,index)
   width=.14 if source_name=='woman' else .17
   top_z=hip+.015;drop=.315
   def cloth(x,z,offset):
    # Bridge the space between legs with a hanging panel, not a body decal.
    top,top_w=sample(x,top_z,.004)
    samples=[sample(width*u,z,.004)[0].y for u in [-.9,-.5,.5,.9]]
    depth=min(samples)-.008+.018*(x/width)**2
    t=max(0,min(1,(top_z-z)/.075))
    y=top.y*(1-t)+depth*t
    # Waist follows the hips; lower down each half follows its own thigh so
    # a stride no longer drives the leg through a rigid panel.
    a=max(abs(x),.07);left=sample(-a,z)[1];right=sample(a,z)[1];s=smooth(-.045,.045,x)
    k=.95*smooth(0,.5,(top_z-z)/drop)
    return Vector((x,y-offset,z)),blend((top_w,1-k),(left,k*(1-s)),(right,k*s))
   def patch(name,x0,x1,z0,z1,mat,cols,rows,offset=.003):
    verts=[];weights=[];faces=[]
    for row in range(rows+1):
     z=z0+(z1-z0)*row/rows
     for col in range(cols+1):
      x=x0+(x1-x0)*col/cols
      pt,w=(sample(x,z,offset) if name=='Name badge' else cloth(x,z,offset));verts.append(pt);weights.append(w)
    for row in range(rows):
     for col in range(cols):
      a=row*(cols+1)+col;faces.append((a,a+1,a+cols+2,a+cols+1))
    return skinned(name,verts,weights,faces,mat,rig)
   chest=bone('Spine').z-.065
   patch('Tailored half apron',-width,width,hip-.30,top_z,apron,20,18,.004)
   patch('Apron waistband',-width,width,hip-.005,hip+.02,trim,20,2,.006)
   patch('Apron pocket',.03,width-.025,hip-.19,hip-.115,pocket,8,6,.0065)
   patch('Name badge',-.082,-.022,chest-.009,chest+.009,gold,8,3,.003)
   # Apron ties wrap the whole waist and hide the source jacket's zigzag hem.
   # Each ray walks outward through every garment layer of the torso and stops
   # at a gap, so the arms hanging beside the hips are never swallowed.
   def outermost(origin,d):
    reach=None;start=origin
    for _ in range(12):
     hit,_,_,dist=surface.ray_cast(start,d,.3)
     if hit is None:break
     r=(hit-origin).length
     if reach is not None and r-reach>.035:break
     reach=r;start=hit+d*.002
    return reach
   hips_c=bone('Hips');segs=48;levels=[hip-.008,hip+.012,hip+.032,hip+.05]
   rings=[]
   for z in levels:
    c=Vector((hips_c.x,hips_c.y,z))
    rings.append([outermost(c,Vector((math.sin(2*math.pi*k/segs),-math.cos(2*math.pi*k/segs),0))) or .14 for k in range(segs)])
   # One clean band: every row uses the widest layer at its angle, smoothed.
   band=[max(r[k] for r in rings)+.007 for k in range(segs)]
   for _ in range(2):band=[(band[k-1]+2*band[k]+band[(k+1)%segs])/4 for k in range(segs)]
   verts=[];weights=[];faces=[]
   for z in levels:
    c=Vector((hips_c.x,hips_c.y,z))
    for k in range(segs):
     d=Vector((math.sin(2*math.pi*k/segs),-math.cos(2*math.pi*k/segs),0));p=c+d*band[k]
     hit,_,index,_=surface.find_nearest(p);verts.append(p);weights.append(weights_at(hit,index))
   for r in range(len(levels)-1):
    for k in range(segs):a=r*segs+k;b=r*segs+(k+1)%segs;faces.append((a,b,b+segs,a+segs))
   skinned('Apron waist ties',verts,weights,faces,material('Apron tie band',trim.diffuse_color[:3],.8,double=True),rig)
  if role!='guest':
   donor={'server':'woman-base-character','server-nam':'man-base-character','server-vy':'female-athlete','steward':'businessman'}[role]
   heads,donor_skin,neck_offset=fit_head(meshes,rig,root/'assets/source/staff'/f'{donor}.glb',lod)
   neck,headpos=bone('neck'),bone('Head')
   # Hands and the body's neck keep the source texture; retint it to the
   # donor face so a dark-skinned face no longer has pale hands.
   skin_img=texture_of(body.data.materials[0])
   own_skin=sample_colour(body,lambda p,poly:poly.material_index==0 and p.z<neck.z-.25)
   if skin_img is not None and donor_skin is not None and own_skin is not None:
    ratio=np.clip(np.asarray(donor_skin)/np.maximum(own_skin,.02),.25,2.5)
    tinted=skin_img.copy();tinted.name=f'{role} skin basecolor'
    w,h=tinted.size;px=np.empty(w*h*4,np.float32);tinted.pixels.foreach_get(px);px=px.reshape(-1,4)
    px[:,:3]=np.clip(px[:,:3]*ratio,0,1);tinted.pixels.foreach_set(px.ravel());tinted.pack()
    mat0=body.data.materials[0].copy();mat0.name=f'{role} skin'
    for n in mat0.node_tree.nodes:
     if n.type=='TEX_IMAGE' and n.image==skin_img:n.image=tinted
    body.data.materials[0]=mat0
    print(role,lod,'skin ratio',ratio.round(3))
   # Mandarin collar over the head/body seam. Body rays come from outside in,
   # so they land on the outermost garment layer (the source jacket's own
   # collar included); head rays go inside out, so they find neck skin, not
   # hair hanging behind it. Top rows hug the neck; the throat is left open.
   bsurf,bweights=surface_of(body,rig);hsurfs=[surface_of(o,rig)[0] for o in heads]
   def radius(c,d):
    found=[]
    hit=bsurf.ray_cast(c+d*.35,-d,.35)[0]
    if hit is not None:found.append((hit-c).length)
    for h in hsurfs:
     hit=h.ray_cast(c,d,.2)[0]
     if hit is not None:found.append((hit-c).length)
    return max(found) if found else .06
   axis=(headpos-neck).normalized();levels=[-.034,-.02,-.006,.01,.026];segs=48
   neck=neck+neck_offset  # collar centred on the real neck, not the joint
   dirs=[Vector((math.sin(2*math.pi*k/segs),-math.cos(2*math.pi*k/segs),0)) for k in range(segs)]
   # Like a shirt collar, the band rises toward the nape (also hiding where
   # the donor's neck starts to slope into its own shoulders).
   lift=lambda r,k:(.004+.018*max(0,(dirs[k].y+.6)/1.6))*r/(len(levels)-1)
   centre=lambda dz:neck+axis*(dz/axis.z)
   def head_r(c,d):
    hits=[h.ray_cast(c,d,.2)[3] for h in hsurfs];hits=[x for x in hits if x is not None]
    return max(hits) if hits else None
   # A standing band around the fitted neck: its radius is the neck skin
   # (largest over the band's height), only the foot flares, by at most 3 cm,
   # to sit on the shoulders. It is a collar, not a cape.
   neck_r=[]
   for k in range(segs):
    rs=[head_r(centre(dz+lift(r,k)),dirs[k]) for r,dz in enumerate(levels) if dz>=0]
    rs=[x for x in rs if x is not None];neck_r.append((max(rs) if rs else .055)+.005)
   neck_r=[sorted(neck_r[(k+j)%segs] for j in range(-2,3))[2] for k in range(segs)]
   for _ in range(3):neck_r=[(neck_r[k-1]+2*neck_r[k]+neck_r[(k+1)%segs])/4 for k in range(segs)]
   flare=[min(neck_r[k]+.03,max(neck_r[k]+.006,(bsurf.ray_cast(centre(levels[0])+dirs[k]*.35,-dirs[k],.35)[3] and .35-bsurf.ray_cast(centre(levels[0])+dirs[k]*.35,-dirs[k],.35)[3] or 0)+.004)) for k in range(segs)]
   for _ in range(2):flare=[(flare[k-1]+2*flare[k]+flare[(k+1)%segs])/4 for k in range(segs)]
   rings=[flare,[(f+2*n)/3 for f,n in zip(flare,neck_r)]]+[neck_r]*(len(levels)-2)
   def envelope(p):
    """Collar radius at a point's height and angle, or None outside the band."""
    dz=p.z-neck.z
    if not levels[0]+.004<dz<levels[-1]:return None
    k=(math.atan2(p.x-centre(dz).x,-(p.y-centre(dz).y))/(2*math.pi)*segs)%segs
    k0=int(k)%segs;k1=(k0+1)%segs;fk=k-int(k)
    for r in range(len(levels)-1):
     lo=levels[r]+lift(r,k0);hi=levels[r+1]+lift(r+1,k0)
     if lo<=dz<=hi:
      fr=(dz-lo)/(hi-lo);ring=lambda kk:rings[r][kk]*(1-fr)+rings[r+1][kk]*fr
      return ring(k0)*(1-fk)+ring(k1)*fk
    return None
   # Anything still poking out of the collar (jacket ruffles, the donor's
   # shoulder slope) is pressed in just under it.
   pressed=0
   for o in [body,*heads]:
    for v in o.data.vertices:
     p=o.matrix_world@v.co;R=envelope(p)
     if R is None:continue
     c=centre(p.z-neck.z);d=Vector((p.x-c.x,p.y-c.y,0))
     if d.length>R-.003:
      d.length=R-.003;v.co=o.matrix_world.inverted()@Vector((c.x+d.x,c.y+d.y,p.z));pressed+=1
   print(role,lod,'vertices pressed under collar',pressed)
   opening=lambda k,r:False  # closed band: a notch read as a hole at game scale
   verts=[];weights=[];faces=[]
   for r,dz in enumerate(levels+[levels[-1]-.005]):
    inner=r==len(levels);src=rings[-1] if inner else rings[r]
    for k in range(segs):
     c=centre(dz+lift(min(r,len(levels)-1),k));t=min(1,r/(len(levels)-1))
     # Fold back inside at the top edge to give the collar visible thickness.
     p=c+dirs[k]*(src[k]-(.003 if inner else 0))
     hit,_,index,_=bsurf.find_nearest(p)
     verts.append(p);weights.append(blend((bweights(hit,index),1-t*t),({'neck':1},t*t)))
   for r in range(len(levels)):
    for k in range(segs):
     if opening(k,r) or opening((k+1)%segs,r):continue
     a=r*segs+k;b=r*segs+(k+1)%segs;faces.append((a,b,b+segs,a+segs))
   collar=material('Ivory stand collar',(.8,.79,.73),.78,double=True)
   skinned('Shirt stand collar',verts,weights,faces,collar,rig)
  for i,o in enumerate(meshes):o.name=f'Body{i}';o.data.name=f'BodyGeometry{i}'
  # Smooth shading retains the detailed silhouette without faceted mannequin joints.
  for o in bpy.context.scene.objects:
   if o.type=='MESH':
    for p in o.data.polygons:p.use_smooth=True
  if lod=='near':bpy.ops.wm.save_as_mainfile(filepath=str(root/f'assets/blender/{role}-refined.blend'))
  dest=out/f'{role}-{lod}.glb';bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_animations=True,export_image_format='JPEG',export_jpeg_quality=88)
  report.append({'role':role,'lod':lod,'bytes':dest.stat().st_size,'triangles':sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')})
(root/'reports/service-characters-assets.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
