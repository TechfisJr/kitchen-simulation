import {standingClip} from './standingClip';
import {usePeople} from './peopleToggle';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {getWorld} from '../service/sim';
import {GUESTS,CAST,castUrl,inPlace,clipSpeed,softHair,type CastId} from './vnCast';

const VARIANTS=['guest','server','steward'] as const;
type Role=typeof VARIANTS[number];
// Vietnamese cast (vnCast.ts): servers in white shirts or the manager's suit, guests from the guest pool.
const SERVERS:CastId[]=['phuc-vu-nam','quan-ly-nu','phuc-vu-nam'];
const MODELS:CastId[]=[...new Set<CastId>([...SERVERS,...GUESTS,'chef-nam'])];
const staffVariant=(id:string,role:Role):CastId=>{const n=Math.max(1,Number(id.split('-').pop())||1)-1;return role==='server'?SERVERS[n%SERVERS.length]:role==='steward'?'phuc-vu-nam':GUESTS[hash(id)%GUESTS.length];};
const url=(variant:CastId,lod:string)=>castUrl(variant,lod==='far');
function hash(id:string){let n=0;for(let i=0;i<id.length;i++)n=(n*31+id.charCodeAt(i))>>>0;return n;}

/** The same textured humanoid asset family as the original chefs, with distance LOD. */
function Guest({id,role}:{id:string;role:Role}){
 const tone=hash(id),variant=staffVariant(id,role);
 const near=useGLTF(url(variant,'near')),far=useGLTF(url(variant,'far'));
 const model=useMemo(()=>{
  inPlace(near);const walkSpeed=clipSpeed(near.animations,'walk',1.1)*CAST[variant].scale;
  const rig=clone(near.scene),mixer=new T.AnimationMixer(rig);softHair(rig);
  const farMeshes:T.Mesh[]=[];far.scene.traverse(o=>{if(o instanceof T.Mesh)farMeshes.push(o);});
  const meshes:{mesh:T.Mesh;near:T.BufferGeometry;far:T.BufferGeometry}[]=[];
  rig.traverse(o=>{if(o instanceof T.Mesh){o.raycast=()=>{};o.castShadow=!o.userData.fringe;o.receiveShadow=true;
   // Identical exported joint order and bind matrices are verified by the asset checks.
   meshes.push({mesh:o,near:o.geometry,far:farMeshes.find(m=>m.name===o.name)?.geometry||o.geometry});
   o.frustumCulled=false;
  }});
  const walk=near.animations.find(a=>a.name==='walk')!;
  const idleClip=near.animations.find(a=>a.name==='idle');
  const idle=mixer.clipAction(idleClip||standingClip(near.scene,walk)),walking=mixer.clipAction(walk);
  const sitClip=near.animations.find(a=>a.name==='sit_table'),sitting=sitClip?mixer.clipAction(sitClip):null;
  idle.play();mixer.update(0);rig.updateMatrixWorld(true);
  const hip=rig.getObjectByName('Hips')!,hipHeight=hip.getWorldPosition(new T.Vector3()).y;
  const legs=['Left','Right'].map(side=>({upper:rig.getObjectByName(side+'UpLeg')!,lower:rig.getObjectByName(side+'Leg')!,end:rig.getObjectByName(side+'Foot')!}));
  const arms=['Left','Right'].map(side=>({upper:rig.getObjectByName(side+'Arm')!,lower:rig.getObjectByName(side+'ForeArm')!,end:rig.getObjectByName(side+'Hand')!}));
  const poseBones:T.Bone[]=[];rig.traverse(o=>{if(o instanceof T.Bone)poseBones.push(o);});
  const animationPose=poseBones.map(b=>b.quaternion.clone());
  return {rig,mixer,meshes,idle,walking,sitting,hipHeight,legs,arms,poseBones,animationPose,walkSpeed};
 },[near,far]);
 const root=useRef<T.Group>(null),state=useRef({ready:false,sit:0,carry:0,elapsed:0,mode:'',far:false});
 const scratch=useMemo(()=>({origin:new T.Vector3(),current:new T.Vector3(),desired:new T.Vector3(),world:new T.Quaternion(),parent:new T.Quaternion(),rotation:new T.Quaternion(),a:new T.Vector3(),b:new T.Vector3(),c:new T.Vector3(),goal:new T.Vector3(),knee:new T.Vector3(),direction:new T.Vector3(),bend:new T.Vector3()}),[]);
 useEffect(()=>()=>{model.mixer.stopAllAction();model.mixer.uncacheRoot(model.rig);model.rig.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});},[model]);
 useFrame(({camera,clock},dt)=>{
  const w=getWorld(),a=w?.agents.find(a=>a.id===id),r=root.current;if(!r)return;
  r.visible=!!a&&!a.gone;if(!a||a.gone)return;
  const s=state.current;s.sit=T.MathUtils.damp(s.sit,Number(a.seated),12,dt);
  const clipSit=!!model.sitting;
  r.position.set(a.pos[0],clipSit?0:s.sit*(.48-model.hipHeight),a.pos[1]);
  if(!s.ready){r.rotation.y=a.yaw;s.ready=true;}else r.rotation.y+=(T.MathUtils.euclideanModulo(a.yaw-r.rotation.y+Math.PI,Math.PI*2)-Math.PI)*(1-Math.exp(-14*dt));
  const distance=camera.position.distanceTo(r.position),farLOD=distance>(s.far?7:9);
  if(s.far!==farLOD){s.far=farLOD;for(const entry of model.meshes){entry.mesh.geometry=farLOD?entry.far:entry.near;entry.mesh.castShadow=!farLOD&&!entry.mesh.userData.fringe;}}
  s.elapsed+=Math.min(dt,.1);if(s.elapsed<(farLOD?1/12:1/30))return;
  const elapsed=s.elapsed;s.elapsed=0;const moving=!a.seated&&a.speed>.07;
  const mode=clipSit&&a.seated?'sit':moving?'walk':'idle';
  // Walk cycle at the agent's real pace: the planted foot stays on the floor.
  if(mode==='walk')model.walking.timeScale=T.MathUtils.clamp(a.speed/model.walkSpeed,.55,1.6);
  if(s.mode!==mode){const by={walk:model.walking,idle:model.idle,sit:model.sitting};by[s.mode as 'walk']?.fadeOut(.3);by[mode]!.reset().fadeIn(s.mode?.3:0).play();s.mode=mode;}
  model.walking.timeScale=T.MathUtils.clamp(a.speed/1.45,.35,1.5);
  // Restore unmodified animation before mixing: constant idle tracks may skip
  // writes, otherwise last frame's IK can remain after putting an object down.
  model.poseBones.forEach((b,i)=>b.quaternion.copy(model.animationPose[i]));
  model.mixer.update(elapsed);
  model.poseBones.forEach((b,i)=>model.animationPose[i].copy(b.quaternion));
  const carrying=a.kind!=='guest'&&!!a.carry;
  s.carry=T.MathUtils.damp(s.carry,Number(carrying),10,elapsed);
  if((clipSit||s.sit<.01)&&s.carry<.001)return;
  r.updateWorldMatrix(true,true);
  const v=scratch;
  const aim=(bone:T.Object3D,child:T.Object3D,target:T.Vector3)=>{
   bone.getWorldPosition(v.origin);child.getWorldPosition(v.current).sub(v.origin).normalize();v.desired.copy(target).sub(v.origin).normalize();
   bone.getWorldQuaternion(v.world);v.rotation.setFromUnitVectors(v.current,v.desired);v.world.premultiply(v.rotation);
   bone.parent!.getWorldQuaternion(v.parent).invert();bone.quaternion.copy(v.parent.multiply(v.world));bone.updateWorldMatrix(false,true);
  };
  const fx=Math.sin(r.rotation.y),fz=Math.cos(r.rotation.y);
  if(!clipSit&&s.sit>=.01)for(const limb of model.legs){
   limb.upper.getWorldPosition(v.a);limb.lower.getWorldPosition(v.b);limb.end.getWorldPosition(v.c);
   const upper=v.a.distanceTo(v.b),lower=v.b.distanceTo(v.c);
   v.knee.copy(v.a).addScaledVector(v.direction.set(fx,0,fz),upper);v.goal.copy(v.b).lerp(v.knee,s.sit);aim(limb.upper,limb.lower,v.goal);
   v.goal.copy(v.knee);v.goal.y-=lower;aim(limb.lower,limb.end,v.goal);
  }
  const group=w?.groups.find(g=>g.id===a.group),eating=group?.state==='eating'||group?.state==='dessert';
  for(let i=0;i<model.arms.length;i++){
   const limb=model.arms[i];limb.upper.getWorldPosition(v.a);limb.lower.getWorldPosition(v.b);limb.end.getWorldPosition(v.c);
   const l1=v.a.distanceTo(v.b),l2=v.b.distanceTo(v.c),gesture=eating&&i===1?(Math.sin(clock.elapsedTime*1.4+tone)+1)*.5:0;
   const side=i===0?.18:-.18;
   v.goal.set(r.position.x+Math.cos(r.rotation.y)*side+fx*(.32-.17*gesture),s.carry>.001?1.02:.78+gesture*.20,r.position.z-Math.sin(r.rotation.y)*side+fz*(.32-.17*gesture));
   v.goal.lerpVectors(v.c,v.goal,Math.max(s.carry,s.sit));v.direction.copy(v.goal).sub(v.a);const distance=Math.max(.01,Math.min(v.direction.length(),l1+l2-.005));v.direction.normalize();v.goal.copy(v.a).addScaledVector(v.direction,distance);
   const along=(l1*l1-l2*l2+distance*distance)/(2*distance);v.bend.set(0,-1,0).addScaledVector(v.direction,v.direction.y).normalize();
   v.knee.copy(v.a).addScaledVector(v.direction,along).addScaledVector(v.bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
   aim(limb.upper,limb.lower,v.knee);aim(limb.lower,limb.end,v.goal);
  }
 });
 return <group ref={root} name={role+':'+id}><primitive object={model.rig} scale={CAST[variant].scale}/></group>;
}

export function GuestCharacters(){
 const [actors,setActors]=useState<{id:string;role:Role}[]>([]),last=useRef(''),on=usePeople(s=>s.on);
 useFrame(()=>{const next=getWorld()?.agents.filter(a=>a.kind!=='chef'&&!a.gone).slice(0,150).map(a=>({id:a.id,role:a.kind as Role}))||[];const key=next.map(a=>a.id+':'+a.role).join('|');if(key!==last.current){last.current=key;setActors(next);}});
 return on?<group name="Restaurant characters">{actors.map(a=><Guest key={a.id} id={a.id} role={a.role}/>)}</group>:null;
}
for(const variant of MODELS)for(const lod of ['near','far'])useGLTF.preload(url(variant,lod));
