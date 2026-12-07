import {useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {useGame} from '../game/store';

/* =====================================================================
 * Dynamic resolution, only in the smooth mode (quality 'low', the dynamic-shadow toggle off).
 * The default 'high' mode keeps the full pixel ratio: dropping to ~60 % on an integrated GPU made
 * the image soft and put aliasing stripes on wood grain, wallpaper and slatted fronts.
 * In smooth mode the mean frame time is checked each second: below ~28 fps the scale steps
 * down, above ~50 fps it steps back up toward the full pixel ratio.
 * ===================================================================== */

const MIN=.7,STEP=.1,SLOW=1/28,FAST=1/50;

/** Same pixel ratio the Canvas asks for (src/ui/App.tsx) before any scaling. */
function basePixelRatio(quality:string,camera:string){
 if(quality!=='high')return .8;
 if(camera==='first'||camera==='third')return .85;
 return Math.min(Math.max(window.devicePixelRatio||1,1),1.4);
}

export function AdaptiveResolution(){
 const setDpr=useThree(s=>s.setDpr);
 const st=useRef({scale:1,sum:0,n:0,hold:3});
 useFrame((state,dt)=>{
  const s=st.current,g=useGame.getState();
  if(g.quality==='high'){
   // Leaving smooth mode: hand the full pixel ratio back.
   if(s.scale!==1){s.scale=1;s.sum=s.n=0;s.hold=3;setDpr(basePixelRatio(g.quality,g.camera));}
   return;
  }
  if(dt>.5)return; // loading hitches and tab switches say nothing about steady speed
  s.sum+=dt;s.n++;if(s.sum<1)return;
  const avg=s.sum/s.n;s.sum=0;s.n=0;
  if(s.hold>0)s.hold--;
  else if(avg>SLOW&&s.scale>MIN){s.scale=Math.max(MIN,s.scale-STEP);s.hold=2;}
  else if(avg<FAST&&s.scale<1){s.scale=Math.min(1,s.scale+STEP);s.hold=4;}
  const target=basePixelRatio(g.quality,g.camera)*s.scale;
  // Also re-applies after the Canvas resets its own dpr on a camera or quality change.
  if(Math.abs(state.viewport.dpr-target)>.01)setDpr(target);
 });
 return null;
}
