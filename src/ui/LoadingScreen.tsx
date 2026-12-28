import {useEffect,useMemo,useRef,useState} from 'react';
import {BrandMark} from './Icon';
import {plan} from '../data/layout';
import {FLOOR,floorTag} from '../data/building';
import {THEME} from '../data/themes';
import './loading.css';

const STAGES:[number,string][]=[[0,'Đang dựng kết cấu & tường bao'],[25,'Đang lát sàn, hoàn thiện bề mặt'],[55,'Đang bố trí nội thất & thiết bị'],[85,'Đang thắp đèn, hoàn thiện ánh sáng']];

/** Full-screen loader: the floor's own plan draws itself in gold as the assets stream in. Once the scene has opened,
 *  later loads (another camera, people, a theme's extras) only show a small chip and never cover the scene again. */
export function LoadingScreen({active,progress,eyebrow,label}:{active:boolean;progress:number;eyebrow?:string;label?:string}){
 // Active from the first paint, so the boot splash hands over without a gap. Coming back from the building view to a
 // floor that is already open, there is nothing to cover.
 const [mounted,setMounted]=useState(active);
 const [opened,setOpened]=useState(!active);
 const [shown,setShown]=useState(0);
 const target=useRef(0),wasActive=useRef(active);
 if(active&&!wasActive.current){target.current=0;setShown(0);}
 wasActive.current=active;
 target.current=active?Math.max(target.current,progress):100;

 useEffect(()=>{document.getElementById('boot-splash')?.remove();},[]);
 useEffect(()=>{
  if(active){setMounted(true);return;}
  const t=setTimeout(()=>{setMounted(false);setOpened(true);},900);
  return()=>clearTimeout(t);
 },[active]);
 // Ease the readout towards the real progress so it never jumps or runs backwards.
 useEffect(()=>{
  if(!mounted)return;
  let raf=0;
  const tick=()=>{setShown(v=>{const d=target.current-v;return Math.abs(d)<.05?target.current:v+d*.08;});raf=requestAnimationFrame(tick);};
  raf=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(raf);
 },[mounted]);

 const drawing=useMemo(()=>{
  const pad=.8,w=plan.room.width,d=plan.room.depth;
  const outline=plan.room.walls.map(([x,y])=>`${x},${y}`).join(' ');
  let perimeter=0;plan.room.walls.forEach((p,i,a)=>{const q=a[(i+1)%a.length];perimeter+=Math.hypot(q[0]-p[0],q[1]-p[1]);});
  const items=[...plan.items].filter(i=>i.w>.05&&i.d>.05).sort((a,b)=>(a.y+a.x*.35)-(b.y+b.x*.35))
   .map((i,n,all)=>({key:i.id,x:i.x,y:i.y,w:i.w,d:i.d,rot:i.rot||0,structural:/wall|col|pillar|partition/i.test(i.catalogKey+i.id),at:8+n/all.length*84}));
  return {viewBox:`${-pad} ${-pad} ${w+pad*2} ${d+pad*2}`,outline,perimeter,items};
 },[]);

 if(!mounted)return null;
 const pct=Math.min(100,Math.round(shown));
 const stage=label??[...STAGES].reverse().find(([at])=>pct>=at)![1];
 if(opened)return <div className={`loader-chip${active?'':' loader-chip-done'}`} role="status" aria-live="polite">
  <svg viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="8"/><circle className="arc" cx="10" cy="10" r="8" style={{strokeDashoffset:50.3*(1-shown/100)}}/></svg>
  <span>Đang tải thêm</span><b>{pct}%</b>
 </div>;
 // `loading` has no style: the film scripts wait until it is gone.
 return <div className={`loader${active?' loading':' loader-done'}`} role="status" aria-live="polite" aria-label={`Đang tải ${pct}%`}>
  <div className="loader-glow"/>
  <div className="loader-card">
   <div className="loader-brand"><BrandMark/><span>SOLAVITA</span></div>
   <div className="loader-eyebrow">{eyebrow??`TẦNG ${floorTag(FLOOR)} · ${FLOOR.purpose.toUpperCase()}`}</div>
   <svg className="loader-plan" viewBox={drawing.viewBox} aria-hidden>
    <polygon className="loader-outline" points={drawing.outline} style={{strokeDasharray:drawing.perimeter,strokeDashoffset:drawing.perimeter*(1-Math.min(1,shown/40))}}/>
    {drawing.items.map(i=><rect key={i.key} className={`loader-item${i.structural?' is-wall':''}${shown>=i.at?' on':''}`}
     x={-i.w/2} y={-i.d/2} width={i.w} height={i.d} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}/>)}
    <line className="loader-scan" x1={-1} x2={plan.room.width+1} y1={plan.room.depth*Math.min(1,shown/100)} y2={plan.room.depth*Math.min(1,shown/100)}/>
   </svg>
   <div className="loader-meta">
    <span className="loader-stage" key={active?stage:'ready'}>{active?stage:'Sẵn sàng'}</span>
    <span className="loader-pct">{pct}<small>%</small></span>
   </div>
   <div className="loader-bar"><i style={{width:`${shown}%`}}/></div>
   <div className="loader-theme">{THEME.label}</div>
  </div>
 </div>;
}
