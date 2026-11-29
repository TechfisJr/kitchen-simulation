import {Suspense,useMemo,useEffect,useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {Bounds,OrbitControls} from '@react-three/drei';
import * as T from 'three';
import {AssetModel,ModelBoundary} from '../world/ConfiguredObjects';
import type {ResolvedObject} from '../content/schema';
function ExistingModel({id}:{id:string}){
 const [ready,setReady]=useState(0);useEffect(()=>{const timer=window.setInterval(()=>{const scene=(window as unknown as {__kitchen?:{scene:T.Scene}}).__kitchen?.scene;if(scene?.getObjectByName(id)){setReady(n=>n+1);clearInterval(timer);}},150);return()=>clearInterval(timer);},[id]);
 const clone=useMemo(()=>{const scene=(window as unknown as {__kitchen?:{scene:T.Scene}}).__kitchen?.scene;const source=scene?.getObjectByName(id);if(!source)return null;const copy=source.clone(true);copy.position.set(0,0,0);copy.rotation.set(0,0,0);copy.traverse(o=>{o.visible=true;if(o instanceof T.Mesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});return copy;},[id,ready]);
 useEffect(()=>()=>{clone?.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});},[clone]);
 return clone?<primitive object={clone}/>:null;
}
export function ObjectPreview({object:o,anchors=[],slots=[]}:{object:ResolvedObject;anchors?:{id:string;position:[number,number,number];rotation:[number,number,number]}[];slots?:{id:string;position:[number,number,number];size:[number,number,number]}[]}){return <div className="object-preview" aria-label={'Mô hình 3D '+o.name}>
 <Canvas key={o.instance.id+o.definition.asset.uri} dpr={1} camera={{position:[3,2,4],fov:40}} frameloop="demand"><color attach="background" args={['#203c36']}/><ambientLight intensity={1.7}/><directionalLight position={[3,5,4]} intensity={2.5}/><ModelBoundary label={o.instance.id}><Suspense fallback={null}><Bounds fit clip observe margin={1.4}><group>{o.definition.asset.kind==='glb'?<AssetModel uri={o.definition.asset.uri} dimensions={[Number(o.properties.width),Number(o.properties.height),Number(o.properties.depth)]}/>:<ExistingModel id={o.instance.id}/>}{anchors.map(a=><group key={a.id} position={a.position} rotation={a.rotation}><mesh><sphereGeometry args={[.025,10,8]}/><meshBasicMaterial color="#ffce72" depthTest={false}/></mesh><axesHelper args={[.12]}/></group>)}{slots.map(s=><mesh key={s.id} position={s.position}><boxGeometry args={[s.size[0],.025,s.size[2]]}/><meshBasicMaterial color="#77cfa5" wireframe/></mesh>)}</group></Bounds></Suspense></ModelBoundary><OrbitControls makeDefault enablePan={false}/></Canvas>
 <div className="anchor-legend">{anchors.map(a=><span key={a.id}>● {a.id} </span>)}</div><small>Kéo để xoay · cuộn để phóng</small></div>;}
