import '../interaction/processors';
import '../interaction/extensions';
import {initSimulation,useSimulation} from '../interaction/engine';
import {ActionHUD,ActionStudio,ActionTimeline} from './InteractionUI';
import {ObjectInspector} from './ObjectInspector';
import {ObjectStudio} from './ObjectStudio';
import {useContent} from '../content/store';
import {Minimap} from './NavigationPanel';
import {TopBar,Breadcrumb,LeftRail,ToolBar,CameraDock,ZoomBar,FirstPersonHUD,useShellShortcuts} from './Shell';
import {ShiftPanel,StationCard} from './ShiftPanel';
import {LayoutEditorPanel,useLayoutEditor} from './LayoutEditor';
import {useView} from './mode';
import {useShift} from '../service/sim';
import { useProgress } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Component, Suspense, lazy, useRef, type ReactNode } from 'react';
import { Scene } from '../world/Scene';
import {ShaderWarmup,useWarmup} from '../world/shaderWarmup';
import { registerPlanItems } from '../game/registry';
import { plan } from '../data/layout';
import { useGame } from '../game/store';
import {PALETTE} from '../data/themes';
import {useLightingMode,getLightingPreset} from '../world/lightingMode';
import {RealismToggle} from './RealismToggle';
import {TravelUI} from '../travel/TravelUI';
import {LoadingScreen} from './LoadingScreen';
import {arrive} from '../travel/travel';

const BuildingView=lazy(()=>import('./BuildingView'));

registerPlanItems(plan.items);
initSimulation();
arrive();

class CanvasErrorBoundary extends Component<{children:ReactNode},{error:string|null}>{
 state={error:null as string|null};
 static getDerivedStateFromError(error:Error){return {error:error?.message||String(error)};}
 componentDidCatch(error:Error){console.error('SOLAVITA 3D Error:',error);}
 render(){
  if(this.state.error)return <div style={{position:'absolute',inset:0,display:'grid',placeItems:'center',background:'#1b1814',color:'#f4e8d2',padding:24,textAlign:'center',zIndex:40}}>
   <div style={{maxWidth:520,padding:20,borderRadius:12,background:'rgba(0,0,0,.55)',border:'1px solid rgba(255,255,255,.16)'}}>
    <h3 style={{margin:'0 0 8px'}}>Không thể hiển thị khung cảnh 3D</h3>
    <p style={{margin:'0 0 14px',opacity:.85,fontSize:13,wordBreak:'break-word'}}>{this.state.error}</p>
    <button onClick={()=>location.reload()} style={{padding:'8px 16px',borderRadius:8,border:'none',background:'#d6aa60',color:'#1b140b',fontWeight:600,cursor:'pointer'}}>Tải lại trang</button>
   </div>
  </div>;
  return this.props.children;
 }
}

export function App(){
  useShellShortcuts();
  const camera=useGame(s=>s.camera);
  const selected=useGame(s=>s.selected),message=useGame(s=>s.message);
  const actionStudio=useSimulation(s=>s.showStudio);const contentMode=useContent(s=>s.mode),setMode=useContent(s=>s.setMode),contentErrors=useContent(s=>s.errors);
  const quality=useGame(s=>s.quality);
  const lightingMode=useLightingMode(s=>s.mode);
  const bg=getLightingPreset(lightingMode).background||(PALETTE?PALETTE.light.background:undefined);
  // Models fill the first half of the loader, shaders the rest. A later change of light compiles again: small chip.
  const {active:fetching,progress:fetched}=useProgress(),warm=useWarmup();
  const loading=fetching||warm.first||!warm.ready,progress=!warm.first&&warm.ready?fetched:fetching||!warm.total?Math.min(100,fetched)*.5:50+49*warm.done/warm.total;
  const view=useView(s=>s.view),editing=useLayoutEditor(s=>s.active),shiftOn=useShift(s=>s.active),placing=useShift(s=>s.placing);
  // The floor scene pauses behind the building view, and is not built at all until a floor is opened.
  const building=view==='building',opened=useRef(!building);if(!building)opened.current=true;
  return <main className={`game-shell view-${view} cam-${camera} ${(camera==='first'||camera==='third'?'immersive ':'')+(selected||editing?'has-selection ':'')+(contentMode==='studio'?'studio-mode ':'')+(placing?'placing ':'')}`}>
    <div className="viewport" style={bg?{background:bg}:undefined}>
      {opened.current&&<div style={{position:'absolute',inset:0,visibility:building?'hidden':undefined}}><CanvasErrorBoundary>
        <Canvas frameloop={building?'never':'always'} onCreated={({gl})=>{gl.domElement.setAttribute('role','application');gl.domElement.setAttribute('aria-label','Không gian 3D SOLAVITA');gl.domElement.tabIndex=0;}} shadows={quality==='high'?'soft':false} dpr={quality==='high'?[1,1.5]:.9} camera={{position:[29.7,25,33.3],fov:42,near:.05,far:150}} gl={{antialias:true,alpha:true,powerPreference:'high-performance'}}>
          <ShaderWarmup/>
          <Suspense fallback={null}><Scene /></Suspense>
        </Canvas>
      </CanvasErrorBoundary></div>}
      {building&&<CanvasErrorBoundary><Suspense fallback={null}><BuildingView/></Suspense></CanvasErrorBoundary>}
      {!building&&<LoadingScreen active={loading} progress={progress}/>}
      <div className="vignette" />
      {!building&&<RealismToggle/>}
      <header className="top-bar"><TopBar/></header>
      {view==='explore'&&<><Breadcrumb/><LeftRail/><ToolBar/><FirstPersonHUD/></>}
      {!building&&<><div className="map-dock"><Minimap/><ZoomBar/></div>
      {contentMode!=='studio'&&<CameraDock/>}
      <div className="status-line"><span className="status-dot"/>{message}</div></>}
      {view==='explore'&&<>{editing?<LayoutEditorPanel/>:<ObjectInspector/>}<ActionHUD/><ActionTimeline/></>}
      <TravelUI/>
      {view==='shift'&&<><ShiftPanel/>{editing?<LayoutEditorPanel/>:shiftOn&&<StationCard/>}</>}
      {contentMode==='studio'&&(actionStudio?<ActionStudio/>:<><ObjectStudio/><button className="action-studio-launch" onClick={()=>useSimulation.setState({showStudio:true})}>Action Studio →</button></>)}
      {contentErrors.length>0&&contentMode==='play'&&<button className="content-error" onClick={()=>setMode('studio')}>Cấu hình chưa hợp lệ · mở Studio để xem lỗi</button>}
    </div>
  </main>
}
