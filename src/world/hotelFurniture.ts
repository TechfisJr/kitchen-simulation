import * as T from 'three';
import type {PlanItem} from '../data/layout';
import type {Builder} from './Furniture';
import {pbr,stainless} from './pbr';
import {FLOOR} from '../data/building';
import {bookRun,bookPile,minibarTop,hashStr} from './props';

/* =====================================================================
 * Pieces of the upper floors and the basement (OM SOLAVITA 11.14): hotel rooms, spa, gym,
 * sound healing, meeting rooms, penthouse, roof garden and the service basement.
 * Built to the drawing sizes, local +z = front (foot of a bed, door of a cabinet).
 * Same finish language as the lobby (lobbyFurniture.ts): near-black oak, stone tops with
 * gold veins, warm LED, brass details; white percale bedding, camel velvet headboards, navy runners.
 * ===================================================================== */

export const hotelTypes=new Set(['bed','nightstand','wardrobe','bathtub','shower','tv_console','writing_desk','luggage_bench','minibar',
 'massage_bed','treadmill','exercise_bike','weight_rack','gym_bench','floor_mat','meeting_table','aquarium_cabinet','fridge',
 'car','locker_bank','machine','water_tank','tree_planter','sun_lounger','vanity_mirror']);

const gold='#b99a58';

/* ---------- finishes ("h:" tokens) ----------
 * Photographic sets from public/assets/pbr: cotton percale and linen for bedding, camel velvet
 * for the upholstered headboards, navy velvet runners, terry towelling, gym rubber, teak. */
const cache=new Map<string,T.MeshStandardMaterial>();
const make:Record<string,()=>T.MeshStandardMaterial>={
 sheet:()=>pbr('rough_linen',{color:'#f4f1ea',roughness:.95,sheen:.55,sheenColor:'#ffffff',sheenRoughness:.8,normalScale:.3,period:.4}),
 duvet:()=>pbr('rough_linen',{color:'#efe9de',roughness:.96,sheen:.6,sheenColor:'#ffffff',sheenRoughness:.7,normalScale:.55,period:.7}),
 runner:()=>pbr('velour_velvet',{color:'#1d2840',roughness:.85,sheen:1,sheenColor:'#5d6f9c',sheenRoughness:.4,normalScale:.8}),
 head:()=>pbr('velour_velvet',{color:'#8d7556',roughness:.85,sheen:1,sheenColor:'#d6bd8e',sheenRoughness:.45,normalScale:.8}),
 cushion:()=>pbr('velour_velvet',{color:'#a8803f',roughness:.8,sheen:1,sheenColor:'#e8c77e',sheenRoughness:.35,normalScale:.8}),
 towel:()=>pbr('rough_linen',{color:'#f1ece2',roughness:1,sheen:.5,sheenColor:'#ffffff',sheenRoughness:.9,normalScale:1.3,period:.18}),
 leather:()=>pbr('brown_leather',{color:'#2b2421',roughness:.5,clearcoat:.2,clearcoatRoughness:.45,period:.45}),
 cream:()=>pbr('leather_white',{color:'#ddd1bb',roughness:.55,clearcoat:.15,clearcoatRoughness:.5,period:.45}),
 rubber:()=>pbr('anti_skid_tiles',{color:'#1b1c1e',roughness:.85,normalScale:.35,period:.25}),
 mat:()=>pbr('rough_linen',{color:'#c9ba98',roughness:1,sheen:.5,sheenColor:'#efe2c2',sheenRoughness:.8,normalScale:.9,period:.5}),
 yoga:()=>pbr('anti_skid_tiles',{color:'#4c5f55',roughness:.8,normalScale:.25,period:.2}),
 teak:()=>pbr('oak_wood_planks',{color:'#86613f',roughness:.55,clearcoat:.2,clearcoatRoughness:.5,period:1.2}),
 planter:()=>pbr('terrazzo_tiles',{color:'#7a766e',roughness:.8,period:1.4}),
 lacquer:()=>pbr('brushed_steel',{color:'#3b3f44',roughness:.4,normalScale:.15,period:.6}),
 shade:()=>{const m=pbr('rough_linen',{color:'#eedcb8',roughness:.9,side:T.DoubleSide,normalScale:.4,period:.3}).clone();m.emissive=new T.Color('#ffc977');m.emissiveIntensity=.45;return m;},
 walnut:()=>pbr('american_walnut_veneer',{color:'#5b3a26',roughness:.4,clearcoat:.4,clearcoatRoughness:.25}),
 khaki:()=>pbr('velour_velvet',{color:'#7b6647',roughness:.88,sheen:1,sheenColor:'#cbb185',sheenRoughness:.5,normalScale:.6}),
 olive:()=>pbr('velour_velvet',{color:'#5a5a2c',roughness:.85,sheen:1,sheenColor:'#a8a465',sheenRoughness:.45,normalScale:.7}),
 pad:()=>pbr('velour_velvet',{color:'#6e5c49',roughness:.88,sheen:.8,sheenColor:'#b49c7c',sheenRoughness:.55,normalScale:.6}),
 linenpad:()=>pbr('rough_linen',{color:'#d6c9ae',roughness:.95,sheen:.4,sheenColor:'#f3e8cf',sheenRoughness:.8,normalScale:.6,period:.4}),
 solid:()=>new T.MeshPhysicalMaterial({color:'#efede8',roughness:.28,clearcoat:.35,clearcoatRoughness:.2}),
 chrome:()=>new T.MeshStandardMaterial({color:'#d9dadb',metalness:1,roughness:.12}),
 ink:()=>new T.MeshStandardMaterial({color:'#0d0b0a',roughness:.7}),
 glass:()=>new T.MeshPhysicalMaterial({color:'#24343a',roughness:.04,metalness:.25,clearcoat:1,clearcoatRoughness:.02,transparent:true,opacity:.6}),
 clearglass:()=>new T.MeshPhysicalMaterial({color:'#dfeeee',roughness:.02,metalness:.1,clearcoat:1,clearcoatRoughness:.02,transparent:true,opacity:.14,depthWrite:false}),
 water:()=>new T.MeshStandardMaterial({color:'#8fbcb0',emissive:'#0f2e2a',emissiveIntensity:.25,roughness:.1,transparent:true,opacity:.1,depthWrite:false}),
 // Planted tanks are shot against a dark back: deep green-black, a little light bleeding down from the hood.
 aquaback:()=>new T.MeshStandardMaterial({color:'#132826',emissive:'#0b2422',emissiveIntensity:.45,roughness:.7}),
 steel:()=>stainless('#c9cfce',.28),
 steelgrey:()=>new T.MeshStandardMaterial({color:'#8b9194',metalness:.55,roughness:.42}),
 firered:()=>new T.MeshPhysicalMaterial({color:'#b2211b',roughness:.32,clearcoat:.6,clearcoatRoughness:.2}),
 genset:()=>new T.MeshStandardMaterial({color:'#c6c0b0',metalness:.2,roughness:.55}),
 frp:()=>new T.MeshPhysicalMaterial({color:'#2f6c78',roughness:.45,clearcoat:.3,clearcoatRoughness:.4}),
 screen:()=>new T.MeshPhysicalMaterial({color:'#050607',roughness:.06,metalness:.3,clearcoat:1,clearcoatRoughness:.02}),
 soil:()=>new T.MeshStandardMaterial({color:'#2b231b',roughness:1}),
};
/** Material for an "h:" token, or null for an unknown name. */
export function hotelMaterial(token:string){
 let m=cache.get(token);if(m)return m;const f=make[token];if(!f)return null;
 m=f();cache.set(token,m);return m;
}
const rnd=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s);};

/* ---------- guest rooms (sample photos assets/sample_assets/other-floor) ----------
 * Floors 4-8: Indochine heritage rooms: walnut four-post beds with a cream upholstered headboard,
 * walnut nightstands, ginger-jar lamps (photos 8, 16, 21).
 * Floors 9-11: black oak platform beds, white percale with a khaki runner, upholstered headboard wall,
 * round drum nightstands with stone tops, black gourd lamps with linen drums (photos 2, 12, 13, 17, 18, 23).
 * Joinery everywhere: floor-to-cornice raised-panel cabinets, open shelves lit by LED strips. */
const HERITAGE=FLOOR.number>=4&&FLOOR.number<=8;
const WOOD=HERITAGE?'h:walnut':'black';
/** Items that cut themselves at the 1.05 m datum of the cutaway views instead of being squashed. */
export const cutAware=new Set(['bed','tv_console','wardrobe','wc_lavabo','shower','bathtub','tree_planter','nightstand','writing_desk']);

/** Raised panel front on the +z face (as the lobby cabinets). */
function front(b:Builder,x:number,y:number,z:number,w:number,h:number,knob=0,m=WOOD){
 b.box([x,y,z],[w-.008,h-.008,.02],m);const f=.04;
 for(const s of [-1,1]){b.box([x+s*(w/2-f/2-.004),y,z+.012],[f,h-.008,.008],m);b.box([x,y+s*(h/2-f/2-.004),z+.012],[w-f*2,f,.008],m);}
 if(knob)b.box([x+knob*(w/2-.05),y,z+.03],[.014,Math.min(.3,h*.4),.014],gold);
}
/** Box clipped at height C (cutaway views); skipped when it starts above. */
function cbox(b:Builder,C:number,p:number[],s:number[],m:string){
 const y0=p[1]-s[1]/2,y1=Math.min(p[1]+s[1]/2,C);if(y1-y0<.01)return;b.box([p[0],(y0+y1)/2,p[2]],[s[0],y1-y0,s[2]],m);
}
/** Black glazed gourd, brass neck, linen drum lit from inside. */
function lampGourd(b:Builder,x:number,y:number,z:number,k=1){
 b.lathe([x,y,z],[[0,0],[.06*k,0],[.075*k,.03*k],[.1*k,.12*k],[.06*k,.21*k],[.02*k,.23*k],[0,.23*k]],'gl:#151312',36);
 b.cyl([x,y+.25*k,z],.008*k,.008*k,.05*k,gold);
 b.lathe([x,y+.26*k,z],[[.14*k,0],[.12*k,.22*k],[.115*k,.22*k],[.135*k,0]],'h:shade',40);b.cyl([x,y+.32*k,z],.05*k,.05*k,.1*k,'led');
}
/** Blue-and-white ginger jar with a pleated ivory shade (heritage rooms). */
function lampJar(b:Builder,x:number,y:number,z:number,k=1){
 b.cyl([x,y+.015*k,z],.07*k,.075*k,.03*k,WOOD);
 b.lathe([x,y+.03*k,z],[[0,0],[.06*k,0],[.1*k,.05*k],[.115*k,.13*k],[.09*k,.21*k],[.05*k,.24*k],[.04*k,.26*k],[0,.26*k]],'porcelain',40);
 for(const t of [.07,.18])b.cyl([x,y+(.03+t)*k,z],.112*k*(t<.1?1:.93),.112*k*(t<.1?.97:1),.025*k,'gl:#294a86');
 b.cyl([x,y+.31*k,z],.008*k,.008*k,.06*k,gold);
 const n=28;
 const g=new T.LatheGeometry([[.16*k,0],[.11*k,.2*k],[.105*k,.2*k],[.155*k,0]].map(([u,v])=>new T.Vector2(u,v)),n*2);
 const a=g.getAttribute('position');for(let i=0;i<a.count;i++){const ang=Math.atan2(a.getZ(i),a.getX(i)),r=1+.06*Math.abs(Math.sin(ang*n/2));a.setX(i,a.getX(i)*r);a.setZ(i,a.getZ(i)*r);}g.computeVertexNormals();
 b.add2(g,[x,y+.34*k,z],'h:shade');b.cyl([x,y+.4*k,z],.05*k,.05*k,.1*k,'led');
}
function pillows(b:Builder,w:number,head:number,top:number,twin:boolean,accent:string){
 // Euro shams standing against the headboard, sleeping pillows leaning on them, one accent cushion in front.
 const n=twin?1:2;
 for(let i=0;i<n;i++){const x=n===1?0:(i-.5)*w/2;
  b.pillow([x,top+.3,head+.13],[Math.min(.68,w/n-.06),.6,.2],'h:sheet',[-.16,0,0]);
  b.pillow([x,top+.22,head+.32],[Math.min(.66,w/n-.1),.44,.19],'h:sheet',[-.42,0,0]);}
 b.pillow([0,top+.17,head+.5],twin?[.48,.3,.15]:[.6,.34,.16],accent,[-.3,0,0]);
}
function bedModern(b:Builder,it:PlanItem,C:number){
 const {w,d}=it,twin=it.style==='twin'||w<1.3,top=.6,head=-d/2;
 // Black oak platform on a recessed plinth, mattress, duvet draped over the sides and foot.
 b.box([0,.05,.02],[w-.16,.1,d-.16],'black');b.box([0,.24,0],[w+.08,.28,d+.04],'black');
 b.soft([0,.49,0],[w-.02,.22,d-.06],'h:sheet');b.soft([0,.52,.19],[w+.04,.2,d-.38],'h:duvet');
 b.soft([0,top+.035,head+.42],[w+.02,.07,.22],'h:sheet');
 // Khaki runner across the foot, hanging over both sides.
 const rw=Math.min(.62,d*.3),rz=d/2-rw/2-.2;b.soft([0,top+.045,rz],[w+.08,.03,rw],'h:khaki');
 for(const s of [-1,1])b.soft([s*(w/2+.035),.52,rz],[.025,.2,rw],'h:khaki');
 pillows(b,w,head,top,twin,'h:khaki');
 // Headboard wall: black oak panel with an upholstered inset, capped.
 const hh=Math.min(C,1.3);cbox(b,C,[0,.65,head-.06],[w+.5,1.3,.05],'black');
 const p1=Math.min(1.18,C-.01);if(p1>.7)b.soft([0,(.66+p1)/2,head-.02],[w+.1,p1-.66,.06],'h:pad');
 if(hh>=1.3)b.box([0,1.3,head-.05],[w+.56,.04,.08],'black');
}
function bedHeritage(b:Builder,it:PlanItem,C:number){
 const {w,d}=it,twin=it.style==='twin'||w<1.3,top=.64,head=-d/2,W='h:walnut',q=.075,hb=Math.min(1.2,C-.02);
 for(const s of [-1,1]){const x=s*(w/2-q/2);
  // Four square posts (taller at the head), side rails, turned caps.
  b.box([x,.27,d/2-q/2],[q,.54,q],W);b.box([x,.56,d/2-q/2],[q+.025,.03,q+.025],W);
  cbox(b,C,[x,.64,head+q/2],[q,1.28,q],W);if(C>1.3)b.box([x,1.3,head+q/2],[q+.025,.035,q+.025],W);
  b.box([s*(w/2-.03),.34,0],[.05,.15,d-.12],W);}
 // Low panelled footboard.
 b.box([0,.37,d/2-.035],[w-q*2,.3,.03],W);b.box([0,.37,d/2-.016],[w-.34,.18,.012],W);b.box([0,.535,d/2-.04],[w-q*2,.035,.06],W);
 // Slats, mattress, duvet tucked between the rails.
 b.box([0,.4,0],[w-.1,.04,d-.1],W);b.soft([0,.53,0],[w-.1,.22,d-.12],'h:sheet');b.soft([0,.565,.14],[w-.05,.17,d-.34],'h:duvet');
 b.soft([0,top+.04,head+.42],[w-.06,.07,.22],'h:sheet');
 pillows(b,w-.08,head+.04,top,twin,'h:olive');
 // Headboard: walnut frame round a cream linen panel, carved crest on top.
 b.box([0,(.45+hb)/2,head+.035],[w-q*2,hb-.45,.03],W);
 if(hb>.8)b.soft([0,(.7+hb-.08)/2,head+.06],[w-.3,hb-.08-.7,.04],'h:linenpad');
 if(C>1.3){b.box([0,1.22,head+.035],[w+.02,.05,.07],W);b.box([0,1.27,head+.035],[w*.42,.05,.05],W);b.box([0,1.315,head+.035],[w*.2,.04,.04],W);}
}
function nightstand(b:Builder,w:number,d:number,h:number){
 if(HERITAGE){
  for(const s of [-1,1])for(const t of [-1,1])b.box([s*(w/2-.03),.07,t*(d/2-.03)],[.04,.14,.04],WOOD);
  b.box([0,(h+.14)/2,0],[w,h-.14,d],WOOD);front(b,0,h-.11,d/2,w-.04,.16,0);b.box([0,h-.11,d/2+.03],[.1,.014,.014],gold);
  b.box([0,h+.01,0],[w+.03,.02,d+.03],WOOD);lampJar(b,0,h+.02,-.02,.95);return;}
 // Round drum in black oak with a stone top and a shadow groove.
 const r=Math.min(w,d)/2-.01;b.cyl([0,(h-.03)/2,0],r*.92,r,h-.03,'black');b.cyl([0,h*.55,0],r*.96,r*.96,.012,'h:ink');
 b.cyl([0,h-.015,0],r+.01,r+.01,.03,'top');lampGourd(b,0,h,-.02,.9);
}
/** Books and vases on a lit shelf (y = shelf top), spread over width w at depth z. */
function shelfDress(b:Builder,x0:number,w:number,y:number,z:number,seed:number){
 let x=x0+.04;
 while(x<x0+w-.12){const r=rnd(seed+x*13);
  if(r<.55){const e=Math.min(x0+w-.05,x+.12+rnd(seed+x*5)*.2);bookRun(b,x,e,y,z,.2,.36,Math.round(seed*31+x*977));x=e+.06;}
  else if(r<.8){b.lathe([x+.07,y,z],[[0,0],[.05,0],[.075,.06],[.07,.14],[.03,.2],[.035,.23],[0,.23]],rnd(seed+x)<.5?'porcelain':'gl:#1c1a18',28);x+=.18;}
  else if(x+.3<x0+w){bookPile(b,x+.16,y,z,.2,.3,Math.round(seed*13+x*331));x+=.32;}
  else x+=.1;}
}
/** Built-in TV wall: base cabinets, TV recess, lit open shelves either side, cornice. */
function tvWall(b:Builder,w:number,d:number,h:number,C:number){
 const H=Math.min(h,C),tvw=Math.min(1.4,w*.55),side=(w-.12-tvw)/2,bays=side>=.35;
 cbox(b,C,[0,h/2,-d/2+.02],[w,h,.04],WOOD);for(const s of [-1,1])cbox(b,C,[s*(w/2-.03),h/2,0],[.06,h,d],WOOD);
 b.box([0,.04,0],[w-.1,.08,d-.06],'h:ink');b.box([0,.32,-.01],[w-.12,.48,d-.04],WOOD);
 const n=Math.max(2,Math.round((w-.12)/.55));for(let i=0;i<n;i++)front(b,-(w-.12)/2+(i+.5)*(w-.12)/n,.32,d/2-.03,(w-.12)/n-.01,.44,i%2?-1:1);
 b.box([0,.575,0],[w-.1,.03,d],'top');
 if(bays)for(const s of [-1,1]){const cx=s*(tvw/2+side/2);cbox(b,C,[s*tvw/2,h/2,0],[.04,h,d-.02],WOOD);
  for(const y of [1.0,1.4,1.8,2.2]){if(y+.02>H)continue;b.box([cx,y,0],[side,.025,d-.06],WOOD);b.box([cx,y-.018,d/2-.07],[side-.04,.008,.012],'led');shelfDress(b,cx-side/2,side,y+.0125,-.04,y*17+s*3);}
  if(H>.62)shelfDress(b,cx-side/2,side,.59,-.04,s*11);}
 if(H>=1.62){b.box([0,1.2,-d/2+.06],[tvw,.8,.035],'#0c0d0f');b.box([0,1.2,-d/2+.08],[tvw-.03,.77,.004],'h:screen');}
 if(!bays&&H>=2.1)for(const y of [1.8,2.2]){b.box([0,y,0],[w-.12,.025,d-.06],WOOD);b.box([0,y-.018,d/2-.07],[w-.16,.008,.012],'led');shelfDress(b,-(w-.12)/2,w-.12,y+.0125,-.04,y*29);}
 if(h<=C){b.box([0,h-.04,.02],[w+.06,.08,d+.04],WOOD);b.box([0,h-.1,.03],[w+.02,.03,d+.02],WOOD);}
}
/** Low TV console where the joinery would block the glazing. */
function tvLow(b:Builder,w:number,d:number,C:number){
 b.box([0,.06,0],[w-.08,.12,d-.06],'h:ink');b.box([0,.3,0],[w,.36,d],WOOD);for(let i=0;i<3;i++)front(b,-w/3+i*w/3,.3,d/2,w/3-.02,.32,0);b.box([0,.49,0],[w+.02,.025,d+.02],'top');
 if(C>1.7){b.box([0,1.32,-d/2+.03],[Math.min(1.45,w*.75),.82,.04],'#0c0d0f');b.box([0,1.32,-d/2+.052],[Math.min(1.41,w*.75-.04),.78,.004],'h:screen');}
 b.skin([w*.36,.5,0],[[0,0],[.05,0],[.06,.02],[.09,.1],[.09,.16],[.05,.24],[.03,.27],[.04,.29]],'sk:vase_satsuma',36);
}
function wardrobe(b:Builder,w:number,d:number,h:number,C:number){
 const H=Math.min(h,C),n=Math.max(2,Math.round(w/.5));
 b.box([0,.05,0],[w-.02,.1,d-.06],'h:ink');cbox(b,C,[0,h/2+.05,-.01],[w,h-.1,d-.02],WOOD);
 const dh=Math.min(h-.26,H-.12);for(let i=0;i<n;i++)front(b,-w/2+(i+.5)*w/n,.1+dh/2+.02,d/2-.02,w/n-.01,dh,0);
 for(let i=0;i<n;i+=2)if(i+1<n)for(const s of [-1,1])b.box([-w/2+(i+1)*w/n+s*.03,Math.min(1.05,H-.08),d/2+.012],[.014,.28,.014],gold);
 if(h<=C){b.box([0,h-.04,0],[w+.06,.08,d+.04],WOOD);b.box([0,h-.1,.01],[w+.02,.03,d+.02],WOOD);}
}
/** Stone vanity: solid-surface top with a trough basin, panelled drawers floating over a light line,
 *  tall mirrors with vertical LED strips (photos 4, 9). */
function vanity(b:Builder,w:number,d:number,C:number){
 const n=w>=.95?2:1;
 b.box([0,.6,-.02],[w-.04,.46,d-.06],WOOD);for(let i=0;i<n;i++)front(b,-w/2+(i+.5)*w/n,.6,d/2-.04,w/n-.03,.42,0);
 b.box([0,.36,d/2-.08],[w-.1,.008,.02],'led');b.box([0,.845,0],[w,.05,d],'h:solid');
 for(let i=0;i<n;i++){const x=n===1?0:(i-.5)*w/2;b.box([x,.869,.03],[Math.min(.46,w/n-.12),.003,d*.5],'#d6d3cc');
  b.cyl([x,.95,-d/2+.07],.012,.012,.16,'h:chrome');b.box([x,1.02,-d/2+.12],[.022,.022,.11],'h:chrome');
  if(C>1.9){b.box([x,1.5,-d/2-.005],[Math.min(.6,w/n-.2),.9,.012],'mirror');for(const s of [-1,1])b.box([x+s*(Math.min(.6,w/n-.2)/2+.035),1.5,-d/2+.005],[.03,.9,.02],'led');}}
 b.soft([w/2-.16,.895,.04],[.22,.045,.3],'h:towel');b.soft([w/2-.16,.94,.04],[.21,.045,.29],'h:towel');
 b.lathe([-w/2+.12,.87,-.02],[[0,0],[.03,0],[.032,.12],[.012,.15],[0,.15]],'gl:#1c1a18',20);
}
function bathtub(b:Builder,w:number,d:number,h:number,C:number){
 // Freestanding oval tub: turned profile stretched to the drawing footprint, wooden bridge with rolled towels,
 // floor-standing filler (photos 3, 5, 9, 14).
 const g=new T.LatheGeometry([[0,0],[.42,0],[.47,.08],[.5,.4],[.5,h-.02],[.47,h],[.44,h-.02],[.44,.12],[0,.1]].map(([x,y])=>new T.Vector2(x,y)),56);
 g.scale(w/1,1,d/1);b.add2(g,[0,0,0],'porcelain');
 const water=new T.CylinderGeometry(.43,.43,.01,48);water.scale(w/1,1,d/1);b.add2(water,[0,h-.18,0],'gl:#b8cbc8');
 const along=w>=d,L=Math.max(w,d);
 if(along){b.box([L*.18,h+.015,0],[.24,.025,d*.95],WOOD);for(const o of [-.06,.06])b.cyl([L*.18,h+.07,o],.045,.045,.2,'h:towel',[0,0,Math.PI/2]);}
 else{b.box([0,h+.015,L*.18],[w*.95,.025,.24],WOOD);for(const o of [-.06,.06])b.cyl([o,h+.07,L*.18],.045,.045,.2,'h:towel',[Math.PI/2,0,0]);}
 const fx=along?-w/2-.14:0,fz=along?0:-d/2-.14,fh=Math.min(h+.28,C);
 b.cyl([fx,fh/2,fz],.018,.02,fh,'h:chrome');if(C>h+.25){b.box([fx+(along?.08:0),h+.26,fz+(along?0:.08)],along?[.16,.022,.022]:[.022,.022,.16],'h:chrome');}
 b.cyl([fx,.005,fz],.07,.07,.01,'h:chrome');
}
function shower(b:Builder,w:number,d:number,C:number){
 const gh=Math.min(2,C-.02);b.box([0,.03,0],[w,.06,d],'top');
 for(const s of [-1,1])b.box([s*(w/2-.005),.06+gh/2,0],[.01,gh,d],'gl:#dfe8e6');b.box([0,.06+gh/2,d/2-.005],[w*.55,gh,.01],'gl:#dfe8e6');
 b.box([0,.05,d/2-.02],[w,.012,.03],'h:chrome');
 if(C>2.1){b.box([0,2.06,d/2],[w,.02,.02],'h:chrome');b.cyl([0,2.05,-d/2+.3],.12,.12,.012,'h:chrome');b.cyl([0,2.12,-d/2+.15],.01,.01,.3,'h:chrome',[Math.PI/2,0,0]);}
 b.cyl([w/2-.15,1.1,-d/2+.03],.012,.012,.5,'h:chrome');b.box([-w/2+.2,1.1,-d/2+.06],[.25,.02,.1],'top');
}
function writingDesk(b:Builder,w:number,d:number,h:number){
 b.box([0,h-.02,0],[w,.04,d],WOOD);b.box([0,h-.09,-.02],[w-.1,.1,d-.08],WOOD);front(b,w/4,h-.09,d/2-.04,w/2-.14,.09,0);
 for(const s of [-1,1])for(const t of [-1,1])b.box([s*(w/2-.04),(h-.1)/2,t*(d/2-.04)],[.045,h-.1,.045],WOOD);
 b.box([-w*.08,h+.003,.02],[Math.min(.6,w*.45),.006,.38],'h:leather');b.box([-w*.08,h+.012,.04],[.21,.012,.29],'#f1ede4');
 HERITAGE?lampJar(b,w/2-.18,h,-d/2+.15,.85):lampGourd(b,w/2-.18,h,-d/2+.15,.85);
}
/* ---------- service and gym equipment ---------- */
const prof=(pts:number[][])=>{const s=new T.Shape();pts.forEach(([u,v],i)=>i?s.lineTo(u,v):s.moveTo(u,v));s.closePath();return s;};
/** Side profile (u = local z, v = height) extruded across local x, centred. */
function sideExtrude(sh:T.Shape,depth:number,bevel:number){
 const g=new T.ExtrudeGeometry(sh,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:4,curveSegments:16});
 g.translate(0,0,-depth/2);g.rotateY(-Math.PI/2);return g;// shape u → local +z
}
/** Compact delivery van (drawing: "Xe chở hàng Xanh SM 3767 x 1780 x 1790"), front = +z. Plain teal livery, no marks. */
function van(b:Builder,w:number,d:number){
 const L=d-.04,z0=-L/2,z1=L/2,paint='gl:#1d9aa5',W=w-.12;
 // Body: tall box with a raked windscreen and a short sloping bonnet.
 b.add2(sideExtrude(prof([[z0,.32],[z0,1.72],[z0+.06,1.77],[z1-1.15,1.77],[z1-.55,1.12],[z1-.06,.98],[z1,.8],[z1,.32]]),W-.1,.05),[0,0,0],paint);
 // Glass: windscreen, front side windows, rear doors.
 b.add2(sideExtrude(prof([[z1-1.13,1.7],[z1-.58,1.14],[z1-.62,1.12],[z1-1.18,1.12],[z1-1.18,1.7]]),W+.02,0),[0,0,0],'h:glass');
 b.box([0,1.4,z0-.012],[W*.8,.4,.01],'h:glass');b.box([0,1.05,z0-.016],[.008,1.3,.012],'h:ink');
 // Sliding-door and panel seams, mirrors, bumpers, lights, plate.
 for(const s of [-1,1]){const x=s*(W/2+.012);
  b.box([x,1.05,z1-1.25],[.01,1.2,.012],'h:ink');b.box([x,1.05,z1-2.25],[.01,1.2,.012],'h:ink');b.box([x,1.0,z1-1.9],[.03,.025,.16],'h:chrome');
  b.box([s*(W/2+.1),1.28,z1-1.1],[.14,.16,.06],paint);b.box([s*(W/2+.1),1.28,z1-1.07],[.12,.13,.01],'mirror');
  b.box([s*(W/2-.2),.88,z1+.005],[.32,.1,.02],'led');b.box([s*(W/2-.12),.95,z0-.012],[.12,.36,.02],'#8a1414');}
 b.box([0,.4,z1+.01],[W+.04,.18,.08],'h:ink');b.box([0,.4,z0-.01],[W+.04,.18,.08],'h:ink');
 b.box([0,.72,z1+.008],[W*.55,.14,.02],'h:ink');b.box([0,.45,z1+.055],[.52,.11,.008],'#e9e6dc');b.box([0,.62,z0-.03],[.52,.11,.008],'#e9e6dc');
 b.box([0,.25,0],[W-.2,.14,L-.6],'h:ink');
 for(const sx of [-1,1])for(const sz of [-1,1]){const z=sz>0?z1-.78:z0+.72;
  b.cyl([sx*(W/2-.11),.32,z],.32,.32,.22,'h:rubber',[0,0,Math.PI/2]);b.cyl([sx*(W/2+.005),.32,z],.19,.19,.02,'h:steelgrey',[0,0,Math.PI/2]);b.cyl([sx*(W/2+.012),.32,z],.06,.06,.02,'h:ink',[0,0,Math.PI/2]);}
}
/** Refrigeration by the drawing name: reach-in cabinets, wine cooler, domestic fridge, waste fridge. */
function fridge(b:Builder,it:PlanItem){
 const {w,d,h}=it,n=it.name;
 b.box([0,.06,0],[w-.06,.12,d-.08],'h:ink');for(const s of [-1,1])for(const t of [-1,1])b.cyl([s*(w/2-.07),.05,t*(d/2-.08)],.025,.03,.1,'h:chrome');
 if(/rượu/i.test(n)){
  // Wine cooler: black cabinet, glass door, lit racks of bottles.
  b.box([0,h/2+.06,-.02],[w,h-.12,d-.04],'h:ink');b.box([0,h/2+.06,d/2-.01],[w-.08,h-.24,.012],'h:glass');
  for(let r=0;r<8;r++){const y=.25+r*(h-.45)/7;b.box([0,y-.04,0],[w-.1,.012,d-.12],'#5b3a26');for(let i=0;i<5;i++)b.cyl([-w/2+.1+i*(w-.2)/4,y,0],.036,.036,d-.18,['gl:#3a1a1c','gl:#1f3a24','gl:#b8a060'][(i+r)%3],[Math.PI/2,0,0]);}
  b.box([0,h-.06,d/2-.03],[w-.12,.012,.02],'led');b.box([w/2-.06,h/2,d/2+.02],[.02,.6,.02],'h:chrome');return;}
 const doors=/4 cánh/i.test(n)?4:/2 cánh/i.test(n)||w>=.85?2:1,cols=doors===4?2:doors===2&&w>=.85?2:1,rows=doors/cols;
 b.box([0,(h+.12)/2,-.01],[w,h-.12,d-.02],'h:steel');
 const top=h-.18,dh=(top-.14)/rows,dw=w/cols;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const x=-w/2+(c+.5)*dw,y=.14+(r+.5)*dh;
  b.box([x,y,d/2-.005],[dw-.012,dh-.012,.02],'h:steel');b.box([x+(c===0&&cols===2?dw/2-.06:-dw/2+.06),y,d/2+.03],[.022,Math.min(.5,dh*.6),.022],'h:chrome');
  b.box([x,y-dh/2+.03,d/2+.008],[dw-.04,.008,.006],'h:ink');}
 if(rows===1&&cols===2&&doors===2&&!/2 cánh/.test(n)){/* domestic French door: nothing more */}
 // Louvred top grille with a digital display.
 b.box([0,h-.09,d/2-.004],[w-.02,.15,.02],'h:ink');for(let i=0;i<Math.round(w/.04);i++)b.box([-w/2+.04+i*.04,h-.09,d/2+.008],[.012,.11,.006],'h:steelgrey');
 b.box([w/2-.12,h-.09,d/2+.012],[.1,.05,.006],'led');
}
/** Staff lockers: powder-coated steel, two tiers, louvred doors, number plates, plinth. */
function lockers(b:Builder,w:number,d:number,h:number){
 const n=Math.max(2,Math.round(w/.4)),cw=w/n;
 b.box([0,.05,0],[w-.02,.1,d-.06],'h:ink');b.box([0,(h+.1)/2,-.01],[w,h-.1,d-.02],'h:steelgrey');
 for(let i=0;i<n;i++)for(const [y0,y1] of [[.12,h*.55],[h*.55+.01,h-.02]]){const x=-w/2+(i+.5)*cw,y=(y0+y1)/2,hh=y1-y0;
  b.box([x,y,d/2-.008],[cw-.014,hh-.012,.018],'h:lacquer');
  for(let k=0;k<4;k++)b.box([x,y1-.08-k*.025,d/2+.004],[cw*.5,.008,.006],'h:ink');
  b.box([x+cw*.32,y,d/2+.012],[.02,.1,.02],'h:chrome');b.box([x,y-hh*.3,d/2+.004],[.07,.035,.004],'#d8d2c2');}
}
/** Fire pump set (red) or diesel generator by style. */
function machine(b:Builder,it:PlanItem){
 const {w,d,h}=it;
 if(it.style==='red'){
  // Skid with two motor-pump units, red manifold pipes, pressure vessel, control cabinet.
  b.box([0,.06,0],[w,.12,d],'h:steelgrey');
  for(const s of [-1,1]){const z=s*d*.22;
   b.cyl([-w*.18,.34,z],.14,.14,.5,'#2d3a45',[0,0,Math.PI/2]);for(let k=0;k<6;k++)b.cyl([-w*.18-.2+k*.08,.34,z],.15,.15,.012,'#25313b',[0,0,Math.PI/2]);
   b.cyl([w*.12,.3,z],.13,.13,.22,'h:firered',[0,0,Math.PI/2]);b.cyl([w*.12,.3,z],.16,.16,.04,'h:firered');
   b.cyl([w*.12,.3+(h-.45)/2+.15,z],.05,.05,h-.45,'h:firered');}
  b.cyl([w*.12,h-.15,0],.07,.07,d*.75,'h:firered',[Math.PI/2,0,0]);b.cyl([w*.12+.2,h-.15,0],.08,.08,.06,'h:firered',[0,0,Math.PI/2]);
  b.cyl([w*.12,h-.02,0],.045,.045,.05,'#e8e4d8');
  b.box([w/2-.16,.6,-d/2+.12],[.3,.9,.2],'h:firered');b.box([w/2-.16,.75,-d/2+.225],[.2,.14,.01],'#e8e4d8');b.box([w/2-.16,.5,-d/2+.225],[.05,.05,.01],'led');return;}
 // Generator: acoustic canopy with louvres, door, control window, exhaust stack, fuel-tank base.
 b.box([0,.12,0],[w,.24,d],'h:ink');b.box([0,(h+.24)/2,0],[w-.04,h-.24,d-.04],'h:genset');
 for(const s of [-1,1]){for(let k=0;k<10;k++)b.box([s*(w/2-.01),.5+k*.08,0],[.012,.03,d*.6],'h:ink');}
 b.box([w*.15,h*.6,d/2-.01],[w*.32,h-.5,.02],'h:genset');b.box([w*.15+w*.14,h*.6,d/2+.01],[.025,.16,.025],'h:chrome');
 b.box([-w*.25,h*.66,d/2-.005],[.3,.2,.01],'h:glass');b.box([-w*.25,h*.66,d/2+.002],[.06,.03,.004],'led');
 b.cyl([-w*.3,h+.15,-d*.2],.07,.07,.3,'h:steelgrey');b.cyl([-w*.3,h+.31,-d*.2],.09,.07,.04,'h:steelgrey');
}
/** Wastewater tank: ribbed FRP cylinder with manway, inlet/outlet pipes and a cage ladder. */
function waterTank(b:Builder,w:number,d:number,h:number){
 const r=Math.min(w,d)/2-.02;
 b.cyl([0,h/2,0],r,r,h-.05,'h:frp');for(let k=1;k<6;k++)b.cyl([0,k*h/6,0],r+.015,r+.015,.04,'h:frp');
 b.cyl([0,h-.01,0],r*.96,r*.96,.04,'h:frp');b.cyl([r*.3,h+.06,0],.25,.25,.1,'h:steelgrey');
 for(const [a,y] of [[.4,h*.8],[2.6,h*.25]])b.cyl([Math.cos(a)*(r+.15),y,Math.sin(a)*(r+.15)],.06,.06,.3,'#7d8a8f',[0,0,Math.PI/2]);
 for(const s of [-1,1])b.box([s*.2,h/2,-r-.06],[.03,h,.03],'h:steelgrey');for(let k=0;k<8;k++)b.box([0,.2+k*(h-.3)/7,-r-.06],[.42,.025,.025],'h:steelgrey');
}
/** Treadmill: motor hood at the console end (local -z), belt deck with side rails, uprights, handlebars, console with screen. */
function treadmill(b:Builder,w:number,d:number){
 const z0=-d/2;
 b.box([0,.1,.12],[w-.1,.12,d-.3],'h:lacquer');b.box([0,.165,.12],[w-.26,.01,d-.42],'h:rubber');for(const s of [-1,1])b.box([s*(w/2-.09),.17,.12],[.1,.02,d-.42],'h:steelgrey');
 b.soft([0,.2,z0+.22],[w-.06,.24,.4],'h:lacquer');b.cyl([0,.13,d/2-.08],.05,.05,w-.2,'h:ink',[0,0,Math.PI/2]);
 for(const s of [-1,1]){b.box([s*(w/2-.06),.75,z0+.3],[.07,1.15,.1],'h:lacquer',[.18,0,0]);b.cyl([s*(w/2-.05),1.08,z0+.55],.02,.02,.5,'h:steelgrey',[Math.PI/2,0,0]);}
 b.box([0,1.32,z0+.24],[w-.12,.09,.12],'h:lacquer');b.box([0,1.36,z0+.32],[.48,.3,.06],'h:lacquer',[-.6,0,0]);b.box([0,1.37,z0+.35],[.42,.24,.01],'h:screen',[-.6,0,0]);
}
/** Upright exercise bike: stabiliser feet, frame, flywheel under a shroud, cranks, saddle post, handlebars and console (+z). */
function exerciseBike(b:Builder,w:number,d:number){
 for(const z of [-d/2+.12,d/2-.12])b.box([0,.04,z],[w*.9,.06,.08],'h:lacquer');b.box([0,.1,0],[.08,.08,d-.25],'h:lacquer');
 b.cyl([0,.42,.18],.24,.24,.09,'h:lacquer',[0,0,Math.PI/2]);b.cyl([0,.42,.18],.18,.18,.1,'h:steelgrey',[0,0,Math.PI/2]);
 b.box([0,.55,-.05],[.07,.8,.07],'h:lacquer',[-.35,0,0]);b.box([0,.62,.28],[.07,.8,.07],'h:lacquer',[.25,0,0]);
 for(const s of [-1,1]){b.box([s*.09,.36,.02],[.02,.03,.2],'h:steelgrey',[s*.6,0,0]);b.box([s*.13,.36+s*.09,.02+s*.05],[.1,.025,.06],'h:ink');}
 b.cyl([0,.85,-.2],.02,.02,.24,'h:steelgrey');b.soft([0,.98,-.22],[.2,.07,.3],'h:leather');
 b.box([0,1.05,.4],[.5,.035,.035],'h:steelgrey');for(const s of [-1,1])b.box([s*.24,1.08,.34],[.035,.035,.16],'h:rubber');
 b.box([0,1.12,.42],[.22,.15,.04],'h:lacquer',[-.5,0,0]);b.box([0,1.125,.44],[.18,.11,.005],'h:screen',[-.5,0,0]);
}
/** Two-tier dumbbell rack with pairs of hex dumbbells, kettlebells on the base. Long axis = local x. */
function weightRack(b:Builder,w:number,d:number,h:number){
 for(const x of [-w/2+.04,0,w/2-.04])b.box([x,h*.45,0],[.06,h*.9,.06],'h:lacquer');for(const x of [-w/2+.04,w/2-.04])b.box([x,.03,0],[.08,.06,d],'h:lacquer');
 const tiers=[[.62,-.08],[.95,.08]];
 for(const [y,z] of tiers){b.box([0,y,z],[w,.04,.3],'h:lacquer',[z<0?.25:.25,0,0]);
  const n=Math.floor((w-.16)/.17);for(let i=0;i<n;i++){const x=-w/2+.12+i*(w-.16)/n,s=.045+.006*i*(y>.8?0:1)%.03;
   b.cyl([x,y+.07,z],.012,.012,.16,'h:chrome',[Math.PI/2,0,0]);
   for(const e of [-1,1]){const g=new T.CylinderGeometry(s+.012,s+.012,.06,6);g.rotateX(Math.PI/2);b.add2(g,[x,y+.07,z+e*.11],'h:rubber');}}}
 for(let i=0;i<3;i++){const x=-w/2+.35+i*.5;b.ball([x,.17,0],[.11,.11,.11],'h:lacquer');b.lathe([x,.28,0],[[.03,0],[.07,.02],[.07,.08],[.03,.1]],'h:lacquer',16);}
}
/** Adjustable bench: steel frame on two feet, padded seat and inclined back. Long axis = local z. */
function gymBench(b:Builder,w:number,d:number){
 for(const z of [-d/2+.12,d/2-.12])b.box([0,.035,z],[w*.9,.05,.07],'h:lacquer');b.box([0,.2,0],[.07,.07,d-.25],'h:lacquer');
 for(const z of [-d/2+.14,d/2-.14])b.box([0,.2,z],[.06,.32,.06],'h:lacquer');
 b.soft([0,.44,d/2-.27],[w-.18,.08,.5],'h:leather');b.soft([0,.47,-.22],[w-.14,.08,.78],'h:leather',[.08,0,0]);
 b.cyl([0,.42,.02],.012,.012,.08,'h:chrome');
}
/** Mirror wall of the gym: book-matched panels in thin black frames, LED lines top and bottom. Wall plane = local x.
 * In full-height views the glass is a live reflection added by Furniture.tsx (liveMirror); only the joints are built here. */
function mirrorWall(b:Builder,w:number,d:number,h:number,cut:boolean){
 const n=Math.max(1,Math.round(w/.8));b.box([0,h/2,-d/2+.005],[w,h,.01],'h:ink');
 if(cut)for(let i=0;i<n;i++)b.box([-w/2+(i+.5)*w/n,h/2+.05,.004],[w/n-.02,h-.2,.008],'mirror');
 else for(let i=1;i<n;i++)b.box([-w/2+i*w/n,h/2+.05,.008],[.018,h-.2,.008],'h:ink');
 b.box([0,.08,.01],[w,.012,.012],'led');b.box([0,h-.02,.01],[w,.012,.012],'led');
}
/** Planted aquarium on a joinery base: dark back, gravel and stones, driftwood, dense ribbon-leaf planting,
 * a moss carpet, a shoal of small tetras under the hood light. */
function aquarium(b:Builder,w:number,d:number,h:number){
 const base=.78,tank=h-base-.12,y0=base+.07;
 b.box([0,base/2,0],[w,base,d],WOOD);const n=Math.max(2,Math.round(w/.6));for(let i=0;i<n;i++)front(b,-w/2+(i+.5)*w/n,base/2,d/2,w/n-.02,base-.1,i%2?-1:1);
 b.box([0,base+tank/2,-d/2+.03],[w-.06,tank,.02],'h:aquaback');b.box([0,base+tank*.46,.005],[w-.08,tank*.9,d-.1],'h:water');
 b.box([0,base+tank/2,0],[w-.02,tank,d-.02],'h:clearglass');for(const s of [-1,1])b.box([s*(w/2-.012),base+tank/2,d/2-.012],[.018,tank,.018],'h:ink');
 // substrate sloping up to the back, a strip of pale sand at the glass
 b.box([0,base+.035,-.03],[w-.06,.07,d-.12],'#3e372d');b.box([0,base+.03,d/2-.07],[w-.06,.05,.08],'#b9a98a');
 for(let i=0;i<9;i++){const x=-w/2+.15+rnd(i)*(w-.3),z=(rnd(i+9)-.65)*d*.55,s=.05+rnd(i+3)*.07;b.ball([x,y0+s*.35,z],[s,s*.75,s*.8],i%3?'#66645d':'#4f4c46',[0,rnd(i+5)*3,0]);}
 for(let i=0;i<3;i++){const x=-w/3+i*w/3+(rnd(i+80)-.5)*.2;b.cyl([x,y0+tank*.22,-d*.12],.012,.022,tank*.5,'#4b3826',[.5*(rnd(i+81)-.5),0,.9*(rnd(i+82)-.5)]);}
 const greens=['ds:#2d6633','ds:#3d7d38','ds:#5b8f3c','ds:#254f2c'];
 for(let i=0;i<90;i++){const x=-w/2+.06+rnd(i+100)*(w-.12),z=-d*.32+rnd(i+200)*d*.42,back=(z<-d*.1)?1:.55,t=(.12+rnd(i+300)*.6)*tank*back;
  b.box([x,y0+t/2,z],[.011,t,.0015],greens[i%4],[(rnd(i+400)-.5)*.35,rnd(i+500)*Math.PI,(rnd(i+600)-.5)*.35]);}
 for(let i=0;i<26;i++)b.ball([-w/2+.08+rnd(i+700)*(w-.16),y0+.012,(rnd(i+800)-.3)*d*.4],[.045,.016,.04],'#3a6a32');
 for(let i=0;i<22;i++){const x=-w/2+.2+rnd(i+50)*(w-.4),y=base+tank*(.35+rnd(i+60)*.35),z=(rnd(i+70)-.5)*d*.3;
  b.ball([x,y,z],[.018,.0065,.004],i%4?'gl:#3fa8cc':'gl:#d0543a',[0,rnd(i+90)>.5?0:Math.PI,0]);}
 b.box([0,h-.06,0],[w,.12,d],WOOD);b.box([0,h-.125,0],[w-.1,.01,d-.1],'led');
}

/* ---------- modelled equipment (scripts/build-service-equipment.py, from reference photographs) ---------- */
type Equip={name:string;w:number;h:number;d:number};
/** Authored GLB for a plan item, with the nominal size it was modelled at (the app scales it to the item box). */
export function equipFor(it:PlanItem):Equip|null{
 const n=it.name||'';
 switch(it.catalogKey){
  case 'car':return {name:'van_ec',w:1.70,h:1.79,d:3.767};
  case 'treadmill':return {name:'treadmill_pro',w:.8,h:1.4,d:1.9};
  case 'exercise_bike':return {name:'bike_upright',w:.6,h:1.2,d:1.2};
  case 'weight_rack':return {name:'dumbbell_rack',w:1.8,h:1.0,d:.6};
  case 'gym_bench':return {name:'bench_fid',w:.5,h:.45,d:1.3};
  case 'water_tank':return {name:'wastewater_tank',w:1.6,h:1.8,d:1.6};
  case 'machine':return it.style==='red'?{name:'firepump_set',w:1.6,h:1.2,d:.8}:{name:'genset_canopy',w:2.4,h:1.6,d:1.1};
  case 'fridge':
   if(/rượu/i.test(n))return {name:'fridge_wine',w:.6,h:1.8,d:.6};
   if(/4 cánh/i.test(n))return {name:'fridge_reach4',w:1.2,h:2,d:.7};
   if(/2 cánh/i.test(n))return {name:'fridge_reach2',w:.7,h:2,d:.7};
   if(/rác/i.test(n))return {name:'fridge_single',w:.8,h:1.4,d:.7};
   return {name:'fridge_french',w:.9,h:2,d:.7};
 }
 return null;
}
export const equipUrl=(name:string)=>`/assets/equipment/${name}.glb`;

/** Plan items drawn here: the hotel types, plus restyled washbasins and desk chairs of the guest rooms. */
export const hotelStyled=(it:PlanItem)=>hotelTypes.has(it.catalogKey)||(it.catalogKey==='wc_lavabo'&&it.style==='vanity')||(it.catalogKey==='office_chair'&&it.style==='desk');
/** Desk chair of the rooms: curved upholstered back wrapping into the arms, tapered timber legs (photos 15, 22, 30). */
function deskChair(b:Builder){
 const up=HERITAGE?'h:linenpad':'h:cream';
 for(const s of [-1,1])for(const t of [-1,1])b.cyl([s*.19,.21,t*.18],.018,.012,.42,WOOD,[t*.08,0,-s*.08]);
 b.box([0,.4,0],[.44,.04,.42],WOOD);b.soft([0,.455,.02],[.46,.08,.44],up);
 const sh=new T.Shape();sh.absarc(0,0,.27,Math.PI*1.05,Math.PI*1.95,false);sh.absarc(0,0,.23,Math.PI*1.95,Math.PI*1.05,true);
 const g=new T.ExtrudeGeometry(sh,{depth:.26,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:3,curveSegments:24});g.rotateX(Math.PI/2);b.add2(g,[0,.78,.04],up);
 b.box([0,.505,-.02],[.4,.012,.36],WOOD);
}
/** cut = cutaway view (walls at 1.05 m): cutAware pieces stop at that datum. */
export function buildHotel(b:Builder,it:PlanItem,cut=false){
 const {w,d,h}=it,k=it.catalogKey,C=cut?1.05:99;
 switch(k){
  case 'bed':HERITAGE?bedHeritage(b,it,C):bedModern(b,it,C);return;
  case 'nightstand':nightstand(b,w,d,h);return;
  case 'wardrobe':wardrobe(b,w,d,h,C);return;
  case 'bathtub':bathtub(b,w,d,Math.min(h,.62),C);return;
  case 'shower':shower(b,w,d,C);return;
  case 'tv_console':it.style==='wall'?tvWall(b,w,d,h,C):tvLow(b,w,d,C);return;
  case 'wc_lavabo':vanity(b,w,d,C);return;
  case 'writing_desk':writingDesk(b,w,d,h);return;
  case 'office_chair':deskChair(b);return;
  case 'luggage_bench':
   // Bench with an upholstered top on a joinery frame and a slatted shelf.
   for(const s of [-1,1])b.box([s*(w/2-.03),(h-.06)/2,0],[.05,h-.06,d],WOOD);b.soft([0,h-.04,0],[w,.08,d],HERITAGE?'h:linenpad':'h:khaki');
   for(let i=0;i<5;i++)b.box([0,.14,-d/2+(i+.5)*d/5],[w-.08,.02,d/5-.02],WOOD);return;
  case 'minibar':
   b.box([0,h/2,0],[w,h,d],WOOD);front(b,-w/4,h*.28,d/2,w/2-.02,h*.5,1);front(b,w/4,h*.28,d/2,w/2-.02,h*.5,-1);b.box([0,h+.012,0],[w+.02,.024,d+.02],'top');
   minibarTop(b,w,h+.024,d,hashStr(it.id));return;
  case 'massage_bed':
   b.soft([0,h-.07,0],[w,.12,d],'h:cream');b.box([0,h-.15,0],[w-.08,.06,d-.1],'black');for(const s of [-1,1])for(const t of [-1,1])b.box([s*(w/2-.1),(h-.18)/2,t*(d/2-.15)],[.06,h-.18,.06],'black');
   b.soft([0,h+.01,-d/2+.3],[w*.55,.07,.24],'h:towel');b.soft([0,h+.005,d/2-.35],[w+.02,.03,.5],'h:towel');for(const s of [-1,1])b.soft([s*(w/2+.01),h-.1,d/2-.35],[.02,.2,.5],'h:towel');return;
  case 'treadmill':treadmill(b,w,d);return;
  case 'exercise_bike':exerciseBike(b,w,d);return;
  case 'weight_rack':weightRack(b,w,d,h);return;
  case 'gym_bench':gymBench(b,w,d);return;
  case 'floor_mat':{
   b.soft([0,.05,0],[w,.1,d],it.style==='sound'?'h:mat':'h:yoga');b.pillow([0,.14,-d/2+.2],[w*.62,.26,.12],it.style==='sound'?'h:sheet':'h:towel',[-Math.PI/2,0,0]);
   if(it.style==='sound'){
    // Singing bowl (open, on a ring cushion) and a round meditation cushion at the foot.
    const bx=w/2+.2,bz=d/2-.3;b.cyl([bx,.02,bz],.11,.12,.04,'h:khaki');
    b.lathe([bx,.04,bz],[[0,0],[.06,0],[.11,.04],[.135,.11],[.13,.115],[.104,.05],[.055,.012],[0,.012]],gold,48);
    b.cyl([bx+.17,.01,bz+.05],.008,.008,.24,WOOD,[0,0,Math.PI/2]);
    b.lathe([0,0,d/2+.25],[[0,0],[.2,0],[.22,.05],[.21,.12],[.17,.15],[0,.15]],'h:olive',40);}return;}
  case 'meeting_table':
   b.soft([0,h-.025,0],[w,.05,d],'top');b.box([0,h-.07,0],[w-.2,.04,d-.16],'black');
   for(const s of [-1,1])b.box([s*(w/2-Math.min(.6,w*.22)),(h-.09)/2,0],[.1,h-.09,d*.5],'black');
   for(let i=0;i<Math.max(1,Math.round(w/1.6));i++){const x=-w/2+(i+.5)*w/Math.max(1,Math.round(w/1.6));b.box([x,h+.005,0],[.18,.01,.08],gold);}return;
  case 'aquarium_cabinet':aquarium(b,w,d,h);return;
  case 'fridge':fridge(b,it);return;
  case 'car':van(b,w,d);return;
  case 'locker_bank':lockers(b,w,d,h);return;
  case 'machine':machine(b,it);return;
  case 'water_tank':waterTank(b,w,d,h);return;
  case 'tree_planter':{
   // Planter only: the tree itself is the scanned plant placed by the floor decor (FloorShell Plants).
   b.box([0,.3,0],[w,.6,d],'h:planter');b.box([0,.58,0],[w-.08,.02,d-.08],'h:soil');
   for(const s of [-1,1]){b.box([0,.6,s*(d/2-.02)],[w+.02,.025,.05],'top');b.box([s*(w/2-.02),.6,0],[.05,.025,d-.08],'top');}return;}
  case 'sun_lounger':
   // Teak frame with slatted bed and back rest, outdoor linen cushion.
   for(const s of [-1,1])b.box([s*(w/2-.03),.26,.1],[.05,.07,d-.25],'h:teak');for(const s of [-1,1])for(const t of [-1,1])b.box([s*(w/2-.03),.12,t*(d/2-.3)+.1],[.05,.24,.05],'h:teak');
   b.box([0,.29,.15],[w-.08,.02,d-.45],'h:teak');b.soft([0,.34,.17],[w-.08,.08,d-.5],'h:sheet');b.soft([0,.55,-d/2+.32],[w-.08,.08,.62],'h:sheet',[.75,0,0]);
   b.pillow([0,.75,-d/2+.2],[.44,.22,.1],'h:runner',[.75,0,0]);return;
  case 'vanity_mirror':mirrorWall(b,w,d,h,cut);return;
 }
}
