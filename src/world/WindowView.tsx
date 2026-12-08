import {useEffect} from 'react';
import {useThree} from '@react-three/fiber';
import * as T from 'three';
import {useGame} from '../game/store';
import {THEME} from '../data/themes';
import {useLightingMode,getLightingPreset} from './lightingMode';

/* =====================================================================
 * The city outside the glazing: a real panorama as the scene background
 * in walk views (CC0 Poly Haven, public/assets/hdri/CREDITS.txt).
 * Switches instantaneously between day & night skylines via useLightingMode().
 * ===================================================================== */

const cache=new Map<string,Promise<T.Texture>>();
function load(url:string){
 let p=cache.get(url);
 if(!p){
  p=new T.TextureLoader().loadAsync(url).then(t=>{
   t.mapping=T.EquirectangularReflectionMapping;
   t.colorSpace=T.SRGBColorSpace;
   t.anisotropy=8;
   return t;
  });
  cache.set(url,p);
 }
 return p;
}

export function WindowView(){
 const scene=useThree(s=>s.scene),camera=useGame(s=>s.camera);
 const lightingMode=useLightingMode(s=>s.mode);
 const preset=getLightingPreset(lightingMode);
 const on=THEME.realistic&&(camera==='first'||camera==='third');

 useEffect(()=>{
  if(!on)return;
  let live=true;
  load(preset.windowUrl).then(tex=>{
   if(!live)return;
   scene.background=tex;
   scene.backgroundIntensity=preset.windowIntensity;
   scene.backgroundRotation.set(0,Math.PI*preset.windowTurn,0);
  });
  return()=>{live=false;scene.background=null;scene.backgroundIntensity=1;};
 },[on,preset.windowUrl,preset.windowIntensity,preset.windowTurn,scene]);

 return null;
}
