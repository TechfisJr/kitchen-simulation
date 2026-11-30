import {plan,contract,chairPositions,zoneAt,type PlanItem} from '../data/layout';
import {isPrivateZone} from '../data/versions';
import {approachCandidates,isWalkable,type Point} from '../game/navigation';

/* =====================================================================
 * Service model: stations bound to real equipment of the drawing, and
 * dishes that travel through those stations along the drawing's flows.
 * Times are simulated seconds (compressed vs. a real kitchen).
 * ===================================================================== */

export type StationKind='storage'|'prep'|'cook'|'plate'|'pass'|'pickup'|'bar'|'dish'|'washer'|'shelf'|'handwash'|'tools'|'bin';
export interface StationDef{
 id:string;          // plan item id
 name:string;
 kind:StationKind;
 stock?:number;      // ingredient portions held (cold storage at the line)
 alt?:string;        // alternative station when this one is broken
 capacity?:number;   // dishes a cooking appliance can hold at once
}
/** Stations of floor 3, named after the drawing's labels. */
export const STATION_DEFS:StationDef[]=[
 {id:'k_upright_chiller',name:'Tủ mát đứng 2 cánh (kho lạnh BOH)',kind:'storage'},
 {id:'k_cold_chiller_s',name:'Bàn mát line nóng',kind:'storage',stock:14},
 {id:'k_counter_freezer',name:'Bàn đông line nóng',kind:'storage',stock:12},
 {id:'k_cold_chiller_n',name:'Bàn mát đồ nguội',kind:'storage',stock:10},
 {id:'k_dessert_chiller',name:'Bàn mát tráng miệng',kind:'storage',stock:8},
 {id:'k_cold_sink_n',name:'Chậu rửa đồ nguội',kind:'prep'},
 {id:'k_dessert_storage',name:'Bàn ra món tráng miệng',kind:'pickup'},
 {id:'k_cold_sink_s',name:'Chậu sơ chế line nóng',kind:'prep'},
 {id:'k_induction_4',name:'Bếp từ 4 vùng',kind:'cook',capacity:4},
 {id:'k_frytop',name:'Bếp chiên phẳng (frytop)',kind:'cook',alt:'k_induction_4',capacity:3},
 {id:'k_fryer',name:'Bếp chiên ngập dầu',kind:'cook',capacity:2},
 {id:'k_wok',name:'Bếp wok từ',kind:'cook',alt:'k_induction_4',capacity:1},
 {id:'k_combi',name:'Lò combi (6 khay)',kind:'cook',capacity:6},
 {id:'k_neutral_1',name:'Bàn ra món 1',kind:'plate'},
 {id:'k_neutral_2',name:'Bàn ra món 2',kind:'plate'},
 {id:'k_neutral_3',name:'Bàn ra món 3',kind:'plate'},
 {id:'k_pass',name:'Quầy pass đá',kind:'pass'},
 {id:'k_bev_chiller',name:'Quầy đồ uống',kind:'bar'},
 {id:'k_soiled_table',name:'Bàn gom chén dơ',kind:'dish'},
 {id:'k_prerinse',name:'Vòi tráng sơ bộ',kind:'dish'},
 {id:'k_dish_washer',name:'Máy rửa chén chụp',kind:'washer'},
 {id:'k_shelf_910',name:'Kệ chén sạch',kind:'shelf'},
 {id:'k_handwash_foh',name:'Bồn rửa tay bếp mở',kind:'handwash'},
 {id:'k_handwash_dish',name:'Bồn rửa tay khu rửa',kind:'handwash'},
 {id:'k_bev_handwash',name:'Bồn rửa tay quầy bar',kind:'handwash'},
 {id:'k_bin_90',name:'Thùng rác & dụng cụ vệ sinh',kind:'tools'},
];

export type DishCategory='hot'|'cold'|'dessert';
export interface DishStep{station:string;seconds:number;label:string;
 /** 'take' consumes one portion of station stock; 'cook' starts an unattended cooking timer. */
 action?:'take'|'cook'|'plate'|'work'}
export interface Dish{id:string;name:string;category:DishCategory;steps:DishStep[]}
/** Menu: hot dishes follow the hot line and leave via the stone pass; cold/dessert are
 * finished on the north island and leave through the BOH east door (drawing flow fl_cold_out). */
export const MENU:Dish[]=[
 {id:'bo-luc-lac',name:'Bò lúc lắc',category:'hot',steps:[
  {station:'k_cold_chiller_s',seconds:5,label:'Lấy thịt bò',action:'take'},
  {station:'k_wok',seconds:5,label:'Xào bò',action:'cook'},{station:'k_wok',seconds:45,label:'Đang xào',action:'cook'},
  {station:'k_neutral_3',seconds:9,label:'Bày đĩa',action:'plate'}]},
 {id:'ca-ap-chao',name:'Cá áp chảo',category:'hot',steps:[
  {station:'k_counter_freezer',seconds:5,label:'Lấy phi lê cá',action:'take'},
  {station:'k_frytop',seconds:5,label:'Áp chảo cá',action:'cook'},{station:'k_frytop',seconds:60,label:'Đang áp chảo',action:'cook'},
  {station:'k_neutral_2',seconds:10,label:'Bày đĩa',action:'plate'}]},
 {id:'ga-chien',name:'Gà chiên giòn',category:'hot',steps:[
  {station:'k_counter_freezer',seconds:5,label:'Lấy gà',action:'take'},
  {station:'k_fryer',seconds:4,label:'Thả giỏ chiên',action:'cook'},{station:'k_fryer',seconds:55,label:'Đang chiên',action:'cook'},
  {station:'k_neutral_3',seconds:8,label:'Bày đĩa',action:'plate'}]},
 {id:'rau-xao',name:'Rau củ xào',category:'hot',steps:[
  {station:'k_cold_chiller_s',seconds:5,label:'Lấy rau củ',action:'take'},
  {station:'k_cold_sink_s',seconds:12,label:'Rửa & cắt rau',action:'work'},
  {station:'k_induction_4',seconds:4,label:'Xào rau',action:'cook'},{station:'k_induction_4',seconds:35,label:'Đang xào',action:'cook'},
  {station:'k_neutral_1',seconds:8,label:'Bày đĩa',action:'plate'}]},
 {id:'suon-nuong',name:'Sườn nướng lò',category:'hot',steps:[
  {station:'k_cold_chiller_s',seconds:5,label:'Lấy sườn ướp',action:'take'},
  {station:'k_combi',seconds:6,label:'Cho vào lò',action:'cook'},{station:'k_combi',seconds:90,label:'Đang nướng',action:'cook'},
  {station:'k_neutral_1',seconds:10,label:'Bày đĩa',action:'plate'}]},
 {id:'goi-cuon',name:'Gỏi cuốn',category:'cold',steps:[
  {station:'k_cold_chiller_n',seconds:5,label:'Lấy nguyên liệu nguội',action:'take'},
  {station:'k_cold_sink_n',seconds:14,label:'Rửa rau thơm',action:'work'},
  {station:'k_cold_chiller_n',seconds:28,label:'Cuốn gỏi',action:'work'},
  {station:'k_dessert_storage',seconds:6,label:'Bày đĩa',action:'plate'}]},
 {id:'salad',name:'Salad trộn',category:'cold',steps:[
  {station:'k_cold_chiller_n',seconds:5,label:'Lấy rau salad',action:'take'},
  {station:'k_cold_sink_n',seconds:12,label:'Rửa rau',action:'work'},
  {station:'k_cold_chiller_n',seconds:18,label:'Trộn salad',action:'work'},
  {station:'k_dessert_storage',seconds:6,label:'Bày đĩa',action:'plate'}]},
 {id:'flan',name:'Bánh flan',category:'dessert',steps:[
  {station:'k_dessert_chiller',seconds:5,label:'Lấy flan',action:'take'},
  {station:'k_dessert_storage',seconds:14,label:'Trang trí & bày đĩa',action:'plate'}]},
 {id:'kem',name:'Kem trái cây',category:'dessert',steps:[
  {station:'k_dessert_chiller',seconds:5,label:'Lấy kem',action:'take'},
  {station:'k_dessert_storage',seconds:12,label:'Múc kem & bày',action:'plate'}]},
];
export const MAINS=MENU.filter(d=>d.category!=='dessert');
export const DESSERTS=MENU.filter(d=>d.category==='dessert');

/* ---------- Geometry helpers ---------- */
export const item=(id:string)=>plan.items.find(i=>i.id===id);
const front=(it:PlanItem):Point=>{const a=it.rot*Math.PI/180;return [-Math.sin(a),Math.cos(a)];};
/** Standing point in front of (or behind, side=-1) an item, preferring the centre line. */
export function standPoint(it:PlanItem,side=1,lateral=0):Point|null{
 const [fx,fy]=front(it),a=it.rot*Math.PI/180,rx=Math.cos(a),ry=Math.sin(a);
 const want:Point=[it.x+fx*side*(it.d/2+.36)+rx*lateral,it.y+fy*side*(it.d/2+.36)+ry*lateral];
 for(const extra of [0,.06,.12,.2])for(const shiftL of [0,.15,-.15,.3,-.3]){
  const p:Point=[want[0]+fx*side*extra+rx*shiftL,want[1]+fy*side*extra+ry*shiftL];
  if(isWalkable(...p))return p;
 }
 const list=approachCandidates(it).filter(p=>((p[0]-it.x)*fx+(p[1]-it.y)*fy)*side>it.d/2-.01);
 list.sort((a,b)=>Math.hypot(a[0]-want[0],a[1]-want[1])-Math.hypot(b[0]-want[0],b[1]-want[1]));
 return list[0]||null;
}
export interface StationGeo extends StationDef{point:Point;face:Point}
export function buildStations():Record<string,StationGeo>{
 const out:Record<string,StationGeo>={};
 for(const s of STATION_DEFS){const it=item(s.id);if(!it)continue;
  // Prefer the working face; equipment boxed in by neighbours (e.g. hood dishwasher) is served from a side.
  let p=standPoint(it);
  if(!p){const list=approachCandidates(it);list.sort((a,b)=>Math.hypot(a[0]-it.x,a[1]-it.y)-Math.hypot(b[0]-it.x,b[1]-it.y));p=list[0]||null;}
  if(!p){for(const r of [.6,.75,.9,1.05])for(let i=0;i<16&&!p;i++){const q:Point=[it.x+Math.cos(i*Math.PI/8)*(Math.max(it.w,it.d)/2+r-.3),it.y+Math.sin(i*Math.PI/8)*(Math.max(it.w,it.d)/2+r-.3)];if(isWalkable(...q))p=q;}}
  if(!p){console.warn('Station unreachable',s.id);continue;}
  out[s.id]={...s,point:p,face:[it.x,it.y]};}
 return out;
}
/** Server-side pickup points along the stone pass (dining side), one per plating table. */
export function passPickups():Record<string,Point>{
 const pass=item('k_pass');const out:Record<string,Point>={};if(!pass)return out;
 for(const id of ['k_neutral_1','k_neutral_2','k_neutral_3']){const n=item(id);if(!n)continue;const p=standPoint(pass,1,n.x-pass.x);if(p)out[id]=p;}
 return out;
}

/* ---------- Dining ---------- */
export interface Seat{point:Point;yaw:number;approach:Point}
export interface TableGeo{id:string;name:string;center:Point;seats:Seat[];service:Point;zone:string;
 /** Private-room tables are booked, not used for walk-in guests. */
 private:boolean}
export function buildTables():TableGeo[]{
 const out:TableGeo[]=[];
 for(const t of plan.items.filter(i=>i.catalogKey==='dining_table_2')){
  const chairs=chairPositions(t);const seats:Seat[]=[];
  for(const c of chairs){
   const away:Point=[c[0]-t.x,c[1]-t.y],l=Math.hypot(...away)||1,dir:Point=[away[0]/l,away[1]/l];
   let approach:Point|null=null;
   for(const d of [.42,.5,.6,.72])for(const side of [0,.25,-.25,.4,-.4]){const q:Point=[c[0]+dir[0]*d-dir[1]*side,c[1]+dir[1]*d+dir[0]*side];if(isWalkable(...q)){approach=q;break;}if(approach)break;}
   if(!approach){const list=approachCandidates(t);approach=list.sort((a,b)=>Math.hypot(a[0]-c[0],a[1]-c[1])-Math.hypot(b[0]-c[0],b[1]-c[1]))[0]||null;}
   if(approach)seats.push({point:c,yaw:Math.atan2(t.x-c[0],t.y-c[1]),approach});
  }
  const list=approachCandidates(t);if(!seats.length||!list.length)continue;
  // Server stands at a table end, away from the chairs when possible.
  const service=[...list].sort((a,b)=>Math.min(...seats.map(s=>Math.hypot(b[0]-s.point[0],b[1]-s.point[1])))-Math.min(...seats.map(s=>Math.hypot(a[0]-s.point[0],a[1]-s.point[1]))))[0];
  
  const zone=zoneAt(t.x,t.y);out.push({id:t.id,name:t.name,center:[t.x,t.y],seats,service,zone,private:isPrivateZone(zone)});
 }
 return out;
}
/** Lobby entrance next to the passenger lifts (guests arrive and leave by lift). */
export function entrancePoint():Point{
 const it=item('it_elev');const tries:Point[]=[];
 if(it)for(let dx=1.4;dx<3.6;dx+=.2)for(const dy of [0,.4,-.4,.8,-.8])tries.push([it.x+dx,it.y+dy]);
 const lobby=plan.items.find(i=>i.id==='it_receptionist');if(lobby)tries.push([lobby.x,lobby.y+.8],[lobby.x-.8,lobby.y+.8]);
 return tries.find(p=>isWalkable(...p))||[5,8];
}
/** Is a world point inside the kitchen (BOH, FOH, bar or dish area)? */
export function inKitchen(p:Point){const [x,y]=contract(p[0],p[1]);return x>4.6&&x<14&&y<6.05;}

/** Hand-off point for cold dishes and desserts: kitchen side of the BOH→dining door,
 * following the drawing's cold-food flow (fl_cold_out) out through the east door. */
export function coldHandoff():Point|null{
 const door=item('door_kitchen_dining');if(!door)return null;const a=door.rot*Math.PI/180,fx=-Math.sin(a),fy=Math.cos(a);
 for(const d of [.55,.7,.85,1])for(const s of [0,.15,-.15,.3]){const q:Point=[door.x-fx*d+Math.cos(a)*s,door.y-fy*d+Math.sin(a)*s];if(isWalkable(...q))return q;}
 return null;
}
