import type {ContentPack} from './schema';
import {makeSeed,processors,legacyOpenable} from './seed';
import {LoadingManager} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
const seed=makeSeed();
export const safeUrl=(url:string)=>/^(\/[^/]|https:\/\/|data:model\/gltf-binary;base64,)/.test(url);
export function validateContent(input:unknown):string[]{
 const errors:string[]=[];const fail=(path:string,message:string)=>errors.push(`${path}: ${message}`);
 if(!input||typeof input!=='object')return ['Cấu hình phải là một JSON object.'];
 const p=input as ContentPack;if(p.version!==2)fail('version','Cần schema version 2');
 for(const key of ['definitions','instances','knowledge','sops','capabilities','actions']as const){if(!Array.isArray(p[key]))return [...errors,`${key}: Cần một danh sách`];const ids=new Set();for(const [n,item]of p[key].entries()){if(!item||typeof item!=='object'||typeof item.id!=='string'||!item.id.trim()){fail(`${key}[${n}]`,'Thiếu ID hợp lệ');continue;}if(ids.has(item.id))fail(key,`Trùng ID ${item.id}`);ids.add(item.id);}}
 if(errors.length)return errors;
 const caps=new Set(p.capabilities.map(c=>c.id)),actions=new Map(p.actions.map(a=>[a.id,a])),defs=new Map(p.definitions.map(d=>[d.id,d])),sops=new Set(p.sops.map(s=>s.id)),knowledge=new Set(p.knowledge.map(k=>k.id));
 const strings=(v:unknown,path:string):v is string[]=>{if(!Array.isArray(v)||v.some(x=>typeof x!=='string')){fail(path,'Cần danh sách chuỗi');return false;}return true;};
 const refs=(v:unknown,set:Set<string>,path:string)=>{if(strings(v,path))for(const x of v)if(!set.has(x))fail(path,`Không tìm thấy ${x}`);};
 const vector=(v:unknown,path:string,positive=false)=>{if(!Array.isArray(v)||v.length!==3||v.some(x=>typeof x!=='number'||!Number.isFinite(x)||(positive&&x<=0)))fail(path,'Cần 3 số hữu hạn'+(positive?' lớn hơn 0':''));};
 const values=(v:unknown,path:string)=>{if(!v||typeof v!=='object'||Array.isArray(v)){fail(path,'Cần object thuộc tính');return;}for(const[x,y]of Object.entries(v))if(y!==null&&!['number','string','boolean'].includes(typeof y)||typeof y==='number'&&!Number.isFinite(y))fail(path+'.'+x,'Giá trị phải là chuỗi, số, boolean hoặc null');};
 try{
  for(const c of p.capabilities)if(!c.name||typeof c.description!=='string')fail(c.id,'Thiếu tên/mô tả capability');
  for(const a of p.actions){
   if(!a.name)fail(a.id,'Thiếu tên');refs(a.targetCapabilities,caps,a.id+'.targetCapabilities');strings(a.actorCapabilities,a.id+'.actorCapabilities');strings(a.tools,a.id+'.tools');strings(a.preconditions,a.id+'.preconditions');strings(a.effects,a.id+'.effects');strings(a.animationRefs,a.id+'.animationRefs');strings(a.events,a.id+'.events');strings(a.anchors,a.id+'.anchors');values(a.parameters,a.id+'.parameters');
   if(!['implemented','planned'].includes(a.status))fail(a.id,'Trạng thái action không hợp lệ');
   if(a.status==='implemented'&&(!a.processor||!processors.includes(a.processor)))fail(a.id,'Processor chưa được hỗ trợ');
   if(a.status==='planned'&&a.processor!==null)fail(a.id,'Action dự kiến phải có processor = null');
   const builtin=seed.actions.find(x=>x.id===a.id);if(a.processor){const template=seed.actions.find(x=>x.processor===a.processor);if(template&&(template.targetCapabilities.some(c=>!a.targetCapabilities.includes(c))||template.anchors.some(c=>!a.anchors.includes(c))))fail(a.id,'Thiếu capability/anchor bắt buộc của processor');}if(builtin&&builtin.processor!==a.processor)fail(a.id,'Không được đổi processor tích hợp');
  }
  for(const d of p.definitions){
   if(!d.name?.trim()||!d.category?.trim()||typeof d.description!=='string')fail(d.id,'Thiếu tên, category hoặc description');
   if(!d.asset||!['glb','procedural'].includes(d.asset.kind)||typeof d.asset.uri!=='string')fail(d.id,'Asset không hợp lệ');
   else if(d.asset.kind==='glb'&&!safeUrl(d.asset.uri))fail(d.id,'GLB phải dùng đường dẫn /assets/…, HTTPS hoặc GLB nhúng');
   else if(d.asset.kind==='procedural'&&d.asset.uri!==`procedural:${d.id}`)fail(d.id,'Không có renderer procedural này');
   if(d.id==='tray'&&d.asset.kind!=='procedural')fail(d.id,'Khay đang gắn với rig Phase 1, giữ asset procedural');
   values(d.properties,d.id+'.properties');for(const key of ['width','depth','height'])if(typeof d.properties[key]!=='number'||Number(d.properties[key])<=0)fail(d.id,`${key} phải là số > 0 (m)`);
   refs(d.capabilities,caps,d.id+'.capabilities');refs(d.actionIds,new Set(actions.keys()),d.id+'.actionIds');refs(d.sopIds,sops,d.id+'.sopIds');refs(d.knowledgeIds,knowledge,d.id+'.knowledgeIds');strings(d.animationRefs,d.id+'.animationRefs');
   if(!Array.isArray(d.components)||!Array.isArray(d.anchors)){fail(d.id,'components/anchors phải là danh sách');continue;}
   for(const group of [d.components,d.anchors])if(new Set(group.map(x=>x.id)).size!==group.length)fail(d.id,'ID component/anchor bị trùng');
   for(const c of d.components)if(!c.id||!c.name||!c.type)fail(d.id,'Component cần id, name, type');
   for(const anchor of d.anchors){if(!anchor.id||!anchor.purpose)fail(d.id,'Anchor thiếu id/purpose');vector(anchor.position,d.id+'.anchor.'+anchor.id);}
   if(!d.stateSchema||typeof d.stateSchema!=='object')fail(d.id,'Thiếu stateSchema');else for(const[k,s]of Object.entries(d.stateSchema)){if(!['boolean','string','number'].includes(s.type)||!['runtime','configured','planned'].includes(s.source)||typeof s.description!=='string'||(s.default!==null&&typeof s.default!==s.type))fail(d.id+'.state.'+k,'Schema trạng thái không hợp lệ');if(s.source==='runtime'&&s.default!==seed.definitions.find(x=>x.id===d.id)?.stateSchema[k]?.default)fail(d.id+'.state.'+k,'Giữ giá trị mặc định của processor runtime');if(s.source==='runtime'&&!((k==='open'&&legacyOpenable.has(d.id))||(k==='heldBy'&&d.id==='tray')))fail(d.id+'.state.'+k,'Chưa có processor runtime; dùng configured hoặc planned');}
   for(const id of d.actionIds){const a=actions.get(id);if(!a)continue;for(const c of a.targetCapabilities)if(!d.capabilities.includes(c))fail(d.id,`Action ${id} cần capability ${c}`);for(const c of a.anchors)if(!d.anchors.some(x=>x.id===c))fail(d.id,`Action ${id} thiếu anchor ${c}`);if(a.processor&&['open','close'].includes(a.processor)&&(!d.stateSchema.open||d.stateSchema.open.source!=='runtime'))fail(d.id,'Action cửa cần schema open runtime');if(a.processor&&['open','close'].includes(a.processor)&&(!legacyOpenable.has(d.id)||d.asset.kind!=='procedural'))fail(d.id,'Processor cửa Phase 1 chỉ hỗ trợ thiết bị articulated gốc; GLB mới phải dùng action planned');if(a.processor==='tray.grab'&&d.id!=='tray')fail(d.id,'Processor lấy khay chỉ hỗ trợ khay Phase 1');if(a.processor==='tray.place'&&!['neutral_table','dining_table_2','stone_pass_counter','soiled_dish_table','storage_counter'].includes(d.id))fail(d.id,'Processor đặt khay chỉ hỗ trợ bề mặt Phase 1');}
  }
  for(const i of p.instances){
   const d=defs.get(i.definitionId);if(!d)fail(i.id,'Definition không tồn tại');vector(i.position,i.id+'.position');vector(i.rotation,i.id+'.rotation');vector(i.scale,i.id+'.scale',true);if(typeof i.zone!=='string')fail(i.id,'Thiếu zone');if(!i.overrides||typeof i.overrides!=='object')fail(i.id,'Thiếu overrides');else if(i.overrides.properties){values(i.overrides.properties,i.id+'.overrides.properties');for(const k of ['width','depth','height'])if(k in i.overrides.properties&&(typeof i.overrides.properties[k]!=='number'||Number(i.overrides.properties[k])<=0))fail(i.id,'Kích thước override phải > 0');}
   const source=seed.instances.find(x=>x.id===i.id);if(source){if(i.definitionId!==source.definitionId||i.sourcePlanId!==source.sourcePlanId||JSON.stringify([i.position,i.rotation,i.scale])!==JSON.stringify([source.position,source.rotation,source.scale]))fail(i.id,'Không được đổi liên kết hoặc transform của mặt bằng nguồn');if(source.sourcePlanId&&JSON.stringify(['width','depth','height'].map(k=>i.overrides.properties?.[k]))!==JSON.stringify(['width','depth','height'].map(k=>source.overrides.properties?.[k])))fail(i.id,'Giữ nguyên kích thước mặt bằng nguồn');}else if(i.sourcePlanId)fail(i.id,'Instance mới không được giả lập sourcePlanId');else if(d?.asset.kind!=='glb'&&!['dining_chair','service_trolley'].includes(i.definitionId))fail(i.id,'Instance mới cần asset GLB');
   if(!source&&(i.position[0]<0||i.position[0]>21.4||i.position[2]<0||i.position[2]>18.6||i.position[1]<0))fail(i.id,'Vị trí ngoài phạm vi tầng');
  }
  for(const i of seed.instances)if(!p.instances.some(x=>x.id===i.id))fail(i.id,'Không được xóa đối tượng Phase 1');
  for(const k of p.knowledge){if(!k.title||typeof k.body!=='string'||!['draft','reviewed'].includes(k.status)||!k.version||!Array.isArray(k.references))fail(k.id,'Knowledge không hợp lệ');else for(const r of k.references)if(!r.title||!safeUrl(r.url))fail(k.id,'Liên kết knowledge không an toàn/hợp lệ');}
  for(const s of p.sops){if(!s.title||!s.version||!['draft','reviewed','archived'].includes(s.status)||typeof s.description!=='string'||typeof s.category!=='string')fail(s.id,'SOP thiếu metadata');for(const k of ['preconditions','warnings','outcomes']as const)strings(s[k],s.id+'.'+k);refs(s.definitionIds,new Set(defs.keys()),s.id+'.definitionIds');refs(s.capabilityIds,caps,s.id+'.capabilityIds');if(!Array.isArray(s.steps)||!Array.isArray(s.media)){fail(s.id,'steps/media phải là danh sách');continue;}if(new Set(s.steps.map(x=>x.id)).size!==s.steps.length)fail(s.id,'ID bước trùng');for(const step of s.steps){if(!step.id||!step.instruction)fail(s.id,'Bước thiếu id/instruction');if(step.actionId&&!actions.has(step.actionId))fail(s.id,'Action bước không tồn tại: '+step.actionId);if(step.targetCapability&&!caps.has(step.targetCapability))fail(s.id,'Capability bước không tồn tại');}for(const m of s.media)if(!['image','video','document'].includes(m.kind)||!m.title||!safeUrl(m.url))fail(s.id,'Media không hợp lệ');}
 }catch(error){fail('schema',`Cấu trúc thiếu hoặc sai kiểu: ${error instanceof Error?error.message:String(error)}`);}
 return errors;
}
export async function validateAssets(pack:ContentPack){
 const errors:string[]=[];const uris=[...new Set(pack.definitions.filter(d=>d.asset.kind==='glb').map(d=>d.asset.uri))];
 for(const uri of uris){try{const response=await fetch(uri,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('HTTP '+response.status);const bytes=await response.arrayBuffer();if(bytes.byteLength<20||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error('Không phải GLB');const parsed=await new GLTFLoader(new LoadingManager()).parseAsync(bytes,uri.startsWith('data:')?'':uri.substring(0,uri.lastIndexOf('/')+1));parsed.scene.traverse(o=>{const m=o as import('three').Mesh;if(m.isMesh){m.geometry.dispose();for(const material of Array.isArray(m.material)?m.material:[m.material])material.dispose();}});}catch(e){errors.push(`Asset ${uri.startsWith('data:')?'GLB nhúng':uri}: ${e instanceof Error?e.message:String(e)}`);}}
 const media=pack.sops.flatMap(s=>s.media);for(const m of media.filter((m,i,all)=>m.url.startsWith('/')&&all.findIndex(x=>x.url===m.url)===i)){try{const r=await fetch(m.url,{method:'HEAD',signal:AbortSignal.timeout(10000)});const type=r.headers.get('content-type')||'';if(!r.ok||type.includes('text/html')||(m.kind==='image'&&!type.startsWith('image/'))||(m.kind==='video'&&!type.startsWith('video/')))throw Error('Không tìm thấy đúng loại tài nguyên');}catch(e){errors.push(`Media ${m.url}: ${String(e)}`);}}
 return errors;
}
