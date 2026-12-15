import {create} from 'zustand';
import {entities,logEvent,canPerform} from './registry';
import {findPath,isWalkable,segmentWalkable,stepWalkable,approachCandidates,setDoorBlocked,setFridgeOpen,type Point} from './navigation';
import {expand3,plan,SPACE_MODE} from '../data/layout';
import {FLOOR,IS_RESTAURANT} from '../data/building';
type InteractionHooks={command:(kind:string)=>boolean;interrupt:()=>void;paused:(actor:string)=>boolean};
let interactionHooks:InteractionHooks|null=null;
export function setInteractionHooks(hooks:InteractionHooks){interactionHooks=hooks;}
export type CameraMode='isometric'|'third'|'first'|'top';
export interface ChefState{seatedAt?:string;seatReturnPosition?:Point;id:string;name:string;position:Point;yaw:number;color:string;path:Point[];carrying:string|null;gait:number;running?:boolean;/** current ground speed, m/s */speed?:number;/** walking-speed multiplier (guests walk slower) */pace?:number;}
type Pending={kind:'open'|'grab'|'place';target?:string}|null;
interface GameState{
 chefs:ChefState[];activeChef:string;camera:CameraMode;selected:string|null;showPlan:boolean;showFlows:boolean;quality:'high'|'low';message:string;revision:number;
 focus:Point;focusVersion:number;viewScale:number;pending:Pending;faceTarget:string|null;/** travelling between floors: the character is not under control */locked:boolean;
 tray:{position:[number,number,number];heldBy:string|null;surface?:string};
 select:(id:string|null)=>void;setCamera:(camera:CameraMode)=>void;switchChef:()=>void;setPlan:(v:boolean)=>void;setFlows:(v:boolean)=>void;setQuality:(q:'high'|'low')=>void;focusAt:(point:Point)=>void;overview:()=>void;
 moveTo:(destination:Point)=>boolean;approach:()=>void;moveDirect:(forward:number,strafe:number,dt:number,run?:boolean,facingYaw?:number)=>void;
 tick:(dt:number)=>void;toggleOpen:()=>void;toggleCarry:()=>void;cancel:()=>void;
}
// Both chefs start mid FOH aisle, between prep island and hot line (aisle centre differs per space mode).
const AISLE_Y=SPACE_MODE==='drawing'?4.46:5.1;
// Other floors place the same two characters from their FloorDef.
const initialChefs:ChefState[]=FLOOR.starts.map((s,i)=>({id:i?'chef-02':'chef-01',name:s.name,position:IS_RESTAURANT?[s.position[0],AISLE_Y]:[...s.position],yaw:s.yaw,color:i?'#478488':'#cf6b40',path:[],carrying:null,gait:0,speed:0}));
const OVERVIEW:Point=[plan.room.width/2,plan.room.depth/2];

/* ---------- Locomotion ----------
 * Speeds follow a kitchen walk (≈1.4 m/s) and brisk run. Paths from A* are followed with a
 * look-ahead point (pure pursuit) so corners are rounded whenever the shortcut is collision-free,
 * speed ramps up/down, sharp turns slow the chef and the chef brakes before the goal. */
export const WALK_SPEED=1.45, RUN_SPEED=2.5;
const ACCEL=3.4, DECEL=4.2, TURN_RATE=6.5, LOOK_AHEAD=.6;
const angleDelta=(from:number,to:number)=>((to-from+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function pointAlong(from:Point,path:Point[],distance:number):Point{
 let prev=from,left=distance;
 for(const p of path){const l=dist(prev,p);if(l>=left&&l>1e-6){const t=left/l;return [prev[0]+(p[0]-prev[0])*t,prev[1]+(p[1]-prev[1])*t];}left-=l;prev=p;}
 return path[path.length-1];
}
function remaining(from:Point,path:Point[]){let total=0,prev=from;for(const p of path){total+=dist(prev,p);prev=p;}return total;}
/** One locomotion step. Returns null when the next step is blocked. */
export function locomote(c:ChefState,delta:number,others:Point[]):ChefState|null{
 const dt=Math.min(delta,.05);let path=c.path;const pos=c.position;
 // Skip waypoints that can already be bypassed safely (corner rounding).
 // Only skip when the direct segment to the following waypoint is collision-free.
 while(path.length>1&&dist(pos,path[0])<LOOK_AHEAD&&segmentWalkable(pos,path[1],others))path=path.slice(1);
 // Steer at a point ahead on the path; fall back to closer points, then the waypoint itself.
 // Each candidate is validated on the actual step, since collision sampling is discrete.
 const left=remaining(pos,path),current=c.speed??0;
 for(const ahead of [LOOK_AHEAD,LOOK_AHEAD*.6,LOOK_AHEAD*.3,0]){
  const target=ahead?pointAlong(pos,path,ahead):path[0];
  if(ahead&&!segmentWalkable(pos,target,others))continue;
  const dx=target[0]-pos[0],dz=target[1]-pos[1],d=Math.hypot(dx,dz);
  const desired=d>1e-4?Math.atan2(dx,dz):c.yaw;
  const turn=angleDelta(c.yaw,desired);
  const yaw=c.yaw+Math.max(-TURN_RATE*dt,Math.min(TURN_RATE*dt,turn));
  const align=Math.max(.18,Math.cos(Math.min(Math.abs(turn),Math.PI/2)));
  const cruise=(c.running&&!c.carrying?RUN_SPEED:WALK_SPEED)*(c.pace??1)*align;
  const wanted=Math.min(cruise,Math.sqrt(2*DECEL*left)+.12);
  const speed=current<wanted?Math.min(wanted,current+ACCEL*dt):Math.max(wanted,current-DECEL*dt);
  const step=Math.min(d,Math.max(.05,speed)*dt);
  const next:Point=d>1e-6?[pos[0]+dx/d*step,pos[1]+dz/d*step]:[target[0],target[1]];
  if(stepWalkable(pos,next,others))return arrive(c,path,next,yaw,speed,step);
  if(ahead)continue;
  // Last resort: slide along the obstacle by deflecting the step up to 75°.
  for(const deflect of [.26,-.26,.52,-.52,.87,-.87,1.31,-1.31]){
   const a=Math.atan2(dx,dz)+deflect,slide:Point=[pos[0]+Math.sin(a)*step*Math.cos(deflect),pos[1]+Math.cos(a)*step*Math.cos(deflect)];
   if(stepWalkable(pos,slide,others))return arrive(c,path,slide,yaw,speed*.8,step*Math.cos(deflect));
  }
 }
 return null;
}
function arrive(c:ChefState,path:Point[],next:Point,yaw:number,speed:number,step:number):ChefState{
 const goal=path[path.length-1];
 if(path.length===1&&dist(next,goal)<.012)path=[];
 else if(path.length>1&&dist(next,path[0])<.012)path=path.slice(1);
 return {...c,position:path.length?next:[goal[0],goal[1]],path,yaw,speed:path.length?speed:0,gait:c.gait+step};
}
/** Seconds each actor has been unable to step; used to break mutual blocking. */
const stall={active:0,colleague:0};
// A passing manoeuvre is sequential: the requester waits until the aisle clears.
let yielding:{requester:string;colleague:string;goal:Point;elapsed:number}|null=null;
export const useGame=create<GameState>((set,get)=>{
 const active=()=>get().chefs.find(c=>c.id===get().activeChef)!;
 const others=()=>get().chefs.filter(c=>c.id!==get().activeChef).map(c=>c.position);
 const update=(change:Partial<ChefState>)=>set({chefs:get().chefs.map(c=>c.id===get().activeChef?{...c,...change}:c)});
 const candidates=(id:string,frontOnly=false)=>{
  const entity=entities.get(id);if(!entity)return [];
  let list=approachCandidates(entity.source);
  if(frontOnly&&!entity.type.startsWith('door_')){const a=entity.source.rot*Math.PI/180;list=list.filter(p=>(p[0]-entity.source.x)*-Math.sin(a)+(p[1]-entity.source.y)*Math.cos(a)>entity.source.d/2);}
  if(frontOnly&&!entity.type.startsWith('door_')&&!entity.state.open){
   setFridgeOpen(entity.source,true);list=list.filter(p=>isWalkable(...p,others()));setFridgeOpen(entity.source,false);
  }
  return list.filter(p=>isWalkable(...p,others()));
 };
 const route=(points:Point[],job:Pending=null,face:string|null=null)=>{
  yielding=null;stall.active=stall.colleague=0;
  const chef=active();if(chef.seatedAt){set({message:'Đứng dậy trước khi di chuyển.'});return false;}const sorted=[...points].sort((a,b)=>Math.hypot(a[0]-chef.position[0],a[1]-chef.position[1])-Math.hypot(b[0]-chef.position[0],b[1]-chef.position[1]));
  for(const p of sorted){const path=findPath(chef.position,p,others());if(path.length){update({path,running:false});set({pending:job,faceTarget:face,message:job?'Đang đi tới vị trí thao tác…':'Đang di chuyển…'});logEvent('navigation.started',chef.id,face||undefined,{destination:p,waypoints:path.length});return true;}}
  // In a single-file aisle, ask the idle colleague to walk to a nearby passing space.
  const colleague=get().chefs.find(c=>c.id!==chef.id)!;
  if(colleague.seatedAt){set({message:'Không có lối đi an toàn.'});return false;}
  for(const goal of sorted.slice(0,3)){
   if(!findPath(chef.position,goal).length)continue;
   for(const r of [.65,1.1,1.55,2.0,2.75,3.5,4.5])for(let i=0;i<16;i++){
    const a=i*Math.PI/8,parking:Point=[colleague.position[0]+Math.cos(a)*r,colleague.position[1]+Math.sin(a)*r];
    if(!isWalkable(...parking,[chef.position]))continue;
    const yieldPath=findPath(colleague.position,parking,[chef.position]);if(!yieldPath.length)continue;
    const path=findPath(chef.position,goal,[parking]);if(!path.length)continue;
    yielding={requester:chef.id,colleague:colleague.id,goal,elapsed:0};
    set({chefs:get().chefs.map(c=>c.id===chef.id?{...c,path,speed:0,running:false}:{...c,path:yieldPath,running:false}),pending:job,faceTarget:face,message:`${colleague.name} đang nhường lối…`});
    logEvent('navigation.yield',colleague.id,chef.id,{parking});return true;
   }
  }
  set({pending:null,faceTarget:null,message:'Không có lối đi an toàn. Hãy kiểm tra cửa hoặc chọn điểm khác.'});update({path:[]});return false;
 };
 const near=(points:Point[])=>points.some(p=>Math.hypot(p[0]-active().position[0],p[1]-active().position[1])<.52&&segmentWalkable(active().position,p,others()));
 return {
  chefs:initialChefs,activeChef:'chef-01',camera:'isometric',selected:null,showPlan:false,showFlows:false,quality:'high',message:'Khám phá toàn bộ '+FLOOR.name.toLowerCase()+' · nhấp sàn để di chuyển.',revision:0,
  focus:OVERVIEW,focusVersion:0,viewScale:22,pending:null,faceTarget:null,locked:false,tray:{position:expand3(FLOOR.tray),heldBy:null},
  select:id=>{set({selected:id,message:id?entities.get(id)?.source.name||id:'Chọn điểm trên sàn để di chuyển.'});logEvent(id?'object.selected':'object.deselected',get().activeChef,id||undefined);},
  setCamera:camera=>{set({camera});logEvent('camera.changed',get().activeChef,undefined,{camera});},
  setPlan:showPlan=>set({showPlan}),setFlows:showFlows=>set({showFlows}),setQuality:quality=>set({quality}),
  focusAt:focus=>set({focus,focusVersion:get().focusVersion+1,viewScale:10,camera:get().camera==='top'?'top':'isometric'}),
  overview:()=>set({focus:OVERVIEW,focusVersion:get().focusVersion+1,viewScale:22,camera:'isometric'}),
  cancel:()=>{yielding=null;stall.active=stall.colleague=0;interactionHooks?.interrupt();update({path:[],running:false,speed:0});set({pending:null,faceTarget:null,message:'Đã dừng thao tác.'});},
  switchChef:()=>{if(get().locked)return;get().cancel();const activeChef=get().activeChef==='chef-01'?'chef-02':'chef-01';set({activeChef,chefs:get().chefs.map(c=>({...c,path:[]})),message:`Đang điều khiển ${get().chefs.find(c=>c.id===activeChef)?.name}`});logEvent('character.switched',activeChef);},
  moveTo:destination=>{if(get().locked)return false;if(active().seatedAt){set({message:'Chọn ghế và Đứng dậy trước khi di chuyển.'});return false;}interactionHooks?.interrupt();return route([destination]);},
  approach:()=>{if(!get().locked&&get().selected&&canPerform('approach',get().selected!))route(candidates(get().selected!),null,get().selected);},
  moveDirect:(forward,strafe,dt,run=false,facingYaw)=>{
   if(get().locked||active().seatedAt)return;
   yielding=null;
   interactionHooks?.interrupt();const chef=active(),length=Math.max(1,Math.hypot(forward,strafe)),speed=run&&!chef.carrying?2.65:1.55;
   const dx=strafe/length*Math.min(dt,.05)*speed,dz=forward/length*Math.min(dt,.05)*speed;let[x,z]=chef.position;
   const clear=(nx:number,nz:number)=>segmentWalkable([x,z],[nx,nz],others());
   if(clear(x+dx,z+dz)){x+=dx;z+=dz;}else{if(clear(x+dx,z))x+=dx;if(clear(x,z+dz))z+=dz;}
   set({pending:null,faceTarget:null});
   const moved=Math.hypot(x-chef.position[0],z-chef.position[1]);update({position:[x,z],path:[],yaw:facingYaw??(moved>1e-4?chef.yaw+angleDelta(chef.yaw,Math.atan2(x-chef.position[0],z-chef.position[1]))*Math.min(1,dt*14):chef.yaw),gait:chef.gait+moved,running:run&&!chef.carrying,speed:moved/Math.max(1e-3,Math.min(dt,.05))});
  },
  tick:delta=>{
   if(get().locked)return;
   const dt=Math.min(delta,.05);
   const colleague=get().chefs.find(c=>c.id!==get().activeChef)!;
   if(colleague.path.length&&!interactionHooks?.paused(colleague.id)){
    const moved=locomote(colleague,dt,[active().position]);
    if(moved)stall.colleague=0;else stall.colleague+=dt;
    // A blocked colleague waits briefly, then re-plans around the active chef; if that fails it stays put,
    // so two chefs can never wait on each other forever.
    let next:ChefState=moved||{...colleague,speed:0};
    if(!moved&&stall.colleague>.5){stall.colleague=0;const goal=colleague.path.at(-1)!;const path=findPath(colleague.position,goal,[active().position]);next={...next,path};}
    set({chefs:get().chefs.map(c=>c.id===colleague.id?next:c)});
   }else if(colleague.speed)set({chefs:get().chefs.map(c=>c.id===colleague.id?{...c,speed:0}:c)});
   if(yielding){
    const manoeuvre=yielding;manoeuvre.elapsed+=dt;
    const partner=get().chefs.find(c=>c.id===manoeuvre.colleague);
    if(manoeuvre.requester!==get().activeChef){yielding=null;}
    else if(partner?.path.length&&manoeuvre.elapsed<20)return;
    else {
     yielding=null;const path=findPath(active().position,manoeuvre.goal,others());
     if(path.length){update({path,speed:0});set({message:'Lối đã thoáng, tiếp tục di chuyển…'});}
     else {update({path:[],speed:0});set({pending:null,faceTarget:null,message:'Chưa đủ khoảng trống để tránh nhau. Hãy đưa một người ra đầu lối đi.'});}
    }
   }
   const chef=active();
   if(!chef.path.length||interactionHooks?.paused(chef.id)){if(chef.speed)update({speed:0});return;}
   const moved=locomote(chef,dt,others());
   if(!moved){update({speed:0});stall.active+=dt;if(stall.active<.5)return;stall.active=0;const goal=chef.path.at(-1)!;route([goal],get().pending,get().faceTarget);return;}
   stall.active=0;update({position:moved.position,path:moved.path,yaw:moved.yaw,gait:moved.gait,speed:moved.speed,running:chef.running});
   const next=moved.position,path=moved.path;
   if(!path.length){const job=get().pending,target=entities.get(get().faceTarget||'');set({pending:null,faceTarget:null,message:'Đã đến vị trí.'});if(target)update({yaw:Math.atan2(target.source.x-next[0],target.source.y-next[1])});logEvent('navigation.completed',chef.id);if(job?.kind==='open'){set({selected:job.target!});get().toggleOpen();}if(job?.kind==='grab'||job?.kind==='place'){if(job.target)set({selected:job.target});get().toggleCarry();}}
  },
  toggleOpen:()=>{
   if(interactionHooks?.command('open'))return;
   const target=entities.get(get().selected||'');if(!target||!canPerform(target.state.open?'close':'open',target.id)||!target.capabilities.includes('openable')){set({message:'Chọn cửa hoặc tủ để thao tác.'});return;}
   const points=candidates(target.id,true);if(!near(points)){route(points,{kind:'open',target:target.id},target.id);return;}
   const door=target.type.startsWith('door_');
   if(door&&target.state.open){setDoorBlocked(target.source,true);if(get().chefs.some(c=>!isWalkable(...c.position))){setDoorBlocked(target.source,false);set({message:'Có người trong ngưỡng cửa; chưa thể đóng.'});return;}}
   if(!door&&!target.state.open){setFridgeOpen(target.source,true);if(get().chefs.some(c=>!isWalkable(...c.position))){setFridgeOpen(target.source,false);if(points.some(p=>Math.hypot(p[0]-active().position[0],p[1]-active().position[1])>.08))route(points,{kind:'open',target:target.id},target.id);else set({message:'Có người trong vùng mở cửa tủ. Hãy đứng lệch sang bên.'});return;}}
   target.state.open=!target.state.open;if(door)setDoorBlocked(target.source,!target.state.open);else setFridgeOpen(target.source,!!target.state.open);
   set({revision:get().revision+1,pending:null,message:`${target.source.name}: ${target.state.open?'đã mở':'đã đóng'}`});logEvent(target.state.open?'object.opened':'object.closed',active().id,target.id);
  },
  toggleCarry:()=>{
   if(interactionHooks?.command('carry'))return;
   const chef=active(),tray=get().tray;if(!canPerform('carry','prop_tray')){set({message:'Thao tác khay chưa khả dụng trong cấu hình hiện tại.'});return;}
   if(chef.carrying){const target=entities.get(get().selected||'');
    const surface=target&&['dining_table_2','neutral_table','stone_pass_counter','soiled_dish_table','storage_counter'].includes(target.type);
    if(surface&&!near(candidates(target.id))){route(candidates(target.id),{kind:'place',target:target.id},target.id);return;}
    const position:[number,number,number]=surface?[target.source.x,target.source.h+.06,target.source.y+target.source.d*.22]:[chef.position[0],.03,chef.position[1]];
    set({tray:{position,heldBy:null,surface:surface?target.id:undefined},message:surface?'Đã đặt khay lên bàn.':'Đã đặt khay xuống sàn.'});update({carrying:null});logEvent('object.placed',chef.id,'prop_tray',{position,surface:surface?target.id:null});return;
   }
   if(tray.heldBy){set({message:'Đầu bếp khác đang giữ khay.'});return;}
   const points=tray.surface?candidates(tray.surface):[[tray.position[0],tray.position[2]] as Point];
   if(!near(points)){route(points,{kind:'grab'},tray.surface||null);return;}
   set({tray:{...tray,heldBy:chef.id},message:'Đã nhặt khay. Chọn bàn để đặt, hoặc G để đặt xuống.'});update({carrying:'prop_tray'});logEvent('object.grabbed',chef.id,'prop_tray');
  }
 };
});
