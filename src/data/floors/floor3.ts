import v10 from '../floor3.json';
import v11 from '../floor3-v11.14.json';
import {realisticItems,realisticWalls} from '../realistic';
import type {ExtraItem,FloorDef,PlanVersion} from './types';

/* Floor 3: restaurant and kitchen. Two drawing revisions; coordinates are drawing metres
 * (layout.ts applies the space expansion). */

const flower=(x:number,y:number,d:number,name:string):ExtraItem=>({id:'pdf_flower_table',catalogKey:'round_decor_table',name,x,y,w:d,d,h:.8,rot:0,fixed:true,mep:{source:'PDF',positionAccuracy:'approximate',heightAssumed:true}});

export const FLOOR3_VERSIONS:PlanVersion[]=[
 {id:'v11.14',short:'Bản 11.14',label:'OM SOLAVITA SG 11.14 · tầng nhà hàng khách',date:'2026-11-14',
  source:'OM SOLAVITA SG VERSION 11.14 — trang 7 (mặt bằng tầng 3, TL 1/50)',drawingCapacity:'48–50 khách',
  summary:['Bỏ 2 phòng riêng, mở thành khu ăn chung với sofa, lounge và bàn tròn ghế cong','Thêm quầy pha chế kiêm đón khách cạnh sảnh thang','Bếp trong bố trí lại: tủ đông + tủ mát đứng tường tây, khu đồ uống có máy cà phê sát sảnh, khu rửa chén dọc tường bắc, khu rửa dụng cụ sang hốc đông','Bỏ chậu rửa tay riêng ở khu rửa và quầy đồ uống','WC tách nam / nữ'],
  data:v11,reference:{url:'/refs/floor3-v11.14.png',title:'Bản vẽ OM 11.14 · tầng 3 · trang 7'},
  extras:[flower(8.92,7.95,.6,'Bàn hoa 0.6 m - đèn chùm phía trên · PDF 11.14')],
  zones:[
   {id:'restaurant',name:'Nhà hàng',point:[18.7,6.9],view:[16.7,6.8]},
   {id:'lobby',name:'Sảnh thang',point:[4.2,7.8],view:[3.7,7.2]},
   {id:'open-kitchen',name:'Bếp mở',point:[9.1,4.45],view:[9.3,4.4]},
   {id:'back-kitchen',name:'Bếp trong',point:[8.6,1.75],view:[8.5,1.6]},
   {id:'beverage',name:'Khu đồ uống',point:[5.75,2.3],view:[5.6,2.0]},
   {id:'bar',name:'Quầy pha chế đón khách',point:[7.6,8.75],view:[7.9,10.0]},
   {id:'lounge',name:'Lounge & bàn tròn',point:[10.1,12.6],view:[12.4,15.2]},
   {id:'sofa',name:'Khu sofa phía Tây',point:[7.4,14.0],view:[7.2,14.0]},
   {id:'washroom',name:'Khu vệ sinh',point:[4.6,12.9],view:[3.7,14.3]},
  ],
  zoneAt:(x,y)=>{
   if(x<5.8)return y>11?'Khu vệ sinh & thang bộ':y<3.4&&x>4.6?'Khu đồ uống':'Sảnh thang';
   if(y<3.4&&x<12)return 'Bếp trong';
   if(y<5.9&&x<11.8)return 'Bếp mở';
   if(y<3.5&&x<14)return 'Khu rửa dụng cụ';
   if(y>9&&y<11.6&&x<9.3)return 'Quầy pha chế đón khách';
   if(y>11.6&&x<9.3)return 'Khu sofa phía Tây';
   if(y>12.6&&x<15)return 'Lounge & bàn tròn';
   return 'Nhà hàng';
  },
  floors:[
   {kind:'terrazzo',rect:[3.2,2.2,6.98,10.2]},
   {kind:'kitchen',rect:[4.7,0,12.05,3.33]},
   {kind:'kitchen',rect:[6.98,3.33,11.3,6.07]},
   {kind:'kitchen',rect:[12.05,1.3,13.95,3.5]},
   {kind:'kitchen',rect:[4.75,3.33,5.8,5.6]},
   {kind:'walnut',rect:[5.30,11.6,9.3,18.30]},
   {kind:'walnut',rect:[9.3,12.4,15.2,18.4]},
   {kind:'wc',rect:[.3,10.2,5.27,18.25]},
  ],
  // Widened aisles, on lines that cross no equipment, table or seat (checked against this revision,
  // drawing and realistic items alike):
  //  - y=4.12  kitchen aisle between the south prep row (edge 4.02) and the hot line (4.89): 0.87 → 1.47 m;
  //            below both floor drains so they stay with the ice maker and the wok; the lift core stays centred
  //  - x=18.43 east dining room, clear of every table and chair                                   (+0.50 m)
  strips:{x:[{at:18.43,add:.5}],y:[{at:4.12,add:.6}]}},
 {id:'v10.14',short:'Bản 10.14',label:'SOLAVITA work in progress 14/10 · tầng 3',date:'2026-10-14',
  source:'20261014_SOLAVITA_WORK IN PROGRESS — trang 2',drawingCapacity:'66–68 khách',
  summary:['2 phòng riêng 22 m² và 23 m² có vách di động','Khu đồ uống ở hốc phía đông bếp','Khu rửa chén ở góc tây bắc bếp trong'],
  data:v10,reference:{url:'/refs/solavita-page-2.png',title:'Bản vẽ gốc 10.14 · tầng 3 · trang 2'},
  extras:[flower(8.6,8.05,.95,'Bàn hoa trang trí Ø0.95 m · PDF trang 2')],
  zones:[
   {id:'restaurant',name:'Nhà hàng',point:[18.4,7.3],view:[16.7,6.8]},
   {id:'lobby',name:'Sảnh đón khách',point:[4.2,7.8],view:[3.7,7.2]},
   {id:'open-kitchen',name:'Bếp mở',point:[9.1,4.45],view:[9.3,4.4]},
   {id:'back-kitchen',name:'Bếp trong',point:[8.6,1.75],view:[8.5,1.6]},
   {id:'beverage',name:'Quầy đồ uống',point:[12.5,2.65],view:[12.7,2.5]},
   {id:'vip22',name:'Phòng riêng 22 m²',point:[5.6,13],view:[6.6,14.7]},
   {id:'vip23',name:'Phòng riêng 23 m²',point:[10.9,14.1],view:[9.8,14.8]},
   {id:'south',name:'Nhà hàng phía Nam',point:[12.2,14.4],view:[13.4,14.5]},
   {id:'washroom',name:'Khu vệ sinh',point:[4.6,12.9],view:[3.7,14.3]},
  ],
  zoneAt:(x,y)=>{
   if(x<5.8)return y>11?'Khu vệ sinh & thang bộ':'Sảnh đón khách';
   if(y<3.4&&x<12)return 'Bếp trong';
   if(y<5.9&&x<11.8)return 'Bếp mở';
   if(y<3.5&&x<14)return 'Quầy đồ uống';
   if(y>11.5&&x<8.2)return 'Phòng riêng 22 m²';
   if(y>11.5&&x<11.6)return 'Phòng riêng 23 m²';
   return 'Nhà hàng';
  },
  floors:[
   {kind:'terrazzo',rect:[3.2,2.2,6.98,10.2]},
   {kind:'kitchen',rect:[4.7,0,12.05,3.33]},
   {kind:'kitchen',rect:[6.98,3.33,11.3,6.07]},
   {kind:'kitchen',rect:[12.05,1.3,13.95,3.5]},
   {kind:'kitchen',rect:[4.75,3.33,5.8,5.6]},
   {kind:'walnut',rect:[5.35,11.4,8.05,18.1]},
   {kind:'walnut',rect:[8.3,11.4,11.5,18.4]},
   {kind:'wc',rect:[.3,10.2,5.3,18.2]},
  ],
  strips:{x:[{at:14.3,add:.5}],y:[{at:2.36,add:.35},{at:4.33,add:.6}]}},
];

export const FLOOR3:FloorDef={
 id:'f3',number:3,name:'Tầng 3',purpose:'Nhà hàng & bếp',accent:'#d3a24c',storey:3.6,versions:FLOOR3_VERSIONS,
 themes:['original','truc','indochine','zen','luxe'],defaultTheme:'truc',
 // The aisle centre (y) is adjusted for the widened mode in game/store.ts.
 starts:[{name:'Linh',role:'Bếp nóng',position:[9.07,4.46],yaw:0},{name:'Minh',role:'Bếp nguội & tráng miệng',position:[10.42,4.46],yaw:Math.PI}],
 tray:[9.3,.03,4.4],shift:true,
 stoneWalls:['w_33','w_34','w_35','w_36','w_37','w_38','w_39','w_43'],
 plainAt:(x,y)=>x>4.6&&x<14&&y<6.1,
 refine:(version,data)=>version==='v11.14'?{...data,items:realisticItems(data.items),room:{...data.room,walls:realisticWalls(data.room.walls)}}:data,
 glazedEdge:(a,b)=>(a[0]>12&&b[0]>12)||(a[1]>18&&b[1]>18),
 // Stair 2 is entered from the washroom corridor, through its fire door.
 stairAccess:{it_stairs_2:{stand:[2.42,15.9],via:[[1.5,15.9]]}},
 fills:[[17.5,7],[16.5,3.5],[12.5,15],[7.5,14.5],[8,10]],serviceLights:[[6.4,1.7],[9.3,1.8],[9.1,4.4],[12.9,2.4]],
};
