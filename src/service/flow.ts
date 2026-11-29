import {clearAt,BODY_RADIUS,type Point} from '../game/navigation';
import {plan} from '../data/layout';

/* =====================================================================
 * Crowd navigation for the shift simulation.
 * - Two baked occupancy grids (10 cm): `plan` at body radius for routing,
 *   `move` at a slightly smaller radius so steps tolerate grid quantisation.
 * - One Dijkstra flow field per destination, cached and shared by every
 *   agent heading there. Paths are string-pulled with grid line-of-sight.
 * - Steering mirrors the explore-mode locomotion (look-ahead, accel/brake,
 *   turn-rate limit) but every collision test is an array lookup.
 * ===================================================================== */

export const CELL=.1;
const W=Math.ceil(plan.room.width/CELL),H=Math.ceil(plan.room.depth/CELL);
const MOVE_RADIUS=BODY_RADIUS-.025;
let planGrid=new Uint8Array(0),moveGrid=new Uint8Array(0);
const fields=new Map<string,Float32Array>();
let built=false;

const cellOf=(x:number,y:number)=>{const cx=Math.floor(x/CELL),cy=Math.floor(y/CELL);return cx<0||cy<0||cx>=W||cy>=H?-1:cy*W+cx;};
const centre=(id:number):Point=>[(id%W+.5)*CELL,(Math.floor(id/W)+.5)*CELL];

export function buildGrids(){
 planGrid=new Uint8Array(W*H);moveGrid=new Uint8Array(W*H);
 for(let id=0;id<W*H;id++){const [x,y]=centre(id);if(clearAt(x,y,MOVE_RADIUS)){moveGrid[id]=1;planGrid[id]=clearAt(x,y,BODY_RADIUS)?1:0;}}
 fields.clear();built=true;
}
/** Re-bake cells around a changed obstacle (e.g. a spill) and drop cached fields. */
export function refreshArea(x:number,y:number,radius:number){
 if(!built)return;const r=radius+BODY_RADIUS+CELL;
 for(let cy=Math.max(0,Math.floor((y-r)/CELL));cy<=Math.min(H-1,Math.floor((y+r)/CELL));cy++)
  for(let cx=Math.max(0,Math.floor((x-r)/CELL));cx<=Math.min(W-1,Math.floor((x+r)/CELL));cx++){
   const id=cy*W+cx,[px,py]=centre(id);const m=clearAt(px,py,MOVE_RADIUS);moveGrid[id]=m?1:0;planGrid[id]=m&&clearAt(px,py,BODY_RADIUS)?1:0;}
 fields.clear();
}
export const walkable=(x:number,y:number)=>{const id=cellOf(x,y);return id>=0&&planGrid[id]===1;};
const movable=(x:number,y:number)=>{const id=cellOf(x,y);return id>=0&&moveGrid[id]===1;};
function lineClear(a:Point,b:Point,grid:'plan'|'move'){
 const test=grid==='plan'?walkable:movable;const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.04));
 for(let i=1;i<=n;i++)if(!test(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;return true;
}
/** Nearest routable point (searches outward in rings). */
export function snap(p:Point):Point|null{
 if(walkable(...p))return p;
 for(let r=1;r<=8;r++)for(let dx=-r;dx<=r;dx++)for(const dy of [-r,r]){for(const [ax,ay] of [[dx,dy],[dy,dx]]){const q:Point=[p[0]+ax*CELL,p[1]+ay*CELL];if(walkable(...q))return q;}}
 return null;
}

/* ---------- Dijkstra flow field ---------- */
const NB:[number,number,number][]=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
let heapIds=new Int32Array(1024),heapCost=new Float32Array(1024);
function field(goal:Point):Float32Array|null{
 const g=snap(goal);if(!g)return null;const gid=cellOf(...g);const key=String(gid);
 const cached=fields.get(key);if(cached)return cached;
 const d=new Float32Array(W*H).fill(Infinity);d[gid]=0;let size=0;
 const push=(id:number,c:number)=>{if(size>=heapIds.length){const ni=new Int32Array(size*2),nc=new Float32Array(size*2);ni.set(heapIds);nc.set(heapCost);heapIds=ni;heapCost=nc;}let i=size++;while(i){const p=(i-1)>>1;if(heapCost[p]<=c)break;heapIds[i]=heapIds[p];heapCost[i]=heapCost[p];i=p;}heapIds[i]=id;heapCost[i]=c;};
 const pop=()=>{const id=heapIds[0],c=heapCost[0];const lid=heapIds[--size],lc=heapCost[size];let i=0;while(i*2+1<size){let ch=i*2+1;if(ch+1<size&&heapCost[ch+1]<heapCost[ch])ch++;if(lc<=heapCost[ch])break;heapIds[i]=heapIds[ch];heapCost[i]=heapCost[ch];i=ch;}if(size){heapIds[i]=lid;heapCost[i]=lc;}return [id,c] as const;};
 push(gid,0);
 while(size){const [id,c]=pop();if(c>d[id])continue;const x=id%W,y=(id-x)/W;
  for(const [dx,dy,w] of NB){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const ni=ny*W+nx;if(!planGrid[ni])continue;if(dx&&dy&&(!planGrid[y*W+nx]||!planGrid[ny*W+x]))continue;const nc=c+w;if(nc<d[ni]){d[ni]=nc;push(ni,nc);}}}
 if(fields.size>160)fields.delete(fields.keys().next().value!);
 fields.set(key,d);return d;
}
/** Smooth path from `from` to `to`; empty when unreachable. */
export function route(from:Point,to:Point):Point[]{
 const start=snap(from),goal=snap(to);if(!start||!goal)return [];
 if(lineClear(start,goal,'plan'))return start===from?[goal]:[start,goal];
 const d=field(goal);if(!d)return [];let id=cellOf(...start);if(!(d[id]<Infinity))return [];
 const raw:Point[]=[start];let guard=0;
 while(d[id]>0&&guard++<4000){const x=id%W,y=(id-x)/W;let best=id,bc=d[id];
  for(const [dx,dy] of NB){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const ni=ny*W+nx;if(d[ni]<bc&&!(dx&&dy&&(!planGrid[y*W+nx]||!planGrid[ny*W+x]))){bc=d[ni];best=ni;}}
  if(best===id)break;id=best;raw.push(centre(id));}
 raw.push(goal);
 const out:Point[]=[];let anchor=start,i=0;
 while(i<raw.length-1){let far=i+1;for(let j=raw.length-1;j>i+1;j--)if(lineClear(anchor,raw[j],'plan')){far=j;break;}out.push(raw[far]);anchor=raw[far];i=far;}
 if(start!==from)out.unshift(start);
 return out;
}

/* ---------- steering ---------- */
export interface Mover{pos:Point;yaw:number;speed:number;gait:number;path:Point[];pace:number;hurry?:boolean}
const WALK=1.45,ACCEL=3.4,DECEL=4.2,TURN=6.5,LOOK=.6,PERSONAL=.44;
const angleDelta=(a:number,b:number)=>((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function pointAlong(from:Point,path:Point[],d:number):Point{let prev=from,left=d;for(const p of path){const l=dist(prev,p);if(l>=left&&l>1e-6){const t=left/l;return [prev[0]+(p[0]-prev[0])*t,prev[1]+(p[1]-prev[1])*t];}left-=l;prev=p;}return path[path.length-1];}
function remaining(from:Point,path:Point[]){let s=0,prev=from;for(const p of path){s+=dist(prev,p);prev=p;}return s;}
const peopleClear=(p:Point,others:Point[],from:Point)=>others.every(o=>dist(p,o)>=PERSONAL||dist(p,o)>dist(from,o));
/** One steering step. Returns false when blocked (by people or geometry). */
export function steer(m:Mover,dt:number,others:Point[]):boolean{
 const pos=m.pos;let path=m.path;if(!path.length)return true;
 while(path.length>1&&dist(pos,path[0])<LOOK&&lineClear(pos,path[1],'move'))path=path.slice(1);
 const left=remaining(pos,path);
 // Standing inside a freshly blocked area (e.g. a spill at one's feet): geometry checks are waived so the agent can step out.
 const trapped=!movable(pos[0],pos[1]);
 for(const ahead of [LOOK,LOOK*.6,LOOK*.3,0]){
  const target=ahead?pointAlong(pos,path,ahead):path[0];
  if(ahead&&!trapped&&!lineClear(pos,target,'move'))continue;
  const dx=target[0]-pos[0],dz=target[1]-pos[1],d=Math.hypot(dx,dz);
  const turn=angleDelta(m.yaw,d>1e-4?Math.atan2(dx,dz):m.yaw);
  const yaw=m.yaw+Math.max(-TURN*dt,Math.min(TURN*dt,turn));
  const align=Math.max(.18,Math.cos(Math.min(Math.abs(turn),Math.PI/2)));
  const wanted=Math.min(WALK*m.pace*(m.hurry?1.25:1)*align,Math.sqrt(2*DECEL*left)+.12);
  const speed=m.speed<wanted?Math.min(wanted,m.speed+ACCEL*dt):Math.max(wanted,m.speed-DECEL*dt);
  const step=Math.min(d,Math.max(.05,speed)*dt);
  const tryStep=(nx:number,nz:number,f:number)=>{const next:Point=[nx,nz];if(!trapped&&(!movable(nx,nz)||!lineClear(pos,next,'move')))return false;if(!peopleClear(next,others,pos))return false;
   m.gait+=dist(pos,next);m.pos=next;m.yaw=yaw;m.speed=speed*f;
   // Final point must be met closely (work spot); intermediate corners only roughly, so sliding never orbits them.
   if(path.length===1&&dist(next,path[0])<.03)path=[];else if(path.length>1&&dist(next,path[0])<.1)path=path.slice(1);
   if(!path.length){m.speed=0;}m.path=path;return true;};
  if(d>1e-6&&tryStep(pos[0]+dx/d*step,pos[1]+dz/d*step,1))return true;
  if(d<=1e-6){m.path=path.slice(1);return true;}
  if(ahead)continue;
  // Slide along obstacles / around people.
  for(const deflect of [.35,-.35,.7,-.7,1.1,-1.1,1.5,-1.5]){const a=Math.atan2(dx,dz)+deflect,s=step*Math.max(.35,Math.cos(deflect));if(tryStep(pos[0]+Math.sin(a)*s,pos[1]+Math.cos(a)*s,.75))return true;}
 }
 m.speed=0;return false;
}
/** True when `to` can be routed to from `from` on the current grid. */
export function reachable(from:Point,to:Point){const a=snap(from),b=snap(to);if(!a||!b)return false;const d=field(b);return !!d&&d[cellOf(...a)]<Infinity;}
/** Remaining length along a path. */
export function pathLength(from:Point,path:Point[]){return remaining(from,path);}
export const gridInfo=()=>({w:W,h:H,cell:CELL,walkable:planGrid.reduce((a,b)=>a+b,0),fields:fields.size});
