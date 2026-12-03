import * as T from 'three';
import {PALETTE,type Palette} from '../data/themes';
import {pbr} from './pbr';
import {portoro} from './photo';

/* =====================================================================
 * Realistic themes: procedural CanvasTextures (wood grain, woven fabric, natural stone,
 * chinoiserie wallpaper, paintings, rugs, floor inlay, CNC screen, shoji light) and the
 * cached PBR materials built from them. Used only when a realistic theme is active.
 * Geometry UVs are in metres (see metricUV); a texture's `period` is the metres it covers.
 * ===================================================================== */

const P=():Palette=>PALETTE!;
function rng(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function seedOf(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
/** CSS colour of `hex` scaled by k (k<1 darker, k>1 towards white). */
/** Hex colour scaled like shade(). */
export function shadeHex(hex:string,k:number){const c=new T.Color(hex);if(k<=1)c.multiplyScalar(k);else c.lerp(new T.Color('#ffffff'),Math.min(1,k-1));return '#'+c.getHexString();}
export function shade(hex:string,k:number,alpha=1){const c=new T.Color(hex);if(k<=1)c.multiplyScalar(k);else c.lerp(new T.Color('#ffffff'),Math.min(1,k-1));return `rgba(${Math.round(c.r*255)},${Math.round(c.g*255)},${Math.round(c.b*255)},${alpha})`;}

const textures=new Map<string,T.Texture>();
function texture(key:string,w:number,h:number,draw:(x:CanvasRenderingContext2D,w:number,h:number,r:()=>number)=>void,period:[number,number]|null,opts:{srgb?:boolean}={}){
 const hit=textures.get(key);if(hit)return hit;
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d')!;draw(x,w,h,rng(seedOf(key)));
 const t=new T.CanvasTexture(c);if(opts.srgb!==false)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
 if(period){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/period[0],1/period[1]);}
 textures.set(key,t);return t;
}

/* ---------- surfaces ---------- */
/** Joinery wood: fine straight grain along u, period 1 m. */
export function woodTexture(base:string){return texture('wood'+base,512,512,(x,w,h,r)=>{
 x.fillStyle=base;x.fillRect(0,0,w,h);
 for(let i=0;i<150;i++){const y=r()*h,a=r()*.16+.03,dark=r()<.65;x.strokeStyle=dark?shade(base,.55,a):shade(base,1.25,a*.8);x.lineWidth=r()*2.2+.4;x.beginPath();x.moveTo(0,y);
  for(let s=1;s<=8;s++)x.lineTo(s*w/8,y+Math.sin(s*1.3+i)*r()*3);x.stroke();}
 for(let i=0;i<500;i++){x.fillStyle=shade(base,r()<.5?.6:1.2,.12);x.fillRect(r()*w,r()*h,r()*14+3,1);}
},[1,1]);}
/** Timber floor: staggered 140 mm planks, period 1.4 m. */
export function plankTexture(base:string){return texture('plank'+base,1024,1024,(x,S,_h,r)=>{
 const rows=10,h=S/rows,tones=[.9,1,1.08,.84,1.04,.95];
 for(let row=0;row<rows;row++){let px=-r()*S*.4;
  while(px<S){const len=S*(.35+r()*.4),tone=base&&shade(base,tones[Math.floor(r()*tones.length)]);x.fillStyle=tone;x.fillRect(px,row*h,len,h);
   for(let n=0;n<24;n++){x.strokeStyle=shade(base,.5,r()*.14);x.lineWidth=r()*2+.4;const py=row*h+r()*h;x.beginPath();x.moveTo(px,py);x.bezierCurveTo(px+len*.3,py+r()*4-2,px+len*.7,py+r()*4-2,px+len,py);x.stroke();}
   x.fillStyle=shade(base,.45,.6);x.fillRect(px,row*h,2,h);px+=len;}
  x.fillStyle=shade(base,.4,.5);x.fillRect(0,row*h,S,2);}
},[1.4,1.4]);}
/** Woven upholstery: warp/weft with slub noise, period 0.25 m. */
export function fabricTexture(base:string){return texture('fabric'+base,256,256,(x,w,h,r)=>{
 x.fillStyle=base;x.fillRect(0,0,w,h);
 for(let i=0;i<w;i+=2){x.fillStyle=shade(base,i%4?1.08:.9,.35);x.fillRect(i,0,1,h);x.fillStyle=shade(base,i%4?.92:1.1,.3);x.fillRect(0,i,w,1);}
 for(let i=0;i<900;i++){x.fillStyle=shade(base,r()<.5?.8:1.18,.25);x.fillRect(r()*w,r()*h,r()*6+1,1);}
},[.25,.25]);}
/** Natural stone: clouded base with branching veins, period `period` m; `tile` draws joints. */
export function stoneTexture(base:string,vein:string,period=1.2,tile=0){return texture(`stone${base}${vein}${period}${tile}`,1024,1024,(x,w,h,r)=>{
 x.fillStyle=base;x.fillRect(0,0,w,h);
 for(let i=0;i<60;i++){const cx=r()*w,cy=r()*h,rad=r()*220+60,g=x.createRadialGradient(cx,cy,0,cx,cy,rad);const k=r()<.5?.9:1.08;g.addColorStop(0,shade(base,k,.35));g.addColorStop(1,shade(base,k,0));x.fillStyle=g;x.fillRect(0,0,w,h);}
 const walk=(px:number,py:number,ang:number,len:number,width:number,alpha:number,depth:number)=>{
  x.strokeStyle=shade(vein,1,alpha);x.lineWidth=width;x.lineCap='round';x.beginPath();x.moveTo(px,py);
  for(let s=0;s<len;s++){ang+=(r()-.5)*.5;px+=Math.cos(ang)*8;py+=Math.sin(ang)*8;x.lineTo(px,py);
   if(depth<2&&r()<.04){x.stroke();walk(px,py,ang+(r()-.5)*1.6,len*.4,width*.55,alpha*.8,depth+1);x.strokeStyle=shade(vein,1,alpha);x.lineWidth=width;x.beginPath();x.moveTo(px,py);}}
  x.stroke();};
 for(let i=0;i<7;i++){const y=r()*h;for(const off of [-w,0,w]){x.save();x.translate(off,0);walk(-40,y,(r()-.5)*.8,150,r()*2.4+.8,.55,0);x.restore();}}
 for(let i=0;i<500;i++){x.fillStyle=shade(vein,1,.12);x.fillRect(r()*w,r()*h,1.5,1.5);}
 if(tile){x.strokeStyle=shade(base,.7,.55);x.lineWidth=2.5;for(let i=0;i<=tile;i++){const p=i*w/tile;x.beginPath();x.moveTo(p,0);x.lineTo(p,h);x.moveTo(0,p);x.lineTo(w,p);x.stroke();}}
},[period,period]);}
/** Chinoiserie silk wallpaper (Indochine columns), after the heritage-suite reference: a pale gold silk ground
 * strewn with small hand-painted vignettes (blossom trees, bamboo clumps, orchid tufts, teal rocks, wave strokes,
 * birds and seal marks) in fine ink outline. Period 1.1 m, tiles both ways.
 * Each vignette draws from its own seeded rng, so it can be repeated at the wrap offsets identically. */
export function chinoiserieTexture(){return texture('chinoiserie3',2048,2048,(x,w,h,r)=>{
 x.lineCap='round';x.lineJoin='round';
 const INK='rgba(58,52,38,.75)',WHITE='#faf6ec',BARK='#5d4a36',TEAL=['#6f9e98','#4c7a75','#355c59'],GREEN=['#5f8f7c','#3f6b5d','#2c4c43'];
 // Silk ground: pale gold, soft clouding, horizontal slubs.
 const g0=x.createLinearGradient(0,0,w,h);g0.addColorStop(0,'#dcc48e');g0.addColorStop(.5,'#e3cd9a');g0.addColorStop(1,'#d8bf88');x.fillStyle=g0;x.fillRect(0,0,w,h);
 const around=(cx:number,cy:number,pad:number,f:(ox:number,oy:number)=>void)=>{for(const ox of [-w,0,w])for(const oy of [-h,0,h])
  if(cx+ox>-pad&&cx+ox<w+pad&&cy+oy>-pad&&cy+oy<h+pad)f(ox,oy);};
 for(let i=0;i<60;i++){const cx=r()*w,cy=r()*h,rad=r()*360+140,dark=r()<.5;around(cx,cy,rad,(ox,oy)=>{const g=x.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
  g.addColorStop(0,dark?'rgba(150,118,66,.09)':'rgba(250,234,196,.12)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(cx+ox-rad,cy+oy-rad,rad*2,rad*2);});}
 for(let i=0;i<7000;i++){x.fillStyle=`rgba(${r()<.5?'255,244,214':'120,92,52'},${r()*.06})`;x.fillRect(r()*w,r()*h,r()*70+8,1);}
 const blade=(q:()=>number,px:number,py:number,ang:number,len:number,wd:number,c0:string,c1:string,bend=.25)=>{
  // Tapered leaf with a gradient and a fine ink edge.
  x.save();x.translate(px,py);x.rotate(ang);const g=x.createLinearGradient(0,-wd,0,wd);g.addColorStop(0,c0);g.addColorStop(1,c1);x.fillStyle=g;
  const t=len*bend*(q()-.3);x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(len*.45,-wd*1.2+t*.3,len,t);x.quadraticCurveTo(len*.5,wd*.9+t*.3,0,0);x.fill();
  x.strokeStyle=INK;x.lineWidth=.9;x.stroke();x.restore();};
 const flower=(px:number,py:number,fr:number,rot:number)=>{
  x.save();x.translate(px,py);x.rotate(rot);x.fillStyle=WHITE;x.strokeStyle='rgba(120,110,90,.55)';x.lineWidth=.8;
  for(let k=0;k<5;k++){const a=k*Math.PI*2/5;x.beginPath();x.ellipse(Math.cos(a)*fr*.55,Math.sin(a)*fr*.55,fr*.48,fr*.4,a,0,Math.PI*2);x.fill();x.stroke();}
  x.fillStyle='#c9a24e';x.beginPath();x.arc(0,0,fr*.2,0,Math.PI*2);x.fill();x.restore();};
 const tuft=(q:()=>number,px:number,py:number,n:number,len:number,col:string)=>{
  x.strokeStyle=col;for(let k=0;k<n;k++){const a=-Math.PI/2+(q()-.5)*1.6,l=len*(.5+q()*.6),bend=(q()-.5)*.8;x.lineWidth=1.4+q()*1.2;
   x.beginPath();x.moveTo(px+(q()-.5)*20,py);x.quadraticCurveTo(px+Math.cos(a)*l*.5,py+Math.sin(a)*l*.5,px+Math.cos(a+bend)*l,py+Math.sin(a+bend)*l);x.stroke();}};
 const rock=(q:()=>number,px:number,py:number,rw:number)=>{
  // Overlapping teal mounds with darker shadow sides and ink outline.
  const n=2+Math.floor(q()*3);for(let k=0;k<n;k++){const bx=px+(q()-.5)*rw,by=py-q()*rw*.25,rx=rw*(.3+q()*.35),ry=rx*(.55+q()*.3);
   const g=x.createLinearGradient(bx,by-ry,bx+rx*.4,by+ry);g.addColorStop(0,TEAL[0]);g.addColorStop(.6,TEAL[1]);g.addColorStop(1,TEAL[2]);x.fillStyle=g;
   x.beginPath();x.ellipse(bx,by,rx,ry,(q()-.5)*.4,Math.PI,0);x.closePath();x.fill();x.strokeStyle=INK;x.lineWidth=1.2;x.stroke();
   x.strokeStyle='rgba(30,60,58,.5)';x.lineWidth=1;for(let d=0;d<4;d++){const dx=bx+(q()-.5)*rx,dy=by-q()*ry*.6;x.beginPath();x.moveTo(dx,dy);x.lineTo(dx+6,dy+2);x.stroke();}}};
 const waves=(q:()=>number,px:number,py:number,len:number)=>{
  x.strokeStyle='rgba(98,104,86,.8)';for(let row=0;row<3;row++){const y=py+row*13,l=len*(1-row*.18),ph=q()*6;x.lineWidth=2.2-row*.4;x.beginPath();
   for(let s=0;s<=24;s++){const t=s/24,xx=px+row*9+t*l,yy=y+Math.sin(t*Math.PI*3+ph)*5;s?x.lineTo(xx,yy):x.moveTo(xx,yy);}x.stroke();}
  x.beginPath();x.arc(px+len*.55,py-4,7,Math.PI,Math.PI*2.4);x.stroke();};
 const birds=(q:()=>number,px:number,py:number)=>{
  x.strokeStyle='rgba(70,58,44,.85)';x.lineWidth=1.6;const n=1+Math.floor(q()*3);
  for(let k=0;k<n;k++){const bx=px+k*26+(q()-.5)*10,by=py+(q()-.5)*16,s=7+q()*5;x.beginPath();x.moveTo(bx-s,by-s*.4);x.quadraticCurveTo(bx-s*.4,by-s*.5,bx,by);x.quadraticCurveTo(bx+s*.4,by-s*.6,bx+s,by-s*.5);x.stroke();}};
 const seal=(q:()=>number,px:number,py:number)=>{
  // A short column of calligraphy and a vermilion seal.
  x.strokeStyle='rgba(72,58,42,.8)';x.lineWidth=1.6;for(let k=0;k<3+Math.floor(q()*3);k++){const y=py+k*14;x.beginPath();x.moveTo(px-5,y);x.lineTo(px+5,y+2);x.moveTo(px,y-4);x.lineTo(px+(q()-.5)*6,y+7);x.stroke();}
  x.fillStyle='rgba(168,58,40,.85)';x.fillRect(px+10,py+4,9,9);};
 const tree=(q:()=>number,px:number,py:number,sz:number)=>{
  // Gnarled blossom tree on a grassy knoll: tapering trunk, two or three limbs, white blossom clusters with leaf dabs.
  tuft(q,px,py,14,sz*.18,'#6f8758');
  const limb=(bx:number,by:number,ang:number,len:number,wd:number,d:number)=>{
   let ax=bx,ay=by;const steps=7;
   for(let s=0;s<steps;s++){const nx=ax+Math.cos(ang)*len/steps,ny=ay+Math.sin(ang)*len/steps,ww=wd*(1-s/steps*.6);
    x.strokeStyle='#3c2e22';x.lineWidth=ww+1.6;x.beginPath();x.moveTo(ax,ay);x.lineTo(nx,ny);x.stroke();
    x.strokeStyle=BARK;x.lineWidth=ww;x.beginPath();x.moveTo(ax,ay);x.lineTo(nx,ny);x.stroke();
    x.strokeStyle='rgba(170,140,100,.5)';x.lineWidth=ww*.25;x.beginPath();x.moveTo(ax-ww*.2,ay);x.lineTo(nx-ww*.2,ny);x.stroke();
    ax=nx;ay=ny;ang+=(q()-.5)*.55;
    if(d<2&&s>2&&q()<.35)limb(ax,ay,ang+(q()<.5?-1:1)*(.6+q()*.4),len*.55,ww*.6,d+1);}
   // Blossom cluster at the tip.
   const n=8+Math.floor(q()*10);for(let k=0;k<n;k++){const a=q()*Math.PI*2,rr=q()*sz*.13;
    if(q()<.3)blade(q,ax+Math.cos(a)*rr,ay+Math.sin(a)*rr,q()*6,14+q()*10,4,GREEN[0],GREEN[1]);
    flower(ax+Math.cos(a)*rr,ay+Math.sin(a)*rr*.7,6+q()*4,q()*6);}};
  limb(px,py,-Math.PI/2+(q()-.5)*.5,sz*.42,13,0);limb(px,py-sz*.15,-Math.PI/2+(q()<.5?-.8:.8),sz*.32,8,1);
  if(q()<.6)rock(q,px+sz*.18,py+4,sz*.16);};
 const bamboo=(q:()=>number,px:number,py:number,sz:number)=>{
  const n=2+Math.floor(q()*2);
  for(let k=0;k<n;k++){const bx=px+(k-n/2)*16+(q()-.5)*8,lean=(q()-.5)*.25,top=sz*(.55+q()*.35),wd=5+q()*2;let y=py,cx=bx;
   while(y>py-top){const seg=28+q()*16,ny=Math.max(py-top,y-seg),nx=cx+lean*(y-ny);
    x.strokeStyle=GREEN[2];x.lineWidth=wd+1.4;x.beginPath();x.moveTo(cx,y);x.lineTo(nx,ny+2);x.stroke();
    x.strokeStyle=GREEN[0];x.lineWidth=wd;x.beginPath();x.moveTo(cx,y);x.lineTo(nx,ny+2);x.stroke();
    x.strokeStyle=GREEN[2];x.lineWidth=1.4;x.beginPath();x.moveTo(nx-wd*.7,ny);x.lineTo(nx+wd*.7,ny);x.stroke();
    if(q()<.45){const dir=q()<.5?-1:1,m=3+Math.floor(q()*3);for(let l=0;l<m;l++)blade(q,nx,ny,(dir<0?Math.PI:0)+dir*(.2+l*.32+q()*.15),30+q()*26,6+q()*2,l%2?GREEN[0]:GREEN[1],GREEN[2],.4);}
    cx=nx;y=ny;}}
  tuft(q,px,py,8,sz*.12,'#6f8758');};
 const orchid=(q:()=>number,px:number,py:number,sz:number)=>{
  // Arching grass blades with stems of white florets (the lily-grass tufts in the reference).
  for(let k=0;k<12;k++){const a=-Math.PI/2+(q()-.5)*2.2,l=sz*(.18+q()*.22);
   x.strokeStyle=k%3?GREEN[1]:'#7d9466';x.lineWidth=2+q()*1.5;x.beginPath();x.moveTo(px,py);
   x.quadraticCurveTo(px+Math.cos(a)*l*.6,py+Math.sin(a)*l*.9,px+Math.cos(a)*l*1.1,py+Math.sin(a)*l*.6+l*.2);x.stroke();}
  for(let k=0;k<3+Math.floor(q()*3);k++){const a=-Math.PI/2+(q()-.5)*.9,l=sz*(.25+q()*.18),tx=px+Math.cos(a)*l,ty=py+Math.sin(a)*l;
   x.strokeStyle='#6c7f56';x.lineWidth=1.3;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+Math.cos(a)*l*.5+6,py+Math.sin(a)*l*.5,tx,ty);x.stroke();
   for(let f=0;f<5;f++){const t=.55+f*.1;flower(px+(tx-px)*t+(f%2?5:-5),py+(ty-py)*t,4+q()*1.5,q()*6);}}};
 // Staggered grid of vignettes: 5 columns x 5 rows, each with a lead motif and two small fillers.
 const COLS=5,ROWS=5,cw=w/COLS,ch=h/ROWS,kinds=['tree','bamboo','orchid','rock','tree','orchid','bamboo','tree','rock'];
 let seed=7;
 for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++){
  const kind=kinds[(row*4+col*2+(row%2))%kinds.length],cx=(col+(row%2)*.5+.5)*cw+(r()-.5)*cw*.25,cy=(row+.8)*ch+(r()-.5)*ch*.1,s=++seed*7919;
  around(cx,cy,cw*1.2,(ox,oy)=>{const q=rng(s);x.save();x.translate(ox,oy);
   if(kind==='tree')tree(q,cx,cy,ch*1.15);else if(kind==='bamboo')bamboo(q,cx,cy,ch*1.1);else if(kind==='orchid')orchid(q,cx,cy,ch*1.2);
   else{rock(q,cx,cy,ch*.36);tuft(q,cx-24,cy,12,ch*.18,'#6f8758');orchid(q,cx+34,cy+2,ch*.75);}
   x.restore();});
  for(let f=0;f<2;f++){const fx=cx+(f?1:-1)*cw*(.3+r()*.12),fy=cy-ch*(.35+r()*.4),filler=Math.floor(r()*4);
   around(fx,fy,cw,(ox,oy)=>{const q=rng(s+1+f);x.save();x.translate(ox,oy);
    if(filler===0)waves(q,fx-60,fy,130);else if(filler===1)birds(q,fx,fy);else if(filler===2){seal(q,fx,fy);waves(q,fx-90,fy+60,100);}
    else{tuft(q,fx,fy+20,9,ch*.14,'#7d9466');flower(fx-8,fy+2,5,1);flower(fx+10,fy-6,5,2);}
    x.restore();});}
 }
 // A thin varnish to settle the paint into the silk.
 x.globalCompositeOperation='multiply';x.fillStyle='rgba(244,232,206,.25)';x.fillRect(0,0,w,h);x.globalCompositeOperation='source-over';
},[1.1,1.1]);}
/** Painting for the wall behind the bar (3:2). */
export function paintingTexture(kind:Palette['painting']){return texture('painting'+kind,1600,1066,(x,w,h,r)=>{
 if(kind==='teal-botanical'){
  const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#46696a');g.addColorStop(1,'#3a5655');x.fillStyle=g;x.fillRect(0,0,w,h);
  for(let i=0;i<120;i++){const cx=r()*w,cy=r()*h,rad=r()*160+40,gg=x.createRadialGradient(cx,cy,0,cx,cy,rad);gg.addColorStop(0,'rgba(20,40,40,.18)');gg.addColorStop(1,'rgba(20,40,40,0)');x.fillStyle=gg;x.fillRect(0,0,w,h);}
  // Old pine: twisting trunk from the lower left, needle clusters in cream-gold.
  x.strokeStyle='#d9c9a0';x.lineCap='round';
  const limb=(px:number,py:number,ang:number,len:number,wd:number,d:number)=>{x.lineWidth=wd;x.beginPath();x.moveTo(px,py);
   for(let s=0;s<len;s++){ang+=(r()-.5)*.3;px+=Math.cos(ang)*16;py+=Math.sin(ang)*16;x.lineTo(px,py);}x.stroke();
   for(let c=0;c<5;c++){const cx=px+(r()-.5)*90,cy=py+(r()-.5)*40;for(let n=0;n<26;n++){const a=Math.PI+(n/26)*Math.PI+(r()-.5)*.1;x.lineWidth=1.6;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+Math.cos(a)*38,cy+Math.sin(a)*18);x.stroke();}}
   if(d<2)for(let k=0;k<2;k++)limb(px,py,ang+(r()-.5)*1.4,len*.6,wd*.6,d+1);};
  limb(80,h+20,-1.1,26,16,0);limb(260,h,-1.4,22,10,1);
  // Bamboo grove on the right.
  for(const bx of [1180,1290,1400,1480]){x.fillStyle='#cdb98a';for(let y=-20;y<h;y+=95){x.fillRect(bx,y,12,88);}
   for(let k=0;k<5;k++){const y=r()*h;for(let l=0;l<4;l++){x.save();x.translate(bx+6,y);x.rotate((r()<.5?-1:1)*(.4+l*.25));x.fillStyle='#bfae80';x.beginPath();x.ellipse(40,0,42,6,0,0,Math.PI*2);x.fill();x.restore();}}}
  // White flowers.
  for(let i=0;i<40;i++){const fx=500+r()*600,fy=h*.45+r()*h*.5,fr=r()*7+6;x.fillStyle='#f1ece0';for(let p=0;p<5;p++){const a=p*1.2566;x.beginPath();x.arc(fx+Math.cos(a)*fr*.7,fy+Math.sin(a)*fr*.7,fr*.55,0,Math.PI*2);x.fill();}x.fillStyle='#c9a45f';x.beginPath();x.arc(fx,fy,fr*.28,0,Math.PI*2);x.fill();}
 }else{
  // Ink-wash pine forest in mist: paper ground, receding ridges, layered pines.
  const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#d6d2ca');g.addColorStop(1,'#bcb4ac');x.fillStyle=g;x.fillRect(0,0,w,h);
  for(let layer=0;layer<4;layer++){const base=h*(.42+layer*.13),alpha=.18+layer*.17;x.fillStyle=`rgba(${60-layer*12},${60-layer*12},${58-layer*12},${alpha})`;x.beginPath();x.moveTo(0,h);let y=base;
   for(let px=0;px<=w;px+=20){y+=(r()-.5)*26;y=Math.max(base-120,Math.min(base+60,y));x.lineTo(px,y);}x.lineTo(w,h);x.fill();
   const mist=x.createLinearGradient(0,base-40,0,base+90);mist.addColorStop(0,'rgba(214,210,202,0)');mist.addColorStop(1,'rgba(214,210,202,.55)');x.fillStyle=mist;x.fillRect(0,base-40,w,130);
   const n=layer<2?14:7;for(let i=0;i<n;i++){const tx=r()*w,ty=base-20+r()*40,th=(70+layer*60)*(.7+r()*.6),ink=`rgba(${40-layer*8},${40-layer*8},${38-layer*8},${.35+layer*.17})`;
    x.strokeStyle=ink;x.lineWidth=2+layer*1.5;x.beginPath();x.moveTo(tx,ty);x.lineTo(tx+(r()-.5)*10,ty-th);x.stroke();x.fillStyle=ink;
    for(let t=0;t<6;t++){const yy=ty-th*(.35+t*.12),ww=(1-t*.13)*th*.38;x.beginPath();x.ellipse(tx+(r()-.5)*8,yy,ww,4+layer*1.5,(r()-.5)*.2,0,Math.PI*2);x.fill();}}}
  x.fillStyle='rgba(150,40,30,.85)';x.fillRect(w-120,h-150,34,48);
 }
},null);}
/** Rug (not tiled): Indochine navy lattice with cream key border; Zen sand wool with three sculpted ribs. */
export function rugTexture(round:boolean){const [field,border]=P().rug,zen=P().column==='shoji';return texture(`rug${field}${round}`,1024,1024,(x,w,h,r)=>{
 const cx=w/2,cy=h/2,shape=(inset:number)=>{x.beginPath();if(round)x.arc(cx,cy,w/2-inset,0,Math.PI*2);else x.rect(inset,inset,w-2*inset,h-2*inset);};
 if(!zen){
  x.fillStyle=field;shape(0);x.fill();x.fillStyle=border;shape(40);x.fill();x.fillStyle=field;shape(150);x.fill();
  // Key / lattice band in the border.
  x.save();shape(40);x.clip();x.strokeStyle=field;x.lineWidth=8;for(let i=0;i<w;i+=46){x.strokeRect(i+8,48,26,26);x.strokeRect(i+8,h-74,26,26);x.strokeRect(48,i+8,26,26);x.strokeRect(w-74,i+8,26,26);}
  for(let i=0;i<w;i+=46){x.strokeRect(i+8,96,26,26);x.strokeRect(i+8,h-122,26,26);x.strokeRect(96,i+8,26,26);x.strokeRect(w-122,i+8,26,26);}x.restore();
  // Field: fine octagonal trellis.
  x.save();shape(150);x.clip();x.strokeStyle='rgba(233,225,207,.22)';x.lineWidth=3;for(let i=-w;i<w*2;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i+h,h);x.moveTo(i,h);x.lineTo(i+h,0);x.stroke();}x.restore();
  x.strokeStyle='#b08d57';x.lineWidth=4;shape(150);x.stroke();x.strokeStyle='#1e2d44';x.lineWidth=14;shape(7);x.stroke();
 }else{
  x.fillStyle=field;shape(0);x.fill();
  for(let i=0;i<14000;i++){x.fillStyle=shade(field,r()<.5?.9:1.08,.35);x.fillRect(r()*w,r()*h,r()*3+1,r()*3+1);}
  for(const inset of [70,110,150]){x.strokeStyle=shade(border,.8,.65);x.lineWidth=10;shape(inset);x.stroke();x.strokeStyle='rgba(255,252,245,.45)';x.lineWidth=3;shape(inset-6);x.stroke();}
 }
},null);}
/** Radial floor inlay under the flower table / chandelier. */
export function medallionTexture(){const p=P(),zen=p.column==='shoji';return texture('medallion'+p.brass,1024,1024,(x,w)=>{
 const c=w/2,ground=zen?'#2b2520':'#e7dfcd',dark=zen?'#d8cdb4':p.wcBorder[0];
 x.fillStyle=ground;x.beginPath();x.arc(c,c,c,0,Math.PI*2);x.fill();
 for(const [r,col,wd] of [[c-6,p.brass,10],[c-40,dark,18],[c*.62,p.brass,6],[c*.3,dark,10]] as const){x.strokeStyle=col;x.lineWidth=wd;x.beginPath();x.arc(c,c,r,0,Math.PI*2);x.stroke();}
 for(let i=0;i<16;i++){const a=i*Math.PI/8,long=i%2===0;x.fillStyle=long?dark:p.brass;x.beginPath();x.moveTo(c,c);
  x.lineTo(c+Math.cos(a-.12)*c*.25,c+Math.sin(a-.12)*c*.25);x.lineTo(c+Math.cos(a)*c*(long?.86:.6),c+Math.sin(a)*c*(long?.86:.6));x.lineTo(c+Math.cos(a+.12)*c*.25,c+Math.sin(a+.12)*c*.25);x.closePath();x.fill();}
 x.fillStyle=p.brass;x.beginPath();x.arc(c,c,30,0,Math.PI*2);x.fill();
},null);}
/** "Flower of life" CNC fretwork, transparent between the timber lines; period 0.36 m. */
export function cncTexture(wood:string){return texture('cnc'+wood,512,512,(x,w)=>{
 x.clearRect(0,0,w,w);x.strokeStyle=wood;x.lineWidth=14;const r=w/4;
 for(let i=-1;i<=5;i++)for(let j=-1;j<=5;j++){const cx=i*r+(j%2?r/2:0),cy=j*r*.866;x.beginPath();x.arc(cx,cy,r/2,0,Math.PI*2);x.stroke();}
 x.lineWidth=18;x.strokeRect(0,0,w,w);
},[.36,.36]);}
/** Shoji: warm linen with a timber grid (2 × 4), not tiled. */
export function shojiTexture(){return texture('shoji',128,256,(x,w,h)=>{
 x.fillStyle='#fff0d4';x.fillRect(0,0,w,h);x.fillStyle='#2b2620';
 for(let i=0;i<=2;i++)x.fillRect(i*(w-8)/2,0,8,h);for(let j=0;j<=4;j++)x.fillRect(0,j*(h-8)/4,w,8);
},null);}
/** Bead-and-reel moulding strip: one bead per 50 mm × 35 mm. */
export function beadTexture(base:string){return texture('bead'+base,128,64,(x,w,h)=>{
 x.fillStyle=shade(base,.55);x.fillRect(0,0,w,h);
 const g=x.createRadialGradient(w*.4,h*.4,2,w/2,h/2,h*.45);g.addColorStop(0,shade(base,1.35));g.addColorStop(1,shade(base,.8));x.fillStyle=g;x.beginPath();x.ellipse(w/2,h/2,w*.36,h*.42,0,0,Math.PI*2);x.fill();
},[.05,.035]);}

/* ---------- materials ---------- */
const materials=new Map<string,T.MeshStandardMaterial>();
function cached(key:string,make:()=>T.MeshStandardMaterial){let m=materials.get(key);if(!m){m=make();materials.set(key,m);}return m;}
// Photographic PBR finishes (src/world/pbr.ts): grey detail × palette colour, real normal + roughness maps.
/** Joinery timber: walnut veneer grain under a thin satin lacquer; dark tones use black oak. */
export const wood=(color=P().wood,rough=.5)=>cached('wood'+color+rough,()=>pbr(color===P().woodDark?'black_oak_veneer':'american_walnut_veneer',{color,roughness:rough,clearcoat:.3,clearcoatRoughness:.3}));
/** Upholstery: velvet (default, with sheen), linen or wool herringbone. */
export const fabric=(color:string,weave:'velvet'|'linen'|'wool'='velvet')=>cached('fabric'+color+weave,()=>weave==='velvet'
 ?pbr('velour_velvet',{color,roughness:.85,sheen:1,sheenColor:shadeHex(color,1.35),sheenRoughness:.45,normalScale:.8})
 :pbr(weave==='linen'?'rough_linen':'poly_wool_herringbone',{color,roughness:.9,sheen:.4,sheenColor:shadeHex(color,1.2),sheenRoughness:.7}));
/** Polished natural stone (marble photo set tinted to the palette), honed under a clear coat. */
// Black washroom stone is the Portoro marble cut from the theme photos.
export const stone=(base=P().stone[0],_vein=P().stone[1],rough=.28,period=1.2,_tile=0)=>new T.Color(base).getHSL({h:0,s:0,l:0}).l<.12?portoro():cached(`stone${base}${rough}${period}`,()=>pbr('marble_01',{color:base,roughness:Math.max(.25,rough*1.4),period:period*1.25,clearcoat:.7,clearcoatRoughness:Math.max(.03,rough*.25)}));
/** Satin-brushed brass. */
export const brass=()=>cached('brass',()=>pbr('brushed_steel',{color:P().brass,metalness:1,roughness:.26,normalScale:.25,period:.35}));
/** Painted plaster: limewash relief from a real wall scan, tinted to the paint colour. */
export const paint=(color:string,rough=.88)=>cached('paint'+color+rough,()=>pbr('beige_wall_001',{color,roughness:rough,normalScale:.4}));
export const glow=(color=P().lamp,intensity=2)=>cached('glow'+color+intensity,()=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.6}));
// Clear glass: faint body colour, strong environment reflections, a polished clear coat.
export const glass=(color='#dfe8e6',opacity=.32)=>cached('glass'+color+opacity,()=>new T.MeshPhysicalMaterial({color,transparent:true,opacity:opacity*.7,roughness:.03,metalness:0,ior:1.5,specularIntensity:1,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.6,depthWrite:false,side:T.DoubleSide}));
export const mirror=()=>cached('mirror',()=>new T.MeshStandardMaterial({color:'#cfd8d6',metalness:.95,roughness:.04,side:T.DoubleSide}));
export const ceramic=(color:string)=>cached('ceramic'+color,()=>new T.MeshPhysicalMaterial({color,roughness:.32,metalness:0,clearcoat:1,clearcoatRoughness:.05}));
// Silk: painted map over a fine linen weave, soft sheen at grazing angles.
export const chinoiserie=()=>cached('chinoiserie',()=>{const weave=pbr('rough_linen',{period:.18});
 return new T.MeshPhysicalMaterial({map:chinoiserieTexture(),normalMap:weave.normalMap,normalScale:new T.Vector2(.35,.35),roughness:.62,metalness:0,sheen:.6,sheenColor:new T.Color('#f2dcb0'),sheenRoughness:.45});});
export const bead=(color:string)=>cached('bead'+color,()=>new T.MeshStandardMaterial({map:beadTexture(color),roughness:.45,metalness:color===P().brass?.6:0}));
export const shoji=()=>cached('shoji',()=>new T.MeshStandardMaterial({map:shojiTexture(),emissive:'#ffd9a0',emissiveMap:shojiTexture(),emissiveIntensity:1.1,roughness:.8}));
export const cnc=()=>cached('cnc',()=>new T.MeshStandardMaterial({map:cncTexture(P().wood),alphaTest:.5,side:T.DoubleSide,roughness:.6}));

/** Box-projected UVs in metres from position and normal (any geometry, local units). */
export function metricUV(geo:T.BufferGeometry){
 const pos=geo.getAttribute('position'),nor=geo.getAttribute('normal');if(!nor)geo.computeVertexNormals();
 const n=geo.getAttribute('normal'),uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
  if(ay>=ax&&ay>=az){uv[i*2]=pos.getX(i);uv[i*2+1]=pos.getZ(i);}else if(ax>=az){uv[i*2]=pos.getZ(i);uv[i*2+1]=pos.getY(i);}else{uv[i*2]=pos.getX(i);uv[i*2+1]=pos.getY(i);}}
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));return geo;
}
/** Box with UVs in metres, so tiled textures keep real-world scale. */
export function metricBox(w:number,h:number,d:number){return metricUV(new T.BoxGeometry(w,h,d));}
