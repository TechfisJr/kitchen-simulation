import basement from '../floor-b1-v11.14.json';
import spa from '../floor2-v11.14.json';
import hotel from '../floor4-v11.14.json';
import hotel9 from '../floor9-v11.14.json';
import penthouse from '../floor11-v11.14.json';
import meeting from '../floor12-v11.14.json';
import roof from '../floor-roof-v11.14.json';
import type {FinishKind,FloorDecor,FloorDef,PlanVersion} from './types';

/* =====================================================================
 * The other storeys of OM SOLAVITA SG 11.14: basement, spa floor, hotel floors, penthouse,
 * meeting floor and roof garden. Plans: scripts/plan-tools/build_floors.py (walls read from the
 * vector drawing, lift core and columns shared with floor 1, furniture read off the drawings).
 * Floors 5-8 repeat the drawing of floor 4 (pages 10-11 = pages 8-9) and floor 10 the rooms of floor 9.
 * ===================================================================== */

type P2=[number,number];
type Zone={id:string;name:string;rect:[number,number,number,number];view?:P2};
const THEMES:FloorDef['themes']=['noir','luxe','zen','indochine'];

/** Zones as rectangles [x0, y0, x1, y1], first match wins. */
function zoned(list:Zone[],fallback:string){
 return {
  zones:list.map(z=>{const c:P2=[(z.rect[0]+z.rect[2])/2,(z.rect[1]+z.rect[3])/2];return {id:z.id,name:z.name,point:c,view:z.view||c,rect:z.rect};}),
  zoneAt:(x:number,y:number)=>list.find(z=>x>=z.rect[0]&&x<=z.rect[2]&&y>=z.rect[1]&&y<=z.rect[3])?.name||fallback,
 };
}
const rect=(x0:number,y0:number,x1:number,y1:number):P2[]=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
/** Curtains on every glazed edge longer than a door. */
type Plan={room:{walls:number[][];edges:string[]}};
const curtained=(data:Plan)=>data.room.edges.flatMap((k,i)=>{const a=data.room.walls[i],b=data.room.walls[(i+1)%data.room.walls.length];return k==='glazed'&&Math.hypot(b[0]-a[0],b[1]-a[1])>1.2?[i]:[];});
/** A scanned plant growing out of every tree planter of a plan (the planter box itself is furniture). */
type Item={catalogKey:string;x:number;y:number;w:number;d:number;h:number;rot:number};
const trees=(data:{items:Item[]})=>data.items.filter(i=>i.catalogKey==='tree_planter').map(i=>i.h>1.6
 ?{kind:'pachira' as const,x:i.x,y:i.y,scale:(i.h-.35)/1.5,rot:i.x*2.3+i.y,bed:[i.w,i.d,i.rot] as [number,number,number]}
 :{kind:'potted' as const,x:i.x,y:i.y,scale:(i.h-.1)/1.34,rot:i.x*2.3+i.y,bed:[i.w,i.d,i.rot] as [number,number,number]});
/* ---------- dressing of the hotel storeys (sample photos assets/sample_assets/other-floor) ----------
 * Built-in wardrobes and TV walls run up to the cornice (2.45 m) unless they stand against the glazing;
 * washbasins become stone vanities with lit mirrors; bathroom partitions are lined with portoro. */
type Raw={room:{walls:number[][];edges:string[]};items:{id:string;catalogKey:string;x:number;y:number;w:number;d:number;h:number;rot:number;style?:string}[]};
const segDist=(x:number,y:number,a:number[],b:number[])=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);};
const nearGlass=(data:Raw,x:number,y:number,m:number)=>data.room.edges.some((k,i)=>k==='glazed'&&segDist(x,y,data.room.walls[i],data.room.walls[(i+1)%data.room.walls.length])<m);
type Extra=Raw['items'][number]&{name:string;fixed:boolean;mep:Record<string,unknown>};
function dress<D>(raw:D,extra:Extra[]=[]):D{
 const data=raw as unknown as Raw;
 return {...data,items:[...data.items,...extra].map(i=>
  (i.catalogKey==='tv_console'||i.catalogKey==='wardrobe')&&!nearGlass(data,i.x,i.y,.8)?{...i,h:2.45,style:'wall'}
  :i.catalogKey==='wc_lavabo'?{...i,style:'vanity'}:i.catalogKey==='office_chair'?{...i,style:'desk'}:i)} as unknown as D;
}
/** Half-round console in a corridor (lobby GLB) under a painting, against a wall face. */
const console_=(id:string,x:number,y:number,rot:number):Extra=>({id,catalogKey:'lobby_console',name:'Bàn console hành lang',x,y,w:1.1,d:.36,h:.85,rot,style:'half_round',fixed:true,mep:{}});
/** Corridor art and consoles on the unbroken stretches of corridor wall (photos 6, 10, 19). */
const CORRIDOR:Record<'f4'|'f9',{consoles:Extra[];paintings:FloorDecor['paintings']}>={
 f4:{consoles:[console_('f4_console_n',10.1,9.31,0),console_('f4_console_s',12.66,11.265,180)],
  paintings:[{id:'corr-n',art:'landscape',x:10.1,y:9.135,rot:0,w:1.9,h:1.05,cy:1.62},{id:'corr-s',art:'art_pine',x:12.66,y:11.44,rot:180,w:1.5,h:1,cy:1.62}]},
 f9:{consoles:[console_('f9_console_n',11.5,9.12,0),console_('f9_console_s',12.6,11.25,180)],
  paintings:[{id:'corr-n',art:'landscape',x:11.5,y:8.955,rot:0,w:1.6,h:1,cy:1.62},{id:'corr-s',art:'art_pine',x:12.6,y:11.42,rot:180,w:1.5,h:1,cy:1.62}]},
};
/** Ceiling tray over each bed (twins share one), shrunk until it clears every partition and the outline. */
function bedTrays(data:Raw):FloorDecor['trays']{
 const segs:number[][][]=data.items.filter(i=>i.catalogKey==='partition_wall'||i.catalogKey==='wardrobe').map(i=>{const a=i.rot*Math.PI/180,ex=Math.cos(a)*i.w/2,ey=Math.sin(a)*i.w/2;return [[i.x-ex,i.y-ey],[i.x+ex,i.y+ey]];});
 data.room.walls.forEach((a,k)=>segs.push([a,data.room.walls[(k+1)%data.room.walls.length]]));
 const beds=data.items.filter(i=>i.catalogKey==='bed'),used=new Set<string>(),out:FloorDecor['trays']=[];
 for(const b of beds){if(used.has(b.id))continue;used.add(b.id);
  const mate=beds.find(o=>!used.has(o.id)&&o.rot===b.rot&&Math.hypot(o.x-b.x,o.y-b.y)<2.6);if(mate)used.add(mate.id);
  const a=b.rot*Math.PI/180,c=Math.cos(a),sn=Math.sin(a),cx=(mate?(b.x+mate.x)/2:b.x)-sn*.25,cy=(mate?(b.y+mate.y)/2:b.y)+c*.25;
  let w=(mate?Math.hypot(mate.x-b.x,mate.y-b.y)+b.w:b.w)+1.1,d=b.d+.5;
  const clear=()=>segs.every(([p,q])=>{for(let t=0;t<=1;t+=.02){const x=p[0]+(q[0]-p[0])*t-cx,y=p[1]+(q[1]-p[1])*t-cy,u=x*c+y*sn,v=-x*sn+y*c;if(Math.abs(u)<w/2+.25&&Math.abs(v)<d/2+.25)return false;}return true;});
  for(let k=0;k<8&&!clear();k++){w-=.15;d-=.12;}
  if(clear()&&w>1.4&&d>1.6)out.push({shape:'rect',x:cx,y:cy,w,d,rot:b.rot});}
 return out;
}
/** Partitions lying inside one of the rectangles (washrooms), for FloorDef.stoneWalls. */
const wallsIn=(data:Raw,rects:[number,number,number,number][])=>data.items.filter(i=>i.catalogKey==='partition_wall').filter(i=>{
 const a=i.rot*Math.PI/180,ex=Math.cos(a)*i.w/2,ey=Math.sin(a)*i.w/2;
 return rects.some(([x0,y0,x1,y1])=>[[i.x-ex,i.y-ey],[i.x+ex,i.y+ey]].every(([x,y])=>x>=x0-.2&&x<=x1+.2&&y>=y0-.2&&y<=y1+.2));}).map(i=>i.id);
/** A wool rug under each bed, pulled toward its foot (sample photos 2, 7, 12, 13, 27). */
const bedRugs=(data:Raw)=>{
 const beds=data.items.filter(i=>i.catalogKey==='bed'),used=new Set<string>(),out:FloorDecor['rugs']=[];
 for(const b of beds){if(used.has(b.id))continue;used.add(b.id);
  // Twin beds side by side share one rug.
  const mate=beds.find(o=>!used.has(o.id)&&o.rot===b.rot&&Math.hypot(o.x-b.x,o.y-b.y)<2.6);if(mate)used.add(mate.id);
  const a=b.rot*Math.PI/180,cx=mate?(b.x+mate.x)/2:b.x,cy=mate?(b.y+mate.y)/2:b.y,span=mate?Math.hypot(mate.x-b.x,mate.y-b.y)+b.w:b.w,off=b.d*.22;
  out.push({x:cx-Math.sin(a)*off,y:cy+Math.cos(a)*off,w:span+(mate?.8:b.w<1.3?.7:1.2),d:b.d*.82,rot:b.rot});}
 return out;
};
const core=(id:string,y0=2.7):Zone[]=>[{id:id+'-lifts',name:'Sảnh thang máy',rect:[3,y0,5.4,10.7],view:[4.2,7.6]},{id:id+'-core',name:'Lõi thang',rect:[-.5,-.5,3,10.7]}];

function version(id:string,page:string,label:string,data:unknown,summary:string[],zones:ReturnType<typeof zoned>,ref:string):PlanVersion{
 return {id,short:'Bản 11.14',label,date:'2026-11-14',source:`OM SOLAVITA SG VERSION 11.14 — ${page}`,drawingCapacity:'không ghi sức chứa',summary,data,
  reference:{url:`/refs/${ref}-v11.14.png`,title:`Bản vẽ OM 11.14 · ${page}`},extras:[],...zones,floors:[],strips:null};
}

/* ---------- basement ---------- */
const b1Zones=zoned([
 {id:'prep',name:'Bếp sơ chế & kho lạnh',rect:[4.7,-.3,9.9,3]},{id:'beverage',name:'Kho đồ uống',rect:[7.2,3,9.5,5.4]},
 {id:'canteen',name:'Phòng ăn nhân viên',rect:[9.9,1.3,13.9,5.4]},{id:'male',name:'Phòng thay đồ nam',rect:[13.9,1.3,18,5.4]},{id:'female',name:'Phòng thay đồ nữ',rect:[18,1.5,21.8,6.3]},
 {id:'uniform',name:'Phòng đồng phục',rect:[10.9,6.5,13.4,9.4]},{id:'amenities',name:'Kho nhu yếu phẩm',rect:[13.4,6.5,15,9.4]},{id:'linen',name:'Kho vải',rect:[15,6.5,17.2,11.3]},
 {id:'pump',name:'Phòng máy bơm PCCC',rect:[7.8,11.8,10.6,15]},{id:'wastewater',name:'Khu bể XLNT',rect:[10.6,11.8,13.9,15]},{id:'generator',name:'Phòng máy phát',rect:[9.9,15,13.9,17.4]},
 {id:'store',name:'Phòng đệm & kho rác',rect:[2.2,11.3,5.4,17.4]},...core('b1'),{id:'dock',name:'Sàn nhập hàng',rect:[3,5.4,5.5,10]},
],'Sân tiếp cận & quay xe');
export const BASEMENT:FloorDef={
 id:'b1',number:-1,tag:'B1',name:'Tầng hầm',purpose:'Nhận hàng · Bếp sơ chế · Khu nhân viên',accent:'#6f7782',storey:3.6,
 versions:[version('b1-v11.14','trang 1 (mặt bằng hầm)','OM SOLAVITA SG 11.14 · tầng hầm',basement,
  ['Sân tiếp cận & quay xe 35.9 m² cho xe chở hàng 3767 × 1780 mm, sàn nhập hàng 5.9 m²','Khu sơ chế & kho lạnh 16.3 m², kho đồ uống 4.9 m²','Phòng ăn nhân viên 15.1 m², thay đồ nam 12.9 m² / nữ 12.2 m²','Kho vải sạch / bẩn, phòng đồng phục, kho nhu yếu phẩm','Phòng máy bơm PCCC, bể XLNT, phòng máy phát','Chỉ thang hàng (giếng 1) xuống hầm; giếng 2–3 là hố thang'],
  b1Zones,'floor-b1')],
 themes:THEMES,starts:[{name:'Linh',role:'Kho',position:[6.2,5.9],yaw:0},{name:'Minh',role:'Bếp sơ chế',position:[6.6,1.6],yaw:Math.PI}],
 tray:[10.95,.77,2.55],shift:false,stoneWalls:[],plainAt:()=>true,
 fills:[[7.4,7.6],[11.8,3.3],[16,3.4]],serviceLights:[[7.2,1.4],[12,8],[16.1,8.8],[10.2,13.4],[11.9,16]],
 decor:{base:'epoxy',finishes:[{id:'prep',kind:'quarry',poly:rect(4.72,-.15,9.85,3)}],trays:[],paintings:[],cladding:[],plants:[],pendants:[],rugs:[],curtains:[]},
};

/* ---------- floor 2: spa, gym, sound healing ---------- */
const f2Zones=zoned([
 {id:'reception',name:'Lễ tân spa',rect:[5.4,5.4,6.6,8.2],view:[5.95,7.6]},{id:'lounge',name:'Nghỉ trước, sau trị liệu',rect:[6.6,6,13.6,11.2],view:[9.6,8.6]},
 {id:'treatment',name:'Phòng trị liệu',rect:[6.3,-.2,9.2,4.7]},{id:'couple',name:'Room Couple Suite',rect:[9.2,-.2,13.1,4.7]},{id:'sound',name:'Sound Healing',rect:[13.6,1.4,21.8,6.2],view:[16.8,5.4]},
 {id:'gym',name:'Gym 61 m²',rect:[5.4,11.2,13.6,18.4],view:[9.4,14.6]},{id:'locker',name:'Thay đồ & WC',rect:[1.2,11,5.4,18.4]},{id:'locker-n',name:'Thay đồ & tắm',rect:[4.6,-.2,6.3,5.4]},...core('f2'),
],'Sảnh tầng');
export const FLOOR2:FloorDef={
 id:'f2',number:2,name:'Tầng 2',purpose:'Spa · Gym · Sound healing',accent:'#5e9c8f',storey:3.6,
 versions:[version('f2-v11.14','trang 4–5 (xây tường, nội thất tầng 2)','OM SOLAVITA SG 11.14 · tầng 2 · spa',spa,
  ['Lễ tân spa và khu nghỉ trước / sau trị liệu (bàn 1.08 × 1.6 m, sofa, tủ cao 1080)','3 giường trị liệu 1.9 × 0.8 m, Room Couple Suite 17.5 m²','Sound Healing: 4 nệm 1.9 × 0.8 m, tủ cao','Gym 61 m² với vách full gương (bản vẽ không bố trí máy: đặt bộ máy tiêu chuẩn)','Locker, tắm, WC hai đầu tầng'],
  f2Zones,'floor2')],
 themes:THEMES,starts:[{name:'Linh',role:'Lễ tân spa',position:[5.95,6.4],yaw:Math.PI},{name:'Minh',role:'Kỹ thuật viên',position:[9.2,6.7],yaw:0}],
 tray:[10.6,.44,8.85],shift:false,stoneWalls:[],
 fills:[[9.6,8.6],[9.5,14.6],[16.8,4.2],[9.6,2.4]],serviceLights:[[3.2,14.5],[5.4,2.4]],
 decor:{base:'marble',finishes:[
  {id:'gym',kind:'plank',poly:rect(5.45,11.25,13.58,18.28)},{id:'treat',kind:'plank',poly:rect(6.35,-.1,13.05,4.65)},{id:'sound',kind:'plank',border:true,poly:[[13.66,1.42],[21.7,1.92],[21.7,3.76],[20.5,3.8],[20.45,6.15],[13.66,6.15]]},
  {id:'lounge',kind:'carpet',border:true,poly:rect(9.7,7.7,12.6,10.6)},{id:'wc',kind:'portoro',poly:rect(1.3,11.2,5.35,18.25)},{id:'wc-n',kind:'portoro',poly:rect(4.68,-.1,6.3,5.4)},
 ],trays:[{shape:'rect',x:10.6,y:8.85,w:3.2,d:2.4},{shape:'rect',x:16.9,y:4.0,w:5.6,d:2.6}],paintings:[],cladding:[],
 plants:[{kind:'pachira',x:12.95,y:6.75,scale:1},{kind:'potted',x:6.9,y:6.7,scale:.9}],pendants:[],rugs:[],curtains:curtained(spa)},
};

/* ---------- hotel floors 4-8 ---------- */
const hotelZones=(rooms:Zone[])=>zoned([...rooms,
 {id:'room-d',name:'Phòng D (42 m²)',rect:[2.1,11.3,7.95,18.2],view:[5.4,13.4]},{id:'room-c',name:'Phòng C (52 m²)',rect:[7.95,11.3,15.4,18.5],view:[11.4,13.6]},
 {id:'corridor',name:'Hành lang',rect:[3,9.2,16.6,11.4],view:[9,10.3]},...core('hotel')],'Hành lang');
const f4Zones=hotelZones([
 {id:'room-e',name:'Phòng E (35 m² + ban công)',rect:[4.9,2.8,10.4,9.3],view:[7.4,7.6]},{id:'room-g',name:'Phòng G (35 m² + ban công)',rect:[10.4,2.8,15.5,9.3],view:[12.6,7.8]},
 {id:'room-h',name:'Phòng H (42 m² + ban công)',rect:[15.5,2.8,21.2,11.7],view:[17.6,8]},
]);
const f9Zones=hotelZones([
 {id:'room-a',name:'Phòng A (46 m² + ban công)',rect:[4.9,2.8,12.5,9.3],view:[7.6,7.8]},{id:'room-b',name:'Phòng B (68 m² + ban công)',rect:[12.5,2.8,21.2,11.7],view:[17.2,10]},
]);
type R4=[number,number,number,number];
/** Washrooms: north rooms of each drawing, then rooms D and C (same on both drawings). */
const southBaths:R4[]=[[2.2,11.6,4.0,17.35],[7.95,11.4,9.55,18.1]];
const BATHS:Record<'f4'|'f9',R4[]>={
 f4:[[8.5,2.9,10.3,7.55],[13.75,2.9,17.35,6.45],...southBaths],
 f9:[[9.2,4.35,12.55,9.0],[12.7,2.9,15.25,7.1],[12.7,7.1,14.45,8.95],...southBaths],
};
/** Floors 4-8: Indochine heritage rooms on the navy-and-gold carpet (photos 8, 16, 21);
 *  floors 9-10: dark walnut boards, black oak joinery and wool rugs (photos 2, 7, 12, 13, 27).
 *  Corridors: royal-blue carpet framed in portoro with a light line (photos 6, 10, 19). */
const hotelDecor=(data:Raw,which:'f4'|'f9'):FloorDecor=>({base:which==='f4'?'carpet':'walnut',
 finishes:[{id:'corridor',kind:'runner',border:true,poly:rect(3.05,9.35,16.55,11.3)},...BATHS[which].map((r,i)=>({id:'bath'+i,kind:'portoro' as FinishKind,poly:rect(...r)}))],
 trays:bedTrays(data),paintings:CORRIDOR[which].paintings,cladding:[],
 plants:[{kind:'potted',x:3.6,y:10.9,scale:.9},{kind:'potted',x:15.9,y:10.9,scale:.9}],pendants:[],rugs:which==='f9'?bedRugs(data):[],curtains:curtained(data),
});
const hotelData={f4:dress(hotel,CORRIDOR.f4.consoles),f9:dress(hotel9,CORRIDOR.f9.consoles)};
const hotelDef=(n:number,accent:string,which:'f4'|'f9'):FloorDef=>{const data=hotelData[which];return {
 id:'f'+n,number:n,name:'Tầng '+n,purpose:which==='f4'?'Khách sạn · 5 phòng C D E G H':'Khách sạn · 4 phòng A B C D',accent,storey:3.6,
 versions:[which==='f4'
  ?version(`f${n}-v11.14`,n===4?'trang 8–9 (tầng 4)':'trang 10–11 (tầng 5–8, cùng bản vẽ tầng 4)',`OM SOLAVITA SG 11.14 · tầng ${n} · phòng khách sạn`,data,
   ['Phòng E 35 m² + 14.8 m² ban công: 2 giường đơn, bàn làm việc, ghế ban công','Phòng G 35 m² + 8.8 m² ban công: 2 giường đơn','Phòng H 42 m² + 7.2 m² ban công: giường đôi, góc kính cong','Phòng D 42 m² và phòng C 52 m² (giường đặt chéo, kính cong)','Mỗi phòng có bồn tắm, WC, lavabo đá; sân thượng phía bắc tầng 4'],f4Zones,'floor4')
  :version(`f${n}-v11.14`,n===9?'trang 12–13 (tầng 9)':'trang 14–15 (tầng 10)',`OM SOLAVITA SG 11.14 · tầng ${n} · phòng khách sạn`,data,
   ['Phòng A 46 m² + 7.2 m² ban công: 2 giường đơn, bàn Nhật, buồng tắm đứng','Phòng B 68 m² + 9.6 m² ban công: giường đôi 1.88 m, tivi treo, góc kính cong','Phòng D 42 m² và phòng C 52 m² như tầng 4'],f9Zones,'floor9')],
 themes:THEMES,starts:[{name:'Linh',role:'Buồng phòng',position:[4.2,8.6],yaw:Math.PI},{name:'Minh',role:'Buồng phòng',position:[9.2,10.3],yaw:0}],
 tray:[which==='f4'?6.0:6.3,.77,which==='f4'?8.85:3.4],shift:false,stoneWalls:wallsIn(data,BATHS[which]),
 fills:[[7,6],[12.4,6],[18,7.5],[5.4,14.6],[12,14.6],[9,10.3]],serviceLights:[[9.4,5],[15,4.6],[3.1,14.4],[8.7,15.5]],
 decor:{...hotelDecor(data,which),...(n===4?{decks:[{poly:[[4.62,.32],[13.6,.38],[13.62,1.5],[21.2,1.62],[21.1,2.98],[13.6,2.86],[4.62,2.8]] as P2[],kind:'terrazzo' as FinishKind}]}:{})},
};};

/* ---------- floor 11: penthouse ---------- */
const f11Zones=zoned([
 {id:'living',name:'Phòng khách',rect:[9.4,2.9,15.6,8.6],view:[11.8,6]},{id:'kitchen',name:'Phòng bếp',rect:[15.6,2.9,21.1,6.6],view:[17.6,5.4]},
 {id:'dining',name:'Bàn ăn',rect:[15.6,6.6,21.1,11.8],view:[18.4,8.4]},{id:'bedroom',name:'Phòng ngủ chính',rect:[5.4,8.6,9.4,14],view:[6.2,12.6]},
 {id:'dressing',name:'Phòng thay đồ & tắm',rect:[4.6,2.9,9.4,7]},{id:'reading',name:'Khu đọc sách',rect:[9.4,10.8,15.4,14],view:[12,13.2]},
 {id:'garden',name:'Sân vườn',rect:[-.2,14,15.6,18.6]},...core('f11'),
],'Sảnh penthouse');
const pentDecor=(data:Raw):FloorDecor=>({base:'walnut',finishes:[
 {id:'living',kind:'carpet',border:true,poly:rect(10.4,4.6,13.2,7.6)},{id:'bath',kind:'portoro',poly:rect(4.7,2.95,9.3,6.9)},{id:'kitchen',kind:'marble',poly:rect(15.7,3.05,21,6.55)},
 ],trays:[{shape:'rect',x:11.8,y:5.9,w:3.6,d:3.2},{shape:'rect',x:18.4,y:9.95,w:3.2,d:1.6},...bedTrays(data)],paintings:[{id:'living',art:'pine_gold',x:9.45,y:6,rot:91.4,w:1.6,h:1.1,cy:1.7}],cladding:[],
 plants:[{kind:'pachira',x:14.8,y:8.3,scale:1},{kind:'potted',x:9.9,y:3.4,scale:.9},...trees(penthouse)],pendants:[[18.4,9.95],[17.6,9.95],[19.2,9.95]],rugs:bedRugs(data),curtains:curtained(data),
 decks:[{poly:[[0,13.95],[13.3,13.95],[14.3,13.5],[15.0,12.7],[15.4,11.75],[15.45,13.2],[15.1,14.9],[14.4,16.4],[13.4,17.6],[12.5,18.3],[0,18.3]],kind:'plank'}]});
const pent=dress(penthouse);
export const FLOOR11:FloorDef={
 id:'f11',number:11,name:'Tầng 11',purpose:'Penthouse · Sân vườn',accent:'#b08d57',storey:3.6,
 versions:[version('f11-v11.14','trang 16 (mặt bằng tầng 11)','OM SOLAVITA SG 11.14 · tầng 11 · penthouse',pent,
  ['Phòng khách với 2 sofa, bàn trà, tủ sách + tủ TT','Phòng bếp: tủ bếp, đảo bếp / bàn bar 3 ghế; bàn ăn 8 chỗ','Phòng ngủ chính giường 1.88 × 2.05 m, tủ áo, phòng thay đồ và bàn trang điểm','Khu đọc sách cạnh tủ bể thủy sinh, cửa 2 cánh lùa ra sân vườn','Sân vườn phía nam: cây bóng mát, bồn cây bụi'],
  f11Zones,'floor11')],
 themes:THEMES,starts:[{name:'Linh',role:'Quản gia',position:[17.2,8.2],yaw:0},{name:'Minh',role:'Đầu bếp riêng',position:[17.4,5.2],yaw:Math.PI/2}],
 tray:[18.35,.97,4.35],shift:false,stoneWalls:wallsIn(pent,[[4.7,2.95,7.4,4.45]]),
 fills:[[11.8,6],[18.2,5],[18.4,9.6],[7.2,11],[12,12.6]],serviceLights:[[6.8,4.8],[3.6,13]],decor:pentDecor(pent),
};

/* ---------- floor 12: meeting rooms ---------- */
const f12Zones=zoned([
 {id:'meet-42',name:'P. họp 42.6 m²',rect:[9.3,2.9,13.7,11.6],view:[11,10.4]},{id:'meet-58',name:'P. họp 58 m²',rect:[13.7,2.9,21.1,11.8],view:[17.4,10.6]},
 {id:'lobby',name:'Sảnh tầng 20 m²',rect:[5.4,6.3,9.3,11.5],view:[7.4,9.4]},{id:'lift-lobby',name:'Sảnh thang 12 m²',rect:[3,2.9,5.4,11.5]},{id:'entry',name:'Sảnh đón',rect:[2.2,11.5,15.4,14]},
 ...core('f12'),
],'Sảnh tầng');
export const FLOOR12:FloorDef={
 id:'f12',number:12,name:'Tầng 12',purpose:'Phòng họp 42.6 m² · 58 m²',accent:'#7b6db0',storey:3.6,
 versions:[version('f12-v11.14','trang 17 (mặt bằng tầng 12)','OM SOLAVITA SG 11.14 · tầng 12 · phòng họp',meeting,
  ['P. họp 42.6 m²: bàn 1.3 × 4.4 m, 10 ghế','P. họp 58 m²: bàn 1.0 × 4.4 m, 14 ghế','Sảnh tầng 20 m², sảnh thang 12 m², bàn console, quầy đón khách','Cửa 2 cánh vào từng phòng họp'],
  f12Zones,'floor12')],
 themes:THEMES,starts:[{name:'Linh',role:'Lễ tân hội nghị',position:[7.0,13.4],yaw:Math.PI},{name:'Minh',role:'Kỹ thuật âm thanh',position:[11,10.6],yaw:Math.PI}],
 tray:[10.85,.77,7.1],shift:false,stoneWalls:[],
 fills:[[10.9,7.1],[17.4,7.3],[7.4,9],[8,12.9]],serviceLights:[[8.6,4.6]],
 decor:{base:'marble',finishes:[{id:'m42',kind:'carpet',border:true,poly:rect(9.4,3,13.6,11.5)},{id:'m58',kind:'carpet',border:true,poly:[[13.75,3.0],[21.0,3.05],[20.95,9.6],[20.4,10.9],[19.4,11.7],[13.75,11.6]]}],
  trays:[{shape:'rect',x:10.85,y:7.1,w:2.4,d:5.4},{shape:'rect',x:17.35,y:7.3,w:2.2,d:5.4}],paintings:[{id:'lobby',art:'landscape',x:7.4,y:6.42,rot:1.4,w:2.2,h:1.2,cy:1.6}],cladding:[],
  plants:[{kind:'pachira',x:5.9,y:10.9,scale:1},{kind:'potted',x:13.2,y:3.5,scale:.9}],pendants:[],rugs:[],curtains:curtained(meeting)},
};

/* ---------- roof garden ---------- */
const roofZones=zoned([
 {id:'deck',name:'Sàn gỗ nâng +200',rect:[6,3.8,13.5,11.6],view:[11,9.6]},{id:'garden',name:'Vườn đá mài',rect:[15,3,21.1,11.9],view:[17.4,9.6]},
 {id:'trees',name:'Hàng cây phía nam',rect:[5,11.6,15.5,14]},...core('roof'),
],'Sân thượng');
export const ROOF:FloorDef={
 id:'roof',number:13,tag:'R',name:'Sân thượng',purpose:'Vườn mái · Sàn gỗ nâng',accent:'#6e9b5a',storey:3.6,
 versions:[version('roof-v11.14','trang 18 (mặt bằng mái)','OM SOLAVITA SG 11.14 · sân thượng',roof,
  ['Sàn gỗ nâng cốt +200 (7.55 × 7.55 m) với chòi nghỉ, bàn dài và cửa xếp gọn','Vườn phía đông: tấm bê tông mài, 3 chậu cây tròn, cây bóng mát','Hàng cây phía nam, bồn cây dọc lan can bắc','Lan can kính bao quanh mái'],
  roofZones,'floor-roof')],
 themes:THEMES,starts:[{name:'Linh',role:'Phục vụ',position:[5.2,8.8],yaw:Math.PI/2},{name:'Minh',role:'Phục vụ',position:[14.5,8],yaw:-Math.PI/2}],
 tray:[7.15,.77,7.95],shift:false,stoneWalls:[],
 fills:[[9.8,7.6],[17.6,7.4]],serviceLights:[[4.2,13]],
 decor:{base:'terrazzo',open:true,finishes:[
  {id:'deck',kind:'plank',border:true,poly:rect(6.05,3.85,13.5,11.55)},
  {id:'pad-n',kind:'marble',poly:rect(15.9,3.9,18.3,4.5)},{id:'pad-e',kind:'marble',poly:rect(18.95,4.3,19.65,10.4)},{id:'pad-s',kind:'marble',poly:rect(15.6,9.8,18.1,10.5)},
 ],trays:[],paintings:[],cladding:[],plants:trees(roof),pendants:[],rugs:[],curtains:[]},
};

export const HOTEL_FLOORS:FloorDef[]=[
 hotelDef(4,'#c0844a','f4'),hotelDef(5,'#c99a52','f4'),hotelDef(6,'#b9a35c','f4'),hotelDef(7,'#9fa660','f4'),hotelDef(8,'#86a465','f4'),
 hotelDef(9,'#5f9d86','f9'),hotelDef(10,'#4f8fa3','f9'),
];
