import {useEffect,useRef} from 'react';
import {useThree} from '@react-three/fiber';
import {EffectComposer,N8AO,Bloom,SMAA,ToneMapping,Vignette,BrightnessContrast,HueSaturation} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
import {create} from 'zustand';
import {useGame} from '../game/store';
import {useLightingMode,getLightingPreset} from './lightingMode';

/* =====================================================================
 * "Ảnh thật" realism pass:
 *  - Real neutralised interior HDRI reflections (linear HDR PMREM)
 *  - Full-res N8AO crevice darkening, AgX Filmic tone mapping, soft Bloom
 *  - Toggle with the viewport button, the F key, or ?fx=1 / ?fx=0.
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

/** Swaps the generic RoomEnvironment for a real interior HDRI while the realism pass is on.
 *  Env intensity updates immediately on Light/Dark toggles without reloading the HDR file. */
function RealEnvironment({envIntensity}:{envIntensity:number}){
 const {gl,scene}=useThree();
 const intensityRef=useRef(envIntensity);
 intensityRef.current=envIntensity;

 useEffect(()=>{
  let disposed=false,rt:T.WebGLRenderTarget|null=null;
  const prev={env:scene.environment,intensity:scene.environmentIntensity,rot:scene.environmentRotation.clone(),tone:gl.toneMapping};
  // Post chain does the tone mapping; the renderer must output linear HDR.
  gl.toneMapping=T.NoToneMapping;
  new HDRLoader().load(HDRI,hdr=>{
   if(disposed){hdr.dispose();return;}
   const pmrem=new T.PMREMGenerator(gl);
   rt=pmrem.fromEquirectangular(hdr);
   hdr.dispose();pmrem.dispose();
   scene.environment=rt.texture;
   scene.environmentIntensity=intensityRef.current;
   scene.environmentRotation.set(0,Math.PI*.35,0);
  });
  return()=>{
   disposed=true;
   scene.environment=prev.env;
   scene.environmentIntensity=prev.intensity;
   scene.environmentRotation.copy(prev.rot);
   gl.toneMapping=prev.tone;
   rt?.dispose();
  };
 },[gl,scene]);

 useEffect(()=>{
  scene.environmentIntensity=envIntensity;
 },[scene,envIntensity]);

 return null;
}

export function RealismFX(){
 const on=useRealism(s=>s.on),quality=useGame(s=>s.quality),camera=useGame(s=>s.camera);
 const lightingMode=useLightingMode(s=>s.mode);
 if(!on)return null;
 const preset=getLightingPreset(lightingMode);
 const person=camera==='first'||camera==='third';
 const high=quality==='high';
 // Tight crevice radius in eye-level views, full-res AO + 4x MSAA in high mode to eliminate distant shimmer & wood noise.
 const radius=person?.38:.85;
 return <>
  <RealEnvironment envIntensity={preset.env}/>
  <EffectComposer multisampling={high?4:0} enableNormalPass={false}>
   <N8AO aoRadius={radius} distanceFalloff={.85} intensity={person?1.45:2.25} aoSamples={high?16:8} denoiseSamples={high?8:4} denoiseRadius={high?8:10} halfRes={!high} color={new T.Color('#1b140d')}/>
   {/* High threshold in Light mode prevents milky haze on stone/walls; softer glow in Dark mode highlights lamps & chandelier. */}
   <Bloom mipmapBlur intensity={preset.bloomIntensity} luminanceThreshold={preset.bloomThreshold} luminanceSmoothing={.28}/>
   {/* AgX Filmic tone mapping matching Blender 5.2 Cycles dynamic range & golden highlight roll-off. */}
   <ToneMapping mode={ToneMappingMode.AGX}/>
   <BrightnessContrast brightness={(preset.exposure-1)*.12} contrast={preset.contrast}/>
   <HueSaturation saturation={preset.saturation}/>
   <Vignette offset={.34} darkness={preset.vignette}/>
   <SMAA/>
  </EffectComposer>
 </>;
}
