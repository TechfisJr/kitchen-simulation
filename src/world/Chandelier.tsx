import {useMemo} from 'react';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CEILING_HEIGHT} from '../data/realistic';
import type {Palette} from '../data/themes';
import * as kit from './themeKit';
import {lodGlass} from './glassLod';
import {useLightingMode,getLightingPreset} from './lightingMode';

/* =====================================================================
 * Two-tier cut-crystal chandelier with white candle shades (12 + 8 lights).
 * Faceted parts are low-segment lathes with flat shading, so they catch light like cut glass.
 * Everything is merged per material: crystal, gilt, shade, candle sleeve, glow.
 * ===================================================================== */

type Parts=Record<'crystal'|'gold'|'shade'|'sleeve'|'glow',T.BufferGeometry[]>;
const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);

function put(list:T.BufferGeometry[],g:T.BufferGeometry,p:T.Vector3,r?:T.Euler,s?:T.Vector3){
 const geo=g.index?g.toNonIndexed():g;if(geo!==g)g.dispose();
 geo.deleteAttribute('uv');if(!geo.getAttribute('normal'))geo.computeVertexNormals();
 geo.applyMatrix4(new T.Matrix4().compose(p,new T.Quaternion().setFromEuler(r??new T.Euler()),s??V(1,1,1)));
 list.push(geo);
}
const lathe=(profile:number[][],seg:number)=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),seg);

/** A cut prism drop: an elongated octahedron hanging from `top`. */
function drop(P:Parts,top:T.Vector3,len=.035,w=.009){put(P.crystal,new T.OctahedronGeometry(1,0),V(top.x,top.y-len/2-.004,top.z),undefined,V(w,len/2,w));put(P.gold,new T.SphereGeometry(.0025,6,4),top);}
/** Faceted beads hung in a catenary between two points. */
function swag(P:Parts,a:T.Vector3,b:T.Vector3,sag:number,n=12){
 for(let i=1;i<n;i++){const t=i/n,p=a.clone().lerp(b,t);p.y-=sag*4*t*(1-t);put(P.crystal,new T.IcosahedronGeometry(.0065,0),p);}
}

/** One candle light: cut cup, bobeche with prisms, sleeve, gilt collar, flame bulb and a white shade. */
function candle(P:Parts,c:T.Vector3,k=1){
 put(P.crystal,lathe([[.012,0],[.045,.008],[.058,.022],[.054,.032],[.026,.038],[.016,.05]].map(([r,y])=>[r*k,y*k]),10),c);
 for(let i=0;i<8;i++){const a=i*Math.PI/4;drop(P,V(c.x+Math.cos(a)*.053*k,c.y+.012*k,c.z+Math.sin(a)*.053*k),.032*k);}
 put(P.crystal,lathe([[.016,0],[.032,.008],[.034,.042],[.028,.048],[.014,.05]].map(([r,y])=>[r*k,y*k]),12),V(c.x,c.y+.048*k,c.z));
 put(P.gold,new T.TorusGeometry(.03*k,.004,6,24),V(c.x,c.y+.098*k,c.z),new T.Euler(Math.PI/2,0,0));
 put(P.sleeve,new T.CylinderGeometry(.012*k,.013*k,.075*k,14),V(c.x,c.y+.135*k,c.z));
 put(P.glow,new T.SphereGeometry(.014*k,10,8),V(c.x,c.y+.18*k,c.z),undefined,V(1,1.5,1));
 put(P.shade,new T.CylinderGeometry(.056*k,.094*k,.115*k,32,1,true),V(c.x,c.y+.205*k,c.z));
 put(P.gold,new T.TorusGeometry(.094*k,.0025,4,40),V(c.x,c.y+.148*k,c.z),new T.Euler(Math.PI/2,0,0));
}

/** Arm from the column out to a candle: dips under the bowl line, then rises into the cup. */
function arm(P:Parts,a:number,from:[number,number],to:[number,number],dip:number){
 const at=(r:number,y:number)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
 const [r0,y0]=from,[r1,y1]=to;
 const curve=new T.CatmullRomCurve3([at(r0,y0),at(r0+(r1-r0)*.3,y0-dip),at(r0+(r1-r0)*.7,y0-dip*.8),at(r1-.01,y1-.06),at(r1,y1)]);
 put(P.crystal,new T.TubeGeometry(curve,28,.011,8),V(0,0,0));
 // A gilt ferrule where the arm leaves the column and a crystal knop mid-way.
 put(P.gold,new T.SphereGeometry(.014,10,8),at(r0+.005,y0));
 put(P.crystal,new T.IcosahedronGeometry(.016,0),curve.getPoint(.5));
}

export function CrystalChandelier({at,p}:{at:[number,number];p:Palette}){
 const lightingMode=useLightingMode(s=>s.mode);
 const intensity=getLightingPreset(lightingMode).chandelierIntensity;
 const {root,lightY}=useMemo(()=>{
  const P:Parts={crystal:[],gold:[],shade:[],sleeve:[],glow:[]};
  const y0=2.4,yUp=y0+.34,yCrown=y0+.68,top=CEILING_HEIGHT;
  // Central bowl with a prism fringe, the baluster column and the drop finial below.
  put(P.crystal,lathe([[0,-.08],[.05,-.078],[.1,-.05],[.13,-.01],[.135,.008],[.12,.02],[.06,.03],[.035,.045],[0,.045]],12),V(0,y0,0));
  for(let i=0;i<18;i++){const a=i*Math.PI*2/18;drop(P,V(Math.cos(a)*.13,y0-.012,Math.sin(a)*.13),.045,.011);}
  put(P.gold,new T.TorusGeometry(.135,.005,6,48),V(0,y0+.008,0),new T.Euler(Math.PI/2,0,0));
  put(P.crystal,lathe([[0,0],[.03,0],[.045,.03],[.03,.07],[.022,.12],[.04,.16],[.028,.2],[.02,.26],[.034,.3],[.05,.33],[.03,.36],[.02,.42],[.038,.46],[.026,.5],[.02,.6],[.032,.64],[0,.66]],8),V(0,y0+.03,0));
  for(const y of [y0+.19,y0+.33,y0+.49])put(P.gold,new T.TorusGeometry(.03,.006,6,24),V(0,y,0),new T.Euler(Math.PI/2,0,0));
  put(P.crystal,lathe([[0,0],[.03,-.01],[.05,-.04],[.04,-.08],[.055,-.13],[.03,-.17],[.015,-.19],[0,-.2]],8),V(0,y0-.08,0));
  put(P.gold,new T.TorusGeometry(.04,.005,6,24),V(0,y0-.12,0),new T.Euler(Math.PI/2,0,0));
  for(let i=0;i<10;i++){const a=i*Math.PI/5;drop(P,V(Math.cos(a)*.05,y0-.19,Math.sin(a)*.05),.05,.009);}
  put(P.crystal,new T.OctahedronGeometry(1,0),V(0,y0-.33,0),undefined,V(.022,.05,.022));
  // Lower tier: 12 lights at 0.55 m; upper tier: 8 lights at 0.32 m, turned half a bay.
  const lower:T.Vector3[]=[],upper:T.Vector3[]=[];
  for(let i=0;i<12;i++){const a=i*Math.PI/6,c=V(Math.cos(a)*.55,y0+.04,Math.sin(a)*.55);arm(P,a,[.12,y0+.005],[.55,y0+.04],.07);candle(P,c);lower.push(c);}
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,c=V(Math.cos(a)*.32,yUp,Math.sin(a)*.32);arm(P,a,[.03,yUp-.1],[.32,yUp],.05);candle(P,c,.92);upper.push(c);}
  // Bead swags: cup to cup on the lower ring, crown down to each upper cup.
  for(let i=0;i<12;i++){const a=lower[i],b=lower[(i+1)%12];swag(P,V(a.x*.97,a.y+.005,a.z*.97),V(b.x*.97,b.y+.005,b.z*.97),.07,14);}
  // Crown: faceted dish, six scrolled hooks with drops, swags falling to the upper tier.
  put(P.crystal,lathe([[0,-.03],[.05,-.025],[.085,0],[.08,.015],[.04,.025],[0,.03]],10),V(0,yCrown,0));
  put(P.gold,new T.TorusGeometry(.085,.004,6,40),V(0,yCrown,0),new T.Euler(Math.PI/2,0,0));
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,c=Math.cos(a),s=Math.sin(a);
   const hook=new T.CatmullRomCurve3([V(c*.06,yCrown+.01,s*.06),V(c*.14,yCrown+.08,s*.14),V(c*.2,yCrown+.06,s*.2),V(c*.21,yCrown,s*.21),V(c*.19,yCrown-.025,s*.19)]);
   put(P.crystal,new T.TubeGeometry(hook,20,.008,6),V(0,0,0));drop(P,V(c*.19,yCrown-.03,s*.19),.04);
   swag(P,V(c*.08,yCrown-.02,s*.08),V(upper[i].x*.9,upper[i].y+.01,upper[i].z*.9),.05,12);}
  for(let i=0;i<10;i++){const a=i*Math.PI/5;drop(P,V(Math.cos(a)*.075,yCrown-.02,Math.sin(a)*.075),.04);}
  // Gilt stem, chain of crystal-and-gilt links, and the ceiling canopy.
  put(P.gold,new T.CylinderGeometry(.012,.016,.08,12),V(0,yCrown+.06,0));
  const links=Math.floor((top-.06-(yCrown+.1))/.045);
  for(let i=0;i<links;i++)put(i%3===1?P.crystal:P.gold,new T.TorusGeometry(.016,.0035,6,14),V(0,yCrown+.12+i*.045,0),new T.Euler(0,i%2?Math.PI/2:0,0),V(.75,1.4,1));
  put(P.gold,lathe([[0,0],[.03,0],[.06,.02],[.09,.045],[.1,.06],[0,.06]],32),V(0,top-.06,0));
  put(P.crystal,lathe([[.03,0],[.07,-.01],[.085,.02],[.09,.05]],12),V(0,top-.06,0));

  // Lead crystal: partly transmissive with a cool body tint, so it reads against a pale ceiling too; facets flash.
  const crystal=lodGlass(new T.MeshPhysicalMaterial({color:'#ffffff',roughness:0,metalness:.08,transmission:.72,thickness:.08,ior:1.7,dispersion:6,
   attenuationColor:new T.Color('#cfd8e0'),attenuationDistance:.12,specularIntensity:1,iridescence:.3,iridescenceIOR:1.3,envMapIntensity:3.6,flatShading:true}),.55);
  const shade=new T.MeshStandardMaterial({color:'#f6f1e6',emissive:new T.Color(p.lamp),emissiveIntensity:.55,roughness:.9,side:T.DoubleSide});
  const sleeve=new T.MeshStandardMaterial({color:'#f3eee4',emissive:new T.Color(p.lamp),emissiveIntensity:.12,roughness:.45});
  const mats:Record<keyof Parts,T.Material>={crystal,gold:kit.brass(),shade,sleeve,glow:kit.glow(p.lamp,3.2)};
  const root=new T.Group();
  for(const key of Object.keys(P) as (keyof Parts)[]){const g=mergeGeometries(P[key]);P[key].forEach(x=>x.dispose());const m=new T.Mesh(g,mats[key]);m.castShadow=false;m.receiveShadow=false;m.raycast=()=>{};root.add(m);}
  return {root,lightY:y0+.25};
 },[p.lamp]);
 return <group position={[at[0],0,at[1]]}>
  <primitive object={root}/>
  <pointLight position={[0,lightY,0]} color={p.lamp} intensity={intensity} distance={9} decay={1.6}/>
 </group>;
}
