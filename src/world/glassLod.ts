import * as T from 'three';
import {useFrame,useThree} from '@react-three/fiber';
import {useRef} from 'react';
import {useGame} from '../game/store';

/* =====================================================================
 * Glass level of detail.
 * Any visible transmissive material makes three.js render every opaque object a second time into
 * a transmission buffer: double the draw calls and triangles, about a third of the frame on an
 * integrated GPU. Bottles and crystal only show their refraction from close by, so real
 * transmission is used when the camera is within NEAR metres of a glass object in a walking view;
 * otherwise the same materials draw as cheap see-through glass (alpha blend, same reflections).
 * ===================================================================== */

const NEAR=2.5;
type Entry={m:T.MeshPhysicalMaterial;transmission:number;transparent:boolean;opacity:number;fake:number};
const glass=new Map<T.Material,Entry>();
let cheap=true;

function apply(e:Entry){
 const t=cheap?0:e.transmission;
 // Toggling transmission between zero and non-zero switches the shader variant.
 if((e.m.transmission>0)!==(t>0))e.m.needsUpdate=true;
 e.m.transmission=t;e.m.transparent=cheap?true:e.transparent;e.m.opacity=cheap?e.fake:e.opacity;e.m.depthWrite=!cheap||e.fake>.8;
}

/** Registers a transmissive material; `fake` is its opacity when drawn as cheap glass. */
export function lodGlass<M extends T.MeshPhysicalMaterial>(m:M,fake:number):M{
 const e={m,transmission:m.transmission,transparent:m.transparent,opacity:m.opacity,fake};glass.set(m,e);apply(e);
 m.addEventListener('dispose',()=>glass.delete(m));
 return m;
}

/** Picks real or cheap glass four times a second from the camera mode and distance. */
export function GlassLod(){
 const scene=useThree(s=>s.scene);
 const st=useRef({next:0,scan:0,spheres:[] as T.Sphere[]});
 const box=useRef(new T.Box3());
 useFrame(({camera,clock})=>{
  const s=st.current,t=clock.elapsedTime;if(t<s.next)return;s.next=t+.25;
  if(t>=s.scan){s.scan=t+3;s.spheres=[];
   // Bounding spheres of every mesh drawn with registered glass (bottle shelves, chandeliers).
   scene.traverse(o=>{const m=o as T.Mesh;if(!m.isMesh||!o.visible)return;
    if(([] as T.Material[]).concat(m.material).some(x=>glass.has(x)))s.spheres.push(box.current.setFromObject(m).getBoundingSphere(new T.Sphere()));});}
  const cam=useGame.getState().camera,walking=cam==='first'||cam==='third';
  const near=walking&&s.spheres.some(sp=>sp.distanceToPoint(camera.position)<NEAR);
  if(near===!cheap)return;
  cheap=!near;glass.forEach(apply);
 });
 return null;
}
