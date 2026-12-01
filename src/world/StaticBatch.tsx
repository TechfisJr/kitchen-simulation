import {useLayoutEffect,useRef,type ReactNode} from 'react';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {selectObject} from '../content/selection';
// Bake only immutable meshes. Animated pivots and selection overlays stay independent.
export function StaticBatch({children,version}:{children:ReactNode;version:string}){
 const root=useRef<T.Group>(null);
 useLayoutEffect(()=>{
  const parent=root.current!;parent.updateWorldMatrix(true,true);const inverse=parent.matrixWorld.clone().invert();
  const bins=new Map<string,{material:T.Material;geometries:T.BufferGeometry[];ranges:{end:number;id:string}[];faces:number}>();const originals:{mesh:T.Mesh;raycast:T.Mesh['raycast']}[]=[];
  parent.traverse(o=>{
   if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
   let p:T.Object3D|null=o,id='',skip=false;while(p&&p!==parent){if(p.userData.batchSkip||!p.visible)skip=true;if(p.userData.entityId)id=p.userData.entityId;else if(p.name&&!id)id=p.name;p=p.parent;}if(skip)return;
   const cell=o.getWorldPosition(new T.Vector3());
   const m=o.material,key=[Math.floor(cell.x/6),Math.floor(cell.z/6),m.color.getHex(),m.metalness,m.roughness,m.map?.uuid||'',m.transparent,m.opacity,m.side,m.emissive.getHex(),m.emissiveIntensity,m.emissiveMap?.uuid||'',m.alphaTest].join('|');
   if(!bins.has(key))bins.set(key,{material:m,geometries:[],ranges:[],faces:0});const bin=bins.get(key)!;
   const geo=o.geometry.clone();geo.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
   // Normalize indexed/non-indexed attributes before merging.
   const flat=geo.index?geo.toNonIndexed():geo;if(flat!==geo)geo.dispose();
   for(const name of Object.keys(flat.attributes))if(!['position','normal','uv'].includes(name))flat.deleteAttribute(name);
   if(!flat.getAttribute('uv'))flat.setAttribute('uv',new T.BufferAttribute(new Float32Array(flat.getAttribute('position').count*2),2));
   bin.geometries.push(flat);bin.faces+=flat.getAttribute('position').count/3;bin.ranges.push({end:bin.faces,id});originals.push({mesh:o,raycast:o.raycast});o.visible=false;o.raycast=()=>{};
  });
  const baked=new T.Group();baked.userData.batchSkip=true;
  for(const bin of bins.values()){const geo=mergeGeometries(bin.geometries);bin.geometries.forEach(g=>g.dispose());if(!geo)continue;geo.computeBoundingSphere();const mesh=new T.Mesh(geo,bin.material);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.pickRanges=bin.ranges;baked.add(mesh);}parent.add(baked);
  return()=>{parent.remove(baked);baked.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});originals.forEach(o=>{o.mesh.visible=true;o.mesh.raycast=o.raycast;});};
 },[version]);
 return <group ref={root} onClick={e=>{const ranges=e.object.userData.pickRanges;if(!ranges)return;e.stopPropagation();if(e.delta>5)return;const id=ranges.find((r:{end:number})=>(e.faceIndex??0)<r.end)?.id;if(id)selectObject(id);}}>{children}</group>;
}
