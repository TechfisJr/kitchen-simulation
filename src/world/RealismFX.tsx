import {useEffect} from 'react';
import {useThree} from '@react-three/fiber';
import {EffectComposer,N8AO,Bloom,SMAA,ToneMapping,Vignette,BrightnessContrast,HueSaturation} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
import {create} from 'zustand';
import {useGame} from '../game/store';
import {PALETTE} from '../data/themes';

/* =====================================================================
 * "Ảnh thật" demo: real interior HDRI reflections, screen-space ambient
 * occlusion (contact darkening in corners, under tables and equipment),
 * soft bloom on lamps, AgX tone mapping and light grading.
 * Toggle with the viewport button, the F key, or ?fx=1 / ?fx=0.
 * ===================================================================== */

const KEY='solavita.realism';
const initial=():boolean=>{
 const q=new URLSearchParams(location.search).get('fx');
 if(q==='1'||q==='0')return q==='1';
 // On by default; the toggle remembers an explicit choice.
 try{return localStorage.getItem(KEY)!=='0';}catch{return true;}
};
export const useRealism=create<{on:boolean;toggle:()=>void}>((set,get)=>({on:initial(),
 toggle:()=>{const on=!get().on;set({on});try{localStorage.setItem(KEY,on?'1':'0');}catch{/* storage unavailable */}},
}));

// Neutralised copy (scripts/neutralize-hdri.py): warm originals turn stainless steel bronze.
const HDRI='/assets/hdri/interior_neutral_1k.hdr';

/** Swaps the generic RoomEnvironment for a real interior HDRI while the demo is on. */
function RealEnvironment(){
 const {gl,scene}=useThree();
 useEffect(()=>{
  let disposed=false,tex:T.Texture|null=null;
  const prev={env:scene.environment,intensity:scene.environmentIntensity,rot:scene.environmentRotation.clone(),tone:gl.toneMapping};
  // Post chain does the tone mapping; the renderer must output linear HDR.
  gl.toneMapping=T.NoToneMapping;
  new HDRLoader().load(HDRI,hdr=>{
   if(disposed){hdr.dispose();return;}
   const pmrem=new T.PMREMGenerator(gl);tex=pmrem.fromEquirectangular(hdr).texture;hdr.dispose();pmrem.dispose();
   scene.environment=tex;scene.environmentIntensity=(PALETTE?PALETTE.light.env:.55)*1.25;scene.environmentRotation.set(0,Math.PI*.35,0);
  });
  return()=>{disposed=true;scene.environment=prev.env;scene.environmentIntensity=prev.intensity;scene.environmentRotation.copy(prev.rot);gl.toneMapping=prev.tone;tex?.dispose();};
 },[gl,scene]);
 return null;
}

export function RealismFX(){
 const on=useRealism(s=>s.on),quality=useGame(s=>s.quality),camera=useGame(s=>s.camera);
 if(!on)return null;
 const person=camera==='first'||camera==='third';
 // Radius in metres: tight in person views, wider for the whole-floor overview.
 const radius=person?.55:1.1;
 const exposure=PALETTE?PALETTE.light.exposure:1.08;
 return <>
  <RealEnvironment/>
  <EffectComposer multisampling={0} enableNormalPass={false}>
   {/* Half resolution with depth-aware upsampling: a quarter of the AO cost, edges stay crisp. */}
   <N8AO aoRadius={radius} distanceFalloff={1} intensity={person?2.6:4.5} aoSamples={quality==='high'?16:8} denoiseSamples={quality==='high'?8:4} halfRes color={new T.Color('#1a140e')}/>
   {/* Only true highlights (lamp shades, glints on steel) bloom; walls stay below the threshold. */}
   <Bloom mipmapBlur intensity={.22} luminanceThreshold={1.6} luminanceSmoothing={.3}/>
   <ToneMapping mode={ToneMappingMode.ACES_FILMIC}/>
   <BrightnessContrast brightness={(exposure-1)*.12} contrast={.08}/>
   <HueSaturation saturation={.08}/>
   <Vignette offset={.32} darkness={.42}/>
   <SMAA/>
  </EffectComposer>
 </>;
}
