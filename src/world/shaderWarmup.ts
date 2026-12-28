import {addAfterEffect,addEffect,useThree} from '@react-three/fiber';
import {useProgress} from '@react-three/drei';
import {useEffect,useMemo} from 'react';
import * as T from 'three';
import {create} from 'zustand';
import {useGame} from '../game/store';
import {useLightingMode} from './lightingMode';
import {useRealism} from './RealismFX';

/* =====================================================================
 * Shaders are compiled together and in the background before the floor is shown.
 * three.js compiles a material the first time it draws it and waits for the result: about ninety big shaders one
 * after the other, half a minute with the page frozen on a first visit. Here the drawing is held until the models
 * are in, every program is started at once (the browser compiles them on several cores) and the first frame is
 * drawn when they are ready. The same when the light, the realism pass or the quality changes, since each of them
 * changes every shader: the last picture stays up meanwhile.
 * ===================================================================== */

/** Never keep the visitor out for longer than this, whatever is still compiling. */
const LIMIT=60_000;
export const useWarmup=create<{ready:boolean;first:boolean;done:number;total:number}>(()=>({ready:false,first:true,done:0,total:0}));

const waiting=new Set<()=>void>();
/** Runs `fn` once the shaders are ready (now, if they are); returns a cancel function. */
export function onWarm(fn:()=>void){if(useWarmup.getState().ready){fn();return()=>{};}waiting.add(fn);return()=>{waiting.delete(fn);};}

type Program={isReady:()=>boolean};
export function ShaderWarmup(){
 const gl=useThree(s=>s.gl),get=useThree(s=>s.get);
 const st=useMemo(()=>({hold:false,quiet:0,started:0,count:-1,drawn:0}),[]);
 useEffect(()=>{
  if((import.meta as {env?:{PROD?:boolean}}).env?.PROD)gl.debug.checkShaderErrors=false; // reading the logs waits for the compiler too
  const target=new T.WebGLRenderTarget(1,1),draw=gl.render;
  // Only the frame loop is held: environment maps are prefiltered outside it and must go on.
  gl.render=(scene,camera)=>{if(!st.hold)draw.call(gl,scene,camera);};
  const arm=()=>{st.quiet=0;st.count=-1;st.started=performance.now();useWarmup.setState({ready:false,done:0,total:0});};
  arm();
  const compile=()=>{
   const {scene,camera}=get(),before=gl.getRenderTarget();
   // The colour output is part of the shader: linear into the post chain's buffers, sRGB on the screen.
   gl.setRenderTarget(useRealism.getState().on?target:null);gl.compile(scene,camera);gl.setRenderTarget(before);
  };
  const tick=()=>{
   if(get().frameloop==='never')return;
   if(useWarmup.getState().ready){
    // The first frames still upload textures and shadows: they are drawn behind the opening screen.
    if(useWarmup.getState().first&&++st.drawn>4)useWarmup.setState({first:false});
    return;
   }
   st.hold=true;
   const late=performance.now()-st.started>LIMIT;
   if(!late){
    // Models in and React settled: from here the lights, which every shader depends on, are all there.
    if(useProgress.getState().active){st.quiet=0;st.count=-1;return;}
    if(++st.quiet<6)return;
    if(st.count<0){compile();st.count=gl.info.programs!.length;}
    const list=gl.info.programs as unknown as Program[],done=list.filter(p=>p.isReady()).length,s=useWarmup.getState();
    if(s.done!==done||s.total!==list.length)useWarmup.setState({done,total:list.length});
    if(done<list.length)return;
    compile();if(gl.info.programs!.length>st.count){st.count=gl.info.programs!.length;return;}
   }
   st.hold=false;useWarmup.setState({ready:true});
   const run=[...waiting];waiting.clear();for(const fn of run)fn();
  };
  const off=[addEffect(tick),addAfterEffect(()=>{st.hold=false;}),
   useLightingMode.subscribe((a,b)=>{if(a.mode!==b.mode)arm();}),
   useRealism.subscribe((a,b)=>{if(a.on!==b.on)arm();}),
   useGame.subscribe((a,b)=>{if(a.quality!==b.quality)arm();})];
  return()=>{off.forEach(f=>f());gl.render=draw;st.hold=false;target.dispose();};
 },[gl,get,st]);
 return null;
}
