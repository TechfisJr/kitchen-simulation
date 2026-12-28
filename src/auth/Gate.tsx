import {lazy,Suspense,useEffect,useState,type FormEvent} from 'react';
import {passwordHash} from './hash';
import './gate.css';

/** Digest of SITE_PASSWORD, set by vite.config.ts; null when no password is configured. */
declare const __GATE_HASH__:string|null;
const EXPECTED=typeof __GATE_HASH__==='undefined'?null:__GATE_HASH__;
const KEY='solavita.gate';

// The app (3D code, floor data) is only requested once the gate is open.
const App=lazy(()=>import('../ui/App').then(m=>({default:m.App})));

// Changing floor or theme reloads the page: remember the entry. A new password makes the stored digest stale.
const remembered=()=>{try{return localStorage.getItem(KEY)===EXPECTED;}catch{return false;}};

export function Gate(){
 const [open,setOpen]=useState(()=>EXPECTED===null||remembered());
 const [value,setValue]=useState(''),[wrong,setWrong]=useState(false);
 // The boot splash (index.html) stays for the app's own loader to take over, but must not cover the password field.
 useEffect(()=>{if(!open)document.getElementById('boot-splash')?.remove();},[open]);
 if(open)return <Suspense fallback={null}><App/></Suspense>;
 const submit=(e:FormEvent)=>{
  e.preventDefault();
  if(passwordHash(value)!==EXPECTED){setWrong(true);setValue('');return;}
  try{localStorage.setItem(KEY,EXPECTED);}catch{/* storage unavailable: asked again next time */}
  setOpen(true);
 };
 return <main className="gate">
  <form onSubmit={submit}>
   <h1>SOLAVITA</h1>
   <label htmlFor="gate-password">Mật khẩu</label>
   <input id="gate-password" type="password" autoComplete="current-password" autoFocus required value={value}
    aria-invalid={wrong} aria-describedby="gate-error" onChange={e=>{setValue(e.target.value);setWrong(false);}}/>
   <p id="gate-error" role="alert">{wrong?'Mật khẩu chưa đúng. Hãy nhập lại.':''}</p>
   <button type="submit">Vào xem</button>
  </form>
 </main>;
}
