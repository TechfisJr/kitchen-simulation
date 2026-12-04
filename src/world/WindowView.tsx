import {useEffect} from 'react';
import {useThree} from '@react-three/fiber';
import * as T from 'three';
import {useGame} from '../game/store';
import {THEME} from '../data/themes';

/* =====================================================================
 * The city outside the glazing: a real panorama as the scene background
 * in walk views (CC0 Poly Haven, public/assets/hdri/CREDITS.txt).
 * Indochine is a daytime shift, Dark Zen an evening one. The overview keeps
 * the plain UI backdrop, where a sky would only show around the floor plate.
 * ===================================================================== */

const VIEWS:Record<string,{url:string;intensity:number;turn:number}>={
 indochine:{url:'/assets/hdri/city_day.jpg',intensity:1.15,turn:.85},
 zen:{url:'/assets/hdri/city_night.jpg',intensity:.9,turn:.1},
 luxe:{url:'/assets/hdri/city_night.jpg',intensity:1,turn:.35},
};

let cache:{url:string;tex:Promise<T.Texture>}|null=null;
function load(url:string){
 if(cache?.url!==url){
  cache={url,tex:new T.TextureLoader().loadAsync(url).then(t=>{t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;})};
 }
 return cache.tex;
}

export function WindowView(){
 const scene=useThree(s=>s.scene),camera=useGame(s=>s.camera);
 const view=THEME.realistic?VIEWS[THEME.id]:undefined;
 const on=!!view&&(camera==='first'||camera==='third');
 useEffect(()=>{
  if(!on||!view)return;
  let live=true;
  load(view.url).then(tex=>{
   if(!live)return;
   scene.background=tex;scene.backgroundIntensity=view.intensity;scene.backgroundRotation.set(0,Math.PI*view.turn,0);
  });
  return()=>{live=false;scene.background=null;scene.backgroundIntensity=1;};
 },[on,view,scene]);
 return null;
}
