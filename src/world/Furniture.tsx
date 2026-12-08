import {modelledIds} from './EquipmentModels';
import {useFrame} from '@react-three/fiber';
import {body} from '../interaction/engine';
import {useSimulation,transform} from '../interaction/engine';
import {selectObject,resolveHit} from '../content/selection';
import {useContent} from '../content/store';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {StaticBatch} from './StaticBatch';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plan, type PlanItem } from '../data/layout';
import { useMemo, useEffect, Suspense } from 'react';
import { useGLTF } from '@react-three/drei';
import { useGame } from '../game/store';
import {useWallMode} from './realView';
import {REALISTIC,PALETTE} from '../data/themes';
import * as kit from './themeKit';
import * as flora from './florals';
import {pbr,stainless} from './pbr';
import * as photo from './photo';
import * as luxe from './luxe';
import {lodGlass} from './glassLod';
import {CEILING_HEIGHT} from '../data/realistic';

// Each authored fixture is merged by material; individual entities keep their source ID.
const palette:Record<string,T.MeshStandardMaterial>={};
/** Realistic themes: the procedural palette maps onto textured PBR finishes; tokens name extra finishes. */
function themed(color:string):T.MeshStandardMaterial|null{
 const p=PALETTE;if(!p)return null;
 switch(color){
  case '#805939':return kit.wood();                 // oak joinery -> walnut / charcoal
  case '#233b36':return kit.wood(p.woodDark);       // dark plinths & pedestals
  case '#e6dfcf':case '#efe9dc':return kit.wood(p.wood,.45);
  case '#e7dfca':case '#e2dccf':return kit.stone(); // table & counter tops
  case '#b99a58':return kit.brass();
  case '#b8c4c1':return stainless('#c9cfce',.24);   // brushed stainless
  case '#3d6253':return kit.fabric(p.fabric);
  case '#2f5145':return kit.fabric(kit.shadeHex(p.fabric,.82));
  case '#d8cbb2':return kit.fabric(p.linen,'linen');
  case '#c3b294':return kit.fabric(kit.shadeHex(p.linen,.85),'linen');
  case '#edf0d4':return kit.glow(p.lamp,2.4);       // table lamp globes
  case 'led':return kit.glow(p.lamp,2.8);
  case 'glass':return kit.glass();
  case 'onyxlit':return luxe.onyxLit(p.lamp);
  case 'mirror':return kit.mirror();
  case 'accent':return kit.ceramic(p.accent);
  case 'porcelain':return kit.ceramic('#f3f1ec');
  case 'cushion':return kit.fabric(p.fabricAlt,'wool');
  // Accent scatter cushions: Indochine navy blossom cotton, Zen a plain wool in the accent tone.
  case 'pillow':return p.column==='chinoiserie'?photo.blossomFabric():p.column==='onyx'?kit.fabric('#b8904f'):kit.fabric(p.accent,'wool');
  case 'wcstone':return kit.stone(p.wcStone[0],p.wcStone[1],.22);
 }
 return null;
}
/** Prefixed colours: "ds:" double-sided (petals, leaves), "gl:" glazed ceramic, "sk:" photo vase skin (keeps its own UVs). */
function special(color:string):T.MeshStandardMaterial|null{
 if(color.startsWith('sk:'))return photo.vaseSkin(color.slice(3) as photo.SkinId);
 if(color.startsWith('ds:'))return new T.MeshStandardMaterial({color:color.slice(3),side:T.DoubleSide,roughness:.62});
 // Glaze: glossy clear coat over a slightly satin body, like fired porcelain.
 // Bottle glass ("bt:") and the drink inside ("lq:"): transmissive, tinted by absorption like real glass.
 if(color.startsWith('bt:')){const c=new T.Color(color.slice(3));const clear=c.getHSL({h:0,s:0,l:0}).l>.85;
  return lodGlass(new T.MeshPhysicalMaterial({color:clear?'#ffffff':c.clone().lerp(new T.Color('#ffffff'),.12),transmission:clear?1:.9,roughness:.03,thickness:.01,ior:1.5,
  attenuationColor:clear?new T.Color('#ffffff'):c,attenuationDistance:clear?Infinity:.035,specularIntensity:1,clearcoat:.6,clearcoatRoughness:.02,envMapIntensity:1.8}),clear?.3:.82);}
 if(color.startsWith('lq:')){const c=new T.Color(color.slice(3));return lodGlass(new T.MeshPhysicalMaterial({color:c.clone().lerp(new T.Color('#ffffff'),.15),transmission:.35,roughness:.08,thickness:.04,ior:1.36,attenuationColor:c,attenuationDistance:.08,emissive:c,emissiveIntensity:.12}),.9);}
 if(color.startsWith('gl:')){const c=color.slice(3);return new T.MeshPhysicalMaterial({color:c==='accent'?PALETTE?.accent??'#2d4260':c,roughness:.3,metalness:0,clearcoat:1,clearcoatRoughness:.04});}
 return null;
}
/** Realistic themes: flower palette per theme (Indochine cobalt & blush, Zen black glaze & white). */
function floralPalette(vase:string):flora.FloralPalette{
 const zen=PALETTE?.column==='shoji';
 return zen?{vase,vaseAccent:'#8a6f45',bloom:['#f4f1e8','#dfe6cf','#e9e4d6'],blossom:'#f4f1ea',leaf:'#56693f',leafDark:'#34432f',stem:'#2b2622'}
  :{vase,vaseAccent:'#b08d57',bloom:['#f3e6d0','#e8b8b0','#f8f4ec'],blossom:'#f2c4cc',leaf:'#5f7d4a',leafDark:'#3f5a35',stem:'#4a3626'};
}
const FLORAL_VASE=()=>PALETTE?.column==='shoji'?{bold:'gl:#1b1a18',soft:'gl:#2a2724',stone:'gl:#2a2724'}:{bold:'gl:#2d4260',soft:'gl:#efe9dc',stone:'gl:#d9d1bf'};
function mat(color:string){return palette[color] ||= special(color) || themed(color) || new T.MeshStandardMaterial({color,roughness:color==='#b8c4c1'?.28:.63,metalness:color==='#b8c4c1'?.72:color==='#b99a58'?.6:0});}
class Builder{
 parts=new Map<string,T.BufferGeometry[]>();
 add(g:T.BufferGeometry,p:number[],color:string,r:number[]=[0,0,0]){if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(1,1,1)));if(!this.parts.has(color))this.parts.set(color,[]);this.parts.get(color)!.push(g);}
 box(p:number[],s:number[],c:string,r:number[]=[0,0,0]){this.add(new RoundedBoxGeometry(s[0],s[1],s[2],1,Math.min(.012,s[0]/5,s[1]/5,s[2]/5)),p,c,r);}
 cyl(p:number[],top:number,bottom:number,h:number,c:string,r:number[]=[0,0,0]){this.add(new T.CylinderGeometry(top,bottom,h,REALISTIC?32:16),p,c,r);}
 /** Turned part: profile [radius, height] pairs from the axis outward, revolved about local y. */
 lathe(p:number[],profile:number[][],c:string,segments=48){const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),segments);this.add(g,p,c);}
 /** Turned vessel wearing a photo skin ("sk:" token): u round the turn, v = height from foot (0) to rim (1). */
 skin(p:number[],profile:number[][],c:string,segments=56,r:number[]=[0,0,0]){
  const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),segments),pos=g.getAttribute('position'),uv=g.getAttribute('uv');
  const ys=profile.map(q=>q[1]),y0=Math.min(...ys),y1=Math.max(...ys);
  for(let i=0;i<pos.count;i++)uv.setY(i,(pos.getY(i)-y0)/(y1-y0));
  this.add(g,p,c,r);}
 /** Upholstery: generously rounded edges. */
 soft(p:number[],s:number[],c:string,r:number[]=[0,0,0]){this.add(new RoundedBoxGeometry(s[0],s[1],s[2],3,Math.min(.05,s[0]/3,s[1]/3,s[2]/3)),p,c,r);}
 ball(p:number[],s:number[],c:string,r:number[]=[0,0,0]){const g=new T.SphereGeometry(1,12,8);g.scale(s[0],s[1],s[2]);this.add(g,p,c,r);}
 add2(g:T.BufferGeometry,p:number[],c:string,r:number[]=[0,0,0]){this.add(g,p,c,r);}
 /** Scatter pillow: square face, plump centre thinning to pinched corners and seams. s = [width, height, thickness]. */
 pillow(p:number[],s:number[],c:string,r:number[]=[0,0,0]){
  const g=new T.SphereGeometry(1,28,20),a=g.getAttribute('position');
  for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
   // Push the sphere out to a rounded square in x/y, then thin it toward the edges.
   const sx=Math.sign(x)*Math.pow(Math.abs(x),.35),sy=Math.sign(y)*Math.pow(Math.abs(y),.35);
   const edge=Math.max(Math.abs(sx),Math.abs(sy)),puff=1-Math.pow(edge,3)*.85;
   a.setXYZ(i,sx*s[0]/2,sy*s[1]/2,z*s[2]/2*puff);}
  g.computeVertexNormals();this.add(g,p,c,r);}
 finish(){const group=new T.Group();for(const[c,list]of this.parts){const geometry=mergeGeometries(list);list.forEach(g=>g.dispose());const m=mat(c);if((m.map||m.normalMap)&&!c.startsWith('sk:'))kit.metricUV(geometry);const mesh=new T.Mesh(geometry,m);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}return group;}
}
const oak='#805939',dark='#233b36',cream='#e7dfca',gold='#b99a58',steel='#b8c4c1';
/** Porcelain dinner plate: foot ring, well, raised rim (profile runs under the plate, then back over the top). */
function plate(b:Builder,x:number,y:number,z:number,r=.13){
 const k=r/.13;b.lathe([x,y,z],[[0,.002],[.07,.002],[.075,0],[.082,0],[.085,.004],[.1,.01],[.126,.019],[.13,.021],[.127,.023],[.1,.014],[.085,.008],[0,.008]].map(([a,h])=>[a*k,h]),'porcelain',40);
}
/** Clear tumbler with a thick base. */
function tumbler(b:Builder,x:number,y:number,z:number,h=.1,r=.032){b.lathe([x,y,z],[[0,0],[r*.92,0],[r,.004],[r*1.06,h],[r*.98,h],[r*.92,.012],[0,.012]],'glass',28);}
/** Glazed ginger jar with a domed lid and knob (accent glaze). */
function gingerJar(b:Builder,x:number,y:number,z:number){
 b.lathe([x,y,z],[[0,0],[.045,0],[.05,.008],[.07,.05],[.078,.1],[.07,.15],[.05,.175],[.04,.18],[0,.18]],'gl:accent',40);
 b.lathe([x,y+.178,z],[[.044,0],[.046,.01],[.036,.03],[.012,.04],[.014,.05],[0,.055]],'gl:accent',32);
}
/** Meiping vase: small mouth, broad shoulder, tapering body. */
function meiping(b:Builder,x:number,y:number,z:number){
 b.lathe([x,y,z],[[0,0],[.04,0],[.042,.01],[.05,.08],[.068,.17],[.07,.2],[.05,.235],[.02,.25],[.018,.27],[.024,.275],[0,.275]],'gl:accent',40);
}
/** Lacquered tea caddy with a fitted lid and a brass rim. */
function teaCaddy(b:Builder,x:number,y:number,z:number){
 b.lathe([x,y,z],[[0,0],[.045,0],[.048,.006],[.048,.15],[0,.15]],'gl:#1d1b19',36);
 b.cyl([x,y+.152,z],.049,.049,.006,gold);b.lathe([x,y+.155,z],[[.05,0],[.05,.03],[.044,.038],[0,.04]],'gl:#1d1b19',36);
}
/** Gift box with a lid overlap and a ribbon band. */
function giftBox(b:Builder,x:number,y:number,z:number,c:string){
 b.box([x,y+.055,z],[.13,.11,.09],c);b.box([x,y+.115,z],[.136,.03,.096],c);
 b.box([x,y+.065,z],[.022,.132,.098],'#2d4260');b.box([x,y+.065,z],[.14,.132,.022],'#2d4260');
}
/** Brass table lamp with an opal globe. */
function tableLamp(b:Builder,x:number,y:number,z:number){
 b.lathe([x,y,z],[[0,0],[.05,0],[.052,.006],[.046,.012],[.02,.03],[.012,.08],[.014,.1],[.03,.11],[0,.11]],gold,32);
 b.ball([x,y+.16,z],[.06,.06,.06],'#edf0d4');
}
/** Spun-brass dome pendant on a cord from a ceiling canopy; the opal diffuser glows. */
function pendant(b:Builder,w:number,h:number,drop:number){
 const R=w*.5;
 // Outer dome (brass), inner reflector (warm white), glowing diffuser and bulb.
 b.lathe([0,0,0],[[R,0],[R*1.01,.004],[R*.97,h*.25],[R*.78,h*.62],[R*.42,h*.9],[R*.14,h],[0,h]],gold,64);
 b.lathe([0,0,0],[[0,h-.006],[R*.13,h-.006],[R*.4,h*.86],[R*.75,h*.58],[R*.93,h*.24],[R*.985,.004]],'#f3ecdc',64);
 b.cyl([0,.012,0],R*.9,R*.9,.006,'led');b.ball([0,h*.45,0],[.045,.06,.045],'led');
 b.cyl([0,h+.02,0],.022,.026,.04,gold);b.cyl([0,h+.04+drop/2,0],.004,.004,drop,'#1d1b19');
 b.cyl([0,h+.04+drop-.012,0],.06,.065,.024,gold);
}
export const furnitureTypes=new Set(['sofa_banquette','sofa_lounge','curved_booth','bar_counter','bar_stool','display_island','dining_chair','service_trolley','round_decor_table','dining_table_2','credenza_sideboard','waiter_station','planter_divider','reception_cashier','wc_toilet','wc_lavabo','staircase_fire_exit','elevator_door_bank','vented_shelf_4tier','waste_bin_90l','heating_lamp_ceiling']);
function plant(b:Builder,x:number,y:number,z:number,scale=1){
 // Tapered ceramic pot, soil, and a fan of flat leaves angled outward (reads as foliage, not a toy cactus).
 const k=scale;
 b.cyl([x,y+.15*k,z],.13*k,.095*k,.30*k,cream);b.cyl([x,y+.305*k,z],.135*k,.135*k,.022*k,'#d9cfb6');b.cyl([x,y+.30*k,z],.118*k,.118*k,.02*k,'#4a3a2c');
 for(let i=0;i<14;i++){const a=i*2.399,ring=i%3,tilt=.35+ring*.28,len=(.30-ring*.05)*k;
  b.ball([x+Math.sin(a)*Math.sin(tilt)*len*.55,y+.31*k+Math.cos(tilt)*len*.55,z+Math.cos(a)*Math.sin(tilt)*len*.55],[.045*k,len*.55,.012*k],ring===1?'#4e7a57':i%2?'#3b6649':'#5f8a5e',[tilt,a,0]);}
}
function elevator(b:Builder,w:number,d:number,h:number){
 // Closed lift core: side and back walls, roof, a framed stainless door pair facing local +z (the lobby).
 const wall='#e9e3d4',door=Math.min(1.1,w*.52),fz=d/2;
 for(const side of [-1,1])b.box([side*(w/2-.06),h/2,0],[.12,h,d],wall);
 b.box([0,h/2,-d/2+.06],[w,h,.12],wall);b.box([0,h-.04,0],[w,.08,d],'#cfc8b6');
 for(const side of [-1,1])b.box([side*(door/2+(w/2-door/2)/2),h/2,fz-.06],[w/2-door/2,h,.12],wall);
 b.box([0,h-(h-2.15)/2,fz-.06],[door,h-2.15,.12],wall);
 for(const side of [-1,1]){b.box([side*(door/2+.03),1.08,fz+.005],[.06,2.16,.05],steel);b.box([side*door/4,1.06,fz-.03],[door/2-.01,2.1,.03],steel);}
 b.box([0,2.18,fz+.005],[door+.12,.06,.05],steel);b.box([0,2.38,fz+.006],[.34,.1,.02],dark);b.box([0,2.38,fz+.018],[.16,.04,.006],gold);
 b.box([door/2+.22,1.15,fz+.006],[.08,.2,.015],steel);for(const dy of [-.04,.04])b.cyl([door/2+.22,1.15+dy,fz+.016],.014,.014,.01,gold,[Math.PI/2,0,0]);
 b.box([0,.015,fz+.04],[door+.1,.03,.08],steel);
}
function builtInCabinet(b:Builder,w:number,d:number,h:number){
 // Floor-to-ceiling joinery: recessed plinth, flush leaves separated by shadow gaps, slim vertical pulls.
 const n=Math.max(1,Math.round(w/.48)),leaf=w/n;
 b.box([0,h/2+.05,-.01],[w,h-.1,d-.02],'#e6dfcf');b.box([0,.05,-.03],[w-.04,.1,d-.08],dark);
 for(let i=0;i<n;i++){const cx=-w/2+leaf*(i+.5);b.box([cx,h/2+.05,d/2-.012],[leaf-.012,h-.12,.024],'#efe9dc');
  b.box([cx+(i%2?-1:1)*(leaf/2-.06),Math.min(1.05,h*.55),d/2+.012],[.014,Math.min(.5,h*.3),.018],gold);}
 if(h>1.6)b.box([0,h-.02,0],[w,.04,d],'#d8cfbc');
}
function halfRoundConsole(b:Builder,w:number,d:number,h:number,vase=true){
 // Demilune console: half-disc top against the wall, fluted apron, two tapered legs, vase with branches.
 const r=w/2,top=new T.CylinderGeometry(r,r,.045,32,1,false,-Math.PI/2,Math.PI);top.scale(1,1,d/r);
 b.add2(top,[0,h-.0225,-d/2+.001],cream);
 const apron=new T.CylinderGeometry(r*.92,r*.92,.12,32,1,true,-Math.PI/2,Math.PI);apron.scale(1,1,d/r);b.add2(apron,[0,h-.11,-d/2+.001],oak);
 b.box([0,h-.11,-d/2+.01],[w*.92,.12,.02],oak);
 for(const side of [-1,1])b.box([side*r*.55,(h-.17)/2,-d/2+d*.45],[.04,h-.17,.04],gold);
 b.box([0,.18,-d/2+d*.3],[r*1.15,.025,d*.35],gold);
 if(!vase)return;
 b.cyl([r*.25,h+.13,-d*.05],.05,.07,.22,'#d9cfb6');for(let i=0;i<5;i++){const a=i*1.3;b.box([r*.25+Math.sin(a)*.06,h+.42,-d*.05+Math.cos(a)*.05],[.008,.42,.008],oak,[Math.cos(a)*.25,0,Math.sin(a)*.25]);b.ball([r*.25+Math.sin(a)*.12,h+.62,-d*.05+Math.cos(a)*.1],[.04,.03,.04],'#e8d7c0');}
}
const fabric='#3d6253',fabric2='#2f5145',linen='#d8cbb2',linen2='#c3b294',stone='#e2dccf';
function sofaRun(b:Builder,w:number,d:number,h:number,c1:string,c2:string,arms:boolean){
 // Plinth, seat cushions split every ~0.6 m, back cushions against local -z, optional arms.
 const seatH=.44,backT=.16,n=Math.max(1,Math.round(w/.62)),cw=(w-(arms?.24:0))/n,x0=-w/2+(arms?.12:0);
 b.box([0,.06,0],[w-.04,.12,d-.04],dark);b.box([0,.2,0],[w,.16,d],c2);
 if(REALISTIC){
  // Soft, crowned cushions and loose scatter pillows.
  // Seat cushions with piped front edges; the back is channel-tufted (vertical flutes ~15 cm).
  for(let i=0;i<n;i++){const cx=x0+cw*(i+.5);b.soft([cx,seatH-.05,backT/2],[cw-.02,.16,d-backT-.02],c1);
   b.cyl([cx,seatH+.025,d/2-.012],.006,.006,cw-.06,c2,[0,0,Math.PI/2]);
   if(i%2===0)b.pillow([cx+cw*.18,seatH+.17,-d/2+backT+.12],[.42,.42,.16],i%4?'pillow':'cushion',[-.3,.15,0]);}
  const flutes=Math.max(2,Math.round((w-(arms?.24:0))/.15)),fw=(w-(arms?.24:0))/flutes,bh=h-seatH-.02;
  for(let i=0;i<flutes;i++)b.soft([x0+fw*(i+.5),(seatH+h)/2+.02,-d/2+backT/2+.05],[fw-.006,bh,backT+.02],c1,[-.14,0,0]);
  b.cyl([0,h+.005,-d/2+backT/2+.03],.008,.008,w-(arms?.24:0),c2,[0,0,Math.PI/2]);
  b.box([0,(.28+h)/2,-d/2+.04],[w,h-.28,.08],c2);
  if(arms)for(const s of [-1,1])b.soft([s*(w/2-.06),(.28+h*.8)/2,0],[.12,h*.8-.28,d],c2);
  return;
 }
 for(let i=0;i<n;i++){const cx=x0+cw*(i+.5);b.box([cx,seatH-.06,backT/2],[cw-.02,.14,d-backT-.02],c1);b.box([cx,(seatH+h)/2+.02,-d/2+backT/2+.04],[cw-.03,h-seatH-.04,backT],c1,[-.12,0,0]);}
 b.box([0,(.28+h)/2,-d/2+.04],[w,h-.28,.08],c2);
 if(arms)for(const s of [-1,1])b.box([s*(w/2-.06),(.28+h*.8)/2,0],[.12,h*.8-.28,d],c2);
}
function curvedBooth(b:Builder,it:PlanItem){
 if(REALISTIC){
  // Upholstered arc: crowned seat and back cushions on a walnut shell, scatter pillows.
  const p=(it.params||{}) as {arc?:number[];radius?:number;depth?:number};const [a0,a1]=p.arc||[150,305],R=p.radius||1.35,D=p.depth||.6,n=18;
  for(let i=0;i<n;i++){const t=(a0+(a1-a0)*(i+.5)/n)*Math.PI/180,len=R*Math.abs(a1-a0)*Math.PI/180/n,phi=-t-Math.PI/2;
   const at=(r:number,y:number)=>[Math.cos(t)*r,y,Math.sin(t)*r];
   b.box(at(R-D/2,.16),[len*1.04,.2,D],linen2,[0,phi,0]);b.soft(at(R-D/2-.02,.36),[len*1.08,.14,D-.1],linen,[0,phi,0]);
   b.soft(at(R-.12,.66),[len*1.08,.5,.16],linen,[-.1,phi,0]);b.box(at(R-.02,.48),[len*1.06,.96,.05],oak,[0,phi,0]);
   if(i%5===2)b.pillow(at(R-.26,.6),[.4,.4,.15],i%10===2?'pillow':'cushion',[-.25,phi,0]);}
  return;
 }
 // Arc of seat segments around the table centre; params.arc in drawing degrees (x→y), params.radius = back line.
 const p=(it.params||{}) as {arc?:number[];radius?:number;depth?:number};const [a0,a1]=p.arc||[150,305],R=p.radius||1.35,D=p.depth||.6,n=18;
 for(let i=0;i<n;i++){const t=(a0+(a1-a0)*(i+.5)/n)*Math.PI/180,len=R*Math.abs(a1-a0)*Math.PI/180/n,phi=-t-Math.PI/2;
  const at=(r:number,y:number)=>[Math.cos(t)*r,y,Math.sin(t)*r];
  b.box(at(R-D/2,.2),[len*1.04,.16,D],linen2,[0,phi,0]);b.box(at(R-D/2-.02,.38),[len*1.02,.12,D-.12],linen,[0,phi,0]);
  b.box(at(R-.08,.62),[len*1.04,.5,.14],linen2,[0,phi,0]);b.box(at(R-.02,.48),[len*1.06,.96,.05],oak,[0,phi,0]);}
}
type BottleKind='bordeaux'|'burgundy'|'champagne'|'whisky'|'cognac'|'gin'|'liqueur';
/** Outline, glass tint, drink, label and closure for each bottle style (profiles in metres, foot to lip). */
const BOTTLES:Record<BottleKind,{pr:number[][];glass:string;drink?:string;fill:number;label:[string,number,number,string];cap:'foil'|'cork'|'screw';capColor:string}>={
 bordeaux:{pr:[[0,0],[.031,0],[.036,.004],[.037,.012],[.037,.2],[.035,.214],[.026,.23],[.016,.248],[.0138,.262],[.0138,.3],[.0158,.302],[.0158,.31],[0,.31]],glass:'#2e5a2e',drink:'#4a0d18',fill:.24,label:['#efe6cf',.06,.11,gold],cap:'foil',capColor:'#6b1420'},
 burgundy:{pr:[[0,0],[.034,0],[.039,.005],[.04,.012],[.04,.15],[.037,.185],[.027,.222],[.017,.252],[.0145,.268],[.0145,.3],[.0162,.302],[.0162,.31],[0,.31]],glass:'#6a4a18',drink:'#3a0a12',fill:.22,label:['#e9dcc0',.055,.105,'#6b1420'],cap:'foil',capColor:gold},
 champagne:{pr:[[0,0],[.038,0],[.043,.006],[.044,.014],[.044,.145],[.04,.18],[.028,.22],[.018,.25],[.0155,.27],[.0155,.29],[.018,.292],[.016,.296],[.0165,.31],[0,.31]],glass:'#1f3d24',drink:'#c9b25a',fill:.2,label:['#f2ead2',.05,.08,gold],cap:'foil',capColor:'#b99a58'},
 whisky:{pr:[[0,0],[.033,0],[.037,.004],[.038,.01],[.038,.17],[.035,.186],[.024,.198],[.0165,.205],[.0165,.232],[0,.232]],glass:'#f3f6f2',drink:'#a8601c',fill:.165,label:['#1e1c1a',.05,.095,gold],cap:'cork',capColor:'#3a2a1e'},
 cognac:{pr:[[0,0],[.03,0],[.04,.008],[.05,.04],[.054,.08],[.05,.12],[.038,.15],[.022,.168],[.016,.18],[.016,.215],[0,.215]],glass:'#f3f6f2',drink:'#7a3410',fill:.13,label:['#efe6cf',.05,.06,gold],cap:'cork',capColor:gold},
 gin:{pr:[[0,0],[.035,0],[.039,.004],[.04,.01],[.04,.19],[.036,.206],[.022,.216],[.0165,.22],[.0165,.245],[0,.245]],glass:'#e2efe9',fill:0,label:['#2f5a6e',.045,.12,'#e8dfc8'],cap:'screw',capColor:'#1d1b19'},
 liqueur:{pr:[[0,0],[.028,0],[.04,.012],[.05,.05],[.052,.085],[.046,.12],[.03,.15],[.016,.168],[.0135,.2],[.0155,.202],[.0155,.21],[0,.21]],glass:'#c98a3a',drink:'#7a3a0c',fill:.12,label:[gold,.05,.05,'#1d1b19'],cap:'screw',capColor:gold},
};
/** A real bottle: turned tinted glass, the drink to its fill line, a paper label with a printed band, and a foil capsule, cork or screw cap. */
function bottle(b:Builder,x:number,y:number,z:number,kind:BottleKind){
 const s=BOTTLES[kind],top=s.pr[s.pr.length-1][1],rAt=(hh:number)=>{for(let i=1;i<s.pr.length;i++){const [r0,h0]=s.pr[i-1],[r1,h1]=s.pr[i];if(hh>=h0&&hh<=h1&&h1>h0)return r0+(r1-r0)*(hh-h0)/(h1-h0);}return s.pr[1][0];};
 b.lathe([x,y,z],s.pr,'bt:'+s.glass,40);
 if(s.drink&&s.fill)b.lathe([x,y+.004,z],[[0,0],...s.pr.filter(([,hh])=>hh>.004&&hh<s.fill).map(([r,hh])=>[r-.0035,hh-.004]),[rAt(s.fill)-.0035,s.fill-.004],[0,s.fill-.004]],'lq:'+s.drink,32);
 // Label: an arc of paper facing the guest side (+z), with a thin printed band and a neck collar.
 const [paper,l0,lh,ink]=s.label,r=rAt(l0+lh/2)+.0012,arc=2.2;
 b.add2(new T.CylinderGeometry(r,r,lh,24,1,true,-arc/2,arc),[x,y+l0+lh/2,z],'ds:'+paper);
 b.add2(new T.CylinderGeometry(r+.0004,r+.0004,lh*.12,24,1,true,-arc/2+.12,arc-.24),[x,y+l0+lh*.3,z],'ds:'+ink);
 const nk=top-.06;if(kind!=='whisky'&&kind!=='gin'){const rn=rAt(nk)+.001;b.add2(new T.CylinderGeometry(rn,rn,.014,20,1,true,-1,2),[x,y+nk,z],'ds:'+paper);}
 const rl=rAt(top-.005)+.0012;
 if(s.cap==='foil')b.lathe([x,y+top-.055,z],[[rl-.0012,0],[rl,.002],[rl,.052],[rl-.002,.056],[0,.057]],s.capColor,24);
 else if(s.cap==='cork'){b.cyl([x,y+top+.012,z],rl+.006,rl+.006,.024,s.capColor);b.cyl([x,y+top+.0255,z],rl+.003,rl+.006,.004,s.capColor);}
 else b.lathe([x,y+top-.018,z],[[rl,0],[rl+.001,.003],[rl+.001,.02],[rl-.002,.023],[0,.023]],s.capColor,24);
}
/** Bordeaux wine glass: foot, drawn stem and a tulip bowl (open, double-sided glass). */
function wineGlass(b:Builder,x:number,y:number,z:number){
 b.lathe([x,y,z],[[0,.002],[.036,0],[.037,.002],[.008,.006],[.0035,.014],[.0032,.1],[.006,.108],[.02,.116],[.036,.14],[.042,.17],[.039,.2],[.034,.222]],'glass',32);
}
/** Realistic bar: veined stone top, walnut slats with brass bands, LED under the lip, real bar ware. */
function barCounterReal(b:Builder,w:number,d:number,h:number){
 b.box([0,h-.03,.015],[w+.04,.06,d+.03],stone);b.box([0,(h-.06)/2+.06,0],[w-.06,h-.17,d-.12],dark);b.box([0,.05,0],[w-.12,.1,d-.22],dark);
 if(PALETTE?.column==='onyx'){
  // Lumière: honey-onyx front lit from behind, book-matched panels split by champagne-bronze joints,
  // a bronze shadow rail under the Calacatta top and a bronze kick plate.
  const fz=d/2-.05,fh=h-.2,fy=.11+fh/2,n=Math.max(2,Math.round((w-.1)/.62)),pw=(w-.1)/n;
  b.box([0,fy,fz],[w-.1,fh,.024],'onyxlit');
  for(let i=1;i<n;i++)b.box([-w/2+.05+i*pw,fy,fz+.014],[.012,fh,.008],gold);
  b.box([0,h-.09,fz+.016],[w-.08,.02,.012],gold);b.box([0,.1,fz+.016],[w-.08,.02,.012],gold);b.box([0,.05,fz-.01],[w-.1,.1,.02],gold);
  b.cyl([0,.22,d/2+.08],.022,.022,w-.2,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4])b.box([x,.16,d/2+.04],[.03,.12,.08],gold);
  barTop(b,w,d,h);return;
 }
 // Reeded front: half-round walnut flutes.
 const n=Math.round((w-.1)/.045);for(let i=0;i<n;i++)b.add2(new T.CylinderGeometry(.021,.021,h-.2,14,1,false,-Math.PI/2,Math.PI),[-w/2+.08+i*(w-.16)/(n-1),(h-.06)/2+.05,d/2-.068],oak);
 for(const y of [.24,h-.2])b.box([0,y,d/2-.025],[w-.1,.025,.012],gold);
 b.box([0,h-.072,d/2-.035],[w-.16,.012,.02],'led');
 b.cyl([0,.22,d/2+.08],.022,.022,w-.2,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4])b.box([x,.16,d/2+.04],[.03,.12,.08],gold);
 barTop(b,w,d,h);
}
/** Staff shelf and the bar-top dressing: bottles, rocks glasses on a mat, wine stems, shaker. */
function barTop(b:Builder,w:number,d:number,h:number){
 b.box([0,.9,-d/2+.2],[w-.12,.03,.32],steel);
 // Back-bar row of bottles, a bar mat of rocks glasses, wine stems and a Boston shaker.
 const kinds:BottleKind[]=['bordeaux','whisky','gin','burgundy','liqueur','champagne','cognac'];
 kinds.forEach((k,i)=>bottle(b,-w*.4+i*.1,h,-d*.28+(i%2)*.025,k));
 b.box([w*.08,h+.006,-d*.12],[.44,.012,.16],'#2a2724');for(let i=0;i<4;i++)for(let j=0;j<12;j++)b.box([w*.08-.2+j*.036,h+.0135,-d*.12-.06+i*.04],[.03,.003,.03],'#1d1b19');
 for(let i=0;i<4;i++)tumbler(b,w*.08-.15+i*.1,h+.0145,-d*.12,.085,.036);
 for(let i=0;i<3;i++)wineGlass(b,w*.3+i*.09,h,-d*.2);
 b.lathe([w*.42,h,-d*.05],[[0,0],[.036,0],[.038,.004],[.042,.16],[.044,.165],[.04,.17],[0,.17]],steel,40);
 b.lathe([w*.42,h+.16,-d*.05],[[0,0],[.047,0],[.047,.01],[.045,.06],[.03,.075],[.02,.09],[.022,.1],[0,.1]],steel,40);
}
function barCounter(b:Builder,w:number,d:number,h:number){
 // Guest side faces local +z: oak slatted front, brass foot rail, rounded stone top; staff side has a lower work shelf.
 b.box([0,h-.025,0],[w,.05,d],stone);b.box([0,(h-.05)/2+.05,0],[w-.06,h-.15,d-.12],cream);b.box([0,.05,0],[w-.1,.1,d-.2],dark);
 const n=Math.round((w-.1)/.07);for(let i=0;i<n;i++)b.box([-w/2+.08+i*(w-.16)/(n-1),(h-.05)/2+.04,d/2-.05],[.045,h-.18,.03],oak);
 b.cyl([0,.22,d/2+.08],.022,.022,w-.2,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4])b.box([x,.16,d/2+.04],[.03,.12,.08],gold);
 b.box([0,.9,-d/2+.2],[w-.12,.03,.32],steel);
 for(let i=0;i<6;i++)b.cyl([-w*.35+i*.11,h+.12,-d*.25],.035,.035,.24,i%2?'#6b8f5a':'#a8643c');
 b.box([w*.28,h+.17,-d*.18],[.32,.34,.34],steel);b.cyl([w*.28,h+.08,d*.02],.03,.03,.04,dark);
}
function barStoolReal(b:Builder,h:number){
 // Brass column, foot ring, deep crowned seat and a curved upholstered back.
 b.cyl([0,.012,0],.2,.22,.024,dark);b.cyl([0,h/2,0],.028,.034,h-.05,gold);
 const ring=new T.TorusGeometry(.17,.012,8,32);ring.rotateX(Math.PI/2);b.add2(ring,[0,.3,0],gold);for(let i=0;i<3;i++){const a=i*2.094;b.box([Math.cos(a)*.085,.3,Math.sin(a)*.085],[.17,.014,.014],gold,[0,-a,0]);}
 b.cyl([0,h-.06,0],.19,.17,.05,oak);b.soft([0,h-.005,0],[.4,.09,.38],'#3d6253');
 for(let i=0;i<7;i++){const a=Math.PI*(.25+i*.5/6),x=Math.cos(a)*.18,z=-Math.sin(a)*.18;b.soft([x,h+.17,z],[.09,.26,.06],'#3d6253',[.12*Math.sin(a),Math.PI/2-a,0]);}
}
function barStool(b:Builder,h:number){
 b.cyl([0,.012,0],.2,.22,.024,dark);b.cyl([0,h/2,0],.03,.03,h-.05,gold);
 for(let i=0;i<10;i++){const a=i*Math.PI/5;b.box([Math.cos(a)*.17,.3,Math.sin(a)*.17],[.11,.016,.016],gold,[0,-a+Math.PI/2,0]);}
 b.cyl([0,h-.03,0],.2,.19,.06,fabric);b.box([0,h+.17,-.17],[.32,.3,.04],fabric,[.15,0,0]);
}
/* Heritage-gallery ceramics (04 gallery reference): photo-skinned Kutani and Satsuma pieces, verdigris
 * bronze, cobalt-and-gold vases and a blue-and-white charger on a stand. */
function kutaniJar(b:Builder,x:number,y:number,z:number,k=1){
 b.skin([x,y,z],[[0,0],[.068,0],[.072,.008],[.09,.035],[.108,.09],[.11,.12],[.1,.17],[.08,.205],[.07,.222],[.072,.232],[.066,.236],[.06,.226],[0,.22]].map(([r,h])=>[r*k,h*k]),'sk:vase_kutani');
}
function satsumaVase(b:Builder,x:number,y:number,z:number,k=1){
 b.skin([x,y,z],[[0,0],[.033,0],[.037,.012],[.046,.07],[.052,.15],[.047,.205],[.034,.24],[.028,.255],[.033,.278],[.036,.284],[.03,.284],[.024,.27],[0,.262]].map(([r,h])=>[r*k,h*k]),'sk:vase_satsuma');
}
function bronzeVase(b:Builder,x:number,y:number,z:number,ry=0){
 b.skin([x,y,z],[[0,0],[.058,0],[.06,.018],[.046,.032],[.08,.08],[.098,.125],[.09,.17],[.058,.205],[.036,.235],[.034,.27],[.05,.3],[.046,.304],[.03,.29],[0,.28]],'sk:vase_bronze');
 // Scrolled phoenix handles on the neck.
 for(const s of [-1,1]){const a=ry+(s>0?0:Math.PI),cx=Math.cos(a),cz=-Math.sin(a);
  const t=new T.TorusGeometry(.04,.007,6,20,Math.PI*1.2);b.add2(t,[x+cx*.07,y+.215,z+cz*.07],'gl:#3e6656',[0,a,s>0?-.5:.5+Math.PI]);
  b.ball([x+cx*.062,y+.27,z+cz*.062],[.016,.012,.012],'gl:#3e6656',[0,a,0]);}
}
function cobaltVase(b:Builder,x:number,y:number,z:number,k=1){
 const pr=[[0,0],[.034,0],[.038,.01],[.05,.06],[.058,.12],[.05,.18],[.03,.22],[.022,.25],[.03,.27],[.026,.272],[0,.262]].map(([r,h])=>[r*k,h*k]);
 b.lathe([x,y,z],pr,'gl:#1c2766',48);
 // Gilt bands at the foot, shoulder and mouth.
 for(const [r,h] of [[.039,.012],[.054,.165],[.029,.268]])b.cyl([x,y+h*k,z],r*k+.0015,r*k+.0015,.008*k,gold);
}
function charger(b:Builder,x:number,y:number,z:number,face:number){
 // Blue-and-white charger leaning back on a black lacquer stand; its face looks along local +z turned by `face`.
 const k=.8,r=.13*k,lean=.22,cy=y+r+.03;
 const place=(g:T.BufferGeometry,c:string,pre?:(g:T.BufferGeometry)=>void)=>{pre?.(g);g.rotateY(face);b.add2(g,[x,cy,z],c);};
 place(new T.LatheGeometry([[0,.002],[.075,0],[.1,.01],[.126,.019],[.13,.021],[.127,.023],[.1,.014],[0,.008]].map(([a,h])=>new T.Vector2(a*k,h*k)),40),'porcelain',g=>g.rotateX(Math.PI/2-lean));
 place(new T.CircleGeometry(.095*k,40),'gl:#23407e',g=>{g.translate(0,0,.0152*k);g.rotateX(-lean);});
 place(new T.RingGeometry(.108*k,.12*k,48),'gl:#23407e',g=>{g.translate(0,0,.0236*k);g.rotateX(-lean);});
 place(new T.CircleGeometry(.035*k,24),'porcelain',g=>{g.translate(0,0,.0158*k);g.rotateX(-lean);});
 // Stand: two splayed back legs and a front lip.
 const c=Math.cos(face),s=Math.sin(face),at=(u:number,v:number,w:number)=>[x+c*u+s*w,y+v,z-s*u+c*w];
 for(const d of [-1,1])b.box(at(d*.05,.06,-.035),[.012,.12,.012],'#1d1b19',[.35,face,0]);
 b.box(at(0,.012,.03),[.13,.014,.018],'#1d1b19',[0,face,0]);b.box(at(0,.012,-.01),[.02,.01,.08],'#1d1b19',[0,face,0]);
}
/** Raised-panel walnut door: stiles and rails, a bevelled field, carved rosettes in the field corners. */
function panelDoor(b:Builder,x:number,y:number,z:number,w:number,h:number,ry:number,knob:number){
 const c=Math.cos(ry),s=Math.sin(ry),at=(u:number,v:number,o:number)=>[x+c*u+s*o,y+v,z-s*u+c*o];
 b.box(at(0,0,0),[w-.006,h,.022],oak,[0,ry,0]);
 b.box(at(0,0,.014),[w-.13,h-.13,.01],oak,[0,ry,0]);b.box(at(0,0,.021),[w-.17,h-.17,.008],oak,[0,ry,0]);
 for(const su of [-1,1])for(const sv of [-1,1]){b.cyl(at(su*(w/2-.1),sv*(h/2-.1),.024),.017,.019,.008,oak,[Math.PI/2,ry,0]);b.ball(at(su*(w/2-.1),sv*(h/2-.1),.03),[.008,.008,.005],oak,[0,ry,0]);}
 if(knob){b.cyl(at(knob*(w/2-.045),h*.32,.022),.008,.008,.02,gold,[Math.PI/2,ry,0]);b.ball(at(knob*(w/2-.045),h*.32,.04),[.017,.017,.014],gold,[0,ry,0]);}
}
function displayIslandReal(b:Builder,w:number,d:number,h:number){
 // Walnut curio base after the heritage gallery: plinth, raised-panel doors with rosettes and brass knobs,
 // fluted corner pilasters, a dentil cornice under the stone top; brass étagère above with gallery ceramics.
 const zen=PALETTE?.column==='shoji';
 b.box([0,.05,0],[w-.1,.1,d-.1],dark);b.box([0,h/2+.03,0],[w-.06,h-.1,d-.06],oak);b.box([0,h-.02,0],[w+.04,.04,d+.04],stone);
 b.box([0,.115,0],[w-.02,.03,d-.02],oak);b.box([0,h-.06,0],[w,.04,d],oak);b.box([0,h-.085,0],[w-.025,.012,d-.025],oak);
 // Dentils under the cornice, all round.
 for(const s of [-1,1]){const n=Math.floor((w-.06)/.045);for(let i=0;i<n;i++)b.box([-w/2+.05+i*(w-.1)/(n-1),h-.105,s*(d/2-.022)],[.022,.03,.02],oak);
  const m=Math.floor((d-.06)/.045);for(let i=0;i<m;i++)b.box([s*(w/2-.022),h-.105,-d/2+.05+i*(d-.1)/(m-1)],[.02,.03,.022],oak);}
 // Fluted pilasters at the four corners (both faces), with plinth and capital blocks.
 for(const sx of [-1,1])for(const sz of [-1,1]){const px=sx*(w/2-.03),pz=sz*(d/2-.03);
  b.box([px,(h-.12+.13)/2,pz],[.1,h-.25,.1],oak);b.box([px,.17,pz],[.11,.06,.11],oak);b.box([px,h-.15,pz],[.11,.05,.11],oak);
  for(let f=-1;f<=1;f++){b.add2(new T.CylinderGeometry(.008,.008,h-.38,10,1,false,-Math.PI/2,Math.PI),[px-sx*.0+f*.026,(h+.01)/2,pz+sz*.05],oak,[0,sz>0?0:Math.PI,0]);
   b.add2(new T.CylinderGeometry(.008,.008,h-.38,10,1,false,-Math.PI/2,Math.PI),[px+sx*.05,(h+.01)/2,pz+f*.026],oak,[0,sx>0?Math.PI/2:-Math.PI/2,0]);}}
 // Door pairs on both long faces, a single panel on each end.
 const run=w-.24,n=Math.max(2,Math.round(run/.5)),dw=run/n,dh=h-.3,dy=.14+dh/2;
 for(const s of [-1,1])for(let i=0;i<n;i++)panelDoor(b,-run/2+dw*(i+.5),dy,s*(d/2-.02),dw,dh,s>0?0:Math.PI,i%2?-1:1);
 for(const s of [-1,1])panelDoor(b,s*(w/2-.02),dy,0,d-.26,dh,s>0?Math.PI/2:-Math.PI/2,0);
 // Brass étagère: posts, top rails, two walnut shelves with moulded edges and LED strips.
 for(const sx of [-1,1])for(const sz of [-1,1]){b.box([sx*(w/2-.2),h+.62,sz*(d/2-.2)],[.022,1.24,.022],gold);b.ball([sx*(w/2-.2),h+1.255,sz*(d/2-.2)],[.022,.022,.022],gold);}
 b.box([0,h+1.24,d/2-.2],[w-.38,.022,.022],gold);b.box([0,h+1.24,-d/2+.2],[w-.38,.022,.022],gold);
 for(const sx of [-1,1])b.box([sx*(w/2-.2),h+1.24,0],[.022,.022,d-.38],gold);
 const sw=w-.42,sd=d-.42;
 for(const y of [h+.5,h+1.04]){b.box([0,y,0],[sw,.03,sd],oak);for(const s of [-1,1])b.cyl([0,y,s*sd/2],.016,.016,sw,oak,[0,0,Math.PI/2]);
  b.box([0,y+.016,sd/2-.01],[sw,.006,.012],gold);b.box([0,y-.022,0],[sw-.08,.01,.03],'led');}
 // Lower shelf: the restaurant's signature products with a few pieces; upper: the ceramics collection.
 const lo=h+.515,hi=h+1.055,xs=(k:number,m:number)=>-sw/2+.22+k*(sw-.44)/(m-1);
 for(let i=0;i<7;i++){const x=xs(i,7);
  if(i===3){zen?bronzeVase(b,x,lo,0):kutaniJar(b,x,lo,0);continue;}
  if(i%2===0){giftBox(b,x-.05,lo,.2,i%4?'#b89a6a':'#ebe3d2');teaCaddy(b,x+.08,lo,.2);teaCaddy(b,x,lo,-.22);}
  else{zen?meiping(b,x,lo,.2):cobaltVase(b,x,lo,.22);gingerJar(b,x,lo,-.2);}}
 for(let i=0;i<7;i++){const x=xs(i,7),zf=i%2?-.2:.2;
  if(zen){[()=>bronzeVase(b,x,hi,zf,i),()=>meiping(b,x,hi,zf),()=>gingerJar(b,x,hi,zf)][i%3]();continue;}
  [()=>kutaniJar(b,x,hi,zf,1.05),()=>satsumaVase(b,x,hi,zf),()=>charger(b,x,hi,zf,zf>0?0:Math.PI),()=>bronzeVase(b,x,hi,zf,i),()=>satsumaVase(b,x,hi,zf),()=>cobaltVase(b,x,hi,zf,1.1),()=>kutaniJar(b,x,hi,zf)][i]();
  // The other face gets a companion piece so both sides of the island read full.
  if(i%2===0)satsumaVase(b,x+.12,hi,-zf,.9);else cobaltVase(b,x-.1,hi,-zf,.85);}
}
function displayIsland(b:Builder,w:number,d:number,h:number){
 // Oak base cabinets with a stone top, an open brass frame above with two shelves of signature products.
 b.box([0,.05,0],[w-.1,.1,d-.1],dark);b.box([0,h/2+.03,0],[w-.04,h-.1,d-.04],oak);b.box([0,h-.02,0],[w,.04,d],stone);
 const n=Math.round(w/.6);for(let i=1;i<n;i++)for(const s of [-1,1])b.box([-w/2+i*w/n,h/2,s*(d/2-.005)],[.012,h-.2,.01],dark);
 for(const sx of [-1,1])for(const sz of [-1,1])b.cyl([sx*(w/2-.25),h+.55,sz*(d/2-.25)],.018,.018,1.1,gold);
 for(const y of [h+.5,h+1.05]){b.box([0,y,0],[w-.4,.03,d-.4],oak);
  for(let i=0;i<9;i++){const x=-w/2+.35+i*(w-.7)/8;if(i%3===0)b.cyl([x,y+.1,0],.06,.06,.17,'#d9c6a0');else if(i%3===1)b.box([x,y+.08,.05],[.14,.14,.1],i%2?'#8a5a3a':'#b99a58');else b.cyl([x,y+.13,-.05],.045,.035,.24,'#5d7f63');}}
}
// Blender-authored furniture (scripts/build-furniture-assets.py): walnut dining chair and
// pedestal table. Clones share the cached glTF geometry and materials.
const FURNITURE_GLB={chair:'/assets/furniture/chair_dining_walnut.glb',roundTable:'/assets/furniture/table_pedestal_round.glb'};
const ROUND_TABLE_SIZE=[.758,.751,.758];
type Models={chair:T.Object3D;roundTable:T.Object3D};
function instance(source:T.Object3D,scale:number[]=[1,1,1]){
 const o=source.clone(true);o.scale.set(scale[0],scale[1],scale[2]);
 o.traverse(m=>{if(m instanceof T.Mesh){m.castShadow=true;m.receiveShadow=true;m.userData.sharedGeometry=true;}});
 const g=new T.Group();g.add(o);return g;
}
function build(it:PlanItem,models:Models){
 const b=new Builder(),{w,d,h}=it,k=it.catalogKey;
 if(k==='dining_chair')return instance(models.chair);
 if(k==='dining_table_2'&&it.style==='round'){
  // Pedestal table stretched to the drawing size (D1200 x H750); place settings stay procedural.
  const g=instance(models.roundTable,[w/ROUND_TABLE_SIZE[0],h/ROUND_TABLE_SIZE[1],d/ROUND_TABLE_SIZE[2]]);
  if(REALISTIC){for(let i=0;i<6;i++){const a=i*Math.PI/3;plate(b,Math.cos(a)*w*.34,h,Math.sin(a)*w*.34,.115);tumbler(b,Math.cos(a+.32)*w*.3,h,Math.sin(a+.32)*w*.3);}tableLamp(b,0,h,0);}
  else{for(let i=0;i<6;i++){const a=i*Math.PI/3;b.cyl([Math.cos(a)*w*.34,h+.012,Math.sin(a)*w*.34],.11,.1,.016,'#f7f0dc');}
  b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');}
  g.add(b.finish());return g;
 }
 if(k==='service_trolley'){
  if(REALISTIC){
   // Tubular stainless frame, dished shelves with turned-up lips, swivel castors with grey tyres, push handle.
   const tube=.0125,top=h-.015;
   for(const x of [-w*.46,w*.46])for(const z of [-d*.42,d*.42]){b.cyl([x,(top+.13)/2,z],tube,tube,top-.13,steel);
    b.cyl([x,.125,z],.02,.02,.02,steel);b.box([x,.09,z],[.012,.05,.04],steel);b.cyl([x,.05,z],.05,.05,.026,'#3a3d3e',[Math.PI/2,0,0]);b.cyl([x,.05,z],.022,.022,.03,steel,[Math.PI/2,0,0]);}
   for(const y of [.2,top-.01]){b.box([0,y,0],[w*.94,.012,d*.86],steel);
    for(const z of [-1,1])b.box([0,y+.025,z*d*.43],[w*.94,.05,.008],steel);for(const x of [-1,1])b.box([x*w*.47,y+.025,0],[.008,.05,d*.86],steel);}
   for(const z of [-1,1])b.cyl([-w*.5-.04,top+.02,z*d*.36],tube,tube,.09,steel,[0,0,Math.PI/2]);
   b.cyl([-w*.5-.085,top+.02,0],.014,.014,d*.72+.02,steel,[Math.PI/2,0,0]);
  }else{
  for(const x of [-w*.44,w*.44])for(const z of [-d*.4,d*.4]){b.box([x,h*.5,z],[.025,h-.12,.025],steel);b.cyl([x,.065,z],.055,.055,.035,dark,[Math.PI/2,0,0]);}
  for(const y of [.19,h-.0125]){b.box([0,y,0],[w,.025,d],steel);for(const z of [-d/2,d/2])b.box([0,y+.035,z],[w,.045,.018],steel);}
  b.box([-w*.48,h,0],[.025,.025,d],steel);}
 }else if(k==='round_decor_table'){
  b.cyl([0,h-.035,0],w/2,w/2,.07,cream);b.cyl([0,h/2,0],.23,.3,h-.08,dark);b.cyl([0,.035,0],.32,.32,.04,gold);
  for(let i=0;i<20;i++){const a=i*Math.PI/10;b.box([Math.cos(a)*.26,h/2,Math.sin(a)*.26],[.018,h*.85,.018],gold);}
  if(REALISTIC)flora.grandBouquet(b,0,h,0,floralPalette(FLORAL_VASE().stone));
  else{plant(b,0,h,0,.7);
  for(let i=0;i<9;i++){const a=i*2.4;b.ball([Math.cos(a)*.17,h+.5+(i%3)*.08,Math.sin(a)*.17],[.065,.065,.065],i%3?'#f1debd':'#bf886e');}}
 }else if(k==='dining_table_2'&&!it.style){
  b.box([0,h-.035,0],[w,.07,d],cream);b.box([0,h-.09,0],[w*.93,.045,d*.93],oak);
  b.cyl([0,h/2-.04,0],.045,.065,h-.13,dark);b.box([0,.035,0],[w*.6,.045,d*.6],dark);
  b.box([0,h+.006,0],[w*.33,.012,d*.95],'#b2b09a');
  for(const side of [-1,1]){
   // Chairs have independent identities and colliders.
   if(REALISTIC){plate(b,0,h,side*d*.28);plate(b,0,h+.009,side*d*.28,.095);}
   else{b.cyl([0,h+.018,side*d*.28],.13,.115,.018,'#f7f0dc');b.cyl([0,h+.03,side*d*.28],.09,.09,.008,'#ddd5bd');}
   b.box([w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);b.box([-w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);
   if(REALISTIC)tumbler(b,w*.29,h,side*d*.12,.12);else b.cyl([w*.29,h+.085,side*d*.12],.033,.026,.14,'#aabbb5');
  }
  if(REALISTIC)tableLamp(b,0,h,0);else{b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');}
 }else if(it.style==='half_round'){halfRoundConsole(b,w,d,h,!REALISTIC);
  if(REALISTIC){const v=FLORAL_VASE();
   // The drawing names the lobby console "Bàn TT đặt bình hoa sen": a lotus vase; the other consoles carry orchids.
   if(it.id==='it_lobby_console')flora.lotusVase(b,w*.12,h,-d*.08,floralPalette(v.bold));
   else flora.orchidPot(b,k==='reception_cashier'?w*.3:w*.15,h,-d*.1,floralPalette(v.soft),k==='reception_cashier'?.8:1);}
  if(k==='reception_cashier'){b.box([0,h+.045,-d*.15],[.28,.035,.2],dark);b.box([0,h+.22,-d*.2],[.34,.27,.035],dark);b.box([0,h+.22,-d*.2+.022],[.29,.21,.006],'#67877e');}
 }else if(k==='sofa_banquette'){sofaRun(b,w,d,h,fabric,fabric2,false);
 }else if(k==='sofa_lounge'){sofaRun(b,w,d,h,linen,linen2,true);
 }else if(k==='curved_booth'){curvedBooth(b,it);
 }else if(k==='bar_counter'){if(REALISTIC)barCounterReal(b,w,d,h);else barCounter(b,w,d,h);
 }else if(k==='bar_stool'){if(REALISTIC)barStoolReal(b,h);else barStool(b,h);
 }else if(k==='display_island'){if(REALISTIC)displayIslandReal(b,w,d,h);else displayIsland(b,w,d,h);
 }else if(k==='dining_table_2'&&it.style==='coffee'){
  const th=.42;b.box([0,th-.03,0],[w,.06,d],oak);b.box([0,th-.07,0],[w-.06,.03,d-.06],dark);for(const sx of [-1,1])for(const sz of [-1,1])b.box([sx*(w/2-.07),(th-.07)/2,sz*(d/2-.07)],[.04,th-.07,.04],dark);
  if(!REALISTIC){b.cyl([w*.2,th+.05,0],.06,.05,.1,'#d9c6a0');b.cyl([-w*.18,th+.012,.05],.1,.09,.014,'#f7f0dc');}
 }else if(it.style==='built_in'){builtInCabinet(b,w,d,h);
 }else if(k==='credenza_sideboard'||k==='waiter_station'||k==='reception_cashier'){
  b.box([0,h*.46,-d*.45],[w*.96,h*.88,.04],oak);for(const x of [-w*.46,w*.46])b.box([x,h*.46,0],[.04,h*.88,d*.94],oak);b.box([0,h*.2,0],[w*.92,.03,d*.9],oak);b.box([0,h-.025,0],[w,.05,d],cream);
  for(const x of [-w*.4,w*.4])b.box([x,.07,0],[.035,.14,d*.65],dark);
  if(k==='reception_cashier'){b.box([0,h+.045,0],[.28,.035,.2],dark);b.box([0,h+.22,-.05],[.31,.27,.035],dark);b.box([0,h+.22,-.028],[.26,.21,.006],'#67877e');}
  else if(REALISTIC)flora.orchidPot(b,w*.27,h+.01,0,floralPalette(FLORAL_VASE().soft),.8);
  else plant(b,w*.27,h+.01,0,.45);
 }else if(k==='planter_divider'){if(!REALISTIC)plant(b,0,0,0,.9);}
 else if(k==='vented_shelf_4tier'){
  for(const x of [-w*.46,w*.46])for(const z of [-d*.44,d*.44])b.box([x,h/2,z],[.026,h,.026],steel);
  for(let level=0;level<4;level++){const y=.13+level*(h-.2)/3;b.box([0,y,0],[w,.025,d],steel);for(let n=0;n<3;n++)b.cyl([-w*.25+n*w*.25,y+.035,0],.10,.10,.035,cream);}
 }else if(k==='wc_toilet'){
  b.box([0,.52,-d*.33],[w*.86,.62,.19],'#eeeae0');b.ball([0,.28,d*.04],[w*.46,.29,d*.32],'#f4f0e5');b.ball([0,.48,d*.08],[w*.36,.035,d*.25],dark);b.ball([0,.49,d*.07],[w*.28,.025,d*.18],'#c4d3cd');b.box([0,.84,-d*.33],[w*.9,.025,.2],'#eeeae0');b.box([0,.85,-d*.33],[.055,.012,.035],steel);
 }else if(k==='wc_lavabo'&&PALETTE){lavaboReal(b,w,d,h,PALETTE.mirror);
 }else if(k==='wc_lavabo'){
  b.box([0,.51,0],[w,.64,d],oak);b.box([0,.85,0],[w+.04,.055,d+.025],cream);b.ball([0,.9,0],[w*.35,.065,d*.35],'#f5f0e6');b.ball([0,.93,0],[w*.28,.025,d*.27],'#a1b5ae');b.cyl([0,1,-d*.3],.016,.016,.28,steel);b.box([0,1.13,-d*.2],[.03,.025,.12],steel);b.box([0,1.53,-d*.51],[w,.7,.02],gold);b.box([0,1.53,-d*.49],[w-.04,.66,.012],'#9cafab');
 }else if(k==='elevator_door_bank'){elevator(b,w,d,h);
 }else if(k==='staircase_fire_exit'&&REALISTIC){uStair(b,w,d,h,Number(it.params?.landing)||0);
 }else if(k==='staircase_fire_exit'){
  for(let i=0;i<10;i++){const x=-w/2+(i+.5)*w/10;const step=(i+1)*.13;b.box([x,step/2,0],[w/10,step,d*.82],cream);b.box([x,step+.008,d*.36],[w/10,.015,.045],gold);}
  for(const side of [-1,1]){for(let i=0;i<6;i++){const x=-w*.44+i*w*.176;b.box([x,.48+(i+1)*.22,side*d*.43],[.025,.86,.025],dark);}b.box([0,1.21,side*d*.43],[Math.hypot(w,1.3),.045,.045],oak,[0,0,Math.atan2(1.3,w)]);}
 }else if(k==='waste_bin_90l'){b.box([0,h/2,0],[w,h,d],dark);b.box([0,h,0],[w+.025,.05,d+.025],steel);}
 else if(k==='heating_lamp_ceiling'){if(REALISTIC)pendant(b,w*1.25,h*1.4,Math.max(.3,CEILING_HEIGHT-(it.elevation??1.9)-h*1.4-.04));else{b.cyl([0,h*.5,0],.06,w*.48,h,gold);b.cyl([0,.01,0],w*.40,w*.40,.015,'#ffe6a6');b.box([0,.45,0],[.012,.7,.012],dark);}}
 return b.finish();
}
/** Realistic washroom vanity: floating timber cabinet with drawers, stone top, white block basin,
 * folded towels, LED under-glow; Indochine scalloped walnut mirror or Zen mirror with two LED bars. */
function lavaboReal(b:Builder,w:number,d:number,h:number,kind:'quatrefoil'|'led-bars'){
 b.box([0,h-.29,0],[w,.46,d],oak);for(const y of [h-.2,h-.38])b.box([0,y,d/2+.002],[w-.06,.006,.004],dark);
 for(const x of [-w*.25,w*.25])b.ball([x,h-.29,d/2+.012],[.014,.014,.012],gold);
 b.box([0,h-.035,0],[w+.04,.05,d+.03],'wcstone');b.box([0,.1,-d*.05],[w-.08,.008,d*.8],'led');
 b.box([0,.25,0],[w*.7,.02,d*.85],oak);for(let i=0;i<3;i++)b.soft([0,.29+i*.05,.02],[w*.5,.045,d*.55],'cushion');
 const n=Math.max(1,Math.round(w/.6)),mw=Math.min(.6,w/n-.05);for(let i=0;i<n;i++){const x=-w/2+w*(i+.5)/n;
  b.soft([x,h+.07,.02],[.42,.12,.32],'porcelain');b.box([x,h+.125,.02],[.34,.012,.24],'#a7b2ae');
  b.cyl([x,h+.17,-d*.33],.014,.014,.2,steel);b.box([x,h+.27,-d*.24],[.025,.02,.16],steel);
  if(kind==='quatrefoil'){
   // Scalloped "hoa thi" mirror: rounded square with a concave notch at each corner.
   const sh=(s:number)=>{const S=new T.Shape(),r=s*.22;S.moveTo(-s+r,-s);S.lineTo(s-r,-s);S.absarc(s,-s,r,Math.PI,Math.PI/2,true);S.lineTo(s,s-r);S.absarc(s,s,r,-Math.PI/2,-Math.PI,true);S.lineTo(-s+r,s);S.absarc(-s,s,r,0,-Math.PI/2,true);S.lineTo(-s,-s+r);S.absarc(-s,-s,r,Math.PI/2,0,true);return S;};
   const frame=new T.ExtrudeGeometry(sh(mw/2),{depth:.035,bevelEnabled:false,curveSegments:10});b.add2(frame,[x,1.55,-d/2+.005],oak);
   b.add2(new T.ShapeGeometry(sh(mw/2-.045),10),[x,1.55,-d/2+.042],'mirror');
  }else{b.box([x,1.55,-d/2+.015],[mw-.1,.8,.02],'mirror');for(const s of [-1,1])b.box([x+s*(mw/2-.03),1.55,-d/2+.02],[.03,.8,.03],'led');}}
 // Imperial Indochine washroom brass cylinder sconces centered between double mirrors (or flanking single mirror)!
 if(kind==='quatrefoil'){
  const sconceXs=n>=2?Array.from({length:n-1},(_,j)=>-w/2+w*(j+1)/n):[-w/2+.08,w/2-.08];
  for(const sx of sconceXs){
   b.cyl([sx,1.62,-d/2+.015],.034,.038,.02,gold,[Math.PI/2,0,0]);
   b.cyl([sx,1.62,-d/2+.048],.007,.007,.065,gold,[Math.PI/2,0,0]);
   b.cyl([sx,1.59,-d/2+.08],.009,.006,.09,gold);
   b.cyl([sx,1.69,-d/2+.08],.042,.046,.16,'#edf0d4');
  }
 }
}
/** Realistic floor: U-shaped fire stair, 20 risers in two flights of 10 with a half landing.
 * Flight 1 climbs from the +x end along the -z half; the landing spans the -x end; flight 2
 * returns along the +z half up to the next floor at the +x end (as drawn: 1→9, landing, 10→20). */
function uStair(b:Builder,w:number,d:number,h:number,landing=0){
 const L=landing||Math.min(1.0,w*.27),run=(w-L)/10,riser=h/20,fw=d/2-.06,stone='#d8d1c2',nose='#8f7a52',rail='#3b3631';
 // Rails stop just under the ceiling where flight 2 meets the floor above.
 const rail2=(z:number,x0:number,y0:number,x1:number,y1:number)=>{const top=h-.03;if(y1>top){const t=(top-y0)/(y1-y0);x1=x0+(x1-x0)*t;y1=top;}b.box([(x0+x1)/2,(y0+y1)/2,z],[Math.hypot(x1-x0,y1-y0),.045,.045],rail,[0,0,Math.atan2(y1-y0,x1-x0)]);};
 // Flight 1: treads 1..9 (the 10th riser lands on the half landing).
 for(let i=1;i<=9;i++){const top=i*riser,x=w/2-(i+.5)*run;b.box([x,top/2,-d/4],[run,top,fw],stone);b.box([x+run/2-.02,top+.006,-d/4],[.04,.012,fw],nose);}
 b.box([-w/2+L/2,h/4,0],[L,h/2,d-.03],stone);b.box([-w/2+L-.02,h/2+.006,0],[.04,.012,d-.03],nose);
 // Flight 2: risers 11..20, the last tread is the floor above.
 for(let j=1;j<=10;j++){const top=h/2+j*riser,x=-w/2+L+(j-.5)*run;b.box([x,top/2,d/4],[run,top,fw],stone);b.box([x-run/2+.02,top+.006,d/4],[.04,.012,fw],nose);}
 // Balustrades on the open well between the flights, wall rails on the outer sides.
 const f1=[w/2-run,riser,-w/2+L,h/2] as const,f2=[-w/2+L,h/2+riser,w/2,h] as const;
 // Balustrades on the open well and on both outer edges (the drawing shows no enclosing walls).
 for(const [z,f] of [[-.035,f1],[.035,f2],[-d/2+.03,f1],[d/2-.03,f2]] as const){
  const [x0,y0,x1,y1]=f;rail2(z,x0,y0+.9,x1,y1+.9);
  const n=Math.max(2,Math.round(Math.abs(x1-x0)/.45));for(let k=0;k<=n;k++){const x=x0+(x1-x0)*k/n,y=y0+(y1-y0)*k/n;if(y+.9>h-.03)continue;b.box([x,y+.45,z],[.022,.9,.022],rail);}
 }
  // Landing guard along the west end.
 for(let k=0;k<=4;k++)b.box([-w/2+.03,h/2+.45,-d/2+.03+k*(d-.06)/4],[.022,.9,.022],rail);b.box([-w/2+.03,h/2+.9,0],[.045,.045,d-.06],rail);
}
/** Mean colour of a loaded texture (linear), or white without one. */
function averageColor(map:T.Texture|null){
 const img=map?.image as CanvasImageSource&{width:number;height:number}|undefined;if(!img?.width)return new T.Color(1,1,1);
 const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d')!;x.drawImage(img,0,0,16,16);
 const d=x.getImageData(0,0,16,16).data;let r=0,g=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];}
 const n=d.length/4;return new T.Color().setRGB(r/n/255,g/n/255,b/n/255,T.SRGBColorSpace);
}
/** Swap the Blender finishes of the furniture GLBs for photographic PBR ones (tinted for the theme), once per load. */
function tint(root:T.Object3D,t?:{walnut:string;leather:string;stone:string;brass:string}){
 const swapped=new Map<T.Material,T.Material>();
 root.traverse(o=>{if(!(o instanceof T.Mesh)||o.userData.pbrFinish)return;o.userData.pbrFinish=true;
  const m=o.material;if(!(m instanceof T.MeshStandardMaterial))return;
  const key=(['walnut','leather','stone','brass'] as const).find(k=>m.name.toLowerCase().includes(k));if(!key)return;
  let next=swapped.get(m);
  if(!next){
   // Blender bakes the finish into the base-colour texture: start from its average, not the (white) factor.
   const c=m.color.clone().multiply(averageColor(m.map));if(t)c.multiply(new T.Color(t[key]));const hex='#'+c.getHexString();
   next=key==='walnut'?pbr('american_walnut_veneer',{color:hex,roughness:Math.max(.3,m.roughness),clearcoat:.35,clearcoatRoughness:.25,period:.6})
    // Lumière: cognac aniline leather and the Calacatta scan.
    :key==='leather'?PALETTE?.column==='onyx'?pbr('brown_leather',{color:hex,roughness:Math.max(.4,m.roughness),sheen:.35,sheenColor:kit.shadeHex(hex,1.3),period:.45,clearcoat:.25,clearcoatRoughness:.4})
     :pbr('leather_white',{color:hex,roughness:Math.max(.35,m.roughness),sheen:.3,sheenColor:kit.shadeHex(hex,1.3),period:.4})
    :key==='stone'?PALETTE?.column==='onyx'?kit.stone():pbr('marble_01',{color:hex,roughness:.3,clearcoat:.7,clearcoatRoughness:.05,period:1})
    :pbr('brushed_steel',{color:hex,metalness:1,roughness:.26,normalScale:.25,period:.35});
   swapped.set(m,next);
  }
  kit.metricUV(o.geometry);o.material=next;});
}
export function Furniture(){return <Suspense fallback={null}><FurnitureModels/></Suspense>;}
function FurnitureModels(){
 const chairGltf=useGLTF(FURNITURE_GLB.chair),tableGltf=useGLTF(FURNITURE_GLB.roundTable);
 const models=useMemo<Models>(()=>{for(const s of [chairGltf.scene,tableGltf.scene])tint(s,PALETTE?.tint);return {chair:chairGltf.scene,roundTable:tableGltf.scene};},[chairGltf,tableGltf]);
 const mode=useGame(s=>s.camera),wallMode=useWallMode();const cut=wallMode!=='full';const pack=useContent(s=>s.pack);const movableIds=useMemo(()=>new Set(pack.instances.filter(i=>['dining_table_2','dining_chair','service_trolley'].includes(i.definitionId)).map(i=>i.id)),[pack]);const layout=useSimulation(s=>Object.entries(s.bodies).filter(([id])=>movableIds.has(id)).map(([id,b])=>[id,...b.relation.position,b.relation.yaw].join(',')).join(';'));
 const root=useMemo(()=>{const g=new T.Group();for(const it of [...plan.items,...pack.instances.filter(i=>['dining_chair','service_trolley'].includes(i.definitionId)).map(i=>{const d=pack.definitions.find(d=>d.id===i.definitionId)!;return {id:i.id,catalogKey:i.definitionId,name:d.name,x:i.position[0],y:i.position[2],w:Number(d.properties.width),h:Number(d.properties.height),d:Number(d.properties.depth),rot:-i.rotation[1]*180/Math.PI,fixed:false,mep:{}};})].filter(i=>furnitureTypes.has(i.catalogKey)&&!modelledIds.has(i.id)&&pack.definitions.find(d=>d.id===i.catalogKey)?.asset.kind!=='glb')){const obj=build(it,models);if(['credenza_sideboard','waiter_station','reception_cashier'].includes(it.catalogKey)&&!(it as PlanItem).style){const pivot=new T.Group();pivot.name='CabinetDoor';pivot.userData.batchSkip=true;pivot.position.set(-it.w*.465,it.h*.46,it.d*.49);const panel=new T.Mesh(new T.BoxGeometry(it.w*.93,it.h*.74,.035),mat(oak));panel.position.x=it.w*.465;panel.castShadow=true;const handle=new T.Mesh(new T.BoxGeometry(.10,.018,.025),mat(gold));handle.position.set(it.w*.83,0,.03);pivot.add(panel,handle);obj.add(pivot);}obj.name=it.id;obj.userData.entityId=it.id;obj.userData.overhead=it.catalogKey==='heating_lamp_ceiling';obj.userData.batchSkip=obj.userData.overhead;const pose=transform(it.id);obj.position.set(...pose.position);obj.rotation.y=pose.yaw;// Cutaway views: anything taller than the cut walls is cut to the same 1.05 m datum.
if(cut&&it.h>1.3&&it.catalogKey!=='heating_lamp_ceiling')obj.scale.y=1.05/it.h;g.add(obj);}return g;},[pack,layout,cut,models]);
 useFrame((_,dt)=>{for(const o of root.children){const door=o.getObjectByName('CabinetDoor');if(door)door.rotation.y=T.MathUtils.damp(door.rotation.y,body(o.name)?.states.open?-1.35:0,7,dt);}});
 useEffect(()=>()=>{root.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.sharedGeometry)o.geometry.dispose();});},[root]);
 useEffect(()=>{root.children.forEach(o=>{if(o.userData.overhead)o.visible=mode==='first'||mode==='third';});},[mode,root]);
 return <StaticBatch version={mode+wallMode+useContent(s=>s.revision)+':'+root.uuid}><primitive object={root} onClick={(e:any)=>{if(e.delta>5)return;const hit=resolveHit(e.object,e.faceIndex);if(!hit)return;e.stopPropagation();selectObject(hit.id,hit.component);}}/></StaticBatch>;
}
for(const url of Object.values(FURNITURE_GLB))useGLTF.preload(url);
