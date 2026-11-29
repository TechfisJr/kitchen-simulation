import {selectObject,resolveHit} from '../content/selection';
import {useContent} from '../content/store';
import {StaticBatch} from './StaticBatch';
import { furnitureTypes } from './Furniture';
import { useMemo, useRef } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { sliceItems, doorSwing, toWorld, toWorldRotation, type PlanItem } from '../data/layout';
import { entities } from '../game/registry';
import { useGame } from '../game/store';

const steel='#8caaa9', dark='#213539', edge='#d8e4df', warm='#b87c4d';
function Box({at=[0,0,0],size=[1,1,1],color=steel,metalness=.45,roughness=.34,castShadow=true,component}: {component?:string;at?:[number,number,number],size?:[number,number,number],color?:string,metalness?:number,roughness?:number,castShadow?:boolean}) {
  return <mesh userData={{componentId:component}} position={at} castShadow={castShadow} receiveShadow><boxGeometry args={size}/><meshStandardMaterial color={color} metalness={metalness} roughness={roughness}/></mesh>
}
function Cylinder({at=[0,0,0],radius=.1,depth=.04,color=dark,rotation=[0,0,0]}:{at?:[number,number,number],radius?:number,depth?:number,color?:string,rotation?:[number,number,number]}){
  return <mesh position={at} rotation={rotation} castShadow><cylinderGeometry args={[radius,radius,depth,24]}/><meshStandardMaterial color={color} metalness={.58} roughness={.28}/></mesh>
}
function CounterFrame({it,solid=true}:{it:PlanItem,solid?:boolean}){
  return <>
    {solid?<><Box at={[0,it.h/2,0]} size={[it.w*.96,it.h*.94,it.d*.93]} color={steel}/><Box at={[0,it.h*.5,it.d*.472]} size={[it.w*.94,it.h*.73,.022]} color={dark}/></>:<>
      {[-1,1].map(sx=>[-1,1].map(sz=><Box key={`${sx}${sz}`} at={[sx*(it.w/2-.045),it.h*.43,sz*(it.d/2-.05)]} size={[.035,it.h*.82,.035]} color={edge}/>))}
      <Box at={[0,it.h*.27,0]} size={[it.w*.95,.025,it.d*.9]} color={steel}/>
    </>}
    <RoundedBox args={[it.w,.055,it.d]} radius={.02} smoothness={3} position={[0,it.h,0]} castShadow receiveShadow><meshStandardMaterial color={edge} metalness={.5} roughness={.26}/></RoundedBox>
  </>
}
function HingedDoor({position,open,children}:{position:[number,number,number];open:boolean;children:React.ReactNode}){
  const pivot=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(pivot.current)pivot.current.rotation.y=THREE.MathUtils.damp(pivot.current.rotation.y,open?-1.35:0,7,dt)});
  return <group userData={{batchSkip:true,componentId:'door'}} ref={pivot} position={position}>{children}</group>;
}
function Chiller({it,open}:{it:PlanItem,open:boolean}){
  const doors=it.catalogKey==='chiller_2_door'?2:1;
  const drawers=it.catalogKey==='counter_chiller_1d2dr';
  const h=it.h, doorW=(drawers?it.w*.52:it.w/doors)*.93;
  return <>
    <Box at={[0,h/2,-it.d/2+.025]} size={[it.w,h,.05]} color={steel}/>
    {[-1,1].map(side=><Box key={side} at={[side*(it.w/2-.025),h/2,0]} size={[.05,h,it.d]} color={steel}/>)}
    <Box at={[0,h-.025,0]} size={[it.w,.05,it.d]} color={edge}/>
    <Box at={[0,h*.16,0]} size={[it.w,.06,it.d]} color={edge}/>
    {[.38,.62].map(level=><Box key={level} at={[0,h*level,0]} size={[it.w*.91,.018,it.d*.85]} color={edge}/>)}
    <Box at={[0,h*.13,it.d*.477]} size={[it.w*.9,.13,.024]} color={dark}/>
    {Array.from({length:doors},(_,i)=>{
      const x=-it.w/2+doorW/2+.02+i*it.w/doors;
      return <HingedDoor key={i} position={[x-doorW/2,h*.52,it.d*.49]} open={open}>
        <Box at={[doorW/2,0,0]} size={[doorW,h*.7,.045]} color={i===0?steel:'#718f92'}/>
        <Box component="handle" at={[doorW-.035,0,.032]} size={[.026,h*.49,.032]} color={edge}/>
        <Box at={[doorW/2,h*.28,.031]} size={[doorW*.65,.018,.014]} color={dark}/>
      </HingedDoor>
    })}
    {[0,1,2,3,4].map(i=><Box key={i} at={[-it.w*.32+i*it.w*.16,h*.13,it.d*.493]} size={[.018,.075,.013]} color={dark}/>)}
    {it.catalogKey==='counter_chiller_1d2dr'&&<><Box at={[it.w*.27,h*.5,it.d*.51]} size={[it.w*.38,h*.2,.025]} color={steel}/><Box at={[it.w*.27,h*.29,it.d*.51]} size={[it.w*.38,h*.2,.025]} color={steel}/></>}
  </>
}
function Sink({it}:{it:PlanItem}){
  const double=it.catalogKey==='prep_sink_double';
  return <><CounterFrame it={it}/>{(double?[-.25,.25]:[0]).map((p,i)=><group key={i} position={[p*it.w,it.h+.034,0]}>
    <Box size={[it.w*(double?.4:.53),.018,it.d*.65]} color={dark}/>
    <Box at={[0,-.025,0]} size={[it.w*(double?.34:.46),.045,it.d*.55]} color={'#587779'}/>
    <Cylinder at={[0,-.002,0]} radius={.025} depth={.003} color={edge}/>
    <Box at={[0,.16,-it.d*.28]} size={[.025,.27,.025]} color={edge}/>
    <Box at={[0,.29,-it.d*.19]} size={[.025,.025,.2]} color={edge}/>
  </group>)}</>
}
function Cooktop({it}:{it:PlanItem}){
  const isWok=it.catalogKey==='induction_wok',isFryer=it.catalogKey==='electric_fryer_single',isFrytop=it.catalogKey==='induction_frytop_oven';
  return <><CounterFrame it={it}/><Box at={[0,it.h+.037,0]} size={[it.w*.91,.02,it.d*.84]} color={dark}/>
    {isFryer?<><Box at={[0,it.h+.055,0]} size={[it.w*.58,.018,it.d*.6]} color={'#c5bcb0'}/><Box at={[0,it.h+.069,0]} size={[it.w*.48,.012,it.d*.5]} color={'#393836'}/><Box at={[0,it.h+.11,-it.d*.3]} size={[it.w*.9,.19,.035]} color={steel}/></>:
      isFrytop?<><Box at={[0,it.h+.056,0]} size={[it.w*.72,.02,it.d*.55]} color={'#596468'}/><Box at={[0,it.h*.48,it.d*.48]} size={[it.w*.7,it.h*.35,.02]} color={dark}/></>:
      isWok?<><Cylinder at={[0,it.h+.055,0]} radius={Math.min(it.w,it.d)*.29} depth={.012} color={'#151b1c'}/><Cylinder at={[0,it.h+.065,0]} radius={Math.min(it.w,it.d)*.19} depth={.014} color={'#5a6465'}/></>:
      [-1,1].map(x=>[-1,1].map(z=><group key={`${x}${z}`} position={[x*it.w*.22,it.h+.055,z*it.d*.21]}><Cylinder radius={.115} depth={.006} color={'#343d40'}/><Cylinder at={[0,.005,0]} radius={.075} depth={.007} color={'#949ea0'}/></group>))}
    {[-1,0,1].map(i=><Cylinder key={i} at={[i*it.w*.22,it.h*.74,it.d*.49]} radius={.024} depth={.025} color={warm} rotation={[Math.PI/2,0,0]}/>)}
  </>
}
function Hood({it}:{it:PlanItem}){
  return <><Box at={[0,.2,0]} size={[it.w,it.h*.55,it.d]} color={'#859d9f'}/><Box at={[0,.02,0]} size={[it.w*.96,.09,it.d*.95]} color={dark}/><Box at={[0,.38,0]} size={[it.w*.43,.36,it.d*.43]} color={steel}/>
    {[-1,1].map(s=><Box key={s} at={[s*it.w*.43,.21,it.d*.48]} size={[.035,.25,.025]} color={edge}/>)}
  </>
}
function PassCounter({it}:{it:PlanItem}){
  return <><CounterFrame it={it} solid={false}/><Box at={[0,it.h+.03,0]} size={[it.w,.04,it.d]} color={'#a6aaa2'} metalness={.08}/><Box at={[0,it.h+.06,it.d*.42]} size={[it.w,.035,.035]} color={warm}/></>
}
function Drain({it}:{it:PlanItem}){
  return <><Box at={[0,.009,0]} size={[it.w,.016,it.d]} color={steel}/>{[-1,0,1].map(i=><Box key={i} at={[i*it.w*.22,.02,0]} size={[.008,.006,it.d*.75]} color={dark}/>)}</>
}
function Wall({it}:{it:PlanItem}){
  const mode=useGame(s=>s.camera);
  const h=mode==='top'?.18:mode==='isometric'?Math.min(it.h,it.catalogKey==='column_square'?1.1:.65):it.h;
  return <><Box at={[0,h/2,0]} size={[it.w,h,it.d]} color={'#bdc9c3'} metalness={0} roughness={.78}/><Box at={[0,.08,it.d/2+.005]} size={[it.w,.16,.025]} color={'#5c7979'}/><Box at={[0,h-.06,it.d/2+.005]} size={[it.w,.1,.023]} color={edge}/></>
}
function Generic({it}:{it:PlanItem}){
  return <><CounterFrame it={it} solid={!['neutral_table','soiled_dish_table'].includes(it.catalogKey)}/><Box at={[0,it.h*.5,it.d*.49]} size={[it.w*.8,it.h*.53,.017]} color={dark}/></>
}
function PassageLeaf({x,w,h,open,side,cut,swing}:{x:number;w:number;h:number;open:boolean;side:number;cut:boolean;swing:number}){
 const pivot=useRef<THREE.Group>(null);
 useFrame((_,dt)=>{if(pivot.current)pivot.current.rotation.y=THREE.MathUtils.damp(pivot.current.rotation.y,open?-side*swing*Math.PI/2:0,9,dt);});
 return <group userData={{batchSkip:true,componentId:'door'}} ref={pivot} position={[x,0,0]} rotation={[0,open?-side*swing*Math.PI/2:0,0]}>
  <Box at={[side*w/2,h/2,0]} size={[w-.025,h-.02,.035]} color={'#526b5c'} metalness={.05}/>
  {!cut&&<><Box at={[side*w/2,1.52,.021]} size={[w*.57,.67,.012]} color={'#a3c1b2'} metalness={.15}/><Box at={[side*(w-.1),.98,.04]} size={[.09,.022,.025]} color={'#c3aa70'}/></>}
 </group>;
}
function PassageDoor({it,open}:{it:PlanItem;open:boolean}){
 const mode=useGame(s=>s.camera),cut=mode==='top'||mode==='isometric',h=cut?.38:2.2;
 const double=it.catalogKey==='door_double';
 return <>
  {[-1,1].map(side=><Box key={side} at={[side*(it.w/2+.018),h/2,0]} size={[.045,h,.13]} color={'#826340'} metalness={.1}/>)}
  {!cut&&<Box at={[0,h,0]} size={[it.w+.08,.06,.13]} color={'#826340'}/>}
  <PassageLeaf x={-it.w/2} w={double?it.w/2:it.w} h={h} side={1} open={open} cut={cut} swing={doorSwing(it)}/>
  {double&&<PassageLeaf x={it.w/2} w={it.w/2} h={h} side={-1} open={open} cut={cut} swing={doorSwing(it)}/>}
 </>;
}
function Appliance({it}:{it:PlanItem}){
 const oven=it.catalogKey==='combi_oven_compact';
 return <><CounterFrame it={it} solid={!['neutral_table','soiled_dish_table'].includes(it.catalogKey)}/><Box at={[0,it.h*.55,it.d*.49]} size={[it.w*.8,it.h*.64,.025]} color={steel}/><Box at={[0,it.h*.57,it.d*.51]} size={[it.w*.61,it.h*.46,.016]} color={'#182b2d'}/>
  {oven&&[.36,.49,.62].map(level=><Box key={level} at={[0,it.h*level,it.d*.523]} size={[it.w*.51,.012,.006]} color={edge}/>)}
  <Box at={[it.w*.34,it.h*.55,it.d*.55]} size={[.025,it.h*.43,.04]} color={edge}/><Box at={[-it.w*.2,it.h*.88,it.d*.51]} size={[it.w*.25,.055,.015]} color={'#25483f'}/><Cylinder at={[it.w*.15,it.h*.88,it.d*.52]} radius={.025} depth={.02} color={dark} rotation={[Math.PI/2,0,0]}/>
 </>;
}
export function Equipment(){
  const selected=useGame(s=>s.selected),mode=useGame(s=>s.camera);
  useGame(s=>s.revision);
  const pack=useContent(s=>s.pack);
    const items=useMemo(()=>sliceItems.filter(it=>!furnitureTypes.has(it.catalogKey)&&pack.definitions.find(d=>d.id===it.catalogKey)?.asset.kind!=='glb'),[pack]);
  const handleClick=(event:ThreeEvent<MouseEvent>,id:string)=>{event.stopPropagation();if(event.delta>5)return;const hit=resolveHit(event.object,event.faceIndex);selectObject(id,hit?.component)};
  return <StaticBatch version={mode+useContent(s=>s.revision)}>{items.map(it=>{
    const open=entities.get(it.id)?.state.open||false;
    const isChiller=it.catalogKey.includes('chiller')||it.catalogKey.includes('freezer');
    const isSink=it.catalogKey.includes('sink');
    const isCooking=['induction_cooktop_4','induction_frytop_oven','electric_fryer_single','induction_wok'].includes(it.catalogKey);
    const isWall=['partition_wall','column_square'].includes(it.catalogKey);
    if(['exhaust_hood','heating_lamp_ceiling'].includes(it.catalogKey)&&(mode==='isometric'||mode==='top'))return null;
    return <group key={it.id} name={it.id} position={toWorld(it.x,it.y,it.elevation||0)} rotation={[0,toWorldRotation(it.rot),0]} onClick={e=>handleClick(e,it.id)}>
      {it.catalogKey.startsWith('door_')?<PassageDoor it={it} open={open}/>:['combi_oven_compact','dishwasher_hood_type','under_counter_washer','ice_maker_bin'].includes(it.catalogKey)?<Appliance it={it}/>:isChiller?<Chiller it={it} open={open}/>:isSink?<Sink it={it}/>:isCooking?<Cooktop it={it}/>:it.catalogKey==='exhaust_hood'?<Hood it={it}/>:it.catalogKey==='stone_pass_counter'?<PassCounter it={it}/>:it.catalogKey==='floor_drain'?<Drain it={it}/>:isWall?<Wall it={it}/>:<Generic it={it}/>}
      {selected===it.id&&(it.elevation||0)<1.25&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.012,0]}><ringGeometry args={[Math.max(it.w,it.d)*.56,Math.max(it.w,it.d)*.58,40]}/><meshBasicMaterial color={'#f2c67c'} transparent opacity={.9} side={THREE.DoubleSide}/></mesh>}
    </group>
  })}</StaticBatch>
}
