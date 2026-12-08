import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as kit from './themeKit';
import {CEILING_HEIGHT} from '../data/realistic';

/* =====================================================================
 * Unified Architectural Moulding Datum (H = 3.20 m) — SOLAVITA Realistic Themes.
 * Derived directly from 02_Warm_Indochine_Heritage, 03_Royal_Indochine_Gold &
 * 05_Imperial_Indochine_Olive_Gold reference renders:
 *   - 2-tier dark walnut skirting (0.00 -> 0.145 m)
 *   - Full-height walnut-framed grasscloth pano bays with inner bolection & gilt fillet
 *   - Upper walnut frieze (2.74 -> 3.00 m) with recessed linear timber AC louver grilles
 *   - Continuous 3D carved pearl/bead course (3.024 m)
 *   - 2-tier stepped crown cornice (3.074 / 3.132 m)
 *   - Uninterrupted 2700K indirect ceiling cove LED trough (3.182 m)
 *
 * Shared by: solid perimeter walls (Architecture), continuous curved curtain pelmets
 * (Curtains), interior partitions (WallReal), door heads (Lintel), and columns (ColumnReal).
 * ===================================================================== */

export const MOULDING={
 H:CEILING_HEIGHT,
 SKIRT_H:.128,
 SKIRT_CAP_Y:.138,
 PANEL_BOT:.165,
 PANEL_TOP:2.74,
 CHAIR_Y:.92,
 FRIEZE_BOT:2.74,
 FRIEZE_TOP:3.00,
 BEAD_Y:3.024,
 BEAD_R:.0145,
 BEAD_STEP:.054,
 CROWN_LOW_Y:3.072,
 CROWN_HIGH_Y:3.132,
 COVE_LED_Y:3.182,
} as const;

/** Normalized non-indexed BufferGeometry box with metric UVs pushed to a merge array. */
export function pushBox(list:T.BufferGeometry[],cx:number,cy:number,cz:number,w:number,h:number,d:number,rotY=0){
 if(w<=.001||h<=.001||d<=.001)return;
 const g=kit.metricBox(w,h,d);
 if(rotY)g.rotateY(rotY);
 g.translate(cx,cy,cz);
 const ni=g.index?g.toNonIndexed():g;
 if(ni!==g)g.dispose();
 list.push(ni);
}

/** Shared low-poly smooth pearl sphere prototype (non-indexed, tiny footprint, crisp rounded specular catch!). */
let beadProto:T.BufferGeometry|null=null;
function getBeadProto(){
 if(!beadProto){
  const s=new T.SphereGeometry(MOULDING.BEAD_R,7,5);
  beadProto=s.index?s.toNonIndexed():s;
  if(beadProto!==s)s.dispose();
 }
 return beadProto;
}

/** Appends a continuous 3D carved pearl/bead moulding course from (x0,z0) to (x1,z1) at height `y`. */
export function pushPearlLine(list:T.BufferGeometry[],x0:number,z0:number,x1:number,z1:number,y:number,step:number=MOULDING.BEAD_STEP){
 const len=Math.hypot(x1-x0,z1-z0);
 if(len<.03)return;
 const n=Math.max(1,Math.floor(len/step));
 const proto=getBeadProto();
 for(let i=0;i<n;i++){
  const t=(i+.5)/n;
  const g=proto.clone();
  g.translate(x0+(x1-x0)*t,y,z0+(z1-z0)*t);
  list.push(g);
 }
}

/** Safely merges a BufferGeometry array into a single draw-call geometry, disposing temporaries. */
export function mergeOrNull(list:T.BufferGeometry[]):T.BufferGeometry|null{
 if(!list.length)return null;
 // Strip any mismatched optional attributes (keep position, normal, uv consistent)
 const clean=list.map(g=>{
  if(g.getAttribute('uv1'))g.deleteAttribute('uv1');
  return g;
 });
 const merged=mergeGeometries(clean,false);
 clean.forEach(g=>g.dispose());
 return merged;
}

export interface WallMouldingGeos{
 wood:T.BufferGeometry|null;
 dark:T.BufferGeometry|null;
 brass:T.BufferGeometry|null;
 led:T.BufferGeometry|null;
}

export function disposeMouldingGeos(geos:WallMouldingGeos|null){
 if(!geos)return;
 geos.wood?.dispose();
 geos.dark?.dispose();
 geos.brass?.dispose();
 geos.led?.dispose();
}

export interface WallMouldingOpts{
 /** Which Z faces receive trim: [1] for inner perimeter face, [-1,1] for two-sided partition. */
 faces:readonly (-1|1)[];
 /** Include full-height walnut framed grasscloth paneling bays (skip on art walls / narrow stubs). */
 panels?:boolean;
 /** Include recessed wooden AC louver grille inside the upper frieze on wide runs (>= 1.55 m). */
 acGrille?:boolean;
 /** Include full crown + 3D pearl bead + 2700K ceiling cove LED (full-height 3.20 m walls). */
 crown?:boolean;
 /** Include 2-tier dark walnut skirting at the floor (omit for door lintels above 2.20 m). */
 skirting?:boolean;
 /** Exclude a centered horizontal span [xMin, xMax] from vertical paneling stiles (e.g. Painting wall). */
 skipCenterSpan?:[number,number];
 /** Start height for vertical wall paneling (defaults to MOULDING.PANEL_BOT). */
 startY?:number;
}

/**
 * Builds unified Indochine architectural millwork geometry along a wall spanning [-length/2..+length/2]
 * in local X, thickness `depth` in Z, rising `0..height` in Y.
 */
export function buildWallMouldingGeos(length:number,depth:number,height:number,opts:WallMouldingOpts):WallMouldingGeos{
 const wood:T.BufferGeometry[]=[],dark:T.BufferGeometry[]=[],brass:T.BufferGeometry[]=[],led:T.BufferGeometry[]=[];
 const hz=depth/2;
 const M=MOULDING;

 for(const s of opts.faces){
  const faceZ=(out:number)=>s*(hz+out);

  // 1. 2-tier stepped dark walnut skirting (0 -> 0.145 m)
  if(opts.skirting!==false){
   pushBox(dark,0,M.SKIRT_H/2,faceZ(.011),length+.01,M.SKIRT_H,.022);
   pushBox(wood,0,M.SKIRT_CAP_Y,faceZ(.014),length+.01,.02,.028);
  }

  // 2. Full-height walnut framed grasscloth pano bays (0.165 -> 2.74 m)
  if(opts.panels&&height>=2.4&&length>=.72){
   const y0=opts.startY??M.PANEL_BOT;
   const y1=Math.min(height-.16,M.PANEL_TOP);
   const ym=(y0+y1)/2,ph=y1-y0;
   const stileW=.095,railH=.085;
   // Bottom & top continuous horizontal frame rails
   pushBox(wood,0,y0+railH/2,faceZ(.012),length,railH,.024);
   pushBox(wood,0,y1-railH/2,faceZ(.012),length,railH,.024);

   // Subdivide wall cleanly into balanced ~1.25 m bays
   const nBays=Math.max(1,Math.round(length/1.32));
   const bayW=length/nBays;
   for(let i=0;i<=nBays;i++){
    const sx=-length/2+i*bayW;
    if(opts.skipCenterSpan&&sx>opts.skipCenterSpan[0]&&sx<opts.skipCenterSpan[1])continue;
    const sw=i===0||i===nBays?stileW*.85:stileW;
    const cx=i===0?sx+sw/2:i===nBays?sx-sw/2:sx;
    pushBox(wood,cx,ym,faceZ(.012),sw,ph,.024);
   }
   // Recessed stepped bolection bead + fine brass inner slip inside each grasscloth bay
   for(let i=0;i<nBays;i++){
    const bx0=-length/2+i*bayW+stileW*.68;
    const bx1=-length/2+(i+1)*bayW-stileW*.68;
    const bw=bx1-bx0,bcx=(bx0+bx1)/2;
    if(bw<.30)continue;
    if(opts.skipCenterSpan&&bcx>opts.skipCenterSpan[0]&&bcx<opts.skipCenterSpan[1])continue;
    const by0=y0+railH+.028,by1=y1-railH-.028,bh=by1-by0,bym=(by0+by1)/2;
    if(bh<.4)continue;
    // Inner stepped walnut moulding frame
    pushBox(wood,bcx,by1,faceZ(.008),bw,.024,.016);
    pushBox(wood,bcx,by0,faceZ(.008),bw,.024,.016);
    pushBox(wood,bx0+.012,bym,faceZ(.008),.024,bh,.016);
    pushBox(wood,bx1-.012,bym,faceZ(.008),.024,bh,.016);
    // Razor-thin antique brass fillet just inside the bolection
    pushBox(brass,bcx,by1-.018,faceZ(.005),bw-.036,.007,.009);
    pushBox(brass,bcx,by0+.018,faceZ(.005),bw-.036,.007,.009);
    pushBox(brass,bx0+.028,bym,faceZ(.005),.007,bh-.036,.009);
    pushBox(brass,bx1-.028,bym,faceZ(.005),.007,bh-.036,.009);
   }
  }

  // 3. Upper walnut entablature frieze + linear wooden AC louver grille + 3D pearl bead + stepped crown + 2700K LED cove!
  if(opts.crown&&height>=M.H-.05){
   const fH=M.FRIEZE_TOP-M.FRIEZE_BOT;
   const fMid=(M.FRIEZE_BOT+M.FRIEZE_TOP)/2;
   // Walnut frieze backing strip + subtle lower astragal bead
   pushBox(wood,0,fMid,faceZ(.011),length+.01,fH,.022);
   pushBox(wood,0,M.FRIEZE_BOT-.006,faceZ(.017),length+.01,.02,.034);

   // Recessed linear wooden AC louver grille on wide wall runs (matches reference suites!)
   if(opts.acGrille&&length>=1.55){
    const gw=Math.min(1.45,length*.46),gh=.115;
    pushBox(dark,0,fMid,faceZ(.024),gw,gh,.01);
    for(let k=-2;k<=2;k++){
     pushBox(wood,0,fMid+k*(gh/5.5),faceZ(.029),gw-.02,.008,.012);
    }
    pushBox(wood,0,fMid+gh/2+.008,faceZ(.026),gw+.03,.016,.014);
    pushBox(wood,0,fMid-gh/2-.008,faceZ(.026),gw+.03,.016,.014);
   }

   // Continuous 3D carved pearl/bead moulding course at exact datum BEAD_Y (3.024 m)
   pushPearlLine(wood,-length/2+.02,faceZ(.028),length/2-.02,faceZ(.028),M.BEAD_Y);

   // 2-tier stepped walnut crown cornice (3.072 m & 3.132 m)
   pushBox(wood,0,M.CROWN_LOW_Y,faceZ(.026),length+.02,.048,.052);
   pushBox(wood,0,M.CROWN_HIGH_Y,faceZ(.042),length+.02,.056,.084);
   pushBox(brass,0,M.CROWN_LOW_Y-.026,faceZ(.034),length+.01,.008,.012);

   // Continuous warm 2700K indirect ceiling cove LED trough tucked cleanly right along the ceiling!
   pushBox(led,0,M.COVE_LED_Y,faceZ(.054),length+.01,.014,.024);
  }
 }

 return {
  wood:mergeOrNull(wood),
  dark:mergeOrNull(dark),
  brass:mergeOrNull(brass),
  led:mergeOrNull(led),
 };
}
