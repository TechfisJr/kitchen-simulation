import {plan,looseChairs,expand3,zoneAt} from '../data/layout';
import {IS_RESTAURANT} from '../data/building';
import type {ContentPack,Vec3} from '../content/schema';
/** Additive migration: never overwrites user definitions or the authoritative plan. */
export function addInteractionAssets(pack:ContentPack){
 const specs:[string,string,string,Vec3,Vec3][]=[['sim_pan','Chảo gang','frying-pan',[.48,.065,.28],[9.11,1.10,5.85]],['sim_plate','Đĩa sứ','plate',[.26,.035,.26],[9.8,1.10,5.85]],['sim_tomato','Cà chua','tomato',[.08,.10,.08],[8.7,.8,.52]],['sim_carrot','Cà rốt','carrot',[.05,.05,.14],[8.8,.8,.52]],['sim_herbs','Rau thơm','herbs',[.08,.10,.08],[8.9,.8,.52]],['sim_cabinet','Tủ mô-đun thử nghiệm','compact-cabinet',[.40,.44,.36],[10.55,1.10,5.85]]];
 for(const[id,name,asset,size,position]of specs){
 if(!pack.definitions.some(d=>d.id===id))pack.definitions.push({id,name,category:id.includes('cabinet')?'Lưu trữ':'Dụng cụ & nguyên liệu',description:'Đạo cụ tương tác Phase 3, không thay đổi mặt bằng nguồn.',asset:{kind:'glb',uri:'/assets/objects/'+asset+'.glb'},properties:{width:size[0],height:size[1],depth:size[2]},stateSchema:{},components:[{id:'body',name:'Thân',type:'body'}],capabilities:['selectable','inspectable'],knowledgeIds:['world-basics'],sopIds:['inspect-safe'],animationRefs:['procedural:reach-ik'],anchors:[{id:'grip',position:[0,size[1]/2,0],purpose:'Điểm cầm'}],actionIds:['inspect','information','sop','preview','locate','actions']});
 if(IS_RESTAURANT&&!pack.instances.some(i=>i.id===id))pack.instances.push({id,definitionId:id,position:expand3(position),rotation:[0,0,0],scale:[1,1,1],zone:'Bếp mở',overrides:{}});
 }if(IS_RESTAURANT&&!pack.instances.some(i=>i.id==='sim_plate_2'))pack.instances.push({id:'sim_plate_2',definitionId:'sim_plate',position:expand3([8.8,1.1,5.85]),rotation:[0,0,0],scale:[1,1,1],zone:'Bếp mở',overrides:{name:'Đĩa sứ · chiếc thứ hai'}});
 for(const [id,name,size] of [['dining_chair','Ghế ăn',[.45,.95,.45]],['service_trolley','Xe đẩy phục vụ',[.75,.9,.45]]] as [string,string,Vec3][]){
 if(!pack.definitions.some(d=>d.id===id))pack.definitions.push({id,name,category:'Nội thất tương tác',description:'Nội thất mô phỏng; có thể di chuyển trong bố trí phiên làm việc.',asset:{kind:'procedural',uri:'procedural:'+id},properties:{width:size[0],height:size[1],depth:size[2]},stateSchema:{},components:[{id:'body',name:'Thân',type:'body'}],capabilities:['selectable','inspectable','cleanable'],knowledgeIds:[],sopIds:[],animationRefs:[],anchors:[],actionIds:['inspect','information','sop','preview','locate','actions']});
 }
 // Loose chairs only (sofa / booth places have none), each turned to face the table.
 for(const t of plan.items.filter(i=>i.catalogKey==='dining_table_2'))looseChairs(t).forEach(({point:p,n})=>{const id=t.id+'-chair-'+n;if(!pack.instances.some(i=>i.id===id))pack.instances.push({id,definitionId:'dining_chair',position:[p[0],0,p[1]],rotation:[0,Math.atan2(t.x-p[0],t.y-p[1]),0],scale:[1,1,1],zone:IS_RESTAURANT?'Nhà hàng':zoneAt(p[0],p[1]),overrides:{name:'Ghế '+(n+1)+' · '+t.name}});});
 if(IS_RESTAURANT&&!pack.instances.some(i=>i.id==='service_trolley'))pack.instances.push({id:'service_trolley',definitionId:'service_trolley',position:expand3([12.5,0,10]),rotation:[0,0,0],scale:[1,1,1],zone:'Nhà hàng',overrides:{}});
 return pack;
}
