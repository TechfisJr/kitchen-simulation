import * as T from 'three';
import {pbr} from './pbr';

/* =====================================================================
 * Trúc theme finishes (floor 3 at night, after the bamboo-forest restaurant photos in
 * assets/sample_assets/WhatsApp Unknown 2026-12-27 at 1.39.43 AM):
 *  - Nero Marquina floor and tops: the ambientCG Marble016 scan (scripts/fetch-stone-textures.py)
 *  - carved cream plaster: a relief of fluted, bamboo-jointed, chiselled and smooth blocks (height → normal map)
 *  - bamboo culms for the column cladding, uplit from the floor (emissive fades with height)
 *  - the open bamboo weave of the ceiling serpents (alpha cut, lit from inside)
 *  - backlit sơn mài panels (gold leaf, black and vermilion lacquer, eggshell inlay)
 *  - the moon mural: gold moon and auspicious clouds on teal lacquer
 *  - blue-and-white glaze for the ceramics
 * Canvas textures are drawn once per page; every repeat is seamless.
 * ===================================================================== */

function rng(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
const canvases=new Map<string,T.Texture>();
/** Canvas texture, drawn once. `wrap` repeats it (the geometry UVs then set the scale). */
function canvasTexture(key:string,w:number,h:number,draw:(x:CanvasRenderingContext2D,w:number,h:number,r:()=>number)=>void,o:{wrap?:boolean;srgb?:boolean;repeat?:[number,number]}={}){
 const hit=canvases.get(key);if(hit)return hit;
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d')!;
 let seed=0;for(let i=0;i<key.length;i++)seed=(seed*31+key.charCodeAt(i))>>>0;
 draw(x,w,h,rng(seed||1));
 const t=new T.CanvasTexture(c);if(o.srgb!==false)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
 if(o.wrap){t.wrapS=t.wrapT=T.RepeatWrapping;if(o.repeat)t.repeat.set(o.repeat[0],o.repeat[1]);}
 canvases.set(key,t);return t;
}
const materials=new Map<string,T.Material>();
function cached<M extends T.Material>(key:string,make:()=>M):M{let m=materials.get(key) as M|undefined;if(!m){m=make();materials.set(key,m);}return m;}

/* ---------- Nero Marquina (ambientCG Marble016, CC0) ---------- */
const loader=new T.TextureLoader();
const stoneMaps=new Map<string,T.Texture>();
function stoneMap(kind:'diff'|'nor'|'rough',period:number){
 const key=kind+period;let t=stoneMaps.get(key);
 if(!t){t=loader.load(`/assets/stone/Marble016/${kind}.jpg`);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/period,1/period);t.anisotropy=16;
  if(kind==='diff')t.colorSpace=T.SRGBColorSpace;stoneMaps.set(key,t);}
 return t;
}
/** The polished floor mirrors the room. TrucDecor's FloorMirror renders the room reflected in the floor plane
 *  each frame; every floor material (Architecture clones it per zone) shares these uniforms. The clear coat samples
 *  that image in place of the room-centred cube capture, and three's own Fresnel weights it: the black stone
 *  mirrors lamps and glowing bamboo at a grazing look, as in the photos. Off, it falls back to the cube capture. */
export const floorMirror={map:{value:null as T.Texture|null},matrix:{value:new T.Matrix4()},on:{value:0},lod:{value:.8},
 bounce:{value:new T.Color(0,0,0)},materials:new Set<T.Material>()};
const CLEARCOAT_IBL='clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );';
function withMirror<M extends T.MeshPhysicalMaterial>(m:M):M{
 m.onBeforeCompile=function(this:M,s){
  floorMirror.materials.add(this);this.addEventListener('dispose',()=>floorMirror.materials.delete(this));
  Object.assign(s.uniforms,{mirrorMap:floorMirror.map,mirrorMatrix:floorMirror.matrix,mirrorOn:floorMirror.on,mirrorLod:floorMirror.lod,floorBounce:floorMirror.bounce});
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirrorCoord;')
   .replace('#include <project_vertex>','#include <project_vertex>\n{vec4 mw=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nmw=instanceMatrix*mw;\n#endif\nvMirrorCoord=mirrorMatrix*modelMatrix*mw;}');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D mirrorMap;\nuniform float mirrorOn,mirrorLod;\nuniform vec3 floorBounce;\nvarying vec4 vMirrorCoord;')
   // floorBounce: light the walls, lamps and woven serpents throw back down on the floor (the photos' global
   // illumination), which neither the lamps nor the cube capture give it here.
   .replace('#include <lights_fragment_maps>','irradiance+=floorBounce;\n'+T.ShaderChunk.lights_fragment_maps.replace(CLEARCOAT_IBL,
    `if(mirrorOn>.5)clearcoatRadiance+=textureLod(mirrorMap,vMirrorCoord.xy/vMirrorCoord.w,mirrorLod).rgb;\n\t\telse ${CLEARCOAT_IBL}`));
 };
 m.customProgramCacheKey=()=>'truc-floor-mirror';
 // Architecture clones the floor (light map, a polygon offset per zone): the clones keep the mirror.
 m.clone=function(this:M){return withMirror(T.MeshPhysicalMaterial.prototype.clone.call(this) as M);};
 return m;
}
/** Polished black marble with white veins. The scan is a charcoal grey; a darker body colour gives the deep
 *  black of the photos while the white veins keep their contrast. Floors carry a slightly softer clear coat, a lighter
 *  body (they see little direct light: the veins must still read) and the planar mirror. */
export const marble=(period=1.8,floor=false)=>cached(`marble${period}${floor}`,()=>{
 const m=new T.MeshPhysicalMaterial({
  map:stoneMap('diff',period),normalMap:stoneMap('nor',period),normalScale:new T.Vector2(.22,.22),
  roughnessMap:stoneMap('rough',period),roughness:floor?.62:.55,color:new T.Color(floor?'#a8a8a8':'#8a8a8a'),
  clearcoat:1,clearcoatRoughness:floor?.05:.03,envMapIntensity:1.15});
 return floor?withMirror(m):m;
});

/* ---------- carved cream plaster ---------- */
/** Height field of the relief, 1.6 m square per tile: columns of blocks, each block one carving. */
function plasterHeight(S:number,r:()=>number){
 const H=new Float32Array(S*S),px=1.6/S;
 const widths=[.2,.24,.3,.36,.4];let x0=0;
 while(x0<S){
  let w=Math.round(widths[Math.floor(r()*widths.length)]/px);if(S-x0-w<Math.round(.18/px))w=S-x0;
  let y0=Math.floor(r()*S*.3),covered=0;
  while(covered<S){
   let h=Math.round((.16+r()*.44)/px);if(S-covered-h<Math.round(.12/px))h=S-covered;
   const kind=r(),lift=(r()-.5)*.5,pitch=(10+r()*12)/1000/px,phase=r()*6.28,node=(.07+r()*.08)/px;
   for(let j=0;j<h;j++){const yy=(y0+j)%S;
    for(let i=0;i<w;i++){const xx=x0+i;
     // Joint: a 4 mm sunk margin round each block.
     const edge=Math.min(i,w-1-i,j,h-1-j),joint=edge<3?edge/3:1;
     let v:number;
     if(kind<.42)v=.55+.45*Math.cos(i/pitch*6.283+phase);                                         // vertical flutes
     else if(kind<.6){const f=.55+.45*Math.cos(i/pitch*6.283+phase),n=Math.abs(((j/node)%1)-.5);v=n>.46?.25+f*.3:f;} // bamboo slats with nodes
     else if(kind<.72)v=.55+.45*Math.cos(j/pitch*6.283+phase);                                    // horizontal reeds
     else if(kind<.86)v=.5;                                                                        // chiselled (noise added below)
     else v=.7;                                                                                    // smooth trowelled panel
     H[yy*S+xx]=(v*.6+.4+lift)*joint;
    }
   }
   if(kind>=.72&&kind<.86){// chisel marks: short random gouges
    for(let k=0;k<w*h/90;k++){const cx=x0+3+r()*(w-6),cy=y0+3+r()*(h-6),len=4+r()*10,ang=r()*3.14;
     for(let s=0;s<len;s++){const ix=Math.round(cx+Math.cos(ang)*s),iy=Math.round(cy+Math.sin(ang)*s)%S;if(ix<x0+2||ix>x0+w-3)continue;H[iy*S+ix]-=.18*(1-Math.abs(s/len-.5)*2);}}
   }
   y0+=h;covered+=h;
  }
  x0+=w;
 }
 // Trowel unevenness over everything.
 for(let k=0;k<1800;k++){const cx=r()*S,cy=r()*S,rad=6+r()*30,a=(r()-.5)*.06;
  for(let j=-rad;j<=rad;j++)for(let i=-rad;i<=rad;i++){const d=Math.hypot(i,j)/rad;if(d>1)continue;const xx=((Math.round(cx+i)%S)+S)%S,yy=((Math.round(cy+j)%S)+S)%S;H[yy*S+xx]+=a*(1-d*d);}}
 return H;
}
let plasterMaps:{map:T.Texture;normal:T.Texture}|null=null;
/** Integer hash → [0,1): per-pixel grain without a visible repeat. */
function hash2(x:number,y:number){let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function plasterTextures(){
 if(plasterMaps)return plasterMaps;
 const S=1024,r=rng(9127),H=plasterHeight(S,r);
 const col=document.createElement('canvas');col.width=col.height=S;const cx=col.getContext('2d')!,ci=cx.createImageData(S,S);
 const nor=document.createElement('canvas');nor.width=nor.height=S;const nx=nor.getContext('2d')!,ni=nx.createImageData(S,S);
 // Relief depth: 1.0 of height ≈ 6 mm; one pixel is 1.56 mm.
 const k=6/1.5625;
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){
  const h=(a:number,b:number)=>H[((b+S)%S)*S+((a+S)%S)];
  const dx=(h(x+1,y)-h(x-1,y))*k*.5,dy=(h(x,y+1)-h(x,y-1))*k*.5,l=Math.hypot(dx,dy,1);
  const o=(y*S+x)*4;
  // Canvas rows run top-down; the texture's v runs bottom-up, so the y slope flips sign.
  ni.data[o]=Math.round((-dx/l*.5+.5)*255);ni.data[o+1]=Math.round((dy/l*.5+.5)*255);ni.data[o+2]=Math.round((1/l*.5+.5)*255);ni.data[o+3]=255;
  // Cream limestone plaster; cavities hold a little dust and shade.
  const v=h(x,y),cav=Math.max(0,Math.min(1,.78+v*.3)),m=.97+hash2(x,y)*.06;
  ci.data[o]=Math.min(255,226*cav*m);ci.data[o+1]=Math.min(255,208*cav*m);ci.data[o+2]=Math.min(255,176*cav*m);ci.data[o+3]=255;
 }
 cx.putImageData(ci,0,0);nx.putImageData(ni,0,0);
 const map=new T.CanvasTexture(col),normal=new T.CanvasTexture(nor);
 for(const t of [map,normal]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/1.6,1/1.6);t.anisotropy=8;}
 map.colorSpace=T.SRGBColorSpace;
 plasterMaps={map,normal};return plasterMaps;
}
/** Carved plaster wall (UVs in metres). `tone` tints the cream: the default gives the photos' warm sand. */
export const plaster=(tone='#d8c3a2',side:T.Side=T.FrontSide)=>cached('plaster'+tone+side,()=>{const t=plasterTextures();
 return new T.MeshStandardMaterial({map:t.map,normalMap:t.normal,normalScale:new T.Vector2(1.5,1.5),roughness:.9,color:new T.Color(tone),side});});

/* ---------- bamboo culm ---------- */
/** One internode: u round the culm, v from the cut below a node (0) to the node at the top (1). */
function culmTexture(){return canvasTexture('culm2',128,512,(x,w,h,r)=>{
 const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#6d8a2b');g.addColorStop(.5,'#607d26');g.addColorStop(1,'#708e2d');x.fillStyle=g;x.fillRect(0,0,w,h);
 // Fibres along the culm.
 for(let i=0;i<220;i++){const px=r()*w,light=r()<.5;x.fillStyle=light?`rgba(196,206,110,${.04+r()*.07})`:`rgba(26,38,8,${.05+r()*.1})`;x.fillRect(px,0,.6+r()*1.4,h);}
 // Nodes at the top and half-way (v = 1 is canvas row 0): a dark ridge line, a pale ring, waxy bloom under it.
 for(const v of [1,.5]){const y=h*(1-v);
  const bloom=x.createLinearGradient(0,y,0,y+h*.1);bloom.addColorStop(0,'rgba(206,210,160,.22)');bloom.addColorStop(1,'rgba(206,210,160,0)');
  x.fillStyle=bloom;x.fillRect(0,y,w,h*.1);
  // The node: a thin dark line with a pale ring just under it (the lathe ridge does the rest at the top).
  x.fillStyle='rgba(34,44,12,.55)';x.fillRect(0,y-h*.003,w,h*.006);x.fillStyle='rgba(176,172,100,.45)';x.fillRect(0,y+h*.003,w,h*.005);}
 const bot=x.createLinearGradient(0,h,0,h*.92);bot.addColorStop(0,'rgba(40,50,14,.85)');bot.addColorStop(1,'rgba(40,50,14,0)');x.fillStyle=bot;x.fillRect(0,h*.92,w,h*.08);
 // Specks and a few brown scars.
 for(let i=0;i<120;i++){x.fillStyle=`rgba(70,58,20,${.2+r()*.35})`;x.fillRect(r()*w,r()*h,1+r()*2,1+r()*3);}
},{wrap:true});}
/** Uplit bamboo, as in the photos: the glow is strongest at the foot and fades up the column (world y) to about a
 *  fifth; each tier is brighter where it flares out at its foot (uv v from the foot of the culm), and each culm brighter
 *  across its middle than at its edges, so the cladding reads as round canes. Instance colours vary the tone. */
export const culm=()=>cached('culm',()=>{
 const map=culmTexture();
 const m=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:new T.Color('#d2dc6a'),emissiveIntensity:.6,roughness:.36,metalness:0});
 m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vUpY;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n{vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvUpY=(modelMatrix*wp).y;}');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vUpY;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float k=smoothstep(2.4,.05,vUpY),facing=abs(dot(normal,normalize(vViewPosition)));\ntotalEmissiveRadiance*=(.2+.8*k*k)*mix(1.3,.7,vMapUv.y)*(.45+.55*facing);\n#ifdef USE_COLOR\ntotalEmissiveRadiance*=vColor;\n#endif\n}');
 };
 m.customProgramCacheKey=()=>'truc-culm';
 return m;
});

/* ---------- woven bamboo (the ceiling serpents) ---------- */
/** Open triaxial (kagome) weave of flat bamboo strips, one tile = 6 strip spacings each way, transparent in the
 *  hexagonal and triangular holes. Three strip families: A along the tile, B and C at ±59° (tan 5/3, so every family
 *  is periodic over the square tile). Each family passes over the next one round the cycle (A over B, B over C,
 *  C over A), which is what makes the kagome weave lock: drawn C, B, A, then C again over A at their crossings. */
function weaveTexture(){return canvasTexture('weave-kagome',1024,1024,(x,w,h)=>{
 x.clearRect(0,0,w,h);x.lineCap='butt';x.lineJoin='round';
 const th=Math.atan(5/3),sn=Math.sin(th),cs=Math.cos(th),SW=48;
 type Fam={n:[number,number];s:number;off:number};
 // C sits half a spacing off the A–B crossings: no three strips meet, which gives the regular kagome (hexagons and triangles).
 const A:Fam={n:[0,1],s:h/6,off:0},B:Fam={n:[-sn,cs],s:h*cs/3,off:0},C:Fam={n:[sn,cs],s:h*cs/3,off:.5};
 const TAU=Math.PI*2;
 // Tile-periodic waviness, so the strips look hand-split and hand-woven.
 const wav=(px:number,py:number)=>2.6*Math.sin(TAU*(2*px/w+py/h))+1.6*Math.sin(TAU*(px/w-3*py/h));
 const M=110;
 const offsets=(f:Fam)=>{const c=[[-M,-M],[w+M,-M],[-M,h+M],[w+M,h+M]].map(([a,b])=>f.n[0]*a+f.n[1]*b),lo=Math.min(...c),hi=Math.max(...c),out:number[]=[];
  for(let k=Math.floor(lo/f.s)-1;k<=Math.ceil(hi/f.s)+1;k++)out.push((k+f.off)*f.s);return out;};
 const line=(f:Fam,d:number,shift=0)=>{const dir=[f.n[1],-f.n[0]],pts:[number,number][]=[];
  for(let t=-2600;t<=2600;t+=10){const px=f.n[0]*d+dir[0]*t,py=f.n[1]*d+dir[1]*t;if(px<-M||px>w+M||py<-M||py>h+M)continue;const o=wav(px,py)+shift;pts.push([px+f.n[0]*o,py+f.n[1]*o]);}
  return pts;};
 const stroke=(pts:[number,number][],width:number,style:string)=>{if(pts.length<2)return;x.strokeStyle=style;x.lineWidth=width;x.beginPath();x.moveTo(pts[0][0],pts[0][1]);for(const p of pts)x.lineTo(p[0],p[1]);x.stroke();};
 // One tone per family (a B or C strip wraps round the tile into every other strip of its family).
 const strip=(f:Fam,d:number)=>{const mid=line(f,d),k=f===A?1:f===B?.93:.97;
  // Shadow on whatever lies below (source-atop: it never adds opacity to the holes).
  x.globalCompositeOperation='source-atop';stroke(line(f,d,2),SW+16,'rgba(18,9,2,.5)');x.globalCompositeOperation='source-over';
  stroke(mid,SW,`rgb(${Math.round(128*k)},${Math.round(88*k)},${Math.round(44*k)})`);
  stroke(mid,SW-7,`rgb(${Math.round(206*k)},${Math.round(160*k)},${Math.round(96*k)})`);
  stroke(line(f,d,-SW*.14),SW*.34,'rgba(255,236,196,.28)');
  for(const o of [-.3,-.08,.16,.33])stroke(line(f,d,SW*o),1.2,'rgba(104,64,26,.3)');};
 for(const d of offsets(C))strip(C,d);
 for(const d of offsets(B))strip(B,d);
 for(const d of offsets(A))strip(A,d);
 // C passes over A: redraw C inside a small disc at every A–C crossing.
 for(const da of offsets(A))for(const dc of offsets(C)){
  const y=da,xx=(dc-C.n[1]*y)/C.n[0];if(xx<-M||xx>w+M)continue;
  x.save();x.beginPath();x.arc(xx,y,SW*.95,0,TAU);x.clip();strip(C,dc);x.restore();}
 // Tone drift along the strips (tile-periodic, per pixel; alpha untouched).
 const img=x.getImageData(0,0,w,h),D=img.data;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const o=(j*w+i)*4;if(!D[o+3])continue;
  const k=.88+.12*Math.sin(TAU*(i/w+2*j/h))*Math.cos(TAU*(3*i/w-j/h))+.04*Math.sin(TAU*(7*i/w+5*j/h));
  D[o]=Math.min(255,D[o]*k);D[o+1]=Math.min(255,D[o+1]*k);D[o+2]=Math.min(255,D[o+2]*k);}
 x.putImageData(img,0,0);
},{wrap:true});}
/** Outer skin of the woven tube: pale golden bamboo, lit from the light inside. */
export const weaveOuter=()=>cached('weaveOuter',()=>{const t=weaveTexture();return new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:new T.Color('#ffbe73'),emissiveIntensity:.32,alphaTest:.5,roughness:.68,side:T.FrontSide});});
/** Inner skin: lit directly by the LED core, seen through the holes of the near side. */
export const weaveInner=()=>cached('weaveInner',()=>{const t=weaveTexture();return new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:new T.Color('#ffc27a'),emissiveIntensity:1.45,alphaTest:.5,roughness:.8,side:T.BackSide});});
/** Bound bamboo hoop at a serpent's open mouth. */
export const hoop=()=>cached('hoop',()=>new T.MeshStandardMaterial({color:'#b8894e',roughness:.55,emissive:new T.Color('#ffb466'),emissiveIntensity:.18}));
/** Warm haze inside the tube (additive, no depth write). */
export const weaveCore=()=>cached('weaveCore',()=>new T.MeshBasicMaterial({color:'#ff9f45',transparent:true,opacity:.13,blending:T.AdditiveBlending,depthWrite:false,toneMapped:true}));
/** Light thrown on the dark ceiling over a serpent: a soft warm band, dappled by the weave's shadow. Max blending,
 *  so where a serpent loops over itself the band never doubles up (opaque black = no light). */
export const ceilingWash=()=>cached('ceilingWash',()=>{const t=canvasTexture('wash2',512,128,(x,w,h)=>{
 const img=x.createImageData(w,h),TAU=Math.PI*2;
 for(let j=0;j<h;j++){const v=j/(h-1),across=Math.pow(Math.sin(Math.PI*v),2.2);
  for(let i=0;i<w;i++){const u=i/w,d=.86+.14*Math.sin(TAU*2*u+2*v),c=Math.round(255*across*d),o=(j*w+i)*4;
   img.data[o]=c;img.data[o+1]=c;img.data[o+2]=c;img.data[o+3]=255;}}
 x.putImageData(img,0,0);
},{wrap:true});
 return new T.MeshBasicMaterial({map:t,color:'#6e4826',transparent:true,depthWrite:false,blending:T.CustomBlending,blendEquation:T.MaxEquation,side:T.DoubleSide});});

/* ---------- sơn mài (lacquer) ---------- */
/** Gold leaf as a fill pattern: warm and cool leaves, the square seams of the beaten sheets, burnish streaks. */
function goldLeafPattern(x:CanvasRenderingContext2D,r:()=>number,tone=1){
 const c=document.createElement('canvas');c.width=c.height=192;const g=c.getContext('2d')!;
 g.fillStyle=`rgb(${Math.round(214*tone)},${Math.round(156*tone)},${Math.round(58*tone)})`;g.fillRect(0,0,192,192);
 const s=48;
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){const k=.86+r()*.26;g.fillStyle=`rgba(${Math.round(236*k)},${Math.round(178*k)},${Math.round(70*k)},.55)`;g.fillRect(i*s,j*s,s,s);}
 for(let i=0;i<26;i++){const cx=r()*192,cy=r()*192,rad=8+r()*34,q=g.createRadialGradient(cx,cy,0,cx,cy,rad);
  q.addColorStop(0,r()<.5?'rgba(255,226,140,.5)':'rgba(150,92,24,.4)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,192,192);}
 g.strokeStyle='rgba(118,72,18,.35)';g.lineWidth=1;
 for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*s+(r()-.5)*2,0);g.lineTo(i*s+(r()-.5)*2,192);g.stroke();g.beginPath();g.moveTo(0,i*s+(r()-.5)*2);g.lineTo(192,i*s+(r()-.5)*2);g.stroke();}
 for(let i=0;i<60;i++){g.fillStyle=`rgba(255,236,170,${r()*.25})`;g.fillRect(r()*192,r()*192,8+r()*30,1);}
 return x.createPattern(c,'repeat')!;
}
/** A tapered brush stroke along a polyline: width w0 at the start to w1 at the end. */
function taper(x:CanvasRenderingContext2D,pts:[number,number][],w0:number,w1:number){
 if(pts.length<2)return;const L:[number,number][]=[],R:[number,number][]=[];
 pts.forEach((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,w=(w0+(w1-w0)*i/(pts.length-1))/2;
  L.push([p[0]-dy/l*w,p[1]+dx/l*w]);R.push([p[0]+dy/l*w,p[1]-dx/l*w]);});
 x.beginPath();x.moveTo(L[0][0],L[0][1]);for(const p of L)x.lineTo(p[0],p[1]);for(const p of R.reverse())x.lineTo(p[0],p[1]);x.closePath();x.fill();
}
/** A curved stroke from (x0,y0) heading `ang`, bending by `bend` over its length. Returns its points. */
function curve(x0:number,y0:number,ang:number,len:number,bend:number,n=10):[number,number][]{
 const pts:[number,number][]=[];let px=x0,py=y0,a=ang;for(let i=0;i<=n;i++){pts.push([px,py]);px+=Math.cos(a)*len/n;py+=Math.sin(a)*len/n;a+=bend/n;}return pts;
}
/** A tapered leaf: base at (cx,cy), pointing `ang`. */
function leaf(x:CanvasRenderingContext2D,cx:number,cy:number,len:number,wd:number,ang:number,curl=0){
 x.save();x.translate(cx,cy);x.rotate(ang);x.beginPath();x.moveTo(0,0);
 x.bezierCurveTo(len*.3,-wd,len*.7,-wd*.8+curl,len,curl);x.bezierCurveTo(len*.7,wd*.8+curl,len*.3,wd,0,0);x.fill();x.restore();
}
/** A branching limb: tapering, forking two or three ways, with `tip` drawn at the ends (leaves, blossoms). */
function limb(x:CanvasRenderingContext2D,x0:number,y0:number,ang:number,len:number,w:number,depth:number,r:()=>number,tip?:(px:number,py:number,a:number)=>void){
 const pts=curve(x0,y0,ang,len,(r()-.5)*.9,8);taper(x,pts,w,w*.62);
 const [ex,ey]=pts[pts.length-1],end=Math.atan2(ey-pts[pts.length-2][1],ex-pts[pts.length-2][0]);
 if(depth<=0||w<1.4){tip?.(ex,ey,end);return;}
 const n=r()<.35?3:2;for(let i=0;i<n;i++){const da=(i-(n-1)/2)*(.55+r()*.4)+(r()-.5)*.3;limb(x,ex,ey,end+da,len*(.58+r()*.22),w*.62,depth-1,r,tip);}
 if(r()<.4)tip?.(ex,ey,end);
}
function chrysanthemum(x:CanvasRenderingContext2D,cx:number,cy:number,R:number,r:()=>number){
 for(const [k,n] of [[1,26],[.72,20],[.45,14]] as const)for(let p=0;p<n;p++){const a=p/n*Math.PI*2+r()*.12+k;x.save();x.translate(cx,cy);x.rotate(a);x.beginPath();x.ellipse(0,-R*k*.55,R*.07+1,R*k*.48,0,0,Math.PI*2);x.fill();x.restore();}
}
/** Eggshell inlay: crackled ivory fragments filling a disc (a moon, a bloom). */
function eggshell(x:CanvasRenderingContext2D,cx:number,cy:number,R:number,r:()=>number){
 x.save();x.beginPath();x.arc(cx,cy,R,0,Math.PI*2);x.clip();
 for(let i=0;i<Math.round(R*R*.09);i++){const ex=cx+(r()*2-1)*R,ey=cy+(r()*2-1)*R,s=2.5+r()*6,k=.82+r()*.18;
  x.fillStyle=`rgb(${Math.round(246*k)},${Math.round(236*k)},${Math.round(212*k)})`;x.beginPath();x.moveTo(ex,ey);x.lineTo(ex+s,ey+(r()-.5)*s);x.lineTo(ex+(r()-.3)*s,ey+s);x.lineTo(ex-(r()*.6)*s,ey+s*.5);x.closePath();x.fill();}
 x.restore();
}
type Ground='black'|'umber'|'cinnabar'|'amber'|'gold';
const GROUNDS:Record<Ground,[string,string]>={black:['#120a06','rgba(92,48,18,.22)'],umber:['#2c160a','rgba(150,70,22,.24)'],
 cinnabar:['#4a1308','rgba(170,60,20,.26)'],amber:['#8a4c12','rgba(240,170,60,.28)'],gold:['#b07a26','rgba(255,214,120,.3)']};
/** Twelve panels (384 × 480 px) in a 4 × 3 atlas, painted like sơn mài: layered lacquer grounds sanded back to show
 *  the gold and vermilion under them, motifs in gold leaf on the dark grounds and in black lacquer on the gold ones,
 *  eggshell inlay, then the polish. Subjects from the photos' wall: trees, bamboo, chrysanthemums, vines, reeds,
 *  plum, lotus, misty hills, fronds, falling leaves. */
const LAC_W=384,LAC_H=480,LAC_COLS=4,LAC_ROWS=3;
function lacquerAtlas(){return canvasTexture('lacquer3',LAC_W*LAC_COLS,LAC_H*LAC_ROWS,(x,_w,_h,r)=>{
 const gold=goldLeafPattern(x,r),paleGold=goldLeafPattern(x,r,1.12),ink='#170c07',W=LAC_W,H=LAC_H;
 const plan:[Ground,string][]=[['black','tree'],['gold','bamboo'],['cinnabar','chrys'],['amber','plum'],['black','vines'],['umber','reeds'],
  ['gold','fronds'],['black','lotus'],['cinnabar','hills'],['amber','tree'],['umber','chrys'],['black','leaves']];
 plan.forEach(([ground,motif],k)=>{
  const x0=(k%LAC_COLS)*W,y0=Math.floor(k/LAC_COLS)*H;x.save();x.beginPath();x.rect(x0,y0,W,H);x.clip();x.translate(x0,y0);
  // Ground: the top coat, sanded through in soft patches to the warmer coats beneath.
  const [base,reveal]=GROUNDS[ground];x.fillStyle=ground==='gold'?gold:base;x.fillRect(0,0,W,H);
  for(let i=0;i<34;i++){const cx=r()*W,cy=r()*H,rad=30+r()*120,g=x.createRadialGradient(cx,cy,0,cx,cy,rad);g.addColorStop(0,reveal);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H);}
  for(let i=0;i<900;i++){x.fillStyle=`rgba(${r()<.5?'255,210,140':'20,10,4'},${r()*.08})`;x.fillRect(r()*W,r()*H,1+r()*2,1+r()*2);}
  const dark=ground==='gold'||ground==='amber',fg:string|CanvasPattern=dark?ink:gold,fg2:string|CanvasPattern=dark?'#5a1a0a':paleGold;
  x.fillStyle=fg;x.strokeStyle=fg;
  if(motif==='tree'){limb(x,W*(.25+r()*.2),H+10,-Math.PI/2+(r()-.5)*.4,H*.3,26,6,r,(px,py,a)=>{x.fillStyle=fg2;for(let i=0;i<3;i++)leaf(x,px,py,12+r()*12,4,a+(r()-.5)*1.8);x.fillStyle=fg;});
   if(ground==='black')eggshell(x,W*.72,H*.22,34,r);}
  else if(motif==='bamboo'){for(let s=0;s<3;s++){const bx=W*(.18+s*.3)+r()*20,bw=10-s*2.5;taper(x,curve(bx,H+10,-Math.PI/2+(r()-.5)*.12,H*1.1,(r()-.5)*.2),bw,bw*.8);
    for(let n=0;n<5;n++){const ny=H-n*H*.22-r()*20;x.fillRect(bx-bw,ny,bw*2,2);}}
   for(let c=0;c<5;c++){const cx=W*(.2+r()*.7),cy=H*(.1+r()*.6);for(let l=0;l<6;l++)leaf(x,cx,cy,55+r()*45,7+r()*3,Math.PI*(.15+r()*.7)+(r()<.5?0:Math.PI*.1),(r()-.5)*10);}}
  else if(motif==='chrys'){x.fillStyle=fg2;for(let l=0;l<16;l++)leaf(x,W*(.1+r()*.8),H*(.6+r()*.4),40+r()*30,16,-Math.PI/2+(r()-.5)*2.4,(r()-.5)*12);
   for(let f=0;f<5;f++){x.fillStyle=f%2?fg:paleGold;chrysanthemum(x,W*(.18+r()*.64),H*(.2+r()*.5),30+r()*30,r);}
   if(ground==='umber')eggshell(x,W*.3,H*.3,26,r);}
  else if(motif==='plum'){limb(x,-10,H*(.75+r()*.15),-.45,W*.5,22,5,r,(px,py)=>{x.fillStyle='#6e1a0c';for(let p=0;p<5;p++){x.beginPath();x.arc(px+Math.cos(p*1.257)*5,py+Math.sin(p*1.257)*5,4.6,0,Math.PI*2);x.fill();}x.fillStyle=fg;});}
  else if(motif==='vines'){for(let v=0;v<4;v++){const pts=curve(W*(.1+v*.25)+r()*20,-10,Math.PI/2+(r()-.5)*.5,H*(.6+r()*.5),(r()-.5)*1.6,24);x.lineWidth=3;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();
    pts.forEach((p,i)=>{if(i%3)return;const s=10+r()*12,a=r()*Math.PI*2;x.save();x.translate(p[0],p[1]);x.rotate(a);x.beginPath();x.moveTo(0,0);x.bezierCurveTo(-s,-s*.6,-s*.6,-s*1.5,0,-s*1.1);x.bezierCurveTo(s*.6,-s*1.5,s,-s*.6,0,0);x.fill();x.restore();});}}
  else if(motif==='reeds'){for(let i=0;i<26;i++){const bx=W*r(),len=H*(.45+r()*.5);taper(x,curve(bx,H+5,-Math.PI/2+(r()-.5)*.5,len,(r()-.5)*1.2,12),5+r()*3,.6);}
   x.fillStyle=paleGold;for(let b=0;b<3;b++){const bx=W*(.2+r()*.6),by=H*(.12+r()*.25),s=14+r()*8;x.beginPath();x.moveTo(bx-s,by-s*.3);x.quadraticCurveTo(bx-s*.3,by-s*.1,bx,by+s*.2);x.quadraticCurveTo(bx+s*.3,by-s*.1,bx+s,by-s*.4);x.quadraticCurveTo(bx+s*.2,by+s*.15,bx,by+s*.45);x.quadraticCurveTo(bx-s*.2,by+s*.15,bx-s,by-s*.3);x.fill();}}
  else if(motif==='fronds'){for(let f=0;f<4;f++){const pts=curve(W*(.1+r()*.8),H+10,-Math.PI/2+(r()-.5)*.9,H*(.55+r()*.4),(r()-.5)*1.4,16);x.lineWidth=3;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();
    pts.forEach((p,i)=>{if(i<2)return;const a=Math.atan2(p[1]-pts[i-1][1],p[0]-pts[i-1][0]),l=(1-i/pts.length)*44+10;leaf(x,p[0],p[1],l,5,a-1.1,-3);leaf(x,p[0],p[1],l,5,a+1.1,3);});}}
  else if(motif==='lotus'){for(let i=0;i<5;i++){const lx=W*(-.05+r()*1.1),ly=H*(.62+r()*.32),R=55+r()*35,sq=.32+r()*.22,a0=r()*Math.PI*2;
    // A pond: big round pads floating flat and overlapping (a notch to the centre, radial veins); only the flower stands.
    x.save();x.translate(lx,ly);x.scale(1,sq);x.rotate(a0);x.fillStyle=fg2;x.beginPath();x.moveTo(0,0);x.arc(0,0,R,.24,Math.PI*2-.24);x.closePath();x.fill();
    x.strokeStyle=dark?'rgba(255,214,140,.35)':'rgba(40,20,8,.5)';x.lineWidth=1.6;
    for(let v=1;v<12;v++){const a=.24+v*(Math.PI*2-.48)/12;x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(a)*R*.94,Math.sin(a)*R*.94);x.stroke();}x.restore();}
   const fx=W*(.35+r()*.3),fy=H*.3;x.fillStyle=fg;for(let p=0;p<9;p++){x.save();x.translate(fx,fy);x.rotate(-1.3+p*.32);x.beginPath();x.ellipse(0,-30,11,32,0,0,Math.PI*2);x.fill();x.restore();}
   eggshell(x,fx,fy-16,18,r);x.fillStyle=fg;x.lineWidth=3;x.beginPath();x.moveTo(fx,fy+8);x.quadraticCurveTo(fx-12,fy+H*.35,fx+4,H+5);x.stroke();}
  else if(motif==='hills'){for(let l=0;l<4;l++){const yb=H*(.35+l*.17);x.fillStyle=l%2?fg:fg2;x.globalAlpha=.55+l*.15;x.beginPath();x.moveTo(0,H);x.lineTo(0,yb+30);
    for(let px=0;px<=W;px+=24)x.lineTo(px,yb+Math.sin(px*.018+l*2.1)*26+Math.sin(px*.05+l)*10-(px>W*.3&&px<W*.6?40*(1-l*.2):0));x.lineTo(W,H);x.closePath();x.fill();}
   x.globalAlpha=1;eggshell(x,W*.72,H*.16,28,r);}
  else if(motif==='leaves'){for(let i=0;i<34;i++){const lx=W*r(),ly=H*r(),s=12+r()*16,a=r()*Math.PI*2;x.fillStyle=r()<.7?gold:paleGold;x.save();x.translate(lx,ly);x.rotate(a);
    x.beginPath();x.moveTo(0,0);x.lineTo(-s*.9,-s);x.quadraticCurveTo(0,-s*1.35,s*.9,-s);x.closePath();x.fill();x.restore();}}
  // The polish: a broad soft sheen and the faint ripple of hand-rubbed lacquer.
  const sh=x.createLinearGradient(0,0,W,H);sh.addColorStop(0,'rgba(255,240,210,.06)');sh.addColorStop(.45,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(255,240,210,.035)');x.fillStyle=sh;x.fillRect(0,0,W,H);
  x.restore();
 });
});}
/** Lacquer panels lit by their light boxes: the gold glows warm, the black lacquer stays deep under a mirror polish. */
export const lacquer=()=>cached('lacquer3',()=>{const t=lacquerAtlas();return new T.MeshPhysicalMaterial({map:t,emissiveMap:t,emissive:new T.Color('#ffc27a'),emissiveIntensity:.75,roughness:.3,clearcoat:1,clearcoatRoughness:.05});});
/** Atlas cell k (0–11) cropped to a panel of aspect w/h (no stretching), optionally mirrored: [u0,v0,u1,v1]. */
export function lacquerCell(k:number,aspect:number,mirror=false):[number,number,number,number]{
 const c=k%LAC_COLS,row=Math.floor(k/LAC_COLS)%LAC_ROWS,cw=1/LAC_COLS,ch=1/LAC_ROWS,cell=LAC_W/LAC_H;
 let du=cw,dv=ch;if(aspect<cell)du=cw*aspect/cell;else dv=ch*cell/aspect;
 const u0=c*cw+(cw-du)/2+.002,u1=u0+du-.004,v1=1-row*ch-(ch-dv)/2-.002,v0=v1-dv+.004;
 return mirror?[u1,v0,u0,v1]:[u0,v0,u1,v1];
}
/** The amber light box behind the panels: brightest under each shelf's LED, a warm gradient down to the next. */
export const lacquerGlow=(rows:number)=>cached('lacquerGlow'+rows,()=>{
 const t=canvasTexture('lacquerGlow'+rows,64,256,(x,w,h)=>{for(let i=0;i<rows;i++){const y0=h*i/rows,g=x.createLinearGradient(0,y0,0,y0+h/rows);
  g.addColorStop(0,'#ffb04a');g.addColorStop(.3,'#e5821f');g.addColorStop(1,'#7f3b0b');x.fillStyle=g;x.fillRect(0,y0,w,h/rows);}});
 return new T.MeshStandardMaterial({color:'#3a210c',emissive:'#ffffff',emissiveMap:t,emissiveIntensity:.9,roughness:.6});
});

/* ---------- the moon mural (teal and gold lacquer) ---------- */
/** One auspicious cloud head (tường vân): overlapping round lobes in cream and gold, each outlined along its top and
 *  curled into a spiral, sitting on a flat base. */
function cloudHead(x:CanvasRenderingContext2D,cx:number,cy:number,s:number,r:()=>number,flip=false){
 const lobes:[number,number,number][]=[[-1.15,.05,.5],[-.55,-.38,.66],[.25,-.48,.74],[1,-.08,.56],[.35,.18,.5],[-.4,.2,.46]];
 const L=lobes.map(([a,b,c])=>[cx+(flip?-a:a)*s+(r()-.5)*s*.12,cy+b*s+(r()-.5)*s*.1,c*s*(.9+r()*.2)] as [number,number,number]);
 const fill=x.createLinearGradient(0,cy-s,0,cy+s*.6);fill.addColorStop(0,'#f6e8c2');fill.addColorStop(.55,'#e8c879');fill.addColorStop(1,'#c99a42');
 x.fillStyle=fill;for(const [px,py,rr] of L){x.beginPath();x.arc(px,py,rr,0,Math.PI*2);x.fill();}
 x.strokeStyle='rgba(150,98,30,.9)';x.lineWidth=Math.max(1.2,s*.05);x.lineCap='round';
 for(const [px,py,rr] of L){x.beginPath();x.arc(px,py,rr,Math.PI*1.05,Math.PI*1.95);x.stroke();
  // The curl: a spiral winding in from the lobe's rim.
  x.beginPath();const turn=flip?-1:1;for(let a=0;a<=Math.PI*3.2;a+=.18){const q=rr*.78*(1-a/(Math.PI*3.6)),t=Math.PI*1.3+turn*a;const qx=px+Math.cos(t)*q,qy=py+Math.sin(t)*q*.9;a?x.lineTo(qx,qy):x.moveTo(qx,qy);}x.stroke();}
 x.fillStyle='rgba(255,246,220,.35)';for(const [px,py,rr] of L){x.beginPath();x.arc(px-rr*.2,py-rr*.3,rr*.35,0,Math.PI*2);x.fill();}
}
/** A streaming wisp: a tapered ribbon along a wave, rolled into a curl at its end. */
function wisp(x:CanvasRenderingContext2D,x0:number,y0:number,len:number,dir:number,amp:number,w:number,r:()=>number){
 const pts:[number,number][]=[],ph=r()*6;for(let i=0;i<=40;i++){const t=i/40;pts.push([x0+dir*len*t,y0+Math.sin(t*5+ph)*amp*(.4+t*.6)]);}
 const [ex,ey]=pts[pts.length-1];
 for(let a=0;a<=Math.PI*2.6;a+=.2){const q=w*3.2*(1-a/(Math.PI*3)),t=-Math.PI/2+dir*a;pts.push([ex+dir*w*2.6+Math.cos(t)*q*dir,ey+w*3+Math.sin(t)*q]);}
 taper(x,pts,w,w*.25);
}
function moonTexture(){return canvasTexture('moon2',2048,512,(x,w,h,r)=>{
 // Teal lacquer, mottled and rubbed: dark pools, lighter washes, horizontal brush drag.
 const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#1f5a62');g.addColorStop(.6,'#276a6c');g.addColorStop(1,'#1a4c54');x.fillStyle=g;x.fillRect(0,0,w,h);
 for(let i=0;i<220;i++){const cx=r()*w,cy=r()*h,rad=40+r()*180,gg=x.createRadialGradient(cx,cy,0,cx,cy,rad),d=r()<.55;
  gg.addColorStop(0,d?'rgba(6,26,30,.22)':'rgba(96,166,156,.16)');gg.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gg;x.fillRect(0,0,w,h);}
 for(let i=0;i<500;i++){x.fillStyle=`rgba(${r()<.5?'120,180,170':'4,20,24'},${r()*.07})`;x.fillRect(r()*w,r()*h,30+r()*160,1+r()*2);}
 // The moon: gold leaf, its sheets' seams, a soft halo.
 const mx=w*.44,my=h*.46,R=h*.32;
 const halo=x.createRadialGradient(mx,my,R*.9,mx,my,R*1.9);halo.addColorStop(0,'rgba(250,214,120,.28)');halo.addColorStop(1,'rgba(250,214,120,0)');x.fillStyle=halo;x.fillRect(0,0,w,h);
 x.save();x.beginPath();x.arc(mx,my,R,0,Math.PI*2);x.clip();x.fillStyle=goldLeafPattern(x,r,1.14);x.fillRect(mx-R,my-R,2*R,2*R);
 const shade=x.createRadialGradient(mx-R*.25,my-R*.3,R*.1,mx,my,R);shade.addColorStop(0,'rgba(255,246,200,.35)');shade.addColorStop(1,'rgba(150,96,20,.25)');x.fillStyle=shade;x.fillRect(mx-R,my-R,2*R,2*R);
 for(let i=0;i<18;i++){const cx=mx+(r()-.5)*R*1.6,cy=my+(r()-.5)*R*1.6,rad=10+r()*40,q=x.createRadialGradient(cx,cy,0,cx,cy,rad);q.addColorStop(0,'rgba(170,110,30,.22)');q.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=q;x.fillRect(mx-R,my-R,2*R,2*R);}
 x.restore();
 // A flock of birds to the upper left.
 x.fillStyle='rgba(244,238,220,.92)';
 for(let i=0;i<46;i++){const bx=w*(.06+r()*.3),by=h*(.1+r()*.34),s=5+r()*8,tilt=(r()-.5)*.6;x.save();x.translate(bx,by);x.rotate(tilt);
  x.beginPath();x.moveTo(-s,-s*.15);x.quadraticCurveTo(-s*.4,-s*.55,0,0);x.quadraticCurveTo(s*.5,-s*.7,s*1.1,-s*.45);x.quadraticCurveTo(s*.4,-s*.2,0,s*.12);x.quadraticCurveTo(-s*.4,-s*.25,-s,-s*.15);x.fill();x.restore();}
 // Wisps streaming right, behind the cloud band, and a few to the left.
 x.fillStyle='rgba(238,214,150,.9)';
 for(let i=0;i<7;i++)wisp(x,w*(.52+r()*.12),h*(.42+r()*.36),w*(.18+r()*.22),1,10+r()*18,9+r()*8,r);
 x.fillStyle='rgba(250,236,196,.75)';
 for(let i=0;i<4;i++)wisp(x,w*(.36+r()*.06),h*(.55+r()*.3),w*(.14+r()*.12),-1,8+r()*12,6+r()*5,r);
 // The cloud band: heads stacked along a gentle wave across the moon's lower half, thickest round the moon.
 for(let i=0;i<34;i++){const t=r(),px=w*(.08+t*.62),near=1-Math.min(1,Math.abs(px-mx)/(w*.3)),py=h*(.68+Math.sin(t*9)*.05)-near*h*.08+(r()-.5)*h*.09;
  cloudHead(x,px,py,h*(.04+near*.04+r()*.02),r,r()<.4);}
 // Gold dust.
 for(let i=0;i<700;i++){x.fillStyle=`rgba(236,196,104,${.2+r()*.5})`;x.fillRect(r()*w,r()*h,1+r()*2,1+r()*2);}
});}
export const moonMural=()=>cached('moon2',()=>{const t=moonTexture();return new T.MeshPhysicalMaterial({map:t,emissiveMap:t,emissive:new T.Color('#ffe2b8'),emissiveIntensity:.3,roughness:.3,clearcoat:1,clearcoatRoughness:.05});});
export const MOON_ASPECT=4;

/* ---------- blue-and-white porcelain ---------- */
/** Vase skin: u round, v foot (0) to lip (1): bands, lappets, a lotus scroll and cloud collars in cobalt. */
function vaseSkinTexture(variant:number){return canvasTexture('bw-vase'+variant,512,512,(x,w,h,r)=>{
 x.fillStyle='#f1eee6';x.fillRect(0,0,w,h);
 const wash=(a:number)=>`rgba(29,60,138,${a})`;
 const band=(v0:number,v1:number,a=.95)=>{x.fillStyle=wash(a);x.fillRect(0,h*(1-v1),w,h*(v1-v0));};
 band(.0,.035);band(.06,.07);band(.93,.95);band(.975,1);band(.86,.87);
 // Lappets round the foot.
 x.fillStyle=wash(.85);for(let i=0;i<12;i++){const cx=(i+.5)*w/12;x.beginPath();x.moveTo(cx-w/26,h*(1-.075));x.lineTo(cx,h*(1-.2));x.lineTo(cx+w/26,h*(1-.075));x.fill();}
 // Main field: a lotus scroll (or peony for variant 1), the vine wrapping seamlessly.
 x.strokeStyle=wash(.9);x.lineWidth=4;x.beginPath();for(let px=-20;px<=w+20;px+=6){const py=h*(1-.52)+Math.sin(px/w*Math.PI*4)*h*.12;px<=-20?x.moveTo(px,py):x.lineTo(px,py);}x.stroke();
 for(let i=0;i<4;i++){const cx=(i+.25)*w/4,cy=h*(1-.52)+Math.sin(cx/w*Math.PI*4)*h*.12+(i%2?-1:1)*h*.1;
  x.fillStyle=wash(.92);for(let p=0;p<(variant?10:8);p++){x.save();x.translate(cx,cy);x.rotate(p*6.283/(variant?10:8));x.beginPath();x.ellipse(0,-22,variant?9:11,22,0,0,6.283);x.fill();x.restore();}
  x.fillStyle='#f1eee6';x.beginPath();x.arc(cx,cy,8,0,6.283);x.fill();x.fillStyle=wash(.9);x.beginPath();x.arc(cx,cy,4,0,6.283);x.fill();
  for(let l=0;l<5;l++){x.fillStyle=wash(.55+r()*.35);leaf(x,cx+(r()-.5)*80,cy+(r()-.5)*70,26,8,r()*6.28);}}
 // Cloud collar near the shoulder.
 x.fillStyle=wash(.8);for(let i=0;i<8;i++){const cx=(i+.5)*w/8,cy=h*(1-.8);x.beginPath();x.arc(cx,cy,w/22,Math.PI,0);x.lineTo(cx+w/22,cy+w/40);x.lineTo(cx-w/22,cy+w/40);x.fill();}
 // Glaze: soft speckle and a slight grey-blue pooling.
 for(let i=0;i<500;i++){x.fillStyle=`rgba(80,100,150,${r()*.08})`;x.fillRect(r()*w,r()*h,2,2);}
},{wrap:true});}
/** Plate face: radial pattern (rim diaper, cavetto panels, central lotus). */
function plateTexture(){return canvasTexture('bw-plate',512,512,(x,w,h,r)=>{
 const c=w/2;x.fillStyle='#f2efe7';x.fillRect(0,0,w,h);
 const wash=(a:number)=>`rgba(29,60,138,${a})`;
 x.strokeStyle=wash(.95);x.lineWidth=10;x.beginPath();x.arc(c,c,c-8,0,6.283);x.stroke();
 x.lineWidth=3;x.beginPath();x.arc(c,c,c-30,0,6.283);x.stroke();
 // Rim diaper.
 x.fillStyle=wash(.85);for(let i=0;i<36;i++){const a=i/36*6.283;x.save();x.translate(c+Math.cos(a)*(c-19),c+Math.sin(a)*(c-19));x.rotate(a);x.fillRect(-5,-5,10,10);x.restore();}
 // Cavetto: eight panels with sprays.
 for(let i=0;i<8;i++){const a=i/8*6.283;x.strokeStyle=wash(.8);x.lineWidth=3;x.beginPath();x.moveTo(c+Math.cos(a)*90,c+Math.sin(a)*90);x.lineTo(c+Math.cos(a)*(c-34),c+Math.sin(a)*(c-34));x.stroke();
  const m=a+Math.PI/8,px=c+Math.cos(m)*160,py=c+Math.sin(m)*160;x.fillStyle=wash(.75);for(let l=0;l<4;l++)leaf(x,px,py,28,8,m+l*1.4+r());}
 x.lineWidth=4;x.beginPath();x.arc(c,c,88,0,6.283);x.stroke();
 x.fillStyle=wash(.92);for(let p=0;p<8;p++){x.save();x.translate(c,c);x.rotate(p*.785);x.beginPath();x.ellipse(0,-34,14,32,0,0,6.283);x.fill();x.restore();}
 x.fillStyle='#f2efe7';x.beginPath();x.arc(c,c,12,0,6.283);x.fill();
});}
const glaze=(map:T.Texture)=>new T.MeshPhysicalMaterial({map,roughness:.18,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.2});
export const porcelain=(variant=0)=>cached('bw'+variant,()=>glaze(vaseSkinTexture(variant)));
export const plate=()=>cached('bwPlate',()=>glaze(plateTexture()));
/** Plain white glaze for the lidded boxes among the blue-and-white. */
export const whiteGlaze=()=>cached('bwWhite',()=>new T.MeshPhysicalMaterial({color:'#efece4',roughness:.18,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.2}));

/* ---------- shared finishes ---------- */
/** Taupe aniline leather of the tub chairs and banquettes. */
export const leather=(color='#6e5a46')=>pbr('brown_leather',{color,roughness:.5,sheen:.3,sheenColor:'#b49a7c',sheenRoughness:.6,period:.6,normalScale:.35,clearcoat:.12,clearcoatRoughness:.5});
/** Polished copper (pots and pans over the pass). */
export const copper=()=>cached('copper',()=>new T.MeshStandardMaterial({color:'#c06a3a',metalness:1,roughness:.24}));
/** Black powder-coated metal (track lights). */
export const blackMetal=()=>cached('blackMetal',()=>new T.MeshStandardMaterial({color:'#141312',metalness:.5,roughness:.45}));
/** Green uplight thrown on the floor round a column foot: a soft pool, additive. */
export const uplightPool=()=>cached('uplightPool',()=>{const t=canvasTexture('pool',128,128,(x,w)=>{const g=x.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'rgba(170,210,90,.9)');g.addColorStop(.35,'rgba(140,190,70,.35)');g.addColorStop(1,'rgba(120,170,60,0)');x.fillStyle=g;x.fillRect(0,0,w,w);});
 return new T.MeshBasicMaterial({map:t,transparent:true,opacity:.3,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-20});});
