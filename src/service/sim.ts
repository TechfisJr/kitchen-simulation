import {create} from 'zustand';
import {setIncidentObstacles,isWalkable,type Point} from '../game/navigation';
import {useGame} from '../game/store';
import {buildGrids,refreshArea,route,snap,steer,walkable,reachable,pathLength} from './flow';
import {LAYOUT_LABEL,LAYOUT_SIGNATURE,plan as floorPlan,zoneAt} from '../data/layout';
import {MAINS,DESSERTS,STATION_DEFS,buildStations,buildTables,passPickups,entrancePoint,inKitchen,coldHandoff,type Dish,type StationGeo,type TableGeo} from './model';

/* =====================================================================
 * Shift simulation ("Vận hành ca").
 * Fixed 0.05 s simulation step → identical results for the same seed and
 * incident script at any playback speed, so layouts can be compared fairly.
 * ===================================================================== */

export type Policy='A'|'B'|'C';
export type Load='low'|'normal'|'peak';
export interface ShiftConfig{seed:number;duration:number;load:Load;servers:number;steward:boolean;crossHelp:boolean;policy:Policy}
export const DEFAULT_CONFIG:ShiftConfig={seed:2026,duration:1500,load:'peak',servers:2,steward:true,crossHelp:true,policy:'C'};
export const STEP=.05;
type AgentKind='chef'|'server'|'steward'|'guest';
type Carry=null|'food'|'dirty'|'ingredient'|'drink'|'tool'|'clean';
export interface Leg{to:Point;face?:Point;work:number;label:string;lock?:string;carry?:Carry;ready?:()=>string|null;done?:()=>void}
export interface Task{id:string;kind:string;label:string;legs:Leg[];i:number;phase:'move'|'wait'|'work';t:number;orderIds:string[];incident?:string;abort?:()=>void;urgent?:boolean}
export interface Agent{id:string;kind:AgentKind;name:string;color:string;pos:Point;yaw:number;speed:number;gait:number;path:Point[];dest:Point|null;stall:number;ghost:number;
 task:Task|null;next:Task|null;carry:Carry;dirtyHands:boolean;seated:boolean;group?:string;seat?:number;role:'hot'|'cold'|null;pace:number;
 dist:number;busy:number;walk:number;idle:number;blocked:number;status:string;gone:boolean;delay:number;best:number;bestAt:number}
export type OrderStatus='hold'|'queued'|'prep'|'cooking'|'cooked'|'plating'|'ready'|'delivering'|'served';
export interface Order{id:string;n:number;group:string;table:string;dish:Dish;status:OrderStatus;step:number;cookStation?:string;cookUntil?:number;plateStation?:string;rush:boolean;
 created:number;readyAt?:number;servedAt?:number;claimedBy?:string;hasIngredient:boolean;blockedBy?:string;delay:number;pickupAt?:Point}
export type GroupState='arriving'|'waiting'|'walking'|'seated'|'ordered'|'eating'|'dessert'|'paying'|'leaving'|'gone'|'lost';
export interface Group{id:string;n:number;size:number;table:string|null;members:string[];state:GroupState;since:number;arrived:number;seatedAt?:number;orderedAt?:number;mainsServedAt?:number;leftAt?:number;
 orders:string[];drinks:'none'|'pending'|'claimed'|'served';dessert:boolean;eatFor:number;claimed?:string;satisfaction:number}
export interface Station extends StationGeo{lock:string|null;cooking:string[];broken:boolean;brokenAt?:number;repairAt?:number;maxStock?:number}
export type IncidentType='spill'|'rush'|'stockout'|'breakdown';
export interface Incident{id:string;type:IncidentType;t:number;label:string;at?:Point;station?:string;order?:string;handler?:string;resolvedAt?:number;affected:string[];delay:number;staffSeconds:number;scripted:boolean}
export interface ScriptedIncident{t:number;type:IncidentType;at?:Point;station?:string}
export interface Metrics{served:number;tickets:number[];kitchen:number[];passWait:number[];foodWait:number[];seatToOrder:number[];lostGroups:number;guestsServed:number;satisfaction:number[];
 blockedEvents:number;crossings:number;handwash:number;restocks:number;plateShortage:number;wastedPortions:number}
export interface FeedItem{t:number;text:string;kind:'info'|'warn'|'good'|'incident'}

/* ---------- deterministic RNG ---------- */
function mulberry(seed:number){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}

/* ---------- world ---------- */
export interface World{t:number;config:ShiftConfig;rng:()=>number;agents:Agent[];stations:Record<string,Station>;pickups:Record<string,Point>;handoff:Point|null;tables:TableGeo[];tableBusy:Record<string,string|null>;tableDirty:Record<string,number>;
 groups:Group[];orders:Order[];incidents:Incident[];script:ScriptedIncident[];scriptIndex:number;arrivals:{t:number;size:number}[];arrivalIndex:number;entrance:Point;
 cleanPlates:number;dirtyPlates:number;washer:{load:number;until:number|null;done:number};metrics:Metrics;heat:Float32Array;congestion:Float32Array;feed:FeedItem[];seq:number;orderSeq:number;groupSeq:number;
 crossCooldown:Map<string,number>;ended:boolean;pathBudget:number;scripted:number}
export const HEAT_CELL=.25;
export const heatSize=()=>[Math.ceil(floorPlan.room.width/HEAT_CELL),Math.ceil(floorPlan.room.depth/HEAT_CELL)] as const;

let world:World|null=null;
export const getWorld=()=>world;
let staticCache:{stations:Record<string,StationGeo>;pickups:Record<string,Point>;tables:TableGeo[];entrance:Point;handoff:Point|null}|null=null;
function statics(){return staticCache||=( {stations:buildStations(),pickups:passPickups(),tables:buildTables(),entrance:entrancePoint(),handoff:coldHandoff()});}

/** Stations with no reachable working position in the current layout (shown as layout warnings). */
/** Stations present in this drawing revision that have no reachable working position (absent ones are simply not used). */
export function stationIssues(){const s=statics();return STATION_DEFS.filter(d=>!s.stations[d.id]&&floorPlan.items.some(i=>i.id===d.id)).map(d=>d.name);}
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function feed(w:World,text:string,kind:FeedItem['kind']='info'){w.feed.push({t:w.t,text,kind});if(w.feed.length>80)w.feed.shift();}
const uid=(w:World,p:string)=>p+'-'+(++w.seq);

function makeArrivals(cfg:ShiftConfig,rng:()=>number){
 const groups={low:9,normal:16,peak:26}[cfg.load];const window=cfg.duration*.62;const list:{t:number;size:number}[]=[];
 for(let i=0;i<groups;i++){
  // Bell-shaped rush: most guests arrive in the middle of the arrival window.
  const u=(rng()+rng()+rng())/3;list.push({t:Math.round(20+u*window),size:rng()<.68?2:1});
 }
 return list.sort((a,b)=>a.t-b.t);
}
function newAgent(id:string,kind:AgentKind,name:string,color:string,pos:Point,role:Agent['role']=null):Agent{
 return {id,kind,name,color,pos:[...pos],yaw:0,speed:0,gait:0,path:[],dest:null,stall:0,ghost:0,task:null,next:null,carry:null,dirtyHands:false,seated:false,role,pace:kind==='guest'?.78:1,
  dist:0,busy:0,walk:0,idle:0,blocked:0,status:'Sẵn sàng',gone:false,delay:0,best:Infinity,bestAt:0};
}
export function createWorld(config:ShiftConfig,script:ScriptedIncident[]=[]):World{
 setIncidentObstacles([]);const s=statics();buildGrids();const rng=mulberry(config.seed);const [hw,hh]=heatSize();
 const stations:Record<string,Station>={};for(const [id,st] of Object.entries(s.stations))stations[id]={...st,lock:null,cooking:[],broken:false,maxStock:st.stock};
 const chefs=useGame.getState().chefs;
 // Keep only tables a server can reach from the pass and a guest from the lobby lift.
 const hub=stations.k_pass?.point||s.entrance;
 const tables=s.tables.filter(t=>reachable(hub,t.service)&&t.seats.every(seat=>reachable(s.entrance,seat.approach)));
 const w:World={t:0,config,rng,agents:[],stations,pickups:s.pickups,handoff:s.handoff,tables,tableBusy:Object.fromEntries(tables.map(t=>[t.id,null])),tableDirty:{},
  groups:[],orders:[],incidents:[],script:[...script].sort((a,b)=>a.t-b.t),scriptIndex:0,arrivals:makeArrivals(config,rng),arrivalIndex:0,entrance:s.entrance,
  cleanPlates:40,dirtyPlates:0,washer:{load:0,until:null,done:0},
  metrics:{served:0,tickets:[],kitchen:[],passWait:[],foodWait:[],seatToOrder:[],lostGroups:0,guestsServed:0,satisfaction:[],blockedEvents:0,crossings:0,handwash:0,restocks:0,plateShortage:0,wastedPortions:0},
  heat:new Float32Array(hw*hh),congestion:new Float32Array(hw*hh),feed:[],seq:0,orderSeq:0,groupSeq:0,crossCooldown:new Map(),ended:false,pathBudget:0,scripted:script.length};
 // Two chefs (existing characters): Linh runs the hot line, Minh the cold/dessert island.
 const chefStart=(i:number):Point=>{const st=i?stations.k_cold_chiller_n:stations.k_wok;return st?.point||chefs[i].position;};
 w.agents.push(newAgent('chef-01','chef',chefs[0]?.name||'Linh','#cf6b40',chefStart(0),'hot'));
 w.agents.push(newAgent('chef-02','chef',chefs[1]?.name||'Minh','#478488',chefStart(1),'cold'));
 const pass=stations.k_pass?.point||w.entrance;
 for(let i=0;i<config.servers;i++){const p:Point=[pass[0]+(i-.5)*1.1,pass[1]+.9];w.agents.push(newAgent('sv-'+(i+1),'server',['Hà','Nam','Vy'][i]||'PV'+(i+1),'#1f2a2e',snap(p)||pass));}
 if(config.steward){const st=stations.k_soiled_table?.point||pass;w.agents.push(newAgent('st-1','steward','Tú','#5c6f8a',st));}
 feed(w,`Bắt đầu ca · ${LAYOUT_LABEL} · luật ${config.policy} · ${config.servers} phục vụ${config.steward?' + 1 rửa chén':''}`,'good');
 return w;
}

/* ---------- movement ---------- */
const nearestWalkable=(p:Point)=>snap(p);
function othersNear(w:World,a:Agent,r=1.6):Point[]{const out:Point[]=[];for(const b of w.agents)if(b!==a&&!b.gone&&!b.seated&&Math.abs(b.pos[0]-a.pos[0])<r&&Math.abs(b.pos[1]-a.pos[1])<r)out.push(b.pos);return out;}
function plan(w:World,a:Agent):boolean|'later'{
 if(!a.dest)return false;if(w.pathBudget<=0)return 'later';w.pathBudget--;
 const path=route(a.pos,a.dest);if(!path.length)return false;a.path=path;return true;
}
type MoveResult='arrived'|'moving'|'blocked'|'unreachable';
function moveAgent(w:World,a:Agent,dt:number):MoveResult{
 if(!a.dest)return 'arrived';
 if(!a.path.length){if(dist(a.pos,a.dest)<.06){a.speed=0;return 'arrived';}const r=plan(w,a);if(r==='later')return 'blocked';if(!r){a.stall+=dt;return a.stall>6?'unreachable':'blocked';}}
 const others=a.ghost>0?[]:othersNear(w,a);
 if(a.ghost>0)a.ghost-=dt;
 const before:Point=[a.pos[0],a.pos[1]];
 if(steer(a,dt,others)){
  a.dist+=dist(before,a.pos);if(a.stall>.8)w.metrics.blockedEvents++;a.stall=0;
  if(!a.path.length){a.speed=0;a.best=Infinity;return 'arrived';}
  // Progress watchdog: moving but not getting closer (orbiting a corner / shuffling in a crowd).
  const left=pathLength(a.pos,a.path);
  if(left<a.best-.15){a.best=left;a.bestAt=w.t;}
  else if(w.t-a.bestAt>4){w.metrics.blockedEvents++;a.best=Infinity;a.bestAt=w.t;a.ghost=1.5;a.path=[];plan(w,a);}
  return 'moving';
 }
 a.stall+=dt;a.blocked+=dt;heatAdd(w.congestion,a.pos,dt);
 // Re-plan around the jam; if it persists, squeeze past (still counted as a blocked event).
 if(a.stall>.9&&a.stall-dt<=.9){a.path=[];plan(w,a);}
 if(a.stall>2.4&&a.ghost<=0){a.ghost=1.4;}
 if(a.stall>12)return 'unreachable';
 return 'blocked';
}
function heatAdd(grid:Float32Array,p:Point,v:number){const [hw,hh]=heatSize();const x=Math.floor(p[0]/HEAT_CELL),y=Math.floor(p[1]/HEAT_CELL);if(x>=0&&y>=0&&x<hw&&y<hh)grid[y*hw+x]+=v;}

/* ---------- tasks ---------- */
function task(w:World,kind:string,label:string,legs:Leg[],orderIds:string[]=[],extra:Partial<Task>={}):Task{return {id:uid(w,'task'),kind,label,legs,i:0,phase:'move',t:0,orderIds,...extra};}
function assign(a:Agent,t:Task){a.task=t;t.i=0;t.phase='move';t.t=0;a.dest=t.legs[0]?.to||null;a.path=[];a.status=t.label;a.best=Infinity;}
function release(w:World,a:Agent){for(const st of Object.values(w.stations))if(st.lock===a.id)st.lock=null;}
function abortTask(w:World,a:Agent,reason:string){
 const t=a.task;if(!t)return;t.abort?.();release(w,a);a.task=null;a.dest=null;a.path=[];
 if(a.carry==='food'||a.carry==='ingredient')a.carry=null;
 for(const id of t.orderIds){const o=w.orders.find(o=>o.id===id);if(o&&o.status!=='served'){o.blockedBy=reason;}}
}
function handLeg(w:World,a:Agent):Leg|null{
 if(!a.dirtyHands)return null;
 const sinks=Object.values(w.stations).filter(s=>s.kind==='handwash').map(s=>({s,path:route(a.pos,s.point)})).filter(v=>v.path.length).sort((x,y)=>pathLength(a.pos,x.path)-pathLength(a.pos,y.path));const s=sinks[0]?.s;if(!s)return null;
 return {to:s.point,face:s.face,work:10,label:'Rửa tay (vệ sinh ATTP)',lock:s.id,done:()=>{a.dirtyHands=false;w.metrics.handwash++;}};
}
const station=(w:World,id:string|undefined)=>id?w.stations[id]:undefined;
/** Station that can actually do the work now: the station itself or its alternative when broken. */
function usable(w:World,id:string):Station|null{const s=w.stations[id];if(!s)return null;if(!s.broken)return s;const alt=s.alt?w.stations[s.alt]:null;return alt&&!alt.broken?alt:null;}

/* ---------- kitchen ---------- */
function restockLegs(w:World,a:Agent,st:Station):Leg[]{
 const store=w.stations.k_upright_chiller;if(!store)return [];
 return [{to:store.point,face:store.face,work:8,label:'Lấy hàng từ tủ mát đứng',lock:store.id,carry:'ingredient'},
  {to:st.point,face:st.face,work:5,label:'Châm hàng vào '+st.name,done:()=>{st.stock=st.maxStock;a.carry=null;w.metrics.restocks++;const inc=w.incidents.find(i=>i.type==='stockout'&&i.station===st.id&&!i.resolvedAt);if(inc){inc.resolvedAt=w.t;inc.handler=a.id;feed(w,`${a.name} đã châm lại ${st.name}`,'good');}}}];
}
/** Attended part of a dish: from the next step up to an unattended cook (or to the pass). */
function prepTask(w:World,a:Agent,o:Order):Task|null{
 const legs:Leg[]=[];const h=handLeg(w,a);if(h)legs.push(h);
 let i=o.step;const steps=o.dish.steps;
 while(i<steps.length){
  const s=steps[i];const st=usable(w,s.station);if(!st)return null;
  if(s.action==='take'){
   if(o.hasIngredient){i++;continue;}
   if((st.stock??1)<=0)legs.push(...restockLegs(w,a,st));
   legs.push({to:st.point,face:st.face,work:s.seconds,label:s.label,lock:st.id,carry:'ingredient',ready:()=>(st.stock??1)>0?null:'Hết nguyên liệu',done:()=>{if(st.stock!==undefined)st.stock--;o.hasIngredient=true;o.step=steps.indexOf(s)+1;}});
   i++;continue;
  }
  if(s.action==='cook'){
   const cookStep=steps[i+1]?.action==='cook'?steps[i+1]:null;
   legs.push({to:st.point,face:st.face,work:s.seconds,label:s.label+' · '+st.name,lock:st.id,ready:()=>st.broken?'Thiết bị hỏng':st.cooking.length>=(st.capacity||1)&&!st.cooking.includes(o.id)?'Bếp đầy, chờ chỗ trống':null,
    done:()=>{if(!st.cooking.includes(o.id))st.cooking.push(o.id);o.cookStation=st.id;o.cookUntil=w.t+(cookStep?.seconds||30);o.status='cooking';o.step=steps.indexOf(s)+(cookStep?2:1);a.carry=null;o.claimedBy=undefined;}});
   break;
  }
  if(s.action==='plate'){legs.push(...plateLegs(w,a,o,st,s.seconds,s.label));break;}
  legs.push({to:st.point,face:st.face,work:s.seconds,label:s.label,lock:st.id,carry:'ingredient',done:()=>{o.step=steps.indexOf(s)+1;}});i++;
 }
 if(!legs.length)return null;
 return task(w,'prep',`${o.dish.name} · bàn ${tableNo(w,o.table)}`,legs,[o.id],{abort:()=>{if(o.status==='prep'){o.status='queued';o.claimedBy=undefined;}
  // Plated but not yet carried to the east door: leave it on the plating counter for a server.
  else if(o.status==='plating'&&o.dish.category!=='hot'){const st=w.stations[o.dish.steps.find(s=>s.action==='plate')?.station||''];o.status='ready';o.readyAt=w.t;o.claimedBy=undefined;o.pickupAt=st?.point;o.step=o.dish.steps.length;}}});
}
function plateLegs(w:World,a:Agent,o:Order,st:Station,seconds:number,label:string):Leg[]{
 const finish=()=>{o.status='ready';o.readyAt=w.t;o.plateStation=st.id;o.pickupAt=o.dish.category==='hot'?undefined:w.handoff||st.point;o.claimedBy=undefined;a.carry=null;o.step=o.dish.steps.length;if(o.rush)feed(w,`Món gấp ${o.dish.name} đã ra quầy`,'good');};
 const plate:Leg={to:st.point,face:st.face,work:seconds,label:label+' (cần đĩa sạch)',lock:st.id,carry:'food',
  ready:()=>{if(w.cleanPlates<=0){w.metrics.plateShortage+=STEP;return 'Hết đĩa sạch';}return null;},
  done:()=>{w.cleanPlates--;if(o.dish.category==='hot'||!w.handoff)finish();else o.status='plating';}};
 // Cold dishes / desserts go out through the BOH east door (drawing flow fl_cold_out).
 if(o.dish.category!=='hot'&&w.handoff)return [plate,{to:w.handoff,work:2,label:'Đưa món ra cửa đông',carry:'food',done:finish}];
 return [plate];
}
function plateTask(w:World,a:Agent,o:Order):Task|null{
 const cook=station(w,o.cookStation);const s=o.dish.steps.find(s=>s.action==='plate');if(!cook||!s)return null;const plateSt=usable(w,s.station);if(!plateSt)return null;
 const legs:Leg[]=[];const h=handLeg(w,a);if(h)legs.push(h);
 legs.push({to:cook.point,face:cook.face,work:3,label:'Lấy món khỏi '+cook.name,carry:'food',done:()=>{cook.cooking=cook.cooking.filter(id=>id!==o.id);o.status='plating';}});
 legs.push(...plateLegs(w,a,o,plateSt,s.seconds,s.label));
 return task(w,'plate',`Ra món ${o.dish.name} · bàn ${tableNo(w,o.table)}`,legs,[o.id],{abort:()=>{if(o.status==='plating'||o.status==='cooked'){o.status='cooked';o.claimedBy=undefined;if(!cook.cooking.includes(o.id))cook.cooking.push(o.id);}}});
}
/** Cooking appliance the order will need next (after alternative substitution), if any. */
function nextCook(w:World,o:Order):Station|null{const s=o.dish.steps.slice(o.step).find(s=>s.action==='cook');return s?usable(w,s.station):null;}
function orderPriority(o:Order){return (o.rush?-100000:0)+o.created;}
function chefTask(w:World,a:Agent):Task|null{
 const cooked=w.orders.filter(o=>o.status==='cooked'&&!o.claimedBy).sort((x,y)=>orderPriority(x)-orderPriority(y));
 if(!w.config.steward&&w.cleanPlates<=0){const wash=washTask(w,a,1);if(wash)return wash;}
 for(const o of cooked){const roleOk=a.role==='hot'||w.config.crossHelp;if(!roleOk)continue;const t=plateTask(w,a,o);if(t){o.claimedBy=a.id;return t;}}
 const queued=w.orders.filter(o=>o.status==='queued'&&!o.claimedBy).sort((x,y)=>orderPriority(x)-orderPriority(y));
 const mine=queued.filter(o=>(o.dish.category==='hot')===(a.role==='hot'));
 const pool=w.config.crossHelp?[...mine,...queued.filter(o=>!mine.includes(o))]:mine;
 for(const o of pool){const cook=nextCook(w,o);if(cook&&cook.cooking.length>=(cook.capacity||1))continue;const t=prepTask(w,a,o);if(t){o.claimedBy=a.id;o.status='prep';o.blockedBy=undefined;return t;}o.blockedBy=o.blockedBy||'Thiết bị không dùng được';}
 if(!w.config.steward&&w.config.crossHelp)return washTask(w,a,w.cleanPlates<10?1:6);
 return null;
}
/* ---------- dish washing ---------- */
function washTask(w:World,a:Agent,minimum=1):Task|null{
 const soiled=w.stations.k_soiled_table,rinse=w.stations.k_prerinse,washer=w.stations.k_dish_washer,shelf=w.stations.k_shelf_910;if(!soiled||!rinse||!washer||!shelf)return null;
 if(w.washer.done>0&&w.washer.until===null){const n=w.washer.done;w.washer.done=-1;
  return task(w,'unload','Dỡ chén sạch lên kệ',[{to:washer.point,face:washer.face,work:5,label:'Dỡ máy rửa',carry:'clean'},{to:shelf.point,face:shelf.face,work:5,label:'Xếp chén sạch',done:()=>{w.cleanPlates+=n;w.washer.done=0;a.carry=null;}}],[],{abort:()=>{w.washer.done=n;}});}
 if(w.dirtyPlates>=minimum&&w.washer.until===null&&w.washer.done===0&&w.washer.load===0){const n=Math.min(12,w.dirtyPlates);w.dirtyPlates-=n;w.washer.load=n;
  return task(w,'wash',`Rửa ${n} chén dơ`,[{to:soiled.point,face:soiled.face,work:5,label:'Gom chén dơ',carry:'dirty'},{to:rinse.point,face:rinse.face,work:10,label:'Tráng sơ bộ',lock:rinse.id,carry:'dirty'},
   {to:washer.point,face:washer.face,work:4,label:'Cho vào máy rửa',done:()=>{w.washer.until=w.t+40;a.carry=null;a.dirtyHands=true;feed(w,`Máy rửa chén chạy ${n} chiếc`);}}],[],{abort:()=>{w.dirtyPlates+=w.washer.load;w.washer.load=0;}});}
 return null;
}
/* ---------- service ---------- */
const tableNo=(w:World,id:string)=>{const i=w.tables.findIndex(t=>t.id===id);return i<0?'?':String(i+1);};
function pickupFor(w:World,o:Order):Point|null{
 if(o.dish.category==='hot'){const p=w.pickups[o.plateStation||'']||Object.values(w.pickups)[0];return p||w.stations.k_pass?.point||null;}
 return o.pickupAt||w.handoff||w.stations.k_dessert_storage?.point||null;
}
function serverTask(w:World,a:Agent):Task|null{
 // 1 · Deliver ready food (rush first, then oldest); carry up to two plates for the same table.
 const ready=w.orders.filter(o=>o.status==='ready'&&!o.claimedBy).sort((x,y)=>orderPriority(x)-orderPriority(y));
 if(ready.length){
  const first=ready[0];const batch=[first,...ready.filter(o=>o!==first&&o.table===first.table&&pickupFor(w,o)?.join()===pickupFor(w,first)?.join())].slice(0,2);
  const pick=pickupFor(w,first),table=w.tables.find(t=>t.id===first.table);
  if(pick&&table){for(const o of batch){o.claimedBy=a.id;o.status='delivering';}
   return task(w,'deliver',`Mang ${batch.map(o=>o.dish.name).join(' + ')} → bàn ${tableNo(w,first.table)}`,[
    {to:pick,work:3,label:'Nhận món ở '+(first.dish.category==='hot'?'quầy pass':'bàn ra món nguội'),carry:'food'},
    {to:table.service,face:table.center,work:4*batch.length,label:'Đặt món lên bàn',done:()=>{a.carry=null;for(const o of batch)served(w,o);}}],batch.map(o=>o.id),{abort:()=>{for(const o of batch)if(o.status==='delivering'){o.status='ready';o.claimedBy=undefined;}}});}
 }
 // 2 · Bills first: a paying table frees a seat for waiting guests.
 const paying=w.groups.find(g=>g.state==='paying'&&!g.claimed);
 if(paying){paying.claimed=a.id;const table=w.tables.find(t=>t.id===paying.table)!;
  return task(w,'bill',`Tính tiền bàn ${tableNo(w,table.id)}`,[{to:table.service,face:table.center,work:12,label:'Tính tiền',done:()=>leave(w,paying)}],[],{abort:()=>{paying.claimed=undefined;}});}
 // 2b · Low on clean plates: clearing tables comes before new orders (plates are the bottleneck).
 if(w.cleanPlates<10){const t=busTask(w,a);if(t)return t;}
 // 3 · Take orders from seated groups.
 const toOrder=w.groups.filter(g=>g.state==='seated'&&!g.claimed&&w.t-g.since>15).sort((x,y)=>x.since-y.since)[0];
 if(toOrder){const table=w.tables.find(t=>t.id===toOrder.table)!;toOrder.claimed=a.id;
  return task(w,'order',`Ghi món bàn ${tableNo(w,table.id)}`,[{to:table.service,face:table.center,work:10+4*toOrder.size,label:'Ghi món',done:()=>takeOrder(w,toOrder)}],[],{abort:()=>{toOrder.claimed=undefined;}});}
 // 4 · Drinks.
 const thirsty=w.groups.find(g=>g.drinks==='pending');const bar=w.stations.k_bev_chiller;
 if(thirsty&&bar){thirsty.drinks='claimed';const table=w.tables.find(t=>t.id===thirsty.table)!;
  return task(w,'drink',`Pha nước bàn ${tableNo(w,table.id)}`,[{to:bar.point,face:bar.face,work:9+5*thirsty.size,label:'Pha đồ uống',lock:bar.id,carry:'drink'},{to:table.service,face:table.center,work:4,label:'Mang nước',done:()=>{thirsty.drinks='served';a.carry=null;}}],[],{abort:()=>{if(thirsty.drinks==='claimed')thirsty.drinks='pending';}});}
 // 5 · Clear tables → soiled-dish table (dirty flow).
 return busTask(w,a);
}
function busTask(w:World,a:Agent):Task|null{
 const soiled=w.stations.k_soiled_table;const dirtyTable=Object.entries(w.tableDirty).find(([,n])=>n>0);
 if(dirtyTable&&soiled){const [id,n]=dirtyTable;const table=w.tables.find(t=>t.id===id)!;delete w.tableDirty[id];
  return task(w,'bus',`Dọn bàn ${tableNo(w,id)} (${n} đĩa)`,[{to:table.service,face:table.center,work:6+2*n,label:'Dọn chén dơ',carry:'dirty'},{to:soiled.point,face:soiled.face,work:4,label:'Bỏ chén vào bàn gom',done:()=>{w.dirtyPlates+=n;a.carry=null;a.dirtyHands=true;}}],[],{abort:()=>{w.tableDirty[id]=(w.tableDirty[id]||0)+n;}});}
 return null;
}
function served(w:World,o:Order){
 o.status='served';o.servedAt=w.t;o.claimedBy=undefined;w.metrics.served++;
 w.metrics.tickets.push(w.t-o.created);if(o.readyAt!==undefined){w.metrics.kitchen.push(o.readyAt-o.created);w.metrics.passWait.push(w.t-o.readyAt);}
 const g=w.groups.find(g=>g.id===o.group);if(!g)return;
 const mains=g.orders.map(id=>w.orders.find(x=>x.id===id)!).filter(x=>x.dish.category!=='dessert');
 if(g.state==='ordered'&&mains.every(x=>x.status==='served')){g.state='eating';g.since=w.t;g.mainsServedAt=w.t;w.metrics.foodWait.push(w.t-(g.orderedAt||w.t));}
 if(g.state==='dessert'&&g.orders.map(id=>w.orders.find(x=>x.id===id)!).every(x=>x.status==='served')){g.state='eating';g.since=w.t;g.eatFor=55;g.dessert=false;}
}
function newOrder(w:World,g:Group,dish:Dish,status:OrderStatus):Order{
 const o:Order={id:uid(w,'ord'),n:++w.orderSeq,group:g.id,table:g.table!,dish,status,step:0,rush:false,created:w.t,hasIngredient:false,delay:0};w.orders.push(o);g.orders.push(o.id);return o;
}
function takeOrder(w:World,g:Group){
 g.state='ordered';g.since=w.t;g.orderedAt=w.t;g.claimed=undefined;g.drinks='pending';w.metrics.seatToOrder.push(w.t-(g.seatedAt||w.t));
 for(let i=0;i<g.size;i++){newOrder(w,g,MAINS[Math.floor(w.rng()*MAINS.length)],'queued');if(g.dessert)newOrder(w,g,DESSERTS[Math.floor(w.rng()*DESSERTS.length)],'hold');}
 feed(w,`Bàn ${tableNo(w,g.table!)} gọi ${g.orders.map(id=>w.orders.find(o=>o.id===id)!.dish.name).join(', ')}`);
}
function leave(w:World,g:Group){
 g.state='leaving';g.since=w.t;g.claimed=undefined;
 const plates=g.orders.length+g.size;w.tableDirty[g.table!]=(w.tableDirty[g.table!]||0)+plates;
 const foodWait=(g.mainsServedAt||w.t)-(g.orderedAt||w.t);const orderWait=(g.orderedAt||w.t)-(g.seatedAt||w.t);
 g.satisfaction=Math.max(0,Math.min(100,100-Math.max(0,foodWait-420)/6-Math.max(0,orderWait-60)/3));w.metrics.satisfaction.push(g.satisfaction);w.metrics.guestsServed+=g.size;
 for(const id of g.members){const m=w.agents.find(x=>x.id===id);if(m){standUp(w,m);m.dest=w.entrance;m.path=[];m.best=Infinity;m.status='Ra về';}}
 w.tableBusy[g.table!]=null;
}
/* ---------- guests ---------- */
function freeTable(w:World,size:number):TableGeo|null{
 const free=w.tables.filter(t=>!w.tableBusy[t.id]&&!w.tableDirty[t.id]&&t.seats.length>=size&&!t.private);
 if(!free.length)return null;return free[Math.floor(w.rng()*free.length)];
}
function seatGroup(w:World,g:Group,t:TableGeo){
 g.table=t.id;g.state='walking';g.since=w.t;w.tableBusy[t.id]=g.id;
 g.members.forEach((id,i)=>{const m=w.agents.find(x=>x.id===id)!;m.seat=i;m.dest=t.seats[i].approach;m.path=[];m.best=Infinity;m.status='Đi tới bàn '+tableNo(w,t.id);});
}
function spawnGroup(w:World,size:number){
 const g:Group={id:uid(w,'grp'),n:++w.groupSeq,size,table:null,members:[],state:'waiting',since:w.t,arrived:w.t,orders:[],drinks:'none',dessert:w.rng()<.4,eatFor:150+w.rng()*90,satisfaction:100};
 const palette=['#b5543c','#3e6a8c','#c49a3a','#6d7f45','#7a4f8a','#d07a5a','#2f6f6a','#a33f5b'];
 for(let i=0;i<size;i++){const p=nearestWalkable([w.entrance[0]+i*.55,w.entrance[1]+(i?.3:0)])||w.entrance;const m=newAgent(g.id+'-'+i,'guest','Khách '+g.n+(size>1?'.'+(i+1):''),palette[Math.floor(w.rng()*palette.length)],p);m.group=g.id;w.agents.push(m);g.members.push(m.id);}
 w.groups.push(g);
 const t=freeTable(w,size);if(t){seatGroup(w,g,t);feed(w,`Khách ${g.n} (${size} người) vào bàn ${tableNo(w,t.id)}`);}else feed(w,`Khách ${g.n} chờ bàn trống`,'warn');
}
function sitDown(m:Agent,t:TableGeo){const s=t.seats[m.seat||0];m.pos=[...s.point];m.yaw=s.yaw;m.seated=true;m.path=[];m.dest=null;m.speed=0;m.status='Đang ngồi';}
function standUp(_w:World,m:Agent){if(!m.seated)return;const t=_w.tables.find(t=>t.id===_w.groups.find(g=>g.id===m.group)?.table);if(t)m.pos=[...t.seats[m.seat||0].approach];m.seated=false;}
function tickGroups(w:World,dt:number){
 while(w.arrivalIndex<w.arrivals.length&&w.arrivals[w.arrivalIndex].t<=w.t){spawnGroup(w,w.arrivals[w.arrivalIndex].size);w.arrivalIndex++;}
 for(const g of w.groups){
  if(g.state==='waiting'){const t=freeTable(w,g.size);if(t){seatGroup(w,g,t);feed(w,`Khách ${g.n} được xếp bàn ${tableNo(w,t.id)}`);}else if(w.t-g.since>240){g.state='lost';w.metrics.lostGroups++;feed(w,`Khách ${g.n} bỏ về vì chờ bàn quá lâu`,'warn');for(const id of g.members){const m=w.agents.find(x=>x.id===id);if(m)m.gone=true;}}continue;}
  if(g.state==='walking'){const t=w.tables.find(t=>t.id===g.table)!;let all=true;for(const id of g.members){const m=w.agents.find(x=>x.id===id)!;if(m.seated)continue;const r=moveAgent(w,m,dt);if(r==='arrived'||r==='unreachable'||(m.dest&&dist(m.pos,m.dest)<.25)){sitDown(m,t);}else all=false;}
   if(all){g.state='seated';g.since=w.t;g.seatedAt=w.t;}continue;}
  if(g.state==='eating'&&w.t-g.since>g.eatFor){
   const held=g.orders.map(id=>w.orders.find(o=>o.id===id)!).filter(o=>o.status==='hold');
   if(held.length){for(const o of held){o.status='queued';o.created=w.t;}g.state='dessert';g.since=w.t;feed(w,`Bàn ${tableNo(w,g.table!)} gọi tráng miệng`);}
   else {g.state='paying';g.since=w.t;}continue;}
  if(g.state==='leaving'){let all=true;for(const id of g.members){const m=w.agents.find(x=>x.id===id)!;if(m.gone)continue;const r=moveAgent(w,m,dt);if(r==='arrived'||r==='unreachable'||dist(m.pos,w.entrance)<.4)m.gone=true;else all=false;}if(all){g.state='gone';g.leftAt=w.t;}}
 }
}

/* ---------- incidents ---------- */
const severity=(type:IncidentType)=>type==='spill'?'high':'normal';
export function injectIncident(w:World,inc:ScriptedIncident,scripted=false):Incident|null{
 const base:Incident={id:uid(w,'inc'),t:w.t,label:'',affected:[],delay:0,staffSeconds:0,scripted,type:inc.type};
 if(inc.type==='spill'){
  const at=inc.at&&nearestWalkable(inc.at);if(!at)return null;base.at=at;base.label=(inKitchen(at)?'Đổ tràn trong bếp':'Rác / đổ tràn ở khu khách');
 }else if(inc.type==='rush'){
  const o=w.orders.filter(o=>['queued','prep','cooking','cooked','plating','ready'].includes(o.status)&&!o.rush).sort((a,b)=>a.created-b.created)[0];
  if(!o)return null;o.rush=true;base.order=o.id;base.affected.push(o.id);base.label=`Món gấp: ${o.dish.name} · bàn ${tableNo(w,o.table)}`;
 }else if(inc.type==='stockout'){
  const st=w.stations[inc.station||''];if(!st||st.stock===undefined)return null;w.metrics.wastedPortions+=st.stock;st.stock=0;base.station=st.id;base.label='Hết nguyên liệu: '+st.name;
 }else if(inc.type==='breakdown'){
  const st=w.stations[inc.station||''];if(!st||st.broken)return null;st.broken=true;st.brokenAt=w.t;st.repairAt=w.t+150;base.station=st.id;base.label='Hỏng thiết bị: '+st.name+(st.alt&&w.stations[st.alt]?` (chuyển sang ${w.stations[st.alt].name})`:' (không có thiết bị thay thế)');
  for(const id of st.cooking){const o=w.orders.find(o=>o.id===id);if(o){o.status='queued';o.step=Math.max(0,o.dish.steps.findIndex(s=>s.action==='cook'));o.cookStation=undefined;o.claimedBy=undefined;base.affected.push(o.id);w.metrics.wastedPortions++;}}st.cooking=[];
 }
 w.incidents.push(base);if(!scripted)w.script.push({t:w.t,type:inc.type,at:base.at,station:base.station});
 feed(w,'⚠ '+base.label,'incident');syncObstacles(w,base.at);
 if(base.type==='rush')interruptFor(w,base,['chef']);
 return base;
}
function syncObstacles(w:World,changed?:Point){setIncidentObstacles(w.incidents.filter(i=>i.type==='spill'&&!i.resolvedAt&&i.at).map(i=>({id:i.id,x:i.at![0],y:i.at![1],w:.7,d:.7,a:0,h:.02})));if(changed)refreshArea(changed[0],changed[1],.5);}
function cleanupTask(w:World,a:Agent,inc:Incident):Task|null{
 const tools=Object.values(w.stations).filter(s=>s.kind==='tools'&&reachable(a.pos,s.point)).sort((x,y)=>pathLength(a.pos,route(a.pos,x.point))-pathLength(a.pos,route(a.pos,y.point)))[0];if(!tools||!inc.at)return null;
 // Stand at the rim of the puddle (the puddle itself is an obstacle).
 let rim:Point|null=null;for(const r of [.65,.8,1])for(let i=0;i<16&&!rim;i++){const a2=i*Math.PI/8,q:Point=[inc.at[0]+Math.cos(a2)*r,inc.at[1]+Math.sin(a2)*r];if(walkable(...q))rim=q;}if(!rim)return null;
 const legs:Leg[]=[{to:tools.point,face:tools.face,work:5,label:'Lấy dụng cụ vệ sinh',carry:'tool'},{to:rim,face:inc.at,work:12,label:'Lau dọn sự cố',carry:'tool',done:()=>{inc.resolvedAt=w.t;inc.handler=a.id;a.carry=null;a.dirtyHands=true;syncObstacles(w,inc.at);feed(w,`${a.name} đã dọn xong (${Math.round(w.t-inc.t)} giây)`,'good');}}];
 return task(w,'cleanup','Xử lý: '+inc.label,legs,[],{incident:inc.id,urgent:true,abort:()=>{inc.handler=undefined;}});
}
/** Pick who handles an incident and whether they drop their current work (policy A/B/C). */
function interruptFor(w:World,inc:Incident,kinds:AgentKind[]){
 const immediate=w.config.policy==='A'||(w.config.policy==='C'&&severity(inc.type)==='high');
 const target=inc.at||(inc.order?(()=>{const o=w.orders.find(o=>o.id===inc.order);const st=o&&usable(w,o.dish.steps[o.step]?.station||'');return st?.point;})():undefined);
 const staff=w.agents.filter(a=>kinds.includes(a.kind)&&!a.gone).sort((x,y)=>target?dist(x.pos,target)-dist(y.pos,target):0);
 // Immediate policies send the nearest person (hazard first); deferred ones prefer whoever is free.
 const a=immediate?staff[0]:(staff.find(s=>!s.task)||staff[0]);if(!a)return;
 if(inc.type==='spill'){const t=cleanupTask(w,a,inc);if(!t)return;inc.handler=a.id;
  if(!a.task)assign(a,t);else if(immediate){for(const id of a.task.orderIds)if(!inc.affected.includes(id))inc.affected.push(id);abortTask(w,a,inc.label);assign(a,t);feed(w,`${a.name} bỏ dở việc để xử lý ngay (luật ${w.config.policy})`,'warn');}
  else {a.next=t;feed(w,`${a.name} sẽ xử lý sau khi xong việc hiện tại (luật ${w.config.policy})`);}
 }else if(inc.type==='rush'&&immediate&&a.task&&a.task.kind==='prep'&&!a.task.orderIds.includes(inc.order!)){
  abortTask(w,a,inc.label);feed(w,`${a.name} chuyển sang làm món gấp ngay (luật ${w.config.policy})`,'warn');
 }
}
function tickIncidents(w:World){
 while(w.scriptIndex<w.scripted&&w.script[w.scriptIndex].t<=w.t){const scheduled=w.script[w.scriptIndex];if(!injectIncident(w,scheduled,true))feed(w,scheduled.type==='rush'?'Bỏ qua món gấp đã hẹn: chưa có món phù hợp.':'Bỏ qua sự cố đã hẹn: vị trí hoặc trạng thái thiết bị không phù hợp.','warn');w.scriptIndex++;}
 for(const inc of w.incidents){
  if(inc.resolvedAt)continue;
  if(inc.type==='spill'&&!inc.handler){const kitchen=inKitchen(inc.at!);interruptFor(w,inc,kitchen?(w.config.steward?['steward','chef']:['chef']):['server']);}
  if(inc.type==='breakdown'){const st=w.stations[inc.station!];if(st&&st.repairAt!==undefined&&w.t>=st.repairAt)repair(w,st.id);}
  if(inc.type==='rush'){const o=w.orders.find(o=>o.id===inc.order);if(o?.status==='served'){inc.resolvedAt=w.t;}}
  // Orders that cannot proceed because of a broken / empty station join the affected list.
  if(inc.station)for(const o of w.orders){if(o.status!=='queued'||!o.blockedBy||inc.affected.includes(o.id))continue;if(o.dish.steps.slice(o.step).some(s=>s.station===inc.station))inc.affected.push(o.id);}
 }
 // Delay = time an affected order sits unclaimed in the queue after the incident.
 for(const inc of w.incidents)for(const id of inc.affected){const o=w.orders.find(o=>o.id===id);if(o&&o.status==='queued'&&!o.claimedBy&&(o.blockedBy||!inc.resolvedAt)){o.delay+=STEP;inc.delay+=STEP;}}
 for(const a of w.agents)if(a.task?.incident){const inc=w.incidents.find(i=>i.id===a.task!.incident);if(inc)inc.staffSeconds+=STEP;}
}
export function repair(w:World,id:string){const st=w.stations[id];if(!st||!st.broken)return;st.broken=false;st.repairAt=undefined;const inc=w.incidents.find(i=>i.type==='breakdown'&&i.station===id&&!i.resolvedAt);if(inc)inc.resolvedAt=w.t;for(const o of w.orders)if(o.blockedBy)o.blockedBy=undefined;feed(w,`${st.name} đã sửa xong`,'good');}

/* ---------- agent loop ---------- */
function nextTask(w:World,a:Agent):Task|null{
 if(a.dirtyHands&&!a.carry){const hand=handLeg(w,a);if(hand)return task(w,'handwash','Rửa tay trước công việc tiếp theo',[hand]);}
 if(a.next){const t=a.next;a.next=null;return t;}
 const spill=w.incidents.find(i=>i.type==='spill'&&!i.resolvedAt&&!i.handler&&i.at&&(a.kind==='server'?!inKitchen(i.at):inKitchen(i.at)));
 if(spill&&a.kind!=='guest'){const t=cleanupTask(w,a,spill);if(t){spill.handler=a.id;return t;}}
 if(a.kind==='chef')return chefTask(w,a);
 if(a.kind==='steward')return washTask(w,a)||busTask(w,a);
 if(a.kind==='server')return serverTask(w,a);
 return null;
}
function tickStaff(w:World,a:Agent,dt:number){
 if(!a.task){const t=nextTask(w,a);if(t)assign(a,t);else{a.idle+=dt;a.status='Rảnh';a.speed=0;return;}}
 const t=a.task!;const leg=t.legs[t.i];
 if(!leg){a.task=null;return;}
 a.busy+=dt;
 if(t.phase==='move'){
  // Reserve the work position BEFORE approaching it, so two staff do not
  // converge on the same station and depend on collision bypass to take turns.
  if(leg.lock){const st=w.stations[leg.lock];if(st?.lock&&st.lock!==a.id){a.speed=0;a.status=`${leg.label} · Chờ trạm trống`;return;}if(st)st.lock=a.id;}
  a.dest=leg.to;
  const r=moveAgent(w,a,dt);a.walk+=dt;a.status=t.label;
  if(r==='unreachable'){abortTask(w,a,'Không tới được vị trí');feed(w,`${a.name}: không tới được vị trí (${leg.label})`,'warn');return;}
  if(r!=='arrived')return;
  t.phase='wait';
 }
 if(t.phase==='wait'){
  const reason=leg.ready?.()||(leg.lock&&w.stations[leg.lock]?.lock&&w.stations[leg.lock].lock!==a.id?'Chờ trạm trống':null);
  if(reason){a.status=`${leg.label} · ${reason}`;t.t+=dt;
   // Never wait long on a full appliance: its dishes need plating, possibly by this very chef.
   if(t.kind==='prep'&&t.t>4&&reason.startsWith('Bếp đầy')){abortTask(w,a,'');for(const id of t.orderIds){const o=w.orders.find(o=>o.id===id);if(o)o.blockedBy=undefined;}a.status='Chờ bếp trống, làm việc khác';}
   // Someone took the last portion meanwhile: fetch stock from the walk-in chiller, then carry on.
   else if(reason==='Hết nguyên liệu'&&leg.lock&&w.stations[leg.lock]){if(w.stations[leg.lock].lock===a.id)w.stations[leg.lock].lock=null;t.legs.splice(t.i,0,...restockLegs(w,a,w.stations[leg.lock]));t.phase='move';t.t=0;a.dest=t.legs[t.i].to;a.best=Infinity;}
   // No steward: a chef waiting for clean plates goes to wash them instead of waiting forever.
   else if(reason==='Hết đĩa sạch'&&a.kind==='chef'&&!w.config.steward&&t.t>5){abortTask(w,a,'');const wash=washTask(w,a,1);if(wash)assign(a,wash);}
   return;}
  if(leg.lock&&w.stations[leg.lock])w.stations[leg.lock].lock=a.id;t.phase='work';t.t=0;
 }
 if(t.phase==='work'){
  t.t+=dt;a.status=leg.label;
  if(leg.face){const target=Math.atan2(leg.face[0]-a.pos[0],leg.face[1]-a.pos[1]),turn=Math.atan2(Math.sin(target-a.yaw),Math.cos(target-a.yaw));a.yaw+=Math.max(-3*dt,Math.min(3*dt,turn));}
  if(t.t<leg.work)return;
  if(leg.lock&&w.stations[leg.lock]?.lock===a.id)w.stations[leg.lock].lock=null;
  // Acquire the carried object after pickup/preparation has completed.
  if(leg.carry!==undefined)a.carry=leg.carry;
  leg.done?.();t.i++;t.phase='move';t.t=0;
  if(t.i>=t.legs.length){a.task=null;a.dest=null;if(a.carry!=='tool')a.carry=null;
   // Policy B/C: a deferred incident task starts as soon as the current task finishes.
   if(a.next){const n=a.next;a.next=null;assign(a,n);}
  }else{a.dest=t.legs[t.i].to;a.best=Infinity;}
 }
}
function tickKitchen(w:World){
 for(const o of w.orders)if(o.status==='cooking'&&o.cookUntil!==undefined&&w.t>=o.cookUntil)o.status='cooked';
 if(w.washer.until!==null&&w.t>=w.washer.until){w.washer.until=null;w.washer.done=w.washer.load;w.washer.load=0;}
}
function trackCrossings(w:World){
 const dirty=w.agents.filter(a=>a.carry==='dirty'&&!a.gone),clean=w.agents.filter(a=>(a.carry==='food'||a.carry==='ingredient')&&!a.gone);
 for(const d of dirty)for(const c of clean){if(dist(d.pos,c.pos)>.8)continue;const key=d.id+'|'+c.id;if((w.crossCooldown.get(key)||-99)>w.t-6)continue;w.crossCooldown.set(key,w.t);w.metrics.crossings++;}
}
export function stepWorld(w:World){
 if(w.ended)return;const dt=STEP;w.t+=dt;w.pathBudget=6;
 tickIncidents(w);tickGroups(w,dt);tickKitchen(w);
 for(const a of w.agents){if(a.kind==='guest'||a.gone)continue;tickStaff(w,a,dt);}
 for(const a of w.agents)if(!a.gone&&!a.seated&&a.speed>.05)heatAdd(w.heat,a.pos,dt);
 trackCrossings(w);
 const active=w.groups.some(g=>!['gone','lost'].includes(g.state));
 if(w.t>=w.config.duration&&w.arrivalIndex>=w.arrivals.length&&!active)endShift(w);
 // Seating stops at `duration`; remaining guests are served until they leave (hard stop 40 min later).
 if(w.t>=w.config.duration+2400)endShift(w);
}
function endShift(w:World){if(w.ended)return;w.ended=true;feed(w,'Kết thúc ca','good');for(const a of w.agents)if(a.kind!=='guest'){release(w,a);a.task=null;a.next=null;a.dest=null;a.status='Hết ca';}}

/* ---------- insights: turn numbers into recommendations ---------- */
export interface Hotspot{x:number;y:number;seconds:number;zone:string;near:string}
export interface Insight{level:'good'|'warn'|'bad';title:string;detail:string}
/** Densest congestion spots (agent-seconds spent blocked), merged within 1 m. */
export function hotspots(w:World,limit=3):Hotspot[]{
 const [hw]=heatSize();const cells:{i:number;v:number}[]=[];for(let i=0;i<w.congestion.length;i++)if(w.congestion[i]>.5)cells.push({i,v:w.congestion[i]});
 cells.sort((a,b)=>b.v-a.v);const out:Hotspot[]=[];
 for(const c of cells){const x=(c.i%hw+.5)*HEAT_CELL,y=(Math.floor(c.i/hw)+.5)*HEAT_CELL;const hit=out.find(h=>Math.hypot(h.x-x,h.y-y)<1);if(hit){hit.seconds+=c.v;continue;}if(out.length>=limit*2)continue;out.push({x,y,seconds:c.v,zone:zoneAt(x,y),near:nearestStation(w,x,y)});}
 return out.sort((a,b)=>b.seconds-a.seconds).slice(0,limit);
}
function nearestStation(w:World,x:number,y:number){let best='',d=Infinity;for(const s of Object.values(w.stations)){const k=Math.hypot(s.point[0]-x,s.point[1]-y);if(k<d){d=k;best=s.name;}}const door=floorPlan.items.filter(i=>i.catalogKey.startsWith('door_')).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(door&&Math.hypot(door.x-x,door.y-y)<Math.min(d,1.2))return door.name;return best;}
export function insights(w:World):Insight[]{
 const s=summarize(w);const out:Insight[]=[];const staff=s.staff;
 for(const kind of ['server','chef','steward'] as const){const group=staff.filter(a=>a.kind===kind);if(!group.length)continue;const busy=group.reduce((a,b)=>a+b.busy,0)/group.length;
  const name=kind==='server'?'Phục vụ':kind==='chef'?'Đầu bếp':'Rửa chén';
  if(busy>.82)out.push({level:'bad',title:`${name} quá tải (${Math.round(busy*100)}% thời gian bận)`,detail:kind==='server'?'Khách chờ ghi món và tính tiền lâu, bàn chậm được giải phóng. Thử thêm 1 phục vụ hoặc chuyển việc pha nước sang quầy bar riêng.':kind==='chef'?'Bếp là điểm nghẽn. Thử bật hỗ trợ chéo, rút ngắn bước sơ chế hoặc đặt nguyên liệu gần trạm nấu hơn.':'Chén dơ dồn lại. Thử tăng số đĩa dự trữ hoặc thêm người rửa vào giờ cao điểm.'});
  else if(busy<.35&&w.t>600)out.push({level:'warn',title:`${name} rảnh nhiều (${Math.round(busy*100)}% bận)`,detail:'Có thể giảm người trong ca này, hoặc giao thêm việc hỗ trợ.'});}
 if(s.lost)out.push({level:'bad',title:`${s.lost} nhóm khách bỏ về vì chờ bàn`,detail:'Bàn quay vòng chậm. Kiểm tra tốc độ tính tiền và dọn bàn.'});
 if(s.plateShortage>5)out.push({level:'bad',title:`Thiếu đĩa sạch ${Math.round(s.plateShortage)} giây`,detail:'Món đã chín phải chờ đĩa. Tăng số đĩa dự trữ hoặc rửa theo mẻ nhỏ hơn, thường xuyên hơn.'});
 if(s.passWaitAvg>60)out.push({level:'warn',title:`Món chờ ở quầy pass trung bình ${Math.round(s.passWaitAvg)} giây`,detail:'Món nguội trước khi lên bàn. Phục vụ cần ưu tiên mang món hoặc đặt điểm nhận món gần khu bàn hơn.'});
 if(s.crossings>20)out.push({level:'warn',title:`${s.crossings} lần luồng chén dơ gặp luồng món sạch`,detail:'Rủi ro vệ sinh ATTP. Cân nhắc tách lối thu hồi chén dơ khỏi lối ra món (xem bản đồ nhiệt).'});
 for(const h of hotspots(w,2))if(h.seconds>20)out.push({level:h.seconds>60?'bad':'warn',title:`Ùn tắc ${Math.round(h.seconds)} giây tại ${h.zone}`,detail:`Gần ${h.near}. Lối đi ở đây là điểm nghẽn: thử nới rộng, dời thiết bị lân cận hoặc đổi tuyến đi.`});
 if(s.ticketP90>600)out.push({level:'bad',title:`10% món chờ hơn ${Math.round(s.ticketP90/60)} phút`,detail:'Khách bàn đó sẽ không hài lòng. Xem trạm nấu nào thường đầy trong tab Thiết bị.'});
 if(!out.length)out.push({level:'good',title:'Ca vận hành cân bằng',detail:'Không có nhóm nhân sự quá tải, không thiếu đĩa, không ùn tắc đáng kể.'});
 return out;
}

/* ---------- summary & runs ---------- */
const avg=(l:number[])=>l.length?l.reduce((a,b)=>a+b,0)/l.length:0;
const pct=(l:number[],p:number)=>{if(!l.length)return 0;const s=[...l].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
export interface Summary{time:number;served:number;guests:number;lost:number;ticketAvg:number;ticketP90:number;kitchenAvg:number;passWaitAvg:number;foodWaitAvg:number;satisfaction:number;
 staff:{id:string;name:string;kind:AgentKind;distance:number;busy:number;blocked:number}[];chefDistance:number;blocked:number;crossings:number;handwash:number;restocks:number;plateShortage:number;
 incidents:{label:string;response:number|null;affected:number;delay:number}[];queue:number}
export function summarize(w:World):Summary{
 const m=w.metrics;const staff=w.agents.filter(a=>a.kind!=='guest');
 return {time:w.t,served:m.served,guests:m.guestsServed,lost:m.lostGroups,ticketAvg:avg(m.tickets),ticketP90:pct(m.tickets,.9),kitchenAvg:avg(m.kitchen),passWaitAvg:avg(m.passWait),foodWaitAvg:avg(m.foodWait),satisfaction:avg(m.satisfaction),
  staff:staff.map(a=>({id:a.id,name:a.name,kind:a.kind,distance:a.dist,busy:w.t?a.busy/w.t:0,blocked:a.blocked})),chefDistance:staff.filter(a=>a.kind==='chef').reduce((s,a)=>s+a.dist,0),
  blocked:m.blockedEvents,crossings:m.crossings,handwash:m.handwash,restocks:m.restocks,plateShortage:m.plateShortage,
  incidents:w.incidents.map(i=>({label:i.label,response:i.resolvedAt!==undefined?i.resolvedAt-i.t:null,affected:i.affected.length,delay:i.delay})),
  queue:w.orders.filter(o=>!['served','hold'].includes(o.status)).length};
}
export interface RunRecord{id:string;date:string;layout:string;signature:string;config:ShiftConfig;script:ScriptedIncident[];summary:Summary;seeds?:number[]}
const RUNS_KEY='solavita.shift.runs';
export function loadRuns():RunRecord[]{try{const v=JSON.parse(localStorage.getItem(RUNS_KEY)||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
function saveRuns(list:RunRecord[]){try{localStorage.setItem(RUNS_KEY,JSON.stringify(list.slice(-30)));}catch{/* quota */}}

/* ---------- store for UI ---------- */
const DRAFT_KEY='solavita.shift.incidents.'+LAYOUT_SIGNATURE;
function validDraft(i:ScriptedIncident){return Number.isFinite(i.t)&&i.t>=0&&i.t<=86400&&(i.type==='rush'||i.type==='spill'&&!!i.at&&i.at.length===2&&i.at.every(Number.isFinite)&&isWalkable(...i.at)||i.type==='stockout'&&STATION_DEFS.some(d=>d.id===i.station&&d.stock!==undefined)||i.type==='breakdown'&&STATION_DEFS.some(d=>d.id===i.station&&['cook','washer','bar'].includes(d.kind)));}
function loadDraft():ScriptedIncident[]{try{const v=JSON.parse(localStorage.getItem(DRAFT_KEY)||'[]');return Array.isArray(v)?v.filter(i=>i&&validDraft(i)).slice(0,100):[];}catch{return [];}}
function saveDraft(v:ScriptedIncident[]){try{localStorage.setItem(DRAFT_KEY,JSON.stringify(v));}catch{/* Storage unavailable; keep session draft. */}}
interface ShiftUI{active:boolean;running:boolean;speed:number;version:number;config:ShiftConfig;placing:IncidentType|null;showHeat:boolean;runs:RunRecord[];replaying:boolean;
 draft:ScriptedIncident[];draftTime:number;setDraftTime:(t:number)=>void;removeDraft:(index:number)=>void;
 setConfig:(c:Partial<ShiftConfig>)=>void;start:(replay?:RunRecord|null)=>void;stop:()=>void;toggleRun:()=>void;setSpeed:(n:number)=>void;
 place:(t:IncidentType|null)=>void;inject:(i:ScriptedIncident)=>void;repair:(id:string)=>void;saveRun:()=>RunRecord|null;addRun:(r:RunRecord)=>void;deleteRun:(id:string)=>void;setHeat:(v:boolean)=>void}
export const useShift=create<ShiftUI>((set,get)=>({active:false,running:false,speed:4,version:0,config:{...DEFAULT_CONFIG},placing:null,showHeat:false,runs:loadRuns(),replaying:false,
 draft:loadDraft(),draftTime:60,setDraftTime:t=>set({draftTime:Math.max(0,Math.min(86400,Number.isFinite(t)?t:0))}),
 removeDraft:index=>{const draft=get().draft.filter((_,i)=>i!==index);saveDraft(draft);set({draft});},
 setConfig:c=>set({config:{...get().config,...c}}),
 start:(replay=null)=>{
  const cfg=replay?{...replay.config}:get().config;const script=structuredClone(replay?replay.script:get().draft);
  world=createWorld(cfg,script);setIncidentObstacles([]);
  useGame.setState({chefs:useGame.getState().chefs.map(c=>({...c,path:[],seatedAt:undefined})),selected:null,pending:null,faceTarget:null});
  set({active:true,running:true,config:cfg,version:get().version+1,replaying:!!replay,placing:null});
  carry=0;const pass=world.stations.k_pass?.point;if(pass)useGame.getState().focusAt([pass[0],pass[1]+1.2]);
 },
 stop:()=>{world=null;setIncidentObstacles([]);set({active:false,running:false,placing:null,version:get().version+1});},
 toggleRun:()=>set({running:!get().running}),setSpeed:speed=>set({speed}),
 place:placing=>set({placing}),
 inject:i=>{if(!world){const entry={...i,t:get().draftTime};if(!validDraft(entry)){useGame.setState({message:'Chọn vị trí trống trên sàn cho sự cố.'});return;}const draft=[...get().draft,entry].sort((a,b)=>a.t-b.t).slice(0,100);saveDraft(draft);set({draft,placing:null});useGame.setState({message:'Đã thêm sự cố vào kịch bản ca.'});return;}injectIncident(world,i);set({placing:null,version:get().version+1});},
 repair:id=>{if(world)repair(world,id);set({version:get().version+1});},
 saveRun:()=>{if(!world)return null;const r:RunRecord={id:crypto.randomUUID(),date:new Date().toISOString(),layout:LAYOUT_LABEL,signature:LAYOUT_SIGNATURE,config:world.config,script:[...world.script].map(s=>({...s,t:+s.t.toFixed(2)})),summary:summarize(world)};const runs=[...get().runs,r];saveRuns(runs);set({runs});return r;},
 addRun:r=>{const runs=[...get().runs,r];saveRuns(runs);set({runs});},
 deleteRun:id=>{const runs=get().runs.filter(r=>r.id!==id);saveRuns(runs);set({runs});},
 setHeat:showHeat=>set({showHeat}),
}));
export const shiftActive=()=>useShift.getState().active;

/** Advance the simulation by real `delta` seconds at the chosen speed (fixed steps). */
let carry=0;
/** When nobody is on the floor and no one has work, the next guest arrival time (else null). */
export function quietUntil(w:World):number|null{
 if(w.ended||w.arrivalIndex>=w.arrivals.length)return null;
 if(w.groups.some(g=>g.state!=='gone'&&g.state!=='lost'))return null;
 if(w.agents.some(a=>a.task||a.next)||w.incidents.some(i=>i.resolvedAt===undefined))return null;
 const next=w.arrivals[w.arrivalIndex].t;return next-w.t>4?next:null;
}
/** Idle stretches play at this speed so the shift never looks frozen (fixed steps ⇒ identical results). */
export const QUIET_SPEED=60;
export function advance(delta:number){
 const s=useShift.getState();if(!world||!s.running||world.ended)return;
 const quiet=quietUntil(world)!==null;
 carry+=Math.min(delta,.1)*(quiet?Math.max(s.speed,QUIET_SPEED):s.speed);let steps=0;
 while(carry>=STEP&&steps<400){stepWorld(world);carry-=STEP;steps++;if(quiet&&quietUntil(world)===null){carry=0;break;}}
 mirrorChefs(world);
}
/** Evaluate a configuration over several seeds (same incident script) and average the results. */
export async function evaluateSeeds(cfg:ShiftConfig,script:ScriptedIncident[],seeds:number[],onProgress?:(done:number)=>void):Promise<{mean:Summary;runs:Summary[];range:Record<string,[number,number]>}>{
 const runs:Summary[]=[];
 for(const seed of seeds){await new Promise(r=>setTimeout(r,0));const w=runHeadless({...cfg,seed},script);runs.push(summarize(w));onProgress?.(runs.length);}
 const keys=['time','served','guests','lost','ticketAvg','ticketP90','kitchenAvg','passWaitAvg','foodWaitAvg','satisfaction','chefDistance','blocked','crossings','handwash','restocks','plateShortage'] as const;
 const mean={...runs[0]};const range:Record<string,[number,number]>={};
 for(const k of keys){const v=runs.map(r=>r[k] as number);(mean as Record<string,unknown>)[k]=v.reduce((a,b)=>a+b,0)/v.length;range[k]=[Math.min(...v),Math.max(...v)];}
 mean.staff=runs[0].staff.map((a,i)=>({...a,distance:runs.reduce((s,r)=>s+(r.staff[i]?.distance||0),0)/runs.length,busy:runs.reduce((s,r)=>s+(r.staff[i]?.busy||0),0)/runs.length}));
 return {mean,runs,range};
}
/** Run headless (no rendering) — used for tests and quick comparisons. */
export function runHeadless(cfg:ShiftConfig,script:ScriptedIncident[]=[],maxSeconds=cfg.duration+2400){
 const w=createWorld(cfg,script);const prev=world;world=w;
 try{while(!w.ended&&w.t<maxSeconds)stepWorld(w);}finally{world=prev;if(prev){syncObstacles(prev);buildGrids();}else setIncidentObstacles([]);}
 return w;
}
function mirrorChefs(w:World){
 const map=new Map(w.agents.filter(a=>a.kind==='chef').map(a=>[a.id,a]));
 useGame.setState({chefs:useGame.getState().chefs.map(c=>{const a=map.get(c.id);return a?{...c,position:[...a.pos] as Point,yaw:a.yaw,speed:a.speed,gait:a.gait,path:a.path.length?[...a.path]:[],running:false,carrying:null}:c;})});
}
