import {Suspense,useMemo,useRef} from 'react';
import {useFrame,type ThreeEvent} from '@react-three/fiber';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import * as kit from './themeKit';
import {stainless} from './pbr';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import manifest from '../data/equipment-models.json';
import {plan,toWorld,toWorldRotation,type PlanItem} from '../data/layout';
import {entities} from '../game/registry';
import {useGame} from '../game/store';
import {useWallMode} from './realView';
import {resolveHit,selectObject} from '../content/selection';
import {PropBuilder,dressShelf,hashStr,type ShelfKind} from './props';
import {PALETTE} from '../data/themes';
import * as truc from './truc';

/* =====================================================================
 * Kitchen equipment authored in Blender (scripts/build-equipment-library.py),
 * one GLB per drawing item at its exact size. Static parts are merged per
 * material; hinge_* / drawer nodes stay live and follow the item's open state.
 * Items without a matching model keep the procedural version in Equipment.tsx.
 * ===================================================================== */

type Entry={file:string;catalogKey:string;w:number;d:number;h:number};
/** id -> one entry per size the item has across drawing revisions. */
const MODELS=manifest as unknown as Record<string,Entry[]>;
/** A model applies only while the item still has the size it was built for. */
export function modelFor(it:PlanItem):Entry|null{
 return (MODELS[it.id]||[]).find(m=>m.catalogKey===it.catalogKey&&Math.abs(m.w-it.w)<.006&&Math.abs(m.d-it.d)<.006&&Math.abs(m.h-it.h)<.006)||null;
}
export const modelledIds=new Set(plan.items.filter(it=>modelFor(it)).map(it=>it.id));
const OVERHEAD=new Set(['exhaust_hood']);

function isMoving(o:T.Object3D|null){while(o){if(/^(hinge_|drawer)/.test(o.name))return o;o=o.parent;}return null;}

/** What a storage rack holds, from its drawing id: dry goods, utensils, or general kitchen stock. */
const rackKind=(it:PlanItem):ShelfKind=>/utensil/.test(it.id)?'utensil':/1220|đồ khô/.test(it.id+it.name)?'dry':'kitchen';
/** Racks: the GLB carries placeholder pans, plates and tubs; replace them with labelled stock on the four slatted levels. */
function stockRack(root:T.Group,it:PlanItem){
 const pb=new PropBuilder(),seed=hashStr(it.id),kind=rackKind(it);
 for(let k=0;k<4;k++)dressShelf(pb,kind,-it.w/2+.04,it.w/2-.04,.166+k*.45,0,it.d-.06,k===3?.5:.4,seed+k*3);
 root.add(pb.finish());
}

/** Clone a loaded GLB, merge static meshes by material, tag moving parts. */
function prepare(scene:T.Group,it:PlanItem){
 const root=scene.clone(true);root.updateMatrixWorld(true);
 const inverse=root.matrixWorld.clone().invert();
 const bins=new Map<T.Material,T.BufferGeometry[]>();const drop:T.Mesh[]=[];
 const rack=it.catalogKey==='vented_shelf_4tier',skip:T.Mesh[]=[];
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  o.castShadow=true;o.receiveShadow=true;
  if(rack&&/^(gn_pan|plate|tub)/.test(o.name)){skip.push(o);return;}
  if(isMoving(o))return;
  const g=o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
  const flat=g.index?g.toNonIndexed():g;for(const k of Object.keys(flat.attributes))if(!['position','normal','uv'].includes(k))flat.deleteAttribute(k);
  if(!flat.getAttribute('uv'))flat.setAttribute('uv',new T.BufferAttribute(new Float32Array(flat.getAttribute('position').count*2),2));
  const m=o.material as T.Material;if(!bins.has(m))bins.set(m,[]);bins.get(m)!.push(flat);drop.push(o);
 });
 for(const o of [...drop,...skip])o.parent?.remove(o);
 // Glass hobs, black control strips and displays are modelled flush with the steel they sit in; pull them a hair
 // forward in depth so they win instead of striping.
 for(const m of bins.keys())if(m instanceof T.MeshStandardMaterial&&!m.polygonOffset&&(/glass|black|display|screen/i.test(m.name)||(m.metalness<.5&&m.color.getHSL({h:0,s:0,l:0}).l<.12))){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-2;}
 for(const [m,list] of bins){const geo=mergeGeometries(list);list.forEach(g=>g.dispose());if(!geo)continue;const mesh=new T.Mesh(geo,m);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);}
 const moving:T.Object3D[]=[];
 root.traverse(o=>{if(/^(hinge_|drawer)/.test(o.name)){o.userData.componentId='door';o.userData.rest=o.position.clone();moving.push(o);}});
 // Metal parts: brushed stainless grain in metres (box-projected UVs), keeping each part's tint.
 root.traverse(o=>{if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||o.material.metalness<=.5)return;
  const src=o.material;kit.metricUV(o.geometry);
  o.material=stainless('#'+src.color.getHexString(),Math.max(.16,src.roughness));});
 if(rack)stockRack(root,it);
 // Trúc: the pass faces the dining room, so it takes the room's walnut and the Nero Marquina top.
 if(PALETTE?.column==='bamboo'&&it.id==='k_pass')root.traverse(o=>{if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
  if(o.material.name==='oak'){kit.metricUV(o.geometry);o.material=kit.wood(PALETTE!.wood,.36);}
  else if(o.material.name==='stone'){kit.metricUV(o.geometry);o.material=truc.marble(1.2);}});
 return {root,moving};
}

function Model({it,entry}:{it:PlanItem;entry:Entry}){
 const {scene}=useGLTF(entry.file);
 const {root,moving}=useMemo(()=>prepare(scene,it),[scene,it]);
 const amount=useRef(0);
 useFrame((_,dt)=>{
  if(!moving.length)return;
  const open=!!entities.get(it.id)?.state.open;
  amount.current=T.MathUtils.damp(amount.current,open?1:0,7,dt);const a=amount.current;
  for(const o of moving){const n=o.name;
   if(n.startsWith('hinge_L'))o.rotation.y=-1.45*a;
   else if(n.startsWith('hinge_R'))o.rotation.y=1.45*a;
   else if(n.startsWith('hinge_B'))o.rotation.x=1.3*a;
   else if(n.startsWith('hinge_T'))o.rotation.x=-1.15*a;
   else if(n.startsWith('drawer'))o.position.z=(o.userData.rest as T.Vector3).z+it.d*.55*a;}
 });
 return <primitive object={root}/>;
}

export function EquipmentModels(){
 const selected=useGame(s=>s.selected);const cut=useWallMode()!=='full';
 const items=useMemo(()=>plan.items.filter(it=>modelledIds.has(it.id)),[]);
 const click=(e:ThreeEvent<MouseEvent>,id:string)=>{e.stopPropagation();if(e.delta>5)return;const hit=resolveHit(e.object,e.faceIndex);selectObject(id,hit?.component);};
 return <>{items.map(it=>{
  if(cut&&OVERHEAD.has(it.catalogKey))return null;
  return <group key={it.id} name={it.id} userData={{entityId:it.id}} position={toWorld(it.x,it.y,it.elevation||0)} rotation={[0,toWorldRotation(it.rot),0]} onClick={e=>click(e,it.id)}>
   <Suspense fallback={null}><Model it={it} entry={modelFor(it)!}/></Suspense>
   {selected===it.id&&(it.elevation||0)<1.25&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.012,0]} raycast={()=>null}><ringGeometry args={[Math.max(it.w,it.d)*.56,Math.max(it.w,it.d)*.58,40]}/><meshBasicMaterial color={'#f2c67c'} transparent opacity={.9} side={T.DoubleSide}/></mesh>}
  </group>;})}</>;
}
for(const it of plan.items){const e=modelFor(it);if(e)useGLTF.preload(e.file);}
