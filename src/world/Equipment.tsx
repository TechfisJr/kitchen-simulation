import {modelledIds} from './EquipmentModels';
import {body} from '../interaction/engine';
import {selectObject,resolveHit} from '../content/selection';
import {useContent} from '../content/store';
import {StaticBatch} from './StaticBatch';
import { furnitureTypes, prepFohGlb } from './Furniture';
import {Suspense, useEffect, useMemo, useRef } from 'react';
import { RoundedBox, useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sliceItems, doorSwing, toWorld, toWorldRotation, contract, type PlanItem } from '../data/layout';
import { entities } from '../game/registry';
import { useGame } from '../game/store';
import {REALISTIC,PALETTE} from '../data/themes';
import {FLOOR,IS_RESTAURANT} from '../data/building';
import {MainGlazedDoor} from './floorParts';
import * as kit from './themeKit';
import {stainless} from './pbr';
import {grasscloth,silkTeal} from './photo';
import * as luxe from './luxe';
import {CEILING_HEIGHT,DOOR_HEAD} from '../data/realistic';
import {useWallMode} from './realView';
import {MOULDING,buildWallMouldingGeos,disposeMouldingGeos,pushBox,pushPearlLine,mergeOrNull} from './moulding';
import {CarvedLotusMedallion} from './WallFixtures';
import * as truc from './truc';
import {BambooColumn,BAMBOO_COLUMNS} from './TrucDecor';
import {IS_BASEMENT,wallPaint,dado,bumper,subway,hazard,tiledAt,yardAt} from './basement';

const steel='#9aa3a3', dark='#1f2629', edge='#cfd6d4', warm='#b87c4d';
const plainMaterials=new Map<string,THREE.MeshStandardMaterial>();
/** Metal parts get brushed stainless (real grain in metres); others a shared plain finish. */
/** Realistic themes: door and frame timber tones map onto the theme's veneer (leaf, moulding, frame). */
const DOOR_TIMBER:Record<string,'leaf'|'moulding'|'frame'>={'#d2b48a':'leaf','#b78a58':'leaf','#c4a57a':'moulding','#8f6a40':'moulding','#826340':'frame','#a3804f':'frame'};
function finish(color:string,metalness:number,roughness:number){
  if(metalness>.5)return stainless(color,Math.max(.18,roughness));
  const timber=PALETTE&&DOOR_TIMBER[color];
  if(timber)return timber==='frame'?kit.wood(PALETTE!.woodDark,.5):kit.wood(timber==='leaf'?PALETTE!.wood:kit.shadeHex(PALETTE!.wood,.82),.45);
  const key=color+metalness+roughness;let m=plainMaterials.get(key);
  if(!m){m=new THREE.MeshStandardMaterial({color,metalness,roughness});plainMaterials.set(key,m);}
  return m;
}
function Box({at=[0,0,0],size=[1,1,1],color=steel,metalness=.78,roughness=.27,castShadow=true,component}: {component?:string;at?:[number,number,number],size?:[number,number,number],color?:string,metalness?:number,roughness?:number,castShadow?:boolean}) {
  const geometry=useMemo(()=>kit.metricBox(...size),[size[0],size[1],size[2]]);
  return <mesh userData={{componentId:component}} position={at} castShadow={castShadow} receiveShadow geometry={geometry} material={finish(color,metalness,roughness)}/>
}
/** Box with a shared theme material and UVs in metres. */
function MBox({at=[0,0,0],size,material,castShadow=true,rotation=[0,0,0]}:{at?:[number,number,number];size:[number,number,number];material:THREE.Material;castShadow?:boolean;rotation?:[number,number,number]}){
  const geometry=useMemo(()=>kit.metricBox(...size),[size[0],size[1],size[2]]);
  return <mesh position={at} rotation={rotation} geometry={geometry} material={material} castShadow={castShadow} receiveShadow/>;
}
/** Washroom partitions (stone-clad in the realistic themes). */
/** Partitions that carry a framed silk feature panel in Indochine. */
const FEATURE_PANELS=new Set(['w_ne_screen']);
const WC_WALLS=new Set(FLOOR.stoneWalls);
/** Utility area (kitchen on floor 3, office and stairs on floor 1): plain painted walls, no millwork. */
const plainArea=(x:number,y:number)=>!!FLOOR.plainAt?.(x,y);
/** Themes with framed plaster panels, frieze and crown on the guest-side walls. */
const panelled=(column:string)=>column==='chinoiserie'||column==='noir';
/** Realistic wall: unified Indochine walnut-framed grasscloth pano bays, 3D pearl bead,
 *  stepped crown cornice & continuous 2700K ceiling cove LED (WC keeps stone + white LED cove). */
function WallReal({it,h,real,kitchen}:{it:PlanItem;h:number;real:boolean;kitchen:boolean}){
  const p=PALETTE!,wc=WC_WALLS.has(it.id);
  const body=wc?kit.stone(p.wcStone[0],p.wcStone[1],.2,1.2):IS_BASEMENT?wallPaint():kitchen?kit.paint('#e4e8e5'):panelled(p.column)?grasscloth(p.wall):p.column==='bamboo'?truc.plaster():kit.paint(p.wall);
  const classic=panelled(p.column)&&!wc&&!kitchen;
  const M=MOULDING;

  // Unified Indochine millwork & mouldings sharing the exact MOULDING datum with perimeter walls, lintels, columns & pelmets!
  const classicMould=useMemo(()=>{
   if(!classic)return null;
   const isFeature=FEATURE_PANELS.has(it.id);
   const isArtWall=it.id==='w_bar_back';
   return buildWallMouldingGeos(it.w,it.d,h,{
    faces:[-1,1],
    panels:!isFeature&&!isArtWall,
    acGrille:real&&!isFeature&&it.w>=1.55,
    crown:real,
    skirting:true,
   });
  },[classic,it.w,it.d,h,real,it.id]);
  const prevMould=useRef(classicMould);
  useEffect(()=>{if(prevMould.current&&prevMould.current!==classicMould)disposeMouldingGeos(prevMould.current);prevMould.current=classicMould;},[classicMould]);

  const trims=useMemo(()=>{
   if(p.column==='onyx'&&!wc&&!kitchen){const b:Piece[]=[[[0,.128,0],[it.w,.008,it.d+.026]]];
    if(real)b.push([[0,h-.142,0],[it.w,.01,it.d+.02]]);
    return {wood:real?[[[0,h-.115,0],[it.w,.055,it.d+.062]]] as Piece[]:[],brass:b,silk:[] as Piece[]};}
   if(p.column==='shoji'&&!wc&&!kitchen)return real?{wood:[[[0,h-.115,0],[it.w,.055,it.d+.062]],[[0,h-.151,0],[it.w,.016,it.d+.035]]] as Piece[],brass:[] as Piece[],silk:[] as Piece[]}:null;
   if(!classic)return null;
   // Lounge feature partition (w_ne_screen): full-height teal chinoiserie silk panel aligned with MOULDING datum!
   const wood:Piece[]=[],brass:Piece[]=[],silk:Piece[]=[];
   if(FEATURE_PANELS.has(it.id)&&h>2){
    const y0=M.PANEL_BOT+.06,y1=real?M.FRIEZE_BOT-.06:h-.15,ym=(y0+y1)/2,ph=y1-y0,pw=it.w-.24;
    for(const s of [-1,1]){const z=s*(it.d/2);
     silk.push([[0,ym,z+s*.003],[pw,ph,.006]]);
     wood.push([[0,y1+.028,z+s*.012],[pw+.11,.056,.024]],[[0,y0-.028,z+s*.012],[pw+.11,.056,.024]],[[-pw/2-.028,ym,z+s*.012],[.056,ph+.11,.024]],[[pw/2+.028,ym,z+s*.012],[.056,ph+.11,.024]]);
     brass.push([[0,y1-.005,z+s*.008],[pw,.008,.01]],[[0,y0+.005,z+s*.008],[pw,.008,.01]],[[-pw/2+.005,ym,z+s*.008],[.008,ph,.01]],[[pw/2-.005,ym,z+s*.008],[.008,ph,.01]]);}}
   return wood.length||brass.length||silk.length?{wood,brass,silk}:null;
  },[classic,h,real,it.w,it.d,it.id,p.column,wc,kitchen,M]);

  return <>
   {classicMould&&<>
    {classicMould.wood&&<mesh geometry={classicMould.wood} material={kit.wood(p.cornice)} receiveShadow/>}
    {classicMould.dark&&<mesh geometry={classicMould.dark} material={kit.wood(p.woodDark)} receiveShadow/>}
    {classicMould.brass&&<mesh geometry={classicMould.brass} material={kit.brass()}/>}
    {classicMould.led&&<mesh geometry={classicMould.led} material={kit.glow(p.lamp,2.5)}/>}
   </>}
   {trims&&<><Trim parts={trims.wood} material={classic?kit.wood(p.cornice):kit.paint(p.cornice,.55)}/>{trims.brass.length>0&&<Trim parts={trims.brass} material={kit.brass()}/>}{trims.silk.length>0&&<Trim parts={trims.silk} material={silkTeal()}/>}</>}
   <MBox at={[0,h/2,0]} size={[it.w,h,it.d]} material={body}/>
   {IS_BASEMENT&&!wc&&h>1.2&&<ServiceFaces it={it} tiled={tiledAt} dadoElse tileH={2.1}/>}
   {IS_RESTAURANT&&kitchen&&!wc&&h>1.2&&<ServiceFaces it={it} tiled={plainArea} dadoElse={false} tileH={Math.min(h-.2,2.4)}/>}
   {!kitchen&&!classic&&<MBox at={[0,.06,0]} size={[it.w+.004,.12,it.d+.024]} material={wc?kit.stone(p.wcBorder[0],p.wcBorder[1],.2,.6):kit.wood(p.woodDark)} castShadow={false}/>}
   {/* Washroom: dark stone floor border along the foot of the wall + clean white stepped ceiling LED cove! */}
   {wc&&<MBox at={[0,.003,0]} size={[it.w,.006,it.d+.3]} material={kit.stone(p.wcBorder[0],p.wcBorder[1],.2,.6)} castShadow={false}/>}
   {real&&wc&&<>
    <MBox at={[0,h-.045,0]} size={[it.w+.01,.085,it.d+.075]} material={p.column==='noir'?kit.wood(p.cornice):kit.paint('#f2ece0',.65)} castShadow={false}/>
    <MBox at={[0,h-.095,0]} size={[it.w+.006,.028,it.d+.045]} material={p.column==='noir'?kit.wood(p.woodDark):kit.paint('#e5dfd2',.65)} castShadow={false}/>
    <MBox at={[0,M.COVE_LED_Y,0]} size={[it.w+.01,.014,it.d+.105]} material={kit.glow(p.lamp,2.4)} castShadow={false}/>
   </>}
   {real&&!classic&&!wc&&<><MBox at={[0,h-.042,0]} size={[it.w+.01,.09,it.d+.08]} material={kitchen?kit.paint('#f3ede0',.8):kit.wood(p.cornice)} castShadow={false}/>
    {!kitchen&&<MBox at={[0,h-.105,0]} size={[it.w+.005,.03,it.d+.05]} material={kit.bead(p.brass)} castShadow={false}/>}</>}
  </>;
}
/** Back-of-house partitions, each face on its own: white subway tile (to tileH) where it faces a kitchen, else, in the
 * basement, a charcoal dado with a PVC bumper rail and kick strip. Face s (local +-z) looks along s*(-sin rot, cos rot)
 * on the drawing; the room it faces is taken 30 cm in front of it. */
function ServiceFaces({it,tiled,dadoElse,tileH}:{it:PlanItem;tiled:(x:number,y:number)=>boolean;dadoElse:boolean;tileH:number}){
  const [sx,sy]=contract(it.x,it.y),r=it.rot*Math.PI/180;
  return <>{[-1,1].map(s=>{const nx=-Math.sin(r)*s,ny=Math.cos(r)*s,z=s*(it.d/2);
   if(tiled(sx+nx*.3,sy+ny*.3))return <MBox key={s} at={[0,tileH/2,z+s*.004]} size={[it.w,tileH,.008]} material={subway()} castShadow={false}/>;
   if(!dadoElse)return null;
   return <group key={s}><MBox at={[0,.55,z+s*.003]} size={[it.w,1.1,.006]} material={dado()} castShadow={false}/>
      <MBox at={[0,.95,z+s*.011]} size={[it.w,.1,.022]} material={bumper()} castShadow={false}/><MBox at={[0,.05,z+s*.006]} size={[it.w,.1,.012]} material={bumper()} castShadow={false}/></group>;})}</>;
}
type Piece=[[number,number,number],[number,number,number]];
/** Many small mouldings in one material, merged into a single mesh (UVs in metres). */
function Trim({parts,material,castShadow=false}:{parts:Piece[];material:THREE.Material;castShadow?:boolean}){
  const geometry=useMemo(()=>{const list=parts.map(([at,size])=>{const g=kit.metricBox(...size);g.translate(...at);return g.index?g.toNonIndexed():g;});
   return list.length?mergeGeometries(list):null;},[JSON.stringify(parts)]);
  if(!geometry)return null;
  return <mesh geometry={geometry} material={material} castShadow={castShadow} receiveShadow/>;
}
/** Pieces laid on all four faces of a W x D box: f(len, put) where put(u, y, out, along, tall, deep) places one
 * piece at u along the face, height y, standing `out` proud of the face plane. */
function onFaces(W:number,D:number,f:(len:number,put:(u:number,y:number,out:number,along:number,tall:number,deep:number)=>Piece)=>Piece[]){
  const all:Piece[]=[];
  for(const s of [-1,1]){
   all.push(...f(W,(u,y,out,a,t,d)=>[[u,y,s*(D/2+out+d/2)],[a,t,d]]));
   all.push(...f(D,(u,y,out,a,t,d)=>[[s*(W/2+out+d/2),y,u],[d,t,a]]));}
  return all;
}
/** A moulding ring round a W x D column: `out` beyond the face on every side. */
/** Column cores stop this far under the ceiling so their top never shares a plane with the cornice cap. */
const CAP_GAP=.008;
const ring=(W:number,D:number,y:number,tall:number,out:number):Piece=>[[0,y,0],[W+out*2,tall,D+out*2]];
/** Realistic decorative column. Indochine (after the heritage suite): stepped plinth, bolection-moulded wainscot
 * panels, chair rail with a brass bead, chinoiserie silk framed by walnut stiles and a gilt fillet, then a frieze,
 * dentil course and stepped cornice under the ceiling.
 * Dark Zen: charcoal timber with panel grooves and shoji linen sconces on the two long faces. */
function ColumnReal({it,h,real}:{it:PlanItem;h:number;real:boolean}){
  const p=PALETTE!,W=it.w+.03,D=it.d+.03,base=Math.min(h,.92),M=MOULDING;
  const trims=useMemo(()=>{
   if(p.column!=='chinoiserie'||(!real&&h<2))return null;
   const silkTop=real?M.FRIEZE_BOT:h,Ww=W+.02,Dw=D+.02;
   const wood:Piece[]=[ring(W,D,M.SKIRT_CAP_Y,.02,.038),ring(W,D,base-.03,.016,.032),ring(W,D,base+.032,.028,.042)];
   const dark:Piece[]=[ring(W,D,M.SKIRT_H/2,M.SKIRT_H,.048)];
   const brass:Piece[]=[];
   const led:Piece[]=[];
   // Wainscot: a bolection frame (four mitred strips) round a raised field on every face.
   const py0=.22,py1=base-.1,ph=py1-py0,pm=(py0+py1)/2;
   wood.push(...onFaces(Ww,Dw,(len,put)=>{const a=len-.16;if(a<.08)return [];return [
    put(0,py1,0,a,.026,.016),put(0,py0,0,a,.026,.016),put(-a/2+.013,pm,0,.026,ph,.016),put(a/2-.013,pm,0,.026,ph,.016),
    put(0,pm,0,a-.1,ph-.1,.012)];}));
   if(silkTop>base+.2){
    // Silk frame: rails top and bottom, a gilt fillet just inside the walnut.
    const y0=base+.065,y1=silkTop-.03,sm=(y0+y1)/2;
    wood.push(...onFaces(W,D,(len,put)=>[put(0,base+.06,0,len,.05,.012),put(0,silkTop-.025,0,len,.05,.012)]));
    brass.push(...onFaces(W,D,(len,put)=>{const a=len-.11-.01;return [put(0,y0+.026,0,a,.008,.008),put(0,y1-.026,0,a,.008,.008),
     put(-a/2,sm,0,.008,y1-y0-.052,.008),put(a/2,sm,0,.008,y1-y0-.052,.008)];}));
   }
   const cornice:Piece[]=[];
   if(real){
    // Aligned 100% with MOULDING datum: frieze (2.74->3.00), 3D pearl collar (3.024), stepped crown (3.072/3.132), 2700K cove LED (3.182)!
    const fMid=(M.FRIEZE_BOT+M.FRIEZE_TOP)/2,fH=M.FRIEZE_TOP-M.FRIEZE_BOT;
    wood.push(ring(W,D,fMid,fH,.016),ring(W,D,M.FRIEZE_BOT-.006,.02,.034));
    brass.push(ring(W,D,M.CROWN_LOW_Y-.026,.008,.046));
    cornice.push(ring(W,D,M.CROWN_LOW_Y,.048,.056),ring(W,D,M.CROWN_HIGH_Y,.056,.088));
    led.push(ring(W,D,M.COVE_LED_Y,.014,.104));
   }
   return {wood,dark,brass,cornice,led,silkTop};
  },[W,D,h,base,real,p.column,M]);
  // 3D pearl bead collar wrapping all 4 column faces at exact MOULDING.BEAD_Y (3.024 m)
  const pearlCollar=useMemo(()=>{
   if(!trims||!real)return null;
   const list:THREE.BufferGeometry[]=[];
   const ox=W/2+.032,oz=D/2+.032;
   pushPearlLine(list,-ox,oz,ox,oz,M.BEAD_Y);
   pushPearlLine(list,-ox,-oz,ox,-oz,M.BEAD_Y);
   pushPearlLine(list,ox,-oz,ox,oz,M.BEAD_Y);
   pushPearlLine(list,-ox,-oz,-ox,oz,M.BEAD_Y);
   return mergeOrNull(list);
  },[trims,real,W,D,M]);
  const prevPearl=useRef(pearlCollar);
  useEffect(()=>{if(prevPearl.current&&prevPearl.current!==pearlCollar)prevPearl.current.dispose();prevPearl.current=pearlCollar;},[pearlCollar]);
  // Dark Zen (dark suite references): one tall sunk panel per face outlined by a fine bead, a stepped plinth,
  // and a capital of frieze, small dentils and a stepped cornice in the same charcoal timber.
  const zen=useMemo(()=>{
   if((p.column!=='shoji'&&p.column!=='noir')||(!real&&h<2))return null;
   const wood:Piece[]=[ring(W,D,.135,.018,.018),ring(W,D,.155,.01,.008)],dark:Piece[]=[ring(W,D,.065,.13,.012)],cornice:Piece[]=[];
   const top=real?h-.3:h-.08,y0=.26,ym=(y0+top)/2,ph=top-y0;
   wood.push(...onFaces(W,D,(len,put)=>{const a=len-.12;if(a<.1)return [];return [
    put(0,top,0,a,.018,.012),put(0,y0,0,a,.018,.012),put(-a/2+.009,ym,0,.018,ph,.012),put(a/2-.009,ym,0,.018,ph,.012),
    put(0,top-.03,0,a-.07,.006,.004),put(0,y0+.03,0,a-.07,.006,.004),put(-a/2+.035,ym,0,.006,ph-.06,.004),put(a/2-.035,ym,0,.006,ph-.06,.004)];}));
   if(real){
    wood.push(ring(W,D,h-.24,.1,.01),ring(W,D,h-.183,.014,.02),ring(W,D,h-.135,.02,.05));
    wood.push(...onFaces(W,D,(len,put)=>{const out:Piece[]=[],L=len+.02,n=Math.max(2,Math.floor(L/.04)),step=L/n;
     for(let i=0;i<n;i++)out.push(put(-L/2+step*(i+.5),h-.16,.01,.016,.026,.018));return out;}));
    cornice.push(ring(W,D,h-.095,.06,.085),ring(W,D,h-.035,.07,.07));
   }
   return {wood,dark,cornice};
  },[W,D,h,real,p.column]);
  // Lumière: black-and-gold onyx slabs between a stepped champagne-bronze plinth (with a recessed LED
  // uplight) and an ivory cornice; slim bronze angles guard the four arrises.
  const onyx=useMemo(()=>{
   if(p.column!=='onyx'||(!real&&h<2))return null;
   const top=real?h-.22:h,bronze:Piece[]=[ring(W,D,.06,.12,.03),ring(W,D,.13,.02,.018),ring(W,D,top+.012,.024,.02),ring(W,D,top+.04,.008,.012)];
   for(const sx of [-1,1])for(const sz of [-1,1])bronze.push([[sx*(W/2+.002),(.14+top)/2,sz*(D/2+.002)],[.014,top-.14,.014]]);
   const cornice:Piece[]=real?[ring(W,D,h-.16,.035,.006),ring(W,D,h-.11,.07,.03),ring(W,D,h-.04,.08,.055)]:[];
   const led:Piece[]=[ring(W,D,.1435,.007,.005)];
   return {bronze,cornice,led,top};
  },[W,D,h,real,p.column]);
  if(onyx)return <>
   <MBox at={[0,(.14+onyx.top)/2,0]} size={[W,onyx.top-.14,D]} material={luxe.onyxBlack()}/>
   {real&&<MBox at={[0,(onyx.top+h-CAP_GAP)/2,0]} size={[W,h-CAP_GAP-onyx.top,D]} material={kit.paint(p.cornice,.6)}/>}
   <Trim parts={onyx.bronze} material={kit.brass()} castShadow/>
   <Trim parts={onyx.led} material={kit.glow(p.lamp,3)}/>
   {onyx.cornice.length>0&&<Trim parts={onyx.cornice} material={kit.paint(p.cornice,.55)}/>}</>;
  // Cutaway (1.05 m) views: a clean timber-clad section with a dark cut cap, no wallpaper stub.
  if(!real&&h<2)return <><MBox at={[0,h/2,0]} size={[W,h,D]} material={kit.wood(p.wood,.6)}/>
   <MBox at={[0,h-.006,0]} size={[W+.004,.012,D+.004]} material={kit.paint(p.woodDark,.8)} castShadow={false}/></>;
  if(trims){const top=trims.silkTop;return <>
   <MBox at={[0,base/2,0]} size={[W+.02,base,D+.02]} material={kit.wood()}/>
   <MBox at={[0,base,0]} size={[W+.03,.035,D+.03]} material={kit.bead(p.brass)} castShadow={false}/>
   {top>base+.05&&<MBox at={[0,(base+top)/2,0]} size={[W,top-base,D]} material={kit.chinoiserie()}/>}
   {real&&<MBox at={[0,(top+h-CAP_GAP)/2,0]} size={[W,h-CAP_GAP-top,D]} material={kit.wood()}/>}
   {/* Walnut corner stiles frame each silk face like the panelled columns in the heritage suite. */}
   {top>base+.05&&[[-1,-1],[-1,1],[1,-1],[1,1]].map(([sx,sz])=><MBox key={`st${sx}${sz}`} at={[sx*(W/2-.012),(base+top)/2,sz*(D/2-.012)]} size={[.055,top-base,.055]} material={kit.wood()}/>)}
   <Trim parts={trims.wood} material={kit.wood()}/>
   <Trim parts={trims.dark} material={kit.wood(p.woodDark)}/>
   <Trim parts={trims.brass} material={kit.brass()}/>
   {pearlCollar&&<mesh geometry={pearlCollar} material={kit.wood(p.cornice)} receiveShadow/>}
   {trims.cornice.length>0&&<Trim parts={trims.cornice} material={kit.wood(p.cornice)}/>}
   {trims.led.length>0&&<Trim parts={trims.led} material={kit.glow(p.lamp,2.5)}/>}</>;}
  const sconce=h>2.3;
  return <>
   <MBox at={[0,(h-(zen?.cornice.length?CAP_GAP:0))/2,0]} size={[W,h-(zen?.cornice.length?CAP_GAP:0),D]} material={kit.wood(p.wood,.6)}/>
   <MBox at={[0,.06,0]} size={[W+.02,.12,D+.02]} material={kit.wood(p.woodDark)} castShadow={false}/>
   {zen&&<><Trim parts={zen.wood} material={kit.wood(p.wood,.6)}/><Trim parts={zen.dark} material={kit.wood(p.woodDark)}/>
    {zen.cornice.length>0&&<Trim parts={zen.cornice} material={kit.paint(p.cornice,.55)}/>}</>}
   {sconce&&[-1,1].map(s=><group key={'s'+s} position={[0,1.75,s*(D/2+.045)]} rotation={[0,s<0?Math.PI:0,0]}>
    <MBox at={[0,0,-.02]} size={[.2,.66,.05]} material={kit.wood(p.woodDark)} castShadow={false}/>
    <mesh position={[0,0,.008]} material={kit.shoji()}><planeGeometry args={[.16,.6]}/></mesh></group>)}</>;
}
/** Trúc: the free-standing dining columns are clad in uplit bamboo; piers in walls, in the display island or behind
 *  the bar are carved plaster with a dark walnut skirting and a shadow band under the ceiling. */
function TrucColumn({it,h,real}:{it:PlanItem;h:number;real:boolean}){
  const p=PALETTE!,W=it.w+.03,D=it.d+.03;
  if(BAMBOO_COLUMNS.has(it.id)){let seed=7;for(const c of it.id)seed=(seed*31+c.charCodeAt(0))>>>0;return <BambooColumn W={W} D={D} h={h} seed={seed}/>;}
  return <><MBox at={[0,h/2,0]} size={[W,h,D]} material={truc.plaster()}/>
   <MBox at={[0,.06,0]} size={[W+.02,.12,D+.02]} material={kit.wood(p.woodDark)} castShadow={false}/>
   {real&&<MBox at={[0,h-.035,0]} size={[W+.02,.07,D+.02]} material={kit.wood(p.cornice,.6)} castShadow={false}/>}</>;
}
/** 3-Bay Imperial Olive-Moss Quatrefoil Lattice Screen (ref: 05_Theme_Imperial_Indochine_Olive_Gold):
 *  Lower raised-panel olive dado (0..0.94 m) with carved lotus reliefs + upper frosted glass
 *  laminated with TRUE 3D geometric 4-lobe quatrefoil ("hoa thị") latticework + matching MOULDING crown. */
function ScreenReal({it,h}:{it:PlanItem;h:number}){
  const p=PALETTE!,classic=p.column==='chinoiserie',M=MOULDING;
  const full=h>=M.H-.05;
  const frameColor=classic?'#465332':p.wood; // Imperial Olive-Moss for Indochine!
  const latticeColor=classic?'#262e1c':p.woodDark;
  const bays=Math.max(2,Math.round(it.w/.48));
  const bayW=it.w/bays;
  const dadoH=Math.min(h*.45,.94);
  const topY=full?M.FRIEZE_BOT:h-.06;

  const geos=useMemo(()=>{
   const frame:THREE.BufferGeometry[]=[];
   const dark:THREE.BufferGeometry[]=[];
   const lattice:THREE.BufferGeometry[]=[];
   const led:THREE.BufferGeometry[]=[];
   const D=it.d;

   // Continuous skirting & top header rail
   pushBox(dark,0,M.SKIRT_H/2,0,it.w+.01,M.SKIRT_H,D+.024);
   pushBox(frame,0,dadoH,0,it.w,.065,D+.016);
   pushBox(frame,0,topY+.03,0,it.w,.06,D+.016);

   // Vertical stile posts dividing into 3 crisp bays
   for(let i=0;i<=bays;i++){
    const px=-it.w/2+i*bayW;
    const sw=i===0||i===bays?.055:.048;
    const cx=i===0?px+sw/2:i===bays?px-sw/2:px;
    pushBox(frame,cx,topY/2,0,sw,topY,D);
   }

   // Lower solid olive raised-panel dado inside each bay (0.13 -> 0.90 m)
   const py0=M.SKIRT_H+.01,py1=dadoH-.03,ph=py1-py0,pm=(py0+py1)/2;
   for(let i=0;i<bays;i++){
    const cx=-it.w/2+(i+.5)*bayW,pw=bayW-.075;
    if(ph>.15&&pw>.12){
     pushBox(frame,cx,pm,0,pw,ph,D*.78);
     for(const s of [-1,1]){
      const fz=s*(D*.39+.008);
      // Recessed bolection frame + raised center panel
      pushBox(frame,cx,py1-.035,fz,pw-.05,.022,.016);
      pushBox(frame,cx,py0+.035,fz,pw-.05,.022,.016);
      pushBox(frame,cx-(pw-.05)/2+.011,pm,fz,.022,ph-.07,.016);
      pushBox(frame,cx+(pw-.05)/2-.011,pm,fz,.022,ph-.07,.016);
      pushBox(dark,cx,pm,fz+.004*s,pw-.11,ph-.13,.012);
     }
    }
   }

   // Upper 3D geometric quatrefoil ("hoa thị 4 cánh") latticework inside each bay!
   const gBot=dadoH+.035,gTop=topY-.005,gH=gTop-gBot;
   if(gH>.35){
    const rows=Math.max(2,Math.round(gH/.32));
    const cellH=gH/rows;
    const lobeProtoRaw=new THREE.TorusGeometry(.052,.0085,6,14);
    const lobeProto=lobeProtoRaw.index?lobeProtoRaw.toNonIndexed():lobeProtoRaw;
    if(lobeProto!==lobeProtoRaw)lobeProtoRaw.dispose();

    for(let i=0;i<bays;i++){
     const cx=-it.w/2+(i+.5)*bayW,gw=bayW-.065;
     // Slender center vertical & horizontal mullions per bay
     pushBox(lattice,cx,(gBot+gTop)/2,0,.014,gH,.024);
     for(let r=0;r<=rows;r++){
      const ry=gBot+r*cellH;
      if(r>0&&r<rows)pushBox(lattice,cx,ry,0,gw,.014,.024);
      if(r<rows){
       const cy=ry+cellH*.5;
       // 4-lobe quatrefoil rosette centered in each cell!
       for(const [dx,dy] of [[0,.048],[0,-.048],[.048,0],[-.048,0]] as const){
        const g=lobeProto.clone();
        g.translate(cx+dx,cy+dy,0);
        lattice.push(g);
       }
      }
     }
    }
    lobeProto.dispose();
   }

   // Top crown header aligned seamlessly to MOULDING datum (frieze + 3D pearl bead + crown + 2700K LED cove!)
   if(full){
    const fMid=(M.FRIEZE_BOT+M.FRIEZE_TOP)/2,fH=M.FRIEZE_TOP-M.FRIEZE_BOT;
    pushBox(frame,0,fMid,0,it.w+.01,fH,D+.02);
    pushBox(frame,0,M.CROWN_LOW_Y,0,it.w+.02,.048,D+.085);
    pushBox(frame,0,M.CROWN_HIGH_Y,0,it.w+.03,.056,D+.145);
    for(const s of [-1,1]){
     if(classic)pushPearlLine(frame,-it.w/2+.02,s*(D/2+.032),it.w/2-.02,s*(D/2+.032),M.BEAD_Y);
     pushBox(led,0,M.COVE_LED_Y,s*(D/2+.062),it.w+.01,.014,.024);
    }
   }

   return {
    frame:mergeOrNull(frame),
    dark:mergeOrNull(dark),
    lattice:mergeOrNull(lattice),
    led:mergeOrNull(led),
   };
  },[it.w,it.d,h,full,classic,bays,bayW,dadoH,topY,M]);
  const prevGeos=useRef(geos);
  useEffect(()=>{if(prevGeos.current&&prevGeos.current!==geos){prevGeos.current.frame?.dispose();prevGeos.current.dark?.dispose();prevGeos.current.lattice?.dispose();prevGeos.current.led?.dispose();}prevGeos.current=geos;},[geos]);

  const gBot=dadoH+.035,gTop=topY-.005,gH=Math.max(.05,gTop-gBot);
  return <>
   {geos.frame&&<mesh geometry={geos.frame} material={kit.wood(frameColor,.48)} castShadow receiveShadow/>}
   {geos.dark&&<mesh geometry={geos.dark} material={kit.wood(latticeColor,.45)} receiveShadow/>}
   {geos.lattice&&<mesh geometry={geos.lattice} material={kit.wood(latticeColor,.38)} castShadow/>}
   {geos.led&&<mesh geometry={geos.led} material={kit.glow(p.lamp,2.5)}/>}
   {/* Carved lotus relief ornaments centered on both faces of the 3 olive dado panels! */}
   {classic&&dadoH>.65&&Array.from({length:bays},(_,i)=>{
    const cx=-it.w/2+(i+.5)*bayW;
    return <group key={'lt'+i}>
     <CarvedLotusMedallion position={[cx,.54,it.d*.41]} rotY={0} scale={.58} color={frameColor}/>
     <CarvedLotusMedallion position={[cx,.54,-it.d*.41]} rotY={Math.PI} scale={.58} color={frameColor}/>
    </group>;
   })}
   {/* Translucent laminated glass planes enclosing the 3D quatrefoil lattice */}
   {[-1,1].map(s=><mesh key={'g'+s} position={[0,gBot+gH/2,s*(it.d/2-.018)]} material={kit.glass('#eef2ea',.24)}>
    <planeGeometry args={[it.w-.08,gH]}/>
   </mesh>)}
  </>;
}
function Cylinder({at=[0,0,0],radius=.1,depth=.04,color=dark,rotation=[0,0,0]}:{at?:[number,number,number],radius?:number,depth?:number,color?:string,rotation?:[number,number,number]}){
  return <mesh position={at} rotation={rotation} castShadow><cylinderGeometry args={[radius,radius,depth,16]}/><meshStandardMaterial color={color} metalness={.58} roughness={.28}/></mesh>
}
function CounterFrame({it,solid=true}:{it:PlanItem,solid?:boolean}){
  return <>
    {solid?<><Box at={[0,it.h/2,0]} size={[it.w*.96,it.h*.94,it.d*.93]} color={steel}/><Box at={[0,it.h*.5,it.d*.472]} size={[it.w*.94,it.h*.73,.022]} color={dark}/></>:<>
      {[-1,1].map(sx=>[-1,1].map(sz=><Box key={`${sx}${sz}`} at={[sx*(it.w/2-.045),it.h*.43,sz*(it.d/2-.05)]} size={[.035,it.h*.82,.035]} color={edge}/>))}
      <Box at={[0,it.h*.27,0]} size={[it.w*.95,.025,it.d*.9]} color={steel}/>
    </>}
    <RoundedBox args={[it.w,.055,it.d]} radius={.02} smoothness={1} position={[0,it.h-.0275,0]} castShadow receiveShadow><meshStandardMaterial color={edge} metalness={.5} roughness={.26}/></RoundedBox>
  </>
}
function HingedDoor({position,open,children}:{position:[number,number,number];open:boolean;children:React.ReactNode}){
  const pivot=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(pivot.current)pivot.current.rotation.y=THREE.MathUtils.damp(pivot.current.rotation.y,open?-1.35:0,7,dt)});
  return <group userData={{batchSkip:true,componentId:'door'}} ref={pivot} position={position}>{children}</group>;
}
function Chiller({it,open}:{it:PlanItem,open:boolean}){
  const doors=it.catalogKey==='chiller_2_door'?2:1;
  const drawers=it.catalogKey==='counter_chiller_1d2dr';
  const h=it.h, doorW=(drawers?it.w*.52:it.w/doors)*.93;
  return <>
    <Box at={[0,h/2,-it.d/2+.025]} size={[it.w,h,.05]} color={steel}/>
    {[-1,1].map(side=><Box key={side} at={[side*(it.w/2-.025),h/2,0]} size={[.05,h,it.d]} color={steel}/>)}
    <Box at={[0,h-.025,0]} size={[it.w,.05,it.d]} color={edge}/>
    <Box at={[0,h*.16,0]} size={[it.w,.06,it.d]} color={edge}/>
    {[.38,.62].map(level=><Box key={level} at={[0,h*level,0]} size={[it.w*.91,.018,it.d*.85]} color={edge}/>)}
    <Box at={[0,h*.13,it.d*.477]} size={[it.w*.9,.13,.024]} color={dark}/>
    {Array.from({length:doors},(_,i)=>{
      const x=-it.w/2+doorW/2+.02+i*it.w/doors;
      return <HingedDoor key={i} position={[x-doorW/2,h*.52,it.d*.49]} open={open}>
        <Box at={[doorW/2,0,0]} size={[doorW,h*.7,.045]} color={i===0?steel:'#718f92'}/>
        <Box component="handle" at={[doorW-.035,0,.032]} size={[.026,h*.49,.032]} color={edge}/>
        <Box at={[doorW/2,h*.28,.031]} size={[doorW*.65,.018,.014]} color={dark}/>
      </HingedDoor>
    })}
    {[0,1,2,3,4].map(i=><Box key={i} at={[-it.w*.32+i*it.w*.16,h*.13,it.d*.493]} size={[.018,.075,.013]} color={dark}/>)}
    {it.catalogKey==='counter_chiller_1d2dr'&&<group userData={{batchSkip:true}} position={[0,0,body(it.id)?.states.drawerOpen?.28:0]}><Box at={[it.w*.27,h*.5,it.d*.51]} size={[it.w*.38,h*.2,.025]} color={steel}/><Box at={[it.w*.27,h*.29,it.d*.51]} size={[it.w*.38,h*.2,.025]} color={steel}/></group>}
  </>
}
function Faucet({it,rinse=false}:{it:PlanItem;rinse?:boolean}){
 const path=useMemo(()=>new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(0,.25,0),new THREE.Vector3(0,.31,.07),new THREE.Vector3(0,.28,.17),new THREE.Vector3(0,.20,.18)]),[]);
 return <group position={[0,it.h,-it.d*.35]}><mesh castShadow><tubeGeometry args={[path,12,.012,6,false]}/><meshStandardMaterial color={edge} metalness={.8} roughness={.23}/></mesh><Cylinder radius={.028} depth={.025} color={edge}/><Box at={[.07,.04,0]} size={[.08,.015,.025]} color={edge}/>{rinse&&<><Cylinder at={[0,.39,0]} radius={.016} depth={.55} color={edge}/><Box at={[0,.64,.1]} size={[.025,.025,.22]} color={edge}/><Cylinder at={[0,.55,.2]} radius={.028} depth={.16} color={dark}/></>}</group>;
}
function Sink({it}:{it:PlanItem}){
 const double=it.catalogKey==='prep_sink_double',count=double?2:1,bw=it.w/count*.72,bd=it.d*.60;
 return <>
  {[-1,1].map(x=>[-1,1].map(z=><Box key={x+':'+z} at={[x*(it.w/2-.035),it.h*.46,z*(it.d/2-.04)]} size={[.032,it.h*.9,.032]} color={steel}/>))}
  <Box at={[0,it.h*.22,0]} size={[it.w*.92,.025,it.d*.87]} color={steel}/>
  <Box at={[0,it.h-.025,-it.d*.43]} size={[it.w,.05,it.d*.14]} color={edge}/><Box at={[0,it.h-.025,it.d*.43]} size={[it.w,.05,it.d*.14]} color={edge}/>
  {[-1,1].map(x=><Box key={x} at={[x*(it.w/2-(it.w/count-bw)/4),it.h-.025,0]} size={[(it.w/count-bw)/2,.05,it.d]} color={edge}/>)}
  {double&&<Box at={[0,it.h-.025,0]} size={[(it.w/count-bw),.05,it.d]} color={edge}/>}
  {Array.from({length:count},(_,i)=><group key={i} position={[(i-(count-1)/2)*it.w/count,it.h,0]}>
   <Box at={[0,-.17,0]} size={[bw,.015,bd]} color={steel}/>
   {[-1,1].map(x=><Box key={x} at={[x*bw/2,-.085,0]} size={[.012,.17,bd]} color={edge}/>)}
   {[-1,1].map(z=><Box key={z} at={[0,-.085,z*bd/2]} size={[bw,.17,.012]} color={edge}/>)}
   <Cylinder at={[0,-.159,0]} radius={.027} depth={.004} color={dark}/>
  </group>)}
  <Box at={[0,it.h+.06,-it.d/2+.012]} size={[it.w,.12,.024]} color={steel}/>
  <Faucet it={it} rinse={it.catalogKey==='prerinse_sink'}/>
 </>;
}
function Cooktop({it}:{it:PlanItem}){
  const isWok=it.catalogKey==='induction_wok',isFryer=it.catalogKey==='electric_fryer_single',isFrytop=it.catalogKey==='induction_frytop_oven';
  return <><CounterFrame it={it}/><Box at={[0,it.h+.037,0]} size={[it.w*.91,.02,it.d*.84]} color={dark}/>
    {isFryer?<><Box at={[0,it.h+.055,0]} size={[it.w*.58,.018,it.d*.6]} color={'#c5bcb0'}/><Box at={[0,it.h+.069,0]} size={[it.w*.48,.012,it.d*.5]} color={'#393836'}/><Box at={[0,it.h+.11,-it.d*.3]} size={[it.w*.9,.19,.035]} color={steel}/></>:
      isFrytop?<><Box at={[0,it.h+.056,0]} size={[it.w*.72,.02,it.d*.55]} color={'#596468'}/><Box at={[0,it.h*.48,it.d*.48]} size={[it.w*.7,it.h*.35,.02]} color={dark}/></>:
      isWok?<><Cylinder at={[0,it.h+.055,0]} radius={Math.min(it.w,it.d)*.29} depth={.012} color={'#151b1c'}/><Cylinder at={[0,it.h+.065,0]} radius={Math.min(it.w,it.d)*.19} depth={.014} color={'#5a6465'}/></>:
      [-1,1].map(x=>[-1,1].map(z=><group key={`${x}${z}`} position={[x*it.w*.22,it.h+.055,z*it.d*.21]}><Cylinder radius={.115} depth={.006} color={'#343d40'}/><Cylinder at={[0,.005,0]} radius={.075} depth={.007} color={'#949ea0'}/></group>))}
    {[-1,0,1].map(i=><Cylinder key={i} at={[i*it.w*.22,it.h*.74,it.d*.49]} radius={.024} depth={.025} color={warm} rotation={[Math.PI/2,0,0]}/>)}
  </>
}
function Hood({it}:{it:PlanItem}){
  return <><Box at={[0,.2,0]} size={[it.w,it.h*.55,it.d]} color={'#859d9f'}/><Box at={[0,.02,0]} size={[it.w*.96,.09,it.d*.95]} color={dark}/><Box at={[0,.38,0]} size={[it.w*.43,.36,it.d*.43]} color={steel}/>
    {[-1,1].map(s=><Box key={s} at={[s*it.w*.43,.21,it.d*.48]} size={[.035,.25,.025]} color={edge}/>)}
  </>
}
/** Half-round flute, 45 mm wide, flat side on the carcass; UVs in metres for the veneer. */
const reeds=new Map<number,THREE.BufferGeometry>();
function REED(h:number){let g=reeds.get(h);if(!g){g=new THREE.CylinderGeometry(.0225,.0225,h,14,1,false,-Math.PI/2,Math.PI);kit.metricUV(g);reeds.set(h,g);}return g;}
function PassCounter({it}:{it:PlanItem}){
  if(PALETTE){
   // Realistic pass: timber-clad guest face with brass band and LED lip, veined stone top.
   const p=PALETTE,n=Math.round(it.w/.07);
   return <><MBox at={[0,(it.h-.05)/2,0]} size={[it.w,it.h-.05,it.d*.9]} material={kit.wood(p.woodDark)}/>
    {/* Reeded front: half-round timber flutes catch light and shade like the real joinery. */}
    {Array.from({length:n},(_,i)=><mesh key={i} position={[-it.w/2+.035+i*(it.w-.07)/(n-1),(it.h-.05)/2,it.d*.45]} geometry={REED(it.h-.12)} material={kit.wood()} receiveShadow/>)}
    <MBox at={[0,.2,it.d*.45+.03]} size={[it.w,.02,.012]} material={kit.brass()} castShadow={false}/>
    <MBox at={[0,it.h-.07,it.d*.45+.02]} size={[it.w-.1,.012,.02]} material={kit.glow(p.lamp,2.6)} castShadow={false}/>
    <MBox at={[0,it.h-.02,.01]} size={[it.w+.04,.045,it.d+.06]} material={kit.stone()}/></>;
  }
  return <><CounterFrame it={it} solid={false}/><Box at={[0,it.h+.03,0]} size={[it.w,.04,it.d]} color={'#a6aaa2'} metalness={.08}/><Box at={[0,it.h+.06,it.d*.42]} size={[it.w,.035,.035]} color={warm}/></>
}
function Drain({it}:{it:PlanItem}){
  return <><Box at={[0,.009,0]} size={[it.w,.016,it.d]} color={steel}/>{[-1,0,1].map(i=><Box key={i} at={[i*it.w*.22,.02,0]} size={[.008,.006,it.d*.75]} color={dark}/>)}</>
}
function Wall({it}:{it:PlanItem}){
  const wallMode=useWallMode(),mode=wallMode==='plan'?'top':'other';
  // Cutaway height matches the perimeter walls so rooms read clearly in overview.
  const h=wallMode==='plan'?.18:wallMode==='cut'?Math.min(it.h,it.catalogKey==='column_square'?1.25:1.05):it.h;
  // Realistic floor at full height: the wall meets the ceiling under a crown cornice instead of a cap.
  const real=REALISTIC&&wallMode==='full'&&h>=CEILING_HEIGHT-.01;
  const [sx,sy]=contract(it.x,it.y),kitchen=plainArea(sx,sy);
  const column=it.catalogKey==='column_square';
  const body=column?'#d9d2c4':kitchen?'#e4e8e5':'#ece5d6',cap=kitchen?'#a9b1ae':'#b7a68a';
  if(PALETTE){
   // Columns inside the washrooms take the washroom stone.
   if(column&&sx<5.35&&sy>11.7)return <><MBox at={[0,h/2,0]} size={[it.w+.02,h,it.d+.02]} material={kit.stone(PALETTE.wcStone[0],PALETTE.wcStone[1],.2,1.2)}/>
    <MBox at={[0,.06,0]} size={[it.w+.04,.12,it.d+.04]} material={kit.stone(PALETTE.wcBorder[0],PALETTE.wcBorder[1],.2,.6)} castShadow={false}/></>;
   if(column&&!kitchen)return PALETTE.column==='bamboo'?<TrucColumn it={it} h={h} real={real}/>:<ColumnReal it={it} h={h} real={real}/>;
   // Trúc: a kitchen column on the open edge of the kitchen is seen from the dining room, so it is carved plaster too.
   if(column&&PALETTE.column==='bamboo'&&(sx+it.w/2>13.9||sy+it.d/2>6))return <TrucColumn it={it} h={h} real={real}/>;
   // Basement yard: hazard-striped column bases (vehicles), bumper-height dado elsewhere in the basement.
   if(column&&IS_BASEMENT&&yardAt(sx,sy))return <><MBox at={[0,h/2,0]} size={[it.w,h,it.d]} material={wallPaint()}/>
    <MBox at={[0,Math.min(h,1.2)/2,0]} size={[it.w+.012,Math.min(h,1.2),it.d+.012]} material={hazard()} castShadow={false}/></>;
   // Kitchen columns: washable paint with stainless corner guards, no decorative cladding.
   if(column)return <><MBox at={[0,h/2,0]} size={[it.w,h,it.d]} material={IS_BASEMENT?wallPaint():kit.paint('#e4e8e5',.6)}/>
    {[-1,1].flatMap(sx=>[-1,1].map(sz=><MBox key={sx+'_'+sz} at={[sx*(it.w/2-.012),Math.min(h,1.5)/2,sz*(it.d/2-.012)]} size={[.03,Math.min(h,1.5),.03]} material={kit.paint('#b9c1c0',.25)} castShadow={false}/>))}
    {real&&<MBox at={[0,h-.037,0]} size={[it.w+.02,.08,it.d+.02]} material={kit.paint('#f3ede0',.8)} castShadow={false}/>}</>;
   if(it.style==='screen')return <ScreenReal it={it} h={h}/>;
   if(it.style!=='movable')return <WallReal it={it} h={h} real={real} kitchen={kitchen}/>;
  }
  if(it.style==='screen'){
   // CNC timber screen ("bông hoa sự sống") laminated in glass: frame, diamond lattice, glass skin.
   const n=Math.max(3,Math.round(it.w/.18)),cell=it.w/n,rows=Math.max(2,Math.round(h/.18));
   return <>{[-1,1].map(s=><Box key={'p'+s} at={[s*(it.w/2-.03),h/2,0]} size={[.06,h,it.d]} color={'#8a6440'} metalness={0} roughness={.6}/>)}
    <Box at={[0,h-.03,0]} size={[it.w,.06,it.d]} color={'#8a6440'} metalness={0} roughness={.6}/><Box at={[0,.03,0]} size={[it.w,.06,it.d]} color={'#6d4f33'} metalness={0} roughness={.6}/>
    {Array.from({length:n*rows},(_,i)=>{const cx=-it.w/2+cell*((i%n)+.5),cy=.06+(h-.12)*((Math.floor(i/n))+.5)/rows;return <Box key={i} at={[cx,cy,0]} size={[cell*.62,cell*.62,.025]} color={'#a87e52'} metalness={0} roughness={.6} castShadow={false}/>;})}
    {[-1,1].map(s=><Box key={'g'+s} at={[0,h/2,s*(it.d/2-.004)]} size={[it.w-.1,h-.1,.006]} color={'#cfe3e0'} metalness={.1} roughness={.05} castShadow={false}/>)}</>;
  }
  if(it.style==='movable'){
   // Folding acoustic partition: framed panels on a ceiling track, shadow joints between leaves.
   const n=Math.max(2,Math.round(it.w/1.0)),pw=it.w/n;
   return <>{Array.from({length:n},(_,i)=><group key={i} position={[-it.w/2+pw*(i+.5),0,0]}>
     <Box at={[0,h/2,0]} size={[pw-.02,h,it.d*.8]} color={'#a8865c'} metalness={0} roughness={.7}/>
     {[-1,1].map(f=><Box key={f} at={[0,h/2,f*it.d*.41]} size={[pw-.11,h-.1,.006]} color={'#ddd4c2'} metalness={0} roughness={.95} castShadow={false}/>)}
    </group>)}
    <Box at={[0,h+.02,0]} size={[it.w,.04,it.d*.9]} color={'#8d969a'} metalness={.5} roughness={.4}/></>;
  }
  return <><Box at={[0,h/2,0]} size={[it.w,h,it.d]} color={body} metalness={0} roughness={.85}/>
   {kitchen&&!column&&mode!=='top'&&[-1,1].map(s=><Box key={s} at={[0,Math.min(h,1.5)/2+.12,s*(it.d/2+.004)]} size={[it.w,Math.min(h,1.5)-.12,.008]} color={'#f4f6f3'} metalness={.05} roughness={.25} castShadow={false}/>)}
   {[-1,1].map(s=><Box key={'p'+s} at={[0,.06,s*(it.d/2+.006)]} size={[it.w,.12,.012]} color={kitchen?'#59625f':'#4a4136'} castShadow={false}/>)}
   {real?<><Box at={[0,h-.042,0]} size={[it.w+.01,.09,it.d+.08]} color={'#f3ede0'} metalness={0} roughness={.8} castShadow={false}/><Box at={[0,h-.11,0]} size={[it.w+.005,.04,it.d+.05]} color={'#e6dcc8'} metalness={0} roughness={.8} castShadow={false}/></>
   :<Box at={[0,h+.015,0]} size={[it.w+.01,.03,it.d+.02]} color={cap} metalness={.15} roughness={.5}/>}</>
}
/** Realistic floor: wall closing the opening above a door head up to the ceiling,
 *  carrying the EXACT matching MOULDING frieze, wooden AC louver grille, 3D pearl bead, crown & 2700K LED cove! */
function Lintel({it}:{it:PlanItem}){
  const [sx,sy]=contract(it.x,it.y),kitchen=plainArea(sx,sy),h=CEILING_HEIGHT-DOOR_HEAD-.03;
  const p=PALETTE,classic=!!p&&panelled(p.column)&&!kitchen;
  const crown=useMemo(()=>{
   if(!classic)return null;
   return buildWallMouldingGeos(it.w+.10,.15,CEILING_HEIGHT,{
    faces:[-1,1],
    panels:false,
    acGrille:it.w>=1.0,
    crown:true,
    skirting:false,
   });
  },[classic,it.w]);
  const prevCrown=useRef(crown);
  useEffect(()=>{if(prevCrown.current&&prevCrown.current!==crown)disposeMouldingGeos(prevCrown.current);prevCrown.current=crown;},[crown]);

  if(p&&!kitchen)return <>
   <MBox at={[0,DOOR_HEAD+.03+h/2,0]} size={[it.w+.08,h,.146]} material={classic?grasscloth(p.wall):p.column==='bamboo'?truc.plaster():kit.paint(p.wall)}/>
   {/* Stepped over-door cornice hood matching reference suite entry doors! */}
   <MBox at={[0,DOOR_HEAD+.04,0]} size={[it.w+.22,.052,.21]} material={kit.wood(p.woodDark)} castShadow={false}/>
   <MBox at={[0,DOOR_HEAD+.082,0]} size={[it.w+.28,.038,.25]} material={kit.wood(p.cornice)} castShadow={false}/>
   {crown?<>
    {crown.wood&&<mesh geometry={crown.wood} material={kit.wood(p.cornice)} receiveShadow/>}
    {crown.dark&&<mesh geometry={crown.dark} material={kit.wood(p.woodDark)} receiveShadow/>}
    {crown.brass&&<mesh geometry={crown.brass} material={kit.brass()}/>}
    {crown.led&&<mesh geometry={crown.led} material={kit.glow(p.lamp,2.5)}/>}
   </>
   :<MBox at={[0,CEILING_HEIGHT-.042,0]} size={[it.w+.09,.09,.23]} material={kit.paint(p.cornice,.55)} castShadow={false}/>}
  </>;
  return <><Box at={[0,DOOR_HEAD+.03+h/2,0]} size={[it.w+.08,h,.146]} color={kitchen?'#e4e8e5':'#ece5d6'} metalness={0} roughness={.85}/>
   <Box at={[0,CEILING_HEIGHT-.042,0]} size={[it.w+.09,.09,.23]} color={'#f3ede0'} metalness={0} roughness={.8} castShadow={false}/></>;
}
function Generic({it}:{it:PlanItem}){
  return <><CounterFrame it={it} solid={!['neutral_table','soiled_dish_table'].includes(it.catalogKey)}/><Box at={[0,it.h*.5,it.d*.49]} size={[it.w*.8,it.h*.53,.017]} color={dark}/></>
}
const FOH_DOOR_GLB={
 sliding:'/assets/furniture/door_sliding_leaf_indochine.glb',
 single:'/assets/furniture/door_single_leaf_indochine.glb',
};
function FohDoorLeafGlb({kind,scale,position=[0,0,0],rotY=0}:{kind:'sliding'|'single';scale:[number,number,number];position?:[number,number,number];rotY?:number}){
 const gltf=useGLTF(FOH_DOOR_GLB[kind]);
 const model=useMemo(()=>{
  prepFohGlb(gltf.scene);
  const c=gltf.scene.clone(true);
  c.traverse(m=>{if(m instanceof THREE.Mesh){m.castShadow=m.userData.noShadow?false:true;m.receiveShadow=true;m.userData.sharedGeometry=true;}});
  return c;
 },[gltf]);
 return <primitive object={model} position={position} rotation={[0,rotY,0]} scale={scale}/>;
}
/** Open leaves stop just short of 90° (a door stop), so they never lie in the plane of the wall beside them. */
const OPEN_ANGLE=Math.PI*.48;
function PassageLeaf({x,w,h,open,side,cut,swing,fancy}:{x:number;w:number;h:number;open:boolean;side:number;cut:boolean;swing:number;fancy?:boolean}){
 const pivot=useRef<THREE.Group>(null);
 useFrame((_,dt)=>{if(pivot.current)pivot.current.rotation.y=THREE.MathUtils.damp(pivot.current.rotation.y,open?-side*swing*OPEN_ANGLE:0,9,dt);});
 // Swing arc drawn on the floor like the CAD symbol, so cutaway views read as a plan rather than loose slabs.
 const phi=-side*swing*OPEN_ANGLE,theta0=side>0?0:Math.PI,start=Math.min(theta0,theta0+phi);
 return <>
  {cut&&<mesh position={[x,.014,0]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}><ringGeometry args={[w-.03,w,28,1,start,Math.abs(phi)]}/><meshBasicMaterial color={'#b98d58'} transparent opacity={.55} depthWrite={false}/></mesh>}
  <group userData={{batchSkip:true,componentId:'door'}} ref={pivot} position={[x,0,0]} rotation={[0,open?-side*swing*OPEN_ANGLE:0,0]}>
   {fancy?<Suspense fallback={null}><FohDoorLeafGlb kind='single' position={[side*w/2,0,0]} rotY={side>0?0:Math.PI} scale={[(w-.018)/.85,h/2.2,1]}/></Suspense>
   :<>
    <Box at={[side*w/2,h/2,0]} size={[w-.025,h-.02,.04]} color={'#d2b48a'} metalness={.02} roughness={.62}/>
    <Box at={[side*(w-.016),h/2,0]} size={[.012,h-.02,.044]} color={'#a3804f'} metalness={.02} roughness={.6}/>
    {!cut&&<><Box at={[side*w/2,1.45,.022]} size={[w*.5,.9,.006]} color={'#c4a57a'} metalness={.02} roughness={.6}/><Box at={[side*w/2,.55,.022]} size={[w*.5,.62,.006]} color={'#c4a57a'} metalness={.02} roughness={.6}/></>}
    <Box at={[side*(w-.09),cut?Math.min(h*.8,.98):.98,.045]} size={[.13,.018,.022]} color={'#b99a58'} metalness={.6}/>
    <Box at={[side*(w-.09),cut?Math.min(h*.8,.98):.98,-.045]} size={[.13,.018,.022]} color={'#b99a58'} metalness={.6}/>
   </>}
  </group>
 </>;
}
function SlidingLeaf({x,w,h,open,dir,z,fancy}:{x:number;w:number;h:number;open:boolean;dir:number;z:number;fancy?:boolean}){
 // Sliding timber leaf: moves along the wall line instead of swinging; FOH realistic themes get Indochine glass & brass lattice GLB.
 const g=useRef<THREE.Group>(null);
 useFrame((_,dt)=>{if(g.current)g.current.position.x=THREE.MathUtils.damp(g.current.position.x,x+(open?dir*w*.92:0),7,dt);});
 return <group ref={g} position={[x,0,z]} userData={{batchSkip:true,componentId:'door'}}>
  {fancy?<Suspense fallback={null}><FohDoorLeafGlb kind='sliding' rotY={dir<0?0:Math.PI} scale={[(w-.012)/1.05,h/2.2,1]}/></Suspense>
  :<>
   <Box at={[0,h/2,0]} size={[w-.02,h-.02,.045]} color={'#b78a58'} metalness={.02} roughness={.6}/>
   {Array.from({length:Math.max(2,Math.round(w/.12))},(_,i)=><Box key={i} at={[-w/2+.06+i*(w-.12)/(Math.max(2,Math.round(w/.12))-1),h/2,.026]} size={[.02,h-.14,.008]} color={'#8f6a40'} metalness={0} roughness={.6} castShadow={false}/>)}
   {[-1,1].map(s=><Box key={s} at={[-dir*(w/2-.085),Math.min(h*.8,1.05),s*.028]} size={[.026,.36,.012]} color={'#b99a58'} metalness={.72} roughness={.26}/>)}
  </>}
 </group>;
}
useGLTF.preload(FOH_DOOR_GLB.sliding);
useGLTF.preload(FOH_DOOR_GLB.single);
function DoorArchitrave({w,h}:{w:number;h:number}){
 // 3-step moulded dark walnut casing + skirting-height plinth blocks matching reference suite entry doors!
 const p=PALETTE!;
 return <group>
  {[-1,1].map(side=><group key={side}>
   <MBox at={[side*(w/2+.052),h/2,0]} size={[.095,h,.18]} material={kit.wood(p.woodDark)} castShadow={false}/>
   <MBox at={[side*(w/2+.095),h/2,0]} size={[.024,h,.205]} material={kit.wood(p.cornice)} castShadow={false}/>
   <MBox at={[side*(w/2+.058),MOULDING.SKIRT_H/2+.006,0]} size={[.115,MOULDING.SKIRT_H+.012,.215]} material={kit.wood(p.woodDark)} castShadow={false}/>
  </group>)}
 </group>;
}
function PassageDoor({it,open}:{it:PlanItem;open:boolean}){
 // Cutaway door height follows the cut walls (1.05 m overview, 0.16 m plan) so openings read flush.
 const wallMode=useWallMode(),cut=wallMode!=='full',h=wallMode==='plan'?.16:wallMode==='cut'?1.02:2.2;
 if(it.style==='main_glazed')return <MainGlazedDoor it={it} open={open}/>;
 const double=it.catalogKey==='door_double';
 const [sx,sy]=contract(it.x,it.y),kitchen=plainArea(sx,sy);
 const fancyArch=!!PALETTE&&!cut&&!kitchen;
 if(it.style==='sliding'){
  // Leaves part from the centre and stack beside the opening; a slim floor track marks it.
  return <>{fancyArch?<DoorArchitrave w={it.w} h={h}/>:[-1,1].map(side=><Box key={side} at={[side*(it.w/2+.018),h/2,0]} size={[.045,h,.13]} color={'#826340'} metalness={.1}/>)}
   {!(REALISTIC&&cut)&&<Box at={[0,h+(cut?.012:0),0]} size={[it.w+.08,cut?.024:.06,.14]} color={'#826340'}/>}
   <Box at={[0,.006,0]} size={[it.w,.012,.05]} color={fancyArch?'#b99a58':'#8d969a'} metalness={.65} roughness={.32} castShadow={false}/>
   {double?<><SlidingLeaf x={-it.w/4} w={it.w/2} h={h} open={open} dir={-1} z={.03} fancy={fancyArch}/><SlidingLeaf x={it.w/4} w={it.w/2} h={h} open={open} dir={1} z={-.03} fancy={fancyArch}/></>:<SlidingLeaf x={0} w={it.w} h={h} open={open} dir={1} z={.03} fancy={fancyArch}/>}</>;
 }
 return <>
  {fancyArch?<DoorArchitrave w={it.w} h={h}/>:[-1,1].map(side=><Box key={side} at={[side*(it.w/2+.018),h/2,0]} size={[.045,h,.13]} color={'#826340'} metalness={.1}/>)}
  {!(REALISTIC&&cut)&&<Box at={[0,h+(cut?.012:0),0]} size={[it.w+.08,cut?.024:.06,.14]} color={'#826340'}/>}
  <PassageLeaf x={-it.w/2} w={double?it.w/2:it.w} h={h} side={1} open={open} cut={cut} swing={doorSwing(it)} fancy={fancyArch}/>
  {double&&<PassageLeaf x={it.w/2} w={it.w/2} h={h} side={-1} open={open} cut={cut} swing={doorSwing(it)} fancy={fancyArch}/>}
 </>;
}
function Vent({it,y}:{it:PlanItem;y:number}){return <>{Array.from({length:7},(_,i)=><Box key={i} at={[-it.w*.34+i*it.w*.113,y,it.d*.495]} size={[it.w*.065,.055,.009]} color={dark}/>)}</>;}
function Panel({it,y}:{it:PlanItem;y:number}){return <><Box at={[-it.w*.18,y,it.d*.501]} size={[it.w*.30,.075,.018]} color={dark}/><Box at={[-it.w*.18,y,it.d*.512]} size={[it.w*.21,.026,.006]} color={'#8da990'}/><Cylinder at={[it.w*.23,y,it.d*.51]} radius={.022} depth={.025} color={dark} rotation={[Math.PI/2,0,0]}/></>;}
function Appliance({it,open}:{it:PlanItem;open:boolean}){
 const hood=it.catalogKey==='dishwasher_hood_type',ice=it.catalogKey==='ice_maker_bin',oven=it.catalogKey==='combi_oven_compact';
 return <>
  {[-1,1].map(x=>[-1,1].map(z=><Cylinder key={x+':'+z} at={[x*it.w*.39,.065,z*it.d*.37]} radius={.025} depth={.13} color={dark}/>))}
  <Box at={[0,it.h*.50,-it.d*.46]} size={[it.w*.96,it.h*.94,.06]} color={steel}/>
  {[-1,1].map(x=><Box key={x} at={[x*it.w*.475,it.h*.5,0]} size={[.035,it.h*.94,it.d*.94]} color={steel}/>)}
  <Box at={[0,it.h-.02,0]} size={[it.w,.04,it.d]} color={edge}/>
  {hood?<>
   <Box at={[0,it.h*.25,0]} size={[it.w*.95,it.h*.38,it.d*.94]} color={steel}/>
   <Box at={[0,it.h*.49,0]} size={[it.w*.86,.035,it.d*.84]} color={edge}/>
   <group userData={{batchSkip:true}} position={[0,open?.45:0,0]}><Box at={[0,it.h*.77,it.d*.455]} size={[it.w*.87,it.h*.43,.035]} color={steel}/></group>
   {[-1,1].map(x=><Box key={x} at={[x*it.w*.47,it.h*.7,it.d*.25]} size={[.022,.42,.025]} color={dark}/>)}
   <Box at={[0,it.h*.58,it.d*.51]} size={[it.w*.94,.025,.025]} color={dark}/>
   {Array.from({length:7},(_,i)=><Box key={i} at={[-it.w*.33+i*it.w*.11,it.h*.50,it.d*.08]} size={[.008,.035,it.d*.65]} color={steel}/>)}
   <Panel it={it} y={it.h*.31}/>
  </>:ice?<>
   <Box at={[0,it.h*.72,it.d*.46]} size={[it.w*.91,it.h*.48,.04]} color={steel}/>
   <HingedDoor position={[-it.w*.465,it.h*.34,it.d*.49]} open={open}><Box at={[it.w*.465,0,0]} size={[it.w*.93,it.h*.25,.035]} color={edge}/><Box at={[it.w*.465,it.h*.12,.04]} size={[it.w*.55,.035,.035]} color={dark}/></HingedDoor>
   <Vent it={it} y={it.h*.16}/><Panel it={it} y={it.h*.88}/>
  </>:<>
   <HingedDoor position={[-it.w*.465,0,it.d*.49]} open={open}><group position={[it.w*.465,0,-it.d*.49]}><Box at={[0,it.h*.49,it.d*.45]} size={[it.w*.9,it.h*.69,.04]} color={steel}/>
   <Box at={[0,it.h*.51,it.d*.48]} size={[it.w*(oven?.64:.72),it.h*.48,.018]} color={oven?'#14272b':steel}/>
   {oven&&<><Box at={[-it.w*.20,it.h*.53,it.d*.493]} size={[.018,it.h*.38,.004]} color={'#536b6d'}/>{[.35,.45,.55,.65].map(y=><Box key={y} at={[0,it.h*y,it.d*.49]} size={[it.w*.55,.008,.005]} color={'#526468'}/>)}</>}
   <Box at={[0,it.h*.77,it.d*.52]} size={[it.w*.65,.025,.035]} color={dark}/></group></HingedDoor><Panel it={it} y={it.h*.9}/><Vent it={it} y={it.h*.13}/>
  </>}
 </>;
}
export function Equipment(){
  const selected=useGame(s=>s.selected),mode=useGame(s=>s.camera),wallMode=useWallMode();
  useGame(s=>s.revision);
  const pack=useContent(s=>s.pack);
    const items=useMemo(()=>sliceItems.filter(it=>!furnitureTypes.has(it.catalogKey)&&!modelledIds.has(it.id)&&pack.definitions.find(d=>d.id===it.catalogKey)?.asset.kind!=='glb'),[pack]);
  const handleClick=(event:ThreeEvent<MouseEvent>,id:string)=>{event.stopPropagation();if(event.delta>5)return;const hit=resolveHit(event.object,event.faceIndex);selectObject(id,hit?.component)};
  return <StaticBatch version={mode+wallMode+useContent(s=>s.revision)}>{items.map(it=>{
    const open=entities.get(it.id)?.state.open||false;
    const isChiller=it.catalogKey.includes('chiller')||it.catalogKey.includes('freezer');
    const isSink=it.catalogKey.includes('sink');
    const isCooking=['induction_cooktop_4','induction_frytop_oven','electric_fryer_single','induction_wok'].includes(it.catalogKey);
    const isWall=['partition_wall','column_square'].includes(it.catalogKey);
    if(['exhaust_hood','heating_lamp_ceiling'].includes(it.catalogKey)&&wallMode!=='full')return null;
    return <group key={it.id} name={it.id} position={toWorld(it.x,it.y,it.elevation||0)} rotation={[0,toWorldRotation(it.rot),0]} onClick={e=>handleClick(e,it.id)}>
      {it.catalogKey.startsWith('door_')?<PassageDoor it={it} open={open}/>:['combi_oven_compact','dishwasher_hood_type','under_counter_washer','ice_maker_bin'].includes(it.catalogKey)?<Appliance it={it} open={open}/>:isChiller?<Chiller it={it} open={open}/>:isSink?<Sink it={it}/>:isCooking?<Cooktop it={it}/>:it.catalogKey==='exhaust_hood'?<Hood it={it}/>:it.catalogKey==='storage_counter'?<Chiller it={it} open={open}/>:it.catalogKey==='stone_pass_counter'?<PassCounter it={it}/>:it.catalogKey==='floor_drain'?<Drain it={it}/>:isWall?<Wall it={it}/>:<Generic it={it}/>}
      {REALISTIC&&wallMode==='full'&&it.catalogKey.startsWith('door_')&&it.style!=='main_glazed'&&<Lintel it={it}/>}
      {selected===it.id&&(it.elevation||0)<1.25&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.012,0]}><ringGeometry args={[Math.max(it.w,it.d)*.56,Math.max(it.w,it.d)*.58,40]}/><meshBasicMaterial color={'#f2c67c'} transparent opacity={.9} side={THREE.DoubleSide}/></mesh>}
    </group>
  })}</StaticBatch>
}
