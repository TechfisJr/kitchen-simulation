import {makeSeed} from '/src/content/seed.ts';
import {validateContent,validateAssets} from '/src/content/validate.ts';
import {useContent,resolveObject,STORAGE_KEY,applicableSops} from '/src/content/store.ts';
import {useGame} from '/src/game/store.ts';
import {resolveHit,selectObject,selectionAllowed} from '/src/content/selection.ts';
import {executeAction,actionAvailability} from '/src/content/actions.ts';
import {eventLog} from '/src/game/registry.ts';
import * as T from 'three';
export async function checkPhase2(){
 const results=[],check=(name,pass,detail)=>{results.push({name,pass:!!pass,...(detail?{detail}:{})});if(!pass)throw Error(name+': '+JSON.stringify(detail));};
 const seed=makeSeed(),original=useContent.getState().pack,originalGame=useGame.getState();
 const invalid=(name,mutate,needle)=>{const p=structuredClone(seed);mutate(p);const errors=validateContent(p);check(name,errors.some(e=>e.includes(needle)),errors);};
 try{
 check('Seed schema valid',validateContent(seed).length===0,validateContent(seed));
 check('All GLB assets parse',!(await validateAssets(seed)).length);
 for(const id of ['k_counter_freezer','k_induction_4','k_neutral_1','demo_knife','demo_container']){const o=resolveObject(id,seed);check('Representative object '+id,!!o&&o.definition.capabilities.includes('inspectable'));}
 check('Source instances have stable unique identities',new Set(seed.instances.map(i=>i.id)).size===seed.instances.length);
 invalid('Duplicate ID rejected',p=>p.definitions.push(p.definitions[0]),'Trùng ID');
 invalid('Missing definition rejected',p=>p.instances[0].definitionId='absent','Definition không tồn tại');
 invalid('Missing capability rejected',p=>p.definitions[0].capabilities.push('absent'),'Không tìm thấy');
 invalid('Missing SOP rejected',p=>p.definitions[0].sopIds.push('absent'),'Không tìm thấy');
 invalid('Missing action rejected',p=>p.definitions[0].actionIds.push('absent'),'Không tìm thấy');
 invalid('Missing required anchor rejected',p=>p.definitions.find(d=>d.id==='counter_freezer_1door').anchors=[],'thiếu anchor');
 invalid('Unsupported processor rejected',p=>p.actions[0].processor='absent','Processor chưa');
 invalid('Authoritative plan transform protected',p=>p.instances[0].position[0]+=1,'mặt bằng nguồn');
 invalid('Fake runtime state rejected',p=>p.definitions[0].stateSchema.temperature={type:'number',default:4,source:'runtime',description:'Fake'},'Chưa có processor');
 invalid('Unsafe media URL rejected',p=>p.sops[0].media[0].url='javascript:alert(1)','Media không hợp lệ');
 const missing=structuredClone(seed);missing.definitions.find(d=>d.id==='prep_knife').asset.uri='/assets/objects/not-present.glb';check('Missing asset detected',(await validateAssets(missing)).some(e=>e.includes('not-present')));
 useGame.getState().setCamera('isometric');selectObject('demo_knife');check('Generic selection uses stable ID',useGame.getState().selected==='demo_knife');
 check('Planned action cannot execute',executeAction('cut','demo_knife')===false);
 const inspect=seed.actions.find(a=>a.id==='inspect');check('Implemented inspect available',!actionAvailability(inspect,resolveObject('demo_knife',seed)));
 check('Inspect processor opens reusable inspector',executeAction('inspect','demo_knife')&&useContent.getState().panel==='inspect');
 check('Reusable SOP applies to multiple categories',applicableSops(resolveObject('demo_knife')).length>0&&applicableSops(resolveObject('k_counter_freezer')).length>0);
 const parent=new T.Group();parent.name='k_counter_freezer';const door=new T.Group();door.userData.componentId='door';const handle=new T.Mesh();handle.userData.componentId='handle';parent.add(door);door.add(handle);const hit=resolveHit(handle);check('Nested handle resolves parent and subcomponent',hit?.id==='k_counter_freezer'&&hit.component==='handle');
 const merged=new T.Mesh();merged.userData.pickRanges=[{end:10,id:'demo_knife'},{end:20,id:'demo_container'}];check('Batched face resolves correct instance',resolveHit(merged,12)?.id==='demo_container');
 useGame.getState().setCamera('first');check('Immersive selection distance enforced',!selectionAllowed('tb_se_5'));useGame.getState().setCamera('isometric');
 const extra=structuredClone(seed),base=structuredClone(extra.definitions.find(d=>d.id==='ingredient_container'));base.id='extension-container';base.name='Hộp kiểm chứng mở rộng';base.description='Tạo hoàn toàn bằng cấu hình, dùng GLB và các hệ thống có sẵn.';extra.definitions.push(base);extra.instances.push({id:'extension-container-01',definitionId:base.id,position:[7.315,.86,6.22],rotation:[0,0,0],scale:[1,1,1],zone:'Bếp mở',overrides:{}});
 check('Extension pack schema valid',validateContent(extra).length===0,validateContent(extra));
 useContent.setState({pack:seed});check('Save new configured GLB instance',await useContent.getState().save(extra));
 selectObject('extension-container-01');check('New object selects without custom UI',useGame.getState().selected==='extension-container-01');
 check('New object uses inspector processor',executeAction('inspect','extension-container-01'));
 check('New object reuses existing SOP',applicableSops(resolveObject('extension-container-01')).some(s=>s.id==='inspect-safe'));
 check('Persistence contains definition and instance',JSON.parse(localStorage.getItem(STORAGE_KEY)).instances.some(i=>i.id==='extension-container-01'));
 check('Reload preserves new object',await useContent.getState().reload()&&!!resolveObject('extension-container-01'));
 check('Structured events have IDs timestamps and actors',eventLog.length>0&&eventLog.every(e=>e.id&&e.time&&e.actor&&e.kind));
 check('Event stream includes Phase 2 changes',['object.selected','object.inspected','configuration.updated','capability.assigned','action.associated'].every(kind=>eventLog.some(e=>e.kind===kind)));
 return {results,counts:{definitions:seed.definitions.length,instances:seed.instances.length},extension:'extension-container-01'};
 }finally{useGame.setState({...originalGame});useContent.setState({mode:'play',panel:'context',hovered:null});/* Keep extension only when successfully saved; preserve prior content if test failed before save. */if(!resolveObject('extension-container-01'))useContent.setState({pack:original});}
}
export const debug={useContent,useGame,resolveObject,selectObject,executeAction,validateContent,makeSeed};
