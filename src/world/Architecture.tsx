import {useContent} from '../content/store';
import {selectObject} from '../content/selection';
import {useEffect,useMemo} from 'react';
import * as T from 'three';
import {plan,expand,VERSION} from '../data/layout';
import {useGame} from '../game/store';
import {useShift} from '../service/sim';
import {useLayoutEditor} from '../ui/LayoutEditor';
import {REALISTIC,PALETTE} from '../data/themes';
import * as kit from './themeKit';
import {CEILING_HEIGHT} from '../data/realistic';
import {useWallMode,useCeiling} from './realView';

/* ---------- Procedural floor materials ----------
 * Each texture covers `period` metres; geometry UVs are world metres, so repeat = 1/period
 * and every zone tiles seamlessly with real-world joint spacing. */
type FloorKind='kitchen'|'oak'|'terrazzo'|'walnut'|'wc';
const PERIOD:Record<FloorKind,number>={kitchen:.6,oak:1.8,terrazzo:1.2,walnut:1.2,wc:.6};
function rng(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function floorTexture(kind:FloorKind){
 const c=document.createElement('canvas');c.width=c.height=1024;const x=c.getContext('2d')!,r=rng(kind.length*977+13),S=1024;
 const speckle=(n:number,colors:string[],size:number)=>{for(let i=0;i<n;i++){x.fillStyle=colors[Math.floor(r()*colors.length)];const s=r()*size+.6;x.fillRect(r()*S,r()*S,s,s);}};
 if(kind==='kitchen'||kind==='wc'){
  // 300 mm quarry tiles (kitchen, anti-slip) or 300 mm glazed ceramic (WC); 2×2 per texture.
  const base=kind==='kitchen'?['#8f9893','#959e98','#8a938e','#99a29c']:['#d9dcd6','#dfe1db','#d4d8d2','#e2e3dd'];
  const tile=S/2;
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){x.fillStyle=base[i*2+j];x.fillRect(i*tile,j*tile,tile,tile);}
  speckle(kind==='kitchen'?26000:6000,kind==='kitchen'?['rgba(40,48,44,.18)','rgba(255,255,250,.16)','rgba(70,80,72,.12)']:['rgba(120,130,120,.08)','rgba(255,255,255,.2)'],kind==='kitchen'?2.2:1.4);
  x.strokeStyle=kind==='kitchen'?'#5f6763':'#b8bcb4';x.lineWidth=kind==='kitchen'?9:6;
  for(let i=0;i<=2;i++){x.beginPath();x.moveTo(i*tile,0);x.lineTo(i*tile,S);x.moveTo(0,i*tile);x.lineTo(S,i*tile);x.stroke();}
 }else if(kind==='oak'||kind==='walnut'){
  // Staggered planks: 150 mm wide (oak) / 120 mm (walnut).
  const rows=kind==='oak'?12:10,h=S/rows;
  const tones=kind==='oak'?['#b48a5c','#a97f52','#bb9363','#a27a4f','#b08658']:['#6f4b33','#674430','#77513a','#5f3f2c','#6b4932'];
  for(let row=0;row<rows;row++){
   let px=-(row%3)*S/3*r();
   while(px<S){const len=S*(.33+r()*.4);x.fillStyle=tones[Math.floor(r()*tones.length)];x.fillRect(px,row*h,len,h);
    for(let n=0;n<26;n++){x.strokeStyle=`rgba(${kind==='oak'?'70,44,22':'30,18,10'},${r()*.12})`;x.lineWidth=r()*2+.4;const py=row*h+r()*h;x.beginPath();x.moveTo(px,py);x.bezierCurveTo(px+len*.3,py+r()*4-2,px+len*.7,py+r()*4-2,px+len,py);x.stroke();}
    x.fillStyle='rgba(30,18,10,.55)';x.fillRect(px,row*h,2,h);px+=len;}
   x.fillStyle='rgba(30,18,10,.45)';x.fillRect(0,row*h,S,2);
  }
 }else{
  // Terrazzo: cream matrix with marble chips, large 600 mm panels.
  x.fillStyle='#e4ddcd';x.fillRect(0,0,S,S);
  speckle(9000,['rgba(150,140,120,.35)','rgba(110,120,112,.3)','rgba(190,160,120,.3)','rgba(255,255,255,.5)','rgba(90,96,92,.25)'],4.5);
  x.strokeStyle='rgba(150,140,120,.45)';x.lineWidth=3;for(let i=0;i<=2;i++){x.beginPath();x.moveTo(i*S/2,0);x.lineTo(i*S/2,S);x.moveTo(0,i*S/2);x.lineTo(S,i*S/2);x.stroke();}
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/PERIOD[kind],1/PERIOD[kind]);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
const ROUGH:Record<FloorKind,number>={kitchen:.82,oak:.62,terrazzo:.42,walnut:.55,wc:.35};

/** Zones in drawing coordinates [x0,y0,x1,y1]; expanded with the same strips as the plan. */
// Floor finishes per drawing revision (see src/data/versions.ts).
const ZONES:{kind:FloorKind;rect:[number,number,number,number]}[]=VERSION.floors;
function rectShape([x0,y0,x1,y1]:[number,number,number,number]){
 const [a,b]=expand(x0,y0),[c,d]=expand(x1,y1);const s=new T.Shape();s.moveTo(a,-b);s.lineTo(c,-b);s.lineTo(c,-d);s.lineTo(a,-d);s.closePath();return s;
}
/** ShapeGeometry UVs are shape coordinates, i.e. world metres; flip v so textures read north-up. */
function metricGeometry(shape:T.Shape){const g=new T.ShapeGeometry(shape);const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setY(i,-uv.getY(i));return g;}

/** Point-in-polygon on the room outline (world x/z). */
function inside(poly:[number,number][],x:number,z:number){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;}
/** Realistic floor: recessed pinhole downlights on a light grid across the closed ceiling. */
function Downlights(){
 const mesh=useMemo(()=>{
  const poly=plan.room.walls,spots:[number,number][]=[];
  for(let x=.9;x<plan.room.width;x+=1.6)for(let z=.9;z<plan.room.depth;z+=1.6)if(inside(poly,x,z)&&inside(poly,x+.4,z)&&inside(poly,x-.4,z)&&inside(poly,x,z+.4)&&inside(poly,x,z-.4))spots.push([x,z]);
  const geo=new T.CircleGeometry(.045,16);geo.rotateX(Math.PI/2);
  const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:'#fff4dc',emissive:'#ffe2ae',emissiveIntensity:2.2,side:T.DoubleSide}),spots.length);
  const ring=new T.RingGeometry(.045,.062,16);ring.rotateX(Math.PI/2);
  const r=new T.InstancedMesh(ring,new T.MeshStandardMaterial({color:'#8c7a5c',metalness:.6,roughness:.4,side:T.DoubleSide}),spots.length);
  const o=new T.Object3D();spots.forEach(([x,z],i)=>{o.position.set(x,CEILING_HEIGHT-.003,z);o.updateMatrix();m.setMatrixAt(i,o.matrix);r.setMatrixAt(i,o.matrix);});
  const g=new T.Group();g.add(m,r);g.traverse(c=>{c.raycast=()=>{};});return g;
 },[]);
 useEffect(()=>()=>{mesh.traverse(c=>{if(c instanceof T.Mesh){c.geometry.dispose();(c.material as T.Material).dispose();}});},[mesh]);
 return <primitive object={mesh}/>;
}

export function Architecture(){
 const move=useGame(s=>s.moveTo);const wallMode=useWallMode(),ceiling=useCeiling();const cut=wallMode!=='full';
 // Realistic floor at full height: walls rise exactly to the 3.20 m ceiling, with a crown cornice.
 const real=REALISTIC&&!cut;
 const outline=useMemo(()=>{const shape=new T.Shape();plan.room.walls.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();return shape;},[]);
 const floor=useMemo(()=>metricGeometry(outline),[outline]);
 const slab=useMemo(()=>{const g=new T.ExtrudeGeometry(outline,{depth:.32,bevelEnabled:false});g.translate(0,0,-.32);return g;},[outline]);
 // Realistic themes: timber and stone finishes from the palette; the kitchen keeps its quarry tiles.
 const maps=useMemo(()=>PALETTE?{kitchen:floorTexture('kitchen'),oak:kit.plankTexture(PALETTE.floor),walnut:kit.plankTexture(PALETTE.floorLounge),terrazzo:kit.stoneTexture(PALETTE.lobby[0],PALETTE.lobby[1],1.2,2),wc:kit.stoneTexture(PALETTE.wcStone[0],PALETTE.wcStone[1],1.2,2)}
  :{kitchen:floorTexture('kitchen'),oak:floorTexture('oak'),terrazzo:floorTexture('terrazzo'),walnut:floorTexture('walnut'),wc:floorTexture('wc')},[]);
 const tone=PALETTE?{wall:PALETTE.wall,cornice:PALETTE.cornice,corniceLow:kit.shade(PALETTE.cornice,.8),ceiling:PALETTE.ceiling,skirting:PALETTE.woodDark,brass:PALETTE.brass,lamp:PALETTE.lamp}
  :{wall:'#efe8da',cornice:'#f3ede0',corniceLow:'#e6dcc8',ceiling:'#ece6d8',skirting:'#4a4136',brass:'#a48752',lamp:'#ffe1a1'};
 const zoneGeometry=useMemo(()=>ZONES.map(z=>({kind:z.kind,geometry:metricGeometry(rectShape(z.rect))})),[]);
 const boundary=plan.room.walls;
 const click=(e:any)=>{if(e.delta>5)return;e.stopPropagation();
  // Layout editor: click the floor to drop the selected equipment there.
  const editor=useLayoutEditor.getState();if(editor.active){if(editor.selected)editor.placeAt(e.point.x,e.point.z);return;}
  // Shift: the floor is used to place a spill; characters are driven by the simulation.
  const shift=useShift.getState();if(shift.placing==='spill'){shift.inject({t:0,type:'spill',at:[e.point.x,e.point.z]});return;}if(shift.active){selectObject(null);return;}
  selectObject(null);if(useContent.getState().mode==='play')move([e.point.x,e.point.z]);};
 const wallH=wallMode==='plan'?.16:wallMode==='cut'?1.05:3.2;
 return <group onClick={click}>
  {real&&ceiling&&<Downlights/>}
  {ceiling&&<mesh geometry={floor} position={[0,REALISTIC?CEILING_HEIGHT:3.22,0]} rotation={[-Math.PI/2,0,0]}><meshStandardMaterial color={tone.ceiling} side={T.DoubleSide} roughness={1}/></mesh>}
  {/* Base floor: oak planks across the dining room. */}
  <mesh geometry={floor} rotation={[-Math.PI/2,0,0]} receiveShadow><meshStandardMaterial map={maps.oak} roughness={ROUGH.oak} envMapIntensity={.6}/></mesh>
  {zoneGeometry.map((z,i)=><mesh key={i} geometry={z.geometry} position={[0,.004+i*.0004,0]} rotation={[-Math.PI/2,0,0]} receiveShadow><meshStandardMaterial map={maps[z.kind]} roughness={ROUGH[z.kind]} envMapIntensity={z.kind==='terrazzo'||z.kind==='wc'?.9:.5} polygonOffset polygonOffsetFactor={-1-i}/></mesh>)}
  {!cut&&plan.items.filter(i=>i.catalogKey==='dining_table_2').filter((_,i)=>i%2===0).map(it=><group key={'light-'+it.id} position={[it.x,2.85,it.y]}>
   <mesh position={[0,.18,0]}><cylinderGeometry args={[.008,.008,.36,6]}/><meshStandardMaterial color="#574735"/></mesh>
   <mesh><cylinderGeometry args={[.07,.21,.14,20]}/><meshStandardMaterial color={tone.brass} metalness={.55} roughness={.35}/></mesh>
   <mesh position={[0,-.074,0]}><cylinderGeometry args={[.19,.19,.012,20]}/><meshStandardMaterial color={tone.lamp} emissive={tone.lamp} emissiveIntensity={1.5}/></mesh>
  </group>)}
  {boundary.map((a,i)=>{const b=boundary[(i+1)%boundary.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);const angle=-Math.atan2(b[1]-a[1],b[0]-a[0]);const glazed=(a[0]>12&&b[0]>12)||(a[1]>18&&b[1]>18);const h=wallH;return <group key={i} position={[(a[0]+b[0])/2,0,(a[1]+b[1])/2]} rotation={[0,angle,0]} onClick={e=>e.stopPropagation()}>
   <mesh position={[0,.06,0]} castShadow receiveShadow><boxGeometry args={[length+.12,.12,.2]}/><meshStandardMaterial color={tone.skirting} roughness={.7}/></mesh>
   {real?<>
    <mesh position={[0,h/2,0]} castShadow={!glazed} receiveShadow><boxGeometry args={[length,h,glazed?.06:.18]}/><meshStandardMaterial color={glazed?'#bcd6d4':tone.wall} transparent={glazed} opacity={glazed?.16:1} depthWrite={!glazed} roughness={glazed?.08:.88} metalness={glazed?.2:0}/></mesh>
    {/* Glazing: head frame under the ceiling. Solid walls: two-step crown cornice. */}
    {glazed?<mesh position={[0,h-.05,0]}><boxGeometry args={[length,.1,.1]}/><meshStandardMaterial color="#2f3a37" roughness={.5} metalness={.5}/></mesh>:<>
     <mesh position={[0,h-.045,0]}><boxGeometry args={[length,.09,.26]}/><meshStandardMaterial color={tone.cornice} roughness={.6}/></mesh>
     <mesh position={[0,h-.11,0]}><boxGeometry args={[length,.04,.23]}/><meshStandardMaterial color={tone.corniceLow} roughness={.6}/></mesh></>}
   </>:<>
   <mesh position={[0,h/2+.12,0]} castShadow={!glazed} receiveShadow><boxGeometry args={[length,h,glazed?.06:.18]}/><meshStandardMaterial color={glazed?'#bcd6d4':tone.wall} transparent={glazed} opacity={glazed?.16:1} depthWrite={!glazed} roughness={glazed?.08:.88} metalness={glazed?.2:0}/></mesh>
   <mesh position={[0,h+.13,0]} castShadow><boxGeometry args={[length+.04,.04,glazed?.1:.22]}/><meshStandardMaterial color={glazed?'#2f3a37':'#b7a68a'} roughness={.5} metalness={glazed?.5:.1}/></mesh>
   </>}
   {glazed&&Array.from({length:Math.max(1,Math.floor(length/1.4))+1},(_,j)=>{const n=Math.max(1,Math.floor(length/1.4));return <mesh key={j} position={[-length/2+j*length/n,real?h/2:h/2+.12,0]}><boxGeometry args={[.04,h,.1]}/><meshStandardMaterial color="#2f3a37" metalness={.5} roughness={.4}/></mesh>;})}
  </group>;})}
  {/* Floor slab: the storey reads as a clean architectural model. */}
  <mesh geometry={slab} rotation={[-Math.PI/2,0,0]} position={[0,-.025,0]} onClick={e=>e.stopPropagation()}><meshStandardMaterial color="#3b3530" roughness={.9}/></mesh>
 </group>;
}
