import {InteractionMenu} from './InteractionUI';
import {useSimulation,body} from '../interaction/engine';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {useGame} from '../game/store';
import {useContent,resolveObject,applicableSops,objectPosition} from '../content/store';
import {executeAction,actionAvailability} from '../content/actions';
import {selectObject} from '../content/selection';
import {ObjectPreview} from './ObjectPreview';
import {logEvent} from '../game/registry';
import {zoneAt} from '../data/layout';
import {Icon} from './Icon';
import {PortActions} from '../travel/TravelUI';
import {focusObject} from './Shell';
import type {ResolvedObject} from '../content/schema';

/* Right-hand inspector: Thuộc tính · Tài sản liên quan · Ghi chú.
 * The primary actions sit on top; reference material folds away in sections. */

const CATEGORY_ICON:Record<string,string>={'Thiết bị nấu':'sun','Thiết bị lạnh':'box','Bàn & bề mặt':'grid4','Rửa & vệ sinh':'palette','Kiến trúc':'home','Dụng cụ':'tag','Nội thất & thiết bị':'cube'};
const FAV_KEY='solavita.favorites',NOTE_KEY='solavita.notes';
const readJSON=<T,>(k:string,d:T):T=>{try{return JSON.parse(localStorage.getItem(k)||'')??d;}catch{return d;}};
const writeJSON=(k:string,v:unknown)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{/* private mode */}};
const num=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)?n.toFixed(2):'—';};

function Section({title,icon,open,onToggle,children,count}:{title:string;icon:string;open:boolean;onToggle:()=>void;children:ReactNode;count?:number}){
 return <section className={'ins-section '+(open?'open':'')}><button className="ins-section-head" onClick={onToggle} aria-expanded={open}><Icon name="chevronDown" size={15} className="chev"/><Icon name={icon} size={15}/><span>{title}</span>{count!==undefined&&<small>{count}</small>}</button>{open&&<div className="ins-section-body">{children}</div>}</section>;
}

export function ObjectInspector(){
 useSimulation(s=>s.revision);
 const selected=useGame(s=>s.selected),revision=useGame(s=>s.revision),tray=useGame(s=>s.tray);void revision;void tray;
 const {pack,panel,mode}=useContent();
 const [tab,setTab]=useState<'props'|'related'|'notes'>('props');
 const [open,setOpen]=useState<Record<string,boolean>>({actions:true,info:true});
 const [favs,setFavs]=useState<string[]>(()=>readJSON(FAV_KEY,[]));
 // Actions that "open" a panel (Kiến thức, SOP, 3D, Chi tiết) unfold the matching section.
 useEffect(()=>{const map:Record<string,string>={knowledge:'knowledge',sop:'sop',preview:'preview',inspect:'tech',actions:'actions'};const k=map[panel];if(k){setTab('props');setOpen(o=>({...o,[k]:true}));}},[panel]);
 const o=resolveObject(selected);if(!o||mode==='studio')return null;
 const toggle=(k:string)=>setOpen(s=>({...s,[k]:!s[k]}));
 const fav=favs.includes(o.instance.id);
 const toggleFav=()=>{const next=fav?favs.filter(x=>x!==o.instance.id):[...favs,o.instance.id];setFavs(next);writeJSON(FAV_KEY,next);};
 const p=o.properties,zone=zoneAt(o.instance.position[0],o.instance.position[2]);
 const sops=applicableSops(o),knowledge=pack.knowledge.filter(k=>o.definition.knowledgeIds.includes(k.id));
 const actions=o.definition.actionIds.map(id=>pack.actions.find(a=>a.id===id)!).filter(Boolean);
 const caps=o.definition.capabilities.filter(c=>!['selectable','inspectable'].includes(c)).map(c=>pack.capabilities.find(x=>x.id===c)?.name||c);
 return <aside className="inspector v2" aria-label="Thuộc tính đối tượng">
  <nav className="ins-tabs">{([['props','Thuộc tính'],['related','Tài sản liên quan'],['notes','Ghi chú']] as const).map(([k,l])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}</nav>
  <header className="ins-head">
   <div className="thumb"><Icon name={CATEGORY_ICON[o.definition.category]||'cube'} size={30}/></div>
   <div className="ins-title"><h2>{o.name}</h2><div className="chips"><span className="on">{o.definition.category}</span><span>{zone}</span>{sops.length>0&&<span>SOP · {sops.length}</span>}</div></div>
   <div className="ins-head-actions"><button className={fav?'fav on':'fav'} onClick={toggleFav} title={fav?'Bỏ ghim':'Ghim vào yêu thích'} aria-label="Yêu thích"><Icon name="star" size={17}/></button><button onClick={()=>selectObject(null)} title="Đóng (Esc)" aria-label="Bỏ chọn đối tượng"><Icon name="x" size={17}/></button></div>
  </header>
  <div className="ins-body">
   {tab==='props'&&<>
    <PortActions id={o.instance.id}/>
    <Section title="Thao tác" icon="play" open={!!open.actions} onToggle={()=>toggle('actions')}><InteractionMenu id={o.instance.id}/></Section>
    <Section title="Thông tin cơ bản" icon="tag" open={!!open.info} onToggle={()=>toggle('info')}>
     <dl className="info-rows">
      <div><dt><Icon name="pin" size={15}/>Vị trí</dt><dd>{zone}</dd></div>
      <div><dt><Icon name="ruler" size={15}/>Kích thước (D×R×C)</dt><dd>{num(p.width)} × {num(p.depth)} × {num(p.height)} m</dd></div>
      <div><dt><Icon name="layers" size={15}/>Nhóm</dt><dd>{o.definition.category}</dd></div>
      <div><dt><Icon name="grid4" size={15}/>Công năng</dt><dd>{caps.join(', ')||'—'}</dd></div>
      {p.source!==undefined&&<div><dt><Icon name="file" size={15}/>Nguồn</dt><dd>{String(p.source)}</dd></div>}
      {p.specificationStatus!==undefined&&<div><dt><Icon name="clipboard" size={15}/>Thông số</dt><dd>{String(p.specificationStatus)}</dd></div>}
     </dl>
    </Section>
    <Section title="Mô tả" icon="note" open={!!open.desc} onToggle={()=>toggle('desc')}><p className="desc">{o.description}</p></Section>
    <Section title="Kiến thức" icon="file" count={knowledge.length} open={!!open.knowledge} onToggle={()=>toggle('knowledge')}>
     {!knowledge.length&&<p className="muted">Chưa có tài liệu liên kết.</p>}
     {knowledge.map(k=><article key={k.id}><span className="review-tag">{k.status==='draft'?'BẢN NHÁP · CẦN RÀ SOÁT':'ĐÃ RÀ SOÁT'} · v{k.version}</span><h3>{k.title}</h3><p>{k.body}</p>{k.references.map(r=><a key={r.url} href={r.url} target="_blank" rel="noreferrer">{r.title} ↗</a>)}</article>)}
    </Section>
    <Section title="Quy trình (SOP)" icon="clipboard" count={sops.length} open={!!open.sop} onToggle={()=>toggle('sop')}>
     {!sops.length&&<p className="muted">Chưa có SOP phù hợp.</p>}
     {sops.map(s=><details key={s.id} open={sops.length===1} onToggle={e=>{if(e.currentTarget.open)logEvent('sop.viewed',useGame.getState().activeChef,o.instance.id,{sopId:s.id,version:s.version});}}><summary>{s.title}</summary><span className="review-tag">{s.status==='draft'?'BẢN NHÁP · CHƯA ĐƯỢC CHUYÊN GIA DUYỆT':s.status==='archived'?'LƯU TRỮ':'ĐÃ RÀ SOÁT'} · v{s.version}</span><p>{s.description}</p><h3>Điều kiện trước</h3><ul>{s.preconditions.map((x,i)=><li key={i}>{x}</li>)}</ul>{s.warnings.map((w,i)=><p className="sop-warning" key={i}>{w}</p>)}<ol className="sop-steps">{s.steps.map(step=><li key={step.id}>{step.condition&&<small>{step.condition}</small>}{step.instruction}</li>)}</ol><h3>Kết quả mong đợi</h3><ul>{s.outcomes.map((x,i)=><li key={i}>{x}</li>)}</ul>{s.media.map(m=><div key={m.url}>{m.kind==='image'?<a href={m.url} target="_blank" rel="noreferrer"><img className="sop-image" src={m.url} alt={m.title}/></a>:m.kind==='video'?<video src={m.url} controls preload="metadata"/>:<a href={m.url} target="_blank" rel="noreferrer">{m.title} ↗</a>}</div>)}</details>)}
    </Section>
    <Section title="Xem 3D" icon="cube" open={!!open.preview} onToggle={()=>toggle('preview')}><ObjectPreview object={o}/></Section>
    <Section title="Kỹ thuật & trạng thái" icon="settings" open={!!open.tech} onToggle={()=>toggle('tech')}>
     <div className="object-meta"><code>{o.instance.id}</code></div>
     <h3>Trạng thái mô phỏng</h3>{!Object.keys(o.definition.stateSchema).length&&<p className="muted">Chưa có trạng thái runtime cho đối tượng này.</p>}
     <dl>{Object.entries(o.definition.stateSchema).map(([k,s])=><div key={k}><dt>{k}<small>{s.source==='runtime'?'Runtime':s.source==='planned'?'Dự kiến':'Cấu hình'}</small></dt><dd>{s.source==='planned'?'Chưa mô phỏng':String(o.states[k]??'Không có')}</dd></div>)}</dl>
     <details><summary>Dữ liệu thô</summary><pre>{JSON.stringify(body(o.instance.id),null,2)}</pre></details>
     <h3>Tất cả thao tác định nghĩa</h3>{actions.map(a=>{const reason=actionAvailability(a,o);return <article className="action-detail" key={a.id}><div className="action-heading"><strong>{a.name}</strong><span className={a.status==='planned'?'planned':'implemented'}>{a.status==='planned'?'Dự kiến':'Đã triển khai'}</span></div>{a.effects.length>0&&<p>Kết quả: {a.effects.join('; ')}</p>}<button disabled={!!reason} onClick={()=>executeAction(a.id,o.instance.id)}>{reason||'Thực hiện'}</button></article>;})}
    </Section>
   </>}
   {tab==='related'&&<Related o={o}/>}
   {tab==='notes'&&<Notes id={o.instance.id}/>}
  </div>
 </aside>;
}

function Related({o}:{o:ResolvedObject}){
 const pack=useContent(s=>s.pack);
 const {same,near}=useMemo(()=>{
  const here=objectPosition(o.instance.id);const zone=zoneAt(here[0],here[2]);
  const others=pack.instances.filter(i=>i.id!==o.instance.id).map(i=>({i,r:resolveObject(i.id,pack)})).filter(x=>x.r&&x.r.definition.category!=='Kiến trúc');
  const same=others.filter(x=>x.i.definitionId===o.definition.id).slice(0,8);
  const near=others.filter(x=>x.i.definitionId!==o.definition.id&&zoneAt(x.i.position[0],x.i.position[2])===zone)
   .map(x=>({...x,d:Math.hypot(x.i.position[0]-here[0],x.i.position[2]-here[2])})).sort((a,b)=>a.d-b.d).slice(0,10);
  return {same,near};
 },[o.instance.id,o.definition.id,pack]);
 return <>
  <h4 className="ins-sub">Cùng loại ({same.length})</h4>
  {!same.length&&<p className="muted">Không có đối tượng cùng loại.</p>}
  <div className="related-rows">{same.map(({i,r})=><button key={i.id} onClick={()=>focusObject(i.id)}><Icon name="box" size={15}/><span>{r!.name}</span><small>{zoneAt(i.position[0],i.position[2])}</small></button>)}</div>
  <h4 className="ins-sub">Gần đó trong cùng khu vực</h4>
  <div className="related-rows">{near.map(({i,r,d})=><button key={i.id} onClick={()=>focusObject(i.id)}><Icon name="pin" size={15}/><span>{r!.name}</span><small>{d.toFixed(1)} m</small></button>)}</div>
 </>;
}

function Notes({id}:{id:string}){
 const [all,setAll]=useState<Record<string,{text:string;at:string}[]>>(()=>readJSON(NOTE_KEY,{}));const [text,setText]=useState('');
 const list=all[id]||[];
 const save=(next:typeof all)=>{setAll(next);writeJSON(NOTE_KEY,next);};
 const add=()=>{const t=text.trim();if(!t)return;save({...all,[id]:[{text:t,at:new Date().toISOString()},...list]});setText('');};
 return <div className="notes-tab">
  <textarea value={text} onChange={e=>setText(e.target.value)} placeholder="Ghi chú cho đối tượng này: cần kiểm tra, đề xuất dời, thông số thực tế…" rows={3} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))add();}}/>
  <div className="notes-actions"><small>Lưu trên trình duyệt này · Ctrl+Enter để thêm</small><button onClick={add} disabled={!text.trim()}>Thêm ghi chú</button></div>
  {!list.length&&<p className="muted">Chưa có ghi chú.</p>}
  {list.map((n,i)=><div className="note-item" key={i}><p>{n.text}</p><small>{new Date(n.at).toLocaleString('vi-VN')}</small><button onClick={()=>save({...all,[id]:list.filter((_,j)=>j!==i)})} aria-label="Xóa ghi chú"><Icon name="x" size={14}/></button></div>)}
 </div>;
}
