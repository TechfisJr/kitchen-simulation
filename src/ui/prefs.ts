import {create} from 'zustand';

/* User preferences (per browser) and live first-person look state. */
export type LookMode='lock'|'drag';
export interface Prefs{
 /** 'lock': click the scene to capture the mouse, move to look. 'drag': hold and drag (touchpads). */
 lookMode:LookMode;
 /** Mouse-look sensitivity multiplier (1 = default). */
 sensitivity:number;
 /** Max look up/down angle, degrees. */
 pitchLimit:number;
 invertY:boolean;
}
const KEY='solavita.prefs.v1';
const DEFAULTS:Prefs={lookMode:'lock',sensitivity:1,pitchLimit:70,invertY:false};
function load():Prefs{try{const raw=localStorage.getItem(KEY);return raw?{...DEFAULTS,...JSON.parse(raw)}:DEFAULTS;}catch{return DEFAULTS;}}
interface PrefState extends Prefs{set:(p:Partial<Prefs>)=>void;reset:()=>void}
export const usePrefs=create<PrefState>((set,get)=>({...load(),
 set:p=>{set(p);const {lookMode,sensitivity,pitchLimit,invertY}=get();try{localStorage.setItem(KEY,JSON.stringify({lookMode,sensitivity,pitchLimit,invertY}));}catch{/* private mode */}},
 reset:()=>{set(DEFAULTS);try{localStorage.removeItem(KEY);}catch{/* private mode */}},
}));

/** Whether the mouse is currently captured for first-person look. */
/** `unsupported`: the browser refused pointer lock (e.g. embedded preview) — fall back to drag-to-look. */
export const useLook=create<{locked:boolean;unsupported:boolean}>(()=>({locked:false,unsupported:false}));
export function releasePointer(){if(document.pointerLockElement)document.exitPointerLock();}

/** Camera zoom bridge: the 3D camera rig registers handlers, HUD buttons call them. */
interface ZoomState{percent:number;zoom:(factor:number)=>void}
export const useZoom=create<ZoomState>(()=>({percent:100,zoom:()=>{}}));
