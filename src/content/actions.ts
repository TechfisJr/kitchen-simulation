import {request,availability,held} from '../interaction/engine';
import {useGame} from '../game/store';
import {logEvent,entities} from '../game/registry';
import {approachCandidates} from '../game/navigation';
import {useContent,resolveObject,objectPosition,applicableSops} from './store';
import type {ActionDefinition,ResolvedObject} from './schema';
export function actionAvailability(a:ActionDefinition,o:ResolvedObject):string|null{
 if(['open','close','approach','tray.grab','tray.place'].includes(a.processor||'')){const id=a.processor==='approach'?'move':a.processor==='tray.grab'?'grab':a.processor==='tray.place'?'place':a.processor!;return availability(id,o.instance.id,id==='place'?held(useGame.getState().activeChef)[0]:undefined);}
 if(a.status!=='implemented'||!a.processor)return 'Dự kiến · chưa có processor';
 if(a.targetCapabilities.some(c=>!o.definition.capabilities.includes(c)))return 'Thiếu capability';
 if(a.actorCapabilities.some(c=>!['inspect','navigate'].includes(c)))return 'Nhân vật thiếu capability';
 if(a.tools.length)return 'Chưa có công cụ được xác nhận';
 if(useContent.getState().mode==='studio'&&!['inspect','knowledge','sop','preview','locate','actions'].includes(a.processor))return 'Chuyển sang Play để thao tác';
 if(a.processor==='knowledge'&&!o.definition.knowledgeIds.length)return 'Chưa có kiến thức liên kết';
 if(a.processor==='sop'&&!applicableSops(o).length)return 'Chưa có SOP liên kết';
 if(a.processor==='open'&&o.states.open)return 'Cửa đã mở';
 if(a.processor==='close'&&!o.states.open)return 'Cửa đã đóng';
 const g=useGame.getState(),chef=g.chefs.find(c=>c.id===g.activeChef)!;
 if(a.processor==='tray.grab'&&g.tray.heldBy)return 'Khay đang được giữ';
 if(a.processor==='tray.place'&&!chef.carrying)return 'Cần cầm khay trước';
 return null;
}
export function executeAction(actionId:string,objectId:string){
 const o=resolveObject(objectId),a=useContent.getState().pack.actions.find(x=>x.id===actionId);
 if(!o||!a||!o.definition.actionIds.includes(actionId))return false;
 const reason=actionAvailability(a,o);if(reason){useGame.setState({message:reason});return false;}
 const g=useGame.getState();if(['open','close','approach','tray.grab','tray.place'].includes(a.processor||'')){const action=a.processor==='approach'?'move':a.processor==='tray.grab'?'grab':a.processor==='tray.place'?'place':a.processor!;return !!request({action,actor:g.activeChef,target:objectId,secondary:action==='place'?held(g.activeChef)[0]:undefined});}g.select(objectId);logEvent('action.requested',g.activeChef,objectId,{actionId,processor:a.processor});for(const event of a.events)logEvent(event,g.activeChef,objectId,{actionId});
 switch(a.processor){
  case 'inspect':case 'knowledge':case 'sop':case 'preview':case 'actions':useContent.getState().open(a.processor);break;
  case 'locate':{const p=objectPosition(objectId);g.focusAt([p[0],p[2]]);break;}
  case 'approach':{if(entities.has(objectId))g.approach();else{const p=objectPosition(objectId);const points=approachCandidates({id:objectId,catalogKey:o.definition.id,name:o.name,x:p[0],y:p[2],rot:-o.instance.rotation[1]*180/Math.PI,w:Number(o.properties.width)*o.instance.scale[0],d:Number(o.properties.depth)*o.instance.scale[2],h:Number(o.properties.height)*o.instance.scale[1],fixed:true,mep:{}});if(!points.some(point=>g.moveTo(point)))useGame.setState({message:'Không có vị trí tiếp cận an toàn.'});}break;}
  case 'open':case 'close':g.toggleOpen();break;
  case 'tray.grab':case 'tray.place':g.toggleCarry();break;
  default:return false;
 }return true;
}
