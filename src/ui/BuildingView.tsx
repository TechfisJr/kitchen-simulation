import {useEffect,useMemo,useRef,useState} from 'react';
import {create} from 'zustand';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {Edges,Html,Line,OrbitControls,useProgress} from '@react-three/drei';
import {EffectComposer,N8AO,SMAA,ToneMapping} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import type {OrbitControls as Orbit} from 'three-stdlib';
import * as T from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {activeVersion,elevationOf,FLOOR,FLOORS,floorLabel,hasDrawing,setFloor} from '../data/building';
import type {FinishKind,FloorDef} from '../data/floors/types';
import {metricGeometry} from '../world/Architecture';
import {pbr} from '../world/pbr';
import {CUT,SLAB,WALL,areaOf,planOf,shaftsOf,shapeOf,storeyModel,type Finish,type P2} from '../world/buildingModel';
import * as photo from '../world/photo';
import {Icon} from './Icon';
import {useView} from './mode';
import {LoadingScreen} from './LoadingScreen';
import './building.css';

/* =====================================================================
 * The whole building: every storey of data/building.ts stacked on its real level in the shared
 * frame, closed up or pulled apart. Storeys without a drawing keep their place as a tinted ghost.
 * ===================================================================== */

type Shot='perspective'|'street'|'top';
interface BuildingState{split:boolean;gap:number;hidden:string[];picked:string|null;hover:string|null;shot:Shot;shotSeq:number}
const useBuilding=create<BuildingState>(()=>({split:true,gap:5,hidden:[],picked:FLOOR.id,hover:null,shot:'perspective',shotSeq:0}));
const set=useBuilding.setState;
const TOP=FLOORS.length-1,STREET=Math.min(0,...FLOORS.map(f=>f.decor?.exterior?.street??0));
/** Outline of a storey; one without a drawing borrows the nearest drawn storey above it, else below. */
function outlineOf(i:number):P2[]{
 for(const f of [FLOORS[i],...FLOORS.slice(i+1),...FLOORS.slice(0,i).reverse()])if(hasDrawing(f))return planOf(f).room.walls as P2[];
 return [[0,0],[20,0],[20,18],[0,18]];
}
const OUTLINES=FLOORS.map((_,i)=>outlineOf(i));
const xs=OUTLINES.flat().map(p=>p[0]),ys=OUTLINES.flat().map(p=>p[1]);
const CX=(Math.min(...xs)+Math.max(...xs))/2,CZ=(Math.min(...ys)+Math.max(...ys))/2;
const signed=(v:number)=>(v<0?'−':v>0?'+':'±')+Math.abs(v).toFixed(2);

/* ---------- materials: fixed colours, independent of the theme of the open floor ---------- */
let mats:Record<Finish,T.Material>|null=null;
const materials=()=>mats??=({
 wall:pbr('beige_wall_001',{color:'#e9e0cf',roughness:.9,normalScale:.2}),
 facade:pbr('marble_01',{color:'#d8ccb4',roughness:.65,period:2.4}),
 cap:new T.MeshStandardMaterial({color:'#2a2420',roughness:.8}),
 wood:pbr('american_walnut_veneer',{color:'#7a583c',roughness:.5}),
 dark:pbr('black_oak_veneer',{color:'#3a2c22',roughness:.5}),
 stone:new T.MeshPhysicalMaterial({map:photo.photoMap('portoro'),color:new T.Color(2.4,2.1,1.7),roughness:.3,clearcoat:.4}),
 steel:new T.MeshStandardMaterial({color:'#b9c0c2',metalness:.75,roughness:.34}),
 white:new T.MeshStandardMaterial({color:'#efeae0',roughness:.4}),
 fabric:new T.MeshStandardMaterial({color:'#cbb894',roughness:.9}),
 leather:new T.MeshStandardMaterial({color:'#a4652f',roughness:.6}),
 brass:new T.MeshStandardMaterial({color:'#b8935a',metalness:.9,roughness:.35}),
 glow:new T.MeshStandardMaterial({color:'#ffd9a0',emissive:'#ffc57a',emissiveIntensity:2.4}),
 green:new T.MeshStandardMaterial({color:'#4c6f3e',roughness:.85}),
 frame:new T.MeshStandardMaterial({color:'#2b241e',metalness:.4,roughness:.45}),
 glass:new T.MeshPhysicalMaterial({color:'#bcd0d2',transparent:true,opacity:.2,depthWrite:false,roughness:.05,clearcoat:1,side:T.DoubleSide}),
 shaft:pbr('beige_wall_001',{color:'#8f9aa0',roughness:.85,normalScale:.2}),
 granite:pbr('terrazzo_tiles',{color:'#a49b8d',roughness:.6,period:1.2}),
} as Record<Finish,T.Material>);
type Ground=FinishKind|'oak'|'walnut'|'kitchen'|'wc';
const finish=(k:Ground):T.MeshPhysicalMaterial=>{switch(k){
 case 'carpet':{const m=photo.carpet().clone();m.color.setRGB(1.3,1.3,1.6);return m;}
 case 'portoro':return materials().stone.clone() as T.MeshPhysicalMaterial;
 case 'herringbone':return pbr('herringbone_parquet',{color:'#8a6244',roughness:.5,period:2.4}).clone();
 case 'plank':case 'walnut':return pbr('oak_wood_planks',{color:'#7d5a40',roughness:.55}).clone();
 case 'oak':return pbr('oak_wood_planks',{color:'#b48a5c',roughness:.55}).clone();
 case 'kitchen':return pbr('anti_skid_tiles',{color:'#9aa39e',roughness:.75}).clone();
 case 'wc':return pbr('interior_tiles',{color:'#c9c3b5',roughness:.4}).clone();
 case 'terrazzo':return pbr('terrazzo_tiles',{color:'#ddd5c4',roughness:.4}).clone();
 default:return pbr('marble_01',{color:'#e6dcc9',roughness:.35,period:1.6}).clone();}};

/* ---------- one storey ---------- */
function Storey({floor,index}:{floor:FloorDef;index:number}){
 const {split,hidden,picked,hover,gap}=useBuilding(),cut=split,group=useRef<T.Group>(null),invalidate=useThree(s=>s.invalidate);
 const model=useMemo(()=>storeyModel(floor,cut),[floor,cut]),outline=OUTLINES[index];
 const y=elevationOf(floor.id)+(split?index*gap:0),on=!hidden.includes(floor.id),lit=hover===floor.id||picked===floor.id;
 const start=useRef(y);
 useFrame((_,dt)=>{const g=group.current;if(!g)return;const d=y-g.position.y;if(d!==0){g.position.y=Math.abs(d)<.01?y:T.MathUtils.damp(g.position.y,y,5,Math.min(dt,.05));invalidate();}});
 useEffect(()=>invalidate(),[y,on,lit,cut,invalidate]);
 const shape=useMemo(()=>shapeOf(outline),[outline]);
 const slab=useMemo(()=>{const g=new T.ExtrudeGeometry(shape,{depth:SLAB,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,-SLAB,0);return g;},[shape]);
 const band=useMemo(()=>[...outline,outline[0]].map(([x,z])=>[x,-SLAB/2,z] as [number,number,number]),[outline]);
 const floors=useMemo(()=>{const list:{g:T.BufferGeometry;m:T.Material}[]=[];if(!hasDrawing(floor))return list;
  const add=(s:T.Shape,k:Ground,i:number)=>{const m=finish(k);m.polygonOffset=true;m.polygonOffsetFactor=-i;list.push({g:metricGeometry(s),m});};
  add(shape,floor.decor?.base??'oak',0);
  if(floor.decor)floor.decor.finishes.forEach((f,i)=>add(shapeOf(f.poly),f.kind,i+1));
  else activeVersion(floor)!.floors.forEach((f,i)=>{const [a,b,c,d]=f.rect;add(shapeOf([[a,b],[c,b],[c,d],[a,d]]),f.kind,i+1);});
  return list;},[floor,shape]);
 const leave=()=>set({hover:null}),mat=materials(),corner=outline.reduce((a,p)=>p[0]-p[1]>a[0]-a[1]?p:a,outline[0]),ghost=!model;
 return <group ref={group} visible={on} position={[0,start.current,0]}>
  <group onPointerOver={e=>{e.stopPropagation();set({hover:floor.id});}} onPointerOut={leave} onClick={e=>{if(e.delta>4||!on)return;e.stopPropagation();set({picked:floor.id});}} onDoubleClick={e=>{e.stopPropagation();openFloor(floor);}}>
   {model?<>
    <mesh geometry={slab} material={mat.facade} castShadow receiveShadow/>
    {floors.map((f,i)=><mesh key={i} geometry={f.g} material={f.m} rotation={[-Math.PI/2,0,0]} position={[0,.004+i*.002,0]} receiveShadow/>)}
    {(Object.entries(model.geos) as [Finish,T.BufferGeometry][]).map(([k,g])=><mesh key={k} geometry={g} material={mat[k]} castShadow={k!=='glass'&&k!=='glow'} receiveShadow={k!=='glass'} renderOrder={k==='glass'?2:0}/>)}
    {!cut&&<Ceiling shape={shape}/>}
   </>:<Ghost floor={floor} shape={shape} lit={lit}/>}
  </group>
  {/* Identity band on the slab edge: the colour of the storey, everywhere in the app. */}
  <Line points={band} color={floor.accent} lineWidth={lit?5:2.5} transparent opacity={ghost?.7:1}/>
  {!cut&&index===TOP&&model&&<Roof outline={outline} shape={shape}/>}
  {on&&<Html position={[corner[0]+.8,1.2,corner[1]-.6]} zIndexRange={[6,0]}>
   <button className={'storey-tag'+(lit?' on':'')+(ghost?' ghost':'')} style={{['--floor' as string]:floor.accent}} onClick={()=>set({picked:floor.id})} onDoubleClick={()=>openFloor(floor)} onPointerEnter={()=>set({hover:floor.id})} onPointerLeave={leave}>
    <b>{floorLabel(floor)}</b><span><strong>{floor.name}</strong><small>{floor.purpose}</small></span><em>{signed(elevationOf(floor.id))}</em></button></Html>}
 </group>;
}
/** Warm underside seen through the windows when the building is closed up. */
function Ceiling({shape}:{shape:T.Shape}){
 const g=useMemo(()=>new T.ShapeGeometry(shape),[shape]),m=useMemo(()=>new T.MeshStandardMaterial({color:'#d8c8ac',emissive:'#ffcf94',emissiveIntensity:.55,side:T.DoubleSide}),[]);
 return <><mesh geometry={g} material={m} rotation={[-Math.PI/2,0,0]} position={[0,WALL+.01,0]} raycast={()=>null}/>
  <mesh geometry={g} material={materials().granite} rotation={[-Math.PI/2,0,0]} position={[0,WALL+.04,0]} receiveShadow raycast={()=>null}/></>;
}
function Roof({outline,shape}:{outline:P2[];shape:T.Shape}){
 const g=useMemo(()=>{const s=new T.ExtrudeGeometry(shape,{depth:.4,bevelEnabled:false});s.rotateX(-Math.PI/2);s.translate(0,WALL,0);return s;},[shape]);
 return <><mesh geometry={g} material={materials().granite} castShadow receiveShadow/>
  {outline.map((a,i)=>{const b=outline[(i+1)%outline.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return <mesh key={i} position={[(a[0]+b[0])/2,WALL+.75,(a[1]+b[1])/2]} rotation={[0,-Math.atan2(b[1]-a[1],b[0]-a[0]),0]} material={materials().facade} castShadow receiveShadow><boxGeometry args={[l+.16,.7,.18]}/></mesh>;})}</>;
}
/** A storey whose drawing is still missing. */
function Ghost({floor,shape,lit}:{floor:FloorDef;shape:T.Shape;lit:boolean}){
 const split=useBuilding(s=>s.split);
 const h=floor.storey-SLAB,g=useMemo(()=>{const s=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});s.rotateX(-Math.PI/2);return s;},[shape,h]);
 return <mesh geometry={g}><meshStandardMaterial color={floor.accent} transparent opacity={(split?.17:.42)+(lit?.14:0)} depthWrite={false} roughness={.6} side={T.DoubleSide}/><Edges threshold={20} color={floor.accent} transparent opacity={.75}/></mesh>;
}
/** Dashed verticals through the lift cores: the storeys share one frame. */
function Shafts(){
 const {split,gap,hidden}=useBuilding(),drawn=FLOORS.filter(f=>hasDrawing(f)&&!hidden.includes(f.id));if(!split||drawn.length<2)return null;
 const lines:[[number,number,number],[number,number,number]][]=[],level=(f:FloorDef)=>elevationOf(f.id)+FLOORS.indexOf(f)*gap;
 for(let k=0;k+1<drawn.length;k++){const a=drawn[k],b=drawn[k+1];for(const p of shaftsOf(a)){const q=shaftsOf(b).sort((m,n)=>Math.hypot(m[0]-p[0],m[1]-p[1])-Math.hypot(n[0]-p[0],n[1]-p[1]))[0];if(q)lines.push([[p[0],level(a)+CUT,p[1]],[q[0],level(b)-SLAB,q[1]]]);}}
 return <>{lines.map((l,i)=><Line key={i} points={l} color="#e6c27f" lineWidth={1.4} dashed dashSize={.35} gapSize={.25} transparent opacity={.75}/>)}</>;
}
function GroundPlane(){
 const fade=useMemo(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d')!,g=x.createRadialGradient(128,128,40,128,128,128);g.addColorStop(0,'#fff');g.addColorStop(.55,'#999');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,256,256);return new T.CanvasTexture(c);},[]);
 const plinth=useMemo(()=>{const g=new T.ExtrudeGeometry(shapeOf(OUTLINES[0]),{depth:Math.max(.05,-STREET-SLAB),bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,STREET,0);return g;},[]);
 return <><mesh geometry={plinth} material={materials().stone} castShadow receiveShadow raycast={()=>null}/>
  {/* Paving that fades into the backdrop. */}
  <mesh position={[CX,STREET,CZ]} rotation={[-Math.PI/2,0,0]} receiveShadow raycast={()=>null}><circleGeometry args={[40,96]}/><meshStandardMaterial color="#5a564e" roughness={.95} alphaMap={fade} transparent depthWrite={false}/></mesh></>;
}

/* ---------- camera & light ---------- */
function Rig(){
 const controls=useRef<Orbit>(null),{camera,invalidate,size}=useThree(),goal=useRef<{p:T.Vector3;t:T.Vector3}|null>(null),{split,gap,shot,shotSeq}=useBuilding();
 const height=elevationOf(FLOORS[TOP].id)+WALL+(split?TOP*gap:0),first=useRef(true);
 useEffect(()=>{
  // Fit the building's bounding sphere in the window, leaving room for the panel on the left.
  const cy=height/2-.8,r=Math.hypot(11,9,height/2+1.5),fov=(camera as T.PerspectiveCamera).fov*Math.PI/360,d=r/Math.sin(fov)/Math.min(1,(size.width-320)/size.height)*.92;
  const dir=shot==='top'?new T.Vector3(.001,1,.02):shot==='street'?new T.Vector3(1,.12,.12):new T.Vector3(.78,split?.5:.42,.82);
  const t=new T.Vector3(CX,cy,CZ),p=t.clone().addScaledVector(dir.normalize(),d);
  if(first.current){camera.position.copy(p);controls.current?.target.copy(t);controls.current?.update();first.current=false;}else goal.current={p,t};invalidate();
 },[split,gap,shot,shotSeq,height,camera,size.width,size.height,invalidate]);
 useFrame((_,dt)=>{const g=goal.current,c=controls.current;if(!g||!c)return;const k=1-Math.exp(-5*Math.min(dt,.05));camera.position.lerp(g.p,k);c.target.lerp(g.t,k);c.update();if(camera.position.distanceTo(g.p)<.05)goal.current=null;invalidate();});
 return <OrbitControls ref={controls} makeDefault maxPolarAngle={Math.PI*.49} minDistance={8} maxDistance={110} onStart={()=>{goal.current=null;}} onChange={()=>invalidate()}/>;
}
function Daylight(){
 const {gl,scene,invalidate}=useThree(),target=useMemo(()=>{const o=new T.Object3D();o.position.set(CX,5,CZ);return o;},[]);
 useEffect(()=>{const p=new T.PMREMGenerator(gl),room=new RoomEnvironment(),env=p.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.5;p.dispose();
  // Textures arrive after the first frame and this canvas only draws on demand.
  const t=setInterval(()=>invalidate(),400),stop=setTimeout(()=>clearInterval(t),12000);
  return()=>{clearInterval(t);clearTimeout(stop);scene.environment=null;env.dispose();};},[gl,scene,invalidate]);
 return <><hemisphereLight args={['#fff2de','#5b5142',.5]}/><primitive object={target}/>
  <directionalLight target={target} position={[CX+22,46,CZ+16]} intensity={2.7} color="#ffe2ba" castShadow shadow-mapSize={[2048,2048]} shadow-bias={-.0004} shadow-normalBias={.05} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={26} shadow-camera-bottom={-26} shadow-camera-far={110}/>
  <directionalLight position={[CX-20,18,CZ-12]} intensity={.35} color="#c5d6f2"/></>;
}

/* ---------- panel ---------- */
function openFloor(f:FloorDef){if(!hasDrawing(f))return;if(f.id===FLOOR.id)useView.getState().setView('explore');else setFloor(f.id);}
function Panel(){
 const {split,gap,hidden,picked,hover,shot}=useBuilding();const drawn=FLOORS.filter(hasDrawing);
 const info=useMemo(()=>FLOORS.map((f,i)=>{const m=storeyModel(f,true);return {area:m?.area??areaOf(OUTLINES[i]),seats:m?.seats,items:m?.items};}),[]);
 const toggle=(id:string)=>set({hidden:hidden.includes(id)?hidden.filter(h=>h!==id):[...hidden,id]});
 const look=(s:Shot)=>set({shot:s,shotSeq:useBuilding.getState().shotSeq+1});
 return <>
  <aside className="building-panel" aria-label="Các tầng của tòa nhà">
   <header><h2>Tòa nhà</h2><small>{FLOORS.length} tầng · {drawn.length} tầng đã dựng</small></header>
   <div className="storey-list">{[...FLOORS].reverse().map(f=>{const i=FLOORS.indexOf(f),n=info[i],ready=hasDrawing(f),off=hidden.includes(f.id),eye=off?`Hiện ${f.name}`:`Ẩn ${f.name}`;
    return <div key={f.id} className={'storey-card'+(picked===f.id||hover===f.id?' on':'')+(off?' off':'')+(ready?'':' ghost')} style={{['--floor' as string]:f.accent}} onPointerEnter={()=>set({hover:f.id})} onPointerLeave={()=>set({hover:null})}>
     <button className="storey-main" onClick={()=>set({picked:f.id})}><b>{floorLabel(f)}</b><span><strong>{f.name}</strong><small>{f.purpose}</small></span><em>{signed(elevationOf(f.id))} m</em></button>
     <button className="storey-eye" aria-pressed={!off} onClick={()=>toggle(f.id)} title={eye} aria-label={eye}><Icon name={off?'minus':'eye'} size={16}/></button>
     {picked===f.id&&<div className="storey-more">{ready?<><span>{n.area.toFixed(0)} m² · {n.items} vật thể{n.seats?` · ${n.seats} chỗ ngồi`:''}</span><span>{activeVersion(f)!.label}</span><button className="primary" onClick={()=>openFloor(f)}>Vào {f.name}<Icon name="chevronRight" size={15}/></button></>:<span>Giữ chỗ bằng đường bao tầng kế bên. Khi có bản vẽ, tầng này sẽ được dựng vào đúng cao độ.</span>}</div>}
    </div>;})}</div>
   <div className="building-modes" role="group" aria-label="Cách xếp tầng"><button className={split?'':'on'} aria-pressed={!split} onClick={()=>set({split:false})}>Ghép khối</button><button className={split?'on':''} aria-pressed={split} onClick={()=>set({split:true})}>Tách tầng</button></div>
   {split&&<label className="building-gap">Khoảng tách <b>{gap.toFixed(1)} m</b><input type="range" min={1} max={10} step={.5} value={gap} onChange={e=>set({gap:+e.target.value})}/></label>}
  </aside>
  <div className="building-shots" role="toolbar" aria-label="Hướng nhìn">{([['perspective','Phối cảnh','iso'],['street','Mặt đường','home'],['top','Từ trên','grid']] as [Shot,string,string][]).map(([s,l,icon])=><button key={s} className={shot===s?'on':''} onClick={()=>look(s)}><Icon name={icon} size={18}/>{l}</button>)}</div>
 </>;
}

export default function BuildingView(){
 const [ready,setReady]=useState(false);
 const progress=useProgress(s=>s.progress);
 return <div className="building-view">
  <Canvas frameloop="demand" shadows="soft" dpr={[1,1.5]} camera={{position:[45,30,45],fov:32,near:.5,far:260}} gl={{antialias:false,alpha:true,powerPreference:'high-performance'}} onCreated={()=>setReady(true)} onPointerMissed={()=>set({picked:null})}>
   <Daylight/><GroundPlane/>{FLOORS.map((f,i)=><Storey key={f.id} floor={f} index={i}/>)}<Shafts/><Rig/>
   <EffectComposer multisampling={0}><N8AO halfRes quality="medium" aoRadius={.8} distanceFalloff={.6} intensity={2.2}/><ToneMapping mode={ToneMappingMode.ACES_FILMIC}/><SMAA/></EffectComposer>
  </Canvas>
  <LoadingScreen active={!ready} progress={progress} eyebrow="TOÀN TÒA NHÀ" label="Đang dựng tòa nhà"/>
  <Panel/>
 </div>;
}
