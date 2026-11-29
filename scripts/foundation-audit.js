import * as T from '/node_modules/three/build/three.module.js';
import {plan} from '/src/data/layout.ts';
import {useContent,resolveObject} from '/src/content/store.ts';
import {useGame} from '/src/game/store.ts';
import * as E from '/src/interaction/engine.ts';
import * as N from '/src/game/navigation.ts';
export function spatial(){
 const scene=window.__kitchen.scene;scene.updateMatrixWorld(true);
 const rows=plan.items.map(it=>{const o=resolveObject(it.id),root=scene.getObjectByName(it.id);let box=null;
 if(root){const b=new T.Box3().setFromObject(root);box={min:b.min.toArray(),max:b.max.toArray(),size:b.getSize(new T.Vector3()).toArray()};}
 return {id:it.id,source:it,instance:o?.instance,properties:o?.properties,pose:E.transform(it.id),renderRoot:!!root,renderBox:box};});
 const rigs=[];scene.traverse(o=>{if(o.isSkinnedMesh){const b=new T.Box3().setFromObject(o);const p=n=>o.skeleton.bones.find(b=>b.name===n)?.getWorldPosition(new T.Vector3());rigs.push({name:o.name,size:b.getSize(new T.Vector3()).toArray(),min:b.min.toArray(),max:b.max.toArray(),shoulderJointDistance:p('LeftArm')?.distanceTo(p('RightArm')),bones:o.skeleton.bones.length,rootScale:o.parent?.scale.toArray()});}});
 return {camera:useGame.getState().camera,rows,rigs,navigation:N.navigationInfo,extras:useContent.getState().pack.instances.filter(i=>!plan.items.some(p=>p.id===i.id)),profileDimensionIssues:rows.filter(r=>{const p=E.profile(r.id);return p&&Math.abs(p.anchors.find(a=>a.id==='stand').position[2]-(Number(r.properties.depth)/2+.4))>.001}).map(r=>({id:r.id,depth:r.properties.depth,stand:E.profile(r.id).anchors.find(a=>a.id==='stand')}))};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function sample(kind,ms=6000){
 const k=window.__kitchen,g=useGame.getState(),s=E.useSimulation.getState(),savedStorage=Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('solavita.')).map(k=>[k,localStorage.getItem(k)]));
 const originalRender=k.renderer.render;let cpu=[],frames=[],updates=0,last=0,travel=[0,0],prev=[];
 const unsub=useGame.subscribe((a,b)=>{if(a.chefs!==b.chefs){updates++;a.chefs.forEach((c,i)=>{if(prev[i])travel[i]+=Math.hypot(c.position[0]-prev[i][0],c.position[1]-prev[i][1]);prev[i]=c.position.slice();});}});
 try{
  E.useSimulation.setState({jobs:[],reservations:{},paused:{}});useGame.setState({selected:null,chefs:g.chefs.map((c,i)=>({...c,position:i?(kind==='multi'?[10.8,2]:[10.4,5.4]):[7.3,1.75],path:[],carrying:null}))});
  useGame.getState().overview();useGame.getState().setQuality('low');
  if(kind==='navigate')useGame.getState().moveTo([18.9,8.25]);
  if(kind==='interact'){useGame.setState({chefs:g.chefs.map(c=>({...c,path:[]}))});E.request({action:'label',actor:g.activeChef,target:'k_upright_chiller'});}
  await wait(700);const camera=k.getCamera(),base=camera.position.clone();
  k.renderer.render=function(...args){const t=performance.now();const v=originalRender.apply(this,args);cpu.push(performance.now()-t);return v;};
  const start=performance.now();await new Promise(resolve=>{function step(t){if(last)frames.push(t-last);last=t;
   if(kind==='camera'){camera.position.copy(base).add(new T.Vector3(Math.sin((t-start)/1000)*2,0,0));camera.lookAt(10.7,0,9.3);}
   if(kind==='walk'||kind==='multi'){const cs=useGame.getState().chefs;useGame.setState({chefs:cs.map((c,i)=>{if(kind==='walk'&&i)return c;if(c.path.length)return c;const goal=c.position[0]<9?[10.3,1.75+i*.25]:[7.8,1.75+i*.25];const path=N.findPath(c.position,goal,cs.filter(x=>x.id!==c.id).map(x=>x.position));return {...c,path};})});}
   if(kind==='interact'&&!E.useSimulation.getState().jobs.some(j=>!E.terminal(j.status)))E.request({action:'label',actor:g.activeChef,target:'k_upright_chiller'});
   if(t-start<ms)requestAnimationFrame(step);else resolve();}requestAnimationFrame(step);});
  const stats=a=>{const b=a.slice().sort((x,y)=>x-y);return {mean:b.reduce((s,x)=>s+x,0)/b.length,p50:b[Math.floor(b.length*.5)],p95:b[Math.floor(b.length*.95)],p99:b[Math.floor(b.length*.99)],max:b.at(-1)};};
  const gl=k.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');return {kind,frames:frames.length,frameMs:stats(frames),fps:1000/stats(frames).mean,renderSubmissionMs:stats(cpu),gameStoreUpdates:updates,travel,render:{...k.renderer.info.render},memory:{...k.renderer.info.memory},heapMB:performance.memory?.usedJSHeapSize/1048576,viewport:[innerWidth,innerHeight],pixelRatio:k.renderer.getPixelRatio(),gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,gpuTimerAvailable:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),visibility:document.visibilityState};
 }finally{k.renderer.render=originalRender;unsub();useGame.setState(g);E.useSimulation.setState(s);E.syncWorld();for(const[key,value]of Object.entries(savedStorage))localStorage.setItem(key,value);}
}
export function circulation(){
 const g=useGame.getState();const cases=[{name:'open kitchen',a:[8,5.4],b:[10.4,5.4]},{name:'back kitchen',a:[7.3,1.75],b:[10.8,1.75]}];
 try{return cases.map(c=>{useGame.setState({activeChef:'chef-01',chefs:g.chefs.map((x,i)=>({...x,position:i?c.b:c.a,path:[],carrying:null}))});const valid=[N.isWalkable(...c.a),N.isWalkable(...c.b)];const p0=N.findPath(c.a,c.b),p1=N.findPath(c.b,c.a);useGame.setState({chefs:useGame.getState().chefs.map((x,i)=>({...x,path:i?p1:p0}))});let minimum=Infinity,stalled=0,last='',moves=0;
 for(let n=0;n<1200;n++){useGame.getState().tick(.05);const cs=useGame.getState().chefs;minimum=Math.min(minimum,Math.hypot(cs[0].position[0]-cs[1].position[0],cs[0].position[1]-cs[1].position[1]));const key=JSON.stringify(cs.map(x=>x.position));if(last===key)stalled++;else moves++;last=key;if(cs.every(x=>!x.path.length))break;}
 const cs=useGame.getState().chefs;return {...c,valid,planned:[p0.length,p1.length],minimumCenterDistance:minimum,stalledTicks:stalled,movingTicks:moves,end:cs.map(x=>({position:x.position,remaining:x.path.length})),passed:cs.every(x=>!x.path.length)};});}finally{useGame.setState(g);}
}
