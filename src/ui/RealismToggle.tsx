import {useEffect} from 'react';
import {useRealism} from '../world/RealismFX';

/** Floating switch for the "Ảnh thật" render demo (also the F key). */
export function RealismToggle(){
 const on=useRealism(s=>s.on),toggle=useRealism(s=>s.toggle);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const t=e.target as HTMLElement|null;
   if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
   if((e.key==='f'||e.key==='F')&&!e.ctrlKey&&!e.metaKey&&!e.altKey)toggle();
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[toggle]);
 return <button onClick={toggle} title="Bật/tắt chế độ ảnh thật (phím F)" aria-pressed={on} style={{
  position:'absolute',right:24,top:86,zIndex:25,display:'flex',alignItems:'center',gap:8,padding:'8px 14px',borderRadius:999,
  border:'1px solid var(--hud-line, rgba(255,255,255,.18))',background:on?'rgba(214,170,96,.92)':'var(--hud-bg, rgba(20,18,15,.72))',
  color:on?'#1b140b':'var(--hud-text, #f3ece0)',font:'600 13px/1 inherit',cursor:'pointer',backdropFilter:'blur(14px)',boxShadow:'var(--hud-shadow, 0 6px 20px rgba(0,0,0,.25))',
 }}>
  <span style={{width:8,height:8,borderRadius:8,background:on?'#1b140b':'rgba(255,255,255,.45)'}}/>
  Ảnh thật · {on?'Bật':'Tắt'}
 </button>;
}
