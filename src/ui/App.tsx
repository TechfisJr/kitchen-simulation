import '../interaction/processors';
import '../interaction/extensions';
import {initSimulation,useSimulation} from '../interaction/engine';
import {ActionHUD,ActionStudio,ActionTimeline} from './InteractionUI';
import {ObjectInspector} from './ObjectInspector';
import {ObjectStudio} from './ObjectStudio';
import {useContent} from '../content/store';
import {NavigationPanel, Minimap} from './NavigationPanel';
import {ShiftPanel,StationCard} from './ShiftPanel';
import {LayoutEditorPanel,useLayoutEditor} from './LayoutEditor';
import {useView} from './mode';
import {useShift} from '../service/sim';
import { useProgress } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useState } from 'react';
import { Scene } from '../world/Scene';
import { plan, validatePlan, zoneAt } from '../data/layout';
import { registerPlanItems, eventLog } from '../game/registry';
import { useGame, type CameraMode } from '../game/store';

registerPlanItems(plan.items);
initSimulation();
const modes: {id:CameraMode; label:string; icon:string}[] = [
  {id:'isometric',label:'Tổng quan',icon:'◈'}, {id:'third',label:'Theo sau',icon:'◉'},
  {id:'first',label:'Góc nhìn mắt',icon:'◎'}, {id:'top',label:'Mặt bằng',icon:'▦'}
];
const validation=validatePlan();

export function App(){
  const camera=useGame(s=>s.camera),setCamera=useGame(s=>s.setCamera);
  const chefName=useGame(s=>s.chefs.find(c=>c.id===s.activeChef)!.name),switchChef=useGame(s=>s.switchChef);
  const zone=useGame(s=>zoneAt(...s.chefs.find(c=>c.id===s.activeChef)!.position));
  const selected=useGame(s=>s.selected),message=useGame(s=>s.message);
  const actionStudio=useSimulation(s=>s.showStudio);const contentMode=useContent(s=>s.mode),setMode=useContent(s=>s.setMode),contentErrors=useContent(s=>s.errors);
  const showPlan=useGame(s=>s.showPlan),setPlan=useGame(s=>s.setPlan);
  const quality=useGame(s=>s.quality),setQuality=useGame(s=>s.setQuality);
  const [help,setHelp]=useState(false),[showEvents,setShowEvents]=useState(false);
  const {active:loading}=useProgress();
  const view=useView(s=>s.view),setView=useView(s=>s.setView),editing=useLayoutEditor(s=>s.active),shiftOn=useShift(s=>s.active),placing=useShift(s=>s.placing);
  return <main className={`game-shell view-${view} ${(camera==='first'||camera==='third'?'immersive ':'')+(selected?'has-selection ':'')+(contentMode==='studio'?'studio-mode ':'')+(placing?'placing ':'')}`}>
    <div className="viewport">
      <Canvas onCreated={({gl})=>{gl.domElement.setAttribute('role','application');gl.domElement.setAttribute('aria-label','Không gian 3D SOLAVITA');gl.domElement.tabIndex=0;}} shadows={quality==='high'?'soft':false} dpr={quality==='high'?(camera==='first'||camera==='third'?.85:[1,1.4]):.8} camera={{position:[29.7,25,33.3],fov:42,near:.05,far:150}} gl={{antialias:true,alpha:true,powerPreference:'high-performance'}}>
        <Suspense fallback={null}><Scene /></Suspense>
      </Canvas>
      {loading&&<div className="loading"><div className="loading-mark">S</div><span>Đang mở bếp SOLAVITA…</span></div>}
      <div className="vignette" />{view==='explore'&&<NavigationPanel/>}<Minimap/>
      <div className="world-label"><span className="spark">✦</span> SOLAVITA <small>RESTAURANT EXPLORATION · FLOOR 03</small></div>
      <nav className="view-switch" aria-label="Chế độ làm việc">{([['explore','Khám phá'],['shift','Vận hành ca'],['studio','Studio']] as const).map(([k,v])=><button key={k} className={view===k?'on':''} onClick={()=>setView(k)}>{v}</button>)}</nav>
      <div className="zone-badge"><span className="pulse"/> {zone} <span>·</span> TẦNG 3</div>
      <div className="top-actions"><button onClick={()=>setHelp(!help)} title="Hướng dẫn">?</button><button onClick={()=>setPlan(!showPlan)} title="Ảnh mặt bằng">▤</button><button onClick={()=>setQuality(quality==='high'?'low':'high')} title={`Chất lượng: ${quality==='high'?'Đổ bóng động':'Mượt'}`} aria-label="Đổi chất lượng đồ họa">⚙</button><button onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()} title="Toàn màn hình">⛶</button></div>
      <div className="reticle" aria-hidden>+</div>
      <div className="bottom-left"><div className="portrait"><div className="portrait-head">👨‍🍳</div><span className="online"/></div><div><span className="eyebrow">ĐẦU BẾP ĐANG CHỌN</span><strong>{chefName}</strong><button className="switch" onClick={switchChef}>Đổi nhân vật <kbd>Tab</kbd></button></div></div>
      <div className="camera-bar">{modes.map(m=><button key={m.id} className={camera===m.id?'active':''} onClick={()=>setCamera(m.id)} title={m.label}><span>{m.icon}</span><small>{m.label}</small></button>)}</div>
      <div className="status-line"><span className="status-dot"/>{message}</div>
      {view==='explore'&&<div className="control-hint"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {camera==='first'||camera==='third'?'W/S tiến/lùi · A/D quay trái/phải':'di chuyển'} <span>·</span> nhấp sàn để đi <span>·</span> Shift chạy · F theo nhân vật</div>}
      {view==='explore'&&<><ObjectInspector/><ActionHUD/><ActionTimeline/></>}
      {view==='shift'&&<><ShiftPanel/>{editing?<LayoutEditorPanel/>:shiftOn&&<StationCard/>}</>}
      {contentMode==='studio'&&(actionStudio?<ActionStudio/>:<><ObjectStudio/><button className="action-studio-launch" onClick={()=>useSimulation.setState({showStudio:true})}>Action Studio →</button></>)}
      {contentErrors.length>0&&contentMode==='play'&&<button className="content-error" onClick={()=>setMode('studio')}>Cấu hình chưa hợp lệ · mở Studio để xem lỗi</button>}

      {showPlan&&<div className="plan-overlay"><div><strong>Bản vẽ gốc · tầng 3 · trang 2</strong><button onClick={()=>setPlan(false)}>×</button></div><img src="/refs/solavita-page-2.png" alt="Bản vẽ CAD tầng 3 SOLAVITA"/><small>{validation.sourceCount} mục JSON + {validation.pdfAddedCount} mục từ PDF · {validation.sliceCount} đối tượng trên toàn tầng</small></div>}
      {help&&<div className="help-overlay"><button onClick={()=>setHelp(false)}>×</button><h2>Khám phá bếp</h2><p>Nhấp sàn hoặc bản đồ để tìm đường. WASD di chuyển theo camera; Shift chạy, Esc dừng. Chọn một khu vực ở bên trái để xem, hoặc nút → để đi tới.</p><p>Kéo chuột để xoay camera; lăn chuột để thu/phóng trong tổng quan và mặt bằng. Góc nhìn mắt/theo sau: W/S tiến/lùi, A/D hoặc ←/→ quay trái/phải; kéo chuột để nhìn quanh. F tìm nhân vật, Tab đổi đầu bếp, 1–4 đổi góc nhìn. Di chuột để xem nhãn; click để chọn và mở menu. Góc nhìn mắt: nhắm vật thể trong 4 m rồi R để chọn. Esc bỏ chọn và dừng đường. Studio dùng để chỉnh nội dung và lưu cấu hình trên trình duyệt; Xuất JSON để sao lưu. Chọn tủ/cửa rồi E để đi tới và mở. G cầm vật được chọn hoặc đặt vật đang cầm. Hàng đợi hỗ trợ hủy, tạm dừng và đổi thứ tự.</p><button onClick={()=>setShowEvents(!showEvents)}>Nhật ký sự kiện {showEvents?'▲':'▼'}</button>{showEvents&&<pre>{JSON.stringify(eventLog.slice(-12),null,2)}</pre>}</div>}
    </div>
  </main>
}
