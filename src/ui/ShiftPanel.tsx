import {useEffect,useState,useRef} from 'react';
import {useShift,getWorld,summarize,quietUntil,QUIET_SPEED,stationIssues,insights,hotspots,evaluateSeeds,DEFAULT_CONFIG,type RunRecord,type Summary,type IncidentType,type World} from '../service/sim';
import {STATION_DEFS} from '../service/model';
import {SPACE_MODE,setSpaceMode,LAYOUT_LABEL,LAYOUT_SIGNATURE,loadVariants,activateVariant,ACTIVE_VARIANT,VERSION,VERSIONS,setPlanVersion,EXPANSION_AVAILABLE} from '../data/layout';
import {useGame} from '../game/store';
import {useLayoutEditor} from './LayoutEditor';

const fmt=(s:number)=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const sec=(s:number)=>s>=90?`${(s/60).toFixed(1)} phút`:`${Math.round(s)} giây`;
/** Re-render a few times per second while the shift runs (the world itself is mutable). */
function useTicker(hz=4){const [,set]=useState(0);useEffect(()=>{const id=setInterval(()=>set(n=>n+1),1000/hz);return()=>clearInterval(id);},[hz]);}

export function ShiftPanel(){
 const active=useShift(s=>s.active);useShift(s=>s.version);
 return <aside className="shift-panel" aria-label="Vận hành ca">{active?<ShiftLive/>:<ShiftSetup/>}</aside>;
}

function ShiftSetup(){
 const cfg=useShift(s=>s.config),set=useShift(s=>s.setConfig),start=useShift(s=>s.start),runs=useShift(s=>s.runs);
 const [compare,setCompare]=useState(false);const variants=loadVariants();const edit=useLayoutEditor(s=>s.open);const [issues]=useState(()=>stationIssues());
 return <>
  <header className="shift-head"><div><span className="eyebrow">VẬN HÀNH CA</span><h2>Thiết lập ca chạy thử</h2></div></header>
  <section className="shift-section">
   <h3>Bố trí đang dùng</h3>
   <p className="layout-label">{LAYOUT_LABEL}</p>
   <label>Phiên bản bản vẽ<select value={VERSION.id} onChange={e=>setPlanVersion(e.target.value)}>{VERSIONS.map(v=><option key={v.id} value={v.id}>{v.short} · {v.date.split('-').reverse().slice(0,2).join('/')} · {v.drawingCapacity}</option>)}</select></label>
   {EXPANSION_AVAILABLE?<div className="seg" role="group" aria-label="Kích thước không gian">
    <button className={SPACE_MODE==='drawing'?'on':''} onClick={()=>SPACE_MODE!=='drawing'&&setSpaceMode('drawing')} title="Kích thước thật theo bản vẽ — dùng để đo và ra quyết định">Theo bản vẽ</button>
    <button className={SPACE_MODE==='expanded'?'on':''} onClick={()=>SPACE_MODE!=='expanded'&&setSpaceMode('expanded')} title="Lối đi được giãn rộng — dùng để trình bày">Đã giãn lối đi</button>
   </div>:<p className="hint">{VERSION.short} chạy theo đúng kích thước bản vẽ (chưa có phương án giãn lối đi cho bản này).</p>}
   {SPACE_MODE==='expanded'&&<p className="hint warn">Lối đi đang rộng hơn bản vẽ. Hãy chuyển "Theo bản vẽ" khi cần số đo để ra quyết định.</p>}
   <label>Phương án bố trí<select value={ACTIVE_VARIANT?.id||''} onChange={e=>activateVariant(e.target.value||null)}><option value="">Bản vẽ gốc</option>{variants.map(v=><option key={v.id} value={v.id}>{v.name} · {Object.keys(v.moves).length} thiết bị dời</option>)}</select></label>
   <button className="ghost-btn" onClick={()=>edit()}>✎ Chỉnh bố trí thiết bị…</button>
   {issues.length>0&&<p className="hint bad">⚠ Không có chỗ đứng thao tác cho: {issues.join(', ')}. Các trạm này sẽ bị bỏ qua trong ca.</p>}
  </section>
  <section className="shift-section">
   <h3>Kịch bản</h3>
   <label>Lượng khách<div className="seg">{([['low','Vắng'],['normal','Bình thường'],['peak','Cao điểm']] as const).map(([k,v])=><button key={k} className={cfg.load===k?'on':''} onClick={()=>set({load:k})}>{v}</button>)}</div></label>
   <div className="row2"><label>Phục vụ<select value={cfg.servers} onChange={e=>set({servers:+e.target.value})}>{[1,2,3].map(n=><option key={n} value={n}>{n} người</option>)}</select></label>
   <label>Rửa chén<select value={cfg.steward?'1':'0'} onChange={e=>set({steward:e.target.value==='1'})}><option value="1">1 người</option><option value="0">Không có</option></select></label></div>
   <label className="check"><input type="checkbox" checked={cfg.crossHelp} onChange={e=>set({crossHelp:e.target.checked})}/> Đầu bếp hỗ trợ chéo (nóng ↔ nguội)</label>
   <label>Luật khi có sự cố
    <select value={cfg.policy} onChange={e=>set({policy:e.target.value as 'A'|'B'|'C'})}>
     <option value="A">A · Ngắt ngay: người gần nhất bỏ việc đang làm</option>
     <option value="B">B · Xong việc rồi đi: ưu tiên người đang rảnh</option>
     <option value="C">C · Theo mức độ: nguy hiểm thì ngắt ngay, còn lại chờ</option>
    </select></label>
   <div className="row2"><label>Seed<input type="number" value={cfg.seed} onChange={e=>set({seed:Math.max(1,+e.target.value||1)})}/></label>
   <label>Thời lượng nhận khách<select value={cfg.duration} onChange={e=>set({duration:+e.target.value})}>{[900,1500,2400].map(n=><option key={n} value={n}>{n/60} phút mô phỏng</option>)}</select></label></div>
   <p className="hint">Cùng seed và cùng sự cố cho ra cùng kết quả, nên có thể so sánh công bằng giữa các bố trí và luật vận hành.</p>
  </section>
  <IncidentBar/>
  <div className="shift-actions"><button className="primary" onClick={()=>start()}>▶ Bắt đầu ca</button><button onClick={()=>set({...DEFAULT_CONFIG})}>Mặc định</button></div>
  <SeedEvaluation/>
  <section className="shift-section">
   <h3>Các lần chạy đã lưu ({runs.length})</h3>
   {!runs.length&&<p className="hint">Chạy hết một ca rồi bấm "Lưu kết quả" để so sánh các phương án.</p>}
   <div className="run-list">{[...runs].reverse().slice(0,6).map(r=><div key={r.id} className="run-item"><div><strong>{r.layout}</strong><small>{r.config.servers} PV · luật {r.config.policy} · seed {r.config.seed} · {r.script.length} sự cố{r.signature!==LAYOUT_SIGNATURE?' · bố trí khác':''}</small></div><button onClick={()=>start(r)} disabled={r.signature!==LAYOUT_SIGNATURE} title={r.signature!==LAYOUT_SIGNATURE?'Chuyển sang đúng bố trí của lần chạy này để phát lại':'Chạy lại đúng kịch bản và sự cố'}>↻</button></div>)}</div>
   {runs.length>1&&<button className="ghost-btn" onClick={()=>setCompare(true)}>⇆ So sánh {runs.length} lần chạy</button>}
  </section>
  {compare&&<RunCompare onClose={()=>setCompare(false)}/>}
 </>;
}

function ShiftLive(){
 useTicker(4);
 const s=useShift();const w=getWorld();const [tab,setTab]=useState<'live'|'staff'|'log'>('live');
 if(!w)return null;const sum=summarize(w);
 const seated=w.groups.filter(g=>['seated','ordered','eating','dessert','paying'].includes(g.state)).length,waiting=w.groups.filter(g=>g.state==='waiting').length;
 const inKitchen=w.orders.filter(o=>['queued','prep','cooking','cooked','plating'].includes(o.status)).length,ready=w.orders.filter(o=>o.status==='ready').length;
 const open=w.incidents.filter(i=>!i.resolvedAt);const quiet=quietUntil(w);
 return <>
  <header className="shift-head"><div><span className="eyebrow">VẬN HÀNH CA · {s.replaying?'PHÁT LẠI KỊCH BẢN':'TRỰC TIẾP'}</span><h2>{fmt(w.t)} <small>/ {fmt(w.config.duration)} nhận khách</small></h2><small className="layout-label">{LAYOUT_LABEL} · luật {w.config.policy}</small></div></header>
  <div className="transport">
   <button onClick={s.toggleRun} disabled={w.ended} aria-label={s.running?'Tạm dừng':'Chạy'}>{s.running?'❚❚':'▶'}</button>
   {[1,2,4,8,16].map(n=><button key={n} className={s.speed===n?'on':''} onClick={()=>s.setSpeed(n)}>×{n}</button>)}
   <button onClick={s.stop} title="Kết thúc và quay về thiết lập">■</button>
  </div>
  <div className="progress"><span style={{width:Math.min(100,w.t/w.config.duration*100)+'%'}}/></div>
  {quiet!==null&&<div className="quiet-banner"><span className="pulse"/>Chưa có khách · đang tua nhanh ×{QUIET_SPEED} tới nhóm khách đầu tiên (còn {fmt(quiet-w.t)} giờ mô phỏng)</div>}
  {w.ended?<ShiftSummary w={w} sum={sum}/>:<>
  <div className="kpis">
   <Kpi label="Khách đã phục vụ" value={`${sum.guests}`} sub={`${seated} bàn đang ngồi${waiting?` · ${waiting} nhóm chờ bàn`:''}`} tone={waiting?'warn':''}/>
   <Kpi label="Món trong bếp" value={`${inKitchen}`} sub={`${ready} món chờ mang ra`} tone={ready>4?'warn':''}/>
   <Kpi label="Ra món trung bình" value={sum.ticketAvg?sec(sum.ticketAvg):'—'} sub={sum.ticketP90?`90% món dưới ${sec(sum.ticketP90)}`:'từ lúc gọi tới lúc lên bàn'}/>
   <Kpi label="Hài lòng" value={sum.satisfaction?Math.round(sum.satisfaction)+'':'—'} sub={sum.lost?`${sum.lost} nhóm bỏ về`:'thang 0–100'} tone={sum.lost||sum.satisfaction&&sum.satisfaction<70?'bad':''}/>
   <Kpi label="Đĩa sạch / dơ" value={`${w.cleanPlates} / ${w.dirtyPlates+Object.values(w.tableDirty).reduce((a,b)=>a+b,0)}`} sub={w.washer.until!==null?`Máy rửa còn ${Math.ceil(w.washer.until-w.t)}s`:'máy rửa đang nghỉ'} tone={w.cleanPlates<8?'bad':''}/>
   <Kpi label="Va chạm / cắt luồng" value={`${sum.blocked} / ${sum.crossings}`} sub="kẹt lối · sạch–bẩn gần nhau"/>
  </div>
  <IncidentBar/>
  {open.length>0&&<div className="open-incidents">{open.map(i=><div key={i.id} className="incident-row"><span>⚠ {i.label}</span><small>{Math.round(w.t-i.t)}s{i.handler?' · '+(w.agents.find(a=>a.id===i.handler)?.name||''):' · chưa có người xử lý'}</small>{i.type==='breakdown'&&<button onClick={()=>s.repair(i.station!)}>Sửa xong</button>}</div>)}</div>}
  {w.scriptIndex<w.scripted&&<p className="hint">Còn {w.scripted-w.scriptIndex} sự cố định trước · tiếp theo lúc {fmt(w.script[w.scriptIndex].t)}. Xem Nhật ký để biết sự cố đã xảy ra hoặc bị bỏ qua.</p>}
  <nav className="mini-tabs">{([['live','Nhân sự'],['staff','Thiết bị'],['log','Nhật ký']] as const).map(([k,v])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{v}</button>)}</nav>
  {tab==='live'&&<div className="staff-list">{w.agents.filter(a=>a.kind!=='guest').map(a=><button key={a.id} className="staff-row" onClick={()=>a.kind==='chef'?useGame.setState({activeChef:a.id}):useGame.getState().focusAt(a.pos)}>
   <span className={'dot '+a.kind}/><div><strong>{a.name}<em>{a.kind==='chef'?(a.role==='hot'?'Bếp nóng':'Bếp nguội'):a.kind==='server'?'Phục vụ':'Rửa chén'}</em></strong><small>{a.status}</small></div><meter min={0} max={1} value={w.t?a.busy/w.t:0} title={`Bận ${Math.round((w.t?a.busy/w.t:0)*100)}% · đã đi ${Math.round(a.dist)} m`}/></button>)}</div>}
  {tab==='staff'&&<div className="station-list">{Object.values(w.stations).filter(st=>st.kind==='cook'||st.stock!==undefined||st.kind==='washer').map(st=><div key={st.id} className={'station-row'+(st.broken?' bad':'')}><span>{st.name}</span><small>{st.broken?'Hỏng':st.kind==='washer'?(w.washer.until!==null?'Đang rửa':'Rảnh'):st.stock!==undefined?`${st.stock}/${st.maxStock} phần`:st.cooking.length?`${st.cooking.length}/${st.capacity||1} đang nấu`:'Trống'}</small></div>)}</div>}
  {tab==='log'&&<ol className="feed">{[...w.feed].reverse().slice(0,40).map((f,i)=><li key={i} className={f.kind}><time>{fmt(f.t)}</time>{f.text}</li>)}</ol>}
  </>}
  <label className="check heat-toggle"><input type="checkbox" checked={s.showHeat} onChange={e=>s.setHeat(e.target.checked)}/> Bản đồ nhiệt (đi lại & ùn tắc)</label>
 </>;
}
function Kpi({label,value,sub,tone=''}:{label:string;value:string;sub?:string;tone?:string|number}){return <div className={'kpi '+(tone||'')}><small>{label}</small><strong>{value}</strong>{sub&&<span>{sub}</span>}</div>;}

function IncidentBar(){
 const s=useShift();const [pick,setPick]=useState<IncidentType|null>(null);const w=getWorld();
 useEffect(()=>()=>useShift.getState().place(null),[]);
 const stockStations=STATION_DEFS.filter(d=>w?w.stations[d.id]?.stock!==undefined:d.stock!==undefined);const cookStations=STATION_DEFS.filter(d=>d.kind==='cook'||d.kind==='washer'||d.kind==='bar');
 const names:Record<IncidentType,string>={spill:'Rác / đổ tràn',rush:'Món gấp',stockout:'Hết nguyên liệu',breakdown:'Hỏng thiết bị'};
 return <section className="incident-bar"><h3>{s.active?'Thả sự cố ngay':'Sự cố định trước'}</h3>
  {!s.active&&<><p className="hint">Chuẩn bị sự cố trước khi bắt đầu ca. Kịch bản tự lưu trên máy theo bố trí hiện tại.</p><label>Xảy ra sau khi bắt đầu (phút)<input type="number" min="0" max="1440" step="0.5" value={s.draftTime/60} onChange={e=>s.setDraftTime(Number(e.target.value)*60)}/></label><p className="hint">0 = ngay đầu ca. Món gấp chỉ có tác dụng khi đã có món đang chờ xử lý.</p></>}
  <div className="incident-buttons">
   <button className={s.placing==='spill'?'on':''} onClick={()=>s.place(s.placing==='spill'?null:'spill')} title="Bấm nút rồi nhấp lên sàn">🧴 Rác / đổ tràn</button>
   <button onClick={()=>s.inject({t:0,type:'rush'})}>⚡ Món gấp</button>
   <button className={pick==='stockout'?'on':''} onClick={()=>setPick(pick==='stockout'?null:'stockout')}>📦 Hết nguyên liệu</button>
   <button className={pick==='breakdown'?'on':''} onClick={()=>setPick(pick==='breakdown'?null:'breakdown')}>🔧 Hỏng thiết bị</button>
  </div>
  {s.placing==='spill'&&<p className="hint">Nhấp vào vị trí trống trên sàn để {s.active?'đặt vũng đổ tràn':`lên lịch đổ tràn lúc ${fmt(s.draftTime)}`}. <button onClick={()=>s.place(null)}>Hủy chọn vị trí</button></p>}
  {pick&&<div className="pick-list">{(pick==='stockout'?stockStations:cookStations).map(d=><button key={d.id} onClick={()=>{s.inject({t:0,type:pick,station:d.id});setPick(null);}}>{d.name}</button>)}</div>}
  {!s.active&&<div className="planned-incidents" aria-label="Danh sách sự cố định trước"><h4>{s.draft.length} sự cố đã lên lịch</h4>{!s.draft.length&&<p className="hint">Chọn một loại sự cố ở trên để thêm vào ca.</p>}{s.draft.map((i,index)=><div className="planned-incident" key={index}><time>{fmt(i.t)}</time><div><strong>{names[i.type]}</strong><small>{i.station?STATION_DEFS.find(d=>d.id===i.station)?.name:i.at?`Vị trí ${i.at.map(n=>n.toFixed(1)).join(' · ')} m`:'Ưu tiên một món đang xử lý'}</small>{i.t>s.config.duration&&<small className="warn">Sau thời gian nhận khách; có thể không chạy nếu ca đã kết thúc.</small>}</div>{i.at&&<button onClick={()=>useGame.getState().focusAt(i.at!)} aria-label={`Xem vị trí sự cố ${index+1}`}>Xem</button>}<button onClick={()=>s.removeDraft(index)} aria-label={`Xóa sự cố ${index+1}`}>Xóa</button></div>)}</div>}
 </section>;
}

function ShiftSummary({w,sum}:{w:World;sum:Summary}){
 const save=useShift(s=>s.saveRun),start=useShift(s=>s.start);const [saved,setSaved]=useState<RunRecord|null>(null);
 const busiest=[...sum.staff].sort((a,b)=>b.busy-a.busy)[0];
 return <div className="summary">
  <h3>Kết quả ca</h3>
  <div className="kpis">
   <Kpi label="Khách phục vụ" value={`${sum.guests}`} sub={sum.lost?`${sum.lost} nhóm bỏ về`:'không ai bỏ về'} tone={sum.lost?'bad':''}/>
   <Kpi label="Ra món TB / 90%" value={`${sec(sum.ticketAvg)}`} sub={`90%: ${sec(sum.ticketP90)} · bếp ${sec(sum.kitchenAvg)}`}/>
   <Kpi label="Hài lòng" value={`${Math.round(sum.satisfaction)}`} sub="trừ điểm khi chờ ghi món > 1 phút, chờ món > 7 phút" tone={sum.satisfaction<70?'bad':''}/>
   <Kpi label="Đầu bếp đi bộ" value={`${Math.round(sum.chefDistance)} m`} sub={`món chờ ở pass TB ${sec(sum.passWaitAvg)}`}/>
   <Kpi label="Kẹt lối / cắt luồng" value={`${sum.blocked} / ${sum.crossings}`} sub="sạch–bẩn gặp nhau trong 0,8 m"/>
   <Kpi label="Rửa tay / châm hàng" value={`${sum.handwash} / ${sum.restocks}`} sub={sum.plateShortage>1?`thiếu đĩa ${sec(sum.plateShortage)}`:'không thiếu đĩa'} tone={sum.plateShortage>1?'warn':''}/>
  </div>
  {busiest&&<p className="hint">Bận nhất: <b>{busiest.name}</b> ({Math.round(busiest.busy*100)}% thời gian).</p>}
  <h3>Chẩn đoán & khuyến nghị</h3>
  <div className="insights">{insights(w).map((i,k)=><div key={k} className={'insight '+i.level}><strong>{i.title}</strong><span>{i.detail}</span></div>)}</div>
  {hotspots(w).length>0&&<><h3>Điểm ùn tắc</h3><div className="hotspots">{hotspots(w).map((h,k)=><button key={k} onClick={()=>{useShift.getState().setHeat(true);useGame.getState().focusAt([h.x,h.y]);}}><b>{Math.round(h.seconds)}s</b> {h.zone}<small>gần {h.near}</small></button>)}</div></>}
  {sum.incidents.length>0&&<><h3>Sự cố</h3><table className="mini-table"><thead><tr><th>Sự cố</th><th>Xử lý</th><th>Món ảnh hưởng</th><th>Trễ</th></tr></thead><tbody>{sum.incidents.map((i,k)=><tr key={k}><td>{i.label}</td><td>{i.response===null?'—':sec(i.response)}</td><td>{i.affected}</td><td>{sec(i.delay)}</td></tr>)}</tbody></table></>}
  <div className="shift-actions">{saved?<span className="hint good">✓ Đã lưu</span>:<button className="primary" onClick={()=>setSaved(save())}>💾 Lưu kết quả</button>}<button onClick={()=>start({id:'',date:'',layout:'',signature:LAYOUT_SIGNATURE,config:w.config,script:w.script,summary:sum})}>↻ Chạy lại kịch bản</button></div>
 </div>;
}

export function RunCompare({onClose}:{onClose:()=>void}){
 const runs=useShift(s=>s.runs),del=useShift(s=>s.deleteRun);
 const rows:[string,(s:Summary)=>number,(v:number)=>string,'low'|'high'][]=[
  ['Khách phục vụ',s=>s.guests,v=>String(v),'high'],['Nhóm bỏ về',s=>s.lost,v=>String(v),'low'],['Ra món TB',s=>s.ticketAvg,sec,'low'],['Ra món 90%',s=>s.ticketP90,sec,'low'],
  ['Thời gian bếp TB',s=>s.kitchenAvg,sec,'low'],['Món chờ ở pass',s=>s.passWaitAvg,sec,'low'],['Hài lòng',s=>s.satisfaction,v=>String(Math.round(v)),'high'],
  ['Đầu bếp đi bộ',s=>s.chefDistance,v=>Math.round(v)+' m','low'],['Kẹt lối',s=>s.blocked,v=>String(v),'low'],['Cắt luồng sạch–bẩn',s=>s.crossings,v=>String(v),'low'],['Thiếu đĩa',s=>s.plateShortage,sec,'low'],['Kết thúc ca',s=>s.time,sec,'low']];
 const list=runs.slice(-6);
 return <div className="compare-overlay" role="dialog" aria-label="So sánh các lần chạy"><div className="compare-card">
  <header><h2>So sánh phương án</h2><button onClick={onClose} aria-label="Đóng">×</button></header>
  <p className="hint">Ô xanh là tốt nhất ở mỗi hàng. So sánh chỉ công bằng khi cùng seed (hoặc cùng bộ seed) và cùng kịch bản sự cố. <button className="link" onClick={()=>exportCsv(list,rows)}>Xuất CSV</button></p>
  <div className="table-scroll"><table className="compare-table"><thead><tr><th/>{list.map(r=><th key={r.id}><strong>{r.layout}</strong><small>{r.config.servers} PV · {r.config.steward?'có':'không'} rửa chén · luật {r.config.policy}<br/>{r.seeds?`TB ${r.seeds.length} seed`:`seed ${r.config.seed}`} · {r.script.length} sự cố</small><button className="link" onClick={()=>del(r.id)}>Xóa</button></th>)}</tr></thead>
  <tbody>{rows.map(([label,get,show,better])=>{const vals=list.map(r=>get(r.summary));const best=better==='low'?Math.min(...vals):Math.max(...vals);const spread=Math.max(...vals)-Math.min(...vals);
   return <tr key={label}><th>{label}</th>{list.map((r,i)=><td key={r.id} className={spread>0&&vals[i]===best?'best':''}>{show(vals[i])}</td>)}</tr>;})}</tbody></table></div>
 </div></div>;
}

/** Station card when a piece of equipment is selected during a shift. */
export function StationCard(){
 useTicker(4);const selected=useGame(s=>s.selected);const s=useShift();const w=getWorld();
 if(!w||!selected)return null;const st=w.stations[selected];if(!st)return null;
 const cooking=st.cooking.map(id=>w.orders.find(o=>o.id===id)).filter(Boolean);
 return <aside className="station-card"><header><div><span className="eyebrow">TRẠM</span><h3>{st.name}</h3></div><button onClick={()=>useGame.getState().select(null)} aria-label="Đóng">×</button></header>
  <p>{st.broken?`⚠ Đang hỏng${st.repairAt?` · tự sửa sau ${Math.ceil(st.repairAt-w.t)}s`:''}`:st.lock?`Đang dùng: ${w.agents.find(a=>a.id===st.lock)?.name}`:'Sẵn sàng'}</p>
  {st.stock!==undefined&&<p>Tồn: <b>{st.stock}/{st.maxStock}</b> phần</p>}
  {cooking.length>0&&<ul>{cooking.map(o=><li key={o!.id}>{o!.dish.name} · {o!.status==='cooked'?'đã chín, chờ bày':Math.ceil((o!.cookUntil||0)-w.t)+'s'}</li>)}</ul>}
  {st.alt&&<p className="hint">Khi hỏng chuyển sang: {w.stations[st.alt]?.name}</p>}
  <div className="shift-actions">{st.broken?<button onClick={()=>s.repair(st.id)}>Sửa xong</button>:(st.kind==='cook'||st.kind==='washer'||st.kind==='bar')&&<button onClick={()=>s.inject({t:0,type:'breakdown',station:st.id})}>🔧 Gây hỏng</button>}{st.stock!==undefined&&st.stock>0&&<button onClick={()=>s.inject({t:0,type:'stockout',station:st.id})}>📦 Làm hết hàng</button>}</div>
 </aside>;
}

/** Run the current setup over 5 seeds without rendering and keep the average for comparison. */
function SeedEvaluation(){
 const cfg=useShift(s=>s.config),add=useShift(s=>s.addRun);const [state,setState]=useState<{busy:boolean;done:number;result?:Awaited<ReturnType<typeof evaluateSeeds>>;saved?:boolean}>({busy:false,done:0});
 const seeds=[cfg.seed,cfg.seed+1,cfg.seed+2,cfg.seed+3,cfg.seed+4];
 const evaluated=useRef({config:cfg,script:useShift.getState().draft,seeds});
 const run=async()=>{evaluated.current=structuredClone({config:cfg,script:useShift.getState().draft,seeds});setState({busy:true,done:0});const result=await evaluateSeeds(evaluated.current.config,evaluated.current.script,evaluated.current.seeds,done=>setState(s=>({...s,done})));setState({busy:false,done:5,result});};
 const r=state.result;const span=(k:string,f:(v:number)=>string)=>r?`${f(r.range[k][0])} – ${f(r.range[k][1])}`:'';
 return <section className="shift-section">
  <h3>Đánh giá nhanh (5 seed)</h3>
  <p className="hint">Chạy ngầm 5 ca khác nhau về khách đến, dùng cùng kịch bản sự cố định trước, rồi lấy trung bình. Kết luận đáng tin hơn một lần chạy.</p>
  <button className="ghost-btn" disabled={state.busy} onClick={run}>{state.busy?`Đang chạy ${state.done}/5…`:'⚡ Đánh giá cấu hình hiện tại'}</button>
  {r&&<><div className="kpis">
   <Kpi label="Ra món TB" value={sec(r.mean.ticketAvg)} sub={span('ticketAvg',sec)}/>
   <Kpi label="Hài lòng" value={String(Math.round(r.mean.satisfaction))} sub={span('satisfaction',v=>String(Math.round(v)))}/>
   <Kpi label="Khách bỏ về" value={r.mean.lost.toFixed(1)} sub={span('lost',v=>String(v))} tone={r.mean.lost>0?'bad':''}/>
   <Kpi label="Đầu bếp đi bộ" value={Math.round(r.mean.chefDistance)+' m'} sub={span('chefDistance',v=>Math.round(v)+' m')}/>
  </div>
  {state.saved?<p className="hint good">✓ Đã thêm vào bảng so sánh</p>:<button className="ghost-btn" onClick={()=>{add({id:crypto.randomUUID(),date:new Date().toISOString(),layout:LAYOUT_LABEL+' · TB 5 seed',signature:LAYOUT_SIGNATURE,config:evaluated.current.config,script:evaluated.current.script,summary:r.mean,seeds:evaluated.current.seeds});setState(s=>({...s,saved:true}));}}>＋ Thêm vào bảng so sánh</button>}</>}
 </section>;
}

function exportCsv(list:RunRecord[],rows:[string,(s:Summary)=>number,(v:number)=>string,'low'|'high'][]){
 const esc=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
 const head=['Chỉ số',...list.map(r=>`${r.layout} | ${r.config.servers} PV | ${r.config.steward?'có':'không'} rửa chén | luật ${r.config.policy} | seed ${r.seeds?r.seeds.join('/'):r.config.seed} | ${r.script.length} sự cố`)];
 const body=rows.map(([label,get])=>[label,...list.map(r=>String(Math.round(get(r.summary)*10)/10))]);
 // BOM so Excel opens Vietnamese text as UTF-8.
 const csv='﻿'+[head,...body].map(line=>line.map(esc).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='solavita-so-sanh-phuong-an.csv';a.click();URL.revokeObjectURL(url);
}
