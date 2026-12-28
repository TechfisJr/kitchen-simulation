import {useEffect,useMemo,useRef} from 'react';
import * as T from 'three';
import {PALETTE} from '../data/themes';
import {expand} from '../data/layout';
import * as kit from './themeKit';
import {MOULDING,pushBox,pushPearlLine,mergeOrNull} from './moulding';

/* =====================================================================
 * Coffered Architectural Ceiling Beams aligned to the v11.14 structural
 * column grid + a grand recessed coffer framing the Crystal Chandelier
 * over the flower table (8.92, 7.95).
 * Every beam drops cleanly from 3.20 m to 2.98 m (matching MOULDING frieze),
 * edged in stepped walnut trim, brass bead, and dual 2700K indirect LED coves.
 * ===================================================================== */

type BeamSeg={x0:number;y0:number;x1:number;y1:number;w?:number};

/** Structural beam segments in CAD drawing coordinates locking columns into crisp ceiling bays. */
const BEAM_RUNS:BeamSeg[]=[
 // Primary East-West Girder A: col_2b -> col_3b -> col_p23_pier -> col_4b -> col_5b -> East glass
 {x0:4.63,y0:11.22,x1:20.15,y1:11.22,w:.42},
 // Primary East-West Girder B: col_2a -> col_3a -> col_p23 -> South-East Lounge glass
 {x0:5.30,y0:16.54,x1:15.10,y1:16.54,w:.40},
 // North Dining Girder C: open kitchen edge -> col_hall_n1 -> col_hall_n2 -> NE bay
 {x0:13.95,y0:3.46,x1:21.12,y1:3.46,w:.40},
 // North-South Cross Beam 1 (East Dining Hall): col_hall_n1 -> col_5b
 {x0:18.00,y0:1.65,x1:18.00,y1:11.22,w:.40},
 // North-South Cross Beam 2 (Dining/Lounge Spine): kitchen east -> col_4b -> col_4a -> Girder B
 {x0:13.56,y0:3.46,x1:13.56,y1:16.54,w:.40},
 // North-South Cross Beam 3 (Lounge Center): col_p23_pier -> col_p23
 {x0:11.14,y0:11.22,x1:11.14,y1:16.54,w:.38},
 // North-South Cross Beam 4 (West Sofa Framing): col_p22_door -> col_3a
 {x0:7.70,y0:11.55,x1:7.70,y1:16.54,w:.38},
 // Entry Ceremonial Axis Beam (Lobby to Flower Table Coffer)
 {x0:5.85,y0:6.55,x1:13.56,y1:6.55,w:.36},
 {x0:5.85,y0:9.35,x1:13.56,y1:9.35,w:.36},
];

export function CofferedCeiling(){
 const p=PALETTE;
 // Coffered timber beams enhance Indochine & Luxe; Zen keeps its signature stepped-circle coffers.
 const show=!!p&&p.column!=='shoji'&&p.column!=='bamboo';

 const built=useMemo(()=>{
  if(!show)return null;
  const M=MOULDING;
  const plasterList:T.BufferGeometry[]=[];
  const woodList:T.BufferGeometry[]=[];
  const brassList:T.BufferGeometry[]=[];
  const ledList:T.BufferGeometry[]=[];

  const beamTop=M.H-.005;
  const beamBot=2.985;

  // Plaster core starts inside the walnut soffit so their undersides never share a plane.
  const coreBot=beamBot+.03;
  const coreH=beamTop-coreBot;
  const coreMid=(beamTop+coreBot)/2;

  const addBeam=(ax:number,az:number,bx:number,bz:number,bw:number,withPearls=false)=>{
   const len=Math.hypot(bx-ax,bz-az);
   if(len<.15)return;
   const cx=(ax+bx)/2,cz=(az+bz)/2;
   const ang=-Math.atan2(bz-az,bx-ax);
   const nx=-Math.sin(ang),nz=Math.cos(ang); // Perpendicular local +Z unit vector in world XZ
   // Crossing beams overlap at junctions; lift north-south trims 2 mm so no face is coplanar with the east-west ones.
   const dy=Math.abs(bz-az)>Math.abs(bx-ax)?.002:0;
   const bot=beamBot+dy;

   // Recessed cream plaster beam core
   pushBox(plasterList,cx,coreMid,cz,len,coreH,bw,ang);
   // Stepped dark walnut bottom soffit border & side bed mouldings
   pushBox(woodList,cx,bot+.024,cz,len+.02,.048,bw+.05,ang);
   pushBox(woodList,cx,bot+.068,cz,len+.01,.028,bw+.09,ang);
   // Crisp brass inlay bead running along both sides of beam soffit
   pushBox(brassList,cx,bot+.048,cz,len+.01,.010,bw+.062,ang);
   // Dual warm 2700K indirect ceiling cove LED strips tucked along BOTH sides of the upper beam recess!
   const ledOff=bw/2+.055;
   for(const s of [-1,1]){
    pushBox(ledList,cx+nx*s*ledOff,M.COVE_LED_Y-.012+dy,cz+nz*s*ledOff,len-.08,.014,.024,ang);
   }
   if(withPearls&&p!.column==='chinoiserie'){
    const beadOff=bw/2+.052;
    for(const s of [-1,1]){
     pushPearlLine(woodList,ax+nx*s*beadOff,az+nz*s*beadOff,bx+nx*s*beadOff,bz+nz*s*beadOff,bot+.092,.06);
    }
   }
  };

  for(const seg of BEAM_RUNS){
   const [ax,az]=expand(seg.x0,seg.y0);
   const [bx,bz]=expand(seg.x1,seg.y1);
   addBeam(ax,az,bx,bz,seg.w??.38,false);
  }

  // Grand Chandelier Recessed Coffer Frame centered cleanly around pdf_flower_table (8.92, 7.95)!
  // Cross-links the y=6.55 and y=9.35 entry beams at x=7.52 and x=10.32 to form a jewel-box 2.8 x 2.8 m coffer.
  const [fx0,fz0]=expand(7.52,6.55);
  const [fx1,fz1]=expand(10.32,9.35);
  addBeam(fx0,fz0,fx0,fz1,.34,true);
  addBeam(fx1,fz0,fx1,fz1,.34,true);
  // Inner stepped pearl-beaded walnut ceiling medallion collar directly above the chandelier canopy!
  const [fcx,fcz]=expand(8.92,7.95);
  const innerHalf=1.12;
  const ringCorners:[number,number][]=[
   [fcx-innerHalf,fcz-innerHalf],
   [fcx+innerHalf,fcz-innerHalf],
   [fcx+innerHalf,fcz+innerHalf],
   [fcx-innerHalf,fcz+innerHalf],
  ];
  for(let i=0;i<4;i++){
   const c0=ringCorners[i],c1=ringCorners[(i+1)%4];
   const len=Math.hypot(c1[0]-c0[0],c1[1]-c0[1]);
   const ang=-Math.atan2(c1[1]-c0[1],c1[0]-c0[0]);
   const mx=(c0[0]+c1[0])/2,mz=(c0[1]+c1[1])/2;
   pushBox(woodList,mx,M.H-.045,mz,len+.06,.055,.065,ang);
   pushBox(brassList,mx,M.H-.076,mz,len+.04,.009,.042,ang);
   pushBox(ledList,mx,M.COVE_LED_Y-.006,mz,len-.06,.012,.022,ang);
  }

  return {
   plasterGeo:mergeOrNull(plasterList),
   woodGeo:mergeOrNull(woodList),
   brassGeo:mergeOrNull(brassList),
   ledGeo:mergeOrNull(ledList),
  };
 },[show,p]);

 const prevRef=useRef(built);
 useEffect(()=>{
  if(prevRef.current&&prevRef.current!==built){
   prevRef.current.plasterGeo?.dispose();
   prevRef.current.woodGeo?.dispose();
   prevRef.current.brassGeo?.dispose();
   prevRef.current.ledGeo?.dispose();
  }
  prevRef.current=built;
 },[built]);

 if(!built)return null;
 return <group raycast={()=>null}>
  {built.plasterGeo&&<mesh geometry={built.plasterGeo} material={kit.paint(p!.ceiling,.92)} castShadow receiveShadow/>}
  {built.woodGeo&&<mesh geometry={built.woodGeo} material={kit.wood(p!.cornice)} castShadow receiveShadow/>}
  {built.brassGeo&&<mesh geometry={built.brassGeo} material={kit.brass()}/>}
  {built.ledGeo&&<mesh geometry={built.ledGeo} material={kit.glow(p!.lamp,2.4)}/>}
 </group>;
}
