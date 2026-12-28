import './shaderGuard';
import {SimulationClock,RuntimeTray,EquipmentEffects,AnchorOverlay} from './InteractionWorld';
import {cancelActor,request,held,body,isLabRunning} from '../interaction/engine';
import {ObjectSelection} from './ObjectSelection';
import {ConfiguredObjects} from './ConfiguredObjects';
import {useContent} from '../content/store';
import {GroundShadows} from './GroundShadows';
import {OrbitControls,OrthographicCamera} from '@react-three/drei';
import {useFrame,useThree} from '@react-three/fiber';
import {useEffect,useRef,useMemo,memo} from 'react';
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {useGame,locomote} from '../game/store';
import * as nav from '../game/navigation';
import * as shiftApi from '../service/sim';
import {ServiceWorld} from './ServiceWorld';
import {AmbientPeople} from './AmbientPeople';
import {LayoutGhosts,useLayoutEditor} from '../ui/LayoutEditor';
import {useView} from '../ui/mode';
import {usePrefs,useLook,useZoom,releasePointer} from '../ui/prefs';
import {resolveObject} from '../content/store';
import {selectObject} from '../content/selection';
import {plan,expand} from '../data/layout';
import {FLOOR} from '../data/building';
import {FloorShell} from './FloorShell';
import {climb,openNearPort,tickTravel,checkPorts,useTravel} from '../travel/travel';
import {TravellerHeight} from './TravellerHeight';
import {THEME,PALETTE} from '../data/themes';
import {ThemeDecor} from './ThemeDecor';
import {RealismFX,useRealism} from './RealismFX';
import {useLightingMode,getLightingPreset} from './lightingMode';
import {WindowView} from './WindowView';
import {CityScape} from './CityScape';
/** Realistic themes: warm fills over the dining room, lounge, sofa and bar (drawing metres). */
const DINING_FILLS=FLOOR.fills.map(p=>expand(...p));
const KITCHEN_LIGHTS=FLOOR.serviceLights.map(p=>expand(...p));
import {cameraClear} from '../game/navigation';
import {Equipment} from './Equipment';
import {AdaptiveResolution} from './AdaptiveResolution';
import {GlassLod} from './glassLod';
import {EquipmentModels} from './EquipmentModels';
import {Furniture} from './Furniture';
import {Architecture} from './Architecture';
import {Chefs} from './Chef';
function Lighting(){
 const {gl,scene}=useThree();const quality=useGame(s=>s.quality);
 const lightingMode=useLightingMode(s=>s.mode);
 const realismOn=useRealism(s=>s.on);
 const preset=getLightingPreset(lightingMode);
 const shadow=useRef({key:'',pose:'',until:1,next:0});
 useEffect(()=>{gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;return()=>{gl.shadowMap.autoUpdate=true;};},[gl]);
 useEffect(()=>{gl.shadowMap.needsUpdate=true;},[gl,lightingMode]);
 useFrame(({clock})=>{
  const g=useGame.getState(),t=clock.elapsedTime,key=g.camera+g.revision+g.quality+lightingMode,pose=g.chefs.map(c=>c.position.join(',')).join('|');
  if(key!==shadow.current.key){shadow.current.key=key;shadow.current.until=t+1;}
  if(pose!==shadow.current.pose){shadow.current.pose=pose;shadow.current.until=t+.2;}
  if(t<shadow.current.until&&t>=shadow.current.next){gl.shadowMap.needsUpdate=true;shadow.current.next=t+.08;}
 });
 useEffect(()=>{const pmrem=new T.PMREMGenerator(gl),room=new RoomEnvironment();const env=pmrem.fromScene(room,.04);scene.environment=env.texture;room.dispose();pmrem.dispose();return()=>{scene.environment=null;env.dispose();};},[gl,scene]);
 useEffect(()=>{
  if(!realismOn){
   scene.environmentIntensity=preset.env;
   gl.toneMapping=PALETTE?T.AgXToneMapping:T.ACESFilmicToneMapping;
   gl.toneMappingExposure=preset.exposure;
  }
 },[gl,scene,preset.env,preset.exposure,realismOn]);
 const cx=plan.room.width/2,cz=plan.room.depth/2;
 const high=quality==='high';
 const lampColor=PALETTE?.lamp||'#ffdca6';
 return <><hemisphereLight args={[preset.sky,preset.ground,preset.hemi]}/><ambientLight intensity={preset.ambient}/>
  {preset.diningFill>0&&DINING_FILLS.map((p,i)=><pointLight key={'f'+i} position={[p[0],2.72,p[1]]} intensity={preset.diningFill} distance={8.5} decay={1.75} color={lampColor}/>)}
  <directionalLight position={PALETTE?[cx+13,18,cz+14]:[cx-9,24,cz+12]} target-position={[cx,0,cz]} intensity={preset.keyIntensity} color={preset.key} castShadow={high} shadow-mapSize={high?[4096,4096]:[2048,2048]} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={11} shadow-camera-bottom={-11} shadow-camera-far={65} shadow-bias={-.00025} shadow-normalBias={.022} shadow-radius={3.2}/>
  <directionalLight position={PALETTE?[cx-12,11,cz-10]:[cx+14,12,cz-10]} intensity={preset.fillIntensity} color={preset.fill}/>
  {KITCHEN_LIGHTS.map((p,i)=><pointLight key={i} position={[p[0],2.6,p[1]]} intensity={preset.kitchenFill} distance={5.5} decay={1.6} color={lightingMode==='dark'?'#fff2e0':'#f4f7ff'}/>)}
 </>;
}
function PathPreview(){
 // Reuse the GPU buffer: walking changes points, not the React scene tree.
 const route=useMemo(()=>{
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3072),3).setUsage(T.DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const line=new T.Line(geometry,new T.LineBasicMaterial({color:'#c5a862',transparent:true,opacity:.7}));
  line.frustumCulled=false;line.raycast=()=>{};return line;
 },[]);
 const goal=useRef<T.Mesh>(null);
 useEffect(()=>()=>{route.geometry.dispose();route.material.dispose();},[route]);
 useFrame(()=>{
  const g=useGame.getState(),chef=g.chefs.find(c=>c.id===g.activeChef)!;
  route.visible=chef.path.length>0;if(goal.current)goal.current.visible=route.visible;
  if(!route.visible)return;
  const count=chef.path.length+1;
  let attr=route.geometry.getAttribute('position') as T.BufferAttribute;
  if(attr.count<count){attr=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);route.geometry.setAttribute('position',attr);}
  attr.setXYZ(0,chef.position[0],.045,chef.position[1]);
  chef.path.forEach((p,i)=>attr.setXYZ(i+1,p[0],.045,p[1]));
  attr.needsUpdate=true;route.geometry.setDrawRange(0,count);
  const last=chef.path.at(-1)!;goal.current?.position.set(last[0],.04,last[1]);
 });
 return <><primitive object={route}/><mesh ref={goal} visible={false} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.12,.17,24]}/><meshBasicMaterial color="#e3bf70"/></mesh></>;
}
function CameraRig(){
 const {camera,gl,size}=useThree(),setEvents=useThree(s=>s.setEvents),mode=useGame(s=>s.camera),focus=useGame(s=>s.focus),focusVersion=useGame(s=>s.focusVersion),viewScale=useGame(s=>s.viewScale);
 const controls=useRef<any>(null),keys=useRef(new Set<string>()),view=useRef({yaw:0,pitch:.24,drag:false}),previous=useRef(''),input=useRef({forward:0,turn:0,side:0}),rig=useRef({ready:false,distance:2.6,look:new T.Vector3()});
 const topZoomRef=useRef(1);const topZoom=viewScale<15?Math.min(size.width/10,(size.height-220)/7):Math.min((size.width-350)/(plan.room.width+2),(size.height-285)/(plan.room.depth+.6));
 useEffect(()=>{
  const state=useGame.getState(),chef=state.chefs.find(c=>c.id===state.activeChef)!;
  if(mode==='first'||mode==='third'){view.current.yaw=chef.yaw;view.current.pitch=mode==='first'?.02:.5;}
  camera.up.set(0,1,0);
  if(camera instanceof T.PerspectiveCamera){camera.fov=mode==='third'?62:mode==='first'?68:46;camera.updateProjectionMatrix();}
  if(mode==='isometric'){camera.position.set(focus[0]+viewScale*.76,viewScale,focus[1]+viewScale*.96);camera.lookAt(focus[0],0,focus[1]);}
  if(mode==='top'){camera.up.set(0,0,-1);camera.position.set(focus[0],30,focus[1]);camera.lookAt(focus[0],0,focus[1]);}
  if(controls.current){controls.current.target.set(focus[0],0,focus[1]);controls.current.update();}
 },[mode,camera,focusVersion]);
 topZoomRef.current=topZoom;
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{if((shiftApi.shiftActive()||useLayoutEditor.getState().active)&&!['1','2','3','4','escape','f','tab'].includes(e.key.toLowerCase()))return;if(['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return;if(useContent.getState().mode==='studio')return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','tab',' '].includes(k))e.preventDefault();keys.current.add(k);if(e.repeat)return;const g=useGame.getState();if(k==='tab')g.switchChef();if(k==='g'){const items=held(g.activeChef);if(items.length)request({action:g.selected&&g.selected!==items[0]?'place':'release',actor:g.activeChef,target:g.selected&&g.selected!==items[0]?g.selected:items[0],secondary:items[0]});else if(g.selected)request({action:'grab',actor:g.activeChef,target:g.selected});}if(k==='e'){const aimed=mode==='first'?useContent.getState().hovered:null,target=aimed||g.selected;
   // At a lift or stair, E opens its floor panel (unless a door or fridge is aimed at).
   if(!(target&&resolveObject(target)?.definition.capabilities.includes('openable'))&&openNearPort())return;
   if(target){const o=resolveObject(target);
    // Openable things (doors, fridges) toggle directly; anything else opens its action panel and frees the cursor.
    if(o?.definition.capabilities.includes('openable'))request({action:body(target)?.states.open?'close':'open',actor:g.activeChef,target});
    else{selectObject(target,'body');releasePointer();}}}if(k==='escape'){shiftApi.useShift.getState().place(null);cancelActor(g.activeChef);g.cancel();}if(k==='f'){const c=g.chefs.find(c=>c.id===g.activeChef)!;g.focusAt(c.position);}if(['1','2','3','4'].includes(k))g.setCamera((['isometric','third','first','top']as const)[+k-1]);};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());const blur=()=>{keys.current.clear();view.current.drag=false;};
  // First-person mouse look: click the scene to capture the mouse (pointer lock), move to look, Esc releases.
  // Touchpad users can keep the drag style in Settings. While captured, 3D pointer events are paused so the
  // stale cursor position cannot select objects or send the chef walking; aiming uses the screen centre.
  const lockMode=()=>mode==='first'&&usePrefs.getState().lookMode==='lock'&&!useLook.getState().unsupported;
  const locked=()=>document.pointerLockElement===gl.domElement;
  const pointerDown=(e:PointerEvent)=>{if(e.button!==0)return;
   if(lockMode()){
    // Captured: a left click selects whatever the crosshair is on, then frees the cursor for the panel.
    if(locked()){const aimed=useContent.getState().hovered;if(aimed){selectObject(aimed,'body');releasePointer();}return;}
    if(!shiftApi.shiftActive()&&useView.getState().view==='explore'){setEvents({enabled:false});try{const r=gl.domElement.requestPointerLock() as unknown;if(r instanceof Promise)r.catch(lockFailed);}catch{lockFailed();}}return;}
   if(mode==='first'||mode==='third'){view.current.drag=true;gl.domElement.setPointerCapture(e.pointerId);}};
  const pointerUp=()=>{view.current.drag=false;};
  const pointerMove=(e:PointerEvent)=>{const p=usePrefs.getState(),limit=p.pitchLimit*Math.PI/180;
   if(locked()){const k=p.sensitivity;view.current.yaw-=e.movementX*.0022*k;view.current.pitch=T.MathUtils.clamp(view.current.pitch+e.movementY*.0022*k*(p.invertY?-1:1),-limit,limit);return;}
   if(view.current.drag){view.current.yaw-=e.movementX*.004*p.sensitivity;view.current.pitch=T.MathUtils.clamp(view.current.pitch+e.movementY*.003*p.sensitivity*(p.invertY?-1:1),mode==='first'?-limit:-.65,mode==='first'?limit:1.2);}};
  const lockFailed=()=>{setEvents({enabled:true});if(!useLook.getState().unsupported){useLook.setState({unsupported:true});useGame.setState({message:'Trình duyệt này không cho khóa chuột · đã chuyển sang kéo chuột để nhìn, nhấp vật để chọn.'});}};
  const lockChange=()=>{const on=locked();useLook.setState({locked:on});setEvents({enabled:!on});if(!on)keys.current.clear();};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);gl.domElement.addEventListener('pointerdown',pointerDown);window.addEventListener('pointerup',pointerUp);window.addEventListener('pointermove',pointerMove);document.addEventListener('pointerlockchange',lockChange);document.addEventListener('pointerlockerror',lockFailed);
  return()=>{blur();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);gl.domElement.removeEventListener('pointerdown',pointerDown);window.removeEventListener('pointerup',pointerUp);window.removeEventListener('pointermove',pointerMove);document.removeEventListener('pointerlockchange',lockChange);document.removeEventListener('pointerlockerror',lockFailed);
   if(locked())releasePointer();setEvents({enabled:true});useLook.setState({locked:false});};
 },[mode,gl,setEvents]);
 // Zoom buttons in the HUD: dolly the orbit camera (overview) or scale the orthographic plan view.
 useEffect(()=>{
  const ref=35;
  const percent=()=>{if(mode==='top')return Math.round(camera.zoom/Math.max(1e-3,topZoomRef.current)*100);const c=controls.current;if(mode!=='isometric'||!c)return 100;return Math.round(ref/camera.position.distanceTo(c.target)*100);};
  const report=()=>{const p=percent();if(p!==useZoom.getState().percent)useZoom.setState({percent:p});};
  const zoom=(f:number)=>{const c=controls.current;
   if(mode==='top'){camera.zoom=T.MathUtils.clamp(camera.zoom*f,15,160);camera.updateProjectionMatrix();c?.update();}
   else if(mode==='isometric'&&c){const off=camera.position.clone().sub(c.target),d=T.MathUtils.clamp(off.length()/f,2.5,55);camera.position.copy(c.target).add(off.setLength(d));c.update();}
   report();};
  useZoom.setState({zoom});const c=controls.current;c?.addEventListener('change',report);const t=window.setTimeout(report,60);
  return()=>{c?.removeEventListener('change',report);window.clearTimeout(t);};
 },[mode,camera,focusVersion]);
 useFrame((_,delta)=>{
  // Debug: window.__camPose={p:[x,y,z],t:[x,y,z]} pins the camera (render checks from fixed viewpoints).
  {const pose=(window as any).__camPose;if(pose){camera.position.set(pose.p[0],pose.p[1],pose.p[2]);camera.lookAt(pose.t[0],pose.t[1],pose.t[2]);return;}}
  const dt=Math.min(delta,.05),g=useGame.getState(),k=keys.current;
  // In immersive views, left/right steer the heading instead of strafing.
  const immersive=mode==='first'||mode==='third';
  const currentChef=g.chefs.find(c=>c.id===g.activeChef)!;
  if(previous.current!==g.activeChef){previous.current=g.activeChef;view.current.yaw=currentChef.yaw;}
  const forward=Number(k.has('w')||k.has('arrowup'))-Number(k.has('s')||k.has('arrowdown'));
  // Góc nhìn mắt: chuột quay đầu, A/D bước ngang, ←/→ vẫn quay. Theo sau: A/D quay như cũ.
  const fps=mode==='first';
  const horizontal=fps?Number(k.has('arrowright'))-Number(k.has('arrowleft')):Number(k.has('d')||k.has('arrowright'))-Number(k.has('a')||k.has('arrowleft'));
  const side=fps?Number(k.has('d'))-Number(k.has('a')):0;
  const editing=!!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  if(editing)k.clear();
  // Ease raw key state so starts, stops and turns ramp instead of snapping.
  const ease=(v:number,target:number)=>T.MathUtils.damp(v,target,target===0?11:7,dt);
  input.current.forward=ease(input.current.forward,editing?0:forward);input.current.turn=ease(input.current.turn,editing?0:horizontal);input.current.side=ease(input.current.side,editing?0:side);
  if(Math.abs(input.current.forward)<.02&&!forward)input.current.forward=0;if(Math.abs(input.current.turn)<.02&&!horizontal)input.current.turn=0;if(Math.abs(input.current.side)<.02&&!side)input.current.side=0;
  const smoothForward=input.current.forward,smoothTurn=input.current.turn;
  if(immersive&&!editing&&useContent.getState().mode!=='studio')view.current.yaw=T.MathUtils.euclideanModulo(view.current.yaw-smoothTurn*1.9*dt+Math.PI,Math.PI*2)-Math.PI;
  const strafe=fps?input.current.side:immersive?0:smoothTurn;
  const dir=new T.Vector3();if(immersive)dir.set(Math.sin(view.current.yaw),0,Math.cos(view.current.yaw));else if(mode==='top')dir.set(0,0,-1);else{camera.getWorldDirection(dir);dir.y=0;dir.normalize();}
  // During a shift the simulation owns every character; the layout editor owns the arrow keys.
  tickTravel(delta);
  if(g.locked){keys.current.clear();input.current.forward=input.current.turn=input.current.side=0;
   const c=useGame.getState().chefs.find(c=>c.id===g.activeChef)!,d=T.MathUtils.euclideanModulo(c.yaw-view.current.yaw+Math.PI,Math.PI*2)-Math.PI;if(immersive)view.current.yaw+=d*(1-Math.exp(-5*dt));}
  else if(shiftApi.shiftActive()||useLayoutEditor.getState().active){keys.current.clear();input.current.forward=input.current.turn=0;}
  else if(useContent.getState().mode==='studio'){keys.current.clear();if(isLabRunning())g.tick(dt);}
  else if(!editing&&(smoothForward||strafe||(immersive&&view.current.drag))){
   g.moveDirect(smoothForward*dir.z+strafe*dir.x,smoothForward*dir.x-strafe*dir.z,dt,k.has('shift'),immersive?view.current.yaw:undefined);
  }else g.tick(dt);
  const chef=useGame.getState().chefs.find(c=>c.id===g.activeChef)!;const[x,z]=chef.position,rise=climb.id===chef.id?climb.y:0;
  if(mode==='first'){const eye=(chef.seatedAt?1.19:1.62)+rise;camera.position.set(x,eye,z);camera.lookAt(x+Math.sin(view.current.yaw),eye-Math.tan(view.current.pitch),z+Math.cos(view.current.yaw));}
  if(mode==='third'){
   // Follow the chef's heading softly when walking a clicked path; keep the boom clear of tall fixtures.
   const behind=T.MathUtils.euclideanModulo(chef.yaw-view.current.yaw+Math.PI,Math.PI*2)-Math.PI;
   if(!view.current.drag&&!horizontal&&chef.path.length)view.current.yaw+=T.MathUtils.clamp(behind,-dt*2.2,dt*2.2);
   // Over-the-shoulder boom: raised and offset to the right so the work surface ahead stays visible
   // even when a partition wall limits how far back the camera can go.
   const yaw=view.current.yaw,pitch=view.current.pitch,fx=Math.sin(yaw),fz=Math.cos(yaw),rx=-fz,rz=fx,shoulder=.32;
   const boom=(d:number):[number,number,number]=>[x-fx*d+rx*shoulder*Math.min(1,d/1.2),1.75+rise+Math.sin(pitch)*d,z-fz*d+rz*shoulder*Math.min(1,d/1.2)];
   let distance=.35;
   // Taking a lift or stair, the boom ignores the shaft itself (it would push the camera into the head) and only stays inside the floor.
   const ride=g.locked;for(let d=.35;d<=3.4;d+=.06){const [cx,h,cz]=boom(d);if(ride?!nav.insidePlan(cx,cz)||(rise===0&&!cameraClear(cx,cz,Math.min(h,2.9))&&d>1.6):!cameraClear(cx,cz,Math.min(h,2.9)))break;distance=d;}
   const r=rig.current;
   // Pull in fast when something intrudes, ease back out slowly.
   r.distance=!r.ready?distance:distance<r.distance?T.MathUtils.damp(r.distance,distance,18,dt):T.MathUtils.damp(r.distance,distance,3,dt);
   const goal=new T.Vector3(...boom(r.distance));goal.y=Math.min(goal.y,2.95+rise);
   const ahead=T.MathUtils.clamp(1.6-r.distance*.35,.5,1.3),look=new T.Vector3(x+fx*ahead,1.05+rise,z+fz*ahead);
   if(!r.ready){camera.position.copy(goal);r.look.copy(look);r.ready=true;}
   else{camera.position.lerp(goal,1-Math.exp(-14*dt));r.look.lerp(look,1-Math.exp(-16*dt));}
   camera.lookAt(r.look);
  }else rig.current.ready=false;
 // Advance movement before actor meshes and held objects read the pose.
 },-1);
 return <>{mode==='top'&&<OrthographicCamera makeDefault position={[plan.room.width/2,30,plan.room.depth/2]} rotation={[-Math.PI/2,0,0]} zoom={topZoom} near={.05} far={150}/>}{(mode==='isometric'||mode==='top')&&<OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.12} target={[focus[0],0,focus[1]]} enableRotate={mode==='isometric'} minDistance={2.5} maxDistance={55} minZoom={15} maxZoom={160} maxPolarAngle={mode==='top'?Math.PI:Math.PI*.46} minPolarAngle={mode==='top'?0:.15} screenSpacePanning={mode==='top'}/>}</>;
}
function Telemetry(){const {gl,scene,camera,controls}=useThree();useEffect(()=>{(window as any).__kitchen={floor:FLOOR.id,theme:THEME.id,plan,game:useGame,travel:useTravel,checkPorts,nav,locomote,shift:shiftApi,view:useView,editor:useLayoutEditor,renderer:gl,scene,getCamera:()=>camera,getControls:()=>controls};return()=>{delete (window as any).__kitchen;};},[gl,scene,camera,controls]);return null;}
export const Scene=memo(function Scene(){return <><Lighting/>{!FLOOR.decor&&<ThemeDecor/>}<ObjectSelection>{FLOOR.decor?<FloorShell decor={FLOOR.decor}/>:<Architecture/>}<GroundShadows/><Furniture/><Equipment/><EquipmentModels/><ConfiguredObjects/><RuntimeTray/><EquipmentEffects/><AnchorOverlay/><TravellerHeight><Chefs/></TravellerHeight><PathPreview/><LayoutGhosts/></ObjectSelection><ServiceWorld/><AmbientPeople/><CameraRig/><SimulationClock/><Telemetry/><WindowView/><CityScape/><RealismFX/><AdaptiveResolution/><GlassLod/></>;});
