import {useEffect,useState} from 'react';
import {useGame} from '../game/store';
import {plan,zones} from '../data/layout';
import {FLOOR,floorTag} from '../data/building';
import {getWorld,useShift} from '../service/sim';
import {PortMarkers} from '../travel/TravelUI';
export function NavigationPanel(){
 const focus=useGame(s=>s.focusAt),move=useGame(s=>s.moveTo),overview=useGame(s=>s.overview);
 const [open,setOpen]=useState(false);
 if(!open)return <button className="areas-toggle" onClick={()=>setOpen(true)} aria-expanded={false}>☰ Khu vực</button>;
 return <nav className="destination-panel" aria-label="Các khu vực"><button className="panel-close" onClick={()=>setOpen(false)} aria-label="Thu gọn">×</button><div className="eyebrow">KHÁM PHÁ {FLOOR.name.toUpperCase()}</div><button className="overview-button" onClick={overview}>↗ Toàn bộ mặt bằng</button>{zones.map((z,i)=><div className="destination" key={z.id}><button title={`Xem ${z.name}`} onClick={()=>focus([...z.view])}><span>{String(i+1).padStart(2,'0')}</span>{z.name}</button><button title={`Đi đến ${z.name}`} aria-label={`Đi đến ${z.name}`} onClick={()=>move([...z.point])}>→</button></div>)}<small>Chọn tên để xem · → để đi tới</small></nav>;
}
export function Minimap(){
 const move=useGame(s=>s.moveTo),flows=useGame(s=>s.showFlows),setFlows=useGame(s=>s.setFlows);
 return <div className="minimap"><div><span style={{color:FLOOR.accent}}>TẦNG {floorTag(FLOOR)}</span><button onClick={()=>setFlows(!flows)} className={flows?'active':''}>Luồng phục vụ</button></div><svg viewBox={`-1 -1 ${plan.room.width+2} ${plan.room.depth+2}`} role="img" aria-label={`Bản đồ tương tác ${FLOOR.name.toLowerCase()}; nhấp để di chuyển`} onClick={e=>{const svg=e.currentTarget,p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM()!.inverse());move([q.x,q.y]);}}>
 <polygon points={plan.room.walls.map(p=>p.join(',')).join(' ')} fill="#c9c8af" stroke="#e0cd98" strokeWidth=".09"/>
 {plan.items.filter(i=>!['floor_drain','heating_lamp_ceiling','exhaust_hood'].includes(i.catalogKey)).map(i=><rect key={i.id} x={i.x-i.w/2} y={i.y-i.d/2} width={i.w} height={i.d} transform={`rotate(${i.rot} ${i.x} ${i.y})`} fill={i.catalogKey.startsWith('door_')?'#d9b46e':i.catalogKey==='partition_wall'?'#384f45':i.catalogKey==='dining_table_2'?'#87724f':'#729083'} stroke="#314b40" strokeWidth=".035"/>)}
 {flows&&plan.flows.map((f,i)=><polyline key={f.id} points={f.points.map(p=>p.join(',')).join(' ')} fill="none" stroke={i<2?'#bd677e':'#24946f'} strokeWidth=".10" strokeDasharray=".25 .15"/>)}
 <PortMarkers/><MinimapActors/>
 </svg><small>Nhấp bản đồ để di chuyển</small></div>;
}

function MinimapActors(){
 // The HUD needs a readable marker, not a full React render at animation rate.
 const [chefs,setChefs]=useState(useGame.getState().chefs);
 const active=useGame(s=>s.activeChef);
 useEffect(()=>{const timer=window.setInterval(()=>setChefs(useGame.getState().chefs),100);return()=>window.clearInterval(timer);},[]);
 const chef=chefs.find(c=>c.id===active)!;const shiftOn=useShift(s=>s.active);
 return <> {chef.path.length>0&&<polyline points={[chef.position,...chef.path].map(p=>p.join(',')).join(' ')} fill="none" stroke="#af6d19" strokeWidth=".12"/>}
 {shiftOn&&<ShiftDots/>}
 {chefs.map(c=><g key={c.id}><circle cx={c.position[0]} cy={c.position[1]} r={c.id===active?.25:.19} fill={c.id===active?'#ffde83':'#dd855d'} stroke="#30453e" strokeWidth=".08"/><path d="M 0,-.44 L -.14,-.21 L .14,-.21 Z" transform={`translate(${c.position.join(' ')}) rotate(${180-c.yaw*180/Math.PI})`} fill="#32463a"/></g>)}</>;
}

/** Everyone on shift as minimap dots (guests small, staff by role). */
function ShiftDots(){
 const [,tick]=useState(0);useEffect(()=>{const t=window.setInterval(()=>tick(n=>n+1),250);return()=>window.clearInterval(t);},[]);
 const w=getWorld();if(!w)return null;
 return <>{w.agents.filter(a=>a.kind!=='chef'&&!a.gone).map(a=><circle key={a.id} cx={a.pos[0]} cy={a.pos[1]} r={a.kind==='guest'?.13:.2} fill={a.kind==='guest'?a.color:a.kind==='server'?'#f2eee6':'#9fb5c9'} stroke="#1c2a26" strokeWidth=".04"/>)}
  {w.incidents.filter(i=>i.type==='spill'&&!i.resolvedAt&&i.at).map(i=><circle key={i.id} cx={i.at![0]} cy={i.at![1]} r=".38" fill="none" stroke="#f2b21b" strokeWidth=".1"/>)}</>;
}
