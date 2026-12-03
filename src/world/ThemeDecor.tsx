import {useMemo} from 'react';
import * as T from 'three';
import {plan,type PlanItem} from '../data/layout';
import {PALETTE,type Palette} from '../data/themes';
import {CEILING_HEIGHT} from '../data/realistic';
import * as kit from './themeKit';
import * as photo from './photo';
import {useWallMode,useCeiling} from './realView';

/* =====================================================================
 * Realistic themes: decorative pieces that are not plan items.
 *  - KHUNG TRANH LỚN on w_bar_back, facing the west sofa (Indochine Vietnamese landscape / Zen ink pines)
 *  - brass chandelier over the 0.6 m flower table + radial floor inlay beneath it
 *  - rugs under the lounge and the curved booth
 *  - Zen: stepped circular ceiling coffers with LED coves over the round table and flower table
 * Nothing here collides or is selectable: navigation is unaffected.
 * ===================================================================== */

const item=(id:string)=>plan.items.find(i=>i.id===id);
const noPick=(o:T.Object3D)=>{o.traverse(c=>{c.raycast=()=>{};});return o;};

function Painting({wall,p}:{wall:PlanItem;p:Palette}){
 // South face of the wall behind the bar, above the banquette back. The drawing labels the frame on
 // the west run of the wall (x ≈ 6.5 m), clear of the pier col_p22_door (x 7.35–7.95).
 const pier=item('col_p22_door'),left=wall.x-wall.w/2,right=pier?pier.x-pier.w/2:wall.x+wall.w/2;
 // Indochine: the Vietnamese limestone-valley painting from the heritage gallery (the reference names it for
 // this frame); Zen: the ink-wash pines.
 const indo=p.painting==='teal-botanical';
 const W=Math.min(2.6,right-left-.3),H=W/(indo?photo.landscapeAspect():photo.muralAspect('pine_ink')),y=1.85,face=wall.d/2,cx=(left+right)/2-wall.x;
 const art=indo?photo.landscape():photo.mural('pine_ink');
 const frame=indo?kit.wood():kit.wood(p.woodDark,.6);
 // Stepped moulded frame: outer flat, raised ogee bead, inner slip, each rail mitred as four boxes.
 const rails=(inW:number,inH:number,bw:number,t:number,z:number)=>[[0,(inH+bw)/2,inW+2*bw,bw],[0,-(inH+bw)/2,inW+2*bw,bw],[(inW+bw)/2,0,bw,inH],[-(inW+bw)/2,0,bw,inH]].map(([x,yy,ww,hh],i)=>
  <mesh key={z+'-'+i} position={[x,y+yy,face+z]} geometry={kit.metricBox(ww,hh,t)} material={frame} castShadow/>);
 return <group position={[wall.x,0,wall.y]} rotation={[0,-wall.rot*Math.PI/180,0]}><group position={[cx,0,0]}>
  {rails(W+.1,H+.1,.07,.04,.02)}{rails(W+.03,H+.03,.035,.06,.03)}{rails(W,H,.015,.045,.0225)}
  <mesh position={[0,y,face+.012]} geometry={kit.metricBox(W,H,.024)} material={frame}/>
  <mesh position={[0,y,face+.0245]} material={art}><planeGeometry args={[W,H]}/></mesh>
  {/* Brass picture lights. */}
  {[-1,1].map(s=><group key={s} position={[s*W*.25,y+H/2+.13,face+.06]}>
   <mesh position={[0,0,.06]} rotation={[Math.PI/2,0,0]} material={kit.brass()}><cylinderGeometry args={[.012,.012,.14,8]}/></mesh>
   <mesh position={[0,-.02,.14]} rotation={[0,0,Math.PI/2]} material={kit.brass()}><cylinderGeometry args={[.03,.03,.42,14]}/></mesh>
   <mesh position={[0,-.05,.14]} material={kit.glow(p.lamp,3)}><boxGeometry args={[.38,.008,.03]}/></mesh>
  </group>)}
 </group></group>;
}

function Chandelier({at,p}:{at:[number,number];p:Palette}){
 // Two tiers of candle arms on brass hoops, hung on a rod and canopy from the ceiling.
 const g=useMemo(()=>{
  const root=new T.Group(),brass=kit.brass(),candle=kit.ceramic('#efe6d2'),flame=kit.glow(p.lamp,3.2),bottom=2.35;
  const add=(geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,rx=0)=>{const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);mesh.rotation.x=rx;mesh.castShadow=false;root.add(mesh);return mesh;};
  add(new T.CylinderGeometry(.1,.12,.04,24),brass,0,CEILING_HEIGHT-.02,0);
  add(new T.CylinderGeometry(.01,.01,CEILING_HEIGHT-bottom-.3,8),brass,0,(CEILING_HEIGHT+bottom+.3)/2,0);
  add(new T.SphereGeometry(.09,20,14),brass,0,bottom+.25,0);add(new T.CylinderGeometry(.03,.06,.2,16),brass,0,bottom+.12,0);add(new T.SphereGeometry(.035,12,8),brass,0,bottom,0);
  for(const [r,y,n] of [[.55,bottom+.22,12],[.32,bottom+.48,8]] as const){
   add(new T.TorusGeometry(r,.014,8,64),brass,0,y,0,Math.PI/2);
   for(let i=0;i<n;i++){const a=i*Math.PI*2/n,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const arm=add(new T.CylinderGeometry(.006,.006,r,6),brass,x/2,y-.02,z/2);arm.rotation.set(0,-a,Math.PI/2);
    add(new T.CylinderGeometry(.04,.025,.03,12),brass,x,y+.015,z);add(new T.CylinderGeometry(.013,.013,.1,10),candle,x,y+.08,z);
    const f=add(new T.SphereGeometry(.02,10,8),flame,x,y+.15,z);f.scale.set(1,1.6,1);}}
  return noPick(root);
 },[p.lamp]);
 return <group position={[at[0],0,at[1]]}><primitive object={g}/><pointLight position={[0,2.4,0]} color={p.lamp} intensity={4} distance={7} decay={1.6}/></group>;
}

function Medallion({at,radius}:{at:[number,number];radius:number}){
 const m=useMemo(()=>new T.MeshStandardMaterial({map:kit.medallionTexture(),roughness:.25,polygonOffset:true,polygonOffsetFactor:-8}),[]);
 return <mesh position={[at[0],.012,at[1]]} rotation={[-Math.PI/2,0,0]} material={m} receiveShadow raycast={()=>null}><circleGeometry args={[radius,64]}/></mesh>;
}

function Rug({at,size,rot=0,round=false,p}:{at:[number,number];size:[number,number];rot?:number;round?:boolean;p:Palette}){
 const m=useMemo(()=>new T.MeshStandardMaterial({map:kit.rugTexture(round),roughness:.95,polygonOffset:true,polygonOffsetFactor:-8}),[round]);
 if(p.column==='chinoiserie')return <RoyalCarpet at={at} size={size} rot={rot} round={round}/>;
 return <group position={[at[0],0,at[1]]} rotation={[0,rot,0]}>
  <mesh position={[0,.014,0]} rotation={[-Math.PI/2,0,0]} material={m} receiveShadow raycast={()=>null}>{round?<circleGeometry args={[size[0]/2,72]}/>:<planeGeometry args={size}/>}</mesh>
 </group>;
}

/** Indochine: the Royal Indochine Gold carpet (photo), a deep navy pile with gold vines, blossoms and birds,
 * finished like a hand-tufted rug: raised pile, a navy binding with a gold guard line, and a soft bevelled edge. */
const NAVY='#262a3d',GOLD='#b8995e',INLAY=.22,INLAY_STONE='#efe4cc';
function RoyalCarpet({at,size,rot,round}:{at:[number,number];size:[number,number];rot:number;round:boolean}){
 const [w,d]=size,band=.14,line=.022,pile=.016;
 const parts=useMemo(()=>{
  const per=photo.photoSize('royal_carpet');
  const field0=photo.carpet([(w-2*band)/per[0],(d-2*band)/per[1]]);
  // Floor zones sit a few mm lower but carry polygon offsets down to about -9; stay ahead of them.
  const ahead=<M extends T.Material>(m:M,f:number)=>{m.polygonOffset=true;m.polygonOffsetFactor=f;m.polygonOffsetUnits=f;return m;};
  const binding=ahead(new T.MeshPhysicalMaterial({color:NAVY,roughness:.95,sheen:.5,sheenColor:new T.Color('#4a5278'),sheenRoughness:.8}),-14);
  const guard=ahead(new T.MeshPhysicalMaterial({color:GOLD,roughness:.8,sheen:.6,sheenColor:new T.Color('#f2d9a0'),sheenRoughness:.6}),-16);
  const marble=ahead(kit.stone(INLAY_STONE).clone(),-12),vein=ahead(photo.portoro().clone(),-13),field=ahead(field0.clone(),-15);
  // The pile's side edge stays un-offset so it never paints over the rug face.
  const side=new T.MeshPhysicalMaterial({color:NAVY,roughness:.95,sheen:.5,sheenColor:new T.Color('#4a5278'),sheenRoughness:.8});
  if(round){
   const r=w/2,fieldGeo=new T.CircleGeometry(r-band,96);
   const ring=(a:number,b:number)=>kit.metricUV(new T.RingGeometry(r+a,r+b,128));
   return {field,binding,guard,marble,vein,side,fieldGeo,edge:new T.CylinderGeometry(r,r+.006,pile,96,1,true),border:new T.RingGeometry(r-band,r,96),guardGeo:new T.RingGeometry(r-band-line*.5,r-band+line*.5,96),inner:new T.RingGeometry(r-.045-line*.3,r-.045+line*.3,96),
    inlay:ring(.01,INLAY),lines:[ring(.05,.062),ring(INLAY-.05,INLAY-.038)]};
  }
  const frame=(o:number,i:number)=>{const S=new T.Shape();S.moveTo(-w/2+o,-d/2+o);S.lineTo(w/2-o,-d/2+o);S.lineTo(w/2-o,d/2-o);S.lineTo(-w/2+o,d/2-o);S.closePath();const H=new T.Path();H.moveTo(-w/2+i,-d/2+i);H.lineTo(-w/2+i,d/2-i);H.lineTo(w/2-i,d/2-i);H.lineTo(w/2-i,-d/2+i);H.closePath();S.holes.push(H);return new T.ShapeGeometry(S);};
  return {field,binding,guard,marble,vein,side,fieldGeo:new T.PlaneGeometry(w-2*band,d-2*band),edge:null as T.BufferGeometry|null,border:frame(0,band),guardGeo:frame(band-line*.5,band+line*.5),inner:frame(.045-line*.3,.045+line*.3),
   inlay:kit.metricUV(frame(-INLAY,-.01)),lines:[kit.metricUV(frame(-.062,-.05)),kit.metricUV(frame(-INLAY+.038,-INLAY+.05))]};
 },[w,d,round]);
 const flat:[number,number,number]=[-Math.PI/2,0,0];
 return <group position={[at[0],0,at[1]]} rotation={[0,rot,0]}>
  <group position={[0,pile,0]} rotation={flat}>
   <mesh geometry={parts.fieldGeo} material={parts.field} receiveShadow raycast={()=>null}/>
   <mesh geometry={parts.border} material={parts.binding} receiveShadow raycast={()=>null}/>
   <mesh geometry={parts.guardGeo} material={parts.guard} position={[0,0,.001]} raycast={()=>null}/>
   <mesh geometry={parts.inner} material={parts.guard} position={[0,0,.001]} raycast={()=>null}/>
  </group>
  {/* Floor inlay after the gallery: a cream-marble band with two Portoro lines, set flush round the rug. */}
  <group position={[0,.0105,0]} rotation={flat}>
   <mesh geometry={parts.inlay} material={parts.marble} receiveShadow raycast={()=>null}/>
   {parts.lines.map((g,i)=><mesh key={i} geometry={g} material={parts.vein} position={[0,0,.0006]} receiveShadow raycast={()=>null}/>)}
  </group>
  {/* Pile thickness: a dark rolled edge so the rug sits on the floor rather than painted on it. */}
  {round?<mesh geometry={parts.edge!} material={parts.side} position={[0,pile/2,0]} raycast={()=>null}/>
   :<mesh position={[0,(pile-.003)/2,0]} material={parts.side} raycast={()=>null}><boxGeometry args={[w+.008,pile-.003,d+.008]}/></mesh>}
 </group>;
}

/** Dark Zen: circular coffer stepped 120 mm into the ceiling, black trim, warm LED cove, three pinholes. */
function SteppedCeiling({at,radius,p}:{at:[number,number];radius:number;p:Palette}){
 const g=useMemo(()=>{
  const root=new T.Group(),drop=.12,ceil=new T.MeshStandardMaterial({color:p.ceiling,roughness:.95,side:T.DoubleSide}),trim=new T.MeshStandardMaterial({color:'#1d1b18',roughness:.5});
  const soffit=new T.Mesh(new T.RingGeometry(radius,radius+.55,72),ceil);soffit.rotation.x=Math.PI/2;soffit.position.y=CEILING_HEIGHT-drop;root.add(soffit);
  const wall=new T.Mesh(new T.CylinderGeometry(radius,radius,drop,72,1,true),ceil);wall.position.y=CEILING_HEIGHT-drop/2;root.add(wall);
  const outer=new T.Mesh(new T.CylinderGeometry(radius+.55,radius+.55,drop,72,1,true),ceil);outer.position.y=CEILING_HEIGHT-drop/2;root.add(outer);
  const lip=new T.Mesh(new T.TorusGeometry(radius,.012,8,96),trim);lip.rotation.x=Math.PI/2;lip.position.y=CEILING_HEIGHT-drop;root.add(lip);
  const cove=new T.Mesh(new T.TorusGeometry(radius-.02,.008,6,96),kit.glow(p.lamp,3.4));cove.rotation.x=Math.PI/2;cove.position.y=CEILING_HEIGHT-.015;root.add(cove);
  for(const dx of [-.35,0,.35]){const d=new T.Mesh(new T.CircleGeometry(.03,14),kit.glow('#fff3dc',2.5));d.rotation.x=Math.PI/2;d.position.set(dx,CEILING_HEIGHT-.004,0);root.add(d);}
  return noPick(root);
 },[radius,p.ceiling,p.lamp]);
 return <group position={[at[0],0,at[1]]}><primitive object={g}/></group>;
}

export function ThemeDecor(){
 const wallMode=useWallMode(),ceiling=useCeiling(),p=PALETTE;
 if(!p)return null;
 const full=wallMode==='full',back=item('w_bar_back'),flower=item('pdf_flower_table'),round=item('tb_round'),l1=item('tb_lounge_1'),l2=item('tb_lounge_2');
 return <group>
  {full&&back&&<Painting wall={back} p={p}/>}
  {flower&&<Medallion at={[flower.x,flower.y]} radius={1.15}/>}
  {full&&flower&&<Chandelier at={[flower.x,flower.y]} p={p}/>}
  {l1&&l2&&<Rug at={[(l1.x+l2.x)/2+.25,(l1.y+l2.y)/2+.25]} size={[3.4,2.3]} rot={Math.PI/4} p={p}/>}
  {round&&<Rug at={[round.x,round.y]} size={[2.5,2.5]} round p={p}/>}
  {ceiling&&p.ceilingFeature==='stepped-circle'&&<>{round&&<SteppedCeiling at={[round.x,round.y]} radius={1.05} p={p}/>}{flower&&<SteppedCeiling at={[flower.x,flower.y]} radius={.95} p={p}/>}</>}
 </group>;
}
