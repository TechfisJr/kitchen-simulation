import {useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {plan} from '../data/layout';
import {useGame} from '../game/store';
import {REALISTIC} from '../data/themes';
export function GroundShadows(){
 const mesh=useMemo(()=>{
  // Realistic themes use normal-aware N8AO + Cycles baked GI lightmaps, so keep soft contact discs subtle.
  const peak=REALISTIC?.14:.26,mid=REALISTIC?.07:.13;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d')!,gradient=ctx.createRadialGradient(32,32,3,32,32,32);gradient.addColorStop(0,`rgba(20,14,8,${peak})`);gradient.addColorStop(.5,`rgba(20,14,8,${mid})`);gradient.addColorStop(1,'rgba(20,14,8,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const fixtures=plan.items.filter(i=>!['partition_wall','column_square','door_single','door_double','floor_drain','exhaust_hood','heating_lamp_ceiling'].includes(i.catalogKey));
  const geometry=new T.PlaneGeometry(1,1),material=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  const m=new T.InstancedMesh(geometry,material,fixtures.length+2),dummy=new T.Object3D();dummy.rotation.x=-Math.PI/2;
  fixtures.forEach((it,i)=>{dummy.position.set(it.x,.013,it.y);dummy.rotation.z=-it.rot*Math.PI/180;dummy.scale.set(it.w*1.35+.25,it.d*1.35+.25,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.userData.fixtures=fixtures.length;m.frustumCulled=false;m.raycast=()=>{};return m;
 },[]);
 const dummy=useMemo(()=>{const d=new T.Object3D();d.rotation.x=-Math.PI/2;d.scale.set(.65,.65,1);return d;},[]);
 const previous=useRef<number[]>([]);
 useFrame(()=>{const chefs=useGame.getState().chefs;if(chefs.every((c,i)=>previous.current[i*2]===c.position[0]&&previous.current[i*2+1]===c.position[1]))return;chefs.forEach((c,i)=>{previous.current[i*2]=c.position[0];previous.current[i*2+1]=c.position[1];dummy.position.set(c.position[0],.015,c.position[1]);dummy.updateMatrix();mesh.setMatrixAt(mesh.userData.fixtures+i,dummy.matrix);});mesh.instanceMatrix.needsUpdate=true;});
 return <primitive object={mesh}/>;
}
