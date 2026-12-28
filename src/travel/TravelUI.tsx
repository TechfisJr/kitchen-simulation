import {useEffect,useRef,useState} from 'react';
import {useProgress} from '@react-three/drei';
import {useWarmup} from '../world/shaderWarmup';
import {Icon} from '../ui/Icon';
import {useGame} from '../game/store';
import {FLOOR,FLOORS,elevationOf,floorLabel} from '../data/building';
import {PORTS,portOf,useTravel,openPanel,closePanel,chooseFloor,goToPort,blockedReason,revealArrival,type Port} from './travel';
import './travel.css';

const at=(i:number)=>FLOORS[i],HERE=FLOORS.indexOf(FLOOR);
const top=[...FLOORS].reverse();
/** What the trip costs, from the storey heights and the 180 mm risers. */
function effort(port:Port,to:string){
 const n=Math.abs(FLOORS.findIndex(f=>f.id===to)-HERE),rise=Math.abs(elevationOf(to)-elevationOf(FLOOR.id));
 return port.kind==='stairs'?`${Math.round(rise/.18)} bậc`:`${n} tầng`;
}

/** Floor panel: the car's call display and one button per storey, top to bottom. */
function FloorPanel({port}:{port:Port}){
 const {car,arrived,dest,note}=useTravel(),lift=port.kind==='lift',box=useRef<HTMLElement>(null);
 useEffect(()=>{
  box.current?.focus({preventScroll:true});
  const k=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.stopImmediatePropagation();closePanel();return;}
   const f=FLOORS.find(f=>String(f.number)===e.key);if(f&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopImmediatePropagation();chooseFloor(f.id);}
  };
  window.addEventListener('keydown',k,true);return()=>window.removeEventListener('keydown',k,true);
 },[]);
 return <section ref={box} tabIndex={-1} className="lift-panel" role="dialog" aria-label={`Chọn tầng · ${port.name}`}>
  <header><div><h2>{port.name}</h2><small aria-live="polite">{!lift?'Chọn tầng muốn đến':arrived?(dest?'Mời vào thang':'Thang đã tới, cửa đang mở'):`Thang đang ${car>HERE?'xuống':'lên'}, chờ một chút`}</small></div>
   <button className="lift-close" onClick={closePanel} aria-label="Đóng" title="Đóng (Esc)"><Icon name="x" size={17}/></button></header>
  {lift&&<div className={'lift-display'+(arrived?' here':'')} aria-hidden><i>{arrived?'':car>HERE?'▼':'▲'}</i><b key={car}>{floorLabel(at(car))}</b></div>}
  <div className="lift-floors">{top.map(f=>{const here=f.id===FLOOR.id,why=blockedReason(port,f);
   return <button key={f.id} disabled={!!why} className={(here?'here ':'')+(dest===f.id?'lit':'')} style={{['--floor' as string]:f.accent}} onClick={()=>chooseFloor(f.id)} aria-label={`${f.name}${why?' · '+why:''}`}>
    <b>{floorLabel(f)}</b><span><strong>{f.name}</strong><small>{why||f.purpose}</small></span>{!why&&<em>{effort(port,f.id)}</em>}</button>;})}</div>
  {note&&<p className="lift-note" role="alert">{note}</p>}
  <footer>Bấm phím số của tầng · <kbd>Esc</kbd> đóng</footer>
 </section>;
}

/** Full-screen ride: starts over the old floor, continues through the reload (index.html) and lifts off the new one. */
function RideScreen(){
 const phase=useTravel(s=>s.phase),ride=useTravel(s=>s.ride);const {active,progress}=useProgress();
 const shown=phase==='riding'||phase==='arriving',[,beat]=useState(0),quiet=useRef(0),[gone,setGone]=useState(phase!=='arriving');
 useEffect(()=>{document.getElementById('ride-splash')?.remove();},[]);
 useEffect(()=>{if(!shown)return;setGone(false);const t=window.setInterval(()=>beat(n=>n+1),150);return()=>window.clearInterval(t);},[shown]);
 // The floor is ready once loading has been quiet for a moment.
 useEffect(()=>{
  if(phase!=='arriving')return;const began=Date.now();
  const t=window.setInterval(()=>{const loading=useProgress.getState().active||useWarmup.getState().first;quiet.current=loading||!document.querySelector('.viewport canvas')?0:quiet.current+1;
   if((quiet.current>=8&&Date.now()-began>1500)||Date.now()-began>90000){window.clearInterval(t);revealArrival();}},200);
  return()=>window.clearInterval(t);
 },[phase]);
 if(gone&&!shown||!ride&&!shown&&gone)return null;
 const r=ride,from=FLOORS.findIndex(f=>f.id===r?.from),to=FLOORS.findIndex(f=>f.id===r?.to),dir=Math.sign(to-from)||1;
 // The display climbs one storey a second and waits just short of the goal until the floor is ready.
 const passed=r?Math.floor((Date.now()-r.started)/1100):0,now=!r||!shown?FLOORS[Math.max(0,to)]:FLOORS[from+dir*Math.min(Math.abs(to-from)-(phase==='arriving'?0:1),Math.max(0,passed))];
 return <div className={'ride-screen'+(shown?' on':'')} onTransitionEnd={()=>{if(!shown)setGone(true);}} role="status" aria-label={r?`Đang tới ${FLOORS[to]?.name}`:''}>
  <div className="ride-card" style={{['--floor' as string]:now.accent}}><i>{dir>0?'▲':'▼'}</i><b key={now.id}>{floorLabel(now)}</b>
   <p>{r?.kind==='stairs'?(dir>0?'Đang lên cầu thang':'Đang xuống cầu thang'):'Thang máy đang chạy'} tới <strong>{FLOORS[Math.max(0,to)].name}</strong></p><small>{FLOORS[Math.max(0,to)].purpose}</small>
   <span className="ride-bar"><i style={{width:`${phase==='arriving'&&active?Math.max(8,progress):shown&&phase!=='arriving'?8:100}%`}}/></span></div>
 </div>;
}

export function TravelUI(){
 const {near,panel,phase}=useTravel();const port=portOf(panel),close=portOf(near),locked=useGame(s=>s.locked);
 // While the traveller crosses, keys and clicks must not reach the floor.
 useEffect(()=>{if(!locked)return;const stop=(e:KeyboardEvent)=>{if(!e.ctrlKey&&!e.metaKey&&!/^F\d+$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();}};window.addEventListener('keydown',stop,true);return()=>window.removeEventListener('keydown',stop,true);},[locked]);
 return <>
  {port&&phase==='idle'&&<FloorPanel key={port.id} port={port}/>}
  {!panel&&close&&phase==='idle'&&<button className="near-port" onClick={()=>openPanel(close.id)}><Icon name="layers" size={17}/><span>{close.name}</span><kbd>E</kbd>Chọn tầng</button>}
  {locked&&<div className="travel-shield"/>}
  <RideScreen/>
 </>;
}

/** Inspector block for a lift or stair. */
export function PortActions({id}:{id:string}){
 const port=portOf(id);if(!port)return null;
 const to=FLOORS.filter(f=>!blockedReason(port,f)).map(f=>f.name.toLowerCase());
 return <div className="port-actions"><p>{to.length?`Đi được tới ${to.join(', ')}.`:'Chưa nối với tầng nào có bản vẽ.'}</p><button onClick={()=>goToPort(id)}><Icon name="walk" size={17}/>Đi tới và chọn tầng</button></div>;
}
/** Rows for the space panel. */
export function PortRows({onFocus}:{onFocus:(p:[number,number])=>void}){
 return <><h3 className="port-title">Thang đi tầng khác</h3>{PORTS.map(p=><div className="zone-row" key={p.id}><button onClick={()=>onFocus([...p.stand])} title={`Xem ${p.name}`}><span>{p.kind==='lift'?'TM':'TB'}</span>{p.name}</button><button className="go" onClick={()=>goToPort(p.id)} title={`Đi tới ${p.name} và chọn tầng`} aria-label={`Đi tới ${p.name} và chọn tầng`}><Icon name="walk" size={16}/></button></div>)}</>;
}
/** Markers on the minimap: click to go there and choose a floor. */
export function PortMarkers(){
 const near=useTravel(s=>s.near);
 return <>{PORTS.map(p=><g key={p.id} className="port-marker" role="button" aria-label={`Đi tới ${p.name}`} onClick={e=>{e.stopPropagation();goToPort(p.id);}}><title>{p.name} · chọn tầng</title>
  <rect x={p.item.x-.62} y={p.item.y-.62} width="1.24" height="1.24" rx=".28" fill={p.id===near?'#ffde83':'#1d3a33'} stroke="#e6c27f" strokeWidth=".09"/>
  {p.kind==='lift'?<path d={`M ${p.item.x} ${p.item.y-.4} l .26 .3 h -.52 z M ${p.item.x} ${p.item.y+.4} l .26 -.3 h -.52 z`} fill={p.id===near?'#1d3a33':'#e6c27f'}/>
   :<path d={`M ${p.item.x-.38} ${p.item.y+.34} h .26 v -.23 h .26 v -.23 h .26 v -.23 h .1`} fill="none" stroke={p.id===near?'#1d3a33':'#e6c27f'} strokeWidth=".13"/>}</g>)}</>;
}
