import * as T from 'three';

/* =====================================================================
 * Ribbon sculpture: a cupped band swept along a vertical figure-eight.
 * The band's broad faces follow the curve's own curvature, so the concave
 * (inner) face always looks into its loop, and the band turns half over where
 * the two strands pass each other, as in a cast-bronze ribbon sculpture.
 * Material groups: 0 = inner face + rolled rims (polished gold),
 *                  1 = convex outer skin (marble).
 * ===================================================================== */

const N=1400;          // samples along the curve
const M=26;            // samples across each face
const R=7;             // samples around each rolled rim
const TILE=1.0;        // metres covered by one texture tile
const TWIST=.38;       // radians

/** Centre line, t in [0, 2π). Upper loop smaller than the lower one. */
function centre(t:number,out:T.Vector3){
 const c=Math.cos(t),s=Math.sin(t);
 const x=1.22*s*c*(1-.1*c);
 const y=.72*c-.08*c*c;
 const z=.2*s+.05*c;
 out.set(x,y,z);
 // Lean the top back a little and turn the piece three-quarters to the viewer.
 out.applyAxisAngle(new T.Vector3(1,0,0),-.12);
 out.applyAxisAngle(new T.Vector3(0,1,0),-.62);
 return out;
}

export function ribbonGeometry(standY:number){
 const P=new Array<T.Vector3>(N),Tn=new Array<T.Vector3>(N),K=new Array<T.Vector3>(N);
 for(let i=0;i<N;i++)P[i]=centre(i/N*Math.PI*2,new T.Vector3());
 for(let i=0;i<N;i++){
  const a=P[(i-1+N)%N],b=P[(i+1)%N];
  Tn[i]=b.clone().sub(a).normalize();
 }
 // Curvature direction (second difference, perpendicular to the tangent).
 for(let i=0;i<N;i++){
  const a=P[(i-1+N)%N],b=P[(i+1)%N];
  const k=a.clone().add(b).addScaledVector(P[i],-2);
  K[i]=k.addScaledVector(Tn[i],-k.dot(Tn[i]));
 }
 // Smooth it so the half-turn at the crossing is a gentle twist, not a snap.
 const W=60,S:T.Vector3[]=[];
 for(let i=0;i<N;i++){
  const acc=new T.Vector3();
  for(let j=-W;j<=W;j++){const g=Math.exp(-(j*j)/(2*(W/2.2)**2));acc.addScaledVector(K[(i+j+N)%N].clone().normalize(),g);}
  acc.addScaledVector(Tn[i],-acc.dot(Tn[i])).normalize();
  S.push(acc);
 }
 // Arc length for texture coordinates.
 const len=[0];
 for(let i=1;i<=N;i++)len.push(len[i-1]+P[i%N].distanceTo(P[i-1]));
 const L=len[N],repU=Math.max(1,Math.round(L/TILE));

 // Sit the lowest point of the outer skin on the plinth.
 const ring=2*M+2*(R-1);
 const pos:number[]=[],uv:number[]=[];
 const tmp=new T.Vector3();
 let minY=Infinity;
 for(let i=0;i<=N;i++){
  const k=i%N,t=k/N*Math.PI*2;
  // Turn the band a little about its centre line so the gold inside opens toward the front.
  const nIn=S[k].clone().applyAxisAngle(Tn[k],-TWIST*Math.cos(t)),c=P[k],w=new T.Vector3().crossVectors(Tn[k],nIn).normalize();
  const hw=.18-.05*Math.cos(t);             // band half-width: wider in the lower loop
  const cup=.06+.025*(1-Math.cos(t))/2;      // edges curl toward the inside
  const th=.026;                             // skin thickness at the band's middle
  const rim=.008;
  const u=len[i]/L*repU;
  const inner=(s:number)=>c.clone().addScaledVector(w,s*hw).addScaledVector(nIn,cup*s*s);
  const outer=(s:number)=>c.clone().addScaledVector(w,s*hw*.985).addScaledVector(nIn,cup*s*s-th*Math.sqrt(Math.max(0,1-s*s*.92))-rim);
  const push=(p:T.Vector3,v:number)=>{pos.push(p.x,p.y,p.z);uv.push(u,v);minY=Math.min(minY,p.y);};
  // inner face s:-1→1
  for(let j=0;j<M;j++){const s=-Math.cos(Math.PI*j/(M-1));push(inner(s),s*hw/TILE);}
  // rim at s=+1 (rolled edge between inner and outer)
  const rimArc=(sgn:number)=>{
   const a=inner(sgn),b=outer(sgn);
   for(let j=1;j<R;j++){const f=j/R;tmp.lerpVectors(a,b,f).addScaledVector(w,sgn*rim*1.2*Math.sin(Math.PI*f));push(tmp.clone(),sgn*(hw+rim)/TILE);}
  };
  rimArc(1);
  // outer face s:1→-1 (texture offset so it does not mirror the inner face)
  for(let j=0;j<M;j++){const s=Math.cos(Math.PI*j/(M-1));push(outer(s),.5+s*hw/TILE);}
  rimArc(-1);
 }
 for(let i=1;i<pos.length;i+=3)pos[i]+=standY-minY-.002;

 // Index buffers per material (segment k joins ring points k and k+1).
 const outerFirst=M+R-1,outerLast=2*M+R-3; // segments on the convex marble skin
 const goldIdx:number[]=[],marbleIdx:number[]=[];
 for(let i=0;i<N;i++)for(let k=0;k<ring;k++){
  const a=i*ring+k,b=i*ring+(k+1)%ring,c=(i+1)*ring+k,d=(i+1)*ring+(k+1)%ring;
  const dst=k>=outerFirst&&k<=outerLast?marbleIdx:goldIdx;
  dst.push(a,c,b,b,c,d);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex([...goldIdx,...marbleIdx]);
 g.addGroup(0,goldIdx.length,0);
 g.addGroup(goldIdx.length,marbleIdx.length,1);
 g.computeVertexNormals();
 // Close the seam: first and last rings share position, so share the normal too.
 const n=g.getAttribute('normal') as T.BufferAttribute;
 for(let k=0;k<ring;k++){
  const a=k,b=N*ring+k;
  tmp.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();
  n.setXYZ(a,tmp.x,tmp.y,tmp.z);n.setXYZ(b,tmp.x,tmp.y,tmp.z);
 }
 // Winding check: inner-face normals must point into the loop (toward nIn).
 const probe=Math.floor(M/2),nx=new T.Vector3(n.getX(probe),n.getY(probe),n.getZ(probe));
 if(nx.dot(S[0])<0){
  const idx=g.getIndex()!;
  for(let i=0;i<idx.count;i+=3){const t=idx.getX(i+1);idx.setX(i+1,idx.getX(i+2));idx.setX(i+2,t);}
  g.computeVertexNormals();
 }
 g.computeBoundingSphere();
 return g;
}

/** Round plinth with a softly eased top edge; planar UVs on the top, wrapped UVs on the side. */
export function plinthGeometry(r:number,h:number){
 const top=[0,.15,.3,.45,.6,.72,.82,.9].map(f=>[f*(r-.05),h]);
 const pts=[...top,[r-.05,h],[r-.02,h-.004],[r-.006,h-.016],[r,h-.034],[r,.03],[r-.006,.008],[r-.02,0]].reverse().map(([x,y])=>new T.Vector2(x,y)); // bottom edge → top centre (outward faces); open underneath: it sits on the floor and would only show up in the floor mirror
 const g=new T.LatheGeometry(pts,192);
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv');
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(Math.abs(n.getY(i))>.6)uv.setXY(i,x/1.3+.5,z/1.3+.5);
  else uv.setXY(i,Math.atan2(z,x)*r/1.3,y/1.3);
 }
 return g;
}
