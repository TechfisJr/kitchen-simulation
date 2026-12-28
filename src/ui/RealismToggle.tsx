import {useEffect} from 'react';
import {useRealism} from '../world/RealismFX';
import {useLightingMode} from '../world/lightingMode';
import {usePeople} from '../world/peopleToggle';

/** Floating viewport switches for "Ngày / Tối" (L key), "Người" (P key) and "Ảnh thật" (F key). */
export function RealismToggle(){
 const on=useRealism(s=>s.on),toggle=useRealism(s=>s.toggle);
 const lightMode=useLightingMode(s=>s.mode),toggleLight=useLightingMode(s=>s.toggle);
 const people=usePeople(s=>s.on),togglePeople=usePeople(s=>s.toggle);
 const isDark=lightMode==='dark';

 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const t=e.target as HTMLElement|null;
   if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.key==='f'||e.key==='F')toggle();
   if(e.key==='l'||e.key==='L')toggleLight();
   if(e.key==='p'||e.key==='P')togglePeople();
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[toggle,toggleLight,togglePeople]);

 const pillBase={
  display:'flex',alignItems:'center',gap:7,padding:'8px 14px',borderRadius:999,
  border:'1px solid var(--hud-line, rgba(255,255,255,.18))',
  font:'600 13px/1 inherit',cursor:'pointer',backdropFilter:'blur(14px)',
  boxShadow:'var(--hud-shadow, 0 6px 20px rgba(0,0,0,.25))',
 } as const;

 return <div style={{position:'absolute',right:24,top:86,zIndex:25,display:'flex',alignItems:'center',gap:8}}>
  <button onClick={toggleLight} title="Chuyển ánh sáng Ban ngày dịu / Buổi tối ấm (phím L)" aria-pressed={isDark} style={{
   ...pillBase,
   background:isDark?'rgba(24,22,28,.86)':'rgba(246,238,224,.90)',
   color:isDark?'#f4dfb6':'#2b2218',
  }}>
   <span style={{fontSize:14,lineHeight:1}}>{isDark?'☾':'☀'}</span>
   {isDark?'Tối':'Ngày'}
  </button>
  <button onClick={togglePeople} title="Hiện / ẩn người trong cảnh (phím P)" aria-pressed={people} style={{
   ...pillBase,
   background:people?'var(--hud-bg, rgba(20,18,15,.72))':'rgba(246,238,224,.90)',
   color:people?'var(--hud-text, #f3ece0)':'#2b2218',
  }}>
   <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" style={{opacity:people?1:.55}}><circle cx="8" cy="4.2" r="2.9" fill="currentColor"/><path d="M2.4 15c.3-3.6 2.6-5.6 5.6-5.6s5.3 2 5.6 5.6z" fill="currentColor"/>{!people&&<path d="M1.5 1.5l13 13" stroke="currentColor" strokeWidth="1.6"/>}</svg>
   Người · {people?'Bật':'Tắt'}
  </button>
  <button onClick={toggle} title="Bật/tắt chế độ ảnh thật (phím F)" aria-pressed={on} style={{
   ...pillBase,
   background:on?'rgba(214,170,96,.92)':'var(--hud-bg, rgba(20,18,15,.72))',
   color:on?'#1b140b':'var(--hud-text, #f3ece0)',
  }}>
   <span style={{width:8,height:8,borderRadius:8,background:on?'#1b140b':'rgba(255,255,255,.45)'}}/>
   Ảnh thật · {on?'Bật':'Tắt'}
  </button>
 </div>;
}
