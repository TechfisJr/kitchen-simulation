import {useEffect,useRef,useMemo,type ReactNode} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {Html} from '@react-three/drei';
import * as T from 'three';
import {useGame} from '../game/store';
import {releasePointer} from '../ui/prefs';
import {useContent,resolveObject,objectPosition} from '../content/store';
import {resolveHit,selectionAllowed,selectObject,isObjectVisible} from '../content/selection';
import {filmTime} from './vnCast';
export function ObjectSelection({children}:{children:ReactNode}){
 const {scene,camera,gl}=useThree(),hover=useContent(s=>s.hovered),selected=useGame(s=>s.selected),mode=useGame(s=>s.camera);useContent(s=>s.revision);
 const centerTarget=useRef<ReturnType<typeof resolveHit>>(null);
 const timer=useRef(0),ray=useRef(new T.Raycaster()),pickables=useRef<T.Object3D[]>([]),center=useMemo(()=>new T.Vector2(),[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return;if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&useContent.getState().hovered&&useGame.getState().camera==='first'){selectObject(useContent.getState().hovered,centerTarget.current?.component||'body');releasePointer();}if(e.key==='Escape')selectObject(null);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 useFrame((_,dt)=>{
  // The walkthrough film drives a first-person camera: nothing is being aimed at, so no hover ring on the floor.
  if(filmTime()!==undefined){if(useContent.getState().hovered)useContent.getState().hover(null);return;}
  timer.current+=dt;if(mode!=='first'||timer.current<.15)return;timer.current=0;ray.current.setFromCamera(center,camera);ray.current.far=5;
  // Three raycasts invisible meshes too. Exclude hidden character rigs and
  // baked originals BEFORE intersection, rather than discarding hits afterward.
  const targets=pickables.current;targets.length=0;
  scene.traverseVisible(o=>{if(o instanceof T.Mesh&&!o.userData.selectionOverlay)targets.push(o);});
  let hit:null|ReturnType<typeof resolveHit>=null;
  for(const intersect of ray.current.intersectObjects(targets,false)){if(!isObjectVisible(intersect.object)||intersect.object.userData.selectionOverlay)continue;const resolved=resolveHit(intersect.object,intersect.faceIndex);if(resolved){hit=resolved;break;}if(intersect.object instanceof T.Mesh&&intersect.object.material instanceof T.MeshStandardMaterial&&intersect.object.material.opacity>.5)break;}
  centerTarget.current=hit;useContent.getState().hover(hit&&selectionAllowed(hit.id)?hit.id:null);
 });
 useEffect(()=>{gl.domElement.style.cursor=hover?'pointer':'default';return()=>{gl.domElement.style.cursor='default';};},[hover,gl]);
 const id=hover||selected,o=resolveObject(id),p=id?objectPosition(id):null;
 return <group onPointerMove={e=>{if(mode==='first')return;const hit=resolveHit(e.object,e.faceIndex);if(hit)e.stopPropagation();useContent.getState().hover(hit&&selectionAllowed(hit.id)?hit.id:null);}} onPointerLeave={()=>useContent.getState().hover(null)}>
  {children}
  {o&&p&&<group position={p} rotation={o.instance.rotation} userData={{selectionOverlay:true}}>
   <mesh rotation={[-Math.PI/2,0,0]} position={[0,.035,0]} raycast={()=>null}><ringGeometry args={[Math.max(Number(o.properties.width),Number(o.properties.depth))*.57,Math.max(Number(o.properties.width),Number(o.properties.depth))*.57+.025,48]}/><meshBasicMaterial color={hover?'#f1db9b':'#adcdbb'} transparent opacity={.85} depthWrite={false}/></mesh>
   {hover&&mode!=='first'&&<Html position={[0,Number(o.properties.height)+.17,0]} center style={{pointerEvents:'none'}}><div className="hover-name">{o.name}</div></Html>}
  </group>}
 </group>;
}
