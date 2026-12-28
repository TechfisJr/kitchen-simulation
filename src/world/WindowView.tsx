import {useEffect} from 'react';
import {useThree} from '@react-three/fiber';
import * as T from 'three';
import {useGame} from '../game/store';
import {THEME} from '../data/themes';
import {useLightingMode,getLightingPreset} from './lightingMode';
import {useCityOn,SKY_URL,SKY_TURN,SKY_INTENSITY,SKY_NIGHT_URL,SKY_NIGHT_INTENSITY} from './CityScape';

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
 // With the 3D city round the building (CityScape) only the sky is a panorama.
 const city=useCityOn();
 const night=lightingMode==='dark';
 const url=city?(night?SKY_NIGHT_URL:SKY_URL):preset.windowUrl,intensity=city?(night?SKY_NIGHT_INTENSITY:SKY_INTENSITY):preset.windowIntensity,turn=city?SKY_TURN:preset.windowTurn;

 useEffect(()=>{
  if(!on)return;
  let live=true;
  load(url).then(tex=>{
   if(!live)return;
   scene.background=tex;
   scene.backgroundIntensity=intensity;
   scene.backgroundRotation.set(0,Math.PI*turn,0);
  });
  return()=>{live=false;scene.background=null;scene.backgroundIntensity=1;};
 },[on,url,intensity,turn,scene]);

 return null;
}
