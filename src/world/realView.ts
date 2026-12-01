import {create} from 'zustand';
import {useGame,type CameraMode} from '../game/store';
import {REALISTIC} from '../data/themes';

/* =====================================================================
 * Wall height and ceiling for the realistic floor.
 *  - overview: "Tầng thực tế 3.20 m" (default) or "Tường cắt 1.05 m";
 *    in full height the ceiling can be open (look inside) or closed (lit ceiling).
 *  - first / third person: always full height with the ceiling closed.
 * The original theme keeps its fixed behaviour (cut in overview, full in person views).
 * ===================================================================== */

const KEY='solavita.realview';
type Stored={full:boolean;ceiling:boolean};
// Realistic floor opens at true height (3.20 m walls, ceiling open) unless the user chose otherwise.
const load=():Stored=>{try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return {full:v.full===undefined?true:!!v.full,ceiling:!!v.ceiling};}catch{return {full:true,ceiling:false};}};
const save=(v:Stored)=>{try{localStorage.setItem(KEY,JSON.stringify(v));}catch{/* storage unavailable */}};

export const useRealView=create<Stored&{setFull:(v:boolean)=>void;setCeiling:(v:boolean)=>void}>((set,get)=>({...load(),
 setFull:full=>{set({full});save({full,ceiling:get().ceiling});},
 setCeiling:ceiling=>{set({ceiling});save({full:get().full,ceiling});},
}));

/** 'plan' = top view stubs, 'cut' = 1.05 m cutaway, 'full' = walls to the ceiling. */
export type WallMode='plan'|'cut'|'full';
export function wallModeFor(camera:CameraMode,full:boolean):WallMode{
 if(camera==='top')return 'plan';
 if(camera==='isometric')return REALISTIC&&full?'full':'cut';
 return 'full';
}
export function useWallMode():WallMode{
 const camera=useGame(s=>s.camera),full=useRealView(s=>s.full);
 return wallModeFor(camera,full);
}
/** Whether the ceiling is drawn. */
export function useCeiling():boolean{
 const camera=useGame(s=>s.camera),full=useRealView(s=>s.full),ceiling=useRealView(s=>s.ceiling);
 if(camera==='first'||camera==='third')return true;
 return REALISTIC&&camera==='isometric'&&full&&ceiling;
}
