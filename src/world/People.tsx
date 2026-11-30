import {useMemo,useRef,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import {useGLTF} from '@react-three/drei';
import * as T from 'three';
import {getWorld} from '../service/sim';

const URL='/assets/characters/solavita/people-kit.glb',MAX=140;
const SKIN=['#edc8aa','#dba77d','#c28c66','#986648','#e5b997'];
const HAIR=['#312620','#4e3628','#262323','#a5a199','#674d38'];
const CLOTH=['#a65648','#496e77','#c2a368','#58665b','#756380','#bdaca0'];
function hash(id:string){let n=0;for(let i=0;i<id.length;i++)n=(n*31+id.charCodeAt(i))>>>0;return n;}

/** Blender-authored joint-local meshes; shared GPU batches, no per-guest React tree. */
export function People(){
 const {scene}=useGLTF(URL);
 const batches=useMemo(()=>{
  scene.updateMatrixWorld(true);
  const out:Record<string,T.InstancedMesh>={};
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.72});
  scene.traverse(o=>{if(!(o instanceof T.Mesh))return;
   const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);
   const mesh=new T.InstancedMesh(geometry,material,MAX*2);
   mesh.name='people:'+o.name;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.castShadow=true;mesh.frustumCulled=false;mesh.raycast=()=>{};out[o.name]=mesh;
  });return out;
 },[scene]);
 useEffect(()=>()=>{for(const m of Object.values(batches)){m.geometry.dispose();m.dispose();}(Object.values(batches)[0]?.material as T.Material)?.dispose();},[batches]);
 const cache=useRef(new Map<string,{x:number;z:number;yaw:number;sit:number;tone:number}>());
 const scratch=useMemo(()=>({root:new T.Matrix4(),joint:new T.Object3D(),matrix:new T.Matrix4(),hip:new T.Matrix4(),knee:new T.Matrix4(),shoulder:new T.Matrix4(),elbow:new T.Matrix4(),color:new T.Color()}),[]);
 useFrame(({clock},dt)=>{
  for(const m of Object.values(batches))m.count=0;
  const w=getWorld();if(!w)return;
  const {root,joint,matrix,hip,knee,shoulder,elbow,color}=scratch;
  const compose=(parent:T.Matrix4,x:number,y:number,z:number,rx:number,out:T.Matrix4)=>{
   joint.position.set(x,y,z);joint.rotation.set(rx,0,0);joint.scale.setScalar(1);joint.updateMatrix();return out.multiplyMatrices(parent,joint.matrix);
  };
  const put=(name:string,parent:T.Matrix4,x=0,y=0,z=0,rx=0,tint='#ffffff')=>{
   const m=batches[name];if(!m||m.count>=MAX*2)return;
   compose(parent,x,y,z,rx,matrix);
   m.setMatrixAt(m.count,matrix);m.setColorAt(m.count,color.set(tint));m.count++;
  };
  let count=0;
  for(const a of w.agents){
   if((a.kind==='chef'||a.kind==='guest')||a.gone||count++>=MAX)continue;
   let s=cache.current.get(a.id);if(!s){s={x:a.pos[0],z:a.pos[1],yaw:a.yaw,sit:Number(a.seated),tone:hash(a.id)};cache.current.set(a.id,s);}
   const k=1-Math.exp(-18*Math.min(dt,.05));s.x+=(a.pos[0]-s.x)*k;s.z+=(a.pos[1]-s.z)*k;
   s.yaw+=(T.MathUtils.euclideanModulo(a.yaw-s.yaw+Math.PI,Math.PI*2)-Math.PI)*k;s.sit+=(Number(a.seated)-s.sit)*Math.min(1,dt*6);
   const tone=s.tone,guest=false,female=tone%2===0,skin=SKIN[tone%SKIN.length],hair=HAIR[Math.floor(tone/3)%HAIR.length];
   const cloth=guest?CLOTH[tone%CLOTH.length]:a.kind==='server'?'#29463e':'#6f8d97';
   const scale=guest?.96+(tone%5)*.015:1,seat=s.sit;
   joint.position.set(s.x,-seat*.43,s.z);joint.rotation.set(0,s.yaw,0);joint.scale.setScalar(scale);joint.updateMatrix();root.copy(joint.matrix);
   const moving=Math.min(1,a.speed/1.2)*(1-seat),phase=a.gait*5.2,swing=Math.sin(phase)*moving*.48;
   put('body_'+(guest?(female?'blouse':'shirt'):a.kind),root,0,.91,0,0,guest?cloth:'#ffffff');
   put(female?'head_female':'head_male',root,0,1.59,0,Math.sin(clock.elapsedTime*.8+tone)*.018,skin);
   put('hair_'+(female?(tone%3?'bob':'bun'):'short'),root,0,1.59,0,Math.sin(clock.elapsedTime*.8+tone)*.018,hair);
   const carrying=!!a.carry&&a.carry!=='tool',group=a.group?w.groups.find(g=>g.id===a.group):undefined;
   const eating=seat>.9&&(group?.state==='eating'||group?.state==='dessert');
   const gesture=Math.sin(clock.elapsedTime*1.5+(tone%13));
   for(const sign of [-1,1]){
    const thighAngle=-seat*Math.PI/2+sign*swing;
    compose(root,sign*.083,.91,0,thighAngle,hip);put('thigh',hip,0,0,0,0,'#303b40');
    compose(hip,0,-.42,0,seat*Math.PI/2+Math.max(0,-Math.sin(phase)*sign)*moving*.45,knee);put('shin',knee,0,0,0,0,'#303b40');
    put('shoe',knee,0,-.40,0,-thighAngle-seat*Math.PI/2,guest?'#554d44':'#272c2d');
    const upper=carrying?-.30:seat>.5?-.25-(eating&&sign===-1?(gesture+1)*.16:0):-sign*swing*.65;
    const bend=carrying?-1.24:seat>.5?-(eating&&sign===-1?1.25+(gesture+1)*.35:.85):-.10;
    compose(root,sign*.205,1.36,0,upper,shoulder);put('upperarm',shoulder,0,0,0,0,cloth);
    compose(shoulder,0,-.28,0,bend,elbow);put('forearm',elbow,0,0,0,0,skin);put('hand',elbow,0,-.23,0,0,skin);
   }
  }
  // Bound the pose cache during long shifts with many successive parties.
  if(cache.current.size>w.agents.length+16){const live=new Set(w.agents.filter(a=>!a.gone).map(a=>a.id));for(const id of cache.current.keys())if(!live.has(id))cache.current.delete(id);}
  for(const m of Object.values(batches)){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 });
 return <group name="SOLAVITA customers and service team">{Object.values(batches).map(m=><primitive key={m.uuid} object={m}/>)}</group>;
}
useGLTF.preload(URL);
