import {standingClip} from './standingClip';
import {activeJob,held,body,profile,transform,interactionPoint,spec} from '../interaction/engine';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useGame } from '../game/store';
import { FLOOR } from '../data/building';
import { CAST, castUrl, filmTime, inPlace, clipSpeed, softHair, type CastId } from './vnCast';
import { usePeople } from './peopleToggle';

/** Floors where the two playable staff have a work place; elsewhere the walkthrough film leaves them out. */
const WORK_FLOORS=new Set(['b1','f3']);

function pointBone(bone:THREE.Object3D,child:THREE.Object3D,target:THREE.Vector3){
 const origin=bone.getWorldPosition(new THREE.Vector3()),current=child.getWorldPosition(new THREE.Vector3()).sub(origin).normalize(),desired=target.clone().sub(origin).normalize();
 const world=bone.getWorldQuaternion(new THREE.Quaternion());world.premultiply(new THREE.Quaternion().setFromUnitVectors(current,desired));
 const parent=bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();bone.quaternion.copy(parent.multiply(world));bone.updateWorldMatrix(false,true);
}
function ChefModel({id,asset,scale}:{id:string,asset:string,scale:number}){

  const active=useGame(s=>s.activeChef===id);
  const gltf=useGLTF(asset);
  const rig=useMemo(()=>{const r=clone(gltf.scene);softHair(r);return r;},[gltf.scene]);
  const clips=useMemo(()=>{inPlace(gltf);if(gltf.animations.some(a=>a.name==='idle'))return gltf.animations;const walk=gltf.animations.find(a=>a.name==='walk');return walk?[...gltf.animations,standingClip(gltf.scene,walk)]:gltf.animations;},[gltf.animations,gltf.scene]);
  const {actions}=useAnimations(clips,rig);
  const lastAction=useRef('');
  const previousGait=useRef(useGame.getState().chefs.find(c=>c.id===id)!.gait);
  const motion=useRef(0);
  const root=useRef<THREE.Group>(null);
  const marker=useRef<THREE.Mesh>(null);
  const firstPerson=useGame(s=>s.camera==='first'&&s.activeChef===id);
  useEffect(()=>{
    rig.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=!o.userData.fringe;o.receiveShadow=true;}});
    actions.idle?.reset().play();lastAction.current='idle';
  },[actions,rig]);
  useFrame(({camera},dt)=>{
    const state=useGame.getState(),chef=state.chefs.find(c=>c.id===id)!,film=filmTime()!==undefined;rig.visible=!firstPerson&&!(film&&!WORK_FLOORS.has(FLOOR.id))&&!(state.camera==='third'&&active&&camera.position.distanceTo(new THREE.Vector3(chef.position[0],1.35,chef.position[1]))<.65);
    if(marker.current)marker.current.visible=!film;
    if(root.current){const delta=THREE.MathUtils.euclideanModulo(chef.yaw-root.current.rotation.y+Math.PI,Math.PI*2)-Math.PI;root.current.rotation.y+=delta*(1-Math.exp(-10*dt));}
    if(Math.abs(chef.gait-previousGait.current)>.0001)motion.current=.12;
    else motion.current=Math.max(0,motion.current-dt);
    previousGait.current=chef.gait;
    // Gait follows real ground speed: blend walk→run and scale playback so feet do not slide.
    const speed=chef.speed??(motion.current>0?1.45:0);
    const sitClip=!!(chef.seatedAt&&actions.sit);
    const next=sitClip?'sit':motion.current>0&&speed>.06?(speed>1.95&&actions.run?'run':'walk'):'idle';
    if(next!==lastAction.current){actions[lastAction.current]?.fadeOut(.28);actions[next]?.reset().fadeIn(.28).play();lastAction.current=next;}
    if(next==='walk'&&actions.walk)actions.walk.timeScale=THREE.MathUtils.damp(actions.walk.timeScale,THREE.MathUtils.clamp(speed/(clipSpeed(gltf.animations,'walk',1.45)*scale),.45,1.35),10,dt);
    if(next==='run'&&actions.run)actions.run.timeScale=THREE.MathUtils.damp(actions.run.timeScale,THREE.MathUtils.clamp(speed/(clipSpeed(gltf.animations,'run',2.5)*scale),.7,1.2),10,dt);
    if(root.current){
      root.current.position.set(chef.position[0],chef.seatedAt&&!sitClip?-.43:0,chef.position[1]);
      if(chef.seatedAt&&!sitClip){root.current.updateWorldMatrix(true,true);for(const side of ['Left','Right']){const thigh=rig.getObjectByName(side+'UpLeg'),calf=rig.getObjectByName(side+'Leg'),foot=rig.getObjectByName(side+'Foot');if(thigh&&calf&&foot){const hip=thigh.getWorldPosition(new THREE.Vector3()),knee=calf.getWorldPosition(new THREE.Vector3()),ankle=foot.getWorldPosition(new THREE.Vector3()),upper=hip.distanceTo(knee),lower=knee.distanceTo(ankle);const kneeGoal=hip.clone().add(new THREE.Vector3(Math.sin(chef.yaw)*upper,0,Math.cos(chef.yaw)*upper));pointBone(thigh,calf,kneeGoal);pointBone(calf,foot,kneeGoal.clone().add(new THREE.Vector3(0,-lower,0)));}}}
      const carried=held(id),job=activeJob(id);const pose=job?spec(job.action)?.animation.pose:'';const reaching=job?.status==='executing'&&!['wait','face','move','label'].includes(pose||'');
      const lowItem=carried.find(k=>transform(k).position[1]<.85);if(lowItem){const spine=rig.getObjectByName('Spine'),next=rig.getObjectByName('Spine1');if(spine&&next){root.current.updateWorldMatrix(true,true);const target=next.getWorldPosition(new THREE.Vector3());target.add(new THREE.Vector3(Math.sin(chef.yaw)*.10,-.025,Math.cos(chef.yaw)*.10));pointBone(spine,next,target);}}
      for(const side of ['Right','Left']){
        let item=carried.find(k=>profile(k)?.hands===2||body(k).relation.slot===side.toLowerCase());const workingSide=carried.some(k=>body(k).relation.slot==='right')&&!carried.some(k=>body(k).relation.slot==='left')?'Left':'Right';if(reaching&&side===workingSide&&job?.target!==item)item=undefined;
        if(!item&&(!reaching||side!==workingSide))continue;
        const upper=rig.getObjectByName(side+'Arm'),fore=rig.getObjectByName(side+'ForeArm'),hand=rig.getObjectByName(side+'Hand');
        if(!upper||!fore||!hand)continue;
        root.current.updateWorldMatrix(true,true);
        const a=upper.getWorldPosition(new THREE.Vector3()),b=fore.getWorldPosition(new THREE.Vector3()),c=hand.getWorldPosition(new THREE.Vector3());
        let goal:THREE.Vector3;
        if(item){const t=transform(item);goal=new THREE.Vector3(...t.position);if(profile(item)?.hands===2){const dx=side==='Right'?-.14:.14;goal.add(new THREE.Vector3(dx*Math.cos(t.yaw),.02,-dx*Math.sin(t.yaw)));}}
        else {const t=interactionPoint(job!);if(!t)continue;goal=new THREE.Vector3(...t);const contact=spec(job!.action)?.animation.contact||.65;const progress=Math.min(1,job!.elapsed/Math.max(.01,job!.total));const blend=progress<contact?Math.sin(progress/contact*Math.PI/2):1;goal=c.clone().lerp(goal,blend);if(pose==='wipe'||pose==='wash')goal.x+=Math.sin(job!.elapsed*8)*.055*blend;if(['on','off','adjust'].includes(pose||''))goal.z+=Math.sin(progress*Math.PI)*.025;}
        const length1=a.distanceTo(b),length2=b.distanceTo(c),direction=goal.clone().sub(a),distance=Math.max(.01,Math.min(direction.length(),length1+length2-.005));direction.normalize();goal=a.clone().addScaledVector(direction,distance);
        const along=(length1*length1-length2*length2+distance*distance)/(2*distance),bend=new THREE.Vector3(0,-1,0).addScaledVector(direction,direction.y).normalize();
        const elbow=a.clone().addScaledVector(direction,along).addScaledVector(bend,Math.sqrt(Math.max(0,length1*length1-along*along)));
        pointBone(upper,fore,elbow);pointBone(fore,hand,goal);
      }
    }
  });
  return <group ref={root}>
    <primitive object={rig} scale={scale} visible={!firstPerson}/>
    {active&&<mesh ref={marker} position={[0,.022,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.34,.365,32]}/><meshBasicMaterial color={'#f1cb82'} transparent opacity={.85} side={THREE.DoubleSide}/></mesh>}
  </group>
}
/** The two playable staff of the floor, dressed for their role (Vietnamese cast, see vnCast.ts). */
const kitchen=(role:string)=>/bếp|kho/i.test(role);
const CHEF_01:CastId=kitchen(FLOOR.starts[0]?.role||'')?'chef-nu':'quan-ly-nu';
const CHEF_02:CastId=kitchen(FLOOR.starts[1]?.role||'')?'chef-nam':/hội nghị|âm thanh|quản gia/i.test(FLOOR.starts[1]?.role||'')?'quan-ly-nam':'phuc-vu-nam';
export function Chefs(){const on=usePeople(s=>s.on);if(!on)return null;return <><ChefModel id="chef-01" asset={castUrl(CHEF_01)} scale={CAST[CHEF_01].scale}/><ChefModel id="chef-02" asset={castUrl(CHEF_02)} scale={CAST[CHEF_02].scale}/></>}

useGLTF.preload(castUrl(CHEF_01));
useGLTF.preload(castUrl(CHEF_02));
