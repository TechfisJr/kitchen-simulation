import * as T from 'three';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';

/* =====================================================================
 * The cast: Vietnamese / East-Asian staff and guests (Microsoft Rocketbox, MIT;
 * built by scripts/build-vn-characters.py). Every file has the same Mixamo-named
 * skeleton and the clips walk, run, idle, look, talk, listen, phone, sit,
 * sit_relaxed, sit_table. <id>-far.glb is a decimated copy for distance.
 * ===================================================================== */

export type CastId='chef-nu'|'chef-nam'|'phuc-vu-nam'|'quan-ly-nu'|'quan-ly-nam'|'khach-nu-1'|'khach-nu-2'|'khach-nu-3'|'khach-nu-4'|'khach-nu-5'|'khach-nam-1'|'khach-nam-2';
/** Uniform scale to a realistic Vietnamese adult height (women ~1.58 m, men ~1.68 m); source heights measured from the files. */
export const CAST:Record<CastId,{scale:number;female:boolean}>={
 'chef-nu':{scale:.97,female:true},'chef-nam':{scale:.96,female:false},'phuc-vu-nam':{scale:.96,female:false},
 'quan-ly-nu':{scale:.97,female:true},'quan-ly-nam':{scale:.96,female:false},
 'khach-nu-1':{scale:.97,female:true},'khach-nu-2':{scale:.97,female:true},'khach-nu-3':{scale:.97,female:true},'khach-nu-4':{scale:.97,female:true},'khach-nu-5':{scale:.97,female:true},
 'khach-nam-1':{scale:.96,female:false},'khach-nam-2':{scale:.96,female:false},
};
export const GUESTS:CastId[]=['khach-nu-1','khach-nam-1','khach-nu-2','khach-nam-2','khach-nu-3','quan-ly-nam','khach-nu-4','quan-ly-nu'];
export const castUrl=(id:CastId,far=false)=>`/assets/characters/vn/${id}${far?'-far':''}.glb`;
export function hash(s:string){let n=2166136261;for(let i=0;i<s.length;i++){n^=s.charCodeAt(i);n=Math.imul(n,16777619)>>>0;}return n;}

/** The walk and run clips carry the pelvis forward (root motion: about 1.2-1.5 m per cycle), but the app moves people
 * itself, so played as they are the body runs ahead and snaps back every cycle. Strip the horizontal drift of the Hips
 * track once per loaded file (keeping the bob and sway) and keep the clip's natural ground speed, in metres per second
 * at scale 1, in clip.userData.speed so playback can be matched to the real pace (no sliding feet). */
export function inPlace(gltf:{scene:T.Object3D;animations:T.AnimationClip[]}){
 for(const clip of gltf.animations){
  if(!/^(walk|run)$/.test(clip.name)||clip.userData?.inPlace)continue;
  clip.userData={...clip.userData,inPlace:true,speed:0};
  const tr=clip.tracks.find(t=>t.name==='Hips.position');if(!tr||tr.times.length<2)continue;
  const v=tr.values,n=tr.times.length,t0=tr.times[0],span=tr.times[n-1]-t0||1,dx=v[(n-1)*3]-v[0],dz=v[(n-1)*3+2]-v[2];
  for(let i=0;i<n;i++){const u=(tr.times[i]-t0)/span;v[i*3]-=dx*u;v[i*3+2]-=dz*u;}
  gltf.scene.updateMatrixWorld(true);const parent=gltf.scene.getObjectByName('Hips')?.parent,k=parent?parent.getWorldScale(new T.Vector3()).x:1;
  clip.userData.speed=Math.hypot(dx,dz)*k/span;
 }
}
/** Hair cards are alpha-masked: cut at .5 the strands break into hard black shards. Draw them twice: an opaque core
 * (cut-off .6, writes depth, casts the shadow) and a blended fringe on top of it (cut-off .05, no depth write), which
 * gives soft strand edges. Call on a fresh clone, before collecting its meshes. */
const HAIR=new WeakMap<T.Material,{core:T.MeshStandardMaterial;soft:T.MeshStandardMaterial}>();
export function softHair(rig:T.Object3D){
 const fringes:[T.Object3D,T.SkinnedMesh][]=[];
 rig.traverse(o=>{
  if(!(o instanceof T.SkinnedMesh)||o.userData.fringe||Array.isArray(o.material))return;
  const m=o.material as T.MeshStandardMaterial;if(!(m.alphaTest>0))return;
  let pair=HAIR.get(m);
  if(!pair){const core=m.clone();core.alphaTest=.6;const soft=m.clone();soft.alphaTest=.05;soft.transparent=true;soft.depthWrite=false;pair={core,soft};HAIR.set(m,pair);}
  const {core,soft}=pair;o.material=core;
  const f=new T.SkinnedMesh(o.geometry,soft);f.name=o.name;f.position.copy(o.position);f.quaternion.copy(o.quaternion);f.scale.copy(o.scale);
  f.bindMode=o.bindMode;f.bind(o.skeleton,o.bindMatrix);f.renderOrder=2;f.castShadow=false;f.frustumCulled=false;f.userData.fringe=true;f.raycast=()=>{};
  fringes.push([o.parent!,f]);
 });
 for(const [p,f] of fringes)p.add(f);
}
/** Natural ground speed (m/s at scale 1) of a clip prepared by inPlace, or the fallback. */
export const clipSpeed=(clips:T.AnimationClip[],name:string,fallback:number):number=>Number((clips.find(c=>c.name===name)?.userData as {speed?:number}|undefined)?.speed)||fallback;

export interface Rigged{rig:T.Object3D;mixer:T.AnimationMixer;actions:Record<string,T.AnimationAction>;meshes:{mesh:T.SkinnedMesh;near:T.BufferGeometry;far:T.BufferGeometry}[];walkSpeed:number}
/** Independent copy of a cast member with its own mixer; far geometry swapped in by setFar. */
export function rigCast(near:GLTF,far:GLTF|null):Rigged{
 inPlace(near);
 const rig=clone(near.scene),mixer=new T.AnimationMixer(rig);softHair(rig);
 const farMeshes:T.Mesh[]=[];far?.scene.traverse(o=>{if(o instanceof T.Mesh)farMeshes.push(o);});
 const meshes:Rigged['meshes']=[];
 // No cast shadows: the shadow map is refreshed only when the chefs move, so walking guests left frozen shadows that jumped.
 rig.traverse(o=>{if(o instanceof T.SkinnedMesh){o.castShadow=false;o.receiveShadow=true;o.frustumCulled=false;o.raycast=()=>{};
  meshes.push({mesh:o,near:o.geometry,far:farMeshes.find(m=>m.name===o.name)?.geometry||o.geometry});}});
 const actions:Record<string,T.AnimationAction>={};
 for(const clip of near.animations)actions[clip.name]=mixer.clipAction(clip);
 return {rig,mixer,actions,meshes,walkSpeed:clipSpeed(near.animations,'walk',1.1)};
}
export function setFar(r:Rigged,far:boolean){for(const m of r.meshes)m.mesh.geometry=far?m.far:m.near;}
/** Stop only: React StrictMode runs the cleanup once on a live rig, so bindings must stay usable. */
export function disposeRig(r:Rigged){r.mixer.stopAllAction();}
/** Film capture sets window.__filmTime (s) per frame so motion follows the film clock, not the render speed. */
export const filmTime=():number|undefined=>(globalThis as any).__filmTime;
