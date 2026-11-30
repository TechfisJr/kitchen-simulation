import {create} from 'zustand';
import {useEffect,useMemo,useState} from 'react';
import * as T from 'three';
import {plan,contract,expand,sourceItems,loadVariants,saveVariants,activateVariant,ACTIVE_VARIANT,type LayoutMove,type PlanItem} from '../data/layout';
import {canPlaceFurniture} from '../game/navigation';
import {useGame} from '../game/store';

/* =====================================================================
 * Layout editor (step "đổi bố trí"): move / rotate kitchen equipment,
 * validate clearances live, save as a named variant, then reload to run it.
 * Moves are stored in drawing coordinates so they hold in both space modes.
 * ===================================================================== */

const NOT_EDITABLE=new Set(['partition_wall','column_square','door_single','door_double','floor_drain','exhaust_hood','heating_lamp_ceiling','dining_table_2','staircase_fire_exit','elevator_door_bank','wc_toilet','wc_lavabo']);
export const editable=(it:PlanItem|undefined)=>!!it&&!NOT_EDITABLE.has(it.catalogKey)&&it.id.startsWith('k_');
const source=(id:string)=>sourceItems.find(i=>i.id===id);

interface EditorState{active:boolean;moves:Record<string,LayoutMove>;selected:string|null;name:string;past:Record<string,LayoutMove>[];future:Record<string,LayoutMove>[];
 open:(opts?:{keepCamera?:boolean;select?:string|null})=>void;close:()=>void;undo:()=>void;redo:()=>void;select:(id:string|null)=>void;nudge:(dx:number,dy:number)=>void;rotate:()=>void;placeAt:(x:number,y:number)=>void;reset:(id:string)=>void;setName:(n:string)=>void}
export const useLayoutEditor=create<EditorState>((set,get)=>{
 // Every edit records the previous moves so Hoàn tác / Làm lại work across nudges, rotations and placements.
 const commit=(moves:Record<string,LayoutMove>)=>set({moves,past:[...get().past.slice(-79),get().moves],future:[]});
 return {active:false,moves:{},selected:null,name:'',past:[],future:[],
 open:(opts={})=>{if(get().active){if(opts.select!==undefined)get().select(opts.select);return;}
  set({active:true,moves:structuredClone(ACTIVE_VARIANT?.moves||{}),past:[],future:[],selected:null,name:ACTIVE_VARIANT?ACTIVE_VARIANT.name+' (sửa)':'Phương án '+(loadVariants().length+1)});
  if(opts.select)get().select(opts.select);
  if(!opts.keepCamera){useGame.getState().setCamera('top');useGame.getState().focusAt(expand(9.3,3));}},
 close:()=>set({active:false,selected:null,past:[],future:[]}),
 undo:()=>{const past=get().past;if(!past.length)return;set({moves:past[past.length-1],past:past.slice(0,-1),future:[get().moves,...get().future]});},
 redo:()=>{const [next,...rest]=get().future;if(!next)return;set({moves:next,future:rest,past:[...get().past,get().moves]});},
 select:id=>set({selected:id&&editable(plan.items.find(i=>i.id===id))?id:null}),
 nudge:(dx,dy)=>{const id=get().selected;if(!id)return;const cur=current(get().moves,id);if(!cur)return;commit({...get().moves,[id]:{...cur,x:+(cur.x+dx).toFixed(3),y:+(cur.y+dy).toFixed(3)}});},
 rotate:()=>{const id=get().selected;if(!id)return;const cur=current(get().moves,id);if(!cur)return;commit({...get().moves,[id]:{...cur,rot:(cur.rot+90)%360}});},
 placeAt:(x,y)=>{const id=get().selected;if(!id)return;const cur=current(get().moves,id);if(!cur)return;const [sx,sy]=contract(x,y);commit({...get().moves,[id]:{...cur,x:Math.round(sx*20)/20,y:Math.round(sy*20)/20}});},
 reset:id=>{const m={...get().moves};const s=source(id);if(s)m[id]={x:s.x,y:s.y,rot:s.rot};commit(m);},
 setName:name=>set({name}),
};});
/** Current pose of an item in drawing coordinates (edited move or source). */
function current(moves:Record<string,LayoutMove>,id:string):LayoutMove|null{const s=source(id);if(!s)return null;return moves[id]||{x:s.x,y:s.y,rot:s.rot};}
/** World footprint of an edited item and whether it fits. */
export function footprint(id:string,moves:Record<string,LayoutMove>){
 const it=plan.items.find(i=>i.id===id),m=current(moves,id);if(!it||!m)return null;
 const [x,y]=expand(m.x,m.y);const a=m.rot*Math.PI/180;
 const ok=canPlaceFurniture({id,x,y,w:it.w-.004,d:it.d-.004,a,h:it.h});
 return {x,y,a,w:it.w,d:it.d,h:it.h,ok};
}
const changed=(moves:Record<string,LayoutMove>)=>Object.entries(moves).filter(([id,m])=>{const s=source(id);return s&&(Math.abs(s.x-m.x)>.001||Math.abs(s.y-m.y)>.001||s.rot!==m.rot);});

export function LayoutEditorPanel(){
 const e=useLayoutEditor();const selectedInGame=useGame(s=>s.selected);
 useEffect(()=>{if(e.active)e.select(selectedInGame);},[selectedInGame,e.active]);
 useEffect(()=>{if(!e.active)return;const key=(ev:KeyboardEvent)=>{if((ev.target as HTMLElement)?.tagName==='INPUT')return;const step=ev.shiftKey?.25:.05;
  if(ev.key==='ArrowLeft'){e.nudge(-step,0);ev.preventDefault();}if(ev.key==='ArrowRight'){e.nudge(step,0);ev.preventDefault();}if(ev.key==='ArrowUp'){e.nudge(0,-step);ev.preventDefault();}if(ev.key==='ArrowDown'){e.nudge(0,step);ev.preventDefault();}if(ev.key.toLowerCase()==='r'&&!ev.ctrlKey)e.rotate();if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='z'){ev.preventDefault();if(ev.shiftKey)e.redo();else e.undo();}if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='y'){ev.preventDefault();e.redo();}};
  window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[e.active,e.selected,e.past,e.future]);
 const [error,setError]=useState('');
 if(!e.active)return null;
 const list=changed(e.moves);const it=e.selected?plan.items.find(i=>i.id===e.selected):null;const fp=e.selected?footprint(e.selected,e.moves):null;
 const invalid=list.filter(([id])=>!footprint(id,e.moves)?.ok);
 const save=()=>{if(invalid.length){setError('Còn thiết bị chồng lên vật khác: '+invalid.map(([id])=>plan.items.find(i=>i.id===id)?.name).join(', '));return;}
  if(!list.length){setError('Chưa dời thiết bị nào.');return;}
  const variants=loadVariants();const id='v'+Date.now().toString(36);variants.push({id,name:e.name.trim()||'Phương án mới',moves:Object.fromEntries(list),created:new Date().toISOString()});saveVariants(variants);activateVariant(id);};
 return <aside className="layout-editor" aria-label="Chỉnh bố trí">
  <header><div><span className="eyebrow">CHỈNH BỐ TRÍ</span><h2>Dời thiết bị bếp</h2></div><button onClick={e.close} aria-label="Đóng">×</button></header>
  <p className="hint">Nhấp một thiết bị trong bếp để chọn. Dùng phím mũi tên để dời 5 cm (giữ Shift để dời 25 cm), phím R để xoay 90°, hoặc nhấp lên sàn để đặt thiết bị tới đó. Viền xanh là hợp lệ, viền đỏ là đang chạm vật khác.</p>
  {it?<div className="editor-item"><strong>{it.name}</strong><small>{it.w.toFixed(2)} × {it.d.toFixed(2)} m · {fp?.ok?'✓ hợp lệ':'✕ chạm vật khác'}</small>
   <div className="pad"><button onClick={()=>e.nudge(0,-.05)} aria-label="Lên">↑</button><div><button onClick={()=>e.nudge(-.05,0)} aria-label="Trái">←</button><button onClick={e.rotate} aria-label="Xoay">⟳</button><button onClick={()=>e.nudge(.05,0)} aria-label="Phải">→</button></div><button onClick={()=>e.nudge(0,.05)} aria-label="Xuống">↓</button></div>
   <button className="ghost-btn" onClick={()=>e.reset(it.id)}>Về vị trí bản vẽ</button></div>:<p className="hint">Chưa chọn thiết bị.</p>}
  <h3>Đã dời ({list.length})</h3>
  <ul className="moved">{list.map(([id])=>{const f=footprint(id,e.moves);return <li key={id} className={f?.ok?'':'bad'}><button className="link" onClick={()=>{e.select(id);useGame.getState().select(id);}}>{plan.items.find(i=>i.id===id)?.name}</button><button className="link" onClick={()=>e.reset(id)}>Hoàn tác</button></li>;})}</ul>
  <label>Tên phương án<input value={e.name} onChange={ev=>e.setName(ev.target.value)}/></label>
  {error&&<p className="hint bad">{error}</p>}
  <div className="shift-actions"><button className="primary" onClick={save}>Lưu & áp dụng (tải lại)</button><button onClick={e.close}>Hủy</button></div>
 </aside>;
}

/** Ghost footprints for edited equipment (3D). */
export function LayoutGhosts(){
 const e=useLayoutEditor();
 const ids=useMemo(()=>[...new Set([...changed(e.moves).map(([id])=>id),...(e.selected?[e.selected]:[])])],[e.moves,e.selected]);
 if(!e.active)return null;
 return <>{ids.map(id=>{const f=footprint(id,e.moves);if(!f)return null;const color=f.ok?'#5fd08a':'#ff5a4f';
  return <group key={id} position={[f.x,0,f.y]} rotation={[0,-f.a,0]}>
   <mesh position={[0,f.h/2,0]} raycast={()=>null}><boxGeometry args={[f.w,f.h,f.d]}/><meshBasicMaterial color={color} transparent opacity={id===e.selected?.32:.2} depthWrite={false}/></mesh>
   <lineSegments position={[0,f.h/2,0]} raycast={()=>null}><edgesGeometry args={[new T.BoxGeometry(f.w,f.h,f.d)]}/><lineBasicMaterial color={color}/></lineSegments>
   <mesh position={[0,.02,f.d/2+.18]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}><circleGeometry args={[.09,3]}/><meshBasicMaterial color={color}/></mesh>
  </group>;})}</>;
}
