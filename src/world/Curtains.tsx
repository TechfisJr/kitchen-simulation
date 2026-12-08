import {useEffect,useMemo,useRef} from 'react';
import * as T from 'three';
import {PALETTE} from '../data/themes';
import {contract,expand} from '../data/layout';
import {pbr} from './pbr';
import * as kit from './themeKit';
import {MOULDING,pushBox,pushPearlLine,mergeOrNull} from './moulding';
import {useLightingMode,getLightingPreset} from './lightingMode';

/* =====================================================================
 * Continuous Curved Architectural Curtain & Crown Pelmet Ribbon.
 * Sweeps seamlessly across ALL straight & curved FOH glazed curtain-wall segments
 * (skipping back-kitchen dishwash bay & WC perimeter) with:
 *   - Mitered dark walnut pelmet box & soffit matching MOULDING datum (2.95 -> 3.16 m)
 *   - Unbroken 3D carved pearl/bead course (3.024 m) + stepped crown + brass bead
 *   - Continuous warm 2700K indirect ceiling cove LED halo (3.182 m)
 *   - Single unbroken arc-length pleated sheer linen voile curtain (zero corner seams!)
 *   - Tailored weighted olive-sage velvet drapes anchored cleanly at architectural bay posts
 * ===================================================================== */

type Pt=[number,number];

/** Extracts the continuous FOH glazed perimeter polyline (world [x,z] points), clipping out kitchen & WC ends. */
function extractFohGlazedPolyline(boundary:Pt[]):Pt[]{
 // Identify contiguous glazed edges
 const n=boundary.length;
 const glazedEdge=(i:number)=>{
  const a=boundary[i],b=boundary[(i+1)%n];
  return (a[0]>12&&b[0]>12)||(a[1]>18&&b[1]>18);
 };
 // Find first glazed edge after a solid edge
 let start=-1;
 for(let i=0;i<n;i++){
  if(glazedEdge(i)&&!glazedEdge((i-1+n)%n)){start=i;break;}
 }
 if(start<0)return [];

 const raw:Pt[]=[];
 for(let k=0;k<n;k++){
  const idx=(start+k)%n;
  if(!glazedEdge(idx))break;
  const a=boundary[idx],b=boundary[(idx+1)%n];
  // Skip kitchen dish-wash alcove (drawing x < 13.85 && y < 1.50)
  const [ax,ay]=contract(a[0],a[1]);
  const [bx,by]=contract(b[0],b[1]);
  if(ax<13.85&&ay<1.50&&bx<13.85&&by<1.50)continue;
  if(ax<13.85&&ay<1.50&&bx>=13.85){
   raw.push(b);continue;
  }
  // Clip the south wall cleanly where West Sofa meets WC partition (drawing x = 5.45)
  if(ay>18.0&&by>18.0&&ax>5.45&&bx<5.45){
   const t=(5.45-ax)/(bx-ax);
   const clipY=ay+t*(by-ay);
   if(!raw.length)raw.push(a);
   raw.push(expand(5.45,clipY));
   break;
  }
  if(!raw.length)raw.push(a);
  raw.push(b);
 }
 return raw;
}

/** Inward unit normal (world X, Z) for a clockwise CAD boundary segment a -> b. */
function inwardNormal(a:Pt,b:Pt):Pt{
 const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1;
 return [-dz/L,dx/L];
}

/** Computes smoothly mitered inward offset vertices along a polyline. */
function offsetPolyline(pts:Pt[],dist:number):Pt[]{
 const n=pts.length;
 if(n<2)return [];
 const out:Pt[]=[];
 for(let i=0;i<n;i++){
  if(i===0){
   const nr=inwardNormal(pts[0],pts[1]);
   out.push([pts[0][0]+nr[0]*dist,pts[0][1]+nr[1]*dist]);
  }else if(i===n-1){
   const nl=inwardNormal(pts[n-2],pts[n-1]);
   out.push([pts[n-1][0]+nl[0]*dist,pts[n-1][1]+nl[1]*dist]);
  }else{
   const n1=inwardNormal(pts[i-1],pts[i]),n2=inwardNormal(pts[i],pts[i+1]);
   let mx=n1[0]+n2[0],mz=n1[1]+n2[1];
   const ml=Math.hypot(mx,mz);
   if(ml<1e-4){mx=n2[0];mz=n2[1];}else{mx/=ml;mz/=ml;}
   const dot=Math.max(.65,mx*n2[0]+mz*n2[1]);
   const sc=Math.min(1.42,1/dot);
   out.push([pts[i][0]+mx*dist*sc,pts[i][1]+mz*dist*sc]);
  }
 }
 return out;
}

/** Builds ONE continuous multi-harmonic wave-pleated curtain mesh along a polyline! */
function buildContinuousCurtainGeo(
 centerLine:Pt[],
 yBot:number,
 yTop:number,
 wavesPerMetre:number,
 amp:number,
 breeze:number,
 sStart=0,
 sEnd=Infinity
):T.BufferGeometry|null{
 if(centerLine.length<2)return null;
 // Compute cumulative arc lengths
 const cum:number[]=[0];
 for(let i=1;i<centerLine.length;i++){
  cum.push(cum[i-1]+Math.hypot(centerLine[i][0]-centerLine[i-1][0],centerLine[i][1]-centerLine[i-1][1]));
 }
 const totalLen=cum[cum.length-1];
 const a0=Math.max(0,sStart),a1=Math.min(totalLen,sEnd);
 const span=a1-a0;
 if(span<.12)return null;

 const sampleAt=(s:number):{x:number;z:number;nx:number;nz:number}=>{
  let seg=0;
  while(seg<cum.length-2&&cum[seg+1]<s)seg++;
  const segLen=Math.max(1e-5,cum[seg+1]-cum[seg]);
  const t=T.MathUtils.clamp((s-cum[seg])/segLen,0,1);
  const p0=centerLine[seg],p1=centerLine[seg+1];
  const nr=inwardNormal(p0,p1);
  return {
   x:p0[0]+(p1[0]-p0[0])*t,
   z:p0[1]+(p1[1]-p0[1])*t,
   nx:nr[0],
   nz:nr[1],
  };
 };

 const ny=8;
 const nx=Math.max(16,Math.round(span*wavesPerMetre*7.5));
 const positions:number[]=[];
 const uvs:number[]=[];
 const indices:number[]=[];
 const height=yTop-yBot;

 for(let iy=0;iy<=ny;iy++){
  const vy=iy/ny; // 0=bottom, 1=top
  const y=yBot+vy*height;
  const flare=1+.16*(1-vy);
  const sway=Math.sin((1-vy)*Math.PI*.85)*breeze;
  for(let ix=0;ix<=nx;ix++){
   const ux=ix/nx;
   const s=a0+ux*span;
   const p=sampleAt(s);
   const phase=s*wavesPerMetre*Math.PI*2;
   const wave=Math.sin(phase)*amp*flare+Math.sin(phase*2+.55)*(amp*.2)+sway;
   positions.push(p.x+p.nx*wave,y,p.z+p.nz*wave);
   uvs.push(s*1.35,vy*height*1.35);
  }
 }
 const stride=nx+1;
 for(let iy=0;iy<ny;iy++){
  for(let ix=0;ix<nx;ix++){
   const i0=iy*stride+ix,i1=i0+1,i2=i0+stride,i3=i2+1;
   indices.push(i0,i1,i3,i0,i3,i2);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
 geo.setIndex(indices);
 geo.computeVertexNormals();
 return geo;
}

/** Appends a continuous mitered extruded ribbon quad (vertical fascia or horizontal soffit) between two polylines. */
function pushQuadStrip(list:T.BufferGeometry[],lineA:Pt[],yA:number,lineB:Pt[],yB:number){
 const n=Math.min(lineA.length,lineB.length);
 for(let i=0;i<n-1;i++){
  const a0=lineA[i],a1=lineA[i+1],b0=lineB[i],b1=lineB[i+1];
  const len=Math.hypot(a1[0]-a0[0],a1[1]-a0[1]);
  const h=Math.hypot(yB-yA,Math.hypot(b0[0]-a0[0],b0[1]-a0[1]));
  const g=new T.BufferGeometry();
  const pos=new Float32Array([
   a0[0],yA,a0[1], a1[0],yA,a1[1], b1[0],yB,b1[1],
   a0[0],yA,a0[1], b1[0],yB,b1[1], b0[0],yB,b0[1],
  ]);
  const uv=new Float32Array([0,0, len,0, len,h, 0,0, len,h, 0,h]);
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.computeVertexNormals();
  list.push(g);
 }
}

export function GlazedCurtainRibbon({boundary,height}:{boundary:Pt[];height:number}){
 const p=PALETTE;
 const lightingMode=useLightingMode(s=>s.mode);
 const lightPreset=getLightingPreset(lightingMode);
 const show=!!p&&height>=MOULDING.H-.05;
 const zen=p?.column==='shoji',luxe=p?.column==='onyx';

 const built=useMemo(()=>{
  if(!show)return null;
  const pts=extractFohGlazedPolyline(boundary);
  if(pts.length<2)return null;
  const M=MOULDING;

  // Mitered offset lines inward from the glazed curtain wall
  const glassLine=offsetPolyline(pts,.03);
  const sheerLine=offsetPolyline(pts,.105);
  const drapeLine=offsetPolyline(pts,.165);
  const pelmetIn=offsetPolyline(pts,.225);
  const pelmetOut=offsetPolyline(pts,.245);
  const beadLine=offsetPolyline(pts,.252);
  const crownLowLine=offsetPolyline(pts,.272);
  const crownHighLine=offsetPolyline(pts,.298);
  const ledLine=offsetPolyline(pts,.308);

  const woodList:T.BufferGeometry[]=[];
  const brassList:T.BufferGeometry[]=[];
  const ledList:T.BufferGeometry[]=[];

  // 1. Continuous mitered dark walnut pelmet box + soffit closing smoothly to ceiling (2.94 -> 3.16 m)
  // Pelmet front fascia (inward facing)
  pushQuadStrip(woodList,pelmetIn,2.94,pelmetIn,M.CROWN_HIGH_Y+.028);
  // Pelmet soffit underside (hides curtain rail cleanly!)
  pushQuadStrip(woodList,pelmetIn,2.94,glassLine,2.94);
  // Pelmet lower astragal lip
  pushQuadStrip(woodList,pelmetOut,2.94,pelmetOut,2.975);
  pushQuadStrip(woodList,pelmetIn,2.975,pelmetOut,2.975);

  // 2. Stepped 2-tier crown cornice matching MOULDING datum (3.072 / 3.132 m)
  pushQuadStrip(woodList,crownLowLine,M.CROWN_LOW_Y-.024,crownLowLine,M.CROWN_LOW_Y+.024);
  pushQuadStrip(woodList,pelmetIn,M.CROWN_LOW_Y-.024,crownLowLine,M.CROWN_LOW_Y-.024);
  pushQuadStrip(woodList,crownHighLine,M.CROWN_HIGH_Y-.028,crownHighLine,M.CROWN_HIGH_Y+.028);
  pushQuadStrip(woodList,crownLowLine,M.CROWN_HIGH_Y-.028,crownHighLine,M.CROWN_HIGH_Y-.028);
  // Fine brass inlay fillet along lower crown step
  pushQuadStrip(brassList,crownLowLine,M.CROWN_LOW_Y-.032,crownLowLine,M.CROWN_LOW_Y-.024);

  // 3. Continuous 3D carved pearl/bead moulding course at exact BEAD_Y (3.024 m) around EVERY corner!
  if(!zen&&!luxe){
   for(let i=0;i<beadLine.length-1;i++){
    pushPearlLine(woodList,beadLine[i][0],beadLine[i][1],beadLine[i+1][0],beadLine[i+1][1],M.BEAD_Y);
   }
  }

  // 4. Continuous warm 2700K ceiling cove LED ribbon tucked right at ceiling (3.182 m) + soft curtain wash!
  pushQuadStrip(ledList,ledLine,M.COVE_LED_Y-.008,ledLine,M.COVE_LED_Y+.008);
  // Subtle recessed glow inside pelmet washing down into sheer linen pleats
  const innerLedLine=offsetPolyline(pts,.14);
  pushQuadStrip(ledList,innerLedLine,2.95,innerLedLine,2.962);

  // 5. Single unbroken arc-length pleated sheer linen voile curtain (0.015 -> 2.955 m)
  const sheerGeo=buildContinuousCurtainGeo(sheerLine,.015,2.955,3.2,.034,.024);

  // 6. Tailored weighted olive-sage velvet drapes ONLY at architectural bay anchors (~7 tasteful clusters)
  const cum:number[]=[0];
  for(let i=1;i<drapeLine.length;i++){
   cum.push(cum[i-1]+Math.hypot(drapeLine[i][0]-drapeLine[i-1][0],drapeLine[i][1]-drapeLine[i-1][1]));
  }
  const totalLen=cum[cum.length-1];
  const drapeSpans:[number,number][]=[
   [0.05, 0.72],                     // North-East start anchor
   [6.45, 7.15],                     // East corner bay return
   [10.25, 10.95],                   // East dining mid-anchor
   [15.80, 16.50],                   // South-East dining bay anchor
   [22.35, 23.05],                   // Lounge east framing anchor
   [31.85, 32.55],                   // South Lounge / Sofa transition
   [Math.max(33.2,totalLen-.72),totalLen-.05], // West Sofa end anchor
  ];
  const drapeGeos:T.BufferGeometry[]=[];
  for(const [s0,s1] of drapeSpans){
   if(s0>=totalLen-.2)continue;
   const dg=buildContinuousCurtainGeo(drapeLine,.012,2.955,6.2,.048,.012,s0,s1);
   if(dg){
    const ni=dg.index?dg.toNonIndexed():dg;
    if(ni!==dg)dg.dispose();
    drapeGeos.push(ni);
   }
  }
  const drapeGeo=mergeOrNull(drapeGeos);

  // Materials
  const woodMat=(zen?kit.wood(p!.woodDark,.55):kit.wood(p!.cornice,.45)).clone();
  woodMat.side=T.DoubleSide;
  const brassMat=kit.brass().clone();
  brassMat.side=T.DoubleSide;
  const ledMat=kit.glow(p!.lamp,2.6).clone();
  ledMat.side=T.DoubleSide;

  const sheerBase=pbr('rough_linen',{
   color:zen?'#cfc6b4':luxe?'#ede6da':'#f6efe2',
   roughness:.9,
   normalScale:.42,
   sheen:.75,
   sheenColor:zen?'#dfd6c3':'#fff6e4',
   sheenRoughness:.6,
   side:T.DoubleSide,
  });
  const sheerMat=sheerBase.clone();
  sheerMat.transparent=true;
  sheerMat.opacity=lightPreset.sheerOpacity;
  sheerMat.depthWrite=false;

  const drapeColor=zen?'#4b453b':luxe?'#243d35':'#4b5739'; // Classic Imperial Indochine Olive-Moss!
  const drapeMat=pbr('velour_velvet',{
   color:drapeColor,
   roughness:.88,
   normalScale:.58,
   sheen:.85,
   sheenColor:kit.shadeHex(drapeColor,1.5),
   sheenRoughness:.55,
   side:T.DoubleSide,
  });

  // Also add subtle floor-level bronze mullion threshold sill bar along glazing base
  const sillList:T.BufferGeometry[]=[];
  for(let i=0;i<pts.length-1;i++){
   const a=pts[i],b=pts[i+1],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
   const ang=-Math.atan2(b[1]-a[1],b[0]-a[0]);
   pushBox(sillList,(a[0]+b[0])/2,.015,(a[1]+b[1])/2,L+.04,.03,.12,ang);
  }

  return {
   woodGeo:mergeOrNull(woodList),
   brassGeo:mergeOrNull(brassList),
   ledGeo:mergeOrNull(ledList),
   sillGeo:mergeOrNull(sillList),
   sheerGeo,
   drapeGeo,
   woodMat,brassMat,ledMat,sheerMat,drapeMat,sheerBaseColor:sheerBase.color.clone(),
  };
 },[show,boundary,height,zen,luxe,p]);

 const prevRef=useRef(built);
 useEffect(()=>{
  if(prevRef.current&&prevRef.current!==built){
   prevRef.current.woodGeo?.dispose();
   prevRef.current.brassGeo?.dispose();
   prevRef.current.ledGeo?.dispose();
   prevRef.current.sillGeo?.dispose();
   prevRef.current.sheerGeo?.dispose();
   prevRef.current.drapeGeo?.dispose();
   prevRef.current.woodMat.dispose();
   prevRef.current.brassMat.dispose();
   prevRef.current.ledMat.dispose();
   prevRef.current.sheerMat.dispose();
  }
  prevRef.current=built;
 },[built]);

 useEffect(()=>{
  if(!built)return;
  built.sheerMat.opacity=lightPreset.sheerOpacity;
  built.sheerMat.color.copy(built.sheerBaseColor).multiplyScalar(lightingMode==='dark'?.76:.90);
  built.sheerMat.needsUpdate=true;
 },[built,lightPreset.sheerOpacity,lightingMode]);

 if(!built)return null;
 return <group raycast={()=>null}>
  {built.woodGeo&&<mesh geometry={built.woodGeo} material={built.woodMat} castShadow receiveShadow/>}
  {built.brassGeo&&<mesh geometry={built.brassGeo} material={built.brassMat}/>}
  {built.ledGeo&&<mesh geometry={built.ledGeo} material={built.ledMat}/>}
  {built.sillGeo&&<mesh geometry={built.sillGeo} material={built.woodMat}/>}
  {built.sheerGeo&&<mesh geometry={built.sheerGeo} material={built.sheerMat} receiveShadow/>}
  {built.drapeGeo&&<mesh geometry={built.drapeGeo} material={built.drapeMat} castShadow receiveShadow/>}
 </group>;
}
