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
import * as truc from './truc';
import {tubChair,flutedSkin,trucCeramic} from './trucFurniture';
import {lodGlass} from './glassLod';
import {isPropToken,propMaterial,dressShelf,hashStr} from './props';
import {CEILING_HEIGHT} from '../data/realistic';
import {buildLobby,lobbyTypes} from './lobbyFurniture';
import {buildHotel,hotelTypes,hotelMaterial,cutAware,hotelStyled,equipFor,equipUrl} from './hotelFurniture';
import {Reflector} from 'three/examples/jsm/objects/Reflector.js';
import {doorOpen,carVisible} from '../travel/travel';
import {FLOOR,IS_RESTAURANT} from '../data/building';
import {ensurePhysical,getPromoted,loadPbrMap,smudgeRoughMap,porcelainMicroNormal,velvetPileMap,lampShadeGradientMap,normalizeShadeUV} from './realMaterials';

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
 // Lobby floors (lobbyFurniture.ts).
  case 'top':return p.column==='noir'?photo.portoro():kit.stone();
  case 'black':return kit.wood(p.woodDark,.42);
  case 'amber':return p.column==='noir'?pbr('brown_leather',{color:p.fabric,roughness:.55,sheen:.3,sheenColor:kit.shadeHex(p.fabric,1.25),period:.45,clearcoat:.15,clearcoatRoughness:.45}):kit.fabric(p.fabric);
  case 'backlit':return kit.glow(kit.shadeHex(p.lamp,.55),.55);
  case 'wcstone':return kit.stone(p.wcStone[0],p.wcStone[1],.22);
 }
 return null;
}
/** Prefixed colours: "ds:" double-sided (petals, leaves), "gl:" glazed ceramic, "sk:" photo vase skin (keeps its own UVs). */
function special(color:string):T.MeshStandardMaterial|null{
 if(isPropToken(color))return propMaterial(color);
 if(color.startsWith('sk:'))return photo.vaseSkin(color.slice(3) as photo.SkinId);
 if(color.startsWith('h:'))return hotelMaterial(color.slice(2));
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
export class Builder{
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
 finish(){const group=new T.Group();for(const[c,list]of this.parts){const geometry=mergeGeometries(list);list.forEach(g=>g.dispose());const m=mat(c);if((m.map||m.normalMap)&&!c.startsWith('sk:')&&!isPropToken(c))kit.metricUV(geometry);const mesh=new T.Mesh(geometry,m);mesh.castShadow=!m.userData.noShadow;mesh.receiveShadow=true;group.add(mesh);}return group;}
}
const oak='#805939',dark='#233b36',cream='#e7dfca',gold='#b99a58',steel='#b8c4c1';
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
export const furnitureTypes=new Set(['sofa_banquette','sofa_lounge','curved_booth','bar_counter','bar_stool','display_island','dining_chair','service_trolley','round_decor_table','dining_table_2','credenza_sideboard','waiter_station','planter_divider','reception_cashier','wc_toilet','wc_lavabo','staircase_fire_exit','elevator_door_bank','vented_shelf_4tier','waste_bin_90l','heating_lamp_ceiling',...lobbyTypes,...hotelTypes]);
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
function barCounter(b:Builder,w:number,d:number,h:number){
 // Guest side faces local +z: oak slatted front, brass foot rail, rounded stone top; staff side has a lower work shelf.
 b.box([0,h-.025,0],[w,.05,d],stone);b.box([0,(h-.05)/2+.05,0],[w-.06,h-.15,d-.12],cream);b.box([0,.05,0],[w-.1,.1,d-.2],dark);
 const n=Math.round((w-.1)/.07);for(let i=0;i<n;i++)b.box([-w/2+.08+i*(w-.16)/(n-1),(h-.05)/2+.04,d/2-.05],[.045,h-.18,.03],oak);
 b.cyl([0,.22,d/2+.08],.022,.022,w-.2,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4])b.box([x,.16,d/2+.04],[.03,.12,.08],gold);
 b.box([0,.9,-d/2+.2],[w-.12,.03,.32],steel);
 for(let i=0;i<6;i++)b.cyl([-w*.35+i*.11,h+.12,-d*.25],.035,.035,.24,i%2?'#6b8f5a':'#a8643c');
 b.box([w*.28,h+.17,-d*.18],[.32,.34,.34],steel);b.cyl([w*.28,h+.08,d*.02],.03,.03,.04,dark);
}
function barStool(b:Builder,h:number){
 b.cyl([0,.012,0],.2,.22,.024,dark);b.cyl([0,h/2,0],.03,.03,h-.05,gold);
 for(let i=0;i<10;i++){const a=i*Math.PI/5;b.box([Math.cos(a)*.17,.3,Math.sin(a)*.17],[.11,.016,.016],gold,[0,-a+Math.PI/2,0]);}
 b.cyl([0,h-.03,0],.2,.19,.06,fabric);b.box([0,h+.17,-.17],[.32,.3,.04],fabric,[.15,0,0]);
}
function displayIsland(b:Builder,w:number,d:number,h:number){
 // Oak base cabinets with a stone top, an open brass frame above with two shelves of signature products.
 b.box([0,.05,0],[w-.1,.1,d-.1],dark);b.box([0,h/2+.03,0],[w-.04,h-.1,d-.04],oak);b.box([0,h-.02,0],[w,.04,d],stone);
 const n=Math.round(w/.6);for(let i=1;i<n;i++)for(const s of [-1,1])b.box([-w/2+i*w/n,h/2,s*(d/2-.005)],[.012,h-.2,.01],dark);
 for(const sx of [-1,1])for(const sz of [-1,1])b.cyl([sx*(w/2-.25),h+.55,sz*(d/2-.25)],.018,.018,1.1,gold);
 for(const y of [h+.5,h+1.05]){b.box([0,y,0],[w-.4,.03,d-.4],oak);
  for(let i=0;i<9;i++){const x=-w/2+.35+i*(w-.7)/8;if(i%3===0)b.cyl([x,y+.1,0],.06,.06,.17,'#d9c6a0');else if(i%3===1)b.box([x,y+.08,.05],[.14,.14,.1],i%2?'#8a5a3a':'#b99a58');else b.cyl([x,y+.13,-.05],.045,.035,.24,'#5d7f63');}}
}
// Blender-authored FOH furniture: Cycles-audited SOLAVITA Indochine GLBs (realistic themes only; original theme untouched).
// Clones share the cached glTF geometry and materials.
const FURNITURE_GLB={
 chair:'/assets/furniture/chair_dining_walnut.glb',
 roundTable:'/assets/furniture/table_pedestal_round.glb',
 table800:'/assets/furniture/table_dining_800.glb',
 table1200:'/assets/furniture/table_dining_1200.glb',
 roundTable1200:'/assets/furniture/table_round_1200.glb',
 flowerTable:'/assets/furniture/table_flower_centerpiece.glb',
 barCounter:'/assets/furniture/bar_counter_indochine.glb',
 barStool:'/assets/furniture/bar_stool_indochine.glb',
 displayIsland:'/assets/furniture/display_island_indochine.glb',
 banqNorth:'/assets/furniture/banquette_north_3720.glb',
 banqWest:'/assets/furniture/banquette_west_3400.glb',
 sofaLounge:'/assets/furniture/sofa_lounge_indochine.glb',
 curvedBooth:'/assets/furniture/curved_booth_indochine.glb',
 coffeeTable:'/assets/furniture/coffee_table_indochine.glb',
 consoleLotus:'/assets/furniture/console_demilune_lotus.glb',
 consoleOrchid:'/assets/furniture/console_demilune_orchid.glb',
 receptionDesk:'/assets/furniture/reception_demilune_indochine.glb',
 cabTall:'/assets/furniture/cabinet_builtin_tall_2200.glb',
 cabLow:'/assets/furniture/cabinet_builtin_low_1200.glb',
 serviceTrolley:'/assets/furniture/service_trolley_indochine.glb',
 lavaboDouble:'/assets/furniture/wc_lavabo_double_1100.glb',
 lavaboSingle:'/assets/furniture/wc_lavabo_single_500.glb',
 wcToilet:'/assets/furniture/wc_toilet_porcelain.glb',
 elevatorPortal:'/assets/furniture/elevator_portal_indochine.glb',
 loungeChair:'/assets/furniture/armchair_cane_lounge.glb',
};
const ROUND_TABLE_SIZE=[.758,.751,.758];
type Models=Record<keyof typeof FURNITURE_GLB,T.Object3D>&{equip:Record<string,T.Object3D>};
/** Equipment GLBs needed by this floor's plan only (vans, gym machines, plant, refrigeration). */
const EQUIP_NAMES=[...new Set(plan.items.map(i=>equipFor(i)?.name).filter((n):n is string=>!!n))];
/** Blender finishes → the app's photographic ones: brushed stainless gets the scanned brushed-steel set. */
function prepEquip(root:T.Object3D){
 const steel=stainless('#c9cfce',.28);
 root.traverse(o=>{if(!(o instanceof T.Mesh)||o.userData.eqPrepped)return;o.userData.eqPrepped=true;
  const m=o.material as T.MeshStandardMaterial;
  if(m.name==='eq_steel'){kit.metricUV(o.geometry);o.material=steel;}
  if(m.name==='eq_glass_dark'||m.name==='eq_glass_clear'){m.envMapIntensity=m.name==='eq_glass_dark'?3:1.6;
   // Tinted glazing, not a black panel: a smoky grey with a wet coat that picks up the room.
   if(m.name==='eq_glass_dark'){m.color.set('#222b2f');m.roughness=.05;const pm=m as T.MeshPhysicalMaterial;if('clearcoat' in pm){pm.clearcoat=1;pm.clearcoatRoughness=.02;}}}
  // Vehicle and machine enamel: a deep wet clear coat over the colour, so the room's lights run across the panels.
  if(m.name.startsWith('eq_paint_')){const pm=m as T.MeshPhysicalMaterial;pm.roughness=.26;pm.envMapIntensity=1.7;if('clearcoat' in pm){pm.clearcoat=1;pm.clearcoatRoughness=.035;}
   if(m.name==='eq_paint_teal')pm.color.set('#27a497');}
  if(/eq_(led|screen|lamp)/.test(m.name))o.userData.noShadow=true;});
}
function instance(source:T.Object3D,scale:number[]=[1,1,1]){
 const o=source.clone(true);o.scale.set(scale[0],scale[1],scale[2]);
 o.traverse(m=>{if(m instanceof T.Mesh){m.castShadow=m.userData.noShadow?false:true;m.receiveShadow=true;m.userData.sharedGeometry=true;}});
 const g=new T.Group();g.add(o);return g;
}
/** Shared physical-realism tuning for all 26 FOH GLBs: 2K micro-PBR maps, brushed metal anisotropy,
 *  velvet sheen/pile, kiln-glaze porcelain normals, realistic lamp shade gradients, glass LOD & theme harmony. */
export function prepFohGlb(root:T.Object3D){
 root.traverse(o=>{
  if(!(o instanceof T.Mesh)||o.userData.fohPrepped)return;
  o.userData.fohPrepped=true;
  const rawMat=o.material;
  if(!(rawMat instanceof T.MeshStandardMaterial))return;
  const nm=rawMat.name||'';

  // Normalize shade UVs along local Y BEFORE material check (geometry is shared per GLB)
  if(nm.includes('Pleated_Silk_Shade')||nm.includes('Opal_Ribbed'))normalizeShadeUV(o.geometry);
  // Lift portals: the piers and header are plain white in the asset (no map), which reads as unfinished boxes.
  // They take the scanned Calacatta with its grey veins, laid in metres.
  // Trúc: Nero Marquina for the island and bar tops, walnut tops on the dining tables, no linen runner.
  if(PALETTE?.column==='bamboo'){
   if(nm.includes('Marble_Calacatta')){kit.metricUV(o.geometry);o.material=truc.marble(1.2);return;}
   if(nm==='Table_Marble_Cream'){kit.metricUV(o.geometry);o.material=kit.wood(PALETTE.wood,.36);return;}
   if(nm==='Table_Linen_Runner'){o.visible=false;o.castShadow=false;return;}
   if(nm.startsWith('Indo_Ceramic_')){const m=trucCeramic(o);if(m){o.material=m;return;}}
  }
  if(nm==='Indo_Marble_Calacatta'){kit.metricUV(o.geometry);o.material=luxe.calacatta(1.6);return;}

  // Skip re-mutating an already tuned shared material instance (just point mesh at promoted physical material if one exists!)
  if(rawMat.userData.fohMatTuned){
   const prev=getPromoted(rawMat);
   if(prev)o.material=prev;
   const eff=prev??rawMat;
   if(eff.userData.fohGlass){o.userData.noShadow=true;o.userData.batchSkip=true;}
   return;
  }
  rawMat.userData.fohMatTuned=true;

  for(const tex of [rawMat.map,rawMat.normalMap,rawMat.roughnessMap,rawMat.metalnessMap]){if(tex)tex.anisotropy=16;}

  const isGlass=nm.includes('Crystal_Glass')||nm.includes('Bar_Fridge_Glass')||nm.includes('Bar_Bottle_')||nm.includes('Bar_Ice_Cubes')||nm.includes('Glass_Frosted')||nm.includes('Toilet_Water');
  if(isGlass){
   o.userData.noShadow=true;
   o.userData.batchSkip=true;
   const pm=ensurePhysical(o);
   if(pm){
    const isBottle=nm.includes('Bar_Bottle_');
    const isFridge=nm.includes('Bar_Fridge_Glass');
    const isIce=nm.includes('Bar_Ice_Cubes');
    const isFrost=nm.includes('Glass_Frosted');
    const isWater=nm.includes('Toilet_Water');
    pm.roughness=isFrost?.24:isIce?.12:.03;
    pm.transmission=isFrost?.66:isBottle?(nm.includes('Gin')?.88:.76):isIce?.72:.92;
    pm.thickness=isBottle?.018:.012;pm.ior=1.52;pm.envMapIntensity=1.9;
    pm.transparent=true;pm.depthWrite=false;
    const op=isFridge?.22:isFrost?.46:isWater?.45:isBottle?(nm.includes('Gin')?.38:.74):isIce?.62:.26;
    pm.opacity=op;
    pm.userData.fohGlass=true;
    pm.userData.fohMatTuned=true;
    lodGlass(pm,op);
   }
   return;
  }

  if(nm.includes('Indo_Mirror')){
   rawMat.color.set('#dfe8e4'); // Faint realistic float-glass green cast
   rawMat.metalness=.98;rawMat.roughness=.025;rawMat.envMapIntensity=2.3;
   rawMat.userData.fohMatTuned=true;
   return;
  }

  if(nm.includes('Bar_LED_2700K')||nm.includes('Indo_LED_2700K')){
   if(PALETTE){rawMat.emissive=new T.Color(PALETTE.lamp);rawMat.emissiveIntensity=2.5;}
   rawMat.userData.fohMatTuned=true;return;
  }
  if(nm.includes('Bar_Fridge_LED')){
   rawMat.emissive=new T.Color('#e8f4ff');rawMat.emissiveIntensity=1.8;
   rawMat.userData.fohMatTuned=true;return;
  }
  if(nm.includes('Elev_LED_Gold')){
   rawMat.emissive=new T.Color('#ffd068');rawMat.emissiveIntensity=2.8;
   rawMat.userData.fohMatTuned=true;return;
  }
  if(nm.includes('Indo_POS_Screen')){
   rawMat.emissive=new T.Color('#4a8a7e');rawMat.emissiveIntensity=1.1;
   rawMat.userData.fohMatTuned=true;return;
  }
  if(nm.includes('Lamp_Core')){
   if(PALETTE){rawMat.emissive=new T.Color(PALETTE.lamp);rawMat.emissiveIntensity=3.2;}
   rawMat.userData.fohMatTuned=true;return;
  }

  if(nm.includes('Pleated_Silk_Shade')||nm.includes('Opal_Ribbed')){
   const isSilk=nm.includes('Pleated_Silk_Shade');
   const pm=ensurePhysical(o)??rawMat;
   pm.side=T.DoubleSide;
   pm.emissiveMap=lampShadeGradientMap();
   if(PALETTE){pm.emissive=new T.Color(PALETTE.lamp);pm.emissiveIntensity=isSilk?2.15:2.25;}
   if(pm instanceof T.MeshPhysicalMaterial&&isSilk){
    pm.sheen=.45;pm.sheenRoughness=.65;pm.sheenColor=new T.Color('#fff4df');
   }
   pm.userData.fohMatTuned=true;pm.needsUpdate=true;return;
  }

  if(nm.includes('Botanical')||nm.includes('Orchid')||nm.includes('Blush_Blossom')){
   rawMat.side=T.DoubleSide;rawMat.depthWrite=true;
   rawMat.userData.fohMatTuned=true;return;
  }

  // Promote remaining tactile surfaces (metal, velvet, linen, porcelain, leather, marble, walnut) to MeshPhysicalMaterial
  const pm=ensurePhysical(o);
  if(!pm){rawMat.userData.fohMatTuned=true;return;}

  // 1. Brushed Metals (Brass, Dark Bronze, Stainless, Champagne Elevator Metal, Patina Bronze)
  if(pm.metalness>=.4){
   const baseRough=Math.max(.18,pm.roughness||.26);
   pm.normalMap=loadPbrMap('brushed_steel','nor',3.2);
   pm.normalScale.set(.26,.26);
   pm.roughnessMap=loadPbrMap('brushed_steel','rough',3.2);
   pm.roughness=Math.min(1,baseRough/.298);
   pm.clearcoat=.12;
   pm.clearcoatRoughness=.36;
   pm.clearcoatRoughnessMap=smudgeRoughMap(3.5);
  }
  // 2. Plush Velvet, Throw Pillows & Spa Towels
  else if(nm.includes('Velvet')||nm.includes('Pillow_')||nm.includes('Towel_')){
   const isTowel=nm.includes('Towel_');
   pm.normalMap=loadPbrMap('velour_velvet','nor',isTowel?5.0:3.8);
   pm.normalScale.set(isTowel?.75:.58,isTowel?.75:.58);
   pm.roughnessMap=loadPbrMap('velour_velvet','rough',isTowel?5.0:3.8);
   pm.roughness=1.0;
   if(!pm.map)pm.map=velvetPileMap(2.2);
   pm.sheen=isTowel?.48:.95;
   pm.sheenRoughness=isTowel?.74:.42;
   pm.sheenColor=pm.color.clone().lerp(new T.Color('#ffffff'),isTowel?.22:.36);
  }
  // 3. Natural Woven Linen (Table Runners, Napkins, Lounge Sofa, Curved Booth)
  else if(nm.includes('Linen')){
   if(!pm.normalMap){pm.normalMap=loadPbrMap('rough_linen','nor',3.4);pm.normalScale.set(.45,.45);}
   pm.sheen=.38;pm.sheenRoughness=.68;
   pm.sheenColor=pm.color.clone().lerp(new T.Color('#fff9ee'),.25);
  }
  // 4. Kiln-Fired Porcelain & Glazed Ceramics (calibrated physical white + subtle orange-peel micro-normal)
  else if(nm.includes('Porcelain')||nm.includes('Ceramic_')||nm.includes('Lacquer_')){
   if(nm.includes('Porcelain')&&!nm.includes('Urn'))pm.color.multiplyScalar(.86); // Prevents blown-out CGI white
   pm.normalMap=porcelainMicroNormal(5.0);
   pm.normalScale.set(.055,.055);
   pm.clearcoat=1.0;
   pm.clearcoatRoughness=.08;
   pm.clearcoatRoughnessMap=smudgeRoughMap(4.2);
  }
  // 5. Fine Leather (Coasters, Reservation Ledger, Trolley Grip)
  else if(nm.includes('Leather')){
   pm.normalMap=loadPbrMap('brown_leather','nor',3.6);
   pm.normalScale.set(.52,.52);
   pm.roughnessMap=loadPbrMap('brown_leather','rough',3.6);
   pm.roughness=.78;
   pm.sheen=.26;pm.sheenRoughness=.55;
   pm.sheenColor=pm.color.clone().lerp(new T.Color('#d8b08a'),.28);
  }
  // 6. Natural Calacatta Marble (wipe-cloth clearcoat roughness breakup + per-table UV variation flag)
  else if(nm.includes('Marble')){
   pm.clearcoat=.76;
   pm.clearcoatRoughness=.15;
   pm.clearcoatRoughnessMap=smudgeRoughMap(5.5);
   pm.userData.varyMarbleUv=true;
  }
  // 7. Hand-Rubbed Espresso Walnut & Hardwood Joinery (satin clearcoat breakup + per-piece timber variation flag)
  else if(nm.includes('Walnut')||nm.includes('Ebony')){
   pm.clearcoat=.34;
   pm.clearcoatRoughness=.28;
   pm.clearcoatRoughnessMap=smudgeRoughMap(3.2);
   pm.userData.varyTimber=true;
  }

  // Theme harmony (Indochine stays native warm; Zen & Lumière harmonize cleanly)
  if(PALETTE?.column==='shoji'){
   if(nm.includes('Walnut'))pm.color.multiplyScalar(.55);
   else if(nm.includes('Marble'))pm.color.multiply(new T.Color('#7c7468'));
   else if(nm.includes('Porcelain_Urn')||nm.includes('Ceramic_Cobalt'))pm.color.set('#262320');
   else if(nm.includes('Velvet_Jade'))pm.color.multiplyScalar(.62);
   else if(nm.includes('Linen'))pm.color.multiply(new T.Color('#8e8474'));
  }else if(PALETTE?.column==='noir'){
   // Hắc Mộc: near-black oak, black stone, amber upholstery, black glaze.
   if(nm.includes('Walnut')||nm.includes('Ebony'))pm.color.multiplyScalar(.5);
   else if(nm.includes('Marble'))pm.color.multiply(new T.Color('#5d5348'));
   else if(nm.includes('Porcelain_Urn')||nm.includes('Ceramic_Cobalt'))pm.color.set('#1c1a1a');
   else if(nm==='Elev_Champagne_Metal'){pm.color.set('#6b5433');pm.roughness=.42;}
   else if(nm.includes('Velvet'))pm.color.set('#8f5f2f');
   else if(nm.includes('Linen'))pm.color.set('#b98a52');
  }else if(PALETTE?.column==='onyx'){
   if(nm.includes('Marble'))pm.color.multiply(new T.Color('#f6f5f2'));
   else if(nm.includes('Walnut'))pm.color.multiplyScalar(.72);
  }else if(PALETTE?.column==='bamboo'){
   // Trúc: reddish walnut, taupe upholstery and linen, teal-ink, ochre and vermilion cushions.
   if(nm.includes('Walnut')||nm.includes('Ebony'))pm.color.multiply(new T.Color('#b77f62'));
   else if(nm.includes('Pillow_Navy'))pm.color.set('#2a4a48');
   else if(nm.includes('Pillow_Gold'))pm.color.set('#a8823f');
   else if(nm.includes('Pillow_Terracotta'))pm.color.set('#8a2f1c');
   else if(nm.includes('Velvet'))pm.color.set('#6b5644');
   else if(nm.includes('Linen_Oatmeal')||nm.includes('Linen_Sand'))pm.color.set(nm.includes('Sand')?'#8c7a62':'#a08c70');
  }
  pm.userData.fohMatTuned=true;
  pm.needsUpdate=true;
 });
}
/** The gym's mirror wall: a live planar reflection, so the room, the light and the people really show in it
 * (an environment map reads as a flat grey slab). One sheet behind the panel joints, front = local +z. */
function liveMirror(w:number,h:number){
 const mw=w-.02,mh=h-.2,m=new Reflector(new T.PlaneGeometry(mw,mh),{clipBias:.003,textureWidth:1536,textureHeight:Math.round(1536*mh/mw),color:0x7d8280,multisample:4});
 m.position.set(0,h/2+.05,.004);m.userData.batchSkip=true;m.userData.noShadow=true;m.name='LiveMirror';return m;
}
function build(it:PlanItem,models:Models,cut=false){
 const b=new Builder(),{w,d,h}=it,k=it.catalogKey;
 const eq=equipFor(it as PlanItem);if(eq&&models.equip[eq.name])return instance(models.equip[eq.name],[w/eq.w,h/eq.h,d/eq.d]);
 // Lobby floors: the drawing shows round-backed armchairs at the Ø0.6 m tables.
 if(k==='dining_chair')return IS_RESTAURANT?(PALETTE?.column==='bamboo'?tubChair():instance(models.chair)):instance(models.loungeChair,[.97,.97,.97]);
 if(k==='armchair')return instance(models.loungeChair,[w/.64,h/.83,d/.67]);
 if(k==='lounge_table')return instance(models.coffeeTable,[w/1.05,h/.42,d/.85]);
 if(k==='lobby_console'&&it.style==='half_round')return instance(it.x<10?models.consoleLotus:models.consoleOrchid,[w/1.10,h/.85,d/.36]);
 if(k==='dining_table_2'&&it.style==='cafe')return instance(models.roundTable,[w/ROUND_TABLE_SIZE[0],h/ROUND_TABLE_SIZE[1],d/ROUND_TABLE_SIZE[2]]);
 if(hotelStyled(it)){buildHotel(b,it,cut);const g=b.finish();if(k==='vanity_mirror'&&!cut)g.add(liveMirror(w,h));return g;}
 if(lobbyTypes.has(k)||(k==='wc_lavabo'&&it.style==='stone')){buildLobby(b,it);return b.finish();}
 if(k==='dining_table_2'&&it.style==='round'){
  if(REALISTIC)return instance(models.roundTable1200,[w/1.2,h/.75,d/1.2]);
  // Original theme: pedestal table stretched to drawing size (D1200 x H750) with procedural place settings.
  const g=instance(models.roundTable,[w/ROUND_TABLE_SIZE[0],h/ROUND_TABLE_SIZE[1],d/ROUND_TABLE_SIZE[2]]);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;b.cyl([Math.cos(a)*w*.34,h+.012,Math.sin(a)*w*.34],.11,.1,.016,'#f7f0dc');}
  b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');
  g.add(b.finish());return g;
 }
 if(k==='service_trolley'){
  if(REALISTIC)return instance(models.serviceTrolley,[w/.75,h/.90,d/.45]);
  for(const x of [-w*.44,w*.44])for(const z of [-d*.4,d*.4]){b.box([x,h*.5,z],[.025,h-.12,.025],steel);b.cyl([x,.065,z],.055,.055,.035,dark,[Math.PI/2,0,0]);}
  for(const y of [.19,h-.0125]){b.box([0,y,0],[w,.025,d],steel);for(const z of [-d/2,d/2])b.box([0,y+.035,z],[w,.045,.018],steel);}
  b.box([-w*.48,h,0],[.025,.025,d],steel);
 }else if(k==='round_decor_table'){
  if(REALISTIC)return instance(models.flowerTable,[w/.6,h/.8,d/.6]);
  b.cyl([0,h-.035,0],w/2,w/2,.07,cream);b.cyl([0,h/2,0],.23,.3,h-.08,dark);b.cyl([0,.035,0],.32,.32,.04,gold);
  for(let i=0;i<20;i++){const a=i*Math.PI/10;b.box([Math.cos(a)*.26,h/2,Math.sin(a)*.26],[.018,h*.85,.018],gold);}
  plant(b,0,h,0,.7);
  for(let i=0;i<9;i++){const a=i*2.4;b.ball([Math.cos(a)*.17,h+.5+(i%3)*.08,Math.sin(a)*.17],[.065,.065,.065],i%3?'#f1debd':'#bf886e');}
 }else if(k==='dining_table_2'&&!it.style){
  if(REALISTIC){
   const wide=w>=1.05;
   return instance(wide?models.table1200:models.table800,[w/(wide?1.2:.8),h/.75,d/.8]);
  }
  b.box([0,h-.035,0],[w,.07,d],cream);b.box([0,h-.09,0],[w*.93,.045,d*.93],oak);
  b.cyl([0,h/2-.04,0],.045,.065,h-.13,dark);b.box([0,.035,0],[w*.6,.045,d*.6],dark);
  b.box([0,h+.006,0],[w*.33,.012,d*.95],'#b2b09a');
  for(const side of [-1,1]){
   b.cyl([0,h+.018,side*d*.28],.13,.115,.018,'#f7f0dc');b.cyl([0,h+.03,side*d*.28],.09,.09,.008,'#ddd5bd');
   b.box([w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);b.box([-w*.24,h+.025,side*d*.28],[.018,.009,.16],steel);
   b.cyl([w*.29,h+.085,side*d*.12],.033,.026,.14,'#aabbb5');
  }
  b.cyl([0,h+.06,0],.042,.034,.11,gold);b.ball([0,h+.14,0],[.055,.065,.055],'#edf0d4');
 }else if(it.style==='half_round'){
  if(REALISTIC){
   if(k==='reception_cashier')return instance(models.receptionDesk,[w/1.08,h/.85,d/.48]);
   const lotus=it.id==='it_lobby_console';
   return instance(lotus?models.consoleLotus:models.consoleOrchid,[w/1.10,h/.85,d/.36]);
  }
  halfRoundConsole(b,w,d,h,true);
  if(k==='reception_cashier'){b.box([0,h+.045,-d*.15],[.28,.035,.2],dark);b.box([0,h+.22,-d*.2],[.34,.27,.035],dark);b.box([0,h+.22,-d*.2+.022],[.29,.21,.006],'#67877e');}
 }else if(k==='sofa_banquette'){
  if(REALISTIC){const north=d>=.60;return instance(north?models.banqNorth:models.banqWest,[w/(north?3.72:3.40),h/.85,d/(north?.72:.50)]);}
  sofaRun(b,w,d,h,fabric,fabric2,false);
 }else if(k==='sofa_lounge'){
  if(REALISTIC)return instance(models.sofaLounge,[w/3.10,h/.80,d/.85]);
  sofaRun(b,w,d,h,linen,linen2,true);
 }else if(k==='curved_booth'){
  if(REALISTIC)return instance(models.curvedBooth,[1,1,1]);
  curvedBooth(b,it);
 }else if(k==='bar_counter'){if(REALISTIC){const g=instance(models.barCounter,[w/2.35,h/1.05,d/.89]);if(PALETTE?.column==='bamboo')g.add(flutedSkin(w,d,h));return g;}barCounter(b,w,d,h);
 }else if(k==='bar_stool'){if(REALISTIC)return instance(models.barStool,[w/.42,h/.75,d/.42]);barStool(b,h);
 }else if(k==='display_island'){if(REALISTIC)return instance(models.displayIsland,[w/3.41,h/1.0,d/1.38]);displayIsland(b,w,d,h);
 }else if(k==='dining_table_2'&&it.style==='coffee'){
  if(REALISTIC)return instance(models.coffeeTable,[w/1.05,1,d/.85]);
  const th=.42;b.box([0,th-.03,0],[w,.06,d],oak);b.box([0,th-.07,0],[w-.06,.03,d-.06],dark);for(const sx of [-1,1])for(const sz of [-1,1])b.box([sx*(w/2-.07),(th-.07)/2,sz*(d/2-.07)],[.04,th-.07,.04],dark);
  b.cyl([w*.2,th+.05,0],.06,.05,.1,'#d9c6a0');b.cyl([-w*.18,th+.012,.05],.1,.09,.014,'#f7f0dc');
 }else if(it.style==='built_in'){
  if(REALISTIC){const tall=h>=1.6;return instance(tall?models.cabTall:models.cabLow,[w/(tall?.75:.80),h/(tall?2.20:1.20),d/(tall?.53:.25)]);}
  builtInCabinet(b,w,d,h);
 }else if(k==='credenza_sideboard'||k==='waiter_station'||k==='reception_cashier'){
  b.box([0,h*.46,-d*.45],[w*.96,h*.88,.04],oak);for(const x of [-w*.46,w*.46])b.box([x,h*.46,0],[.04,h*.88,d*.94],oak);b.box([0,h*.2,0],[w*.92,.03,d*.9],oak);b.box([0,h-.025,0],[w,.05,d],cream);
  for(const x of [-w*.4,w*.4])b.box([x,.07,0],[.035,.14,d*.65],dark);
  if(k==='reception_cashier'){b.box([0,h+.045,0],[.28,.035,.2],dark);b.box([0,h+.22,-.05],[.31,.27,.035],dark);b.box([0,h+.22,-.028],[.26,.21,.006],'#67877e');}
  else if(REALISTIC)flora.orchidPot(b,w*.27,h+.01,0,floralPalette(FLORAL_VASE().soft),.8);
  else plant(b,w*.27,h+.01,0,.45);
 }else if(k==='planter_divider'){if(!REALISTIC)plant(b,0,0,0,.9);}
 else if(k==='vented_shelf_4tier'){
  for(const x of [-w*.46,w*.46])for(const z of [-d*.44,d*.44])b.box([x,h/2,z],[.026,h,.026],steel);
  for(let level=0;level<4;level++){const y=.13+level*(h-.2)/3;b.box([0,y,0],[w,.025,d],steel);dressShelf(b,'kitchen',-w*.44,w*.44,y+.0125,0,d-.06,level===3?.5:(h-.2)/3-.05,hashStr(it.id)+level);}
 }else if(k==='wc_toilet'){
  if(REALISTIC)return instance(models.wcToilet,[w/.42,h/.80,Math.min(1.05,d/.78)]);
  b.box([0,.52,-d*.33],[w*.86,.62,.19],'#eeeae0');b.ball([0,.28,d*.04],[w*.46,.29,d*.32],'#f4f0e5');b.ball([0,.48,d*.08],[w*.36,.035,d*.25],dark);b.ball([0,.49,d*.07],[w*.28,.025,d*.18],'#c4d3cd');b.box([0,.84,-d*.33],[w*.9,.025,.2],'#eeeae0');b.box([0,.85,-d*.33],[.055,.012,.035],steel);
 }else if(k==='wc_lavabo'&&REALISTIC){
  const dbl=w>=.85;
  return instance(dbl?models.lavaboDouble:models.lavaboSingle,[w/(dbl?1.10:.50),h/.85,d/(dbl?.52:.45)]);
 }else if(k==='wc_lavabo'){
  b.box([0,.51,0],[w,.64,d],oak);b.box([0,.85,0],[w+.04,.055,d+.025],cream);b.ball([0,.9,0],[w*.35,.065,d*.35],'#f5f0e6');b.ball([0,.93,0],[w*.28,.025,d*.27],'#a1b5ae');b.cyl([0,1,-d*.3],.016,.016,.28,steel);b.box([0,1.13,-d*.2],[.03,.025,.12],steel);b.box([0,1.53,-d*.51],[w,.7,.02],gold);b.box([0,1.53,-d*.49],[w-.04,.66,.012],'#9cafab');
 }else if(k==='elevator_door_bank'){
  if(REALISTIC){const g=instance(models.elevatorPortal,[w/2.10,h/2.80,d/2.00]);
   // The asset's display reads "3"; keep the strokes this floor's digit needs (none for digits it cannot form).
   const n=FLOOR.number;if(n!==3)g.traverse(o=>{if(o.name.startsWith('Dig3'))o.visible=n===1||n===7?o.name==='Dig3V'||(n===7&&/H_0\.?024$/.test(o.name)):false;});
   liftCar(g.children[0]);return g;}
  elevator(b,w,d,h);
 }else if(k==='staircase_fire_exit'&&REALISTIC){Number(it.params?.flights)===1?flightStair(b,w,d,h,Number(it.params?.landing)||.6):uStair(b,w,d,h,Number(it.params?.landing)||0);
 }else if(k==='staircase_fire_exit'){
  for(let i=0;i<10;i++){const x=-w/2+(i+.5)*w/10;const step=(i+1)*.13;b.box([x,step/2,0],[w/10,step,d*.82],cream);b.box([x,step+.008,d*.36],[w/10,.015,.045],gold);}
  for(const side of [-1,1]){for(let i=0;i<6;i++){const x=-w*.44+i*w*.176;b.box([x,.48+(i+1)*.22,side*d*.43],[.025,.86,.025],dark);}b.box([0,1.21,side*d*.43],[Math.hypot(w,1.3),.045,.045],oak,[0,0,Math.atan2(1.3,w)]);}
 }else if(k==='waste_bin_90l'){b.box([0,h/2,0],[w,h,d],dark);b.box([0,h,0],[w+.025,.05,d+.025],steel);}
 else if(k==='heating_lamp_ceiling'){if(REALISTIC)pendant(b,w*1.25,h*1.4,Math.max(.3,CEILING_HEIGHT-(it.elevation??1.9)-h*1.4-.04));else{b.cyl([0,h*.5,0],.06,w*.48,h,gold);b.cyl([0,.01,0],w*.40,w*.40,.015,'#ffe6a6');b.box([0,.45,0],[.012,.7,.012],dark);}}
 return b.finish();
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
/** One flight of 10 risers up to a half landing: climbs from the +x end to the -x end (the rest is not on the drawing). */
function flightStair(b:Builder,w:number,d:number,h:number,L:number){
 const run=(w-L)/10,riser=h/20,stone='#d8d1c2',nose='#8f7a52',rail='#3b3631',x0=w/2,x1=-w/2+L;
 for(let i=1;i<=10;i++){const top=i*riser,x=x0-(i-.5)*run;b.box([x,top/2,0],[run,top,d],stone);b.box([x+run/2-.02,top+.006,0],[.04,.012,d],nose);}
 b.box([-w/2+L/2,h/4,0],[L,h/2,d],stone);
 const z=d/2-.03,y0=riser+.9,y1=h/2+.9;
 b.box([(x0+x1)/2,(y0+y1)/2,z],[Math.hypot(x0-x1,y1-y0),.045,.045],rail,[0,0,Math.atan2(y0-y1,x0-x1)]);b.box([-w/2+L/2,y1,z],[L,.045,.045],rail);
 for(let k=0;k<=5;k++){const t=k/5;b.box([x0+(x1-x0)*t,y0+(y1-y0)*t-.45,z],[.022,.9,.022],rail);}b.box([-w/2+.03,y1-.45,z],[.022,.9,.022],rail);
}
/** Mean colour of a loaded texture (linear), or white without one. */
function averageColor(map:T.Texture|null){
 const img=map?.image as CanvasImageSource&{width:number;height:number}|undefined;if(!img?.width)return new T.Color(1,1,1);
 const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d',{willReadFrequently:true})!;x.drawImage(img,0,0,16,16);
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
   if(key==='walnut')next.userData.varyTimber=true;
   if(key==='stone')next.userData.varyMarbleUv=true;
   swapped.set(m,next);
  }
  kit.metricUV(o.geometry);o.material=next;});
}
export function Furniture(){return <Suspense fallback={null}><FurnitureModels/></Suspense>;}
/** The portal's door leaves slide on their own, and a lit car waits behind them (both driven by travel.ts). */
const shadeOf=(c:string)=>kit.shadeHex(c,.42);
function liftCar(asset:T.Object3D){
 for(const side of [-1,1]){const leaf=new T.Group();leaf.name='LiftLeaf'+side;leaf.userData.batchSkip=true;
  for(const o of [...asset.children])if((o.name.startsWith('ElevDoor')||o.name.startsWith('DoorEtch'))&&(o.name.includes('-')?-1:1)===side)leaf.add(o);
  asset.add(leaf);}
 const car=new T.Group();car.name='LiftCar';car.userData.batchSkip=true;car.visible=false;
 const add=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{const o=new T.Mesh(kit.metricBox(w,h,d),m);o.position.set(x,y,z);o.receiveShadow=true;car.add(o);};
 const wood=kit.wood(PALETTE!.wood),metal=kit.brass();
 add(kit.stone(),0,.006,-.01,1.84,.012,1.72);add(wood,0,1.2,-.855,1.84,2.4,.03);for(const s of [-1,1])add(wood,s*.912,1.2,-.01,.02,2.4,1.7);
 // Smoked bronze instead of a mirror: there is no live reflection, and the lighting panorama would show in it.
 add(pbr('brushed_steel',{color:shadeOf(PALETTE!.brass),metalness:1,roughness:.42,normalScale:.2,period:.6}),0,1.55,-.832,1.3,1.2,.012);for(const s of [-1,1])add(metal,s*.66,1.55,-.83,.02,1.24,.02);for(const y of [.94,2.16])add(metal,0,y,-.83,1.34,.02,.02);
 add(metal,0,.88,-.79,1.5,.03,.03);for(const s of [-1,1])add(metal,s*.85,.88,-.02,.03,.03,1.3);
 add(kit.paint('#efe6d6'),0,2.42,-.01,1.84,.04,1.72);add(kit.glow(PALETTE!.lamp,2.4),0,2.395,-.05,1.2,.012,1.1);
 add(metal,.78,1.2,.815,.16,.5,.02);
 asset.add(car);
}
function FurnitureModels(){
 const chairGltf=useGLTF(FURNITURE_GLB.chair),tableGltf=useGLTF(FURNITURE_GLB.roundTable);
 const table800Gltf=useGLTF(FURNITURE_GLB.table800),table1200Gltf=useGLTF(FURNITURE_GLB.table1200);
 const round1200Gltf=useGLTF(FURNITURE_GLB.roundTable1200),flowerGltf=useGLTF(FURNITURE_GLB.flowerTable),barGltf=useGLTF(FURNITURE_GLB.barCounter);
 const barStoolGltf=useGLTF(FURNITURE_GLB.barStool),displayIslandGltf=useGLTF(FURNITURE_GLB.displayIsland);
 const banqNorthGltf=useGLTF(FURNITURE_GLB.banqNorth),banqWestGltf=useGLTF(FURNITURE_GLB.banqWest);
 const sofaLoungeGltf=useGLTF(FURNITURE_GLB.sofaLounge),curvedBoothGltf=useGLTF(FURNITURE_GLB.curvedBooth);
 const coffeeTableGltf=useGLTF(FURNITURE_GLB.coffeeTable),consoleLotusGltf=useGLTF(FURNITURE_GLB.consoleLotus),consoleOrchidGltf=useGLTF(FURNITURE_GLB.consoleOrchid);
 const receptionDeskGltf=useGLTF(FURNITURE_GLB.receptionDesk),cabTallGltf=useGLTF(FURNITURE_GLB.cabTall),cabLowGltf=useGLTF(FURNITURE_GLB.cabLow);
 const serviceTrolleyGltf=useGLTF(FURNITURE_GLB.serviceTrolley),lavaboDoubleGltf=useGLTF(FURNITURE_GLB.lavaboDouble),lavaboSingleGltf=useGLTF(FURNITURE_GLB.lavaboSingle);
 const loungeChairGltf=useGLTF(FURNITURE_GLB.loungeChair);
 const wcToiletGltf=useGLTF(FURNITURE_GLB.wcToilet),elevatorPortalGltf=useGLTF(FURNITURE_GLB.elevatorPortal);
 // Constant per page load (one floor per page), so the hook order never changes.
 const equipGltfs=EQUIP_NAMES.length?useGLTF(EQUIP_NAMES.map(equipUrl)):[];
 const models=useMemo<Models>(()=>{
  for(const s of [chairGltf.scene,tableGltf.scene,loungeChairGltf.scene])tint(s,PALETTE?.tint);
  const fohScenes=[
   table800Gltf.scene,table1200Gltf.scene,round1200Gltf.scene,flowerGltf.scene,barGltf.scene,
   barStoolGltf.scene,displayIslandGltf.scene,banqNorthGltf.scene,banqWestGltf.scene,
   sofaLoungeGltf.scene,curvedBoothGltf.scene,coffeeTableGltf.scene,consoleLotusGltf.scene,
   consoleOrchidGltf.scene,receptionDeskGltf.scene,cabTallGltf.scene,cabLowGltf.scene,
   serviceTrolleyGltf.scene,lavaboDoubleGltf.scene,lavaboSingleGltf.scene,wcToiletGltf.scene,elevatorPortalGltf.scene,
  ];
  for(const s of fohScenes)prepFohGlb(s);
  const equip:Record<string,T.Object3D>={};EQUIP_NAMES.forEach((n,i)=>{const s=equipGltfs[i].scene;prepEquip(s);equip[n]=s;});
  return {
   chair:chairGltf.scene,roundTable:tableGltf.scene,table800:table800Gltf.scene,table1200:table1200Gltf.scene,
   roundTable1200:round1200Gltf.scene,flowerTable:flowerGltf.scene,barCounter:barGltf.scene,
   barStool:barStoolGltf.scene,displayIsland:displayIslandGltf.scene,banqNorth:banqNorthGltf.scene,banqWest:banqWestGltf.scene,
   sofaLounge:sofaLoungeGltf.scene,curvedBooth:curvedBoothGltf.scene,coffeeTable:coffeeTableGltf.scene,
   consoleLotus:consoleLotusGltf.scene,consoleOrchid:consoleOrchidGltf.scene,receptionDesk:receptionDeskGltf.scene,
   cabTall:cabTallGltf.scene,cabLow:cabLowGltf.scene,serviceTrolley:serviceTrolleyGltf.scene,
   lavaboDouble:lavaboDoubleGltf.scene,lavaboSingle:lavaboSingleGltf.scene,wcToilet:wcToiletGltf.scene,elevatorPortal:elevatorPortalGltf.scene,loungeChair:loungeChairGltf.scene,equip,
  };
 },[chairGltf,tableGltf,table800Gltf,table1200Gltf,round1200Gltf,flowerGltf,barGltf,barStoolGltf,displayIslandGltf,banqNorthGltf,banqWestGltf,sofaLoungeGltf,curvedBoothGltf,coffeeTableGltf,consoleLotusGltf,consoleOrchidGltf,receptionDeskGltf,cabTallGltf,cabLowGltf,serviceTrolleyGltf,lavaboDoubleGltf,lavaboSingleGltf,wcToiletGltf,elevatorPortalGltf,loungeChairGltf,equipGltfs]);
 const mode=useGame(s=>s.camera),wallMode=useWallMode();const cut=wallMode!=='full';const pack=useContent(s=>s.pack);const movableIds=useMemo(()=>new Set(pack.instances.filter(i=>['dining_table_2','dining_chair','service_trolley'].includes(i.definitionId)).map(i=>i.id)),[pack]);const layout=useSimulation(s=>Object.entries(s.bodies).filter(([id])=>movableIds.has(id)).map(([id,b])=>[id,...b.relation.position,b.relation.yaw].join(',')).join(';'));
 const root=useMemo(()=>{const g=new T.Group();for(const it of [...plan.items,...pack.instances.filter(i=>['dining_chair','service_trolley'].includes(i.definitionId)).map(i=>{const d=pack.definitions.find(d=>d.id===i.definitionId)!;return {id:i.id,catalogKey:i.definitionId,name:d.name,x:i.position[0],y:i.position[2],w:Number(d.properties.width),h:Number(d.properties.height),d:Number(d.properties.depth),rot:-i.rotation[1]*180/Math.PI,fixed:false,mep:{}};})].filter(i=>furnitureTypes.has(i.catalogKey)&&!modelledIds.has(i.id)&&pack.definitions.find(d=>d.id===i.catalogKey)?.asset.kind!=='glb')){const obj=build(it,models,cut);if(['credenza_sideboard','waiter_station','reception_cashier'].includes(it.catalogKey)&&!(it as PlanItem).style){const pivot=new T.Group();pivot.name='CabinetDoor';pivot.userData.batchSkip=true;pivot.position.set(-it.w*.465,it.h*.46,it.d*.49);const panel=new T.Mesh(new T.BoxGeometry(it.w*.93,it.h*.74,.035),mat(oak));panel.position.x=it.w*.465;panel.castShadow=true;const handle=new T.Mesh(new T.BoxGeometry(.10,.018,.025),mat(gold));handle.position.set(it.w*.83,0,.03);pivot.add(panel,handle);obj.add(pivot);}obj.name=it.id;obj.userData.entityId=it.id;obj.userData.overhead=it.catalogKey==='heating_lamp_ceiling';obj.userData.batchSkip=obj.userData.overhead;const pose=transform(it.id);obj.position.set(...pose.position);obj.rotation.y=pose.yaw;// Cutaway views: anything taller than the cut walls is cut to the same 1.05 m datum.
if(cut&&it.h>1.3&&it.catalogKey!=='heating_lamp_ceiling'&&!equipFor(it as PlanItem)&&!(cutAware.has(it.catalogKey)&&(hotelTypes.has(it.catalogKey)||(it as PlanItem).style==='vanity')))obj.scale.y=1.05/it.h;g.add(obj);}return g;},[pack,layout,cut,models]);
 const lifts=useMemo(()=>root.children.flatMap(o=>{const car=o.getObjectByName('LiftCar');return car?[{id:o.name,car,leaves:[-1,1].map(s=>({s,o:o.getObjectByName('LiftLeaf'+s)!}))}]:[];}),[root]);
 useFrame(()=>{for(const l of lifts){const v=T.MathUtils.smoothstep(doorOpen(l.id),0,1);l.car.visible=carVisible(l.id);for(const f of l.leaves)f.o.position.x=f.s*v*.5;}});
 useFrame((_,dt)=>{for(const o of root.children){const door=o.getObjectByName('CabinetDoor');if(door)door.rotation.y=T.MathUtils.damp(door.rotation.y,body(o.name)?.states.open?-1.35:0,7,dt);}});
 useEffect(()=>()=>{root.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.sharedGeometry)o.geometry.dispose();});},[root]);
 useEffect(()=>{root.children.forEach(o=>{if(o.userData.overhead)o.visible=mode==='first'||mode==='third';});},[mode,root]);
 return <StaticBatch version={mode+wallMode+useContent(s=>s.revision)+':'+root.uuid}><primitive object={root} onClick={(e:any)=>{if(e.delta>5)return;const hit=resolveHit(e.object,e.faceIndex);if(!hit)return;e.stopPropagation();selectObject(hit.id,hit.component);}}/></StaticBatch>;
}
for(const url of Object.values(FURNITURE_GLB))useGLTF.preload(url);
