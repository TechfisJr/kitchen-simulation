import {useEffect,useMemo} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import {FLOOR,elevationOf} from '../data/building';
import {plan} from '../data/layout';
import {THEME} from '../data/themes';
import {useGame} from '../game/store';
import {useLightingMode} from './lightingMode';
import {filmTime} from './vnCast';

/* =====================================================================
 * The city round the building, built in 3D so that every storey sees it from its
 * own height (the old window view was one street-level photo of Canary Wharf).
 * A Saigon-like district:
 *  - tube houses (nhà ống) 3.6-5.6 m wide, 2-7 storeys: painted fronts with balconies,
 *    railings, glass doors, air-conditioners and plants; shop shutters and signboards
 *    on the ground floor; blank cement party walls; flat roofs with stainless water
 *    tanks, stair huts, solar heaters and corrugated-metal sheds;
 *  - apartment blocks and glass office towers, a business district on one side;
 *  - a river with stone embankments, avenue median, street trees, moving motorbikes,
 *    cars and buses (driven by the film clock, so renders are repeatable);
 *  - sun shadows from one depth pass at start-up, and distance haze that meets the
 *    sky panorama (Poly Haven kloofendal_48d_partly_cloudy_puresky, CC0).
 * For the realistic themes, on the storeys above ground; by night the rooms behind the glass and the
 * street lamps come on under a hazy city sky (public/assets/hdri/sky_night.jpg, generated).
 * ===================================================================== */

export const SKY_URL='/assets/hdri/sky_day.jpg';
/** Background turn (× π) that puts the panorama's sun (u .597, 51° up) where the realistic themes' key light comes from. */
export const SKY_TURN=-.068;
/** Background intensity of the sky; the distance haze is the sky's horizon colour at this brightness. */
export const SKY_INTENSITY=.74;
/** Night sky: no stars over the city, the haze glowing orange-mauve at the horizon. */
export const SKY_NIGHT_URL='/assets/hdri/sky_night.jpg';
export const SKY_NIGHT_INTENSITY=1;
/** Street level under floor 1's finished floor: the main door is up 13 steps. */
const STREET=-1.95;

/** The 3D city replaces the window photos of the realistic themes, above ground, by day and by night. */
export function useCityOn(){
 const camera=useGame(s=>s.camera);
 return THEME.realistic&&(camera==='first'||camera==='third')&&FLOOR.id!=='b1';
}

const rngOf=(seed:number)=>{let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};};

/** Instance kinds, read by the shader (aInfo.x). */
const K={house:0,apartment:1,office:2,midrise:3,hut:4,metal:7,solar:8,shed:9,tree:10,vehicle:11,bridge:12,cabin:13,tyre:14,cloth:15,bark:16,crane:17,board:18,frame:19} as const;

/** A growing list of instances: box/cylinder/tree transforms, a colour and four shader numbers each. */
class Batch{
 m:number[]=[];info:number[]=[];col:number[]=[];n=0;
 private static o=new T.Object3D();
 add(x:number,y:number,z:number,sx:number,sy:number,sz:number,yaw:number,info:[number,number,number,number],c:T.Color|[number,number,number],tilt=0){
  const o=Batch.o;o.position.set(x,y,z);o.rotation.set(tilt,yaw,0,'YXZ');o.scale.set(sx,sy,sz);o.updateMatrix();
  this.m.push(...o.matrix.elements);this.info.push(...info);
  if(c instanceof T.Color)this.col.push(c.r,c.g,c.b);else this.col.push(...c);this.n++;
 }
 mesh(geo:T.BufferGeometry,mat:T.Material){
  const g=geo.clone();g.setAttribute('aInfo',new T.InstancedBufferAttribute(new Float32Array(this.info),4));
  const mesh=new T.InstancedMesh(g,mat,this.n);mesh.instanceMatrix.array.set(this.m);mesh.instanceMatrix.needsUpdate=true;
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(this.col),3);
  mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.matrixAutoUpdate=false;
  return mesh;
 }
}

const lin=(hex:string)=>new T.Color(hex);
/** Painted fronts of tube houses: creams, ochres, pastel pinks, blues and greens, whites and greys. */
const PAINT=['#efe5cd','#f3da94','#e9b9a6','#bcd4e2','#f1f0ea','#cfe3cd','#cdcac3','#e3b671','#f4e7b8','#d9c6e0','#f0cfa8','#c9d7c9','#e8e2d8','#b9c9d8','#f2c9b9'].map(lin);
const TOWER=['#eeece6','#e4e0d6','#d8dcdc','#f3efe4','#cfd6d9'].map(lin);
const GLASS=['#5f7f8f','#4f6f70','#6a8396','#56676f','#7d939c'].map(lin);
const CARS=['#f2f2f0','#d9dadb','#1b1c1e','#8a8d90','#9e2a2a','#2a4a7a','#c9c4b8','#f2f2f0','#4a4d50'].map(lin);
const BIKES=['#1c1c1e','#8f1f22','#2b3e6b','#c9c9c6','#3a3a3c','#6d6f72','#b5452a'].map(lin);

type Road={a:number,b:number,major:boolean,walk:number};

/** The plan of the district round the building (metres, centred on the building). */
function layout(W:number,D:number){
 const r=rngOf(1492003);
 const hx=W/2+5,hz=D/2+5,R2=3400;
 const xs:Road[]=[{a:hx,b:hx+34,major:true,walk:5},{a:-hx-8,b:-hx,major:false,walk:1.5}];
 const zs:Road[]=[{a:hz,b:hz+16,major:true,walk:3},{a:-hz-8,b:-hz,major:false,walk:1.5}];
 const grow=(list:Road[],from:number,dir:1|-1)=>{let p=from;while(Math.abs(p)<R2){const blk=95+r()*75,w=r()<.18?22:r()<.45?14:r()<.8?11:8,walk=w>=14?3.5:w>=11?2.5:1.5;const a=dir>0?p+blk:p-blk-w;list.push({a,b:a+w,major:w>=14,walk});p=dir>0?a+w:a;}};
 grow(xs,hx+34,1);grow(xs,-hx-8,-1);grow(zs,hz+16,1);grow(zs,-hz-8,-1);
 xs.sort((p,q)=>p.a-q.a);zs.sort((p,q)=>p.a-q.a);
 return {xs,zs,hx,hz,R2,r};
}
/** River: centre line x(z), half width, and the embankment road beyond it. */
const RIVER={x:0,amp:70,freq:1/430,phase:.6,half:125,bank:20};
const riverX=(z:number)=>RIVER.x+RIVER.amp*Math.sin(z*RIVER.freq+RIVER.phase);

function buildCity(W:number,D:number){
 const {xs,zs,hx,hz,R2,r}=layout(W,D);
 // The river runs north-south past the first two blocks east of the avenue.
 RIVER.x=hx+34+150+RIVER.half+30;
 const B=new Batch(),TANK=new Batch(),TREE=new Batch(),TREEN=new Batch(),TRUNK=new Batch(),CAR=new Batch(),WHEEL=new Batch();
 const R1=1500,RT=520,parks:[number,number,number,number][]=[];
 const inRiver=(x:number,z:number,m=0)=>Math.abs(x-riverX(z))<RIVER.half+RIVER.bank+m;
 // The business district: towers cluster to the north-west.
 const cbd=new T.Vector2(-900,-1100);
 const hsh=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s);};

 /** Roof clutter of a tube house: tank, stair hut, solar heater, metal shed. */
 const roof=(cx:number,cz:number,w:number,d:number,top:number,yaw:number,seed:number)=>{
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const at=(lx:number,lz:number):[number,number]=>[cx+lx*c+lz*s,cz-lx*s+lz*c];
  const roll=hsh(seed*3.1);
  if(roll<.2&&w>3.4){ // corrugated sheet over most of the roof terrace
   const [x,z]=at(0,-d*.12);const tone=[lin('#5f7d97'),lin('#9a4a3c'),lin('#b7bcbf'),lin('#7f8f73'),lin('#c46f3a')][Math.floor(hsh(seed*5.3)*5)];
   B.add(x,top+2.45,z,w-.2,.12,d*.62,yaw,[K.shed,hsh(seed*7.7),0,0],tone,.09);
  }else if(roll<.62){ // stair hut at the back
   const hw=Math.min(w-.6,3),[x,z]=at((hsh(seed*9.1)-.5)*(w-hw-.4),-d/2+1.9);
   B.add(x,top,z,hw,2.6,3.2,yaw,[K.hut,hsh(seed*2.9),0,0],PAINT[Math.floor(hsh(seed*4.1)*PAINT.length)]);
  }
  if(hsh(seed*6.7)<.8){ // stainless tank lying on a low stand
   const [x,z]=at((hsh(seed*8.3)-.5)*(w-1.8),(hsh(seed*1.7)-.2)*d*.35);
   const big=hsh(seed*2.2)<.4,L=big?1.9:1.45,R=big?.62:.52;
   const tyaw=yaw+(hsh(seed*4.4)<.5?0:Math.PI/2);
   B.add(x,top,z,L*.75,.42,.55,tyaw,[K.metal,.2,0,0],[.11,.11,.11]);
   TANK.add(x,top+.42+R,z,L,R,R,tyaw,[K.metal,hsh(seed*5.1),1,0],[.62,.63,.64],0);
  }
  if(hsh(seed*1.3)<.13){ // solar water heater facing the sun
   const [x,z]=at((hsh(seed*3.7)-.5)*(w-2),d*.18);
   B.add(x,top+.45,z,1.9,.08,1.2,Math.PI*.25+(hsh(seed)-.5)*.4,[K.solar,0,0,0],[.05,.07,.1],-.55);
  }
 };

 /** A tree at (x,z): crown radius R centred at height cy. Near the building: trunk and a crown of several lobes. */
 const plant=(x:number,z:number,R:number,cy:number,col:[number,number,number])=>{
  const d=Math.hypot(x,z),seed=r();
  if(d>240){TREE.add(x,cy,z,R,R*.84,R,seed*6.3,[K.tree,seed,0,0],col);return;}
  TRUNK.add(x,0,z,.16+R*.03,cy-R*.35,.16+R*.03,seed*6.3,[K.bark,seed,0,0],[.27,.23,.19]);
  TREEN.add(x,cy,z,R*.66,R*.56,R*.66,seed*6.3,[K.tree,seed,0,0],col);
  const n=6+Math.floor(r()*4);
  for(let k=0;k<n;k++){const a=r()*6.3,o=R*(.3+r()*.4),s=R*(.32+r()*.2),c2:[number,number,number]=[col[0]*(.9+r()*.2),col[1]*(.9+r()*.2),col[2]*(.9+r()*.2)];TREEN.add(x+Math.cos(a)*o,cy+(r()-.4)*R*.6,z+Math.sin(a)*o,s,s*.85,s,r()*6.3,[K.tree,r(),0,0],c2);}
 };
 /** A tower: shaft, sometimes a set-back upper part, and a plant room on the roof. */
 const tower=(x:number,z:number,y0:number,tw:number,td:number,h:number,yaw:number,office:boolean,col:T.Color)=>{
  const kind=office?K.office:K.apartment,split=h>60&&r()<.45,h1=split?h*(.6+r()*.22):h;
  B.add(x,y0,z,tw,h1,td,yaw,[kind,r(),0,0],col);
  let w=tw,d=td;
  if(split){w=tw*(.62+r()*.22);d=td*(.62+r()*.22);B.add(x,y0+h1,z,w,h-h1,d,yaw,[kind,r(),0,0],col);}
  B.add(x,y0+h,z,w*.5,3.5+r()*3,d*.45,yaw,[K.midrise,r(),1,0],[.55,.55,.54]);
 };
 /** One house or wide building on a lot: front centre (fx,fz), facing (yaw), width w, depth d. */
 const lot=(fx:number,fz:number,yaw:number,w:number,d:number,dist:number,onMain:boolean,wide:boolean)=>{
  const s=Math.sin(yaw),c=Math.cos(yaw),cx=fx-s*d/2,cz=fz-c*d/2;
  if(inRiver(cx,cz))return;
  const seed=r();
  let st:number;
  if(wide){st=onMain?6+Math.floor(r()*8):4+Math.floor(r()*5);const h=3.8+(st-1)*3.4+1;B.add(cx,0,cz,w,h,d,yaw,[K.midrise,seed,st,0],TOWER[Math.floor(r()*TOWER.length)].clone().lerp(PAINT[Math.floor(r()*PAINT.length)],.35));return;}
  st=onMain?3+Math.floor(r()*r()*5.2):2+Math.floor(r()*r()*4.6);
  const h=3.8+(st-1)*3.4+1;
  B.add(cx,0,cz,w,h,d,yaw,[K.house,seed,st,dist<RT?1:0],PAINT[Math.floor(r()*PAINT.length)]);
  if(onMain&&dist<800&&r()<.07){
   // Rooftop billboard facing the street, on two steel legs.
   const bw=Math.min(12,Math.max(6,w*2)),bx=cx+s*(d/2-2.2),bz=cz+c*(d/2-2.2);
   B.add(bx,h+3,bz,bw,4.6,.3,yaw,[K.board,r(),0,0],[.4,.4,.42]);
   for(const k of [-.3,.3])B.add(bx+Math.cos(yaw)*bw*k,h,bz-Math.sin(yaw)*bw*k,.22,3,.22,yaw,[K.metal,.2,0,0],[.2,.2,.21]);
  }
  if(dist<RT)roof(cx,cz,w,d,h,yaw,seed*977+3);
 };

 /** A row of lots along a street front: start (x0,z0), direction (ux,uz), length L. */
 const band=(x0:number,z0:number,ux:number,uz:number,L:number,depth:number,yaw:number,dist:number,onMain:boolean,blocked:(x:number,z:number)=>boolean)=>{
  let p=0;
  while(p<L-3){
   const wide=r()<.06;
   let w=wide?8+r()*8:3.6+r()*2;
   if(dist>900&&!wide)w*=1.7; // merged lots far away, same look
   if(p+w>L)w=L-p;if(w<3)break;
   const fx=x0+ux*(p+w/2),fz=z0+uz*(p+w/2);
   const d=depth-(r()<.4?r()*2.5:0);
   if(!blocked(fx,fz))lot(fx,fz,yaw,w-.02,d,dist,onMain,wide);
   p+=w;
  }
 };

 const roadsX=xs,roadsZ=zs;
 for(let i=0;i+1<roadsX.length;i++)for(let j=0;j+1<roadsZ.length;j++){
  const x0=roadsX[i].b,x1=roadsX[i+1].a,z0=roadsZ[j].b,z1=roadsZ[j+1].a;
  if(x1-x0<12||z1-z0<12)continue;
  if(x0>=-hx-.1&&x1<=hx+.1&&z0>=-hz-.1&&z1<=hz+.1)continue; // the building's own lot
  const mx=(x0+x1)/2,mz=(z0+z1)/2,dist=Math.hypot(mx,mz);
  if(dist>R2)continue;
  const toCbd=Math.hypot(mx-cbd.x,mz-cbd.y);
  // Parks: a few blocks of trees and lawn.
  if(dist>140&&r()<.045&&!inRiver(mx,mz,40)){parks.push([x0,z0,x1,z1]);for(let k=0;k<(x1-x0)*(z1-z0)/90;k++){const x=x0+3+r()*(x1-x0-6),z=z0+3+r()*(z1-z0-6);const R=2.6+r()*2.8;plant(x,z,R,R*1.25+1.4,[.17+r()*.06,.27+r()*.08,.1+r()*.04]);}continue;}
  if(dist>R1){
   // Far blocks: a few big masses each, the haze does the rest.
   const n=2+Math.floor(r()*4);
   for(let k=0;k<n;k++){
    const w=18+r()*36,d=16+r()*30,x=x0+w/2+r()*Math.max(0,x1-x0-w),z=z0+d/2+r()*Math.max(0,z1-z0-d);
    if(inRiver(x,z))continue;
    const tall=r()<(toCbd<900?.35:.07);
    const h=tall?60+r()*r()*170:8+r()*22;
    if(tall){const office=r()<.5;tower(x,z,0,Math.min(w,40),Math.min(d,36),h,Math.floor(r()*4)*Math.PI/2,office,office?GLASS[Math.floor(r()*GLASS.length)]:TOWER[Math.floor(r()*TOWER.length)]);}
    else B.add(x,0,z,w,h,d,Math.floor(r()*4)*Math.PI/2,[K.midrise,r(),Math.round(h/3.5),0],TOWER[Math.floor(r()*TOWER.length)].clone().lerp(PAINT[Math.floor(r()*PAINT.length)],.3));
   }
   continue;
  }
  // Towers: an apartment block or a glass office tower stands on part of the block.
  const towers:[number,number,number,number][]=[];
  const pT=toCbd<700?.75:dist<260?.12:.2;
  if(r()<pT&&dist>80){
   const tw=26+r()*18,td=22+r()*16;
   const atX=r()<.5,x=atX?(r()<.5?x0+tw/2+4:x1-tw/2-4):mx+(r()-.5)*Math.max(0,x1-x0-tw-8),z=atX?mz+(r()-.5)*Math.max(0,z1-z0-td-8):(r()<.5?z0+td/2+4:z1-td/2-4);
   if(!inRiver(x,z,30)){
    const office=toCbd<900?r()<.7:r()<.25;
    const floors=office?18+Math.floor(r()*r()*42):16+Math.floor(r()*20);
    const h=office?floors*3.9:floors*3.25;
    B.add(x,0,z,tw+8,15,td+8,0,[K.midrise,r(),4,0],TOWER[Math.floor(r()*TOWER.length)]);
    if(dist>150&&r()<.16){
     const hf=h*(.35+r()*.4);
     B.add(x,15,z,tw,hf,td,0,[K.frame,r(),0,0],[.62,.61,.58]);
     const mx2=x+tw/2+4,mz2=z,ch=15+hf+18+r()*10,jib=40+r()*18,yaw=r()*6.3,cc=Math.cos(yaw),ss=Math.sin(yaw),yel:[number,number,number]=[.82,.62,.1];
     B.add(mx2,0,mz2,1.8,ch,1.8,0,[K.crane,r(),0,0],yel);
     B.add(mx2+ss*jib/2,ch,mz2+cc*jib/2,1.4,1.5,jib,yaw,[K.crane,r(),1,0],yel);
     B.add(mx2-ss*7,ch,mz2-cc*7,1.4,1.2,14,yaw,[K.crane,r(),1,0],yel);
     B.add(mx2-ss*12,ch-2.4,mz2-cc*12,2.4,2.4,3.2,yaw,[K.metal,.2,0,0],[.45,.45,.44]);
     B.add(mx2+ss*1.7,ch-2.5,mz2+cc*1.7,1.7,2.3,1.7,yaw,[K.hut,r(),0,0],[.92,.9,.86]);
     B.add(mx2,ch+1.5,mz2,1.3,7,1.3,0,[K.crane,r(),0,0],yel);
    }else
    tower(x,z,15,tw,td,h,Math.floor(r()*2)*Math.PI/2,office,office?GLASS[Math.floor(r()*GLASS.length)]:TOWER[Math.floor(r()*TOWER.length)].clone().lerp(PAINT[Math.floor(r()*PAINT.length)],.25));
    towers.push([x-tw/2-10,z-td/2-10,x+tw/2+10,z+td/2+10]);
   }
  }
  const blocked=(x:number,z:number)=>towers.some(t=>x>t[0]&&x<t[2]&&z>t[1]&&z<t[3])||(x>-hx-2&&x<hx+2&&z>-hz-2&&z<hz+2);
  // Bands of houses across the short side: each pair back to back, with an alley (hẻm) between pairs.
  const alongX=x1-x0>=z1-z0,A=alongX?z1-z0:x1-x0,L=alongX?x1-x0:z1-z0;
  const mainLo=alongX?roadsZ[j].major:roadsX[i].major,mainHi=alongX?roadsZ[j+1].major:roadsX[i+1].major;
  let n=Math.max(1,2*Math.round((A+4)/(2*17.5+4)));
  if(A<26)n=1;
  const alley=4,bd=n===1?A:(A-(n/2-1)*alley)/n;
  let q=0;
  for(let b=0;b<n;b++){
   const faceLo=n===1?r()<.5:b%2===0;
   const lo=q,hi=q+bd;
   const onMain=(faceLo&&b===0&&mainLo)||(!faceLo&&b===n-1&&mainHi);
   if(alongX){
    const zf=faceLo?z0+lo:z0+hi,yaw=faceLo?Math.PI:0;
    band(x0,zf,1,0,L,bd,yaw,dist,onMain,blocked);
   }else{
    const xf=faceLo?x0+lo:x0+hi,yaw=faceLo?-Math.PI/2:Math.PI/2;
    band(xf,z0,0,1,L,bd,yaw,dist,onMain,blocked);
   }
   q=hi+(b%2===1?alley:0);
  }
 }

 // Street trees on both kerbs, a planted median on the avenue, trees along the river banks.
 const treeLine=(x0:number,z0:number,ux:number,uz:number,L:number,step:number,big:boolean)=>{
  for(let p=r()*step;p<L;p+=step*(.8+r()*.5)){
   const x=x0+ux*p,z=z0+uz*p,d=Math.hypot(x,z);
   if(d>R1||inRiver(x,z,-RIVER.bank+2)||(x>-hx&&x<hx&&z>-hz&&z<hz))continue;
   if(r()<(d>700?.6:.12))continue; // thinner far away: the haze merges them anyway
   const R=(big?3.2:2.4)+r()*1.8;
   plant(x,z,R,R*1.15+2.2,[.16+r()*.07,.25+r()*.09,.09+r()*.05]);
  }
 };
 const span=1500;
 for(const rd of xs){if(Math.abs(rd.a)>R1)continue;const st=rd.major?9:12;treeLine(rd.a+1.3,-span,0,1,2*span,st,rd.major);treeLine(rd.b-1.3,-span,0,1,2*span,st,rd.major);}
 for(const rd of zs){if(Math.abs(rd.a)>R1)continue;const st=rd.major?9:12;treeLine(-span,rd.a+1.3,1,0,2*span,st,rd.major);treeLine(-span,rd.b-1.3,1,0,2*span,st,rd.major);}
 {const av=xs.find(q=>q.a===hx)!;treeLine((av.a+av.b)/2,-span,0,1,2*span,11,false);}
 for(let z=-R1;z<R1;z+=10+r()*6){for(const side of [-1,1]){const x=riverX(z)+side*(RIVER.half+RIVER.bank-4);if(Math.hypot(x,z)>R1)continue;const R=3+r()*2;plant(x,z,R,R*1.1+2,[.15+r()*.06,.26+r()*.08,.09+r()*.04]);}}

 // Bridges for the major east-west streets.
 for(const rd of zs)if(rd.major&&Math.abs(rd.a)<R2){const zc=(rd.a+rd.b)/2,xc=riverX(zc),L=2*(RIVER.half+RIVER.bank)+20;B.add(xc,6.2,zc,L,1.6,rd.b-rd.a-2,0,[K.bridge,r(),0,0],[.62,.61,.58]);}

 // Traffic: motorbikes in swarms, cars and the odd bus; they run along their lane and wrap round.
 const lane=(fixed:number,alongZ:boolean,dir:1|-1,L:number,density:number,cars:number)=>{
  for(let p=-L/2+r()*4;p<L/2;p+=(2.2+r()*5)/density){
   const car=r()<cars,bus=car&&r()<.05;
   const len=bus?11.5:car?4.4:1.9;
   const off=fixed+(r()-.5)*(car?.6:2.2);
   const x=alongZ?off:p,z=alongZ?p:off;
   if(inRiver(x,z,-RIVER.bank))continue;
   const yaw=alongZ?(dir>0?0:Math.PI):(dir>0?Math.PI/2:-Math.PI/2);
   const col=bus?lin('#2e8b57'):car?CARS[Math.floor(r()*CARS.length)]:BIKES[Math.floor(r()*BIKES.length)];
   const info=(k:number):[number,number,number,number]=>[k,seed,speed,L],seed=r(),speed=dir*(car?8+r()*4:6.5+r()*3.5);
   const c=Math.cos(yaw),s=Math.sin(yaw);
   const part=(lx:number,ly:number,lz:number,sx:number,sy:number,sz:number,k:number,cc:T.Color|[number,number,number],bt=CAR)=>bt.add(x+lx*c+lz*s,ly,z-lx*s+lz*c,sx,sy,sz,yaw,info(k),cc);
   const tyre:[number,number,number]=[.03,.03,.03];
   if(bus){part(0,.35,0,2.5,2.75,11.6,K.vehicle,col);for(const sx of [-1,1])for(const sz of [-3.9,3.6])part(sx*1.12,.5,sz,.3,.5,.5,K.tyre,tyre,WHEEL);}
   else if(car){part(0,.3,0,1.76,.66,4.35,K.vehicle,col);part(0,.96,-.25,1.56,.52,2.25,K.cabin,col);for(const sx of [-1,1])for(const sz of [-1.35,1.35])part(sx*.78,.31,sz,.22,.31,.31,K.tyre,tyre,WHEEL);}
   else{
    const shirt=[lin('#f2f2ee'),lin('#9fc3e6'),lin('#b8322c'),lin('#8c8f93'),lin('#273a63'),lin('#e2c24a'),lin('#1d1d1f'),lin('#e7a6b6'),lin('#5a7d4e')],helm=[lin('#f4f4f2'),lin('#c0262d'),lin('#151515'),lin('#2c5aa0'),lin('#f2c230'),lin('#e78fb0'),lin('#7a7d80')];
    part(0,.3,0,.34,.5,1.7,K.vehicle,col);for(const sz of [-.62,.62])part(0,.3,sz,.11,.3,.3,K.tyre,tyre,WHEEL);
    part(0,.62,-.08,.38,.4,.55,K.cloth,[.07,.07,.08]);part(0,1.02,-.14,.42,.55,.3,K.cloth,shirt[Math.floor(r()*shirt.length)]);part(0,1.57,-.1,.27,.27,.3,K.cloth,helm[Math.floor(r()*helm.length)]);
    if(r()<.28){part(0,.98,-.56,.4,.52,.28,K.cloth,shirt[Math.floor(r()*shirt.length)]);part(0,1.5,-.56,.26,.26,.29,K.cloth,helm[Math.floor(r()*helm.length)]);}
   }
   if(car)p+=len*1.5;
  }
 };
 const TR=650;
 for(const rd of xs){if(Math.abs(rd.a)>TR)continue;const w=rd.b-rd.a-2*rd.walk,c=(rd.a+rd.b)/2,n=rd.major?(w>20?3:2):1;for(let k=0;k<n;k++){const o=(k+.5)*w/(2*n);lane(c-o-(rd.major&&w>20?1:0),true,1,2*TR,rd.major?1:.35,.16);lane(c+o+(rd.major&&w>20?1:0),true,-1,2*TR,rd.major?1:.35,.16);}}
 for(const rd of zs){if(Math.abs(rd.a)>TR)continue;const w=rd.b-rd.a-2*rd.walk,c=(rd.a+rd.b)/2,n=rd.major?2:1;for(let k=0;k<n;k++){const o=(k+.5)*w/(2*n);lane(c-o,false,-1,2*TR,rd.major?.8:.3,.16);lane(c+o,false,1,2*TR,rd.major?.8:.3,.16);}}

 return {B,TANK,TREE,TREEN,TRUNK,CAR,WHEEL,xs,zs,parks,hx,hz};
}

/* ---------------------------------------------------------------- shaders */

const COMMON=/* glsl */`
uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uSky;uniform vec3 uZenith;uniform vec3 uGround;uniform vec3 uHaze;
uniform float uFog;uniform float uTime;uniform sampler2D uShadow;uniform mat4 uShadowM;uniform float uTexel;uniform float uNight;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .55*vn(p)+.3*vn(p*2.13+7.)+.15*vn(p*4.7+3.);}
// Fraction of each period inside [a,b], antialiased; it settles on the average once the filter nears the period.
float pulse(float x,float period,float a,float b,float w){float f=mod(x,period);float v=smoothstep(a-w,a+w,f)-smoothstep(b-w,b+w,f);return mix(v,(b-a)/period,smoothstep(.15*period,.45*period,w));}
float box2(vec2 p,vec2 a,vec2 b,vec2 w){vec2 s=smoothstep(a-w,a+w,p)-smoothstep(b-w,b+w,p);return s.x*s.y;}
float shadowAt(vec3 wp,vec3 n){
 vec4 sc=uShadowM*vec4(wp+n*.45,1.);
 if(sc.x<=0.||sc.x>=1.||sc.y<=0.||sc.y>=1.||sc.z>=1.)return 1.;
 float z=sc.z-.00006,s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=step(z,texture2D(uShadow,sc.xy+vec2(float(i),float(j))*uTexel).r);
 return s/9.;
}
vec3 skyAt(vec3 r){
 return r.y>0.?mix(uHaze,uZenith,pow(clamp(r.y,0.,1.),.55)):mix(uHaze,uGround*.55,clamp(-r.y*3.,0.,1.));
}
vec3 lit(vec3 alb,vec3 N,float ao,float sh){
 float ndl=max(dot(N,uSun),0.);
 vec3 amb=mix(uGround,uSky,N.y*.5+.5);
 return alb*(uSunCol*ndl*sh+amb*ao);
}
vec3 hazed(vec3 c,vec3 wp){
 float d=length(wp-cameraPosition);
 float f=1.-exp(-d*uFog);
 return mix(c,uHaze,f);
}
vec3 glassOf(vec3 tint,vec3 N,vec3 V,float sh,float refl){
 vec3 R=reflect(-V,N);
 float fr=.06+.94*pow(1.-max(dot(N,V),0.),5.);
 vec3 env=skyAt(R);
 float spec=pow(max(dot(R,uSun),0.),220.)*sh*6.;
 return mix(tint*.18,env,clamp(fr*(.5+.5*refl)+.25*refl,0.,1.))+uSunCol*spec;
}
// Night: the room behind a window bay (2.2 m x one storey), lit or not. Homes mostly warm, offices cool white,
// shop fronts and lobbies at street level nearly all lit.
vec3 roomGlow(vec2 f,float seed,float face,float kind){
 vec2 c=floor(f/vec2(2.2,3.3));
 float h=h21(c+vec2(seed*41.3+face*7.1,seed*13.7)),k=h21(c.yx*1.37+vec2(seed*23.1+face*3.3,seed*5.9));
 float office=step(1.5,kind)*step(kind,2.5);
 float on=min(step(office>.5?.4:.55,h)+step(f.y,4.),1.);
 vec3 warm=vec3(1.,.52,.2),soft=vec3(1.,.68,.38),cool=vec3(.62,.74,.95),tube=vec3(.74,.92,.84);
 vec3 c3=office>.5?mix(cool,tube,step(.6,k)):(k<.55?warm:k<.85?soft:mix(cool,tube,step(.93,k)));
 return c3*on*(.3+.7*k)*.85;
}
`;

const VERT=/* glsl */`
attribute vec4 aInfo;
varying vec3 vW;varying vec3 vN;varying vec2 vF;varying vec3 vS;varying vec4 vI;varying vec3 vC;varying float vFace;varying float vFW;
uniform float uTime;
void main(){
 vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec3 P=position*s;
 vFace=normal.y>.5?2.:(normal.y<-.5?3.:(normal.z>.5?0.:1.));
 if(abs(normal.z)>.5)vF=vec2((normal.z>0.?P.x:-P.x)+.5*s.x,P.y);
 else if(abs(normal.x)>.5)vF=vec2((normal.x>0.?-P.z:P.z)+.5*s.z,P.y);
 else vF=vec2(P.x+.5*s.x,P.z+.5*s.z);
 vS=s;vI=aInfo;vFW=abs(normal.x)>.5?s.z:s.x;
 #ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
 #else
 vC=vec3(1.);
 #endif
 vec3 pos=position;
 if(aInfo.x>9.5&&aInfo.x<10.5){
  // Tree crowns: lumpy, not spheres.
  float k=sin(pos.x*5.1+aInfo.y*40.)*sin(pos.y*4.3+aInfo.y*17.)*sin(pos.z*4.7+aInfo.y*29.);
  pos+=normal*(k*.16+.06*sin(pos.y*11.+aInfo.y*9.));
 }
 vec4 wp=instanceMatrix*vec4(pos,1.);
 if(aInfo.x>10.5&&abs(aInfo.x-12.)>.5&&aInfo.x<15.5){
  // Traffic: run along the heading and wrap round the lane.
  vec3 fwd=normalize(instanceMatrix[2].xyz);
  float L=aInfo.w,a=dot(instanceMatrix[3].xyz,fwd),na=mod(a+uTime*abs(aInfo.z)+.5*L,L)-.5*L;
  wp.xyz+=fwd*(na-a);
 }
 wp=modelMatrix*wp;
 vW=wp.xyz;
 vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*wp;
}
`;

const FRAG=/* glsl */`
${COMMON}
varying vec3 vW;varying vec3 vN;varying vec2 vF;varying vec3 vS;varying vec4 vI;varying vec3 vC;varying float vFace;varying float vFW;
vec3 signCol(float t){
 return t<.18?vec3(.62,.07,.07):t<.34?vec3(.07,.2,.5):t<.5?vec3(.85,.62,.08):t<.62?vec3(.07,.36,.16):t<.8?vec3(.9,.9,.86):vec3(.8,.32,.08);
}
// Albedo of a tube-house front, with a glass amount in .a.
vec4 houseFront(vec2 f,vec3 sz,float seed,vec3 paint,vec2 aa,float det){
 float w=sz.x,h=sz.y,u=f.x,v=f.y,G=3.8,H=3.4;
 vec3 wall=paint*(.86+.14*fbm(f*vec2(.9,.35)+seed*13.));
 wall*=1.-.16*smoothstep(.45,.9,vn(vec2(u*2.7,v*.09)+seed*7.))*(1.-smoothstep(h-2.,h,v)); // rain streaks
 if(v<G){
  float sel=h11(seed*13.1);
  vec2 cell=floor(f*vec2(2.2,2.8));
  vec3 goods=vec3(.07,.065,.06)+.32*vec3(h21(cell+seed),h21(cell+seed+3.),h21(cell+seed+7.))*step(.5,h21(cell*1.3+seed*7.))*step(.4,v);
  vec3 shut=vec3(.48,.5,.52)*(.84+.16*step(.5,fract(v*9.)));
  vec3 shop=sel<.38?mix(vec3(.47,.49,.51),shut,det):sel<.86?goods:wall*.8;
  float op=box2(f,vec2(.2,0.),vec2(w-.2,2.95),aa);
  vec4 o=vec4(mix(wall*.9,shop,op),sel>=.38&&sel<.86?op*.35:0.);
  // awning over some shops
  if(h11(seed*5.5)<.32){vec3 aw=signCol(h11(seed*2.7))*.85;float a=box2(f,vec2(.05,2.55),vec2(w-.05,2.95),aa);o.rgb=mix(o.rgb,aw*(.8+.2*step(.5,fract(u*2.))),a);o.a*=1.-a;}
  vec3 sc=signCol(h11(seed*7.7));
  float sg=box2(f,vec2(.08,3.0),vec2(w-.08,3.66),aa);
  vec2 tc=floor(vec2(u/.3,(v-3.)/.17));
  float tx=step(.42,h21(tc+seed*31.))*box2(f,vec2(.3,3.1),vec2(w-.3,3.56),aa);
  vec3 txc=dot(sc,vec3(.33))>.5?vec3(.1,.1,.14):vec3(.96,.94,.88);
  o.rgb=mix(o.rgb,mix(sc,mix(sc,txc,.45),1.-det)*(1.-tx*det)+txc*tx*det,sg);o.a*=1.-sg;
  return o;
 }
 if(v>h-1.){
  float cap=smoothstep(h-.14-aa.y,h-.14+aa.y,v);
  return vec4(mix(wall,wall*1.06+.05,cap),0.);
 }
 float k=floor((v-G)/H),y=(v-G)-k*H,sk=h21(vec2(seed*17.,k));
 float style=floor(h11(seed*3.3)*4.);
 vec3 frameC=h11(seed*9.9)<.5?vec3(.86,.86,.84):vec3(.16,.15,.14);
 vec4 o=vec4(wall,0.);
 float slab=1.-smoothstep(.2-aa.y,.2+aa.y,y);
 float under=smoothstep(H-.16,H-.01,y);
 if(style<.5||style>2.5){
  // Balcony: glass doors behind a railing.
  float door=box2(f,vec2(.42,.2),vec2(w-.42,2.6),aa);
  float pane=box2(vec2(fract((u-.42)/max(.5,(w-.84)/2.)),y),vec2(.035,.24),vec2(.965,2.55),aa/max(.5,(w-.84)/2.)*vec2(1.,0.)+aa*vec2(0.,1.));
  float curtain=step(.45,sk)*box2(f,vec2(.42,.2),vec2(.42+(w-.84)*(.3+.4*h21(vec2(k,seed))),2.6),aa);
  o.rgb=mix(o.rgb,mix(frameC,vec3(.85,.8,.7),curtain),door*(1.-pane));
  o.rgb=mix(o.rgb,mix(vec3(.08),vec3(.75,.7,.6),curtain),door*pane);
  o.a=door*pane*(1.-curtain);
  float rail=box2(f,vec2(0.,.2),vec2(w,1.15),aa);
  float bars=style>2.5?.15:smoothstep(.3,.7,fract(u/.11))*det+.45*(1.-det);
  vec3 railC=style>2.5?vec3(.55,.62,.62):(h11(seed*4.2)<.5?vec3(.1,.1,.1):vec3(.72,.74,.75));
  float topbar=box2(f,vec2(0.,1.07),vec2(w,1.15),aa);
  o.rgb=mix(o.rgb,mix(o.rgb*.55,railC,max(bars,topbar)),rail);
  o.a*=1.-rail*(style>2.5?.4:max(bars,topbar));
  if(style>2.5)o.a=max(o.a,rail*.55);
 }else{
  // Windows with a sunshade ledge; louvred shutters on some.
  float n2=w>4.4?2.:1.,cw=w/n2,cu=fract(u/cw)*cw;
  float win=box2(vec2(cu,y),vec2(cw*.22,.95),vec2(cw*.78,2.35),aa);
  float inner=box2(vec2(cu,y),vec2(cw*.22+.06,1.01),vec2(cw*.78-.06,2.29),aa);
  bool louvre=style>1.5&&sk<.55;
  vec3 lc=h11(seed*8.1)<.5?vec3(.18,.36,.28):vec3(.42,.27,.16);
  vec3 g=louvre?lc*(.75+.25*step(.5,fract(y*12.)))*det+lc*.87*(1.-det):vec3(.08);
  o.rgb=mix(o.rgb,frameC,win*(1.-inner));
  o.rgb=mix(o.rgb,g,inner);
  o.a=louvre?0.:inner;
  float ledge=box2(vec2(cu,y),vec2(cw*.15,2.45),vec2(cw*.85,2.62),aa);
  o.rgb=mix(o.rgb,wall*1.08+.04,ledge);o.a*=1.-ledge;
  o.rgb*=1.-.35*box2(vec2(cu,y),vec2(cw*.15,2.3),vec2(cw*.85,2.45),aa); // its shadow
 }
 // Air-conditioner and pot plants.
 if(sk<.42){float ac=box2(f,vec2(w-1.25,.26),vec2(w-.35,.86),aa);vec2 fc=(f-vec2(w-.8,.56))/.24;float fan=step(length(fc),1.);o.rgb=mix(o.rgb,mix(vec3(.82,.82,.79),vec3(.25),fan*det*.7),ac);o.a*=1.-ac;}
 if(sk>.66){vec2 pc=(vec2(u,y)-vec2(.5+fract(sk*7.)*(w-1.),1.35))/vec2(.5,.62);float pl=smoothstep(1.,.75,length(pc)+.18*vn(vec2(u,y)*9.));o.rgb=mix(o.rgb,vec3(.12,.26,.08)*(.8+.4*vn(vec2(u,y)*14.)),pl);o.a*=1.-pl;}
 o.rgb=mix(o.rgb,wall*1.05+.03,slab);o.a*=1.-slab;
 o.rgb*=1.-.45*under;
 return o;
}
vec4 towerFront(vec2 f,vec3 sz,float kind,float seed,vec3 c,vec2 aa,float det){
 float v=f.y,u=f.x;
 if(kind<1.5){
  // Apartment block: slab bands, balconies with glass rails, piers between the bays.
  float H=3.25,bay=3.9+h11(seed)*1.2;
  float slab=pulse(v,H,0.,.32,aa.y),under=pulse(v,H,2.95,H,aa.y);
  float win=pulse(v,H,1.25,2.95,aa.y)*pulse(u,bay,.55,bay-.55,aa.x);
  float rail=pulse(v,H,.32,1.25,aa.y)*pulse(u,bay,.32,bay-.32,aa.x);
  float pier=1.-pulse(u,bay,.32,bay-.32,aa.x);
  vec3 col=c*(.92+.08*fbm(f*vec2(.05,.4)+seed*3.));
  vec4 o=vec4(col,0.);
  o.rgb=mix(o.rgb,vec3(.07,.08,.09),win);o.a=win*.9;
  o.rgb=mix(o.rgb,mix(o.rgb*.7,vec3(.5,.62,.62),.5),rail*(1.-pier));o.a=max(o.a,rail*(1.-pier)*.35);
  o.rgb=mix(o.rgb,col*1.05,max(pier,slab));o.a*=1.-max(pier,slab);
  o.rgb*=1.-.35*under*(1.-pier);
  if(v<4.5){o.rgb=vec3(.1,.1,.1);o.a=.7;}
  if(v>sz.y-3.){o.rgb=c*.97;o.a=0.;}
  return o;
 }
 if(kind<2.5){
  // Curtain wall: vision glass, spandrels, mullions and transoms.
  float H=3.9;
  float span=pulse(v,H,0.,1.05,aa.y),mull=1.-pulse(u,1.5,.05,1.45,aa.x),tran=pulse(v,H,3.8,H,aa.y);
  vec4 o=vec4(c*.35,1.);
  o.rgb=mix(o.rgb,c*.45+.05,span);o.a=mix(1.,.45,span);
  float fr=max(mull,tran);
  o.rgb=mix(o.rgb,vec3(.6,.62,.64),fr);o.a*=1.-fr*.85;
  if(v<6.){o.rgb=c*.3;o.a=.9;}
  return o;
 }
 // Mid-rise: ribbon windows between painted bands, piers every 4 m.
 float H=3.4;
 float win=pulse(v,H,1.,2.55,aa.y)*pulse(u,4.,.35,3.65,aa.x);
 vec4 o=vec4(c*(.9+.1*fbm(f*.3+seed)),0.);
 o.rgb=mix(o.rgb,vec3(.08,.09,.09),win);o.a=win*.8;
 o.rgb*=1.-.25*pulse(v,H,2.55,2.75,aa.y);
 if(v<4.){o.rgb=vec3(.12);o.a=.6;}
 if(v>sz.y-1.){o.rgb=c;o.a=0.;}
 return o;
}
/* Roof of a house or block: concrete, waterproof coats, clay tiles; stains, moss and a parapet coping. */
vec3 roofOf(vec2 f,vec3 sz,float seed,vec2 aa,float det){
 float t=h11(seed*21.7);
 vec3 c=t<.34?vec3(.47,.46,.43):t<.48?vec3(.6,.59,.56):t<.6?vec3(.34,.33,.31):t<.72?vec3(.44,.22,.16):t<.82?vec3(.3,.38,.33):t<.93?vec3(.58,.3,.18):vec3(.52,.55,.58);
 float n=fbm(f*.7+seed*9.);
 c*=.72+.4*n;
 c=mix(c,c*vec3(.75,.85,.7),smoothstep(.55,.85,fbm(f*.25+seed*4.))*.6); // damp and moss
 if(t>.82&&t<.93)c*=1.-.18*pulse(f.y,.32,.24,.32,aa.y)*det; // tile courses
 vec2 e=min(f,sz.xz-f);float edge=1.-smoothstep(.2,.28,min(e.x,e.y));
 return mix(c,vec3(.68,.67,.64),edge);
}
void main(){
 float kind=vI.x,seed=vI.y;
 vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
 vec2 aa=fwidth(vF)*.7+1e-4;
 float det=1.-smoothstep(.12,.55,max(aa.x,aa.y));
 vec3 alb=vC;float gl=0.;float refl=1.;vec3 tint=vec3(.3,.36,.38);vec3 col0=vec3(0.);
 float sh=shadowAt(vW,N);
 float ao=mix(.55,1.,smoothstep(0.,9.,vF.y));
 if(kind<.5){
  if(vFace<.5)
   {vec4 o=houseFront(vF,vS,seed,vC,aa,det);alb=o.rgb;gl=o.a;refl=.55;}
  else if(vFace<1.5){
   // Party walls: grey cement render, stained, sometimes painted.
   vec3 cem=mix(vec3(.6,.58,.54),vC,step(.55,h11(seed*2.1))*.85);
   alb=cem*(.78+.22*fbm(vF*vec2(.5,.18)+seed*5.))*(1.-.18*smoothstep(.5,.9,vn(vec2(vF.x*2.,vF.y*.07)+seed)));
  }else{
   alb=roofOf(vF,vS,seed,aa,det);ao=1.;
  }
 }else if(kind<3.5){
  if(vFace<1.5){vec4 o=towerFront(vF,vS,kind,seed,vC,aa,det);alb=o.rgb;gl=o.a;tint=kind>1.5&&kind<2.5?vC:tint;refl=kind>1.5&&kind<2.5?1.:.6;}
  else {alb=roofOf(vF,vS,seed+.37,aa,det)*.95;ao=1.;}
 }else if(kind<4.5){
  alb=vC*(.82+.18*fbm(vF*vec2(.8,.3)+seed*4.));
  if(vFace<.5){float door=box2(vF,vec2(vS.x*.5-.45,0.),vec2(vS.x*.5+.45,2.1),aa);alb=mix(alb,vec3(.32,.3,.28),door);}
  if(vFace>1.5)alb=vec3(.55,.54,.5);
 }else if(kind<7.5){
  // Stainless steel: bright sky reflection on top, dark underneath, sun glint.
  vec3 R=reflect(-V,N);
  if(vI.z>.5){vec3 col=mix(vec3(.25)*mix(1.,.06,uNight),skyAt(R)*1.1,.65)*vC/.63;float sp=pow(max(dot(R,uSun),0.),60.)*sh*3.;gl_FragColor=vec4(hazed(col*(.55+.45*sh)+uSunCol*sp,vW),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   return;}
  alb=vC;
 }else if(kind<8.5){
  vec2 g=fract(vF*vec2(5.,6.));alb=vec3(.04,.06,.1)+.05*step(.9,max(g.x,g.y))*det;gl=.8;tint=vec3(.05,.07,.12);refl=.9;
 }else if(kind<9.5){
  alb=vC*(.78+.22*step(.5,fract(vF.x*6.))*det+.11*(1.-det))*(.85+.15*fbm(vF*.8+seed*6.));
 }else if(kind<10.5){
  // Tree crowns: leafy clumps, darker inside.
  float n=fbm(vW.xz*1.3+vW.y*.7+seed*10.);
  float leaf=vn(vW.xz*3.3+vW.y*2.9+seed*20.)*.6+vn(vW.xz*8.1-vW.y*6.3+seed*7.)*.4;
  if(det>.3&&(leaf>.76||(1.-abs(dot(N,V))>.42&&leaf>.52)))discard; // gaps and a ragged outline near
  N=normalize(N+vec3(vn(vW.xz*5.7+vW.y*3.)-.5,vn(vW.zx*4.9-vW.y*2.)-.5,vn(vW.xz*6.3-vW.y*4.)-.5)*1.4*det);
  alb=vC*(.6+.8*n)*(.7+.6*leaf*det+.3*(1.-det));
  float ndl=dot(N,uSun)*.6+.4;
  vec3 c=alb*(uSunCol*max(ndl,0.)*sh+mix(uGround,uSky,N.y*.5+.5)*(.55+.45*n));
  gl_FragColor=vec4(hazed(c,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return;
 }else if(kind<11.5){
  // Vehicle bodies: a bus has its window band; cars a dark bumper line; paint has a little sheen.
  alb=vC;ao=1.;
  if(vS.z>8.){float gw=box2(vec2(.5,vF.y),vec2(0.,1.05),vec2(1.,2.3),aa);gw*=vFace<1.5?1.:0.;alb=mix(alb,vec3(.05),gw);gl=gw*.8;}
  else if(vS.z>3.)alb=mix(alb,vec3(.06),(1.-smoothstep(.1,.14,vF.y))*(vFace<1.5?1.:0.));
  if(vS.z<=8.&&vFace<1.5){vec3 R=reflect(-V,N);col0=skyAt(R)*.12*(vS.z>3.?1.:.3);}
 }else{
  alb=vC*(.85+.15*fbm(vF*.4));ao=1.;
  if(kind>12.5&&kind<13.5){
   // Car cabin: painted roof, glass all round with pillars at the corners.
   alb=vC;ao=1.;
   if(vFace<1.5){float pil=1.-box2(vec2(vF.x,.5),vec2(.12,0.),vec2(vFW-.12,1.),aa);gl=1.-pil;tint=vec3(.04,.05,.06);refl=.9;}
  }else if(kind>13.5&&kind<14.5){alb=vec3(.035);}
  else if(kind>14.5&&kind<15.5){alb=vC*(.82+.18*fbm(vW.xz*6.+vW.y*4.));}
  else if(kind>15.5&&kind<16.5){alb=vC*(.75+.35*vn(vec2(vW.y*3.,atan(vN.z,vN.x)*3.)+seed*9.));ao=1.;}
  else if(kind>16.5&&kind<17.5){
   // Crane lattice: chords along the edges, cross members and diagonals; see-through near.
   float fh=vFace>1.5?vS.z:vS.y,cs=min(vFW,fh),t=.1;
   vec2 g=vec2(vF.x,vFace>1.5?vF.y:vF.y)/cs;vec2 c2=fract(g);
   float chord=1.-box2(vec2(vF.x,.5),vec2(t,0.),vec2(vFW-t,1.),aa);
   float crs=1.-box2(vec2(.5,c2.y),vec2(0.,t/cs),vec2(1.,1.-t/cs),aa/cs);
   float diag=1.-smoothstep(t/cs,t/cs+(aa.x+aa.y)/cs,abs(c2.x-c2.y));
   float bar=max(chord,max(crs*step(vS.x,vS.y),diag));
   if(vI.z>.5)bar=max(chord,max(1.-box2(vec2(.5,fract(vF.x/cs)),vec2(0.,t/cs),vec2(1.,1.-t/cs),aa/cs),diag));
   if(det>.35&&bar<.5)discard;
   alb=vC;ao=1.;
  }else if(kind>17.5&&kind<18.5){
   // Billboard: a bold generic advert (colour field, white type bars, a product panel), steel behind.
   alb=vec3(.3,.3,.31);ao=1.;
   if(vFace<.5){
    vec2 q=vF/vec2(vFW,vS.y);
    vec3 bg=.45+.42*cos(h11(seed*3.)*6.283+vec3(0.,2.1,4.2));
    vec3 c=mix(bg*.7,bg*1.05,q.y);
    c=mix(c,vec3(.95,.94,.9),box2(q,vec2(.6,.14),vec2(.93,.86),aa/vec2(vFW,vS.y))*.9);
    c=mix(c,bg*.5,smoothstep(.17,.15,length((q-vec2(.765,.5))*vec2(vFW/vS.y,1.))*.5));
    for(int i=0;i<3;i++){float y0=.62-float(i)*.17,w0=.25+.25*h11(seed*7.+float(i));c=mix(c,vec3(.97),box2(q,vec2(.06,y0),vec2(.06+w0,y0+.09-float(i)*.02),aa/vec2(vFW,vS.y))*det);}
    float frame=1.-box2(q,vec2(.015,.03),vec2(.985,.97),aa/vec2(vFW,vS.y));
    alb=mix(c,vec3(.1),frame);
   }
  }else if(kind>18.5){
   // Building site: slabs and columns of a bare frame, dark open floors, green safety netting on part of it.
   float H=3.3;
   float slab=pulse(vF.y,H,0.,.32,aa.y),col=pulse(vF.x,6.,0.,.55,aa.x);
   alb=mix(vec3(.07,.07,.07),vec3(.64,.63,.6)*(.85+.2*fbm(vF*.4)),max(slab,col));
   float net=step(.45,h11(seed*5.))*step(vF.y,vS.y*(.45+.4*h11(seed*9.)));
   alb=mix(alb,vec3(.13,.3,.18)*(.85+.3*fbm(vF*vec2(.3,.8))),net*.85);
   if(vFace>1.5)alb=vec3(.55,.54,.5);
   ao=1.;
  }
 }
 vec3 col=lit(alb,N,ao,sh)+col0*sh;
 if(gl>0.)col=mix(col,glassOf(tint,N,V,sh,refl),gl);
 if(uNight>0.&&gl>0.){
  if(kind<3.5)col+=roomGlow(vF,seed,vFace,kind)*gl*uNight;
  else if(kind>10.5&&kind<11.5&&vFace<1.5)col+=vec3(.85,.92,1.)*.5*gl*uNight;// a bus's lit saloon, seen through its side windows
 }
 gl_FragColor=vec4(hazed(col,vW),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;

const GROUND_VERT=/* glsl */`
varying vec3 vW;
void main(){vec4 wp=modelMatrix*vec4(position,1.);vW=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}
`;
const GROUND_FRAG=/* glsl */`
${COMMON}
varying vec3 vW;
uniform vec4 uRX[64];uniform vec4 uRZ[64];uniform int uNX;uniform int uNZ;uniform vec4 uPark[24];uniform int uNP;
uniform vec2 uC;uniform vec4 uRiver;uniform vec4 uLot;uniform float uAvenue;
// Street lamps every 26 m along each street (night): a pool of light on the road and the pavement.
float lampPool(float s){float d=mod(s,26.)-13.;return exp(-d*d/28.);}
void main(){
 vec2 p=vW.xz-uC;
 vec3 V=normalize(cameraPosition-vW),N=vec3(0.,1.,0.);
 vec2 aa=fwidth(p)*.7+1e-4;
 float det=1.-smoothstep(.1,.5,max(aa.x,aa.y));
 float n=fbm(p*.35),n2=vn(p*3.1);
 // Land between the streets: worn concrete of alleys and yards.
 vec3 alb=vec3(.36,.345,.32)*(.8+.3*n);
 float road=0.,walk=0.,mark=0.,median=0.,lamp=0.;
 for(int i=0;i<64;i++){
  if(i>=uNX)break;vec4 r=uRX[i];
  if(p.x>r.x&&p.x<r.y){
   float inner=step(r.x+r.z,p.x)*step(p.x,r.y-r.z);road=max(road,inner);walk=max(walk,1.-inner);
   lamp=max(lamp,lampPool(p.y+r.x*.61));
   float mid=(r.x+r.y)*.5;
   if(r.w>.5){
    if(abs(mid-uAvenue)<1.){median=max(median,1.-step(1.2,abs(p.x-mid)));float lanes=abs(abs(p.x-mid)-6.2);mark=max(mark,(1.-smoothstep(.06,.06+aa.x,lanes))*step(.45,fract(p.y/9.)));}
    else mark=max(mark,(1.-smoothstep(.07,.07+aa.x,abs(p.x-mid)))*step(.5,fract(p.y/8.)));
   }
  }
 }
 for(int i=0;i<64;i++){
  if(i>=uNZ)break;vec4 r=uRZ[i];
  if(p.y>r.x&&p.y<r.y){
   float inner=step(r.x+r.z,p.y)*step(p.y,r.y-r.z);
   if(inner>.5){road=1.;walk=0.;median=0.;mark=0.;}else if(road<.5)walk=1.;
   lamp=max(lamp,lampPool(p.x+r.x*.61));
   if(r.w>.5&&inner>.5)mark=max(mark,(1.-smoothstep(.07,.07+aa.y,abs(p.y-(r.x+r.y)*.5)))*step(.5,fract(p.x/8.)));
   // Zebra crossings where the avenue meets a street.
  }
 }
 vec3 asphalt=vec3(.16,.16,.17)*(.85+.3*n)+.025*n2;
 vec3 pav=vec3(.5,.48,.45)*(.88+.2*n);
 vec2 g=fract(p/.4);pav*=1.-.12*det*step(.92,max(g.x,g.y));
 if(walk>.5)alb=pav;
 if(road>.5)alb=asphalt;
 if(median>.5)alb=vec3(.16,.27,.1)*(.75+.5*n2);
 if(mark>.5&&road>.5)alb=mix(alb,vec3(.78,.77,.72),det*.9+.1);
 for(int i=0;i<24;i++){if(i>=uNP)break;vec4 k=uPark[i];if(p.x>k.x&&p.x<k.z&&p.y>k.y&&p.y<k.w){alb=vec3(.18,.29,.11)*(.75+.5*fbm(p*.6));}}
 if(p.x>uLot.x&&p.x<uLot.z&&p.y>uLot.y&&p.y<uLot.w){vec2 q=fract(p/.6);alb=vec3(.6,.57,.52)*(.9+.12*n)*(1.-.1*det*step(.94,max(q.x,q.y)));}
 // The river: stone embankment, riverside road, murky water reflecting the sky.
 float rx=uRiver.x+uRiver.y*sin(p.y*uRiver.z+.6),dx=abs(p.x-rx);
 float sh=shadowAt(vW,N);
 vec3 col;
 if(dx<uRiver.w){
  vec2 q=p*vec2(.05,.012)+vec2(0.,uTime*.02);
  vec3 Nw=normalize(vec3((vn(q*9.)-.5)*.12,1.,(vn(q*7.+3.)-.5)*.12));
  vec3 R=reflect(-V,Nw);
  float fr=.03+.97*pow(1.-max(dot(Nw,V),0.),5.);
  vec3 water=vec3(.07,.075,.055);
  col=mix(water*(uSky*.8+uSunCol*.25),skyAt(R),clamp(fr,0.,1.))+uSunCol*pow(max(dot(R,uSun),0.),400.)*8.*sh;
  gl_FragColor=vec4(hazed(col,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return;
 }
 if(dx<uRiver.w+2.5)alb=vec3(.52,.5,.46)*(.8+.3*n);
 else if(dx<uRiver.w+16.)alb=vec3(.17,.17,.18)*(.85+.3*n);
 else if(dx<uRiver.w+20.)alb=vec3(.17,.28,.11)*(.8+.4*n2);
 col=lit(alb,N,1.,sh);
 col+=alb*uNight*vec3(1.,.6,.3)*(max(road,walk)*(.05+1.9*lamp)+.025);
 gl_FragColor=vec4(hazed(col,vW),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;

/* ---------------------------------------------------------------- component */

const SUN=new T.Vector3(Math.cos(47.1*Math.PI/180)*Math.cos(51*Math.PI/180),Math.sin(51*Math.PI/180),Math.sin(47.1*Math.PI/180)*Math.cos(51*Math.PI/180)).normalize();
const srgb=(r:number,g:number,b:number,k=1)=>new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace).multiplyScalar(k);
/** The city's light by day (sun, sky dome, ground bounce, haze = the panorama's horizon) and by night (a faint
 *  moon, the sky glow of the city itself, a denser haze matching the night sky's horizon). */
const DAY={sun:srgb(255,244,226,2.45),sky:srgb(150,170,205,.4),zenith:srgb(112,138,186,.72),ground:srgb(120,112,100,.22),haze:srgb(150,156,171,SKY_INTENSITY),fog:1/4300};
const NIGHT={sun:srgb(150,165,210,.05),sky:srgb(70,62,80,.05),zenith:srgb(8,10,20,SKY_NIGHT_INTENSITY),ground:srgb(90,70,60,.05),haze:srgb(94,66,58,SKY_NIGHT_INTENSITY),fog:1/3000};

export function CityScape(){
 const on=useCityOn();
 return on?<City/>:null;
}

function City(){
 const gl=useThree(s=>s.gl),camera=useThree(s=>s.camera);
 const W=plan.room.width,D=plan.room.depth,cx=W/2,cz=D/2;
 const ground=STREET-elevationOf(FLOOR.id);
 const built=useMemo(()=>{
  const city=buildCity(W,D);
  const shadowRT=new T.WebGLRenderTarget(4096,4096,{depthBuffer:true});
  shadowRT.depthTexture=new T.DepthTexture(4096,4096,T.UnsignedIntType);
  const uniforms={
   uSun:{value:SUN.clone()},uSunCol:{value:DAY.sun.clone()},uSky:{value:DAY.sky.clone()},uZenith:{value:DAY.zenith.clone()},
   uGround:{value:DAY.ground.clone()},uHaze:{value:DAY.haze.clone()},uFog:{value:DAY.fog},uTime:{value:0},uNight:{value:0},
   uShadow:{value:shadowRT.depthTexture},uShadowM:{value:new T.Matrix4()},uTexel:{value:1/4096},
  };
  // In the transparent list (its alpha is 1) so that it is drawn after the room, which hides most of it, and stays out
  // of the transmission pass: glassware is not worth five million triangles a second time.
  const mat=new T.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms,transparent:true});
  const group=new T.Group();group.position.set(cx,ground,cz);group.updateMatrix();group.matrixAutoUpdate=false;group.name='CityScape';
  const box=new T.BoxGeometry(1,1,1).translate(0,.5,0);
  const cyl=new T.CylinderGeometry(1,1,1,14,1).rotateZ(Math.PI/2);
  const wheel=new T.CylinderGeometry(1,1,1,10,1).rotateZ(Math.PI/2),ico=new T.IcosahedronGeometry(1,1),icoN=new T.IcosahedronGeometry(1,3),trunk=new T.CylinderGeometry(.62,1,1,9,1).translate(0,.5,0);
  const meshes=[city.B.mesh(box,mat),city.TANK.mesh(cyl,mat),city.TREE.mesh(ico,mat),city.TREEN.mesh(icoN,mat),city.TRUNK.mesh(trunk,mat),city.CAR.mesh(box,mat),city.WHEEL.mesh(wheel,mat)];
  for(const m of meshes){m.renderOrder=-10;group.add(m);} // before curtains and panes
  for(const g of [box,cyl,wheel,ico,icoN,trunk])g.dispose(); // each batch keeps its own copy
  // Ground: one big plane; streets, river and parks drawn by its shader.
  const pack=(list:{a:number,b:number,major:boolean,walk:number}[])=>{const a=list.slice(0,64).map(r=>new T.Vector4(r.a,r.b,r.walk,r.major?1:0));while(a.length<64)a.push(new T.Vector4(0,0,0,0));return a;};
  const parks=city.parks.slice(0,24).map(p=>new T.Vector4(...p));while(parks.length<24)parks.push(new T.Vector4());
  const gmat=new T.ShaderMaterial({vertexShader:GROUND_VERT,fragmentShader:GROUND_FRAG,uniforms:{...uniforms,
   uRX:{value:pack(city.xs)},uRZ:{value:pack(city.zs)},uNX:{value:Math.min(64,city.xs.length)},uNZ:{value:Math.min(64,city.zs.length)},
   uPark:{value:parks},uNP:{value:Math.min(24,city.parks.length)},uC:{value:new T.Vector2(cx,cz)},
   uRiver:{value:new T.Vector4(RIVER.x,RIVER.amp,RIVER.freq,RIVER.half)},uLot:{value:new T.Vector4(-city.hx,-city.hz,city.hx,city.hz)},uAvenue:{value:city.hx+17}}});
  const plane=new T.Mesh(new T.PlaneGeometry(60000,60000).rotateX(-Math.PI/2),gmat);
  plane.position.set(cx,ground,cz);plane.updateMatrix();plane.matrixAutoUpdate=false;plane.frustumCulled=false;plane.raycast=()=>{};plane.name='CityGround';
  // Sun shadows of the static city: one depth render from the sun.
  const shadowScene=new T.Scene(),depth=new T.MeshDepthMaterial();
  const sg=new T.Group();sg.position.copy(group.position);sg.updateMatrix();sg.matrixAutoUpdate=false;shadowScene.add(sg);
  for(const m of meshes.slice(0,5)){const c=new T.InstancedMesh(m.geometry,depth,m.count);c.instanceMatrix=m.instanceMatrix;c.frustumCulled=false;sg.add(c);}
  const S=1300,cam=new T.OrthographicCamera(-S,S,S,-S,1,6000);
  cam.position.set(cx,ground,cz).addScaledVector(SUN,3000);cam.lookAt(cx,ground,cz);cam.updateMatrixWorld();cam.updateProjectionMatrix();
  uniforms.uShadowM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  return {group,plane,uniforms,mat,gmat,shadowRT,shadowScene,cam,depth,meshes};
 },[W,D,cx,cz,ground]);

 useEffect(()=>{
  const {shadowRT,shadowScene,cam}=built;
  const prev=gl.getRenderTarget();gl.setRenderTarget(shadowRT);gl.clear();gl.render(shadowScene,cam);gl.setRenderTarget(prev);
  const pc=camera as T.PerspectiveCamera,far=pc.far;pc.far=40000;pc.updateProjectionMatrix();
  (window as any).__city=built;
  return()=>{pc.far=far;pc.updateProjectionMatrix();delete (window as any).__city;};
 },[built,gl,camera]);
 useEffect(()=>()=>{built.shadowRT.dispose();built.mat.dispose();built.gmat.dispose();built.depth.dispose();for(const m of built.meshes)m.geometry.dispose();built.plane.geometry.dispose();},[built]);
 const mode=useLightingMode(s=>s.mode);
 useEffect(()=>{const L=mode==='dark'?NIGHT:DAY,u=built.uniforms;
  u.uSunCol.value.copy(L.sun);u.uSky.value.copy(L.sky);u.uZenith.value.copy(L.zenith);u.uGround.value.copy(L.ground);u.uHaze.value.copy(L.haze);
  u.uFog.value=L.fog;u.uNight.value=mode==='dark'?1:0;},[built,mode]);
 useFrame(({clock})=>{built.uniforms.uTime.value=filmTime()??clock.elapsedTime;});
 return <><primitive object={built.group}/><primitive object={built.plane}/></>;
}
