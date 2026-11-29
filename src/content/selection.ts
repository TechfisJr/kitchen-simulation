import type {Object3D} from 'three';
import {useGame} from '../game/store';
import {resolveObject,useContent,objectPosition} from './store';
export function resolveHit(object:Object3D,faceIndex?:number|null){
 let p:Object3D|null=object,component:string|null=null,id:string|null=null;
 while(p){if(!p.visible)return null;if(!component&&p.userData.componentId)component=p.userData.componentId; if(!component&&['handle','lid','blade'].includes(p.name))component=p.name;
  if(!id&&p.userData.pickRanges)id=p.userData.pickRanges.find((r:{end:number})=>(faceIndex??0)<r.end)?.id||null;
  if(!id&&p.userData.entityId)id=p.userData.entityId;
  if(!id&&p.name&&resolveObject(p.name))id=p.name;p=p.parent;
 }return id&&resolveObject(id)?{id,component:component||'body'}:null;
}
export function selectionAllowed(id:string){
 const o=resolveObject(id);if(!o?.definition.capabilities.includes('selectable'))return false;
 const g=useGame.getState();if(g.camera==='isometric'||g.camera==='top'||useContent.getState().mode==='studio')return true;
 const p=objectPosition(id),c=g.chefs.find(x=>x.id===g.activeChef)!;const dx=Math.max(0,Math.abs(p[0]-c.position[0])-Number(o.properties.width)/2),dz=Math.max(0,Math.abs(p[2]-c.position[1])-Number(o.properties.depth)/2);return Math.hypot(dx,dz)<=4;
}
export function selectObject(id:string|null,component:string|null='body'){
 if(id&&!selectionAllowed(id)){useGame.setState({message:'tiếp cận trong phạm vi 4 m để chọn.'});return;}
 useContent.getState().setComponent(component);useContent.getState().open('context');useGame.getState().select(id);if(id)useGame.setState({message:resolveObject(id)?.name||id});
}

export function isObjectVisible(object:Object3D){let o:Object3D|null=object;while(o){if(!o.visible)return false;o=o.parent;}return true;}
