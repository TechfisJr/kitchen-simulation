import {VERSION,VERSIONS,PLAN_VERSION_KEY,type PlanVersion} from './versions';
export {VERSION,VERSIONS,type PlanVersion};
import {REALISTIC} from './themes';
import {realisticItems,realisticWalls} from './realistic';
import {IS_RESTAURANT} from './building';

export interface PlanItem {
  id: string; catalogKey: string; name: string;
  x: number; y: number; w: number; d: number; h: number; rot: number;
  fixed: boolean; elevation?: number;
  /** Rendering variant within a catalog type: 'half_round' console, 'built_in' wall cabinet, 'movable' partition. */
  style?: string;
  /** Explicit seats around a table, in table-local metres (x along w, y towards the front). kind 'sofa' = no loose chair. */
  seats?: {x:number;y:number;kind?:string}[];
  /** Shape parameters for special furniture (e.g. curved booth arc). */
  params?: Record<string, unknown>;
  mep: Record<string, unknown>;
}
export interface FloorPlan {
  id: string; name: string; scale: number;
  room: { width: number; depth: number; height: number; walls: [number, number][]; doors: unknown[]; /** Kind of the outline edge that starts at walls[i] (floors drawn by FloorShell). */ edges?: string[] };
  items: PlanItem[];
  flows: { id: string; type: string; name: string; points: [number, number][] }[];
}

const source = VERSION.data as unknown as FloorPlan;
// Realistic themes use the drawing-corrected floor (realistic.ts); the original theme uses the JSON as is.
// The corrections are those of floor 3; other floors are digitised at their final geometry.
const original:FloorPlan = REALISTIC&&IS_RESTAURANT ? {...source,items:realisticItems(source.items),room:{...source.room,walls:realisticWalls(source.room.walls)}} : source;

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
// Widened aisles exist only for revisions whose strips were checked against their drawing.
export const EXPANSION_AVAILABLE=!!VERSION.strips;
export const SPACE_MODE:SpaceMode=EXPANSION_AVAILABLE&&readStore(SPACE_MODE_KEY)==='expanded'?'expanded':'drawing';
export const EXPANSION:{x:{at:number;add:number}[];y:{at:number;add:number}[]}=SPACE_MODE==='expanded'&&VERSION.strips?VERSION.strips:{x:[],y:[]};

/* ---------- Layout variants ----------
 * A variant moves/rotates equipment. Moves are stored in drawing coordinates so a variant
 * works in both space modes. Navigation is built once at load, so switching reloads the page. */
export interface LayoutMove{x:number;y:number;rot:number}
export interface LayoutVariant{id:string;name:string;moves:Record<string,LayoutMove>;created:string;
 /** Drawing revision the moves apply to (variants made before revisions existed belong to v10.14). */
 version?:string}
export const VARIANTS_KEY='solavita.layout.variants',ACTIVE_VARIANT_KEY='solavita.layout.active';
function loadAllVariants():LayoutVariant[]{try{const list=JSON.parse(readStore(VARIANTS_KEY)||'[]');return Array.isArray(list)?list.filter(v=>v&&typeof v.id==='string'&&v.moves&&typeof v.moves==='object'):[];}catch{return [];}}
/** Variants of the revision in use. */
export function loadVariants():LayoutVariant[]{return loadAllVariants().filter(v=>(v.version||'v10.14')===VERSION.id);}
/** Saves this revision's variants, keeping other revisions' variants untouched. */
export function saveVariants(list:LayoutVariant[]){writeStore(VARIANTS_KEY,JSON.stringify([...loadAllVariants().filter(v=>(v.version||'v10.14')!==VERSION.id),...list.map(v=>({...v,version:VERSION.id}))]));}
export const ACTIVE_VARIANT:LayoutVariant|null=loadVariants().find(v=>v.id===readStore(ACTIVE_VARIANT_KEY))||null;
function hash(text:string){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
/** Identifies the geometry in use; persisted world state is keyed by it so positions never go stale. */
export const LAYOUT_SIGNATURE=`${VERSION.id}:${SPACE_MODE}:${ACTIVE_VARIANT?ACTIVE_VARIANT.id+'-'+hash(JSON.stringify(ACTIVE_VARIANT.moves)):'base'}${REALISTIC?':real3':''}`;
export const LAYOUT_LABEL=`${VERSION.short}${REALISTIC?' · bản thực tế':''} · ${ACTIVE_VARIANT?ACTIVE_VARIANT.name:'bố trí gốc'} · ${SPACE_MODE==='drawing'?'kích thước bản vẽ':'đã giãn lối đi'}`;
export function setSpaceMode(mode:SpaceMode){writeStore(SPACE_MODE_KEY,mode);location.reload();}
export function activateVariant(id:string|null){writeStore(ACTIVE_VARIANT_KEY,id);location.reload();}
/** Switch drawing revision. Layout variants belong to one revision, so the active one is cleared. */
export function setPlanVersion(id:string){if(id===VERSION.id)return;writeStore(PLAN_VERSION_KEY,id);writeStore(ACTIVE_VARIANT_KEY,null);location.reload();}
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

// Items read from the PDF that are not in the JSON (per revision, see versions.ts).
export const pdfAdditions:PlanItem[]=VERSION.extras;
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
export const zones = VERSION.zones.map(z=>zone(z.id,z.name,z.point,z.view));
/** Zone name at a world point (thresholds are expressed in drawing coordinates, per revision). */
export function zoneAt(wxPos:number,wyPos:number):string {
  const [x,y]=contract(wxPos,wyPos);
  return VERSION.zoneAt(x,y);
}
export function localPoint(it:PlanItem,x:number,z:number):[number,number]{
  const a=it.rot*Math.PI/180;return [it.x+x*Math.cos(a)-z*Math.sin(a),it.y+x*Math.sin(a)+z*Math.cos(a)];
}
/** Every seat around a table (world points). Default: one chair on each long side. */
export function chairPositions(it:PlanItem):[number,number][]{
  if(it.seats?.length)return it.seats.map(p=>localPoint(it,p.x,p.y));
  return [-1,1].map(side=>localPoint(it,0,side*(it.d/2+.28)));
}
/** Seats that get a loose, movable chair (sofa and booth places do not). */
export function looseChairs(it:PlanItem):{point:[number,number];n:number}[]{
  const kinds=it.seats?.length?it.seats.map(p=>p.kind||'chair'):['chair','chair'];
  return chairPositions(it).map((point,n)=>({point,n})).filter(c=>kinds[c.n]==='chair');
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

// These open away from their narrow internal approach (presentation assumption): the WC vestibule of
// floor 3, and the goods-lift vestibule of floor 1, whose leaf would otherwise block fire stair 1.
export const doorSwing = (it:PlanItem) => it.id==='door_wc_vest' ? -1 : 1;
