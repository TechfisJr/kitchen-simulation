import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {PALETTE} from '../data/themes';
import * as kit from './themeKit';
import * as truc from './truc';

/* =====================================================================
 * Trúc theme furniture (floor 3), after the restaurant photos:
 *  - the tub chair: a taupe leather barrel back that dips towards the arms, a round seat cushion,
 *    and a walnut base cage of slender slats between a seat ring and a floor ring
 *  - fluted walnut cladding for the bar: wide convex staves, an LED wash under the top lip and at the toe kick
 * Local frames follow the GLBs they replace or dress: the chair faces +z, the bar's guest side is +z.
 * ===================================================================== */

/** Barrel back: a swept rounded section round the seat, tallest at the back (+π/2 from the front), lower at the arms. */
function barrelBack(R:number,t:number,top:number,arms:number,seat:number,arc:number){
 const steps=56,rr=t/2,pos:number[]=[],idx:number[]=[];
 // Cross-section (radius, height) at one angle: inner face up, a rounded top roll, outer face down.
 const section=(H:number)=>{const s:[number,number][]=[[R-rr,seat],[R-rr,(seat+H-rr)/2]];
  for(let k=0;k<=8;k++){const a=Math.PI-k/8*Math.PI;s.push([R+Math.cos(a)*rr,H-rr+Math.sin(a)*rr]);}
  s.push([R+rr,(seat+H-rr)/2],[R+rr,seat]);return s;};
 const ring=section(top).length,sections:[number,number,number][][]=[];
 for(let i=0;i<=steps;i++){
  const u=i/steps,th=-Math.PI/2-arc/2+u*arc;// centred on the back (-z)
  const w=Math.abs(u-.5)*2,H=top-(top-arms)*w*w,cx=Math.cos(th),cz=Math.sin(th);
  const pts=section(H).map(([r,y])=>[cx*r,y,cz*r] as [number,number,number]);sections.push(pts);for(const q of pts)pos.push(...q);
 }
 for(let i=0;i<steps;i++)for(let k=0;k<ring-1;k++){const a=i*ring+k,b=a+ring;idx.push(a,b,a+1,a+1,b,b+1);}
 const sweep=new T.BufferGeometry();sweep.setAttribute('position',new T.Float32BufferAttribute(pos,3));sweep.setIndex(idx);sweep.computeVertexNormals();
 // Faces must look outward: check the outer face half-way round, flip the winding if needed.
 const nor=sweep.getAttribute('normal'),mid=Math.floor(steps/2)*ring+ring-2,mx=pos[mid*3],mz=pos[mid*3+2];
 if(nor.getX(mid)*mx+nor.getZ(mid)*mz<0){for(let i=0;i<idx.length;i+=3){const t2=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t2;}sweep.setIndex(idx);sweep.computeVertexNormals();}
 const parts=[sweep.toNonIndexed()];sweep.dispose();
 // Flat end caps under the arm rolls (own vertices, so the sweep keeps its smooth normals).
 for(const [i,dir] of [[0,-1],[steps,1]] as const){const s=sections[i],cap:number[]=[];
  for(let k=1;k<ring-1;k++)cap.push(...s[0],...s[k],...s[k+1]);
  const cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(cap,3));cg.computeVertexNormals();
  // Point the cap along the sweep's end direction.
  const th=-Math.PI/2-arc/2+(i/steps)*arc,tx=-Math.sin(th)*dir,tz=Math.cos(th)*dir,n=cg.getAttribute('normal');
  if(n.getX(0)*tx+n.getZ(0)*tz<0){const a=cg.getAttribute('position') as T.BufferAttribute;for(let v=0;v<a.count;v+=3){const x=a.getX(v+1),y=a.getY(v+1),z=a.getZ(v+1);a.setXYZ(v+1,a.getX(v+2),a.getY(v+2),a.getZ(v+2));a.setXYZ(v+2,x,y,z);}cg.computeVertexNormals();}
  parts.push(cg);}
 const out=mergeGeometries(parts);parts.forEach(q=>q.dispose());return out;
}
function puck(R:number,h:number,bevel:number,seg=40){
 return new T.LatheGeometry([[0,0],[R-bevel,0],[R-bevel*.3,bevel*.3],[R,bevel],[R,h-bevel],[R-bevel*.3,h-bevel*.3],[R-bevel,h],[0,h]].map(([x,y])=>new T.Vector2(x,y)),seg);
}
let chairProto:T.Group|null=null;
/** Tub chair, about 0.56 m wide and 0.79 m high, seat cushion top at 0.48 m. */
export function tubChair(){
 if(!chairProto){
  const p=PALETTE!,g=new T.Group(),walnut=kit.wood(p.wood,.42),hide=truc.leather('#6a5341'),seatHide=truc.leather('#9a8264');
  const add=(geo:T.BufferGeometry,m:T.Material,y=0)=>{kit.metricUV(geo);const mesh=new T.Mesh(geo,m);mesh.position.y=y;mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);};
  // Base cage: floor ring, seat ring, slats all round, four slightly heavier posts.
  // A band of square-ish section swept round (inner foot, outer foot, outer top, inner top, back to the start).
  const ring=(r:number,y:number,tube:number,h:number)=>{const m=new T.LatheGeometry([[r-tube,-h/2],[r,-h/2],[r,h/2],[r-tube,h/2],[r-tube,-h/2]].map(([x,yy])=>new T.Vector2(x,yy)),48);
   m.translate(0,y,0);return m.toNonIndexed();};
  const parts:T.BufferGeometry[]=[ring(.255,.02,.022,.04),ring(.262,.37,.026,.05)];
  for(let k=0;k<30;k++){const a=k/30*Math.PI*2,s=new T.BoxGeometry(.014,.31,.012);s.rotateY(-a);s.translate(Math.cos(a)*.248,.195,Math.sin(a)*.248);parts.push(s.toNonIndexed());}
  for(const a of [Math.PI/4,3*Math.PI/4,5*Math.PI/4,7*Math.PI/4]){const s=new T.BoxGeometry(.034,.37,.03);s.rotateY(-a);s.translate(Math.cos(a)*.245,.185,Math.sin(a)*.245);parts.push(s.toNonIndexed());}
  add(mergeGeometries(parts),walnut);
  // Seat cushion and the leather barrel back.
  add(puck(.235,.085,.03),seatHide,.395);
  add(barrelBack(.255,.065,.79,.64,.395,Math.PI*1.32),hide);
  // A walnut rim under the back's foot, where it meets the seat ring.
  // Torus arcs start at +x and run towards +z once laid flat; turn the arc so it is centred on the back (-z).
  const rim=new T.TorusGeometry(.262,.012,8,48,Math.PI*1.32);rim.rotateX(Math.PI/2);rim.rotateY(Math.PI/2+Math.PI*.66);rim.translate(0,.405,0);
  add(rim,walnut);
  g.traverse(o=>{if(o instanceof T.Mesh)o.userData.sharedGeometry=true;});
  chairProto=g;
 }
 const c=chairProto.clone(true);c.traverse(o=>{if(o instanceof T.Mesh)o.userData.sharedGeometry=true;});
 const out=new T.Group();out.add(c);return out;
}

/** Fluted walnut skin on the guest face (+z) and both ends of a counter w × d × h, with LED washes. */
export function flutedSkin(w:number,d:number,h:number){
 const p=PALETTE!,g=new T.Group(),y0=.11,y1=h-.075,H=y1-y0;
 // The LED under the top's lip washes down the staves: warm at the top, gone by the toe kick (local height).
 const walnut=kit.wood(p.wood,.38).clone(),washTop={value:y1};
 walnut.onBeforeCompile=s=>{s.uniforms.washTop=washTop;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float vWashY;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWashY=transformed.y;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vWashY;\nuniform float washTop;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float k=smoothstep(washTop-.6,washTop-.01,vWashY);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.42)*k*k*.9;}');};
 walnut.customProgramCacheKey=()=>'truc-stave-wash';
 // Wide, shallow staves (about 20 cm, bowed out 2 cm) as on the photos' counters: arcs of a 0.26 m radius.
 const C=.2,S=.02,R=(C*C/4+S*S)/(2*S);
 const staves:T.BufferGeometry[]=[];
 const run=(len:number,place:(u:number)=>[number,number,number]/* x,z,rotY */)=>{const n=Math.max(1,Math.round(len/C)),c=len/n,t=Math.asin(Math.min(1,c/2/R));
  for(let i=0;i<n;i++){const u=-len/2+(i+.5)*c,[x,z,ry]=place(u),s=new T.CylinderGeometry(R,R,H,10,1,true,-t,2*t);
   s.translate(0,y0+H/2,-R*Math.cos(t));s.rotateY(ry);s.translate(x,0,z);staves.push(s.toNonIndexed());
   // Cap: the stave's section (a circular segment) closing its top under the counter's lip.
   const sh=new T.Shape();for(let k=0;k<=8;k++){const a=-t+2*t*k/8,px=R*Math.sin(a),py=-(R*Math.cos(a)-R*Math.cos(t));if(k)sh.lineTo(px,py);else sh.moveTo(px,py);}sh.closePath();
   const cap=new T.ShapeGeometry(sh);cap.rotateX(-Math.PI/2);cap.translate(0,y1,0);cap.rotateY(ry);cap.translate(x,0,z);staves.push(cap.toNonIndexed());}};
 run(w,u=>[u,d/2+.004,0]);
 run(d,u=>[w/2+.004,u,Math.PI/2]);
 run(d,u=>[-w/2-.004,u,-Math.PI/2]);
 const sg=mergeGeometries(staves);staves.forEach(s=>s.dispose());kit.metricUV(sg);
 const st=new T.Mesh(sg,walnut);st.castShadow=true;st.receiveShadow=true;g.add(st);
 // Toe kick: a recessed black plinth with a warm LED line, and the LED under the top's lip.
 const box=(sx:number,sy:number,sz:number,x:number,y:number,z:number,m:T.Material)=>{const b=new T.Mesh(kit.metricBox(sx,sy,sz),m);b.position.set(x,y,z);g.add(b);};
 box(w-.02,y0-.006,d-.04,0,(y0-.006)/2,0,new T.MeshStandardMaterial({color:'#0d0b09',roughness:.8}));
 box(w-.06,.012,.012,0,.03,d/2-.01,kit.glow(p.lamp,2.4));
 box(w+.02,.012,.016,0,y1+.006,d/2+.05,kit.glow(p.lamp,2.8));
 g.traverse(o=>{o.raycast=()=>{};});
 return g;
}

/* ---------- blue-and-white on the display island ---------- */
/** The island's ceramics (photos 2, 3 and 6): jars, vases and their lids take the blue-and-white skin on a lathe
 *  unwrap (u round the body, v foot to lip), the standing chargers the plate face on a planar one, the lidded
 *  boxes a white glaze; their cobalt ribs stay. The asset's own UVs are box projections, so they are replaced.
 *  Returns null to leave a mesh as it is. */
export function trucCeramic(o:T.Mesh):T.Material|null{
 const n=o.name;
 if(!/^(Deck|Hi|Lo|Mid)/.test(n)||/Rib[XY]$/.test(n))return null;
 if(/Plate$/.test(n)){o.geometry=planarUV(o.geometry);return truc.plate();}
 if(/Box/.test(n))return truc.whiteGlaze();
 if(/(Body|Vase|Lid)$/.test(n)){let h=0;for(const ch of n)h=(h*31+ch.charCodeAt(0))>>>0;o.geometry=latheUV(o.geometry,n.endsWith('Lid'));return truc.porcelain(h%2);}
 return null;
}
function latheUV(src:T.BufferGeometry,lid:boolean){
 const g=src.index?src.toNonIndexed():src.clone(),p=g.getAttribute('position');g.computeBoundingBox();const b=g.boundingBox!;
 const cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2,h=Math.max(b.max.y-b.min.y,1e-4),rad=Math.max(b.max.x-cx,b.max.z-cz);
 // Repeat the skin round wide pieces so the flowers keep their shape.
 const k=lid?1:Math.max(1,Math.round(2*Math.PI*rad/(h*1.7))),uv=new Float32Array(p.count*2);
 for(let i=0;i+2<p.count;i+=3){
  const u=[0,1,2].map(j=>{const x=p.getX(i+j)-cx,z=p.getZ(i+j)-cz;return Math.hypot(x,z)<1e-5?NaN:Math.atan2(z,x)/(2*Math.PI)+.5;});
  const ok=u.filter(v=>!isNaN(v));
  // A face across the seam continues past 1 (the skin wraps); a vertex on the axis takes its neighbours' angle.
  if(ok.length&&Math.max(...ok)-Math.min(...ok)>.5)for(let j=0;j<3;j++)if(u[j]<.5)u[j]+=1;
  const mean=ok.length?u.filter(v=>!isNaN(v)).reduce((a,v)=>a+v,0)/ok.length:.5;
  for(let j=0;j<3;j++){const t=(p.getY(i+j)-b.min.y)/h;uv[(i+j)*2]=(isNaN(u[j])?mean:u[j])*k;uv[(i+j)*2+1]=lid?.86+.14*t:t;}
 }
 g.setAttribute('uv',new T.BufferAttribute(uv,2));return g;
}
function planarUV(src:T.BufferGeometry){
 const g=src.clone(),p=g.getAttribute('position');g.computeBoundingBox();const b=g.boundingBox!;
 const cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2,R=Math.max(b.max.x-cx,b.max.z-cz,1e-4),uv=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){uv[i*2]=(p.getX(i)-cx)/(2*R)+.5;uv[i*2+1]=.5-(p.getZ(i)-cz)/(2*R);}
 g.setAttribute('uv',new T.BufferAttribute(uv,2));return g;
}
