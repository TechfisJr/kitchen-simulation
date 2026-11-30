import * as T from 'three';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';

/** Keep the relaxed upper body, but plant the legs in their bind pose.
 * Averaging opposite walking frames leaves BOTH knees bent and hips too low.
 * Imported node transforms may themselves be a walking frame, so use inverse
 * bind matrices rather than assuming the imported transforms are the rest pose.
 */
export function standingClip(scene:T.Object3D,walk:T.AnimationClip){
 const rest=clone(scene);
 rest.updateMatrixWorld(true);
 const bindWorld=new Map<T.Bone,T.Matrix4>();
 rest.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.bones.forEach((bone,i)=>bindWorld.set(bone,o.skeleton.boneInverses[i].clone().invert()));});
 for(const [bone,world] of bindWorld){
  const parent=bone.parent;
  const parentWorld=parent?(bindWorld.get(parent as T.Bone)||parent.matrixWorld):new T.Matrix4();
  new T.Matrix4().copy(parentWorld).invert().multiply(world).decompose(bone.position,bone.quaternion,bone.scale);
 }
 const tracks=walk.tracks.map(track=>{
  const binding=T.PropertyBinding.parseTrackName(track.name);
  const bone=rest.getObjectByName(binding.nodeName);
  const planted=bone&&/^(Hips|Left(?:UpLeg|Leg|Foot|Toe.*)|Right(?:UpLeg|Leg|Foot|Toe.*))$/.test(bone.name);
  let values:number[];
  if(planted&&binding.propertyName==='quaternion')values=bone.quaternion.toArray();
  else if(planted&&binding.propertyName==='position')values=bone.position.toArray();
  else if(planted&&binding.propertyName==='scale')values=bone.scale.toArray();
  else {
   const f=track.InterpolantFactoryMethodLinear(),a=Array.from(f.evaluate(0) as ArrayLike<number>),b=Array.from(f.evaluate(walk.duration*.5) as ArrayLike<number>);
   values=track.ValueTypeName==='quaternion'?new T.Quaternion().fromArray(a).slerp(new T.Quaternion().fromArray(b),.5).toArray():a.map((v,i)=>(v+b[i])*.5);
  }
  const result=track.clone();result.times=new Float32Array([0,2]);result.values=new Float32Array([...values,...values]);return result;
 });
 return new T.AnimationClip('idle',2,tracks);
}
