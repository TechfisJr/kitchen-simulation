import * as T from 'three';
import {PALETTE,type Palette} from '../data/themes';
import {pbr} from './pbr';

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
/** Chinoiserie silk wallpaper (Indochine columns): ochre ground, bamboo, blossom branches; period 1.2 m. */
export function chinoiserieTexture(){return texture('chinoiserie',1024,1024,(x,w,h,r)=>{
 const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#a8906c');g.addColorStop(.5,'#a38a67');g.addColorStop(1,'#9c8562');x.fillStyle=g;x.fillRect(0,0,w,h);
 for(let i=0;i<2000;i++){x.fillStyle=`rgba(255,240,210,${r()*.06})`;x.fillRect(r()*w,r()*h,r()*30,1);}
 // Bamboo stalks with nodes and leaf sprays.
 for(const bx of [120,560,840]){for(const off of [0]){const x0=bx+off;x.fillStyle='#6f7650';
   for(let y=0;y<h;y+=110){x.fillRect(x0,y,16,104);x.fillStyle='#55603e';x.fillRect(x0-2,y+104,20,6);x.fillStyle='#6f7650';}
   for(let k=0;k<6;k++){const y=r()*h,dir=r()<.5?-1:1;for(let l=0;l<5;l++){x.save();x.translate(x0+8,y);x.rotate(dir*(.5+l*.22));x.fillStyle=l%2?'#5f6b45':'#78855a';x.beginPath();x.ellipse(dir*46,0,48,8,0,0,Math.PI*2);x.fill();x.restore();}}}}
 // Blossom branches (plum / peach): dark twigs, white five-petal flowers.
 const branch=(px:number,py:number,ang:number,len:number,wd:number,d:number)=>{
  x.strokeStyle='#4a3626';x.lineWidth=wd;x.lineCap='round';x.beginPath();x.moveTo(px,py);
  for(let s=0;s<len;s++){ang+=(r()-.5)*.35;px+=Math.cos(ang)*14;py+=Math.sin(ang)*14;x.lineTo(px,py);
   if(r()<.25){const fx=px+(r()-.5)*24,fy=py+(r()-.5)*24,fr=r()*6+7;x.save();x.fillStyle='#f4eee2';for(let p=0;p<5;p++){const a=p*Math.PI*2/5;x.beginPath();x.arc(fx+Math.cos(a)*fr*.7,fy+Math.sin(a)*fr*.7,fr*.6,0,Math.PI*2);x.fill();}x.fillStyle='#d49b7a';x.beginPath();x.arc(fx,fy,fr*.3,0,Math.PI*2);x.fill();x.restore();x.beginPath();x.moveTo(px,py);}
   if(d<2&&r()<.08){x.stroke();branch(px,py,ang+(r()<.5?-.8:.8),len*.5,wd*.6,d+1);x.strokeStyle='#4a3626';x.lineWidth=wd;x.beginPath();x.moveTo(px,py);}}
  x.stroke();};
 branch(0,760,-.45,60,7,0);branch(w*.55,420,-.6,40,6,0);branch(w*.3,1000,-.9,40,5,0);
 // Water ripples near the hem of each repeat.
 x.strokeStyle='rgba(240,232,214,.35)';x.lineWidth=2;for(let i=0;i<14;i++){const y=900+r()*110,x0=r()*w;x.beginPath();x.moveTo(x0,y);x.quadraticCurveTo(x0+30,y-10,x0+60,y);x.stroke();}
},[1.2,1.2]);}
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
export const stone=(base=P().stone[0],_vein=P().stone[1],rough=.28,period=1.2,_tile=0)=>cached(`stone${base}${rough}${period}`,()=>pbr('marble_01',{color:base,roughness:Math.max(.25,rough*1.4),period:period*1.25,clearcoat:.7,clearcoatRoughness:Math.max(.03,rough*.25)}));
/** Satin-brushed brass. */
export const brass=()=>cached('brass',()=>pbr('brushed_steel',{color:P().brass,metalness:1,roughness:.26,normalScale:.25,period:.35}));
/** Painted plaster: limewash relief from a real wall scan, tinted to the paint colour. */
export const paint=(color:string,rough=.88)=>cached('paint'+color+rough,()=>pbr('beige_wall_001',{color,roughness:rough,normalScale:.4}));
export const glow=(color=P().lamp,intensity=2)=>cached('glow'+color+intensity,()=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.6}));
// Clear glass: faint body colour, strong environment reflections, a polished clear coat.
export const glass=(color='#dfe8e6',opacity=.32)=>cached('glass'+color+opacity,()=>new T.MeshPhysicalMaterial({color,transparent:true,opacity:opacity*.7,roughness:.03,metalness:0,ior:1.5,specularIntensity:1,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.6,depthWrite:false,side:T.DoubleSide}));
export const mirror=()=>cached('mirror',()=>new T.MeshStandardMaterial({color:'#cfd8d6',metalness:.95,roughness:.04,side:T.DoubleSide}));
export const ceramic=(color:string)=>cached('ceramic'+color,()=>new T.MeshStandardMaterial({color,roughness:.18,metalness:.05}));
export const chinoiserie=()=>cached('chinoiserie',()=>new T.MeshStandardMaterial({map:chinoiserieTexture(),roughness:.55,metalness:.08}));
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
