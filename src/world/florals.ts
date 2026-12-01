import * as T from 'three';

/* =====================================================================
 * Floral arrangements for the realistic themes, built from real geometry:
 * lathe-turned vases, curved tube stems, cupped double-sided petals and leaves,
 * blooms layered from petals. Each piece is baked into the Builder (merged per colour),
 * so a whole arrangement costs a handful of draw calls.
 * Colours prefixed "ds:" are double-sided (petals, leaves).
 * ===================================================================== */

export interface FloralBuilder{add2(g:T.BufferGeometry,p:number[],c:string,r?:number[]):void}
export interface FloralPalette{vase:string;vaseAccent:string;bloom:[string,string,string];blossom:string;leaf:string;leafDark:string;stem:string}

const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const UP=V(0,1,0);
function rng(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
/** Bake a transform into a geometry: orient local +y along `dir`, spin about it, then translate. */
function place(g:T.BufferGeometry,at:T.Vector3,dir:T.Vector3=UP,spin=0,scale=1){
 const q=new T.Quaternion().setFromUnitVectors(UP,dir.clone().normalize()).multiply(new T.Quaternion().setFromAxisAngle(UP,spin));
 g.applyMatrix4(new T.Matrix4().compose(at,q,V(scale,scale,scale)));return g;
}
/** Lathe profile [radius, height][] → smooth turned body. */
export function lathe(profile:[number,number][],seg=28){return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),seg);}
/** Leaf / petal blade along +y: pointed tip, widest at `belly`, cupped across and curled along its length. */
export function blade(len:number,width:number,{belly=.4,cup=.25,curl=.2,tip=1,round=0}={}){
 const s=new T.Shape(),w=width/2;
 // round 0 = pointed leaf tip; towards 1 = broad rounded petal.
 const c2x=w*(1.05-.05*round),c2y=len*(belly+.25+.5*round);
 s.moveTo(0,0);s.bezierCurveTo(w*1.1,len*belly*.5,c2x,c2y,0,len*tip);s.bezierCurveTo(-c2x,c2y,-w*1.1,len*belly*.5,0,0);
 const g=new T.ShapeGeometry(s,6),p=g.getAttribute('position');
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),u=y/len;p.setZ(i,cup*width*(x/w)*(x/w)*.5+curl*len*u*u);}
 g.computeVertexNormals();return g;
}
/** Curved stem through points. */
export function stem(points:T.Vector3[],r:number){return new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(6,points.length*4),r,5,false);}

/** A bloom (peony / rose / lotus): rings of cupped petals opening outward, around `axis`. */
function bloom(b:FloralBuilder,at:T.Vector3,axis:T.Vector3,size:number,colors:string[],{rings=3,per=7,open=.9,cup=.55,base=0,heart='',width=.95}={},seed=1){
 const r=rng(seed),ax=axis.clone().normalize();
 const q=new T.Quaternion().setFromUnitVectors(UP,ax);
 for(let k=0;k<rings;k++){
  const n=per-k,len=size*(1-k*.18),tilt=open*(1-k/rings)*1.1+.12,c=colors[Math.min(k,colors.length-1)];
  for(let i=0;i<n;i++){const a=(i+(k%2)*.5)/n*Math.PI*2+r()*.2;
   const g=blade(len,len*width,{belly:.6,cup,curl:-.12,tip:1,round:.9});
   // Tilt the petal out from the bloom axis, set it on the receptacle rim, spin it into place round the axis.
   g.applyMatrix4(new T.Matrix4().makeRotationX(-tilt));g.translate(0,0,-base*size*(1-k*.25));g.applyMatrix4(new T.Matrix4().makeRotationY(a));
   g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q));g.translate(at.x,at.y,at.z);b.add2(g,[0,0,0],'ds:'+c);}
 }
 if(heart){
  // Lotus: flat-topped seed pod in the centre.
  const pod=lathe([[0,0],[size*.2,size*.05],[size*.3,size*.28],[size*.31,size*.32],[0,size*.33]],18);place(pod,at,ax);b.add2(pod,[0,0,0],heart);
 }else{const h=new T.SphereGeometry(size*.16,8,6);h.translate(at.x+ax.x*size*.05,at.y+ax.y*size*.05,at.z+ax.z*size*.05);b.add2(h,[0,0,0],colors[colors.length-1]);}
}
/** Five-petal blossom (plum / peach / orchid). */
function blossom(b:FloralBuilder,at:T.Vector3,axis:T.Vector3,size:number,color:string,heart:string){
 for(let i=0;i<5;i++){const g=blade(size,size*1.05,{belly:.6,cup:.35,curl:-.1,round:.8});g.applyMatrix4(new T.Matrix4().makeRotationX(-1.25));g.applyMatrix4(new T.Matrix4().makeRotationY(i*Math.PI*2/5));
  place(g,at,axis);b.add2(g,[0,0,0],'ds:'+color);}
 const h=new T.SphereGeometry(size*.18,6,4);h.translate(at.x,at.y,at.z);b.add2(h,[0,0,0],heart);
}
function leaf(b:FloralBuilder,at:T.Vector3,dir:T.Vector3,len:number,width:number,color:string,spin=0,curl=.35){
 const g=blade(len,width,{belly:.38,cup:.3,curl});place(g,at,dir,spin);b.add2(g,[0,0,0],'ds:'+color);
}

/** Statement arrangement for the 0.6 m flower table: turned urn, dome of blooms, greenery, flowering branches. */
export function grandBouquet(b:FloralBuilder,x:number,y:number,z:number,p:FloralPalette){
 const r=rng(7),base=V(x,y,z);
 const urn=lathe([[0,0],[.07,0],[.075,.02],[.05,.05],[.045,.08],[.11,.16],[.13,.24],[.12,.3],[.08,.34],[.085,.36],[.1,.38],[0,.38]]);urn.translate(x,y,z);b.add2(urn,[0,0,0],p.vase);
 const band=new T.TorusGeometry(.128,.006,6,40);band.rotateX(Math.PI/2);band.translate(x,y+.24,z);b.add2(band,[0,0,0],p.vaseAccent);
 const lip=new T.TorusGeometry(.098,.008,6,40);lip.rotateX(Math.PI/2);lip.translate(x,y+.38,z);b.add2(lip,[0,0,0],p.vaseAccent);
 const top=y+.4;
 // Dome of blooms: golden-angle spiral on a hemisphere.
 const n=19;for(let i=0;i<n;i++){const t=(i+.5)/n,el=Math.acos(1-t*.95),az=i*2.39996;
  const dir=V(Math.sin(el)*Math.cos(az),Math.cos(el),Math.sin(el)*Math.sin(az)),at=base.clone().add(V(0,top-y+.1,0)).add(dir.clone().multiplyScalar(.19));
  b.add2(stem([V(x,top-.05,z),at.clone().lerp(V(x,top,z),.5).add(V(0,.03,0)),at],.005),[0,0,0],p.stem);
  const c=p.bloom[i%3];bloom(b,at,dir,.07+r()*.02,[c,c,p.bloom[(i+1)%3]],{rings:4,per:9,open:.8,cup:.6},i+3);}
 // Greenery tucked under the dome.
 for(let i=0;i<22;i++){const az=i*2.39996,dir=V(Math.cos(az)*.9,.2+r()*.35,Math.sin(az)*.9).normalize();
  leaf(b,V(x+Math.cos(az)*.11,top+.03,z+Math.sin(az)*.11),dir,.17+r()*.06,.075,i%2?p.leaf:p.leafDark,r()*.6,.55);}
 // Tall flowering branches rising out of the dome.
 for(let k=0;k<5;k++){const az=k*1.257+.3,lean=.2+r()*.12,h=.38+r()*.2;
  const pts=[V(x,top,z),V(x+Math.cos(az)*lean*.4,top+h*.45,z+Math.sin(az)*lean*.4),V(x+Math.cos(az)*lean*.8+(r()-.5)*.05,top+h*.8,z+Math.sin(az)*lean*.8),V(x+Math.cos(az)*lean,top+h,z+Math.sin(az)*lean)];
  b.add2(stem(pts,.0045),[0,0,0],p.stem);
  // Natural spray: a few short side twigs, blossoms in loose irregular clusters facing every way.
  const curve=new T.CatmullRomCurve3(pts),cluster=(c:T.Vector3,n:number)=>{for(let j=0;j<n;j++){const off=V((r()-.5)*.06,(r()-.3)*.05,(r()-.5)*.06),face=V(r()-.5,r()*.8+.1,r()-.5).normalize();blossom(b,c.clone().add(off),face,.022+r()*.008,p.blossom,p.vaseAccent);}};
  for(const t of [.55,.72]){const o=curve.getPoint(t),tw=V(Math.cos(az+(t>.6?1.4:-1.4)),.6,Math.sin(az+(t>.6?1.4:-1.4))).normalize().multiplyScalar(.09),e=o.clone().add(tw);
   b.add2(stem([o,o.clone().lerp(e,.5).add(V(0,.01,0)),e],.003),[0,0,0],p.stem);cluster(e,3);}
  for(const t of [.62,.85,1])cluster(curve.getPoint(t),t===1?4:3);}
}

/** Lotus arrangement (lobby console "bình hoa sen"): tall vase, open blooms, a bud, seed pod, cupped leaves. */
export function lotusVase(b:FloralBuilder,x:number,y:number,z:number,p:FloralPalette){
 const vase=lathe([[0,0],[.06,0],[.065,.015],[.09,.08],[.1,.15],[.085,.24],[.045,.3],[.035,.34],[.045,.37],[0,.37]]);vase.translate(x,y,z);b.add2(vase,[0,0,0],p.vase);
 const ring=new T.TorusGeometry(.098,.005,6,36);ring.rotateX(Math.PI/2);ring.translate(x,y+.15,z);b.add2(ring,[0,0,0],p.vaseAccent);
 const top=y+.36,pink=['#f6dfe2','#eeb4c0','#e38aa0'];
 const stems:[number,number,number,string][]=[[.05,.5,0,'bloom'],[-.09,.42,1.9,'bloom'],[.02,.62,3.6,'bud'],[-.04,.36,4.6,'pod']];
 for(const [lean,h,az,kind] of stems){const end=V(x+Math.cos(az)*lean*1.6,top+h,z+Math.sin(az)*lean*1.6);
  b.add2(stem([V(x,top-.04,z),V(x+Math.cos(az)*lean*.5,top+h*.5,z+Math.sin(az)*lean*.5),end],.0055),[0,0,0],p.leafDark);
  const dir=end.clone().sub(V(x,top,z)).normalize().lerp(UP,.6).normalize();
  if(kind==='bloom')bloom(b,end,dir,.1,[pink[2],pink[1],pink[0]],{rings:3,per:9,open:.62,cup:1.1,base:.32,heart:'#e2c65a',width:1.15},Math.round(az*10));
  else if(kind==='bud')bloom(b,end,dir,.09,[pink[2],pink[1]],{rings:2,per:6,open:.04,cup:1.2,base:.12,width:1.1},5);
  else{const pod=lathe([[0,0],[.018,.0],[.032,.03],[.034,.04],[0,.042]],16);place(pod,end,dir);b.add2(pod,[0,0,0],'#a9b46a');}}
 // Large lotus leaves: shallow cupped discs held out on their own stems.
 for(const [az,h,s] of [[.9,.26,.11],[2.9,.2,.095],[5.1,.34,.085]] as const){const end=V(x+Math.cos(az)*.2,top+h,z+Math.sin(az)*.2);
  b.add2(stem([V(x,top-.04,z),V(x+Math.cos(az)*.1,top+h*.6,z+Math.sin(az)*.1),end],.005),[0,0,0],p.leafDark);
  const pad=lathe([[0,0],[s*.35,.012],[s*.75,.035],[s,.06]],32);place(pad,end,V(Math.cos(az)*.5,1,Math.sin(az)*.5));b.add2(pad,[0,0,0],'ds:'+p.leaf);}
}

/** Phalaenopsis orchid in a low ceramic pot: broad base leaves, two arching sprays of flowers. */
export function orchidPot(b:FloralBuilder,x:number,y:number,z:number,p:FloralPalette,scale=1){
 const k=scale,pot=lathe([[0,0],[.05*k,0],[.07*k,.03*k],[.075*k,.1*k],[.07*k,.12*k],[0,.12*k]]);pot.translate(x,y,z);b.add2(pot,[0,0,0],p.vase);
 const moss=new T.CylinderGeometry(.066*k,.066*k,.01,20);moss.translate(x,y+.12*k,z);b.add2(moss,[0,0,0],'#5d6a3c');
 const top=y+.12*k;
 for(let i=0;i<5;i++){const az=i*1.3;leaf(b,V(x,top,z),V(Math.cos(az),.45,Math.sin(az)).normalize(),.16*k,.07*k,i%2?p.leaf:p.leafDark,0,.6);}
 for(const [az,reach] of [[.4,1],[3.3,.85]] as const){
  const pts=[V(x,top,z),V(x+Math.cos(az)*.02*k,top+.28*k,z+Math.sin(az)*.02*k),V(x+Math.cos(az)*.12*k*reach,top+.42*k,z+Math.sin(az)*.12*k*reach),V(x+Math.cos(az)*.24*k*reach,top+.36*k,z+Math.sin(az)*.24*k*reach)];
  b.add2(stem(pts,.003*k),[0,0,0],p.stem);
  const curve=new T.CatmullRomCurve3(pts);for(let i=0;i<7;i++){const t=.5+i*.075,pt=curve.getPoint(t),face=V(Math.cos(az+1.57),.15,Math.sin(az+1.57)).normalize();
   if(i<6)blossom(b,pt.clone().add(V(0,-.02*k,0)),face,.035*k,'#f8f5f1','#c25a8a');else{const bud=new T.SphereGeometry(.012*k,8,6);bud.translate(pt.x,pt.y,pt.z);b.add2(bud,[0,0,0],'#e9efe0');}}}
}

/** Tall ceramic planter with an arching bird-of-paradise style plant (planter dividers). */
export function plantedUrn(b:FloralBuilder,x:number,y:number,z:number,p:FloralPalette,height:number){
 const r=rng(11),pot=lathe([[0,0],[.1,0],[.13,.05],[.145,.25],[.13,.42],[.135,.45],[0,.45]]);pot.translate(x,y,z);b.add2(pot,[0,0,0],p.vase);
 const soil=new T.CylinderGeometry(.128,.128,.01,20);soil.translate(x,y+.44,z);b.add2(soil,[0,0,0],'#3d3127');
 const top=y+.44,h=Math.max(.6,height-.45);
 for(let i=0;i<9;i++){const az=i*2.39996,lean=.08+r()*.18,len=h*(.55+r()*.45);
  const end=V(x+Math.cos(az)*lean,top+len,z+Math.sin(az)*lean);
  b.add2(stem([V(x,top,z),V(x+Math.cos(az)*lean*.4,top+len*.55,z+Math.sin(az)*lean*.4),end],.006),[0,0,0],p.leafDark);
  leaf(b,end.clone().add(V(0,-.02,0)),V(Math.cos(az)*.55,1,Math.sin(az)*.55).normalize(),.34,.12,i%2?p.leaf:p.leafDark,az+1.57,.45);}
}
