import * as T from 'three';
import type {PlanItem} from '../data/layout';
import type {Builder} from './Furniture';
import {FLOOR} from '../data/building';
import {bookRun,bookPile,dressShelf,uniformRail,glowStrip,hashStr,type ShelfKind} from './props';

/* =====================================================================
 * Lobby, coffee and office pieces, built to the drawing sizes (local +z = front).
 * After the sample photos (assets/sample_assets/other-floor): near-black oak with raised
 * panels, black stone tops with gold veins, warm LED under every shelf, small brass knobs.
 * Colours are the finish tokens of Furniture.tsx: 'black' oak, 'top' stone, 'amber' leather, 'led'.
 * ===================================================================== */

export const lobbyTypes=new Set(['reception_desk','showcase_cabinet','coffee_bar','coffee_counter','lobby_console','office_desk','office_chair','storage_shelf','side_table','lounge_table','armchair','wc_urinal']);
const oak='#805939',gold='#b99a58',steel='#b8c4c1';

/** Deterministic variation, so the decor is the same on every load. */
const rnd=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s);};

/** Plan outline with round ends (radius r) extruded upwards from y. */
function slab(b:Builder,w:number,d:number,y:number,h:number,r:number,c:string,bevel=0){
 const s=new T.Shape(),x=w/2-bevel,z=d/2-bevel,q=Math.min(r,x,z);
 s.moveTo(-x+q,-z);s.lineTo(x-q,-z);s.absarc(x-q,-z+q,q,-Math.PI/2,0,false);s.lineTo(x,z-q);s.absarc(x-q,z-q,q,0,Math.PI/2,false);
 s.lineTo(-x+q,z);s.absarc(-x+q,z-q,q,Math.PI/2,Math.PI,false);s.lineTo(-x,-z+q);s.absarc(-x+q,-z+q,q,Math.PI,Math.PI*1.5,false);
 const g=new T.ExtrudeGeometry(s,{depth:h-bevel*2,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:20});
 g.rotateX(-Math.PI/2);b.add2(g,[0,y+bevel,0],c);
}
/** Points along the outline of a rounded rectangle, for reeding. */
function outline(w:number,d:number,r:number,step:number){
 const out:[number,number][]=[],x=w/2,z=d/2,seg:[(t:number)=>[number,number],number][]=[
  [t=>[-x+r+t,-z],2*(x-r)],[t=>[x-r+Math.sin(t/r)*r,-z+r-Math.cos(t/r)*r],r*Math.PI/2],[t=>[x,-z+r+t],2*(z-r)],[t=>[x-r+Math.cos(t/r)*r,z-r+Math.sin(t/r)*r],r*Math.PI/2],
  [t=>[x-r-t,z],2*(x-r)],[t=>[-x+r-Math.sin(t/r)*r,z-r+Math.cos(t/r)*r],r*Math.PI/2],[t=>[-x,z-r-t],2*(z-r)],[t=>[-x+r-Math.cos(t/r)*r,-z+r-Math.sin(t/r)*r],r*Math.PI/2]];
 const total=seg.reduce((a,s)=>a+s[1],0),n=Math.round(total/step);
 for(let i=0;i<n;i++){let s=i*total/n;for(const [f,l] of seg){if(s<=l){out.push(f(s));break;}s-=l;}}
 return out;
}
/** Raised-panel door or drawer front on the +z face. */
function panel(b:Builder,x:number,y:number,z:number,w:number,h:number,knob:0|1|-1=0){
 b.box([x,y,z],[w-.008,h-.008,.02],'black');const f=.042;
 for(const s of [-1,1]){b.box([x+s*(w/2-f/2-.004),y,z+.013],[f,h-.008,.01],'black');b.box([x,y+s*(h/2-f/2-.004),z+.013],[w-f*2,f,.01],'black');}
 if(w>.2&&h>.22)b.box([x,y,z+.013],[w-f*2-.05,h-f*2-.05,.01],'black');
 if(knob)b.ball([x+knob*(w/2-.032),h>.5?y+h/2-.16:y,z+.03],[.011,.011,.011],gold);
}
/** A run of real books (printed spines, page blocks) between x0 and x1 on a shelf of depth d centred on z. */
function books(b:Builder,x0:number,x1:number,y:number,z:number,d:number,seed:number){bookRun(b,x0,x1,y,z,d*.8,.34,Math.round(seed*97));}
/** One decorative object for a shelf cell. */
function ornament(b:Builder,x:number,y:number,z:number,k:number,seed:number){
 const kind=Math.floor(rnd(seed)*5);
 if(kind===0)b.skin([x,y,z],[[.0,0],[.045*k,0],[.052*k,.01],[.075*k,.06*k],[.08*k,.11*k],[.05*k,.17*k],[.028*k,.2*k],[.036*k,.225*k]],seed%2<1?'sk:vase_bronze':'sk:vase_satsuma',36);
 else if(kind===1)b.lathe([x,y,z],[[0,0],[.05*k,0],[.085*k,.05*k],[.09*k,.1*k],[.06*k,.155*k],[.035*k,.17*k],[.04*k,.185*k],[0,.185*k]],'gl:#1d1b1c',32);
 else if(kind===2){// red lacquer box with a gilt lid line and a small celadon cup on it
  b.box([x,y+.034,z],[.24*k,.068,.16],'pc:#5a1712');b.box([x,y+.07,z],[.25*k,.012,.17],'pc:#4a120e');b.box([x,y+.062,z+.0805],[.24*k,.004,.002],'pm:#c9a45a');
  b.lathe([x+.05,y+.076,z],[[0,0],[.022,0],[.03,.012],[.04,.04],[.037,.04],[.026,.012],[0,.008]],'pc:#a9bfa6',28);}
 else if(kind===3)bookPile(b,x,y,z,.2,.36,seed);
 else b.lathe([x,y,z],[[0,0],[.03*k,0],[.026*k,.012],[.012*k,.03],[.012*k,.07],[.075*k,.11],[.095*k,.15],[.09*k,.155],[.0,.12]],'gl:#51705e',32);
}

function reception(b:Builder,w:number,d:number,h:number){
 const r=d/2;
 slab(b,w-.1,d-.1,0,.09,r,'black');slab(b,w-.06,d-.06,.09,.02,r,gold);
 slab(b,w-.05,d-.05,.11,h-.21,r,'black');
 for(const [x,z] of outline(w-.045,d-.045,r-.0225,.036))b.cyl([x,.11+(h-.21)/2,z],.0145,.0145,h-.23,'black');
 slab(b,w-.045,d-.045,h-.1,.012,r,'led');slab(b,w-.03,d-.03,h-.088,.026,r,gold);
 slab(b,w+.02,d+.02,h-.062,.062,r,'top',.008);
 // Staff side (-z): screen, keyboard, leather ledger; guest side: bell and a small lamp.
 b.box([-.12,h+.012,-.16],[.16,.012,.12],'#1b1b1d');b.box([-.12,h+.07,-.17],[.022,.12,.02],'#1b1b1d');b.box([-.12,h+.2,-.165],[.4,.24,.018],'#17181a',[.12,0,0]);b.box([-.12,h+.2,-.178],[.38,.22,.004],'#31485a',[.12,0,0]);
 b.box([.16,h+.008,-.1],[.24,.016,.17],'amber',[0,.2,0]);
 b.lathe([.2,h,.12],[[0,.052],[.02,.05],[.036,.034],[.04,.012],[.046,.006],[.046,0],[0,0]],gold,28);b.ball([.2,h+.058,.12],[.006,.008,.006],gold);
 b.lathe([w/2-.24,h,.02],[[0,0],[.06,0],[.06,.012],[.016,.022],[.01,.06],[.01,.2]],gold,28);
 b.lathe([w/2-.24,h+.19,.02],[[.085,0],[.07,.13],[.0,.13]],'ds:#efe0c2',36);b.cyl([w/2-.24,h+.2,.02],.06,.066,.02,'led');
}

/** Built-in library wall: panelled base, open shelves with LED strips, frieze and dentil cornice. */
function library(b:Builder,w:number,d:number,h:number,niche:boolean){
 const base=niche?.82:.86,bays=Math.max(1,Math.round(w/(niche?.98:.96))),bw=w/bays,post=.045,top=h-.2,z=d/2;
 b.box([0,h/2,-z+.012],[w,h,.024],oak);                      // back panel, a tone lighter so shelves glow
 b.box([0,.05,-.01],[w-.02,.1,d-.04],'black');b.box([0,base/2+.04,-.012],[w,base-.08,d-.024],'black');
 b.box([0,base+.012,.004],[w,.03,d+.02],'top');
 b.box([0,(top+h-.006)/2,-.01],[w,h-top-.006,d-.02],'black');   // stops under the cornice top: no shared plane
 b.box([0,top+.02,z],[w,.03,.026],'black');b.box([0,h-.035,z+.02],[w+.02,.07,.07],'black');b.box([0,h-.085,z+.01],[w+.01,.03,.04],'black');
 for(let i=0,n=Math.floor(w/.045);i<n;i++)b.box([-w/2+(i+.5)*w/n,h-.115,z+.006],[.022,.03,.026],'black');
 for(let i=0;i<=bays;i++)b.box([-w/2+Math.min(Math.max(i*bw,post/2),w-post/2),(base+top)/2,0],[post,top-base,d-.01],'black');
 const rows=niche?3:4,rh=(top-base-.03)/rows;
 for(let i=0;i<bays;i++){const x=-w/2+(i+.5)*bw,n=Math.max(1,Math.round(bw/.5)),pw=(bw-.02)/n;
  for(let k=0;k<n;k++)panel(b,x-bw/2+.01+pw*(k+.5),.1+(base-.12)/2,z-.012,pw,base-.13,k%2?-1:1);
  for(let r=0;r<rows;r++){const y=base+.028+r*rh;
   if(r)b.box([x,y-.012,0],[bw-post,.024,d-.03],'black');
   b.box([x,y+rh-.028-(r===rows-1?.0:.0),z-.035],[bw-post-.02,.008,.012],'led');
   // Glow spilling on the back panel just under the shelf above.
   glowStrip(b,x,y+rh-.03,-z+.026,bw-post-.03,Math.min(.34,rh*.8));
   const s=i*13+r*7+w*3,half=bw/2-post;
   if(rnd(s)<.45)books(b,x-half+.02,x-half+.02+(half*2-.04)*(.35+rnd(s+1)*.35),y,-.02,d,s);else ornament(b,x-half*.5,y,-.01,.95,s+2);
   if(half>.25)ornament(b,x+half*.55,y,-.01,.95,s+4);
  }}
}

function counterBody(b:Builder,w:number,d:number,h:number,r:number){
 slab(b,w-.1,d-.1,0,.1,r,'black');slab(b,w-.03,d-.03,.1,h-.16,r,'black');slab(b,w+.02,d+.02,h-.06,.06,r,'top',.006);
}
/** Coffee bar front: panelled black oak, stone top with a hidden LED, brass foot rail. */
function coffeeBar(b:Builder,w:number,d:number,h:number){
 counterBody(b,w,d,h,.12);
 const n=Math.round((w-.3)/.46),pw=(w-.3)/n;for(let i=0;i<n;i++)panel(b,-w/2+.15+pw*(i+.5),.14+(h-.24)/2,d/2-.014,pw,h-.28);
 b.box([0,h-.075,d/2-.004],[w-.24,.01,.012],'led');
 b.cyl([0,.2,d/2+.1],.019,.019,w-.3,gold,[0,0,Math.PI/2]);for(const x of [-w*.4,0,w*.4]){b.cyl([x,.1,d/2+.1],.011,.011,.2,gold);b.cyl([x,.2,d/2+.05],.011,.011,.1,gold,[Math.PI/2,0,0]);}
 // Cake dome, cups on a tray, menu.
 b.lathe([-w*.36,h,-.02],[[0,0],[.07,0],[.05,.01],[.016,.02],[.016,.07],[.15,.085],[.15,.095],[0,.095]],gold,40);
 for(let i=0;i<5;i++){const a=i*1.256;b.lathe([-w*.36+Math.cos(a)*.08,h+.095,-.02+Math.sin(a)*.08],[[0,0],[.03,0],[.034,.03],[.02,.05],[0,.054]],['#8a5530','#c08a4e','#5c3420'][i%3],16);}
 b.box([w*.1,h+.008,.04],[.32,.016,.2],'#3a2a1f');for(let i=0;i<4;i++)cup(b,w*.1-.1+(i%2)*.18,h+.016,-.01+Math.floor(i/2)*.09);
}
function cup(b:Builder,x:number,y:number,z:number){b.lathe([x,y,z],[[0,.006],[.052,.012],[.054,.008],[.03,0]],'porcelain',24);b.lathe([x,y+.01,z],[[0,0],[.018,0],[.03,.02],[.034,.046],[.031,.046],[.0,.036]],'porcelain',24);b.cyl([x,y+.049,z],.029,.029,.002,'#3a2012');}
function espresso(b:Builder,x:number,y:number,z:number){
 // Two-group machine: chrome body, black sides, drip tray, portafilters, cups warming on top.
 b.box([x,y+.28,z-.05],[.72,.34,.36],steel);for(const s of [-1,1])b.box([x+s*.365,y+.26,z-.02],[.02,.42,.46],'#191817');
 b.box([x,y+.03,z+.02],[.7,.06,.5],'#22201f');b.box([x,y+.065,z+.13],[.66,.008,.24],steel);b.box([x,y+.43,z+.135],[.7,.09,.02],'#191817');
 for(const s of [-1,1]){b.cyl([x+s*.18,y+.2,z+.15],.036,.04,.06,steel);b.cyl([x+s*.18,y+.16,z+.15],.04,.036,.025,'#2a2827');b.cyl([x+s*.18,y+.16,z+.25],.012,.014,.16,'#15110e',[Math.PI/2,0,0]);b.cyl([x+s*.31,y+.2,z+.17],.006,.006,.2,steel,[.2,0,0]);b.ball([x+s*.31,y+.43,z+.15],[.018,.018,.012],gold);}
 for(let i=0;i<9;i++){const cx=x-.28+(i%5)*.14,cz=z-.12+Math.floor(i/5)*.12;b.lathe([cx,y+.45,cz],[[0,0],[.02,0],[.034,.045],[.03,.045],[0,.01]],'porcelain',18);}
}
function grinder(b:Builder,x:number,y:number,z:number){b.box([x,y+.15,z],[.17,.3,.22],'#1b1a1a');b.cyl([x,y+.42,z],.085,.045,.2,'bt:#c9b79a');b.cyl([x,y+.38,z],.06,.042,.1,'#3b2416');b.cyl([x,y+.53,z],.088,.088,.016,'#1b1a1a');b.box([x,y+.13,z+.13],[.05,.03,.07],steel);}

/** Carcass and stone top of a sink counter: the top is cut round an undermount steel bowl (opening SX×SZ at z = SZ0),
 * the carcass steps down under it, and a gooseneck mixer stands behind. */
const SX=.46,SZ=.36,SZ0=.02;
function sinkTop(b:Builder,w:number,d:number,h:number){
 const W=w+.005,D=d+.02,zc=.005,t=.05,low=h-.25;
 const top=new T.Shape([new T.Vector2(-W/2,-D/2),new T.Vector2(W/2,-D/2),new T.Vector2(W/2,D/2),new T.Vector2(-W/2,D/2)]);
 // Shape y is minus world z once the slab is laid flat.
 const hole=new T.Path(),r=.035,hx=SX/2,y0=-(SZ0-zc),hz=SZ/2;
 hole.moveTo(-hx+r,y0-hz);hole.lineTo(hx-r,y0-hz);hole.absarc(hx-r,y0-hz+r,r,-Math.PI/2,0,false);hole.lineTo(hx,y0+hz-r);hole.absarc(hx-r,y0+hz-r,r,0,Math.PI/2,false);
 hole.lineTo(-hx+r,y0+hz);hole.absarc(-hx+r,y0+hz-r,r,Math.PI/2,Math.PI,false);hole.lineTo(-hx,y0-hz+r);hole.absarc(-hx+r,y0-hz+r,r,Math.PI,Math.PI*1.5,false);
 top.holes.push(hole);const g=new T.ExtrudeGeometry(top,{depth:t,bevelEnabled:false,curveSegments:8});g.rotateX(-Math.PI/2);b.add2(g,[0,h-t,zc],'top');
 // Carcass: full width below the bowl, a ring of panels around it above.
 const z0=-d/2,z1=d/2-.02,side=w/2-SX/2-.012;
 b.box([0,(.07+low)/2,-.01],[w,low-.07,d-.02],'black');
 for(const sg of [-1,1])b.box([sg*(w/2-side/2),(low+h-t)/2,-.01],[side,h-t-low,d-.02],'black');
 const zf=SZ0+SZ/2+.01,zb=SZ0-SZ/2-.01;b.box([0,(low+h-t)/2,(zf+z1)/2],[SX+.03,h-t-low,z1-zf],'black');b.box([0,(low+h-t)/2,(z0+zb)/2],[SX+.03,h-t-low,zb-z0],'black');
 // Bowl: brushed steel walls and floor, basket drain.
 const iw=SX-.01,id=SZ-.01,bd=.19,yb=h-t-bd;
 b.box([0,yb,SZ0],[iw,.008,id],steel);for(const sg of [-1,1]){b.box([sg*iw/2,yb+bd/2,SZ0],[.006,bd,id],steel);b.box([0,yb+bd/2,SZ0+sg*id/2],[iw,bd,.006],steel);}
 b.cyl([0,yb+.006,SZ0+.04],.042,.042,.004,steel);b.cyl([0,yb+.007,SZ0+.04],.03,.03,.004,'#2a2c2d');for(let i=0;i<6;i++)b.box([0,yb+.0095,SZ0+.04],[.05,.002,.004],steel,[0,i*Math.PI/6,0]);
 // Gooseneck mixer with a side lever.
 const zt=SZ0-SZ/2-.06;b.cyl([0,h+.02,zt],.026,.03,.04,steel);b.cyl([0,h+.09,zt],.016,.016,.11,steel);
 const neck=new T.CubicBezierCurve3(new T.Vector3(0,h+.14,zt),new T.Vector3(0,h+.42,zt),new T.Vector3(0,h+.42,zt+.24),new T.Vector3(0,h+.26,zt+.24));
 b.add2(new T.TubeGeometry(neck,40,.011,14,false),[0,0,0],steel);b.cyl([0,h+.25,zt+.24],.014,.012,.03,steel);
 b.box([.045,h+.1,zt],[.07,.012,.014],steel,[0,0,.35]);
}
function counter(b:Builder,it:PlanItem){
 const {w,d,h}=it,s=it.style;
 if(s==='tall'){b.box([0,h/2,0],[w,h,d],'black');const n=2;for(let i=0;i<n;i++)for(const [y,ph] of [[.55,.9],[1.62,1.14]] as const)panel(b,-w/2+(i+.5)*w/n,y,d/2,w/n,ph,i%2?-1:1);b.box([0,h-.04,.02],[w+.03,.08,d+.05],'black');return;}
 if(s==='leg'){b.box([0,h/2-.03,0],[w-.03,h-.06,d+.04],'black');b.box([0,h-.03,0],[w+.02,.06,d+.06],'top');return;}
 if(s==='pastry'){
  // Till and cake display: panelled base, lit glass case.
  counterBody(b,w,d,h-.12,.1);const y=h-.12;b.box([0,y+.16,-.1],[w-.06,.005,d*.62],steel);
  for(const z of [-.1-d*.31,-.1+d*.31])b.box([0,y+.17,z],[w-.06,.34,.006],'bt:#f4f7f6');for(const x of [-1,1])b.box([x*(w/2-.03),y+.17,-.1],[.006,.34,d*.62],'bt:#f4f7f6');b.box([0,y+.345,-.1],[w-.05,.012,d*.64],gold);b.box([0,y+.335,-.1],[w-.1,.006,.02],'led');
  for(let i=0;i<6;i++)b.lathe([-.17+(i%3)*.17,y+(i<3?.006:.165),-.2+(i%2)*.16],[[0,0],[.045,0],[.05,.03],[.03,.055],[0,.06]],['#c08a4e','#e9d8b4','#6b3a22'][i%3],18);
  b.box([.05,y+.012,d*.36],[.2,.024,.16],'#1b1b1d');b.box([.05,y+.13,d*.34],[.26,.18,.014],'#17181a',[-.3,0,0]);return;}
 // Back counters: panelled front, stone top, splashback shelf with LED.
 b.box([0,.05,-.02],[w-.02,.1,d-.06],'black');
 if(s==='machine'){b.box([0,h/2+.02,-.01],[w,h-.1,d-.02],'black');b.box([0,h-.025,.005],[w+.005,.05,d+.02],'top');}else sinkTop(b,w,d,h);
 const n=Math.max(2,Math.round(w/.5)),pw=w/n;for(let i=0;i<n;i++)panel(b,-w/2+pw*(i+.5),.1+(h-.16)/2,d/2-.012,pw,h-.17,i%2?-1:1);
 b.box([0,h+.3,-d/2+.012],[w,.6,.02],'top');
 for(const y of [h+.62,h+1.0]){b.box([0,y,-d/2+.13],[w,.03,.24],'black');b.box([0,y-.02,-d/2+.235],[w-.04,.008,.012],'led');}
 for(const x of [-w/2+.02,w/2-.02])b.box([x,h+.82,-d/2+.12],[.03,.42,.22],'black');
 // What sits on the two splashback shelves depends on the room: prep kitchen in the basement,
 // a home kitchen on floor 11, the coffee bar on floor 1. The machine side keeps bottles on top.
 const room:ShelfKind=FLOOR.id==='b1'?'kitchen':FLOOR.id==='f11'?'homekitchen':'coffee',seed=hashStr(it.id);
 dressShelf(b,room,-w/2+.04,w/2-.04,h+.635,-d/2+.13,.2,.33,seed);
 dressShelf(b,s==='machine'&&FLOOR.id!=='b1'?'bar':room,-w/2+.04,w/2-.04,h+1.015,-d/2+.13,.2,.42,seed+1);
 if(s==='machine'){espresso(b,-.2,h,.02);grinder(b,.34,h,.04);grinder(b,.56,h,.04);}
}

/** Washroom vanity: floating black stone trough, oak drawers, vessel basin, mirror with two light bars, towels. */
function vanity(b:Builder,w:number,d:number,h:number){
 b.box([0,h-.11,0],[w,.22,d],'top');b.box([0,h-.34,-.02],[w-.02,.2,d-.06],'black');const n=Math.max(2,Math.round(w/.5));for(let i=0;i<n;i++)panel(b,-w/2+.01+(w-.02)/n*(i+.5),h-.34,d/2-.056,(w-.02)/n,.19);
 b.box([0,h-.225,d/2-.03],[w-.06,.008,.012],'led');b.box([0,.34,-.03],[w-.02,.03,d-.1],'top');
 for(const x of [-w*.3,w*.28])for(let i=0;i<3;i++)b.soft([x,.385+i*.062,-.03],[.3,.058,.22],i===1?'#d8cdb9':'#efe8da');
 b.lathe([0,h,.0],[[0,.02],[.15,.03],[.2,.07],[.215,.13],[.205,.13],[.19,.075],[.14,.04],[0,.034]],'porcelain',48);b.lathe([0,h,0],[[.12,0],[.16,.02],[.2,.07]],'porcelain',48);
 b.cyl([0,h+.14,-d/2+.07],.013,.016,.28,gold);b.cyl([0,h+.275,-d/2+.14],.01,.01,.15,gold,[Math.PI/2,0,0]);
 b.lathe([w*.34,h,-.05],[[0,0],[.03,0],[.03,.12],[.012,.135],[.012,.16],[0,.16]],'gl:#1d1b1c',24);
 const mw=Math.min(1.0,w-.1);b.box([0,1.62,-d/2+.012],[mw,1.0,.02],'black');b.box([0,1.62,-d/2+.028],[mw-.07,.93,.006],'mirror');for(const s of [-1,1])b.box([s*(mw/2-.1),1.62,-d/2+.034],[.05,.82,.012],'led');
}
export function buildLobby(b:Builder,it:PlanItem){
 const {w,d,h}=it,k=it.catalogKey;
 if(k==='reception_desk')reception(b,w,d,h);
 else if(k==='showcase_cabinet')library(b,w,d,h,it.style==='niche');
 else if(k==='coffee_bar')coffeeBar(b,w,d,h);
 else if(k==='coffee_counter')counter(b,it);
 else if(k==='wc_lavabo')vanity(b,w,d,h);
 else if(k==='lobby_console'){
  // Sideboard by the lifts, rounded at its free end, with a flower vase, lamp and books.
  slab(b,w-.08,d-.06,0,.08,.1,'black');slab(b,w-.02,d-.02,.08,h-.12,.12,'black');slab(b,w+.015,d+.015,h-.04,.04,.14,'top',.006);
  const n=4,pw=(w-.28)/n;for(let i=0;i<n;i++)panel(b,-w/2+.14+pw*(i+.5),.1+(h-.18)/2,d/2-.008,pw,h-.2,i%2?-1:1);
  b.skin([-w*.3,h,0],[[0,0],[.06,0],[.075,.02],[.12,.12],[.125,.2],[.07,.3],[.045,.34],[.06,.38]],'sk:vase_satsuma',48);
  for(let i=0;i<11;i++){const a=i*2.4,t=.16+rnd(i)*.3,len=.3+rnd(i+5)*.22,x=-w*.3+Math.sin(a)*t*len,z=Math.cos(a)*t*len*.5;b.box([(-w*.3+x)/2,h+.36+len*.45,z/2],[.006,len,.006],'#4a3626',[Math.cos(a)*t*.5,0,-Math.sin(a)*t]);b.ball([x,h+.36+len*.9,z],[.036,.03,.036],i%3?'#f2d8cf':'#c9525a');}
  b.lathe([w*.32,h,0],[[0,0],[.07,0],[.08,.03],[.1,.1],[.06,.18],[.025,.2],[.025,.24]],'gl:#1d1b1c',40);b.lathe([w*.32,h+.23,0],[[.15,0],[.12,.22],[.0,.222]],'ds:#efdcb6',48);b.cyl([w*.32,h+.25,0],.1,.11,.03,'led');
  bookPile(b,.04,h,0,.19,.3,hashStr(it.id));
 }else if(k==='office_desk'){
  b.box([0,h-.015,0],[w-.01,.03,d],oak);for(const s of [-1,1])b.box([s*(w/2-.03),(h-.03)/2,0],[.03,h-.03,d-.06],'black');b.box([0,h-.2,-d/2+.06],[w-.08,.3,.018],'black');
  b.box([w*.3,h-.16,.04],[.36,.24,d-.14],'black');for(const y of [h-.1,h-.22])b.ball([w*.3,y,d/2-.02],[.01,.01,.01],gold);
  b.box([0,h+.008,-.14],[.2,.016,.14],'#1b1b1d');b.box([0,h+.1,-.16],[.025,.18,.02],'#1b1b1d');b.box([0,h+.3,-.15],[.56,.33,.018],'#17181a');b.box([0,h+.3,-.139],[.54,.31,.004],'#2f4a5e');
  b.box([0,h+.01,.1],[.42,.016,.13],'#26272a');b.ball([.3,h+.016,.1],[.03,.016,.05],'#26272a');books(b,-w*.45,-w*.28,h,-.16,.28,w*9+it.x);
 }else if(k==='office_chair'){
  for(let i=0;i<5;i++){const a=i*Math.PI*.4;b.box([Math.cos(a)*.14,.075,Math.sin(a)*.14],[.28,.03,.035],'#1c1b1b',[0,-a,0]);b.ball([Math.cos(a)*.27,.03,Math.sin(a)*.27],[.028,.028,.028],'#1c1b1b');}
  b.cyl([0,.25,0],.025,.03,.34,steel);b.soft([0,.46,.02],[.5,.1,.48],'amber');b.soft([0,.74,-.23],[.46,.5,.08],'amber',[-.12,0,0]);for(const s of [-1,1]){b.box([s*.27,.62,0],[.04,.03,.28],'#1c1b1b');b.box([s*.27,.53,-.08],[.03,.18,.03],'#1c1b1b');}
 }else if(k==='storage_shelf'){
  // Open shelving dressed for what the room stores (named in the drawing); the uniform store is a hanging rail.
  const name=it.name||'',seed=hashStr(it.id);
  if(/đồng phục/i.test(name)){uniformRail(b,w,h,d,seed);return;}
  const kind:ShelfKind=/đồ uống/i.test(name)?'drinks':/văn phòng/i.test(name)?'office':/sound/i.test(name)?'sound':FLOOR.id==='f2'?'spa':'supplies';
  for(const x of [-w/2+.02,0,w/2-.02])b.box([x,h/2,0],[.03,h,d],'black');
  const gap=(h-.1)/4;
  for(let r=0;r<5;r++){const y=.08+r*gap;b.box([0,y,0],[w,.026,d],oak);
   if(r<4)for(const [x0,x1] of [[-w/2+.035,-.015],[.015,w/2-.035]])dressShelf(b,kind,x0,x1,y+.013,0,d-.02,gap-.03,seed+r*2+(x0<0?0:1));}
 }else if(k==='side_table'){
  b.lathe([0,0,0],[[0,0],[w*.36,0],[w*.38,.02],[w*.2,h*.45],[w*.34,h-.04],[0,h-.04]],'gl:#1a1817',48);b.lathe([0,h-.04,0],[[0,0],[w/2-.006,0],[w/2,.01],[w/2,.034],[w/2-.006,.04],[0,.04]],'top',56);
  b.lathe([0,h,0],[[0,0],[.06,0],[.07,.03],[.09,.1],[.05,.17],[.022,.19],[.022,.22]],'gl:#23201f',40);b.lathe([0,h+.21,0],[[.15,0],[.125,.22],[0,.222]],'ds:#f0dfbc',48);b.cyl([0,h+.23,0],.1,.11,.03,'led');
 }else if(k==='wc_urinal'){
  b.soft([0,.78,-d/2+.05],[w,.72,.1],'porcelain');b.lathe([0,.46,.0],[[0,0],[.08,.01],[w*.42,.1],[w*.46,.18],[w*.4,.18],[w*.34,.12],[0,.07]],'porcelain',40);b.cyl([0,1.2,-d/2+.06],.014,.014,.12,steel);
 }
}
