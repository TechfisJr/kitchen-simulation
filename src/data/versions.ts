import {FLOOR,planVersionKey} from './building';
import type {PlanVersion} from './floors/types';

/* Drawing revisions of the ACTIVE floor (see building.ts for the list of floors).
 * The app runs one floor and one revision at a time; switching reloads, because navigation
 * grids are baked at start-up. */
export type {PlanVersion,ExtraItem,FloorKind} from './floors/types';
export const VERSIONS:PlanVersion[]=FLOOR.versions;
export const PLAN_VERSION_KEY=planVersionKey(FLOOR.id);
const read=()=>{try{return localStorage.getItem(PLAN_VERSION_KEY);}catch{return null;}};
/** The revision in use (latest by default). */
export const VERSION:PlanVersion=VERSIONS.find(v=>v.id===read())||VERSIONS[0];
/** Private-room zones (walk-in guests are not seated there). */
export const isPrivateZone=(name:string)=>/Phòng riêng/.test(name);
