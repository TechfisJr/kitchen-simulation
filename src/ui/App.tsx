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
import { Suspense } from 'react';
import { Scene } from '../world/Scene';
import { registerPlanItems } from '../game/registry';
import { plan } from '../data/layout';
import { useGame } from '../game/store';
import {PALETTE} from '../data/themes';
import {RealismToggle} from './RealismToggle';

registerPlanItems(plan.items);
initSimulation();


export function App(){
  useShellShortcuts();
  const camera=useGame(s=>s.camera);
  const selected=useGame(s=>s.selected),message=useGame(s=>s.message);
  const actionStudio=useSimulation(s=>s.showStudio);const contentMode=useContent(s=>s.mode),setMode=useContent(s=>s.setMode),contentErrors=useContent(s=>s.errors);
  const quality=useGame(s=>s.quality);
  const {active:loading}=useProgress();
  const view=useView(s=>s.view),editing=useLayoutEditor(s=>s.active),shiftOn=useShift(s=>s.active),placing=useShift(s=>s.placing);
  return <main className={`game-shell view-${view} cam-${camera} ${(camera==='first'||camera==='third'?'immersive ':'')+(selected||editing?'has-selection ':'')+(contentMode==='studio'?'studio-mode ':'')+(placing?'placing ':'')}`}>
    <div className="viewport" style={PALETTE?{background:PALETTE.light.background}:undefined}>
      <Canvas onCreated={({gl})=>{gl.domElement.setAttribute('role','application');gl.domElement.setAttribute('aria-label','Không gian 3D SOLAVITA');gl.domElement.tabIndex=0;}} shadows={quality==='high'?'soft':false} dpr={quality==='high'?(camera==='first'||camera==='third'?.85:[1,1.4]):.8} camera={{position:[29.7,25,33.3],fov:42,near:.05,far:150}} gl={{antialias:true,alpha:true,powerPreference:'high-performance'}}>
        <Suspense fallback={null}><Scene /></Suspense>
      </Canvas>
      {loading&&<div className="loading"><div className="loading-mark">S</div><span>Đang mở bếp SOLAVITA…</span></div>}
      <div className="vignette" />
      <RealismToggle/>
      <header className="top-bar"><TopBar/></header>
      {view==='explore'&&<><Breadcrumb/><LeftRail/><ToolBar/><FirstPersonHUD/></>}
      <div className="map-dock"><Minimap/><ZoomBar/></div>
      {contentMode!=='studio'&&<CameraDock/>}
      <div className="status-line"><span className="status-dot"/>{message}</div>
      {view==='explore'&&<>{editing?<LayoutEditorPanel/>:<ObjectInspector/>}<ActionHUD/><ActionTimeline/></>}
      {view==='shift'&&<><ShiftPanel/>{editing?<LayoutEditorPanel/>:shiftOn&&<StationCard/>}</>}
      {contentMode==='studio'&&(actionStudio?<ActionStudio/>:<><ObjectStudio/><button className="action-studio-launch" onClick={()=>useSimulation.setState({showStudio:true})}>Action Studio →</button></>)}
      {contentErrors.length>0&&contentMode==='play'&&<button className="content-error" onClick={()=>setMode('studio')}>Cấu hình chưa hợp lệ · mở Studio để xem lỗi</button>}
    </div>
  </main>
}
