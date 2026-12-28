import {registerModelNodes} from '../interaction/models';
import {DynamicTransform} from './InteractionWorld';
import {Component,Suspense,useMemo,useEffect,type ReactNode} from 'react';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {useContent,resolveObject} from '../content/store';
import type {Vec3} from '../content/schema';
export class ModelBoundary extends Component<{children:ReactNode;label:string},{error:string|null}>{
 state={error:null as string|null};static getDerivedStateFromError(error:Error){return {error:error.message};}
 componentDidCatch(error:Error){console.error('Asset load failed',this.props.label,error.message);useContent.setState({errors:[...useContent.getState().errors,`Asset ${this.props.label}: ${error.message}`]});}
 render(){return this.state.error?null:this.props.children;}
}
export function AssetModel({uri,dimensions,id}:{uri:string;dimensions:Vec3;id?:string}){
 const gltf=useGLTF(uri);const model=useMemo(()=>{const root=clone(gltf.scene);root.updateMatrixWorld(true);const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());const wrapper=new T.Group();root.position.sub(new T.Vector3(center.x,box.min.y,center.z));wrapper.add(root);wrapper.scale.set(dimensions[0]/Math.max(size.x,.001),dimensions[1]/Math.max(size.y,.001),dimensions[2]/Math.max(size.z,.001));root.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;
  // The props' 'Satin steel' carries a sea-green tint that reads as painted plastic: stainless is a neutral grey.
  const m=o.material as T.MeshStandardMaterial;if(m?.name==='Satin steel'&&!m.userData.neutral){m.color.setRGB(.56,.57,.58);m.roughness=.34;m.metalness=.9;m.userData.neutral=true;}}});return wrapper;},[gltf,dimensions[0],dimensions[1],dimensions[2]]);
 useEffect(()=>{if(id){const names:string[]=[];model.traverse(o=>names.push(o.name));registerModelNodes(id,names);}},[model,id]);
 return <primitive object={model}/>;
}
export function ConfiguredObjects(){
 const pack=useContent(s=>s.pack);
 return <>{pack.instances.filter(i=>pack.definitions.find(d=>d.id===i.definitionId)?.asset.kind==='glb').map(i=>{const o=resolveObject(i.id,pack)!;return <DynamicTransform key={i.id+o.definition.asset.uri} id={i.id}><group scale={i.scale}><ModelBoundary label={i.id}><Suspense fallback={<mesh position={[0,.06,0]}><boxGeometry args={[.1,.1,.1]}/><meshBasicMaterial color="#d4c08a" wireframe/></mesh>}><AssetModel id={i.id} uri={o.definition.asset.uri} dimensions={[Number(o.properties.width),Number(o.properties.height),Number(o.properties.depth)]}/></Suspense></ModelBoundary></group></DynamicTransform>;})}</>;
}
