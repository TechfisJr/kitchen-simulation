import source from './floor3.json';

export interface PlanItem {
  id: string; catalogKey: string; name: string;
  x: number; y: number; w: number; d: number; h: number; rot: number;
  fixed: boolean; elevation?: number;
  /** Rendering variant within a catalog type: 'half_round' console, 'built_in' wall cabinet, 'movable' partition. */
  style?: string;
  mep: Record<string, unknown>;
}
export interface FloorPlan {
  id: string; name: string; scale: number;
  room: { width: number; depth: number; height: number; walls: [number, number][]; doors: unknown[] };
  items: PlanItem[];
  flows: { id: string; type: string; name: string; points: [number, number][] }[];
}

const original = source as unknown as FloorPlan;

/**
 * Space expansion ("giãn không gian").
 * The drawing's topology is kept: every station keeps its order, size and neighbours,
 * and the service flows keep their shape. Only aisles get wider, by inserting a strip of
 * floor along lines that cross no equipment (checked against the source JSON):
 *  - y=2.36  BOH aisle between the back wall line and the north prep island  (+0.35 m)
 *  - y=4.33  FOH aisle between the south prep island and the hot line        (+0.60 m)
 *  - x=14.3  dining room, east of the kitchen/beverage block                   (+0.50 m)
 * Partition walls that cross a strip are lengthened; other crossing items stay centred.
 */
const readStore=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const writeStore=(key:string,value:string|null)=>{try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{/* storage unavailable */}};

/** 'drawing' = exact dimensions of the CAD drawing (use for measurement); 'expanded' = widened aisles (presentation). */
export type SpaceMode='drawing'|'expanded';
export const SPACE_MODE_KEY='solavita.space.mode';
// True drawing dimensions by default; the widened aisles are an opt-in presentation mode.
export const SPACE_MODE:SpaceMode=readStore(SPACE_MODE_KEY)==='expanded'?'expanded':'drawing';
const STRIPS={x:[{at:14.3,add:.5}],y:[{at:2.36,add:.35},{at:4.33,add:.6}]};
export const EXPANSION:{x:{at:number;add:number}[];y:{at:number;add:number}[]}=SPACE_MODE==='expanded'?STRIPS:{x:[],y:[]};

/* ---------- Layout variants ----------
 * A variant moves/rotates equipment. Moves are stored in drawing coordinates so a variant
 * works in both space modes. Navigation is built once at load, so switching reloads the page. */
export interface LayoutMove{x:number;y:number;rot:number}
export interface LayoutVariant{id:string;name:string;moves:Record<string,LayoutMove>;created:string}
export const VARIANTS_KEY='solavita.layout.variants',ACTIVE_VARIANT_KEY='solavita.layout.active';
export function loadVariants():LayoutVariant[]{try{const list=JSON.parse(readStore(VARIANTS_KEY)||'[]');return Array.isArray(list)?list.filter(v=>v&&typeof v.id==='string'&&v.moves&&typeof v.moves==='object'):[];}catch{return [];}}
export function saveVariants(list:LayoutVariant[]){writeStore(VARIANTS_KEY,JSON.stringify(list));}
export const ACTIVE_VARIANT:LayoutVariant|null=loadVariants().find(v=>v.id===readStore(ACTIVE_VARIANT_KEY))||null;
function hash(text:string){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
/** Identifies the geometry in use; persisted world state is keyed by it so positions never go stale. */
export const LAYOUT_SIGNATURE=`${SPACE_MODE}:${ACTIVE_VARIANT?ACTIVE_VARIANT.id+'-'+hash(JSON.stringify(ACTIVE_VARIANT.moves)):'base'}`;
export const LAYOUT_LABEL=`${ACTIVE_VARIANT?ACTIVE_VARIANT.name:'Bản vẽ gốc'} · ${SPACE_MODE==='drawing'?'kích thước bản vẽ':'đã giãn lối đi'}`;
export function setSpaceMode(mode:SpaceMode){writeStore(SPACE_MODE_KEY,mode);location.reload();}
export function activateVariant(id:string|null){writeStore(ACTIVE_VARIANT_KEY,id);location.reload();}
const shift=(bands:readonly {at:number;add:number}[],v:number)=>{let r=v;for(const b of bands)if(v>b.at)r+=b.add;return r;};
export const wx=(x:number)=>shift(EXPANSION.x,x);
export const wy=(y:number)=>shift(EXPANSION.y,y);
/** Source (drawing) coordinate → expanded world coordinate. */
export const expand=(x:number,y:number):[number,number]=>[wx(x),wy(y)];
const unshift=(bands:readonly {at:number;add:number}[],v:number)=>{let r=v;for(const b of [...bands].reverse()){if(r>b.at+b.add)r-=b.add;else if(r>b.at)r=b.at;}return r;};
/** Expanded world coordinate → source (drawing) coordinate. Points inside an inserted strip map onto its line. */
export const contract=(x:number,y:number):[number,number]=>[unshift(EXPANSION.x,x),unshift(EXPANSION.y,y)];
/** Same as expand, for [x,height,y] content positions. */
export const expand3=(p:[number,number,number]):[number,number,number]=>[wx(p[0]),p[1],wy(p[2])];

function expandItem(it:PlanItem):PlanItem{
  const a=it.rot*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  const hx=(c*it.w+s*it.d)/2,hy=(s*it.w+c*it.d)/2;
  const x0=wx(it.x-hx),x1=wx(it.x+hx),y0=wy(it.y-hy),y1=wy(it.y+hy);
  const out={...it,x:(x0+x1)/2,y:(y0+y1)/2};
  if(it.catalogKey==='partition_wall'){
    // Lengthen axis-aligned walls so they still close against their neighbours.
    if(c>.99)out.w=it.w+(x1-x0)-2*hx;
    else if(s>.99)out.w=it.w+(y1-y0)-2*hy;
  }
  return out;
}

// Page 2 marks a central flower table with diameter 0.95 m; absent in the input JSON.
// Centre is calibrated approximately from the drawing. Height is a presentation assumption.
export const pdfAdditions:PlanItem[]=[{id:'pdf_flower_table',catalogKey:'round_decor_table',name:'Bàn hoa trang trí Ø0.95 m · PDF trang 2',x:8.6,y:8.05,w:.95,d:.95,h:.8,rot:0,fixed:true,mep:{source:'PDF page 2',positionAccuracy:'approximate',heightAssumed:true}}];
const walls=original.room.walls.map(([x,y])=>expand(x,y));
const moved=(it:PlanItem):PlanItem=>{const m=ACTIVE_VARIANT?.moves[it.id];return m?{...it,x:m.x,y:m.y,rot:m.rot}:it;};
/** Unmodified drawing items (drawing coordinates), used by the layout editor. */
export const sourceItems:PlanItem[]=[...original.items];
export const plan:FloorPlan={
  ...original,
  room:{...original.room,walls,width:Math.max(...walls.map(p=>p[0])),depth:Math.max(...walls.map(p=>p[1]))},
  items:[...original.items,...pdfAdditions].map(moved).map(expandItem),
  flows:original.flows.map(f=>({...f,points:f.points.map(([x,y])=>expand(x,y))})),
};
export const SLICE = { minX: 0, maxX: plan.room.width, minY: 0, maxY: plan.room.depth } as const;
const zone=(id:string,name:string,point:[number,number],view:[number,number])=>({id,name,point:expand(...point),view:expand(...view)});
export const zones = [
  zone('restaurant','Nhà hàng',[18.4,7.3],[16.7,6.8]),
  zone('lobby','Sảnh đón khách',[4.2,7.8],[3.7,7.2]),
  zone('open-kitchen','Bếp mở',[9.1,4.45],[9.3,4.4]),
  zone('back-kitchen','Bếp trong',[8.6,1.75],[8.5,1.6]),
  zone('beverage','Quầy đồ uống',[12.5,2.65],[12.7,2.5]),
  zone('vip22','Phòng riêng 22 m²',[5.6,13],[6.6,14.7]),
  zone('vip23','Phòng riêng 23 m²',[10.9,14.1],[9.8,14.8]),
  zone('south','Nhà hàng phía Nam',[12.2,14.4],[13.4,14.5]),
  zone('washroom','Khu vệ sinh',[4.6,12.9],[3.7,14.3]),
];
/** Zone name at a world point (thresholds are expressed in drawing coordinates). */
export function zoneAt(wxPos:number,wyPos:number):string {
  const [x,y]=contract(wxPos,wyPos);
  if(x<5.8)return y>11?'Khu vệ sinh & thang bộ':'Sảnh đón khách';
  if(y<3.4&&x<12)return 'Bếp trong';
  if(y<5.9&&x<11.8)return 'Bếp mở';
  if(y<3.5&&x<14)return 'Quầy đồ uống';
  if(y>11.5&&x<8.2)return 'Phòng riêng 22 m²';
  if(y>11.5&&x<11.6)return 'Phòng riêng 23 m²';
  return 'Nhà hàng';
}
export function localPoint(it:PlanItem,x:number,z:number):[number,number]{
  const a=it.rot*Math.PI/180;return [it.x+x*Math.cos(a)-z*Math.sin(a),it.y+x*Math.sin(a)+z*Math.cos(a)];
}
export function chairPositions(it:PlanItem):[number,number][]{
  return [-1,1].map(side=>localPoint(it,0,side*(it.d/2+.28)));
}

/** CAD x/y maps to Three x/z. Heights use Three y. Positive CAD rotation maps to -Y. */
export function toWorld(x: number, y: number, elevation = 0): [number, number, number] {
  return [x, elevation, y];
}
export function toWorldRotation(degrees: number): number { return -degrees * Math.PI / 180; }
export function insideSlice(item: PlanItem): boolean {
  const a = item.rot * Math.PI / 180;
  const hx = (Math.abs(Math.cos(a))*item.w + Math.abs(Math.sin(a))*item.d)/2;
  const hy = (Math.abs(Math.sin(a))*item.w + Math.abs(Math.cos(a))*item.d)/2;
  return item.x+hx >= SLICE.minX && item.x-hx <= SLICE.maxX
    && item.y+hy >= SLICE.minY && item.y-hy <= SLICE.maxY;
}
export const sliceItems = plan.items.filter(insideSlice);

export function validatePlan() {
  const ids = new Set<string>();
  const errors: string[] = [];
  for (const item of plan.items) {
    if (ids.has(item.id)) errors.push(`Duplicate ID: ${item.id}`);
    ids.add(item.id);
    if (![item.x,item.y,item.w,item.d,item.h,item.rot].every(Number.isFinite)) errors.push(`Invalid transform: ${item.id}`);
    if (item.x < 0 || item.x > plan.room.width || item.y < 0 || item.y > plan.room.depth) errors.push(`Outside nominal bounds: ${item.id}`);
  }
  return { sourceCount: original.items.length, pdfAddedCount:pdfAdditions.length, mappedCount: ids.size, sliceCount: sliceItems.length, errors };
}

// WC vestibule opens away from its narrow internal approach; presentation assumption.
export const doorSwing = (it:PlanItem) => it.id==='door_wc_vest' ? -1 : 1;
