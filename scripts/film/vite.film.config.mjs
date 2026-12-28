// Film server: the app as-is, plus camera/storey hooks injected at serve time (no source file is changed).
// npx vite --config scripts/film/vite.film.config.mjs
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');

/** [file suffix, anchor, replacement]: every anchor must be found, or the server refuses the file. */
const PATCHES=[
 ['src/ui/BuildingView.tsx','const set=useBuilding.setState;',
  'const set=useBuilding.setState;(window as any).__building=useBuilding;'],
 // Storey heights: the film computes them per frame (deterministic, no real-time damping).
 ['src/ui/BuildingView.tsx','useFrame((_,dt)=>{const g=group.current;if(!g)return;',
  'useFrame((_,dt)=>{const g=group.current;if(!g)return;{const F=(window as any).__filmStorey;if(F){const s=F(index,floor.id,elevationOf(floor.id));g.position.y=s.y;g.visible=s.visible!==false&&on;return;}}'],
 // Camera: window.__bldPose={p,t,fov} pins the building camera.
 ['src/ui/BuildingView.tsx','useFrame((_,dt)=>{const g=goal.current,c=controls.current;',
  'useFrame((_,dt)=>{(window as any).__bldInvalidate=invalidate;(window as any).__bldCam=camera;{const fp=(window as any).__bldPose;if(fp){goal.current=null;const cam=camera as T.PerspectiveCamera;if(fp.fov&&cam.fov!==fp.fov){cam.fov=fp.fov;cam.updateProjectionMatrix();}camera.position.set(fp.p[0],fp.p[1],fp.p[2]);if(controls.current){controls.current.enabled=false;controls.current.target.set(fp.t[0],fp.t[1],fp.t[2]);}camera.lookAt(fp.t[0],fp.t[1],fp.t[2]);return;}}const g=goal.current,c=controls.current;'],
 // Lift-core lines follow the app's gap, not the film's storey heights: off while filming.
 ['src/ui/BuildingView.tsx','if(!split||drawn.length<2)return null;',
  'if(!split||drawn.length<2||(window as any).__filmStorey)return null;'],
 // The basement is below grade: with the storeys pulled apart, drop the plinth and lower the paving under it.
 ['src/ui/BuildingView.tsx','function GroundPlane(){','function GroundPlane(){const __split=useBuilding(s=>s.split);'],
 ['src/ui/BuildingView.tsx','<mesh geometry={plinth}','<mesh visible={!__split} geometry={plinth}'],
 ['src/ui/BuildingView.tsx','<mesh position={[CX,STREET,CZ]}','<mesh position={[CX,__split?-4.3:STREET,CZ]}'],
 // Floor camera: also accept a field of view.
 // Walkthrough: the floor definition (named zones) and the drawing → world mapping.
 ['src/world/Scene.tsx',"import {plan,expand} from '../data/layout';","import {plan,expand} from '../data/layout';import {VERSION as __VERSION} from '../data/versions';"],
 ['src/world/Scene.tsx','(window as any).__kitchen={floor:FLOOR.id,','(window as any).__kitchen={def:__VERSION,expand,floor:FLOOR.id,'],
 ['src/world/Scene.tsx','{const pose=(window as any).__camPose;if(pose){',
  '{const pose=(window as any).__camPose;if(pose){if(pose.fov&&camera instanceof T.PerspectiveCamera&&camera.fov!==pose.fov){camera.fov=pose.fov;camera.updateProjectionMatrix();}'],
];
const film={name:'film-hooks',enforce:'pre',transform(code,id){
 const file=id.split('?')[0].replace(/\\/g,'/');let out=code;
 for(const [suffix,anchor,rep] of PATCHES){if(!file.endsWith(suffix))continue;if(!out.includes(anchor))throw new Error(`film hook anchor missing in ${suffix}: ${anchor.slice(0,60)}`);out=out.replace(anchor,rep);}
 return out===code?null:out;}};
export default {root,plugins:[film],cacheDir:path.join(root,'node_modules/.vite-film'),server:{port:5181,strictPort:true,host:'127.0.0.1',
 // No hot reload: a source edit made while a film renders must not remount the scene mid-shot.
 // Every floor page is loaded fresh, so it still gets the latest code.
 hmr:false},clearScreen:false};
