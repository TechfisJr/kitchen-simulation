import {create} from 'zustand';
import {useGame,type CameraMode} from '../game/store';
import {findPath,isWalkable,type Point} from '../game/navigation';
import {logEvent} from '../game/registry';
import {held,cancelActor} from '../interaction/engine';
import {useContent} from '../content/store';
import {useView} from '../ui/mode';
import {useLayoutEditor} from '../ui/LayoutEditor';
import {releasePointer} from '../ui/prefs';
import {shiftActive} from '../service/sim';
import {plan,expand,type FloorPlan,type PlanItem} from '../data/layout';
import {REALISTIC} from '../data/themes';
import {FLOOR,FLOORS,activeVersion,hasDrawing,setFloor} from '../data/building';
import type {FloorDef} from '../data/floors/types';

/* =====================================================================
 * Going from floor to floor: lifts and stairs.
 * Ports come from the drawing (elevator_door_bank, staircase_fire_exit); a port reaches another floor when
 * that floor has the same kind of shaft at the same place, so a new storey joins in by itself.
 * A floor change reloads the page, so the traveller crosses in sessionStorage and walks out on the other side.
 * ===================================================================== */

export type PortKind='lift'|'stairs';
export interface Port{id:string;kind:PortKind;name:string;goods:boolean;/** order of the lift shaft, north to south */index:number;item:PlanItem;
 /** where a person waits */stand:Point;/** from there into the car, or to the first tread and up */path:Point[]}

const local=(it:PlanItem,u:number,v:number):Point=>{const a=it.rot*Math.PI/180;return [it.x+u*Math.cos(a)-v*Math.sin(a),it.y+u*Math.sin(a)+v*Math.cos(a)];};
const gap=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const heading=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const isLift=(it:{catalogKey:string})=>it.catalogKey==='elevator_door_bank',isStair=(it:{catalogKey:string})=>it.catalogKey==='staircase_fire_exit';

/** First flight of a stair (see uStair / flightStair): climbs from the +u end, in its own half when there are two flights. */
function flight(it:PlanItem){const two=Number(it.params?.flights)!==1,L=Number(it.params?.landing)||(two?Math.min(1,it.w*.27):.6);return {v:two?-it.d/4:0,top:-it.w/2+L,run:(it.w-L)/10,riser:it.h/20};}
function makePort(it:PlanItem,index:number):Port{
 const kind:PortKind=isLift(it)?'lift':'stairs',name=it.name.replace(/\s*\(.*\)/,'')+(isLift(it)&&!/hàng/.test(it.name)?' '+index:''),goods=/hàng/.test(it.name);
 if(kind==='lift'){const at=[.6,.75,.45,.95].map(m=>local(it,0,it.d/2+m));return {id:it.id,kind,name,goods,index,item:it,stand:at.find(p=>isWalkable(...p))||at[0],path:[local(it,0,-.15)]};}
 const f=flight(it),fixed=FLOOR.stairAccess?.[it.id],top=local(it,f.top-.2,f.v);
 if(fixed)return {id:it.id,kind,name,goods,index,item:it,stand:expand(...fixed.stand),path:[...fixed.via.map(p=>expand(...p)),top]};
 const at=[.35,.5,.25,.65].map(m=>local(it,it.w/2+m,f.v));
 return {id:it.id,kind,name,goods,index,item:it,stand:at.find(p=>isWalkable(...p))||at[0],path:[top]};
}
const ordered=(items:PlanItem[],pick:(it:PlanItem)=>boolean)=>items.filter(pick).sort((a,b)=>a.y-b.y);
export const PORTS:Port[]=[...ordered(plan.items,isLift).map((it,i)=>makePort(it,i+1)),...ordered(plan.items,isStair).map((it,i)=>makePort(it,i+1))];
export const portOf=(id:string|null|undefined)=>PORTS.find(p=>p.id===id);

const itemsOf=(f:FloorDef)=>f.id===FLOOR.id?plan.items:hasDrawing(f)?(activeVersion(f).data as unknown as FloorPlan).items:[];
/** The same shaft on another floor (all floors share one frame; drawings differ by up to ~40 cm). */
const twin=(port:Port,f:FloorDef)=>itemsOf(f).filter(port.kind==='lift'?isLift:isStair).map(it=>({it,d:gap([it.x,it.y],[port.item.x,port.item.y])})).filter(o=>o.d<1.5).sort((a,b)=>a.d-b.d)[0]?.it;
/** Why a floor cannot be chosen from this port, or null. */
export function blockedReason(port:Port,f:FloorDef):string|null{
 if(f.id===FLOOR.id)return 'Bạn đang ở đây';
 if(!hasDrawing(f))return 'Chưa có bản vẽ';
 return twin(port,f)?null:port.kind==='lift'?'Thang không dừng ở tầng này':'Thang không tới tầng này';
}

/* ---------- lift cars: each keeps the floor it was left at ---------- */
const CAR_KEY='solavita.lifts',RIDE_KEY='solavita.ride';
const floorIndex=(id:string)=>FLOORS.findIndex(f=>f.id===id),HERE=floorIndex(FLOOR.id);
const readJSON=<T,>(k:string):T|null=>{try{return JSON.parse(sessionStorage.getItem(k)||'null');}catch{return null;}};
const cars:Record<string,string>=readJSON(CAR_KEY)||{};
const parked=(p:Port)=>{const i=floorIndex(cars[p.index]);return i>=0?i:p.index%2?0:FLOORS.length-1;};
const park=(index:number,floor:string)=>{cars[index]=floor;try{sessionStorage.setItem(CAR_KEY,JSON.stringify(cars));}catch{/* storage unavailable */}};

interface Ride{kind:PortKind;port:string;index:number;from:string;to:string;/** epoch ms */started:number;chef:string;name:string;color:string;camera:CameraMode;quality:'high'|'low'}
interface TravelState{
 /** port the active character stands at */near:string|null;panel:string|null;
 /** floor the car is at or passing (index in FLOORS) */car:number;arrived:boolean;
 dest:string|null;note:string;
 phase:'idle'|'leaving'|'riding'|'arriving'|'stepping';ride:Ride|null;
}
export const useTravel=create<TravelState>(()=>({near:null,panel:null,car:HERE,arrived:true,dest:null,note:'',phase:'idle',ride:null}));
const T=()=>useTravel.getState(),set=useTravel.setState,G=()=>useGame.getState();

/** Height of the traveller on a stair, read by the character and camera. */
export const climb={id:'',y:0};
/** 0 closed … 1 open, per lift. */
const doors:Record<string,number>={};
export const doorOpen=(id:string)=>doors[id]||0;
export const carVisible=(id:string)=>doorOpen(id)>.005||(T().phase!=='idle'&&(T().ride?.port===id||T().panel===id));

let dismissed=false,first=true,still=0,carTime=0,steps:Point[]=[],after:(()=>void)|null=null;
const ready=()=>useView.getState().view==='explore'&&useContent.getState().mode==='play'&&!useLayoutEditor.getState().active&&!shiftActive();

export function openPanel(id:string){
 const port=portOf(id);if(!port||T().phase!=='idle')return;
 dismissed=false;releasePointer();G().select(null);useGame.setState({message:`${port.name} · chọn tầng muốn đến.`});
 // From the overview the doors would be a few pixels: move in on them.
 if(G().camera==='isometric'&&G().viewScale>10)G().focusAt([...port.stand]);
 const car=port.kind==='lift'?parked(port):HERE;carTime=0;
 set({panel:id,car,arrived:car===HERE,dest:null,note:''});
 logEvent(port.kind==='lift'?'lift.called':'stairs.reached',G().activeChef,id);
}
export function closePanel(){dismissed=true;set({panel:null,dest:null,note:''});}
/** E key: opens the panel when the character stands at a lift or stair. */
export function openNearPort(){const {near,panel,phase}=T();if(!near||panel||phase!=='idle'||!ready())return false;openPanel(near);return true;}
/** Walk to a lift or stair; its panel opens on arrival. */
export function goToPort(id:string){
 const port=portOf(id);if(!port||T().phase!=='idle')return;
 dismissed=false;still=0;
 if(T().near===id){openPanel(id);return;}
 G().select(null);if(G().moveTo([...port.stand]))useGame.setState({message:`Đang đi tới ${port.name.toLowerCase()}…`});
}
export function chooseFloor(floor:string){
 const {panel,phase}=T(),port=portOf(panel),f=FLOORS.find(x=>x.id===floor);if(!port||!f||phase!=='idle')return;
 const reason=blockedReason(port,f);if(reason){set({note:`${f.name}: ${reason.toLowerCase()}.`});return;}
 const chef=G().chefs.find(c=>c.id===G().activeChef)!;
 if(chef.carrying||held(chef.id).length){set({note:'Đặt vật đang cầm xuống trước khi đổi tầng.'});return;}
 set({dest:floor,note:''});
 if(port.kind==='stairs')leave();
}

function walk(points:Point[],done:()=>void){steps=points.map(p=>[...p] as Point);after=done;}
const actor=()=>G().chefs.find(c=>c.id===G().activeChef)!;
const move=(change:object)=>useGame.setState({chefs:G().chefs.map(c=>c.id===G().activeChef?{...c,...change}:c)});
function turnTo(yaw:number){move({yaw,speed:0});}
function leave(){
 const {panel,dest}=T(),port=portOf(panel)!;const to=FLOORS.find(f=>f.id===dest)!;
 cancelActor(G().activeChef);G().cancel();
 const c=actor();useGame.setState({locked:true,selected:null,message:`Đang ${floorIndex(to.id)>HERE?'lên':'xuống'} ${to.name.toLowerCase()} bằng ${port.name.toLowerCase()}…`});
 set({phase:'leaving',ride:{kind:port.kind,port:port.id,index:port.index,from:FLOOR.id,to:to.id,started:0,chef:c.id,name:c.name,color:c.color,camera:G().camera,quality:G().quality}});
 const up=floorIndex(to.id)>HERE;climb.id=c.id;
 if(port.kind==='lift')walk([port.stand,...port.path],()=>{turnTo(heading(port.path[0],port.stand));shutting=.35;});
 // Going down, the lower flight is below this floor: the view fades at the first step.
 else walk(up?[port.stand,...port.path]:[port.stand,...port.path.slice(0,1).map(p=>{const d=gap(port.stand,p),k=Math.min(1,.45/d);return [port.stand[0]+(p[0]-port.stand[0])*k,port.stand[1]+(p[1]-port.stand[1])*k] as Point;})],depart);
}
/** Inside the car: > 0 holds the doors, 0 shuts them, then the ride starts. */
let shutting=-1;
function depart(){
 const ride=T().ride;if(!ride||T().phase==='riding')return;
 const next={...ride,started:Date.now()};set({phase:'riding',ride:next,panel:null});
 if(ride.kind==='lift')park(ride.index,ride.to);
 logEvent('floor.changed',ride.chef,ride.port,{from:ride.from,to:ride.to});
 try{sessionStorage.setItem(RIDE_KEY,JSON.stringify(next));}catch{/* storage unavailable: arrives at the usual start */}
 window.setTimeout(()=>setFloor(ride.to),750);
}

/* ---------- arriving ---------- */
/** Put the traveller at the matching shaft. Called once, after the saved positions of this floor are restored. */
export function arrive(){
 const ride=readJSON<Ride>(RIDE_KEY);try{sessionStorage.removeItem(RIDE_KEY);}catch{/* storage unavailable */}
 if(!ride||ride.to!==FLOOR.id||Date.now()-ride.started>120000)return;
 const from=FLOORS.find(f=>f.id===ride.from),shafts=PORTS.filter(p=>p.kind===ride.kind);
 const origin=from&&itemsOf(from).find(i=>i.id===ride.port);
 const port=shafts.filter(p=>!origin||gap([p.item.x,p.item.y],[origin.x,origin.y])<1.5).sort((a,b)=>origin?gap([a.item.x,a.item.y],[origin.x,origin.y])-gap([b.item.x,b.item.y],[origin.x,origin.y]):0)[0];
 const chefs=G().chefs;if(!port||!chefs.some(c=>c.id===ride.chef))return;
 // Coming down a stair, the traveller is still on the flight that leads up from this floor.
 const down=floorIndex(ride.from)>HERE,inside=ride.kind==='lift'||down,at=inside?port.path[port.path.length-1]:port.stand;
 useGame.setState({activeChef:ride.chef,camera:ride.camera,quality:ride.quality,locked:true,
  chefs:chefs.map(c=>c.id===ride.chef?{...c,name:ride.name,color:ride.color,position:[...at] as Point,yaw:inside?heading(at,port.path[port.path.length-2]||port.stand):heading(port.path[0],port.stand)}:c)});
 if(ride.camera==='isometric')G().focusAt([...port.stand]);
 climb.id=ride.chef;climb.y=ride.kind==='stairs'&&inside?heightAt(port,at):0;dismissed=true;
 set({phase:'arriving',ride:{...ride,port:port.id},car:HERE});
}
/** The floor is on screen: open the doors and walk out. */
export function revealArrival(){
 const {phase,ride}=T(),port=portOf(ride?.port);if(phase!=='arriving'||!ride||!port)return;
 set({phase:'stepping'});
 const done=()=>{climb.id='';climb.y=0;useGame.setState({locked:false,message:`Đã tới ${FLOOR.name} · ${FLOOR.purpose}.`});set({phase:'idle',ride:null,near:port.id});};
 const inside=gap(actor().position,port.stand)>.1;
 if(inside)walk([...port.path.slice(0,-1).reverse(),port.stand],done);else walk([port.stand],done);
}

/** Tread height under a point of the first flight. */
function heightAt(port:Port,p:Point){
 const it=port.item,a=it.rot*Math.PI/180,dx=p[0]-it.x,dy=p[1]-it.y,u=dx*Math.cos(a)+dy*Math.sin(a),v=-dx*Math.sin(a)+dy*Math.cos(a),f=flight(it);
 if(Math.abs(u)>it.w/2||Math.abs(v)>it.d/2)return 0;
 return Math.min(10,Math.max(0,(it.w/2-u)/f.run))*f.riser;
}
const SPEED={lift:1.25,stairs:.85};
/** One frame, driven by the floor scene. */
export function tickTravel(delta:number){
 const dt=Math.min(delta,.2),s=T(),c=actor(),port=portOf(s.ride?.port||s.panel);
 // Doors: open while the car is here and wanted, closed otherwise.
 for(const p of PORTS)if(p.kind==='lift'){
  const want=(s.panel===p.id&&s.arrived&&s.phase==='idle')||(s.ride?.port===p.id&&((s.phase==='leaving'&&shutting!==0)||s.phase==='stepping'));
  const v=doorOpen(p.id);doors[p.id]=want?Math.min(1,v+dt*1.15):Math.max(0,v-dt*1.3);
 }
 if(s.phase==='leaving'||s.phase==='stepping'){
  if(shutting>0){shutting=Math.max(0,shutting-dt);return;}
  if(shutting===0){if(REALISTIC&&doorOpen(port!.id)>.01)return;shutting=-1;depart();return;}
  if(port?.kind==='lift'&&REALISTIC&&doorOpen(port.id)<.85)return;
  const goal=steps[0];
  if(goal){
   const step=SPEED[port?.kind||'lift']*dt;const d=gap(c.position,goal);
   if(d<=step+1e-3){steps.shift();move({position:[...goal],gait:c.gait+d,speed:steps.length?1:0});}
   else move({position:[c.position[0]+(goal[0]-c.position[0])/d*step,c.position[1]+(goal[1]-c.position[1])/d*step],yaw:heading(c.position,goal),gait:c.gait+step,speed:SPEED[port?.kind||'lift']});
   if(port?.kind==='stairs')climb.y=heightAt(port,actor().position);
  }
  // The stair view fades while the traveller is still climbing.
  if(s.phase==='leaving'&&port?.kind==='stairs'&&climb.y>.95)depart();
  if(!steps.length&&after){const f=after;after=null;f();}
  return;
 }
 if(s.phase!=='idle')return;
 const near=ready()&&!c.seatedAt?PORTS.find(p=>gap(p.stand,c.position)<(p.kind==='lift'?.7:.5))||null:null;
 if((near?.id||null)!==s.near){still=0;
  // A character who was already here when the page opened does not call the lift again.
  dismissed=first&&!!near;set({near:near?.id||null,...(s.panel&&s.panel!==near?.id?{panel:null,dest:null,note:''}:{})});}
 first=false;if(!near)return;
 still=c.path.length||(c.speed||0)>.05?0:still+dt;
 if(!s.panel){if(!dismissed&&still>.35)openPanel(near.id);return;}
 if(near.kind!=='lift')return;
 if(!s.arrived){carTime+=dt;if(carTime>1.1){carTime=0;const car=s.car+Math.sign(HERE-s.car);if(car===HERE)park(near.index,FLOOR.id);set({car,arrived:car===HERE});}return;}
 if(s.dest&&(doorOpen(near.id)>.9||!REALISTIC))leave();
}
/** Reachability of every port from a point (used by checks). */
export const checkPorts=(from:Point)=>PORTS.map(p=>({id:p.id,name:p.name,stand:p.stand,reach:findPath(from,p.stand).length>0||gap(from,p.stand)<.05,floors:FLOORS.map(f=>blockedReason(p,f))}));
