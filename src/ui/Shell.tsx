import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {create} from 'zustand';
import {Icon,BrandMark} from './Icon';
import {useView,type View} from './mode';
import {usePrefs,useLook,useZoom,releasePointer} from './prefs';
import {useLayoutEditor,editable} from './LayoutEditor';
import {useGame,type CameraMode} from '../game/store';
import {useContent,resolveObject,objectPosition} from '../content/store';
import {selectObject,selectionAllowed} from '../content/selection';
import {useSimulation,body} from '../interaction/engine';
import {plan,zones,zoneAt,validatePlan,VERSION,VERSIONS,setPlanVersion,SPACE_MODE,setSpaceMode,EXPANSION_AVAILABLE,type PlanVersion} from '../data/layout';
import {eventLog} from '../game/registry';
import {THEMES,THEME,REALISTIC,REALISTIC_AVAILABLE,REALISTIC_VERSION,setTheme} from '../data/themes';
import {useRealView} from '../world/realView';
import {FLOOR,FLOORS,floorLabel,floorTag,hasDrawing,setFloor} from '../data/building';
import {PortRows} from '../travel/TravelUI';
import './building.css';

/* =====================================================================
 * App shell, modelled on the SOLAVITA HUD mock-up:
 * top bar (brand · workspaces · search/help/notifications/settings),
 * breadcrumb, left tool rail, bottom tool bar, camera dock, minimap card.
 * Guide and help live in ONE menu (?) instead of scattered buttons.
 * ===================================================================== */

type Popover=null|'theme'|'help'|'settings'|'notify'|'search'|'version';
interface ShellState{popover:Popover;overlay:null|'guide'|'plan'|'events';rail:null|'space'|'people'|'assets'|'tasks';railHidden:boolean;
 setPopover:(p:Popover)=>void;setOverlay:(o:ShellState['overlay'])=>void;setRail:(r:ShellState['rail'])=>void;toggleRailHidden:()=>void}
export const useShell=create<ShellState>((set,get)=>({popover:null,overlay:null,rail:null,railHidden:false,
 setPopover:popover=>{if(popover)releasePointer();set({popover:get().popover===popover?null:popover});},
 setOverlay:overlay=>{if(overlay)releasePointer();set({overlay,popover:null});},
 setRail:rail=>set({rail:get().rail===rail?null:rail}),
 toggleRailHidden:()=>set({railHidden:!get().railHidden,rail:null}),
}));

/* ---------- notifications: status messages and events worth a second look ---------- */
interface Note{id:number;text:string;time:number}
const useNotes=create<{notes:Note[];unread:number}>(()=>({notes:[],unread:0}));
let noteSeq=0;
useGame.subscribe((s,prev)=>{
 if(s.message===prev.message||!s.message)return;
 // Skip routine walking chatter; keep outcomes and warnings.
 if(/^(Đang di chuyển|Đang đi tới|Chọn điểm|Khám phá toàn bộ)/.test(s.message))return;
 const notes=[{id:++noteSeq,text:s.message,time:Date.now()},...useNotes.getState().notes].slice(0,30);
 useNotes.setState({notes,unread:Math.min(9,useNotes.getState().unread+1)});
});

// The shift simulation exists for the restaurant floor only.
const VIEWS=([['building','Tòa nhà','home'],['explore','Khám phá','compass'],['shift','Vận hành ca','play'],['studio','Studio','layers']] as [View,string,string][]).filter(v=>v[0]!=='shift'||FLOOR.shift);
document.title=`SOLAVITA — ${FLOOR.name} · ${FLOOR.purpose}`;
export function TopBar(){
 const view=useView(s=>s.view),setView=useView(s=>s.setView);
 const {popover,setPopover}=useShell();const unread=useNotes(s=>s.unread);
 return <>
  <div className="brand"><BrandMark/><div><strong>SOLAVITA</strong><small style={{['--floor' as string]:FLOOR.accent}}>{view==='building'?'TOÀN TÒA NHÀ':<><i/>TẦNG {floorTag(FLOOR)} · {FLOOR.purpose.toUpperCase()}</>}</small></div></div>
  <nav className="workspace-tabs" aria-label="Chế độ làm việc">{VIEWS.map(([k,label,icon])=><button key={k} className={view===k?'on':''} onClick={()=>setView(k)}><Icon name={icon}/>{label}</button>)}</nav>
  <div className="top-tools">
   {view!=='building'&&<button className={'theme-button'+(popover==='theme'?' on':'')} onClick={()=>setPopover('theme')} title={`Phong cách: ${THEME.label}`} aria-haspopup="menu"><Icon name="palette" size={18}/>{THEME.short}<Icon name="chevronDown" size={14}/></button>}
   <div className="tool-group">
    <button className={popover==='search'?'on':''} onClick={()=>setPopover('search')} title="Tìm khu vực, thiết bị (Ctrl+K)" aria-label="Tìm kiếm"><Icon name="search"/></button>
    <button className={popover==='help'?'on':''} onClick={()=>setPopover('help')} title="Hướng dẫn & trợ giúp" aria-label="Hướng dẫn và trợ giúp"><Icon name="help"/></button>
    <button className={popover==='notify'?'on':''} onClick={()=>{setPopover('notify');useNotes.setState({unread:0});}} title="Thông báo" aria-label="Thông báo"><Icon name="bell"/>{unread>0&&<span className="badge-dot"/>}</button>
   </div>
   <button className={'solo '+(popover==='settings'?'on':'')} onClick={()=>setPopover('settings')} title="Cài đặt" aria-label="Cài đặt"><Icon name="settings"/></button>
  </div>
  {popover==='theme'&&<ThemeMenu/>}{popover==='version'&&<VersionMenu/>}{popover==='help'&&<HelpMenu/>}{popover==='settings'&&<SettingsMenu/>}{popover==='notify'&&<NotifyMenu/>}{popover==='search'&&<SearchPalette/>}
  <Overlays/>
 </>;
}

function Popover({className,children}:{className?:string;children:ReactNode}){
 const close=()=>useShell.setState({popover:null});
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);
 return <><div className="popover-scrim" onClick={close}/><div className={'popover '+(className||'')} role="dialog">{children}</div></>;
}
function MenuItem({icon,title,sub,onClick,right}:{icon:string;title:string;sub?:string;onClick:()=>void;right?:ReactNode}){
 return <button className="menu-item" onClick={onClick}><Icon name={icon}/><span><b>{title}</b>{sub&&<small>{sub}</small>}</span>{right}</button>;
}
/** Finishes of the floor, with what each one is. */
function ThemeMenu(){
 return <Popover className="menu theme-menu"><header>Phong cách · {FLOOR.name.toLowerCase()}</header>
  {THEMES.map(t=>{const off=t.realistic&&!REALISTIC_AVAILABLE,on=THEME.id===t.id;return <button key={t.id} className={'theme-row'+(on?' on':'')} role="menuitemradio" aria-checked={on} disabled={off} onClick={()=>on?useShell.setState({popover:null}):setTheme(t.id)}><span><b>{t.short}</b><small>{off?`Chỉ có cho bản vẽ ${REALISTIC_VERSION.replace('v','')}`:t.description}</small></span>{on&&<span className="pill">Đang dùng</span>}</button>;})}
 </Popover>;
}
function HelpMenu(){
 const {setOverlay}=useShell();const showPlan=useGame(s=>s.showPlan),setPlan=useGame(s=>s.setPlan);
 return <Popover className="menu help-menu"><header>Hướng dẫn & trợ giúp</header>
  <MenuItem icon="keyboard" title="Điều khiển & phím tắt" sub="Di chuyển, góc nhìn mắt, chọn & thao tác" onClick={()=>setOverlay('guide')}/>
  <MenuItem icon="file" title={`Bản vẽ gốc ${FLOOR.name.toLowerCase()}`} sub="So sánh mô hình với bản vẽ CAD" onClick={()=>{setPlan(!showPlan);useShell.setState({popover:null});}} right={showPlan?<span className="pill">Đang mở</span>:undefined}/>
  <MenuItem icon="list" title="Dòng thời gian thao tác" sub="Các thao tác nhân vật đã thực hiện" onClick={()=>{useSimulation.setState({showTimeline:true});useShell.setState({popover:null});}}/>
  <MenuItem icon="clipboard" title="Nhật ký sự kiện kỹ thuật" sub="12 sự kiện gần nhất (gỡ lỗi)" onClick={()=>setOverlay('events')}/>
 </Popover>;
}
function SettingsMenu(){
 const p=usePrefs();const quality=useGame(s=>s.quality),setQuality=useGame(s=>s.setQuality);
 return <Popover className="menu settings-menu"><header>Cài đặt</header>
  <h4>Đồ họa</h4>
  <div className="seg"><button className={quality==='high'?'on':''} onClick={()=>setQuality('high')}>Đổ bóng động</button><button className={quality==='low'?'on':''} onClick={()=>setQuality('low')}>Mượt (máy yếu)</button></div>
  <h4>Góc nhìn mắt</h4>
  <div className="seg"><button className={p.lookMode==='lock'?'on':''} onClick={()=>p.set({lookMode:'lock'})}>Rê chuột (khóa chuột)</button><button className={p.lookMode==='drag'?'on':''} onClick={()=>p.set({lookMode:'drag'})}>Kéo chuột (touchpad)</button></div>
  <label className="range">Độ nhạy chuột <b>{p.sensitivity.toFixed(1)}×</b><input type="range" min={.3} max={3} step={.1} value={p.sensitivity} onChange={e=>p.set({sensitivity:+e.target.value})}/></label>
  <label className="range">Giới hạn ngẩng / cúi <b>±{p.pitchLimit}°</b><input type="range" min={30} max={85} step={5} value={p.pitchLimit} onChange={e=>p.set({pitchLimit:+e.target.value})}/></label>
  <label className="check"><input type="checkbox" checked={p.invertY} onChange={e=>p.set({invertY:e.target.checked})}/> Đảo trục dọc</label>
  <div className="menu-foot"><button onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}><Icon name="maximize" size={15}/> Toàn màn hình</button><button onClick={p.reset}>Mặc định</button></div>
 </Popover>;
}
function NotifyMenu(){
 const notes=useNotes(s=>s.notes);
 return <Popover className="menu notify-menu"><header>Thông báo{notes.length>0&&<button className="link" onClick={()=>useNotes.setState({notes:[]})}>Xóa hết</button>}</header>
  {!notes.length&&<p className="empty">Chưa có thông báo.</p>}
  <div className="notes">{notes.map(n=><div key={n.id} className="note"><span>{n.text}</span><small>{new Date(n.time).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</small></div>)}</div>
 </Popover>;
}

/* ---------- search: zones and objects ---------- */
const norm=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
export function focusObject(id:string){const p=objectPosition(id);selectObject(id,'body');useGame.getState().focusAt([p[0],p[2]]);}
function useAssets(){
 const pack=useContent(s=>s.pack);
 return useMemo(()=>pack.instances.map(i=>{const o=resolveObject(i.id,pack);return o?{id:i.id,name:o.name,category:o.definition.category,zone:zoneAt(o.instance.position[0],o.instance.position[2])}:null;})
  .filter((x):x is NonNullable<typeof x>=>!!x&&x.category!=='Kiến trúc'&&selectionAllowed(x.id)),[pack]);
}
function SearchPalette(){
 const [q,setQ]=useState('');const assets=useAssets();const input=useRef<HTMLInputElement>(null);
 useEffect(()=>input.current?.focus(),[]);
 const n=norm(q.trim());
 const zoneHits=zones.filter(z=>!n||norm(z.name).includes(n)).slice(0,5);
 const assetHits=n?assets.filter(a=>norm(a.name).includes(n)||norm(a.category).includes(n)).slice(0,12):[];
 const go=(fn:()=>void)=>{fn();useShell.setState({popover:null});};
 return <Popover className="menu search-menu">
  <div className="search-field"><Icon name="search"/><input ref={input} value={q} onChange={e=>setQ(e.target.value)} placeholder="Tìm khu vực, thiết bị, nội thất…" onKeyDown={e=>{if(e.key==='Enter'){const a=assetHits[0];if(a)go(()=>focusObject(a.id));else if(zoneHits[0])go(()=>useGame.getState().focusAt([...zoneHits[0].view]));}}}/></div>
  {zoneHits.length>0&&<h4>Khu vực</h4>}
  {zoneHits.map(z=><MenuItem key={z.id} icon="pin" title={z.name} onClick={()=>go(()=>useGame.getState().focusAt([...z.view]))}/>)}
  {assetHits.length>0&&<h4>Thiết bị & nội thất</h4>}
  {assetHits.map(a=><MenuItem key={a.id} icon="box" title={a.name} sub={`${a.category} · ${a.zone}`} onClick={()=>go(()=>focusObject(a.id))}/>)}
  {n&&!zoneHits.length&&!assetHits.length&&<p className="empty">Không tìm thấy “{q}”.</p>}
 </Popover>;
}

/* ---------- overlays opened from the help menu ---------- */
const validation=validatePlan();
function Overlays(){
 const {overlay,setOverlay}=useShell();const showPlan=useGame(s=>s.showPlan),setPlan=useGame(s=>s.setPlan);
 return <>
  {showPlan&&<div className="plan-overlay"><div><strong>{VERSION.reference.title}</strong><button onClick={()=>setPlan(false)} aria-label="Đóng">×</button></div><img src={VERSION.reference.url} alt={VERSION.reference.title}/><small>{validation.sourceCount} mục JSON + {validation.pdfAddedCount} mục từ PDF · {validation.sliceCount} đối tượng trên toàn tầng</small></div>}
  {overlay==='guide'&&<div className="guide-overlay" role="dialog" aria-label="Điều khiển và phím tắt"><button className="close" onClick={()=>setOverlay(null)} aria-label="Đóng">×</button>
   <h2>Điều khiển & phím tắt</h2>
   <div className="guide-grid">
    <section><h3><Icon name="iso"/> Tổng quan & Mặt bằng</h3><ul><li>Kéo chuột: xoay · chuột phải kéo: dời · lăn: thu/phóng</li><li>Nhấp sàn hoặc bản đồ nhỏ: nhân vật tự tìm đường</li><li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> đi theo hướng camera · <kbd>Shift</kbd> chạy</li><li>Nhấp vật: chọn và mở bảng thuộc tính</li></ul></section>
    <section><h3><Icon name="eye"/> Góc nhìn mắt</h3><ul><li>Bấm vào cảnh: khóa chuột, rê chuột để nhìn quanh</li><li><kbd>W</kbd>/<kbd>S</kbd> tiến/lùi · <kbd>A</kbd>/<kbd>D</kbd> bước ngang · <kbd>←</kbd>/<kbd>→</kbd> quay</li><li>Nhắm vật vào tâm rồi <b>nhấp chuột</b> (hoặc <kbd>R</kbd>): chọn vật, mở bảng thuộc tính và thả chuột</li><li>Nhắm vật + <kbd>E</kbd>: mở/đóng cửa, tủ; vật khác thì mở bảng thao tác</li><li>Tầm ngắm 5 m: vòng tròn vàng ở tâm là đang nhắm trúng vật</li><li><kbd>Esc</kbd>: thả chuột để bấm nút. Bấm lại vào cảnh để tiếp tục</li><li>Touchpad: Cài đặt → Kéo chuột</li></ul></section>
    <section><h3><Icon name="follow"/> Theo sau</h3><ul><li><kbd>W</kbd>/<kbd>S</kbd> tiến/lùi · <kbd>A</kbd>/<kbd>D</kbd> quay</li><li>Kéo chuột để nhìn quanh</li></ul></section>
    <section><h3><Icon name="keyboard"/> Chung</h3><ul><li><kbd>1</kbd>–<kbd>4</kbd> đổi góc nhìn · <kbd>F</kbd> tìm nhân vật · <kbd>Tab</kbd> đổi đầu bếp</li><li><kbd>G</kbd> cầm / đặt vật · <kbd>E</kbd> mở/đóng vật đang chọn</li><li><kbd>Ctrl</kbd>+<kbd>K</kbd> tìm kiếm · <kbd>Esc</kbd> bỏ chọn, dừng đường</li></ul></section>
    <section><h3><Icon name="move"/> Dời bố trí</h3><ul><li>Chọn thiết bị bếp → <b>Di chuyển</b> hoặc <b>Xoay</b> ở thanh dưới</li><li>Mũi tên dời 5 cm (<kbd>Shift</kbd>: 25 cm) · <kbd>R</kbd> xoay 90° · nhấp sàn để đặt</li><li><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> hoàn tác / làm lại</li></ul></section>
    <section><h3><Icon name="home"/> Các tầng</h3><ul><li>Đi tới thang máy hoặc thang bộ: bảng chọn tầng tự mở (hoặc bấm <kbd>E</kbd>), bấm phím số của tầng để đi</li><li>Nút số tầng ở thanh trên cùng: chuyển ngay, không cần đi thang</li><li><b>Tòa nhà</b>: xem mọi tầng ghép khối hoặc tách rời · nhấp đúp một tầng để vào</li></ul></section>
    <section><h3><Icon name="play"/> Vận hành ca (tầng 3)</h3><ul><li>Chạy thử một ca có khách, nhân sự và sự cố</li><li>So sánh phương án bố trí bằng số liệu</li></ul></section>
   </div></div>}
  {overlay==='events'&&<div className="guide-overlay narrow" role="dialog"><button className="close" onClick={()=>setOverlay(null)} aria-label="Đóng">×</button><h2>Nhật ký sự kiện</h2><pre>{JSON.stringify(eventLog.slice(-12),null,2)}</pre></div>}
 </>;
}


/* ---------- drawing revisions ---------- */
type Raw={items:{catalogKey:string;seats?:unknown[]}[]};
function stats(v:PlanVersion){const items=(v.data as Raw).items;const tables=items.filter(i=>i.catalogKey==='dining_table_2');
 return {tables:tables.length,seats:tables.reduce((n,t)=>n+(t.seats?.length||2),0),items:items.length};}
function VersionMenu(){
 return <Popover className="menu version-menu"><header>Phiên bản bản vẽ · {FLOOR.name.toLowerCase()}</header>
  {VERSIONS.map(v=>{const s=stats(v),on=v.id===VERSION.id;return <div key={v.id} className={'version-card'+(on?' on':'')}>
   <div className="version-top"><b>{v.short}</b><small>{v.date.split('-').reverse().join('/')}</small>{on&&<span className="pill">Đang dùng</span>}</div>
   <small className="version-src">{v.source}</small>
   <div className="version-stats"><span><b>{s.seats}</b> chỗ · {s.tables} bàn</span><span>Bản vẽ ghi {v.drawingCapacity}</span><span>{s.items} vật thể</span></div>
   <ul>{v.summary.map((t,i)=><li key={i}>{t}</li>)}</ul>
   {!on&&<button className="primary" onClick={()=>setPlanVersion(v.id)}>Mở {v.short} (tải lại trang)</button>}
  </div>;})}
  <p className="empty">{FLOOR.shift?'Mỗi phiên bản có bố trí, phương án dời thiết bị và kết quả ca riêng. Chạy cùng kịch bản trên từng bản rồi dùng “So sánh” trong Vận hành ca.':'Tầng này mới có một phiên bản bản vẽ.'}</p>
 </Popover>;
}
/* ---------- breadcrumb ---------- */
/** Drawing dimensions vs widened aisles; same setting as the shift panel (switching reloads the floor). */
function SpaceToggle(){
 if(!EXPANSION_AVAILABLE)return null;
 return <span className="space-seg" role="group" aria-label="Kích thước không gian">
  <button className={SPACE_MODE==='drawing'?'on':''} aria-pressed={SPACE_MODE==='drawing'} onClick={()=>SPACE_MODE!=='drawing'&&setSpaceMode('drawing')} title="Kích thước thật theo bản vẽ — dùng để đo và ra quyết định">Theo bản vẽ</button>
  <button className={SPACE_MODE==='expanded'?'on':''} aria-pressed={SPACE_MODE==='expanded'} onClick={()=>SPACE_MODE!=='expanded'&&setSpaceMode('expanded')} title="Lối đi được giãn rộng — dùng để trình bày (khác số đo bản vẽ)">Giãn lối đi</button>
 </span>;
}
/** Building and storeys, each with its identity colour. Switching a storey reloads the page. */
function FloorSwitch(){
 const setView=useView(s=>s.setView);
 return <span className="floor-seg" role="group" aria-label="Chuyển tầng">
  <button onClick={()=>setView('building')} title="Xem toàn tòa nhà" aria-label="Xem toàn tòa nhà"><Icon name="layers" size={15}/></button>
  {FLOORS.map(f=>{const on=f.id===FLOOR.id,ready=hasDrawing(f);return <button key={f.id} className={on?'on':''} aria-pressed={on} disabled={!ready} style={{['--floor' as string]:f.accent}} onClick={()=>setFloor(f.id)} title={ready?`${f.name} · ${f.purpose}`:`${f.name} · chưa có bản vẽ`}>{on?f.name:floorLabel(f)}</button>;})}
 </span>;
}
export function Breadcrumb(){
 const zone=useGame(s=>zoneAt(...s.chefs.find(c=>c.id===s.activeChef)!.position));
 const chef=useGame(s=>s.chefs.find(c=>c.id===s.activeChef)!.name),switchChef=useGame(s=>s.switchChef);
 return <div className="breadcrumb"><Icon name="home" size={17}/><span>Khu vực: <b>{zone}</b></span><Icon name="chevronRight" size={14}/><FloorSwitch/><button className="version-chip" onClick={()=>useShell.getState().setPopover('version')} title="Đổi phiên bản bản vẽ"><Icon name="layers" size={14}/>{VERSION.short}<Icon name="chevronDown" size={13}/></button><SpaceToggle/><i/><button onClick={switchChef} title="Đổi nhân vật (Tab)"><Icon name="follow" size={15}/>{chef}</button></div>;
}

/* ---------- left rail (explore) ---------- */
export function LeftRail(){
 const {rail,setRail,railHidden,toggleRailHidden}=useShell();const setView=useView(s=>s.setView);const timeline=useSimulation(s=>s.showTimeline);
 if(railHidden)return <button className="rail-reopen" onClick={toggleRailHidden} title="Mở thanh công cụ" aria-label="Mở thanh công cụ"><Icon name="chevronsRight"/></button>;
 const items:[string,string,string,()=>void,boolean][]=[
  ['space','Không gian','cube',()=>setRail('space'),rail==='space'],
  ['people','Nhân vật','users',()=>setRail('people'),rail==='people'],
  ['assets','Tài sản','box',()=>setRail('assets'),rail==='assets'],
  ['tasks','Nhiệm vụ','clipboard',()=>{useSimulation.setState({showTimeline:!timeline});useShell.setState({rail:null});},timeline],
  ...(FLOOR.shift?[['shift','Kịch bản','clapper',()=>setView('shift'),false] as [string,string,string,()=>void,boolean]]:[]),
  ['library','Thư viện','image',()=>setView('studio'),false],
 ];
 return <>
  <nav className="left-rail" aria-label="Công cụ">
   {items.map(([id,label,icon,fn,on])=><button key={id} className={on?'on':''} onClick={fn} title={id==='shift'?'Mở Vận hành ca':id==='library'?'Mở Studio (thư viện đối tượng)':label}><Icon name={icon} size={22}/><span>{label}</span></button>)}
   <button className="rail-collapse" onClick={toggleRailHidden} title="Thu gọn" aria-label="Thu gọn thanh công cụ"><Icon name="chevronsLeft"/></button>
  </nav>
  {rail==='space'&&<SpacePanel/>}{rail==='people'&&<PeoplePanel/>}{rail==='assets'&&<AssetsPanel/>}
 </>;
}
function RailPanel({title,children}:{title:string;children:ReactNode}){
 return <aside className="rail-panel"><header><h2>{title}</h2><button onClick={()=>useShell.setState({rail:null})} aria-label="Đóng"><Icon name="x" size={16}/></button></header>{children}</aside>;
}
function SpacePanel(){
 const focus=useGame(s=>s.focusAt),move=useGame(s=>s.moveTo),overview=useGame(s=>s.overview);
 return <RailPanel title={`Không gian · ${FLOOR.name}`}>
  <button className="row-btn strong" onClick={overview}><Icon name="fit" size={16}/>Toàn bộ mặt bằng</button>
  {zones.map((z,i)=><div className="zone-row" key={z.id}><button onClick={()=>focus([...z.view])} title={`Xem ${z.name}`}><span>{String(i+1).padStart(2,'0')}</span>{z.name}</button><button className="go" onClick={()=>move([...z.point])} title={`Đi đến ${z.name}`} aria-label={`Đi đến ${z.name}`}><Icon name="walk" size={16}/></button></div>)}
  <PortRows onFocus={focus}/>
  <small className="foot">Nhấp tên để xem · biểu tượng người để đi tới</small>
 </RailPanel>;
}
function PeoplePanel(){
 const chefs=useGame(s=>s.chefs),active=useGame(s=>s.activeChef);
 return <RailPanel title="Nhân vật">
  {chefs.map(c=><div key={c.id} className={'person '+(c.id===active?'on':'')}><span className="avatar" style={{background:c.color}}>{c.name[0]}</span><div><b>{c.name}</b><small>{FLOOR.starts[chefs.indexOf(c)]?.role} · {zoneAt(...c.position)}</small></div>
   <div className="person-actions">{c.id!==active&&<button onClick={()=>useGame.getState().switchChef()}>Điều khiển</button>}<button onClick={()=>useGame.getState().focusAt(c.position)} aria-label={`Tìm ${c.name}`} title="Tìm trên mặt bằng"><Icon name="target" size={15}/></button></div></div>)}
  {FLOOR.shift&&<small className="foot">Phục vụ, rửa chén và khách xuất hiện khi chạy Vận hành ca.</small>}
 </RailPanel>;
}
function AssetsPanel(){
 const assets=useAssets();const [q,setQ]=useState('');const selected=useGame(s=>s.selected);
 const n=norm(q.trim());const list=assets.filter(a=>!n||norm(a.name).includes(n)||norm(a.zone).includes(n));
 const groups=[...new Set(list.map(a=>a.category))].sort();
 return <RailPanel title={`Tài sản (${assets.length})`}>
  <div className="search-field small"><Icon name="search" size={15}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Lọc theo tên hoặc khu vực"/></div>
  <div className="asset-list">{groups.map(g=><details key={g} open={!!n||groups.length<3}><summary>{g} <small>{list.filter(a=>a.category===g).length}</small></summary>
   {list.filter(a=>a.category===g).map(a=><button key={a.id} className={a.id===selected?'on':''} onClick={()=>focusObject(a.id)}><span>{a.name}</span><small>{a.zone}</small></button>)}</details>)}</div>
 </RailPanel>;
}

/* ---------- bottom tool bar (explore): select / move / rotate with undo ---------- */
export function ToolBar(){
 const selected=useGame(s=>s.selected);const ed=useLayoutEditor();
 const it=selected?plan.items.find(i=>i.id===selected):undefined;const can=editable(it);
 const tool=ed.active?'edit':'select';
 const start=(rotate=false)=>{if(!can)return;ed.open({keepCamera:true,select:selected});if(rotate)useLayoutEditor.getState().rotate();};
 const hint=can?'':'Chọn một thiết bị bếp để dời hoặc xoay';
 return <div className="tool-bar" role="toolbar" aria-label="Công cụ chỉnh">
  <button className={tool==='select'?'on':''} onClick={()=>{if(ed.active)ed.close();}} title="Chọn và xem đối tượng"><Icon name="cursor" size={20}/><span>Chọn</span></button>
  <button className={tool==='edit'?'on':''} disabled={!can&&!ed.active} onClick={()=>start()} title={hint||'Dời bằng mũi tên hoặc nhấp sàn'}><Icon name="move" size={20}/><span>Di chuyển</span></button>
  <button disabled={!can} onClick={()=>start(true)} title={hint||'Xoay 90° (R)'}><Icon name="rotate" size={20}/><span>Xoay</span></button>
  <i/>
  <button disabled={!ed.active||!ed.past.length} onClick={ed.undo} title="Hoàn tác (Ctrl+Z)"><Icon name="undo" size={20}/><span>Hoàn tác</span></button>
  <button disabled={!ed.active||!ed.future.length} onClick={ed.redo} title="Làm lại (Ctrl+Y)"><Icon name="redo" size={20}/><span>Làm lại</span></button>
 </div>;
}

/* ---------- camera dock ---------- */
const CAMS:{id:CameraMode;label:string;icon:string;key:string}[]=[{id:'isometric',label:'Tổng quan',icon:'iso',key:'1'},{id:'third',label:'Theo sau',icon:'follow',key:'2'},{id:'first',label:'Góc nhìn mắt',icon:'eye',key:'3'},{id:'top',label:'Mặt bằng',icon:'grid',key:'4'}];
export function CameraDock(){
 const camera=useGame(s=>s.camera),setCamera=useGame(s=>s.setCamera),quality=useGame(s=>s.quality),setQuality=useGame(s=>s.setQuality);
 return <div className="camera-dock" role="toolbar" aria-label="Góc nhìn">
  {CAMS.map(c=><button key={c.id} className={camera===c.id?'on':''} onClick={()=>setCamera(c.id)} title={`${c.label} (${c.key})`} aria-label={c.label}><Icon name={c.icon}/></button>)}
  <i/>
  {REALISTIC&&<RealViewButtons camera={camera}/>}
  <button onClick={()=>setQuality(quality==='high'?'low':'high')} className={quality==='high'?'warm':''} title={quality==='high'?'Đổ bóng động: bật':'Đổ bóng động: tắt (mượt hơn)'} aria-label="Bật/tắt đổ bóng động"><Icon name="sun"/></button>
 </div>;
}

/** Realistic floor: cutaway 1.05 m ↔ full 3.20 m walls, open ↔ closed lit ceiling (overview only). */
function RealViewButtons({camera}:{camera:CameraMode}){
 const full=useRealView(s=>s.full),ceiling=useRealView(s=>s.ceiling),setFull=useRealView(s=>s.setFull),setCeiling=useRealView(s=>s.setCeiling);
 if(camera!=='isometric')return null;
 return <><button className={'label'+(full?' on':'')} onClick={()=>setFull(!full)} title={full?'Tầng thực tế: tường kịch trần 3.20 m · bấm để về tường cắt 1.05 m':'Tường cắt 1.05 m · bấm để xem tầng thực tế 3.20 m'} aria-pressed={full}>{full?'Tường 3.20 m':'Tường 1.05 m'}</button>
  {full&&<button className={'label'+(ceiling?' on':'')} onClick={()=>setCeiling(!ceiling)} title={ceiling?'Đóng trần có đèn · bấm để mở trần':'Mở trần · bấm để đóng trần có đèn'} aria-pressed={ceiling}>{ceiling?'Đóng trần':'Mở trần'}</button>}<i/></>;
}

/* ---------- zoom controls under the minimap ---------- */
export function ZoomBar(){
 const percent=useZoom(s=>s.percent),zoom=useZoom(s=>s.zoom),camera=useGame(s=>s.camera),overview=useGame(s=>s.overview);
 const off=camera==='first'||camera==='third';
 return <div className="zoom-bar"><button onClick={overview} title="Xem toàn bộ mặt bằng" aria-label="Xem toàn bộ"><Icon name="fit" size={17}/></button>
  <div className="zoom-group"><button disabled={off} onClick={()=>zoom(1/1.25)} aria-label="Thu nhỏ"><Icon name="minus" size={16}/></button><span>{off?'—':percent+'%'}</span><button disabled={off} onClick={()=>zoom(1.25)} aria-label="Phóng to"><Icon name="plus" size={16}/></button></div></div>;
}

/* ---------- first-person HUD: reticle, aim hint, mouse-capture prompt ---------- */
export function FirstPersonHUD(){
 const camera=useGame(s=>s.camera),hovered=useContent(s=>s.hovered),locked=useLook(s=>s.locked),unsupported=useLook(s=>s.unsupported),lookMode=usePrefs(s=>s.lookMode),selected=useGame(s=>s.selected);
 useSimulation(s=>s.revision);
 if(camera!=='first')return null;
 const o=hovered?resolveObject(hovered):null;const openable=o?.definition.capabilities.includes('openable');const isOpen=hovered?!!body(hovered)?.states.open:false;
 return <>
  <div className={'crosshair '+(o?'hit':'')} aria-hidden><span/></div>
  {o&&<div className="aim-hint"><b>{o.name}</b><span><kbd>E</kbd>{openable?(isOpen?'Đóng':'Mở'):'Thao tác'}</span><span><kbd>Nhấp</kbd>/<kbd>R</kbd>Chọn & xem chi tiết</span></div>}
  {lookMode==='lock'&&!unsupported&&!locked&&!selected&&<div className="look-prompt"><Icon name="cursor" size={16}/>Bấm vào cảnh để nhìn quanh · <kbd>Esc</kbd> thả chuột</div>}
 </>;
}

/** Global shortcut: Ctrl+K opens search. */
export function useShellShortcuts(){
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();useShell.getState().setPopover('search');}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);
}
