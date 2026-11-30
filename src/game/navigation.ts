import { plan, doorSwing, type PlanItem } from '../data/layout';
export type Point = [number,number];
export const BODY_RADIUS=.22, CELL=.1;
const W=Math.ceil(plan.room.width/CELL), H=Math.ceil(plan.room.depth/CELL);
type Obstacle={x:number;y:number;w:number;d:number;a:number;id:string;h:number};
// Curved booths are an arc around their table: the bounding box would wall the table in.
const ignored=new Set(['floor_drain','heating_lamp_ceiling','exhaust_hood','door_single','door_double','dining_table_2','curved_booth']);
const staticItems:Obstacle[]=plan.items.filter(i=>!ignored.has(i.catalogKey)&&(i.elevation||0)<1.5).map(i=>({x:i.x,y:i.y,w:i.w,d:i.d,a:i.rot*Math.PI/180,id:i.id,h:i.h}));
const buckets=new Map<string,Obstacle[]>();
for(const o of staticItems){const r=Math.hypot(o.w,o.d)/2+.5;for(let x=Math.floor(o.x-r);x<=Math.floor(o.x+r);x++)for(let y=Math.floor(o.y-r);y<=Math.floor(o.y+r);y++){const k=`${x},${y}`;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k)!.push(o);}}
const closedDoors=new Map<string,Obstacle>();
const contentObstacles=new Map<string,Obstacle>();
const interactionObstacles=new Map<string,Obstacle>();
export function setInteractionObstacles(items:Obstacle[]){interactionObstacles.clear();for(const item of items)interactionObstacles.set(item.id,item);}
export function setContentObstacles(items:Obstacle[]){contentObstacles.clear();for(const item of items)contentObstacles.set(item.id,item);}
/** Temporary floor hazards (spills) placed by the shift simulation. */
const incidentObstacles=new Map<string,Obstacle>();
export function setIncidentObstacles(items:Obstacle[]){incidentObstacles.clear();for(const item of items)incidentObstacles.set(item.id,item);}

export function setDoorBlocked(it:PlanItem,closed:boolean){
 const a=it.rot*Math.PI/180;closedDoors.delete(it.id);closedDoors.delete(it.id+'-open-0');closedDoors.delete(it.id+'-open-1');
 if(closed){closedDoors.set(it.id,{x:it.x,y:it.y,w:it.w,d:it.d,a,id:it.id,h:2.2});return;}
 const count=it.catalogKey==='door_double'?2:1,width=it.w/count;
 for(let i=0;i<count;i++){const lx=i===0?-it.w/2:it.w/2,lz=doorSwing(it)*width/2,id=it.id+'-open-'+i;closedDoors.set(id,{id,x:it.x+lx*Math.cos(a)-lz*Math.sin(a),y:it.y+lx*Math.sin(a)+lz*Math.cos(a),w:width,d:.035,a:a+Math.PI/2,h:2.2});}
}
export function setFridgeOpen(it:PlanItem,open:boolean){
 if(it.catalogKey==='dishwasher_hood_type')return; // Hood lifts vertically within its footprint.
 const count=it.catalogKey==='chiller_2_door'?2:1;
 const width=(it.catalogKey==='counter_chiller_1d2dr'?it.w*.52:it.w/count)*.93;
 const a=it.rot*Math.PI/180;
 for(let i=0;i<count;i++){
  const id=it.id+'-leaf-'+i;if(!open){closedDoors.delete(id);continue;}
  const lx=-it.w/2+.02+i*it.w/count+Math.cos(1.35)*width/2,lz=it.d*.49+Math.sin(1.35)*width/2;
  closedDoors.set(id,{id,x:it.x+lx*Math.cos(a)-lz*Math.sin(a),y:it.y+lx*Math.sin(a)+lz*Math.cos(a),w:width,d:.045,a:a+1.35,h:it.h*.88});
 }
}
export function insidePlan(x:number,y:number){
 const p=plan.room.walls;let inside=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;
}
function edgeDistance(x:number,y:number,a:Point,b:Point){const dx=b[0]-a[0],dy=b[1]-a[1];const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);}
function hits(x:number,y:number,o:Obstacle,r:number){const dx=x-o.x,dy=y-o.y,reach=(o.w+o.d)/2+r;if(Math.abs(dx)>reach||Math.abs(dy)>reach)return false;const c=Math.cos(o.a),s=Math.sin(o.a);const lx=Math.abs(dx*c+dy*s)-o.w/2,ly=Math.abs(-dx*s+dy*c)-o.d/2;return Math.hypot(Math.max(0,lx),Math.max(0,ly))<r;}
function staticWalkable(x:number,y:number,r=BODY_RADIUS){
 if(!insidePlan(x,y))return false;const p=plan.room.walls;
 for(let i=0;i<p.length;i++)if(edgeDistance(x,y,p[i],p[(i+1)%p.length])<r+.04)return false;
 return !(buckets.get(`${Math.floor(x)},${Math.floor(y)}`)||[]).some(o=>hits(x,y,o,r));
}
function dynamicClear(x:number,y:number,others:Point[],ignoreId?:string,r=BODY_RADIUS){
 for(const o of closedDoors.values())if(o.id!==ignoreId&&hits(x,y,o,r))return false;
 for(const o of contentObstacles.values())if(o.id!==ignoreId&&hits(x,y,o,r))return false;
 for(const o of interactionObstacles.values())if(o.id!==ignoreId&&hits(x,y,o,r))return false;
 for(const o of incidentObstacles.values())if(o.id!==ignoreId&&hits(x,y,o,r))return false;
 return !others.some(p=>Math.hypot(x-p[0],y-p[1])<BODY_RADIUS*2+.02);
}
/** Permit an already too-close actor to separate, never to move deeper through a person. */
function peopleClear(from:Point,to:Point,others:Point[]){
 return others.every(p=>{const before=Math.hypot(from[0]-p[0],from[1]-p[1]),after=Math.hypot(to[0]-p[0],to[1]-p[1]);return after>=BODY_RADIUS*2+.02||(before<BODY_RADIUS*2+.02&&after>=before-1e-8);});
}
/** Short locomotion step check. Planning samples segments every 4.5 cm, which can graze a corner by ~1 mm;
 * steps therefore use a 12 mm tolerance so a planned route is always physically followable. */
export const STEP_TOLERANCE=.012;
export function stepWalkable(from:Point,to:Point,others:Point[]=[]){const r=BODY_RADIUS-STEP_TOLERANCE;const n=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.02));let previous=from;for(let i=1;i<=n;i++){const x=from[0]+(to[0]-from[0])*i/n,y=from[1]+(to[1]-from[1])*i/n;if(!staticWalkable(x,y,r)||!dynamicClear(x,y,[],undefined,r)||!peopleClear(previous,[x,y],others))return false;previous=[x,y];}return true;}
export function isWalkable(x:number,y:number,others:Point[]=[]){return staticWalkable(x,y)&&dynamicClear(x,y,others);}
/** Clearance test for a body of radius r against walls and all static/dynamic obstacles (no people). */
export function clearAt(x:number,y:number,r=BODY_RADIUS){return staticWalkable(x,y,r)&&dynamicClear(x,y,[],undefined,r);}
export function segmentWalkable(from:Point,to:Point,others:Point[]=[],ignoreId?:string){const n=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.045));let previous=from;for(let i=0;i<=n;i++){const p:Point=[from[0]+(to[0]-from[0])*i/n,from[1]+(to[1]-from[1])*i/n];if(!staticWalkable(...p)||!dynamicClear(...p,[],ignoreId)||!peopleClear(previous,p,others))return false;previous=p;}return true;}
const pos=(id:number):Point=>[(id%W+.5)*CELL,(Math.floor(id/W)+.5)*CELL];
const grid=new Uint8Array(W*H);for(let id=0;id<grid.length;id++)grid[id]=Number(staticWalkable(...pos(id)));
class Heap{
 data:{id:number;f:number}[]=[];
 push(id:number,f:number){let i=this.data.length;this.data.push({id,f});while(i){const p=(i-1)>>1;if(this.data[p].f<=f)break;this.data[i]=this.data[p];i=p;}this.data[i]={id,f};}
 pop(){const first=this.data[0],last=this.data.pop()!;if(this.data.length){let i=0;while(i*2+1<this.data.length){let c=i*2+1;if(c+1<this.data.length&&this.data[c+1].f<this.data[c].f)c++;if(last.f<=this.data[c].f)break;this.data[i]=this.data[c];i=c;}this.data[i]=last;}return first.id;}
}
function connector(p:Point,others:Point[]){const x=Math.floor(p[0]/CELL),y=Math.floor(p[1]/CELL);let best=-1,d=Infinity;for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){const cx=x+dx,cy=y+dy,id=cy*W+cx;if(cx<0||cy<0||cx>=W||cy>=H||!grid[id])continue;const q=pos(id),dist=Math.hypot(p[0]-q[0],p[1]-q[1]);if(dist<d&&segmentWalkable(p,q,others)){best=id;d=dist;}}return best;}
export function findPath(from:Point,to:Point,others:Point[]=[]):Point[]{
 if(!isWalkable(...from)||!isWalkable(...to,others))return [];if(segmentWalkable(from,to,others))return [to];
 const start=connector(from,others),goal=connector(to,others);if(start<0||goal<0)return [];
 const costs=new Float32Array(grid.length).fill(Infinity),prev=new Int32Array(grid.length).fill(-1),seen=new Uint8Array(grid.length);const heap=new Heap();costs[start]=0;heap.push(start,0);
 const pass=(id:number)=>grid[id]&&dynamicClear(...pos(id),others);
 while(heap.data.length){const id=heap.pop();if(seen[id])continue;seen[id]=1;
  if(id===goal){const raw:Point[]=[to];let c=id;while(c!==start){raw.unshift(pos(c));c=prev[c];}raw.unshift(pos(start));const path:Point[]=[];let anchor=from,index=0;while(index<raw.length){let far=index;for(let j=index+1;j<raw.length;j++){if(!segmentWalkable(anchor,raw[j],others))break;far=j;}if(!segmentWalkable(anchor,raw[far],others))return [];path.push(raw[far]);anchor=raw[far];index=far+1;}return path;}
  const x=id%W,y=Math.floor(id/W);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=x+dx,ny=y+dy,ni=ny*W+nx;if(nx<0||ny<0||nx>=W||ny>=H||seen[ni]||!pass(ni))continue;if(dx&&dy&&(!pass(y*W+nx)||!pass(ny*W+x)))continue;const next=costs[id]+Math.hypot(dx,dy);if(next<costs[ni]){costs[ni]=next;prev[ni]=id;heap.push(ni,next+Math.hypot(nx-goal%W,ny-Math.floor(goal/W)));}}
 }return [];
}
export function approachCandidates(it:PlanItem):Point[]{
 const a=it.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),result:Point[]=[];const sides=it.catalogKey==='dining_table_2'?[[1,0],[-1,0],[0,1],[0,-1]]:[[0,1],[1,0],[-1,0],[0,-1]];
 for(const [sx,sy]of sides)for(const offset of [0,-.2,.2])for(const margin of (it.catalogKey==='dining_table_2'?[.36,.8]:it.catalogKey==='dining_chair'?[.25,.28,.32,.36]:[.36,.5,.62])){const x=sx*(it.w/2+margin)+(sy?offset:0),y=sy*(it.d/2+margin)+(sx?offset:0);const p:Point=[it.x+x*c-y*s,it.y+x*s+y*c];if(isWalkable(...p))result.push(p);}return result;
}
export function cameraClear(x:number,y:number,height:number){return insidePlan(x,y)&&![...(buckets.get(`${Math.floor(x)},${Math.floor(y)}`)||[]),...closedDoors.values(),...contentObstacles.values(),...interactionObstacles.values()].some(o=>o.h>height&&hits(x,y,o,.12));}
export const navigationInfo={cell:CELL,radius:BODY_RADIUS,cells:grid.length,walkableCells:grid.reduce((a,b)=>a+b,0),obstacles:staticItems.length};

/** Placement footprint test, excluding only the moving object's own collider. */
export function canPlaceFurniture(o:Obstacle,people:Point[]=[]){
 const points=(b:Obstacle)=>{const c=Math.cos(b.a),s=Math.sin(b.a);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[b.x+x*b.w/2*c-z*b.d/2*s,b.y+x*b.w/2*s+z*b.d/2*c] as Point);};
 const poly=points(o);
 // Sample edges as well as corners for concave room boundaries.
 for(let i=0;i<4;i++){const a=poly[i],b=poly[(i+1)%4];const steps=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.04);for(let j=0;j<=steps;j++)if(!insidePlan(a[0]+(b[0]-a[0])*j/steps,a[1]+(b[1]-a[1])*j/steps))return false;}
 const overlaps=(b:Obstacle)=>{const other=points(b);for(const angle of [o.a,o.a+Math.PI/2,b.a,b.a+Math.PI/2]){const c=Math.cos(angle),s=Math.sin(angle),a=poly.map(p=>p[0]*c+p[1]*s),q=other.map(p=>p[0]*c+p[1]*s);if(Math.min(Math.max(...a),Math.max(...q))-Math.max(Math.min(...a),Math.min(...q))<=.003)return false;}return true;};
 if([...staticItems,...closedDoors.values(),...contentObstacles.values(),...interactionObstacles.values()].some(b=>b.id!==o.id&&overlaps(b)))return false;
 return !people.some(p=>hits(p[0],p[1],o,BODY_RADIUS+.02));
}
