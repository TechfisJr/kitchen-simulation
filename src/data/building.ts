import type {FloorDef} from './floors/types';
import {FLOOR1} from './floors/floor1';
import {FLOOR3} from './floors/floor3';

/* =====================================================================
 * The building: every storey, bottom to top. To add a floor:
 *  1. scripts/plan-tools/register_floor.py  -> drawing in the shared building frame
 *  2. write its plan JSON (see build_floor1.py) and a FloorDef in ./floors/
 *  3. replace its empty storey below.
 * The floor switcher, the minimap and the building view pick it up from this list.
 * ===================================================================== */

/** A storey whose drawing has not been supplied yet: keeps its place in the stack. */
const empty=(number:number,accent:string):FloorDef=>({id:'f'+number,number,name:'Tầng '+number,purpose:'Chưa có bản vẽ',accent,storey:3.6,
 versions:[],themes:[],starts:[],tray:[0,0,0],shift:false,stoneWalls:[],fills:[],serviceLights:[]});

export const FLOORS:FloorDef[]=[FLOOR1,empty(2,'#7f8c97'),FLOOR3];

export const FLOOR_KEY='solavita.floor';
// Floor 3 keeps the key it had before the other floors existed.
export const planVersionKey=(floor:string)=>floor==='f3'?'solavita.plan.version':'solavita.plan.version.'+floor;
export const themeKey=(floor:string)=>floor==='f3'?'solavita.theme':'solavita.theme.'+floor;

export const hasDrawing=(f:FloorDef)=>f.versions.length>0;
const read=():string|null=>{try{return new URLSearchParams(location.search).get('floor')||localStorage.getItem(FLOOR_KEY);}catch{return null;}};
/** Floor in use. Floor 3 by default, as before. */
export const FLOOR:FloorDef=FLOORS.find(f=>f.id===read()&&hasDrawing(f))||FLOOR3;
export const IS_RESTAURANT=FLOOR.id==='f3';

/** Finished floor level above the finished level of floor 1 (m). */
export function elevationOf(id:string){let y=0;for(const f of FLOORS){if(f.id===id)return y;y+=f.storey;}return y;}
/** Drawing revision chosen for a floor (the newest unless the user picked another). */
export function activeVersion(f:FloorDef){let id:string|null=null;try{id=localStorage.getItem(planVersionKey(f.id));}catch{/* storage unavailable */}return f.versions.find(v=>v.id===id)||f.versions[0];}
export const floorTag=(f:FloorDef)=>String(f.number).padStart(2,'0');

/** Switch floor (reloads: the navigation grid and registry are built once at start-up). */
export function setFloor(id:string){
 if(id===FLOOR.id||!FLOORS.some(f=>f.id===id&&hasDrawing(f)))return;
 try{localStorage.setItem(FLOOR_KEY,id);localStorage.removeItem('solavita.layout.active');}catch{/* storage unavailable */}
 const u=new URL(location.href);u.searchParams.delete('floor');u.searchParams.delete('view');
 if(u.href!==location.href)location.replace(u.href);else location.reload();
}
