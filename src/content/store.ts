import {addInteractionAssets} from '../interaction/content';
import {setContentObstacles,insidePlan} from '../game/navigation';
import {create} from 'zustand';
import {LAYOUT_SIGNATURE} from '../data/layout';
import {makeSeed} from './seed';
import {validateContent,validateAssets} from './validate';
import {entities,logEvent,setRuntimePolicy} from '../game/registry';
import {useGame} from '../game/store';
import type {ContentPack,ResolvedObject} from './schema';
export const STORAGE_KEY='solavita.content.v4:'+LAYOUT_SIGNATURE;
let initial=makeSeed(),startupErrors:string[]=[];
try{const saved=localStorage.getItem(STORAGE_KEY);if(saved){const parsed=JSON.parse(saved);startupErrors=validateContent(parsed);if(!startupErrors.length)initial=parsed;}}catch(e){startupErrors=['Không thể nạp cấu hình đã lưu: '+String(e)];}
initial=addInteractionAssets(initial);
interface ContentState {pack:ContentPack;revision:number;mode:'play'|'studio';hovered:string|null;component:string|null;panel:'context'|'inspect'|'knowledge'|'sop'|'preview'|'actions';errors:string[];busy:boolean;setMode:(mode:'play'|'studio')=>void;hover:(id:string|null)=>void;setComponent:(id:string|null)=>void;open:(panel:ContentState['panel'])=>void;save:(data:unknown)=>Promise<boolean>;reload:()=>Promise<boolean>}
let lastHover=0;
export const useContent=create<ContentState>((set,get)=>({pack:initial,revision:0,mode:'play',hovered:null,component:null,panel:'context',errors:startupErrors,busy:false,
 setMode:mode=>{useGame.getState().cancel();set({mode,hovered:null});},
 hover:hovered=>{if(get().hovered===hovered)return;set({hovered});if(hovered&&Date.now()-lastHover>3000){lastHover=Date.now();logEvent('object.hovered',useGame.getState().activeChef,hovered);}},
 setComponent:component=>set({component}),
 open:panel=>{set({panel});const g=useGame.getState();logEvent(panel==='inspect'?'object.inspected':panel==='sop'?'sop.viewed':panel==='knowledge'?'knowledge.viewed':'object.'+panel,g.activeChef,g.selected||undefined);},
 save:async data=>{
  set({busy:true});let errors=validateContent(data);if(!errors.length)errors=await validateAssets(data as ContentPack);
  if(!errors.length){for(const i of (data as ContentPack).instances.filter(i=>!i.sourcePlanId&&i.id!=='prop_tray')){if(!insidePlan(i.position[0],i.position[2]))errors.push(i.id+': Vị trí ngoài đa giác mặt bằng');const d=(data as ContentPack).definitions.find(d=>d.id===i.definitionId)!;const props={...d.properties,...i.overrides.properties};const r=Math.hypot(Number(props.width)*i.scale[0],Number(props.depth)*i.scale[2])/2;if(i.position[1]<1.8&&useGame.getState().chefs.some(c=>Math.hypot(c.position[0]-i.position[0],c.position[1]-i.position[2])<r+.22))errors.push(i.id+': Vật thể chồng lên nhân vật; chọn vị trí khác');}}
  if(errors.length){set({errors,busy:false});logEvent('validation.failed',useGame.getState().activeChef,undefined,{errors});return false;}
  const pack=data as ContentPack;
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(pack));}catch(e){errors=['Lưu thất bại (dung lượng hoặc quyền trình duyệt): '+String(e)];set({errors,busy:false});logEvent('validation.failed',useGame.getState().activeChef,undefined,{errors});return false;}
  for(const d of pack.definitions){const prev=get().pack.definitions.find(x=>x.id===d.id);for(const capability of d.capabilities)if(!prev?.capabilities.includes(capability))logEvent('capability.assigned',useGame.getState().activeChef,d.id,{capability});for(const action of d.actionIds)if(!prev?.actionIds.includes(action))logEvent('action.associated',useGame.getState().activeChef,d.id,{action});}
  set({pack:structuredClone(pack),revision:get().revision+1,errors:[],busy:false});logEvent('configuration.updated',useGame.getState().activeChef,undefined,{definitions:pack.definitions.length,instances:pack.instances.length});return true;
 },
 reload:async()=>{try{const saved=localStorage.getItem(STORAGE_KEY);return saved?await get().save(JSON.parse(saved)):false;}catch(e){set({errors:['Nạp lại thất bại: '+String(e)]});return false;}}
}));
let runtimeResolver:((id:string)=>{position:[number,number,number];states:Record<string,import('./schema').Value>}|null)|null=null;
export function setRuntimeResolver(resolver:typeof runtimeResolver){runtimeResolver=resolver;}
export function resolveObject(id:string|null,pack=useContent.getState().pack):ResolvedObject|null{
 const instance=pack.instances.find(i=>i.id===id);if(!instance)return null;const definition=pack.definitions.find(d=>d.id===instance.definitionId);if(!definition)return null;
 const states:ResolvedObject['states']={};for(const[k,s]of Object.entries(definition.stateSchema))if(s.source!=='planned')states[k]=s.default;
 const legacy=entities.get(instance.id);if(legacy&&'open'in definition.stateSchema)states.open=!!legacy.state.open;
 if(instance.id==='prop_tray')states.heldBy=useGame.getState().tray.heldBy;
 const runtime=runtimeResolver?.(instance.id);if(runtime)Object.assign(states,runtime.states);
 return {instance,definition,name:instance.overrides.name||definition.name,description:instance.overrides.description||definition.description,properties:{...definition.properties,...instance.overrides.properties},states};
}
export function objectPosition(id:string):[number,number,number]{const runtime=runtimeResolver?.(id);if(runtime)return runtime.position;if(id==='prop_tray'){const g=useGame.getState(),holder=g.chefs.find(c=>c.id===g.tray.heldBy);return holder?[holder.position[0],1.1,holder.position[1]]:g.tray.position;}return resolveObject(id)?.instance.position||[0,0,0];}
export function applicableSops(object:ResolvedObject){return useContent.getState().pack.sops.filter(s=>object.definition.sopIds.includes(s.id)||s.definitionIds.includes(object.definition.id)||s.capabilityIds.some(c=>object.definition.capabilities.includes(c)));}

let managedGeometry=new Set<string>();
export function setManagedGeometry(ids:string[]){managedGeometry=new Set(ids);syncContentGeometry(useContent.getState().pack);}
function syncContentGeometry(pack:ContentPack){setContentObstacles(pack.instances.filter(i=>!i.sourcePlanId&&i.id!=='prop_tray'&&!managedGeometry.has(i.id)&&i.position[1]<1.8).map(i=>{const d=pack.definitions.find(d=>d.id===i.definitionId)!,p={...d.properties,...i.overrides.properties};return {id:i.id,x:i.position[0],y:i.position[2],w:Number(p.width)*i.scale[0],d:Number(p.depth)*i.scale[2],a:-i.rotation[1],h:i.position[1]+Number(p.height)*i.scale[1]};}));}
syncContentGeometry(initial);
useContent.subscribe((state,previous)=>{if(state.pack!==previous.pack)syncContentGeometry(state.pack);});

setRuntimePolicy((kind,id)=>{const state=useContent.getState();if(state.mode!=='play')return false;const o=resolveObject(id);if(!o)return false;return o.definition.actionIds.some(id=>{const a=state.pack.actions.find(a=>a.id===id);return a?.status==='implemented'&&a.processor===(kind==='carry'?'tray.grab':kind)&&a.targetCapabilities.every(c=>o.definition.capabilities.includes(c));});});
